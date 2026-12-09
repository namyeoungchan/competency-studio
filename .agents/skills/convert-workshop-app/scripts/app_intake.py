#!/usr/bin/env python3
"""Workshop app intake: local dashboard + security scan + hand-off to the agent (convert-workshop-app skill).

  python3 <skill>/scripts/app_intake.py serve [--port 8765]   dashboard on 127.0.0.1 (prints the URL with its token)
  python3 <skill>/scripts/app_intake.py wait --for upload      block until a zip is uploaded, print the job
  python3 <skill>/scripts/app_intake.py wait <job> --for plan  block until the operator picks what to fix
  python3 <skill>/scripts/app_intake.py show <job>             findings and paths for the agent
  python3 <skill>/scripts/app_intake.py add-finding <job> --severity high --title ... [--file f --line n --detail ... --fix ... --no-fix]
  python3 <skill>/scripts/app_intake.py stage <job> <stage> [--note ...]
  python3 <skill>/scripts/app_intake.py log <job> <message>
  python3 <skill>/scripts/app_intake.py cost <job> --stage before|after <features.json> [--participants 30 --minutes 60]
                                                               AI 기능별 회당 예상 비용 (scripts/ai_cost.py) → 대시보드
  python3 <skill>/scripts/app_intake.py package <job> <app-dir>  container_check, then out/<id>-<version>.zip

Works from any folder. Jobs live in ./.app-intake (or APP_INTAKE_DIR), which ignores itself for git.
The studio link on the dashboard comes from MOCO_STUDIO_URL. Python 3.9+, standard library only.
Uploaded code is only read, never executed by this script.
"""
from __future__ import annotations

import argparse
import fnmatch
import hashlib
import io
import json
import os
import re
import secrets
import sys
import time
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PurePosixPath
from urllib.parse import unquote

SKILL = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SKILL / "scripts"))
import ai_cost  # noqa: E402
import app_check as ac  # noqa: E402
import container_check as cc  # noqa: E402

WORK = Path(os.environ.get("APP_INTAKE_DIR") or Path.cwd() / ".app-intake").resolve()
PAGE = SKILL / "assets/dashboard.html"
STUDIO_URL = os.environ.get("MOCO_STUDIO_URL", "https://psi-workshop-dashboard.onrender.com")
MAX_UPLOAD = 60 * 1024 * 1024
MAX_FILES = 5000
STAGES = ["uploaded", "scanned", "reviewing", "reviewed", "planned", "converting", "checking", "done", "failed"]
SEVERITIES = ["critical", "high", "medium", "low", "info"]
TEXT_EXT = cc.TEXT_EXT | {".jsx", ".tsx", ".vue", ".svelte", ".cjs"}
MEDIA_EXT = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".svg", ".woff", ".woff2", ".ttf", ".otf", ".mp4", ".webm", ".mp3", ".wav", ".pdf"}
SERVER_HINT = re.compile(r"(^|/)(server|api|backend)(/|\.)|\.(py|cjs)$|server\.(m?js|ts)$")
AI_KEY_ENV = re.compile(r"\b(ANTHROPIC_API_KEY|OPENAI_API_KEY|GOOGLE_API_KEY|GEMINI_API_KEY|AZURE_OPENAI_KEY)\b")
PROMPT_RELAY = re.compile(r"""(?:\{\s*prompt\s*\}|\.prompt\b|\[['"]prompt['"]\])""")
BASIC_AUTH = re.compile(r"\bBASIC_AUTH\b|['\"]Basic ['\"]|WWW-Authenticate")
STORAGE = re.compile(r"\b(localStorage|sessionStorage|indexedDB)\b")
CLAUDE_API = re.compile(r"window\.claude\b|claude\??\.use\(")
EVAL = re.compile(r"\beval\s*\(|new\s+Function\s*\(")
CORS_ANY = re.compile(r"Access-Control-Allow-Origin['\"]?\s*[:,]\s*['\"]\*")
DYNAMIC_SCRIPT = re.compile(r"""['"`](https?://[^'"`\s]+\.(?:js|css|mjs)(?:\?[^'"`\s]*)?)['"`]""")
EMBED_TAG = re.compile(r"""<script[^>]*type\s*=\s*["']application/(?:octet-stream|json)["'][^>]*>""", re.I)


def now() -> float:
    return round(time.time(), 3)


def job_dir(job: str) -> Path:
    if not re.fullmatch(r"j[0-9a-z]{6,20}", job):
        raise SystemExit(f"job id 형식 오류: {job}")
    d = WORK / job
    if not d.is_dir():
        raise SystemExit(f"job 없음: {job}")
    return d


