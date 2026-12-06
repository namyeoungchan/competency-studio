"""Check a container workshop app (folder or .zip) against docs/operations/container-apps.md.

Usage: python3 scripts/container_check.py <folder-or-zip> [--json]
Exit status 1 when any error is found. Files are only read, never built, executed or extracted.
Rules live in docs/apps/container-policy.json; browser files reuse scripts/app_check.py patterns.
"""
from pathlib import Path, PurePosixPath
import fnmatch
import json
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import app_check as ac  # noqa: E402

# 저장소에서는 docs/apps/, 스킬 폴더(convert-workshop-app)에 복사된 경우에는 옆의 policy/에서 읽는다
_BASE = Path(__file__).resolve().parents[1]
POLICY_PATH = next(p for p in (_BASE / "docs/apps/container-policy.json", _BASE / "policy/container-policy.json") if p.exists())
POLICY = json.loads(POLICY_PATH.read_text(encoding="utf-8"))
TEXT_EXT = {".js", ".mjs", ".cjs", ".ts", ".json", ".html", ".htm", ".css", ".md", ".txt", ".py", ".yml", ".yaml", ".toml", ".svg", ".sh", ""}
SERVER_EXT = {".js", ".mjs", ".cjs", ".ts", ".py"}
SECRET_NAME = re.compile(r"(?i)(key|secret|token|passw(or)?d)")
FROM_LINE = re.compile(r"(?i)^FROM\s+(?:--platform=\S+\s+)?(\S+)(?:\s+AS\s+(\S+))?\s*$")
DIGEST = re.compile(r"^(?P<name>[^@\s]+)@sha256:[0-9a-f]{64}$")
REMOTE_EXEC = re.compile(r"(?i)(curl|wget)[^|;&]*\|\s*(ba|z)?sh\b")
PRIVATE_KEY = re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |)PRIVATE KEY-----")
OUTBOUND = re.compile(r"""["'`](https?://(?!localhost|127\.0\.0\.1)[^"'`\s]+)""")


def instructions(text):
    """Dockerfile instructions with line continuations joined and comments dropped."""
    out, buf = [], ""
    for line in text.splitlines():
        s = line.strip()
        if not buf and (not s or s.startswith("#")):
            continue
        if s.endswith("\\"):
            buf += s[:-1] + " "
            continue
        buf += s
        if buf.strip():
            word, _, rest = buf.strip().partition(" ")
            out.append((word.upper(), rest.strip()))
        buf = ""
    return out


def check_dockerfile(text, files, errors, warnings):
    ins = instructions(text)
    stages, final_user, final_cmd = set(), None, False
    for word, rest in ins:
        if word == "FROM":
            m = FROM_LINE.match(f"FROM {rest}")
            if not m:
                errors.append(f"Dockerfile: FROM 형식 오류 {rest[:60]!r}")
                continue
            image, alias = m[1], m[2]
            if image in stages:
                pass
            elif (d := DIGEST.match(image)) is None:
                errors.append(f"Dockerfile: {image} — 베이스 이미지는 digest(@sha256:…)로 고정 [container]")
            elif d["name"] not in POLICY["baseImages"]:
                errors.append(f"Dockerfile: {d['name']}는 허용 베이스 이미지가 아님 ({', '.join(POLICY['baseImages'])}) [container]")
            if alias:
                stages.add(alias)
            final_user, final_cmd = None, False
        elif word == "ADD" and re.search(r"https?://", rest):
            errors.append("Dockerfile: ADD로 원격 파일을 받지 않음 — 소스에 넣고 COPY [container]")
        elif word == "RUN":
            if REMOTE_EXEC.search(rest):
                errors.append(f"Dockerfile: 원격 스크립트 실행 {rest[:60]!r} [container]")
            if re.search(r"\bnpm\s+(install|i)\b", rest) and "package-lock.json" in files:
                errors.append("Dockerfile: npm install 대신 npm ci로 lockfile 그대로 설치 [container]")
            if re.search(r"\bpip3?\s+install\b", rest) and "--require-hashes" not in rest:
                warnings.append("Dockerfile: pip install에 --require-hashes를 쓰면 의존성이 고정됨")
        elif word in ("ARG", "ENV"):
            for name, value in re.findall(r"([A-Za-z_][A-Za-z0-9_]*)(?:[= ]\s*(\S+))?", rest)[:1]:
                if name in POLICY["forbiddenEnv"]:
                    errors.append(f"Dockerfile: {name}는 컨테이너에 두지 않음 — AI는 게이트웨이로 [container]")
                elif SECRET_NAME.search(name) and value:
                    errors.append(f"Dockerfile: {word} {name}에 기본값을 넣지 않음 — 비밀값은 이미지에 남음 [container]")
        elif word == "COPY" and re.search(r"(^|\s)\.env(\s|$)", rest):
            errors.append("Dockerfile: .env를 이미지에 복사하지 않음 [container]")
        elif word == "USER":
            final_user = rest.split(":")[0].strip()
        elif word in ("CMD", "ENTRYPOINT"):
            final_cmd = True
    if not any(w == "FROM" for w, _ in ins):
        errors.append("Dockerfile: FROM 없음")
    if final_user in (None, "root", "0"):
        errors.append("Dockerfile: 마지막 단계에서 USER를 root가 아닌 사용자로 지정 [container]")
    if not final_cmd:
        errors.append("Dockerfile: 마지막 단계에 CMD 또는 ENTRYPOINT 필요")


