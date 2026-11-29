"""Check a workshop app (folder or .zip) against docs/apps and docs/security/data-protection.md.

Usage: python3 scripts/app_check.py <app-folder-or-zip> [--json]
Exit status 1 when any error is found. Files are only read, never executed or extracted.
"""
from pathlib import Path, PurePosixPath
import json
import re
import sys
import zipfile

MAX_TOTAL = 10 * 1024 * 1024
MAX_FILES = 300
ALLOWED_EXT = {".html", ".htm", ".css", ".js", ".mjs", ".json", ".svg", ".png", ".jpg", ".jpeg",
               ".gif", ".webp", ".ico", ".woff", ".woff2", ".ttf", ".otf", ".txt", ".md"}
TEXT_EXT = {".html", ".htm", ".css", ".js", ".mjs", ".json", ".svg", ".txt", ".md"}
SERVER_NAMES = {"server.js", "package.json", "package-lock.json", "requirements.txt", "dockerfile", "procfile"}
CAPABILITIES = {"ai", "sources", "db", "forms", "downloads"}
COMPAT = {"sample": "ai", "db": "db", "user": None, "downloads": "downloads"}
CDN_PINNED = [
    re.compile(r"^https://cdnjs\.cloudflare\.com/ajax/libs/[\w.-]+/\d+\.\d+\.\d+[\w.-]*/"),
    re.compile(r"^https://cdn\.jsdelivr\.net/npm/(@[\w.-]+/)?[\w.-]+@\d+\.\d+\.\d+[\w.-]*(/|$)"),
]
SECRETS = [
    (re.compile(r"sk-ant-[A-Za-z0-9_-]{12,}"), "Anthropic API 키"),
    (re.compile(r"\bsk-[A-Za-z0-9]{32,}"), "API 키 형태 문자열"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "AWS 액세스 키"),
    (re.compile(r"""(?i)(api[_-]?key|secret|token)\s*[:=]\s*['"][A-Za-z0-9_\-]{20,}['"]"""), "하드코딩된 비밀값"),
]
AI_HOSTS = re.compile(r"(?i)\b(api\.anthropic\.com|api\.openai\.com|generativelanguage\.googleapis\.com|[\w-]+\.openai\.azure\.com)\b")
NETWORK = re.compile(r"\b(fetch\s*\(|new\s+XMLHttpRequest|new\s+WebSocket|new\s+EventSource|navigator\.sendBeacon)")
REF_URL = re.compile(r"""(?i)(?:<script[^>]*\bsrc|<link[^>]*\bhref|<img[^>]*\bsrc|<iframe[^>]*\bsrc)\s*=\s*["'](https?:)?//([^"']+)["']|@import\s+(?:url\()?["']?(https?:)?//([^"')\s]+)|url\(\s*["']?(https?:)?//([^"')\s]+)""")
BLOB = re.compile(r"[A-Za-z0-9+/]{50000,}={0,2}")
DATA_URI = re.compile(r"data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)")
PII_ATTR = re.compile(r"""(?i)<input[^>]*\b(?:type\s*=\s*["']?(?:email|tel)\b|(?:name|id|autocomplete)\s*=\s*["']?(?:name|full-?name|user-?name|phone|tel|mobile|email|e-mail|address|birth\w*|bday|ssn|resident\w*)["'\s>])""")
PII_LABEL = re.compile(r"(?i)<label[^>]*>\s*(이름|성명|성함|연락처|전화번호|휴대폰(?:\s*번호)?|이메일|e-?mail|주민등록번호|생년월일|주소)\s*[:*]?\s*</label>")
PII_PLACEHOLDER = re.compile(r"""(?i)placeholder\s*=\s*["'][^"']*(성함|실명|연락처|전화번호|휴대폰|이메일 주소|주민등록번호|생년월일)[^"']*["']""")
PII_VALUES = [
    (re.compile(r"\b\d{6}-[1-4]\d{6}\b"), "주민등록번호 형태"),
    (re.compile(r"\b01[016789]-?\d{3,4}-?\d{4}\b"), "휴대전화 번호"),
    (re.compile(r"(?<![\w/])[\w.+-]+@[A-Za-z][\w-]*(\.[A-Za-z][\w-]*)*\.[A-Za-z]{2,}\b"), "이메일 주소"),
]
SDK_CALL = re.compile(r"\bmoco\.(ai|sources|db|forms|downloads)\b")
COMPAT_CALL = re.compile(r"""claude\??\.use\(\s*['"](\w+)['"]""")