def read_json(p: Path, default=None):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def write_json(p: Path, data) -> None:
    tmp = p.with_suffix(p.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(p)


def set_stage(d: Path, stage: str, note: str | None = None) -> dict:
    if stage not in STAGES:
        raise SystemExit(f"stage는 {STAGES} 중 하나")
    st = read_json(d / "state.json", {})
    st["stage"] = stage
    st.setdefault("history", []).append({"at": now(), "stage": stage, "note": note or ""})
    if note:
        st.setdefault("log", []).append({"at": now(), "text": note})
    write_json(d / "state.json", st)
    return st


# ---------------------------------------------------------------- upload

def extract(data: bytes, dest: Path) -> tuple[list[str], list[str]]:
    """Unpack in memory with zip-slip, symlink and size checks. Returns (files, problems)."""
    problems: list[str] = []
    try:
        zf = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile:
        return [], ["zip 파일이 아님"]
    entries = [i for i in zf.infolist() if not i.is_dir() and not i.filename.startswith("__MACOSX/") and not i.filename.endswith(".DS_Store")]
    if len(entries) > MAX_FILES:
        return [], [f"파일 {len(entries)}개 — {MAX_FILES}개 이하"]
    names = [i.filename for i in entries]
    tops = {n.split("/", 1)[0] for n in names}
    strip = len(tops) == 1 and all("/" in n for n in names)
    total, files = 0, []
    for info in entries:
        name = info.filename
        mode = (info.external_attr >> 16) & 0o170000
        if mode == 0o120000:
            problems.append(f"{name}: 심볼릭 링크는 받지 않음")
            continue
        p = PurePosixPath(name)
        if p.is_absolute() or ".." in p.parts or "\\" in name:
            problems.append(f"{name}: 압축 밖을 가리키는 경로")
            continue
        rel = "/".join(p.parts[1:]) if strip else name
        if not rel:
            continue
        total += info.file_size
        if total > 200 * 1024 * 1024 or (info.compress_size and info.file_size / info.compress_size > 200):
            return [], ["압축을 풀면 너무 큼 (압축 폭탄 의심)"]
        out = dest / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(zf.read(info))
        files.append(rel)
    return sorted(files), problems


# ---------------------------------------------------------------- scan

class Findings:
    def __init__(self):
        self.items: list[dict] = []
        self.seen: set[tuple] = set()

    def add(self, severity, category, title, file="", line=0, evidence="", detail="", fix="", fixable=True, source="scan"):
        # 같은 문제가 여러 파일(빌드 사본 등)에 있으면 한 항목으로 묶는다
        key = (category, re.sub(r"\d+", "#", title))
        if key in self.seen:
            item = next(x for x in self.items if (x["category"], re.sub(r"\d+", "#", x["title"])) == key)
            loc = f"{file}:{line}" if line else file
            if loc and loc != item["file"] and loc not in item["also"] and len(item["also"]) < 20:
                item["also"].append(loc)
            return
        self.seen.add(key)
        self.items.append({"also": [],
            "id": f"f{len(self.items) + 1:03d}", "severity": severity, "category": category, "title": title,
            "file": file, "line": line, "evidence": evidence[:200], "detail": detail, "fix": fix,
            "fixable": fixable, "selected": fixable and severity in ("critical", "high", "medium"), "source": source,
        })


def line_of(text: str, pos: int) -> int:
    return text.count("\n", 0, pos) + 1


def snippet(text: str, pos: int, width: int = 90) -> str:
    start = text.rfind("\n", 0, pos) + 1
    end = text.find("\n", pos)
    s = text[start:end if end >= 0 else len(text)].strip()
    return s[:width] + ("…" if len(s) > width else "")


def redact(s: str) -> str:
    return re.sub(r"([A-Za-z0-9_\-]{6})[A-Za-z0-9_\-]{8,}", r"\1•••", s)


def scan(src: Path, files: list[str], problems: list[str]) -> tuple[list[dict], dict]:
    f = Findings()
    for p in problems:
        f.add("high", "업로드", "안전하지 않은 항목을 건너뜀", detail=p, fix="원본 zip에서 해당 항목을 빼고 다시 묶음", fixable=False)
    by_name = {Path(x).name.lower(): x for x in files}
    total = sum((src / x).stat().st_size for x in files)
    has_docker = "Dockerfile" in files or any(x.endswith("/Dockerfile") for x in files)
    has_manifest = "moco.json" in files
    has_pkg = "package.json" in files
    html = [x for x in files if x.lower().endswith((".html", ".htm"))]
    biggest_html = max(html, key=lambda x: (src / x).stat().st_size, default="")
    servers = [x for x in files if SERVER_HINT.search(x) and Path(x).suffix in cc.SERVER_EXT]
    uses_ai = False

    for rel in files:
        path = src / rel
        name = PurePosixPath(rel)
        if any(fnmatch.fnmatch(name.name, pat) for pat in cc.POLICY["forbiddenFiles"]):
            f.add("critical", "비밀값", "비밀값·자격 증명 파일", rel, detail="환경 파일이나 키 파일이 들어 있음. 한 번이라도 공유된 값은 유출된 것으로 봄",
                  fix="파일을 빼고, 안에 있던 키는 폐기·재발급한 뒤 플랫폼 secrets로만 넣음")
            continue
        ext = name.suffix.lower()
        size = path.stat().st_size
        if ext not in TEXT_EXT:
            if ext not in MEDIA_EXT and size > 100_000:
                f.add("high", "내장 자료", f"큰 자료 파일 ({size // 1024}KB)", rel, 0, "",
                      "코드도 이미지도 아닌 큰 파일. 압축·인코딩된 원천 자료(고객 문서·사전·Pool)일 수 있음",
                      "출처를 확인하고 기본은 뺌. 꼭 필요하면 소스 라이브러리로 옮겨 ID로 참조")
            elif ext in MEDIA_EXT and size > 2_000_000:
                f.add("low", "자산", f"큰 미디어 파일 ({size // 1024 // 1024}MB)", rel, 0, "", "이미지 크기·로딩 시간이 커짐", "필요 없으면 빼거나 줄임")
            continue
        data = path.read_bytes()
        text = data.decode("utf-8", errors="replace")
        if ext in (".md", ".txt"):
            # 문서는 비밀값만 본다 (설명 속 변수명·주소는 문제 아님)
            for rx, label in ac.SECRETS:
                if m := rx.search(text):
                    f.add("critical", "비밀값", f"문서에 {label}", rel, line_of(text, m.start()), redact(snippet(text, m.start())), "", "키를 지우고 폐기·재발급")
            continue
        is_server = rel in servers or rel == "Dockerfile"
        is_browser = ext in (".html", ".htm") or (ext in (".js", ".mjs", ".jsx", ".tsx", ".vue", ".svelte") and not is_server)

        for rx, label in ac.SECRETS:
            if m := rx.search(text):
                f.add("critical", "비밀값", f"코드에 {label}", rel, line_of(text, m.start()), redact(snippet(text, m.start())),
                      "소스에 키가 그대로 있음. zip을 받은 사람 누구나 쓸 수 있음", "키를 지우고 폐기·재발급. 컨테이너에는 AI 키를 두지 않고 게이트웨이를 씀")
        if m := cc.PRIVATE_KEY.search(text):
            f.add("critical", "비밀값", "개인 키 포함", rel, line_of(text, m.start()), "-----BEGIN … PRIVATE KEY-----", "", "키를 지우고 폐기·재발급")
        if m := ac.AI_HOSTS.search(text):
            uses_ai = True
            f.add("high", "AI 호출", f"외부 AI를 직접 호출 ({m[1]})", rel, line_of(text, m.start()), snippet(text, m.start()),
                  "마스킹·참가자별 과금·예산을 거치지 않고 외부 AI로 바로 보냄", "AI 호출을 게이트웨이 /v1/ai/messages로 바꿈")
        if m := AI_KEY_ENV.search(text):
            uses_ai = True
            f.add("high", "AI 호출", f"AI 키를 앱이 직접 읽음 ({m[1]})", rel, line_of(text, m.start()), snippet(text, m.start()),
                  "워크숍 서버에는 AI 키를 주지 않음. 키가 새면 모든 워크숍 비용이 노출됨", "키 사용을 없애고 게이트웨이 토큰(MOCO_GATEWAY_TOKEN)만 씀")
        if is_server and (ac.AI_HOSTS.search(text) or AI_KEY_ENV.search(text)) and (m := PROMPT_RELAY.search(text)):
            f.add("high", "프롬프트", "브라우저가 보낸 프롬프트를 그대로 AI에 중계", rel, line_of(text, m.start()), snippet(text, m.start()),
                  "누구나 이 주소로 임의의 프롬프트를 보내 비용을 쓰거나 지시를 바꿀 수 있음", "기능별 API로 바꾸고 프롬프트는 서버 템플릿에서 만듦")
        if is_browser:
            lits = [lit for lit in ac.TEMPLATE_LITERAL.finditer(text) if len(lit[0]) >= 400 and ac.PROMPT_MARK.search(lit[0])]
            if lits:
                uses_ai = True
                f.add("high", "프롬프트", f"브라우저 코드에 프롬프트 문구 {len(lits)}곳", rel, line_of(text, lits[0].start()), snippet(text, lits[0].start()),
                      "프롬프트가 브라우저로 내려가 누구나 읽고 바꿀 수 있음 (변조·노하우 유출)", "프롬프트를 서버로 옮기고 브라우저는 기능 이름과 값만 보냄")
            for rx in (ac.PII_ATTR, ac.PII_LABEL, ac.PII_PLACEHOLDER):
                if m := rx.search(text):
                    f.add("high", "개인정보", "참가자 개인정보 입력란", rel, line_of(text, m.start()), snippet(text, m.start()),
                          "참가자 개인정보는 수집하지 않는 원칙", "입력란을 없애고 참가 코드로만 구분")
            ext_urls = sorted(set(DYNAMIC_SCRIPT.findall(text)) | {
                "https://" + next(g for g in (mm[2], mm[4], mm[6]) if g) for mm in ac.REF_URL.finditer(text)})
            ext_urls = [u for u in ext_urls if not re.match(r"https?://(localhost|127\.0\.0\.1)", u)]
            if ext_urls:
                f.add("medium", "외부 리소스", f"외부 CDN·글꼴 {len(ext_urls)}개", rel, 0, ", ".join(u[:60] for u in ext_urls[:4]),
                      "워크숍 서버는 같은 출처만 허용(CSP). 외부 주소는 막히고, 외부 서버가 참가자 접속을 볼 수 있음",
                      "라이브러리는 버전을 고정해 이미지 안에 넣어 직접 제공, 글꼴은 시스템 글꼴이나 자체 제공")
            if m := CLAUDE_API.search(text):
                f.add("medium", "플랫폼", "claude.ai 아티팩트 전용 API 사용", rel, line_of(text, m.start()), snippet(text, m.start()),
                      "window.claude는 워크숍 서버에서 동작하지 않음", "AI는 서버 API→게이트웨이, 저장은 서버 API 또는 브라우저 저장으로 바꿈")
            if m := STORAGE.search(text):
                f.add("low", "저장", "브라우저에만 저장", rel, line_of(text, m.start()), snippet(text, m.start()),
                      "다른 기기·브라우저에서 이어 쓸 수 없고, 같은 PC를 쓰는 참가자끼리 섞일 수 있음",
                      "여러 날 이어 쓰면 게이트웨이 /v1/data(참가자별, 마스킹 저장)로 옮김", fixable=True)
        if m := EVAL.search(text):
            f.add("medium", "코드 실행", "eval / new Function 사용", rel, line_of(text, m.start()), snippet(text, m.start()),
                  "입력값이 코드로 실행될 수 있음. CSP에서 막힘", "eval 없이 처리")
        if m := BASIC_AUTH.search(text):
            f.add("medium", "인증", "공용 비밀번호(BASIC_AUTH) 방식", rel, line_of(text, m.start()), snippet(text, m.start()),
                  "비밀번호 하나를 모두가 공유해 참가자 구분·과금이 안 됨", "참가 코드 세션(게이트웨이 발급)으로 바꿈")
        if m := CORS_ANY.search(text):
            f.add("medium", "웹 보안", "CORS 전체 허용(*)", rel, line_of(text, m.start()), snippet(text, m.start()),
                  "다른 사이트가 이 API를 부를 수 있음", "CORS 헤더를 없애고 같은 출처만 씀")
        big = ac.BLOB.search(ac.DATA_URI.sub("", text))
        if big or (EMBED_TAG.search(text) and len(data) > 200_000):
            f.add("high", "내장 자료", "페이지·코드에 큰 자료 내장" + (f" (base64 {len(big[0]) // 1024}KB)" if big else f" ({len(data) // 1024}KB)"),
                  rel, line_of(text, big.start()) if big else 0, "",
                  "고객사 자료·역량 사전 같은 원천 자료일 수 있음. 브라우저로 내려가면 누구나 꺼낼 수 있고, 스튜디오에 올리면 레포에 커밋됨",
                  "출처를 확인하고 기본은 제거. 꼭 필요하면 소스 라이브러리로 옮겨 ID로 참조")
        if ext == ".json" and len(data) > 200_000:
            f.add("high", "내장 자료", f"큰 JSON 자료 ({len(data) // 1024}KB)", rel, 0, "", "고객 자료일 수 있음", "출처 확인 후 제거하거나 소스 라이브러리로")
        if is_server:
            for url in sorted({u for u in cc.OUTBOUND.findall(text)})[:3]:
                if not ac.AI_HOSTS.search(url):
                    f.add("medium", "외부 송신", "서버가 외부 주소로 요청", rel, line_of(text, text.find(url)), url[:80],
                          "참가자 입력이 게이트웨이 밖으로 나갈 수 있음", "필요 없으면 지우고, 필요하면 리뷰 때 근거를 남김", fixable=False)

    if "package.json" in files:
        pkg = read_json(src / "package.json", {}) or {}
        loose = [f"{k}@{v}" for sect in ("dependencies", "devDependencies") for k, v in (pkg.get(sect) or {}).items()
                 if isinstance(v, str) and (v[:1] in "^~*>" or v in ("latest", "*"))]
        if loose:
            f.add("low", "의존성", f"버전이 고정되지 않은 의존성 {len(loose)}개", "package.json", 0, ", ".join(loose[:5]),
                  "빌드할 때마다 다른 버전이 설치될 수 있음", "정확한 버전으로 고정하고 package-lock.json을 함께 올림")
        if "package-lock.json" not in files:
            f.add("medium", "의존성", "package-lock.json 없음", "package.json", 0, "", "npm ci로 재현 가능하게 설치할 수 없음", "lockfile 생성")
    if not has_docker or not has_manifest:
        f.add("info", "플랫폼 규격", "컨테이너 앱 규격 파일 없음" + ("" if has_docker else " (Dockerfile)") + ("" if has_manifest else " (moco.json)"), "", 0, "",
              "스튜디오는 moco.json + Dockerfile + /healthz + 게이트웨이 사용을 요구함", "기준 틀(container-skeleton)로 규격 파일을 만들고 서버를 맞춤")
    else:
        errors, warnings, _ = cc.check(src)
        for e in errors:
            f.add("high", "플랫폼 규격", "스튜디오 검사 오류", "", 0, "", e, "규격에 맞게 수정")
        for w in warnings[:10]:
            f.add("low", "플랫폼 규격", "스튜디오 검사 경고", "", 0, "", w, "리뷰 때 확인", fixable=False)
    if not has_manifest:
        f.add("info", "참가자", "참가 코드 입장·세션 필요", "", 0, "",
              "워크숍 앱은 게이트웨이가 서명한 참가 코드 세션으로 참가자를 구분함", "입장 화면과 세션 검증을 넣음")

    order = {s: i for i, s in enumerate(SEVERITIES)}
    items = sorted(f.items, key=lambda x: (order[x["severity"]], x["category"]))
    for i, it in enumerate(items):
        it["id"] = f"f{i + 1:03d}"
    kind = ("컨테이너 앱" if has_docker and has_manifest else "Node 서버 + 화면" if servers and html
            else "단일 HTML 앱" if html and len(html) <= 2 and (src / biggest_html).stat().st_size > 50_000 else "정적 웹" if html else "알 수 없음")
    summary = {"files": len(files), "bytes": total, "kind": kind, "usesAi": uses_ai, "html": html[:5], "servers": servers[:10],
               "hasDockerfile": has_docker, "hasManifest": has_manifest, "hasPackage": has_pkg}
    return items, summary


# ---------------------------------------------------------------- jobs

def create_job(data: bytes, filename: str) -> dict:
    ensure_work()
    job = "j" + time.strftime("%m%d%H%M%S") + secrets.token_hex(2)
    d = WORK / job
    (d / "src").mkdir(parents=True)
    (d / "out").mkdir()
    (d / "original.zip").write_bytes(data)
    st = {"id": job, "file": Path(filename).name[:120] or "upload.zip", "sha256": hashlib.sha256(data).hexdigest(), "size": len(data),
          "createdAt": now(), "stage": "uploaded", "history": [{"at": now(), "stage": "uploaded", "note": ""}], "log": [], "claimed": False}
    write_json(d / "state.json", st)
    files, problems = extract(data, d / "src")
    findings, summary = scan(d / "src", files, problems) if files else ([], {"files": 0})
    if not files:
        findings = [{"id": "f001", "severity": "critical", "category": "업로드", "title": "zip을 열 수 없음", "file": "", "line": 0,
                     "evidence": "", "detail": "; ".join(problems), "fix": "", "fixable": False, "selected": False, "source": "scan"}]
    write_json(d / "findings.json", findings)
    st = read_json(d / "state.json")
    st["summary"] = summary
    write_json(d / "state.json", st)
    set_stage(d, "scanned", f"자동 점검 {len(findings)}건")
    return job_view(job)


def job_view(job: str) -> dict:
    d = WORK / job
    st = read_json(d / "state.json", {})
    outs = sorted(p.name for p in (d / "out").glob("*.zip"))
    return {**st, "findings": read_json(d / "findings.json", []), "plan": read_json(d / "plan.json"), "outputs": outs,
            "cost": read_json(d / "cost.json"),
            "paths": {"src": str(d / "src"), "app": str(d / "app"), "out": str(d / "out")}}


def list_jobs() -> list[dict]:
    if not WORK.is_dir():
        return []
    out = []
    for d in sorted(WORK.iterdir(), reverse=True):
        if not d.is_dir():
            continue
        st = read_json(d / "state.json")
        if st:
            out.append({k: st.get(k) for k in ("id", "file", "stage", "createdAt")} | {"counts": counts(read_json(d / "findings.json", []))})
    return out


def counts(findings: list[dict]) -> dict:
    c = {s: 0 for s in SEVERITIES}
    for x in findings:
        c[x["severity"]] = c.get(x["severity"], 0) + 1
    return c


def save_plan(job: str, body: dict) -> dict:
    d = WORK / job
    st = read_json(d / "state.json", {})
    if st.get("stage") not in ("scanned", "reviewing", "reviewed", "failed"):
        raise ValueError("지금은 변환을 요청할 수 없음")
    ids = {x["id"] for x in read_json(d / "findings.json", [])}
    selected = [x for x in body.get("selected", []) if x in ids]
    app_id = str(body.get("appId", "")).strip()
    version = str(body.get("version", "1")).strip()
    if not re.fullmatch(r"[a-z][a-z0-9-]{1,39}", app_id):
        raise ValueError("앱 ID는 영소문자로 시작하는 영소문자·숫자·하이픈 2~40자")
    if not re.fullmatch(r"\d+(\.\d+){0,2}", version):
        raise ValueError("버전은 1, 1.2, 1.2.3 형식")
    plan = {"selected": selected, "appId": app_id, "version": version, "name": str(body.get("name", ""))[:60],
            "notes": str(body.get("notes", ""))[:2000], "at": now()}
    write_json(d / "plan.json", plan)
    findings = read_json(d / "findings.json", [])
    for x in findings:
        x["selected"] = x["id"] in selected
    write_json(d / "findings.json", findings)
    set_stage(d, "planned", f"고칠 항목 {len(selected)}개 선택 · {app_id} v{version}")
    return job_view(job)


# ---------------------------------------------------------------- server

def make_handler(token: str):
    page = PAGE.read_text(encoding="utf-8").replace("__STUDIO_URL__", STUDIO_URL)

    class H(BaseHTTPRequestHandler):
        server_version = "app-intake"

        def log_message(self, *a):
            pass

        def _send(self, status, body, ctype="application/json; charset=utf-8", extra=None):
            raw = body if isinstance(body, bytes) else (body.encode() if isinstance(body, str) else json.dumps(body, ensure_ascii=False).encode())
            self.send_response(status)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
                             "img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(raw)

        def _authed(self):
            # 다른 웹페이지가 로컬 서버를 부르지 못하게 토큰을 헤더로 받는다 (주소창 ?t= 는 페이지만)
            return secrets.compare_digest(self.headers.get("X-Intake-Token", ""), token)

        def _job(self, parts):
            job = parts[2] if len(parts) > 2 else ""
            if not re.fullmatch(r"j[0-9a-z]{6,20}", job) or not (WORK / job).is_dir():
                self._send(404, {"error": "job 없음"})
                return None
            return job

        def do_GET(self):
            path = self.path.split("?", 1)[0]
            if path == "/favicon.ico":
                return self._send(204, b"", "image/x-icon")
            if path == "/":
                q = self.path.split("?", 1)[1] if "?" in self.path else ""
                if f"t={token}" not in q.split("&"):
                    return self._send(403, "토큰이 있는 주소로 여세요 (터미널에 나온 URL)", "text/plain; charset=utf-8")
                return self._send(200, page, "text/html; charset=utf-8")
            if not self._authed():
                return self._send(403, {"error": "forbidden"})
            parts = path.strip("/").split("/")
            if path == "/api/jobs":
                return self._send(200, list_jobs())
            if len(parts) == 3 and parts[:2] == ["api", "jobs"]:
                job = self._job(parts)
                return job and self._send(200, job_view(job))
            if len(parts) == 4 and parts[:2] == ["api", "jobs"] and parts[3] == "download":
                job = self._job(parts)
                if not job:
                    return None
                outs = sorted((WORK / job / "out").glob("*.zip"))
                if not outs:
                    return self._send(404, {"error": "아직 결과가 없음"})
                return self._send(200, outs[-1].read_bytes(), "application/zip", {"Content-Disposition": f'attachment; filename="{outs[-1].name}"'})
            self._send(404, {"error": "not found"})

        def do_POST(self):
            if not self._authed():
                return self._send(403, {"error": "forbidden"})
            parts = self.path.split("?", 1)[0].strip("/").split("/")
            length = int(self.headers.get("Content-Length") or 0)
            if length > MAX_UPLOAD:
                return self._send(413, {"error": "60MB 이하만 올릴 수 있음"})
            body = self.rfile.read(length)
            try:
                if parts == ["api", "jobs"]:
                    name = unquote(self.headers.get("X-Filename", "upload.zip"))
                    if not name.lower().endswith(".zip"):
                        return self._send(400, {"error": "zip 파일만"})
                    return self._send(201, create_job(body, name))
                if len(parts) == 4 and parts[:2] == ["api", "jobs"] and parts[3] == "plan":
                    job = self._job(parts)
                    return job and self._send(200, save_plan(job, json.loads(body or b"{}")))
            except ValueError as e:
                return self._send(400, {"error": str(e)})
            self._send(404, {"error": "not found"})

    return H


def ensure_work():
    """작업 폴더를 만들고 스스로 git에서 빠지게 한다 (프로젝트 .gitignore를 건드리지 않음)."""
    WORK.mkdir(parents=True, exist_ok=True)
    ignore = WORK / ".gitignore"
    if not ignore.exists():
        ignore.write_text("# 올린 zip·변환 결과 (고객 자료가 있을 수 있음). 커밋하지 않음\n*\n", encoding="utf-8")


def cmd_serve(a):
    ensure_work()
    token = secrets.token_urlsafe(18)
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), make_handler(token))
    print(f"앱 점검 대시보드: http://127.0.0.1:{a.port}/?t={token}", flush=True)
    print(f"작업 폴더: {WORK}", flush=True)
    srv.serve_forever()


