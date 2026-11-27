"""Vendor moco's shared Markdown into a consumer repository."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import tempfile

SOURCE = Path(__file__).resolve().parents[1]
BEGIN, END = "<!-- moco-harness:begin -->", "<!-- moco-harness:end -->"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repository", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    root = args.repository.resolve()
    if root == SOURCE or not root.is_dir():
        parser.error("별도의 기존 프로젝트 디렉터리를 지정하세요.")
    names = ["AGENTS.md", "docs/README.md", "docs/intake/README.md"]
    names += sorted(str(p.relative_to(SOURCE)) for p in (SOURCE / ".agents/skills").glob("*/SKILL.md"))
    desired = {n:(SOURCE/n).read_bytes() for n in names}
    manifest = root / ".moco/manifest.json"
    agent = root / "AGENTS.md"
    targets = [manifest, agent, *(root/".moco"/n for n in names)]
    if any(p.resolve() != p for p in targets):
        parser.error("관리 경로의 심볼릭 링크를 확인하세요.")
    previous = json.loads(manifest.read_text())["files"] if manifest.exists() else {}
    body = agent.read_bytes().decode() if agent.exists() else ""
    snippet = (SOURCE/"sharing/AGENTS-snippet.md").read_text().rstrip()
    if BEGIN in body or END in body:
        if body.count(BEGIN) != 1 or body.count(END) != 1 or body.index(BEGIN) > body.index(END):
            parser.error("AGENTS.md의 moco 블록 경계를 확인하세요.")
        before, _, rest = body.partition(BEGIN)
        _, _, after = rest.partition(END)
        body = before + snippet + after
    else:
        body = body + ("\n\n" if body else "") + snippet + "\n"
    writes = {agent: body.encode()}
    deletes = []
    for name in sorted(previous.keys() | desired.keys()):
        p = root / ".moco" / name
        if Path(name).is_absolute() or ".." in Path(name).parts or p.resolve() != p:
            parser.error("manifest에 잘못된 경로가 있습니다.")
        old = p.read_bytes() if p.exists() else None
        new = desired.get(name)
        if old is not None and old != new and digest(old) != previous.get(name):
            parser.error(f"프로젝트의 공통 파일 수정 사항을 먼저 검토하세요: {name}")
        if new is not None:
            writes[p] = new
        elif old is not None:
            deletes.append(p)
    hashes = {n:digest(data) for n,data in desired.items()}
    writes[manifest] = (json.dumps({"files":hashes},indent=2,sort_keys=True)+"\n").encode()
    changed = {p:v for p,v in writes.items() if not p.exists() or p.read_bytes() != v}
    if args.check:
        for p in [*changed,*deletes]:
            print(p.relative_to(root))
        raise SystemExit(1 if changed or deletes else 0)
    for p,v in changed.items():
        p.parent.mkdir(parents=True,exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=p.parent,delete=False) as tmp:
            tmp.write(v)
        os.chmod(tmp.name, (p.stat().st_mode & 0o777) if p.exists() else 0o644)
        os.replace(tmp.name,p)
    for p in deletes:
        p.unlink()
    print(f"공통 문서 갱신: {len(changed)}개 쓰기, {len(deletes)}개 제거")


if __name__ == "__main__":
    main()