def read_app(target):
    """Return {posix path: bytes} for a folder or zip, refusing unsafe entries."""
    files, problems = {}, []
    if target.is_dir():
        for path in sorted(target.rglob("*")):
            rel = path.relative_to(target).as_posix()
            if path.is_symlink():
                problems.append(f"{rel}: 심볼릭 링크는 올릴 수 없음")
            elif path.is_file() and not any(p in (".DS_Store", "__MACOSX") for p in rel.split("/")):
                files[rel] = path.read_bytes()
    else:
        with zipfile.ZipFile(target) as archive:
            infos = [i for i in archive.infolist() if not i.is_dir()]
            if sum(i.file_size for i in infos) > MAX_TOTAL:
                return files, [f"압축 해제 후 {MAX_TOTAL // 1024 // 1024}MB를 넘음"]
            for info in infos:
                name = PurePosixPath(info.filename)
                if name.is_absolute() or ".." in name.parts:
                    problems.append(f"{info.filename}: 압축 밖을 가리키는 경로")
                elif (info.external_attr >> 16) & 0o170000 == 0o120000:
                    problems.append(f"{info.filename}: 심볼릭 링크는 올릴 수 없음")
                elif not any(p in (".DS_Store", "__MACOSX") for p in name.parts):
                    files[name.as_posix()] = archive.read(info)
    # A zip made from a folder often wraps everything in one top-level directory.
    tops = {p.split("/", 1)[0] for p in files}
    if len(tops) == 1 and all("/" in p for p in files) and not any(p.endswith("manifest.json") and "/" not in p for p in files):
        top = tops.pop() + "/"
        files = {p[len(top):]: b for p, b in files.items()}
    return files, problems


def check_manifest(files, errors):
    raw = files.get("manifest.json")
    if raw is None:
        errors.append("manifest.json 없음 (docs/apps/manifest.schema.json)")
        return None
    try:
        m = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as e:
        errors.append(f"manifest.json을 읽을 수 없음: {e}")
        return None
    allowed = {"id", "name", "version", "entry", "sdk", "capabilities", "sources", "ai"}
    for key in set(m) - allowed:
        errors.append(f"manifest.json: 알 수 없는 항목 {key}")
    if not re.fullmatch(r"[a-z][a-z0-9-]{1,39}", str(m.get("id", ""))):
        errors.append("manifest.json: id는 영소문자로 시작하는 영소문자·숫자·하이픈 2~40자")
    if not str(m.get("name", "")).strip():
        errors.append("manifest.json: name 필요")
    if not re.fullmatch(r"\d+(\.\d+){0,2}", str(m.get("version", ""))):
        errors.append("manifest.json: version은 1, 1.2, 1.2.3 형식")
    if m.get("sdk") != "1":
        errors.append('manifest.json: sdk는 "1"')
    caps = m.get("capabilities")
    if not isinstance(caps, list) or set(caps) - CAPABILITIES:
        errors.append(f"manifest.json: capabilities는 {sorted(CAPABILITIES)} 중에서 선택")
    for sid in m.get("sources", []):
        if not re.fullmatch(r"[a-z][a-z0-9-]{1,63}", str(sid)):
            errors.append(f"manifest.json: 소스 ID 형식 오류 {sid}")
    ai = m.get("ai", {})
    if ai and (ai.get("format", "text") not in ("text", "json") or not 1 <= int(ai.get("maxTokens", 4096)) <= 8192):
        errors.append("manifest.json: ai.format은 text·json, ai.maxTokens는 1~8192")
    entry = m.get("entry", "index.html")
    if entry not in files:
        errors.append(f"manifest.json: entry {entry} 파일 없음")
    return m