def cmd_wait(a):
    deadline = time.time() + a.timeout
    if a.on == "upload":
        while time.time() < deadline:
            for j in reversed(list_jobs()):
                d = WORK / j["id"]
                st = read_json(d / "state.json", {})
                if st.get("stage") == "scanned" and not st.get("claimed"):
                    st["claimed"] = True
                    write_json(d / "state.json", st)
                    set_stage(d, "reviewing", "에이전트가 코드를 검토하고 있음")
                    print(json.dumps({"job": j["id"], "file": st.get("file"), "summary": st.get("summary"), "counts": j["counts"],
                                      "src": str(d / "src")}, ensure_ascii=False, indent=2))
                    return
            time.sleep(1.5)
    else:
        d = job_dir(a.job)
        while time.time() < deadline:
            if (d / "plan.json").exists() and read_json(d / "state.json", {}).get("stage") == "planned":
                print(json.dumps(read_json(d / "plan.json"), ensure_ascii=False, indent=2))
                return
            time.sleep(1.5)
    raise SystemExit("시간 초과")


def cmd_show(a):
    v = job_view(job_dir(a.job).name)
    print(f"{v['id']} · {v.get('file')} · {v.get('stage')} · {v.get('summary', {}).get('kind')}")
    print(f"src: {v['paths']['src']}\napp: {v['paths']['app']}")
    for x in v["findings"]:
        mark = "[x]" if x.get("selected") else "[ ]"
        loc = f" {x['file']}:{x['line']}" if x["file"] else ""
        print(f"{mark} {x['id']} {x['severity']:8} {x['category']} · {x['title']}{loc}" + (f" — {x['detail']}" if x["detail"] else ""))
    if v.get("plan"):
        print("plan:", json.dumps(v["plan"], ensure_ascii=False))


