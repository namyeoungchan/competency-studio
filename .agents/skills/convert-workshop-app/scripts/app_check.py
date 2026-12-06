"""Check a workshop app (folder or .zip) against docs/apps and docs/security/data-protection.md.

Usage: python3 scripts/app_check.py <app-folder-or-zip> [--json] [--package OUT.zip]
       python3 scripts/app_check.py --prompts <prompts-folder>   (templates not shipped in an app, e.g. the spec builder's)
Exit status 1 when any error is found. Files are only read, never executed or extracted.
--package writes an upload zip only when the check passes.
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
SPEC_FILE = "app-spec.json"  # holds prompt task text; never shipped in a package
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
MAX_ASSET = 2 * 1024 * 1024
MAGIC = {".png": (b"\x89PNG\r\n\x1a\n",), ".jpg": (b"\xff\xd8\xff",), ".jpeg": (b"\xff\xd8\xff",), ".gif": (b"GIF87a", b"GIF89a"),
         ".ico": (b"\x00\x00\x01\x00",), ".woff": (b"wOFF",), ".woff2": (b"wOF2",), ".ttf": (b"\x00\x01\x00\x00", b"true"), ".otf": (b"OTTO",)}
SVG_UNSAFE = re.compile(r"""(?i)<script|\son\w+\s*=|javascript:|<foreignObject|<iframe|<embed|<object|(?:xlink:)?href\s*=\s*["']\s*(?:https?:|//)|@import|url\(\s*["']?\s*(?:https?:|//)""")
CSS_UNSAFE = re.compile(r"""(?i)@import|expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding|</?(?:style|script)|url\(\s*["']?\s*(?!data:image/|data:font/|assets/|\./assets/|/_moco/)[^)]*\)""")
STYLE_BLOCK = re.compile(r"<style[^>]*>(.*?)</style>", re.S | re.I)
UI_FILE = re.compile(r"\s*window\.MOCO_UI\s*=\s*(\{.*\})\s*;?\s*", re.S)
BLOCKS_SCHEMA = Path(__file__).resolve().parents[1] / ".agents/skills/build-workshop-app/assets/app-skeleton/blocks.schema.json"
SDK_CALL = re.compile(r"\bmoco\.(ai|sources|db|forms|downloads)\b")
TEMPLATE_LITERAL = re.compile(r"`(?:[^`\\]|\\.)*`", re.S)
PROMPT_MARK = re.compile(r"<[가-힣][가-힣A-Za-z0-9 ·]{0,20}>|출력 형식|반드시 JSON")
FREEFORM = re.compile(r"moco\.ai\.ask\(\s*\{[^}]*?\bprompt\s*:", re.S)
TEMPLATE_CALL = re.compile(r"""\btemplate\s*:\s*['"]([a-z][a-z0-9-]{1,39})['"]""")
TOKEN = re.compile(r"\{\{\s*([#^/>]?)\s*([\w.-]+)\s*\}\}|<(/?)([^<>\s/!][^<>\n]{0,30})>")
VAR_TYPES = {"string", "number", "boolean", "enum", "list"}
COMPAT_CALL = re.compile(r"""claude\??\.use\(\s*['"](\w+)['"]""")


def read_app(target, max_total=MAX_TOTAL):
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
            if sum(i.file_size for i in infos) > max_total:
                return files, [f"압축 해제 후 {max_total // 1024 // 1024}MB를 넘음"]
            if any(i.compress_size and i.file_size / i.compress_size > 200 for i in infos):
                return files, ["압축률이 비정상적으로 높은 파일이 있음 (압축 폭탄 의심)"]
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
    allowed = {"id", "name", "version", "entry", "sdk", "capabilities", "templates", "sources", "ai", "limits"}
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
    for key in set(ai) - {"maxTokens", "freeform"}:
        errors.append(f"manifest.json: ai.{key}은 쓰지 않음 (출력 형식은 템플릿마다 정함)")
    if not isinstance(ai.get("maxTokens", 4096), int) or not 1 <= ai.get("maxTokens", 4096) <= 8192:
        errors.append("manifest.json: ai.maxTokens는 1~8192 정수")
    for tid in m.get("templates", []):
        if not re.fullmatch(r"[a-z][a-z0-9-]{1,39}", str(tid)):
            errors.append(f"manifest.json: 템플릿 ID 형식 오류 {tid}")
    entry = m.get("entry", "index.html")
    if entry not in files:
        errors.append(f"manifest.json: entry {entry} 파일 없음")
    return m


def check_var(path, spec, errors, item=False):
    kind = spec.get("type") if isinstance(spec, dict) else None
    if kind not in VAR_TYPES or (item and kind == "list"):
        errors.append(f"{path}: type은 {'string·number·boolean·enum' if item else 'string·number·boolean·enum·list'}")
    elif kind == "string" and not (isinstance(spec.get("maxLength"), int) and 1 <= spec["maxLength"] <= 20000):
        errors.append(f"{path}: 문자열 변수에는 maxLength(1~20000) 필수")
    elif kind == "enum" and not (isinstance(spec.get("values"), list) and spec["values"]):
        errors.append(f"{path}: enum에는 values 목록 필수")
    elif kind == "list":
        if not (isinstance(spec.get("maxItems"), int) and 1 <= spec["maxItems"] <= 200):
            errors.append(f"{path}: 목록 변수에는 maxItems(1~200) 필수")
        fields = spec.get("item")
        if not isinstance(fields, dict) or not fields:
            errors.append(f"{path}: 목록 변수에는 item 필드 선언 필수")
        else:
            for name, sub in fields.items():
                check_var(f"{path}.{name}", sub, errors, item=True)
    return kind


def check_body(tid, body, meta, kinds, partials, errors, warnings):
    """Placeholders must be declared, sections balanced, and untrusted text kept inside XML tags."""
    where = f"prompts/{tid}.md"
    tags, sections, used = [], [], set()
    for m in TOKEN.finditer(body):
        if m[4] is not None:
            name = m[4].strip()
            if m[3]:
                if tags and tags[-1] == name:
                    tags.pop()
                else:
                    errors.append(f"{where}: </{name}> 짝이 맞지 않음")
            else:
                tags.append(name)
            continue
        op, name = m[1], m[2]
        item = sections[-1][2] if sections and sections[-1][1] == "list" else {}
        if op == ">":
            if name not in meta.get("partials", []) or name not in partials:
                errors.append(f"{where}: partial {name}이 메타 partials나 _partials/에 없음")
        elif op in "#^" and op:
            kind = kinds.get(name, ("",))[0]
            if kind not in ("boolean", "list"):
                errors.append(f"{where}: 섹션 {{{{{op}{name}}}}}은 boolean·list 변수만")
            if kind == "list" and not tags:
                errors.append(f"{where}: 목록 {name}이 <태그> 밖에 있음 — 참가자 입력은 태그 안에만 둠")
            sections.append((name, kind, kinds.get(name, ("", {}))[1] if kind == "list" else {}))
            used.add(name)
        elif op == "/":
            if not sections or sections[-1][0] != name:
                errors.append(f"{where}: {{{{/{name}}}}} 짝이 맞지 않음")
            else:
                sections.pop()
        elif name == "sources":
            if "sources" not in meta:
                errors.append(f"{where}: {{{{sources}}}}를 쓰려면 메타에 sources 필요")
            if not tags:
                errors.append(f"{where}: {{{{sources}}}}가 <태그> 밖에 있음")
        elif name in item:
            if item[name].get("type") == "string" and not tags:
                errors.append(f"{where}: {name}이 <태그> 밖에 있음 — 참가자 입력은 태그 안에만 둠")
        elif name in kinds:
            used.add(name)
            if kinds[name][0] == "list":
                errors.append(f"{where}: 목록 {name}은 {{{{#{name}}}}}…{{{{/{name}}}}}로 씀")
            elif kinds[name][0] == "string" and not tags:
                errors.append(f"{where}: {name}이 <태그> 밖에 있음 — 참가자 입력은 태그 안에만 둠")
        else:
            errors.append(f"{where}: 선언되지 않은 변수 {name}")
    for name in tags:
        errors.append(f"{where}: <{name}> 닫히지 않음")
    for name, *_ in sections:
        errors.append(f"{where}: {{{{#{name}}}}} 닫히지 않음")
    for name in sorted(set(kinds) - used):
        warnings.append(f"{where}: 변수 {name}을 본문에서 쓰지 않음")


def check_templates(files, manifest, errors, warnings):
    prompts = {p[len("prompts/"):]: b for p, b in files.items() if p.startswith("prompts/")}
    declared = set(manifest.get("templates", [])) if manifest else set()
    if prompts and manifest and "ai" not in manifest.get("capabilities", []):
        errors.append("manifest.json: prompts/가 있으면 capabilities에 ai 필요")
    partials, ids = {}, set()
    for rel, data in prompts.items():
        if rel.startswith("_partials/"):
            if re.fullmatch(r"_partials/[a-z][a-z0-9-]{0,39}\.md", rel):
                partials[rel[10:-3]] = data
            else:
                errors.append(f"prompts/{rel}: partial 이름은 _partials/<영소문자-하이픈>.md")
        elif m := re.fullmatch(r"([a-z][a-z0-9-]{1,39})\.(json|md|cases\.json)", rel):
            ids.add(m[1])
        else:
            errors.append(f"prompts/{rel}: 템플릿 파일은 <ID>.json·<ID>.md·<ID>.cases.json")
    cap = (manifest or {}).get("ai", {}).get("maxTokens", 4096)
    for tid in sorted(ids):
        meta_raw, body_raw = prompts.get(f"{tid}.json"), prompts.get(f"{tid}.md")
        if meta_raw is None or body_raw is None:
            errors.append(f"prompts/{tid}: .json과 .md가 함께 있어야 함")
            continue
        try:
            meta = json.loads(meta_raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as e:
            errors.append(f"prompts/{tid}.json을 읽을 수 없음: {e}")
            continue
        where = f"prompts/{tid}.json"
        for key in set(meta) - {"id", "version", "title", "partials", "vars", "sources", "output", "maxTokens"}:
            errors.append(f"{where}: 알 수 없는 항목 {key}")
        if meta.get("id") != tid:
            errors.append(f"{where}: id가 파일 이름과 다름")
        if not re.fullmatch(r"\d+(\.\d+){0,2}", str(meta.get("version", ""))):
            errors.append(f"{where}: version은 1, 1.2, 1.2.3 형식")
        kinds = {}
        for name, spec in (meta.get("vars") or {}).items():
            if name == "sources" or not re.fullmatch(r"[A-Za-z][\w-]{0,39}", name):
                errors.append(f"{where}: 변수 이름 {name} 사용 불가")
            kinds[name] = (check_var(f"{where}: vars.{name}", spec, errors), spec.get("item", {}) if isinstance(spec, dict) else {})
        if "sources" in meta and not (isinstance(meta["sources"], dict) and isinstance(meta["sources"].get("maxChars"), int)
                                      and 1 <= meta["sources"]["maxChars"] <= 50000):
            errors.append(f"{where}: sources.maxChars(1~50000) 필수")
        out = meta.get("output") or {}
        if out.get("format") not in ("text", "json"):
            errors.append(f"{where}: output.format은 text·json")
        elif out["format"] == "json" and not (isinstance(out.get("schema"), dict) and out["schema"].get("type")):
            errors.append(f"{where}: JSON 출력에는 output.schema 필수 — 서버가 응답을 검증함")
        if not (isinstance(meta.get("maxTokens"), int) and 1 <= meta["maxTokens"] <= cap):
            errors.append(f"{where}: maxTokens는 1~{cap}(매니페스트 ai.maxTokens 이하)")
        check_body(tid, body_raw.decode("utf-8", errors="replace"), meta, kinds, partials, errors, warnings)
        cases_raw = prompts.get(f"{tid}.cases.json")
        if cases_raw is None:
            warnings.append(f"prompts/{tid}.cases.json 없음 — 미리보기에서 돌릴 사례를 3개 이상 둠")
        else:
            try:
                cases = json.loads(cases_raw.decode("utf-8"))
                assert isinstance(cases, list)
            except (UnicodeDecodeError, json.JSONDecodeError, AssertionError):
                errors.append(f"prompts/{tid}.cases.json은 사례 객체의 배열이어야 함")
                cases = []
            if 0 < len(cases) < 3:
                warnings.append(f"prompts/{tid}.cases.json: 사례 {len(cases)}개 — 정상·경계·악성 3개 이상 권장")
            if cases and not any(c.get("attack") for c in cases if isinstance(c, dict)):
                warnings.append(f"prompts/{tid}.cases.json: 악성 입력 사례(attack: true) 없음")
            for c in cases:
                for name in set((c.get("vars") or {}) if isinstance(c, dict) else {}) - set(kinds):
                    errors.append(f"prompts/{tid}.cases.json: {c.get('name', '?')} — 선언되지 않은 변수 {name}")
        if manifest and tid not in declared:
            errors.append(f"manifest.json: 템플릿 {tid}가 templates에 없음")
    for tid in sorted(declared - ids):
        errors.append(f"manifest.json: 템플릿 {tid}의 prompts/{tid}.json·.md 없음")
    return ids


def check_constraints(files, manifest, errors):
    """Enforce the adjustable constraints the admin set in app-spec.json (docs/apps/constraints.json)."""
    if SPEC_FILE not in files or not manifest:
        return
    try:
        spec = json.loads(files[SPEC_FILE].decode("utf-8"))
        source = json.loads((Path(__file__).resolve().parents[1] / "docs/apps/constraints.json").read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as e:
        errors.append(f"{SPEC_FILE}·constraints.json을 읽을 수 없음: {e}")
        return
    k = {key: v["default"] for key, v in source["adjustable"].items()}
    k.update(spec.get("constraints", {}))
    for cap in sorted(set(manifest.get("capabilities", [])) - set(k["capabilities"])):
        errors.append(f"[capabilities] 설계 제약에서 꺼진 기능 {cap}을 매니페스트가 씀")
    if manifest.get("ai", {}).get("maxTokens", 4096) > k["maxTokens"]:
        errors.append(f"[maxTokens] 매니페스트 ai.maxTokens가 설계 제약 {k['maxTokens']}을 넘음")
    if manifest.get("ai", {}).get("freeform") and not k["freeform"]:
        errors.append("[freeform] 설계 제약에서 자유 프롬프트가 꺼져 있음")
    if len(manifest.get("templates", [])) > k["maxTemplates"]:
        errors.append(f"[maxTemplates] 템플릿 {len(manifest['templates'])}개 — 최대 {k['maxTemplates']}개")
    if len(spec.get("steps", [])) > k["maxSteps"]:
        errors.append(f"[maxSteps] 단계 {len(spec['steps'])}개 — 최대 {k['maxSteps']}개")
    ui_raw = files.get("ui.js")
    if ui_raw and (m := UI_FILE.fullmatch(ui_raw.decode("utf-8", errors="replace"))):
        try:
            pages = json.loads(m[1]).get("pages", [])
        except json.JSONDecodeError:
            pages = []
        if len(pages) > k["maxPages"]:
            errors.append(f"[maxPages] 화면 {len(pages)}개 — 최대 {k['maxPages']}개")
    for sid in sorted(set(manifest.get("sources", [])) - set(k["sources"])):
        errors.append(f"[sources] 소스 {sid}는 설계 제약의 참조 가능 소스에 없음")
    limit = manifest.get("limits", {}).get("aiCallsPerParticipant", 0)
    if k["aiCallsPerParticipant"] and not 0 < limit <= k["aiCallsPerParticipant"]:
        errors.append(f"[aiCallsPerParticipant] 매니페스트 limits.aiCallsPerParticipant를 1~{k['aiCallsPerParticipant']}로 적음")
    for rel, data in files.items():
        if rel.startswith("prompts/") and rel.endswith(".json") and not rel.endswith(".cases.json"):
            try:
                meta = json.loads(data.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                continue
            for name, spec_ in (meta.get("vars") or {}).items():
                for field, sub in [(name, spec_), *((f"{name}.{f}", x) for f, x in (spec_.get("item") or {}).items())]:
                    if isinstance(sub, dict) and sub.get("maxLength", 0) > k["maxInputLength"]:
                        errors.append(f"[maxInputLength] {rel}: {field} maxLength가 {k['maxInputLength']}자를 넘음")
        elif rel.endswith((".html", ".htm", ".js", ".mjs")) and not rel.startswith("prompts/"):
            text = data.decode("utf-8", errors="replace")
            if not k["fileUpload"] and re.search(r"""type\s*=\s*["']?file\b|/_moco/vendor/(pdfjs|mammoth|jszip)@""", text):
                errors.append(f"[fileUpload] {rel}: 파일 업로드가 꺼져 있는데 파일 입력·문서 읽기 라이브러리를 씀")
            for fmt in ("xlsx", "csv"):
                if fmt not in k["exports"] and re.search(rf"""type\s*:\s*['"]{fmt}['"]|\.{fmt}['"]""", text):
                    errors.append(f"[exports] {rel}: {fmt} 내려받기는 설계 제약에서 꺼져 있음")


def check_ui(files, errors):
    """ui.js holds only window.MOCO_UI = {pages}; validate it with the same rules as blocks.js."""
    raw = files.get("ui.js")
    if raw is None:
        return
    m = UI_FILE.fullmatch(raw.decode("utf-8", errors="replace"))
    if not m:
        errors.append("ui.js: window.MOCO_UI = {…}; 한 줄 대입만 둠 (다른 코드 금지)")
        return
    try:
        ui = json.loads(m[1])
        schema = json.loads(BLOCKS_SCHEMA.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        errors.append(f"ui.js·blocks.schema.json을 읽을 수 없음: {e}")
        return
    ident = re.compile(r"[a-z][a-z0-9-]{0,39}")
    assets = {}
    for key in set(ui) - {"pages", "assets"} if isinstance(ui, dict) else ():
        errors.append(f"ui.js: 알 수 없는 항목 {key}")
    for aid, a in ((ui.get("assets") or {}) if isinstance(ui, dict) else {}).items():
        src = a.get("src", "") if isinstance(a, dict) else ""
        if not ident.fullmatch(aid) or not re.fullmatch(r"assets/[a-z][a-z0-9-]*\.(webp|svg|png|jpg)", src) or src not in files:
            errors.append(f"ui.js: 이미지 {aid}의 src는 assets/ 안의 실제 파일이어야 함")
        elif len(str(a.get("alt", ""))) > 200:
            errors.append(f"ui.js: 이미지 {aid}의 alt는 200자 이하")
        else:
            assets[aid] = src
    pages = ui.get("pages") if isinstance(ui, dict) else None
    if not isinstance(pages, list) or not pages:
        errors.append("ui.js: pages가 하나 이상 필요")
        return
    page_ids = {p.get("id") for p in pages if isinstance(p, dict)}
    for i, page in enumerate(pages, 1):
        at = f"ui.js 화면 {i}"
        if not ident.fullmatch(str(page.get("id", ""))):
            errors.append(f"{at}: ID 형식 오류")
        for j, b in enumerate(page.get("blocks") or [], 1):
            bt, d = f"{at} 블록 {j}", schema["types"].get(b.get("type"))
            if not d:
                errors.append(f"{bt}: 알 수 없는 블록 {str(b.get('type'))[:20]} [blocks]")
                continue
            for key, allowed in (("variant", d["variants"]), ("span", schema["spans"]), ("tone", schema["tones"]), ("pad", schema["pads"])):
                if key in b and b[key] not in allowed:
                    errors.append(f"{bt}: {key} {b[key]} 없음")
            if "className" in b and not re.fullmatch(r"[a-z][a-z0-9-]{0,30}( [a-z][a-z0-9-]{0,30}){0,3}", str(b["className"])):
                errors.append(f"{bt}: className은 영소문자·하이픈")
            for key in set(b) - {"type", "variant", "span", "tone", "pad", "className", "props", "id"}:
                errors.append(f"{bt}: 알 수 없는 항목 {key}")
            for k, v in (b.get("props") or {}).items():
                f = d["fields"].get(k)
                if not f:
                    errors.append(f"{bt}: 알 수 없는 속성 {k}")
                elif f["type"] in ("text", "textarea") and (not isinstance(v, str) or len(v) > f["max"]):
                    errors.append(f"{bt}: {f['label']}은 {f['max']}자 이하 글자")
                elif f["type"] == "asset" and v and v not in assets:
                    errors.append(f"{bt}: {f['label']} {v}는 ui.js assets에 없는 이미지")
                elif f["type"] == "select" and str(v) not in f["options"]:
                    errors.append(f"{bt}: {f['label']} 값 오류")
                elif f["type"] in ("buttons", "items"):
                    if not isinstance(v, list) or len(v) > f.get("maxItems", 3):
                        errors.append(f"{bt}: {f['label']}은 {f.get('maxItems', 3)}개 이하")
                        continue
                    for n, it in enumerate(v, 1):
                        if f["type"] == "buttons":
                            if not isinstance(it.get("label"), str) or len(it["label"]) > 30:
                                errors.append(f"{bt}: 버튼 {n} 문구는 30자 이하")
                            if it.get("to") and it["to"] not in page_ids:
                                errors.append(f"{bt}: 버튼 {n}이 없는 화면 {it['to']}로 감")
                            for key in set(it) - {"label", "to", "action", "style", "arrow"}:
                                errors.append(f"{bt}: 버튼 {n}의 알 수 없는 항목 {key}")
                        else:
                            for ik, iv in it.items():
                                sf = f["fields"].get(ik)
                                if not sf:
                                    errors.append(f"{bt}: 항목 {n}의 알 수 없는 속성 {ik}")
                                elif sf["type"] == "asset" and iv and iv not in assets:
                                    errors.append(f"{bt}: 항목 {n}의 이미지 {iv}는 ui.js assets에 없음")
                                elif sf["type"] != "asset" and (not isinstance(iv, str) or len(iv) > sf["max"]):
                                    errors.append(f"{bt}: 항목 {n}의 {sf['label']} 값 오류")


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
    used, freeform, template_calls = set(), set(), set()
    templates = check_templates(files, manifest, errors, warnings)
    check_constraints(files, manifest, errors)
    check_ui(files, errors)
    if SPEC_FILE in files:
        warnings.append(f"{SPEC_FILE}: 프롬프트 과제가 들어 있어 --package가 제외함 — 직접 압축해 올리지 않음")
    for rel, data in files.items():
        if rel == SPEC_FILE:
            continue
        name = PurePosixPath(rel)
        ext = name.suffix.lower()
        if name.name.lower() in SERVER_NAMES or name.name.lower().startswith(".env") or "server" in name.parts[:-1]:
            errors.append(f"{rel}: 서버 코드·설정은 올릴 수 없음 (정적 파일만)")
            continue
        if ext not in ALLOWED_EXT:
            errors.append(f"{rel}: 허용하지 않는 파일 형식 {ext or '(확장자 없음)'}")
            continue
        if ext not in TEXT_EXT:
            if len(data) > MAX_ASSET:
                errors.append(f"{rel}: {len(data) // 1024}KB — 이미지·글꼴은 1개 2MB 이하 [assets]")
            if ext == ".webp" and not (data[:4] == b"RIFF" and data[8:12] == b"WEBP") or ext in MAGIC and not data.startswith(MAGIC[ext]):
                errors.append(f"{rel}: 확장자와 실제 파일 형식이 다름 [assets]")
            continue
        if ext == ".svg":
            if len(data) > MAX_ASSET:
                errors.append(f"{rel}: {len(data) // 1024}KB — SVG는 2MB 이하 [assets]")
            if hit := SVG_UNSAFE.search(data.decode("utf-8", errors="replace")):
                errors.append(f"{rel}: SVG에 스크립트·이벤트·외부 참조 {hit[0].strip()!r} — 그림 요소만 남김 [assets]")
        text = data.decode("utf-8", errors="replace")
        in_prompts = rel.startswith("prompts/")
        for rx, label in SECRETS:
            if rx.search(text):
                errors.append(f"{rel}: {label} 포함 — 키는 플랫폼 시크릿에만 둠")
        if in_prompts:
            for rx, label in PII_VALUES:
                if rx.search(text):
                    warnings.append(f"{rel}: {label} 포함 — 템플릿에 실제 개인정보·고객 자료를 넣지 않음")
            continue
        if hit := AI_HOSTS.search(text):
            errors.append(f"{rel}: 외부 AI 주소 {hit[1]} — moco.ai.ask를 씀")
        for m in REF_URL.finditer(text):
            url = "https://" + next(g for g in (m[2], m[4], m[6]) if g)
            if not any(rx.match(url) for rx in CDN_PINNED):
                errors.append(f"{rel}: 외부 리소스 {url[:90]} — 플랫폼 제공 경로나 cdnjs·jsdelivr 버전 고정 주소만 허용")
        css_parts = [text] if ext == ".css" else STYLE_BLOCK.findall(text) if ext in (".html", ".htm") else []
        for css in css_parts:
            if hit := CSS_UNSAFE.search(re.sub(r"/\*.*?\*/", "", css, flags=re.S)):
                errors.append(f"{rel}: CSS에 허용되지 않는 구문 {hit[0][:40]!r} — 외부 url()·@import·expression·스크립트 금지 [css]")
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
        if ext in (".html", ".htm", ".js", ".mjs"):
            for lit in TEMPLATE_LITERAL.finditer(text):
                if len(lit[0]) >= 400 and PROMPT_MARK.search(lit[0]):
                    line = text.count("\n", 0, lit.start()) + 1
                    errors.append(f"{rel}:{line}: 앱 코드에 프롬프트 문구가 있음 — prompts/<ID>.md 템플릿으로 옮기고 moco.ai.ask({{ template, vars }})로 부름")
            if FREEFORM.search(text):
                freeform.add(rel)
            template_calls.update(TEMPLATE_CALL.findall(text))
        used |= set(SDK_CALL.findall(text))
        for name_ in COMPAT_CALL.findall(text):
            if name_ not in COMPAT:
                warnings.append(f"{rel}: claude.use('{name_}')는 호환층에 없음 — not_granted로 거부됨")
            elif COMPAT[name_]:
                used.add(COMPAT[name_])
                if name_ == "sample":
                    freeform.add(rel)
    if manifest:
        for cap in sorted(used - caps):
            errors.append(f"manifest.json: 코드가 {cap}을 쓰지만 capabilities에 없음")
        if "sources" in caps and not manifest.get("sources"):
            errors.append("manifest.json: sources capability에는 sources 목록이 필요")
        if freeform and not manifest.get("ai", {}).get("freeform"):
            for rel in sorted(freeform):
                errors.append(f"{rel}: 자유 프롬프트(moco.ai.ask({{ prompt }}) 또는 claude.use('sample')) — 템플릿을 쓰거나, AI 실습 앱이면 ai.freeform: true로 선언하고 승인받음")
        elif freeform:
            warnings.append("manifest.json: ai.freeform 사용 — 관리자 승인이 필요하고, 입력은 마스킹·예산만 적용됨")
        for tid in sorted(template_calls - templates):
            errors.append(f"코드가 템플릿 {tid}를 부르지만 prompts/{tid}가 없음")
    return errors, warnings


def check_prompts_only(folder):
    errors, warnings = [], []
    files = {"prompts/" + p.relative_to(folder).as_posix(): p.read_bytes() for p in sorted(folder.rglob("*")) if p.is_file()}
    ids = {re.sub(r"\.(cases\.json|json|md)$", "", r[8:]) for r in files if not r.startswith("prompts/_partials/")}
    manifest = {"capabilities": ["ai"], "templates": sorted(ids), "ai": {"maxTokens": 8192}}
    check_templates(files, manifest, errors, warnings)
    for rel, data in files.items():
        text = data.decode("utf-8", errors="replace")
        for rx, label in SECRETS:
            if rx.search(text):
                errors.append(f"{rel}: {label} 포함")
    return errors, warnings


def main():
    if "--prompts" in sys.argv:
        folder = Path(sys.argv[sys.argv.index("--prompts") + 1])
        errors, warnings = check_prompts_only(folder)
        for e in errors:
            print("오류  " + e)
        for w in warnings:
            print("경고  " + w)
        print(f"{folder}: " + ("템플릿 통과" if not errors else f"오류 {len(errors)}건"))
        sys.exit(1 if errors else 0)
    args = [a for i, a in enumerate(sys.argv[1:], 1) if a != "--json" and a != "--package" and sys.argv[i - 1] != "--package"]
    if len(args) != 1:
        sys.exit(__doc__.strip())
    target = Path(args[0])
    if not target.exists():
        sys.exit(f"{target}: 없음")
    errors, warnings = check(target)
    package = None
    if "--package" in sys.argv:
        idx = sys.argv.index("--package")
        package = Path(sys.argv[idx + 1]) if idx + 1 < len(sys.argv) else None
        if package is None or package.suffix != ".zip":
            sys.exit("--package 다음에 .zip 경로를 적음")
    if "--json" in sys.argv:
        print(json.dumps({"ok": not errors, "errors": errors, "warnings": warnings}, ensure_ascii=False, indent=2))
    else:
        for e in errors:
            print("오류  " + e)
        for w in warnings:
            print("경고  " + w)
        print(f"{target}: " + ("게시 가능" if not errors else f"오류 {len(errors)}건") + (f", 경고 {len(warnings)}건" if warnings else ""))
    if package and not errors:
        files, _ = read_app(target)
        package.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(package, "w", zipfile.ZIP_DEFLATED) as out:
            for rel in sorted(f for f in files if f != SPEC_FILE):
                info = zipfile.ZipInfo(rel, date_time=(2026, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                out.writestr(info, files[rel])
        print(f"패키지: {package}")
    elif package:
        print("오류가 있어 패키지를 만들지 않음")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
