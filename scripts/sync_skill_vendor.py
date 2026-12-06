#!/usr/bin/env python3
"""convert-workshop-app 스킬은 다른 프로젝트에서도 쓰도록 검사기·규격·기준 틀을 자기 폴더에 복사해 둔다.
원본은 저장소 쪽이다. 원본을 고치면 --write로 복사본을 맞추고, CI는 --check로 어긋남을 막는다.

  python3 scripts/sync_skill_vendor.py --check
  python3 scripts/sync_skill_vendor.py --write
"""
import filecmp
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / ".agents/skills/convert-workshop-app"
PAIRS = [
    ("scripts/app_check.py", "scripts/app_check.py"),
    ("scripts/container_check.py", "scripts/container_check.py"),
    ("docs/apps/container-policy.json", "policy/container-policy.json"),
    ("docs/operations/container-apps.md", "references/container-apps.md"),
    (".agents/skills/build-workshop-app/assets/container-skeleton", "assets/container-skeleton"),
]
SKIP = {"node_modules", "__pycache__", ".DS_Store"}


def files(base: Path):
    return sorted(p.relative_to(base) for p in base.rglob("*") if p.is_file() and not SKIP & set(p.parts))


def diff(src: Path, dst: Path) -> list[str]:
    if src.is_file():
        return [] if dst.is_file() and filecmp.cmp(src, dst, shallow=False) else [str(dst)]
    a, b = files(src), files(dst) if dst.exists() else []
    out = [str(dst / x) for x in set(a) ^ set(b)]
    out += [str(dst / x) for x in set(a) & set(b) if not filecmp.cmp(src / x, dst / x, shallow=False)]
    return sorted(out)


def main():
    write = "--write" in sys.argv
    stale = []
    for s, d in PAIRS:
        src, dst = ROOT / s, SKILL / d
        changed = diff(src, dst)
        if changed and write:
            if src.is_dir():
                shutil.rmtree(dst, ignore_errors=True)
                shutil.copytree(src, dst, ignore=shutil.ignore_patterns(*SKIP))
            else:
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dst)
        stale += changed
    if stale and not write:
        print("스킬 복사본이 원본과 다름 — python3 scripts/sync_skill_vendor.py --write\n" + "\n".join("  " + x for x in stale))
        sys.exit(1)
    print("갱신함" if stale else "스킬 복사본 최신")


if __name__ == "__main__":
    main()