def cmd_add_finding(a):
    d = job_dir(a.job)
    if a.severity not in SEVERITIES:
        raise SystemExit(f"severity는 {SEVERITIES}")
    findings = read_json(d / "findings.json", [])
    fid = f"a{sum(1 for x in findings if x['id'].startswith('a')) + 1:03d}"
    findings.append({"also": [], "id": fid, "severity": a.severity, "category": a.category, "title": a.title, "file": a.file or "", "line": a.line or 0,
                     "evidence": redact(a.evidence or "")[:200], "detail": a.detail or "", "fix": a.fix or "", "fixable": not a.no_fix,
                     "selected": not a.no_fix and a.severity in ("critical", "high", "medium"), "source": "agent"})
    write_json(d / "findings.json", findings)
    print(fid)


def cmd_stage(a):
    st = set_stage(job_dir(a.job), a.stage, a.note)
    print(st["stage"])


def cmd_log(a):
    d = job_dir(a.job)
    st = read_json(d / "state.json", {})
    st.setdefault("log", []).append({"at": now(), "text": a.message[:500]})
    write_json(d / "state.json", st)


def cmd_cost(a):
    """기능별 회당 비용을 계산해 cost.json에 넣는다. before에는 개선 제안을 붙이고, after가 있으면 기능 id로 맞춰 비교한다."""
    d = job_dir(a.job)
    path = Path(a.file).resolve()
    cost = read_json(d / "cost.json") or {}
    participants = a.participants or cost.get("participants") or 30
    minutes = a.minutes or cost.get("minutes") or 60
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
        r = ai_cost.compute(doc, path.parent, participants, minutes, a.stage == "before")
    except (ValueError, json.JSONDecodeError, OSError) as e:
        raise SystemExit(f"오류: {e}")
    cost.update({a.stage: r, "participants": participants, "minutes": minutes, "updatedAt": now()})
    other = "after" if a.stage == "before" else "before"
    if other in cost and (cost[other].get("participants"), cost[other].get("minutes")) != (participants, minutes):
        raise SystemExit(f"{other}와 참가자 수·시간이 다름 — 같은 --participants/--minutes로 다시 계산")
    write_json(d / "cost.json", cost)
    st = read_json(d / "state.json", {})
    label = "변환 전" if a.stage == "before" else "변환 후"
    st.setdefault("log", []).append({"at": now(), "text": f"AI 비용 ({label}) 기능 {len(r['features'])}개 · 참가자 1명 {r['perParticipantKrw']:,.1f}원"})
    write_json(d / "state.json", st)
    print(ai_cost.table(r))