def check(target):
    errors, warnings = [], []
    files, problems = ac.read_app(target, POLICY["limits"]["maxTotalBytes"])
    errors += problems
    if len(files) > POLICY["limits"]["maxFiles"]:
        errors.append(f"파일 {len(files)}개 — {POLICY['limits']['maxFiles']}개 이하")
    raw = files.get("moco.json")
    try:
        m = json.loads(raw.decode("utf-8")) if raw else None
    except (UnicodeDecodeError, json.JSONDecodeError) as e:
        m = None
        errors.append(f"moco.json을 읽을 수 없음: {e}")
    if raw is None:
        errors.append("moco.json 없음")
    m = m or {}
    if m.get("type") != "container":
        errors.append('moco.json: type은 "container"')
    if not re.fullmatch(r"[a-z][a-z0-9-]{1,39}", str(m.get("id", ""))):
        errors.append("moco.json: id는 영소문자로 시작하는 영소문자·숫자·하이픈 2~40자")
    if not re.fullmatch(r"\d+(\.\d+){0,2}", str(m.get("version", ""))):
        errors.append("moco.json: version은 1, 1.2, 1.2.3 형식")
    if set(m.get("capabilities", [])) - set(POLICY["capabilities"]):
        errors.append(f"moco.json: capabilities는 {POLICY['capabilities']} 중에서")
    if m.get("plan", "starter") not in POLICY["plans"]:
        errors.append(f"moco.json: plan은 {POLICY['plans']} 중에서")
    if m.get("health", POLICY["health"]) != POLICY["health"]:
        errors.append(f"moco.json: health는 {POLICY['health']}")
    static = str(m.get("static", "public")).strip("/") + "/"
    dockerfile = m.get("dockerfile", "Dockerfile")
    if dockerfile not in files:
        errors.append(f"{dockerfile} 없음")
    else:
        check_dockerfile(files[dockerfile].decode("utf-8", errors="replace"), files, errors, warnings)
    if "package.json" in files and "package-lock.json" not in files:
        errors.append("package.json에는 package-lock.json이 함께 있어야 함 (npm ci)")
    server_text, big_server_data = "", []
    for rel, data in files.items():
        name = PurePosixPath(rel)
        if any(fnmatch.fnmatch(name.name, pat) for pat in POLICY["forbiddenFiles"]):
            errors.append(f"{rel}: 올릴 수 없는 파일 (비밀값·자격 증명) [container]")
            continue
        if len(data) > POLICY["limits"]["maxFileBytes"]:
            errors.append(f"{rel}: 파일 하나가 {POLICY['limits']['maxFileBytes'] // 1024 // 1024}MB를 넘음")
        ext = name.suffix.lower()
        if ext not in TEXT_EXT:
            continue
        text = data.decode("utf-8", errors="replace")
        for rx, label in ac.SECRETS:
            if rx.search(text):
                errors.append(f"{rel}: {label} 포함 — 비밀값은 플랫폼 secrets로 [container]")
        if PRIVATE_KEY.search(text):
            errors.append(f"{rel}: 개인 키 포함")
        if hit := ac.AI_HOSTS.search(text):
            errors.append(f"{rel}: 외부 AI 주소 {hit[1]} — AI는 MOCO_GATEWAY_URL로만 [container]")
        for env in POLICY["forbiddenEnv"] if ext in SERVER_EXT | {".sh", ".html", ".htm"} else ():
            if re.search(rf"\b{env}\b", text) and rel != dockerfile:
                errors.append(f"{rel}: {env}를 읽지 않음 — 컨테이너에는 주지 않는 값 [container]")
        in_static = rel.startswith(static)
        if in_static and ext in (".html", ".htm", ".js", ".mjs"):
            for lit in ac.TEMPLATE_LITERAL.finditer(text):
                if len(lit[0]) >= 400 and ac.PROMPT_MARK.search(lit[0]):
                    errors.append(f"{rel}:{text.count(chr(10), 0, lit.start()) + 1}: 브라우저로 내려가는 파일에 프롬프트 문구 — 서버 코드로 옮김 [server-templates]")
            for rx in (ac.PII_ATTR, ac.PII_LABEL, ac.PII_PLACEHOLDER):
                if hit := rx.search(text):
                    errors.append(f"{rel}: 개인정보 입력란 {hit[0][:50]!r} [no-pii]")
            for mm in ac.REF_URL.finditer(text):
                url = "https://" + next(g for g in (mm[2], mm[4], mm[6]) if g)
                if not any(rx.match(url) for rx in ac.CDN_PINNED):
                    errors.append(f"{rel}: 외부 리소스 {url[:80]} — 이미지 안에 넣어 직접 제공 [resources]")
        blob = ac.BLOB.search(ac.DATA_URI.sub("", text))
        if blob and in_static:
            errors.append(f"{rel}: 브라우저로 내려가는 파일에 base64 자료 {len(blob[0]) // 1024}KB — 서버 쪽에 두거나 소스 라이브러리로 [no-embedded-data]")
        elif blob or (ext == ".json" and len(data) > 200_000):
            big_server_data.append(rel)
        if ext in SERVER_EXT and not in_static:
            server_text += text + "\n"
            for url in {u for u in OUTBOUND.findall(text)}:
                warnings.append(f"{rel}: 외부 주소 {url[:70]} — 게이트웨이 밖으로 보내는 요청은 리뷰에서 확인")
    if big_server_data and not m.get("serverData"):
        errors.append(f"서버 쪽 내장 자료 {', '.join(big_server_data[:3])} — moco.json serverData에 출처·승인 근거를 적음 (운영자 승인 필요)")
    elif m.get("serverData"):
        warnings.append(f"서버 쪽 내장 자료 선언: {m['serverData'] if isinstance(m['serverData'], str) else '있음'} — 운영자 승인 때 출처 확인")
    if POLICY["health"] not in server_text:
        errors.append(f"서버 코드에 {POLICY['health']} 응답이 없음")
    if not re.search(r"process\.env\.PORT|os\.environ(?:\.get)?\(?\[?[\"']PORT", server_text):
        errors.append("서버가 PORT 환경 변수로 대기해야 함")
    if "MOCO_GATEWAY_URL" not in server_text and "ai" in m.get("capabilities", []):
        errors.append("capabilities에 ai가 있지만 서버 코드가 MOCO_GATEWAY_URL을 쓰지 않음")
    return errors, warnings, m


def main():
    args = [a for a in sys.argv[1:] if a != "--json"]
    if len(args) != 1:
        sys.exit(__doc__.strip())
    target = Path(args[0])
    if not target.exists():
        sys.exit(f"{target}: 없음")
    errors, warnings, m = check(target)
    if "--json" in sys.argv:
        print(json.dumps({"ok": not errors, "app": m.get("id"), "version": m.get("version"), "errors": errors, "warnings": warnings}, ensure_ascii=False, indent=2))
    else:
        for e in errors:
            print("오류  " + e)
        for w in warnings:
            print("경고  " + w)
        print(f"{target}: " + ("빌드 가능" if not errors else f"오류 {len(errors)}건") + (f", 경고 {len(warnings)}건" if warnings else ""))
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
