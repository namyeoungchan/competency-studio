"""Show workshop app design constraints and publish them (and the design kit) into the spec builder page.

Usage: python3 scripts/app_constraints.py [--open] [--check] [--spec app-spec.json]
  (no flag)  copy docs/apps/constraints.json and the skeleton theme.css into docs/apps/spec-builder.html, print a summary
  --open     also open the spec builder in the default browser
  --check    exit 1 if the page's embedded copies differ from their sources (nothing is written)
  --spec     print the effective adjustable constraints for that spec (defaults + spec.constraints)
"""
from pathlib import Path
import json
import re
import subprocess
import sys
import webbrowser

root = Path(__file__).resolve().parents[1]
SOURCE = root / "docs/apps/constraints.json"
PAGE = root / "docs/apps/spec-builder.html"
THEME = root / ".agents/skills/build-workshop-app/assets/app-skeleton/theme.css"
BLOCK = re.compile(r"(<!-- constraints:start -->\n).*?(\n<!-- constraints:end -->)", re.S)
THEME_BLOCK = re.compile(r"(<!-- theme:start -->\n).*?(\n<!-- theme:end -->)", re.S)
WHO = {"form": "폼", "app_check": "검사", "server": "서버", "skill": "스킬"}


def embedded(data):
    text = json.dumps(data, ensure_ascii=False, indent=1).replace("</", "<\\/")
    return f'<script type="application/json" id="moco-constraints">\n{text}\n</script>'


def effective(data, spec):
    values = {k: v["default"] for k, v in data["adjustable"].items()}
    values.update((spec or {}).get("constraints", {}))
    return values


def main():
    args = sys.argv[1:]
    data = json.loads(SOURCE.read_text(encoding="utf-8"))
    page = PAGE.read_text(encoding="utf-8")
    if not BLOCK.search(page) or not THEME_BLOCK.search(page):
        sys.exit(f"{PAGE.relative_to(root)}: constraints·theme start/end 표식이 없음")
    css = THEME.read_text(encoding="utf-8").replace("</", "<\\/")
    updated = BLOCK.sub(lambda m: m[1] + embedded(data) + m[2], page)
    updated = THEME_BLOCK.sub(lambda m: m[1] + f'<script type="text/plain" id="moco-theme-css">\n{css}</script>' + m[2], updated)
    if "--check" in args:
        if updated != page:
            sys.exit("spec-builder.html의 제약·디자인 키트가 원본과 다름 — python3 scripts/app_constraints.py 실행")
        print("설계 제약·디자인 키트 일치")
        return
    if updated != page:
        PAGE.write_text(updated, encoding="utf-8")
    print(f"설계 제약 v{data['version']} — 고정 {len(data['fixed'])}개, 조정 {len(data['adjustable'])}개")
    for c in data["fixed"]:
        print(f"  고정  [{c['id']}] {c['rule']}  ({'·'.join(WHO[w] for w in c['enforcedBy'])})")
    spec = None
    if "--spec" in args:
        spec = json.loads(Path(args[args.index("--spec") + 1]).read_text(encoding="utf-8"))
    for key, value in effective(data, spec).items():
        print(f"  조정  {data['adjustable'][key]['label']}: {value}")
    if "--open" in args:
        url = PAGE.as_uri()
        opener = ["open", url] if sys.platform == "darwin" else ["xdg-open", url] if sys.platform.startswith("linux") else None
        try:
            subprocess.run(opener, check=True) if opener else webbrowser.open(url)
            print(f"열림: {url}")
        except (OSError, subprocess.CalledProcessError):
            print(f"브라우저로 여세요: {url}")


if __name__ == "__main__":
    main()