def cmd_package(a):
    d = job_dir(a.job)
    app = Path(a.app).resolve()
    plan = read_json(d / "plan.json") or {}
    set_stage(d, "checking", "스튜디오 규격 검사")
    errors, warnings, manifest = cc.check(app)
    st = read_json(d / "state.json", {})
    st["check"] = {"errors": errors, "warnings": warnings}
    write_json(d / "state.json", st)
    if errors:
        set_stage(d, "failed", f"규격 검사 오류 {len(errors)}건 — 고친 뒤 다시 package")
        print("\n".join("오류  " + e for e in errors))
        raise SystemExit(1)
    if plan and (manifest.get("id"), str(manifest.get("version"))) != (plan.get("appId"), plan.get("version")):
        set_stage(d, "failed", "moco.json의 id·version이 선택한 값과 다름")
        raise SystemExit("moco.json id/version이 plan과 다름")
    name = f"{manifest['id']}-{manifest['version']}.zip"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for p in sorted(app.rglob("*")):
            rel = p.relative_to(app)
            if p.is_file() and not any(part in ("node_modules", ".git", "__pycache__") for part in rel.parts) and p.name != ".DS_Store":
                z.write(p, f"{manifest['id']}/{rel.as_posix()}")
    for old in (d / "out").glob("*.zip"):
        old.unlink()
    (d / "out" / name).write_bytes(buf.getvalue())
    set_stage(d, "done", f"{name} 완성 · 경고 {len(warnings)}건")
    print(d / "out" / name)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("serve")
    s.add_argument("--port", type=int, default=8765)
    s.set_defaults(fn=cmd_serve)
    s = sub.add_parser("wait")
    s.add_argument("job", nargs="?")
    s.add_argument("--for", dest="on", choices=["upload", "plan"], required=True)
    s.add_argument("--timeout", type=int, default=3600)
    s.set_defaults(fn=cmd_wait)
    s = sub.add_parser("show")
    s.add_argument("job")
    s.set_defaults(fn=cmd_show)
    s = sub.add_parser("add-finding")
    s.add_argument("job")
    s.add_argument("--severity", required=True)
    s.add_argument("--category", default="에이전트 검토")
    s.add_argument("--title", required=True)
    s.add_argument("--file")
    s.add_argument("--line", type=int)
    s.add_argument("--evidence")
    s.add_argument("--detail")
    s.add_argument("--fix")
    s.add_argument("--no-fix", action="store_true")
    s.set_defaults(fn=cmd_add_finding)
    s = sub.add_parser("stage")
    s.add_argument("job")
    s.add_argument("stage")
    s.add_argument("--note")
    s.set_defaults(fn=cmd_stage)
    s = sub.add_parser("log")
    s.add_argument("job")
    s.add_argument("message")
    s.set_defaults(fn=cmd_log)
    s = sub.add_parser("cost")
    s.add_argument("job")
    s.add_argument("file")
    s.add_argument("--stage", choices=["before", "after"], required=True)
    s.add_argument("--participants", type=int)
    s.add_argument("--minutes", type=int)
    s.set_defaults(fn=cmd_cost)
    s = sub.add_parser("package")
    s.add_argument("job")
    s.add_argument("app")
    s.set_defaults(fn=cmd_package)
    a = p.parse_args()
    if a.cmd == "wait" and a.on == "plan" and not a.job:
        p.error("wait --for plan 에는 job이 필요함")
    a.fn(a)


if __name__ == "__main__":
    main()