def check(target):
    errors, warnings = [], []
    files, problems = read_app(target)
    errors += problems
    if len(files) > MAX_FILES:
        errors.append(f"파일 {len(files)}개 — {MAX_FILES}개 이하로 줄임")
    if sum(len(b) for b in files.values()) > MAX_TOTAL:
        errors.append(f"전체 크기 {MAX_TOTAL // 1024 // 1024}MB 초과")
    manifest = check_manifest(files, errors)
    caps = set(manifest.get("capabilities", [])) if manifest else set()
    used = set()
    for rel, data in files.items():
        name = PurePosixPath(rel)
        ext = name.suffix.lower()
        if name.name.lower() in SERVER_NAMES or name.name.lower().startswith(".env") or "server" in name.parts[:-1]:
            errors.append(f"{rel}: 서버 코드·설정은 올릴 수 없음 (정적 파일만)")
            continue
        if ext not in ALLOWED_EXT:
            errors.append(f"{rel}: 허용하지 않는 파일 형식 {ext or '(확장자 없음)'}")
            continue
        if ext not in TEXT_EXT:
            continue
        text = data.decode("utf-8", errors="replace")
        for rx, label in SECRETS:
            if rx.search(text):
                errors.append(f"{rel}: {label} 포함 — 키는 플랫폼 시크릿에만 둠")
        if hit := AI_HOSTS.search(text):
            errors.append(f"{rel}: 외부 AI 주소 {hit[1]} — moco.ai.ask를 씀")
        for m in REF_URL.finditer(text):
            url = "https://" + next(g for g in (m[2], m[4], m[6]) if g)
            if not any(rx.match(url) for rx in CDN_PINNED):
                errors.append(f"{rel}: 외부 리소스 {url[:90]} — 플랫폼 제공 경로나 cdnjs·jsdelivr 버전 고정 주소만 허용")
        if hit := NETWORK.search(text):
            warnings.append(f"{rel}: {hit[1].strip()} 사용 — 앱에서는 CSP로 차단됨. SDK로 바꿈")
        for m in DATA_URI.finditer(text):
            if not m[1].startswith(("image/", "font/")) and len(m[2]) > 50000:
                errors.append(f"{rel}: 내장 데이터 {m[1]} {len(m[2]) // 1024}KB — 자료는 소스 라이브러리에 등록하고 ID로 참조")
        stripped = DATA_URI.sub("", text)
        if hit := BLOB.search(stripped):
            errors.append(f"{rel}: base64 덩어리 {len(hit[0]) // 1024}KB 내장 — 자료는 소스 라이브러리에 등록하고 ID로 참조")
        if ext in (".html", ".htm", ".js", ".mjs"):
            for rx in (PII_ATTR, PII_LABEL, PII_PLACEHOLDER):
                if hit := rx.search(text):
                    errors.append(f"{rel}: 개인정보 입력란 {hit[0][:60]!r} — 참가자 개인정보는 받지 않음")
        for rx, label in PII_VALUES:
            if rx.search(stripped):
                warnings.append(f"{rel}: {label} 포함 — 실제 개인정보·고객 자료인지 확인")
        used |= set(SDK_CALL.findall(text))
        for name_ in COMPAT_CALL.findall(text):
            if name_ not in COMPAT:
                warnings.append(f"{rel}: claude.use('{name_}')는 호환층에 없음 — not_granted로 거부됨")
            elif COMPAT[name_]:
                used.add(COMPAT[name_])
    if manifest:
        for cap in sorted(used - caps):
            errors.append(f"manifest.json: 코드가 {cap}을 쓰지만 capabilities에 없음")
        if "sources" in caps and not manifest.get("sources"):
            errors.append("manifest.json: sources capability에는 sources 목록이 필요")
    return errors, warnings


def main():
    args = [a for a in sys.argv[1:] if a != "--json"]
    if len(args) != 1:
        sys.exit(__doc__.strip())
    target = Path(args[0])
    if not target.exists():
        sys.exit(f"{target}: 없음")
    errors, warnings = check(target)
    if "--json" in sys.argv:
        print(json.dumps({"ok": not errors, "errors": errors, "warnings": warnings}, ensure_ascii=False, indent=2))
    else:
        for e in errors:
            print("오류  " + e)
        for w in warnings:
            print("경고  " + w)
        print(f"{target}: " + ("게시 가능" if not errors else f"오류 {len(errors)}건") + (f", 경고 {len(warnings)}건" if warnings else ""))
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
