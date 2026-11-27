"""Build reviewable PM packages from a quotation and proposal, without a model API."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
import unicodedata
from copy import deepcopy
from datetime import date, timedelta
from pathlib import Path

import pymupdf
from docx import Document
from openpyxl import load_workbook
from pptx import Presentation

import pm
import pm_export

INBOX = pm.ROOT / "docs/intake"
OUT = pm.ROOT / "release/intake"
FORMATS = {".xlsx", ".pdf", ".md", ".txt", ".pptx", ".docx"}
DATE = re.compile(r"(20\d\d)[./년 -]+(\d{1,2})[./월 -]+(\d{1,2})")
FIELDS = {
    "name": r"(?:프로젝트명|사업명|과업명|project name)",
    "start": r"(?:착수일|시작일|착수 예정일|start date)",
    "due": r"(?:납기일?|완료일|종료일|납품일|마감일|due date)",
    "price": r"(?:견적\s*총액|합계\s*금액|총\s*(?:사업비|금액|견적액)|공급가액|총계|grand total)",
    "scope": r"(?:기능(?:명)?|작업\s*항목|품목(?:명)?|요구사항|과업(?:\s*범위)?|scope|feature)",
    "excluded": r"(?:제외(?:\s*범위)?|별도(?:\s*협의)?|out of scope)",
}
SCOPE_WORDS = re.compile(r"구축|구현|연동|연계|대시보드|자동화|관리 기능|기능 개발|통합 조회|보고서 생성|개발한다|제공한다")
LABELS = {"name":"사업명", "start":"착수", "due":"납기", "price":"금액", "scope":"범위", "excluded":"제외"}


def cells(values):
    return " | ".join(str(x).strip() for x in values if x is not None and str(x).strip())


def lines(path):
    suffix = path.suffix.lower()
    if suffix in (".md", ".txt"):
        yield from ((f"L{i}", t) for i, t in enumerate(path.read_text(encoding="utf-8-sig").splitlines(), 1))
    elif suffix == ".xlsx":
        book = load_workbook(path, data_only=True, read_only=True)
        try:
            for sheet in book:
                item_col = None
                for i, row in enumerate(sheet.values, 1):
                    values = [str(v).strip() if v is not None else "" for v in row]
                    ref = f"{sheet.title}!{i}"
                    headings = {"품명", "품목", "항목명", "품목명", "요구사항명", "기능명", "과업명"}
                    if any(v in headings for v in values) and any(v in {"수량", "단가", "금액", "설명", "비고"} for v in values):
                        item_col = next(n for n, v in enumerate(values) if v in headings)
                        continue
                    if item_col is not None and any(re.search("합계|소계|총액|공급가액|부가세", v) for v in values):
                        item_col = None
                    if item_col is not None and values[item_col]:
                        yield ref, "품목: " + values[item_col]
                    yield ref, cells(row)
        finally:
            book.close()
    elif suffix == ".pdf":
        with pymupdf.open(path) as doc:
            for i, page in enumerate(doc, 1):
                for j, t in enumerate(page.get_text(sort=True).splitlines(), 1):
                    yield f"p{i}.{j}", t
    elif suffix == ".pptx":
        for i, slide in enumerate(Presentation(path).slides, 1):
            for j, shape in enumerate(slide.shapes, 1):
                if shape.has_text_frame:
                    for k, t in enumerate(shape.text.splitlines(), 1):
                        yield f"s{i}.{j}.{k}", t
                if shape.has_table:
                    for k, row in enumerate(shape.table.rows, 1):
                        yield f"s{i}.{j}.r{k}", cells(c.text for c in row.cells)
    elif suffix == ".docx":
        doc = Document(path)
        for i, p in enumerate(doc.paragraphs, 1):
            yield f"문단{i}", p.text
        for i, table in enumerate(doc.tables, 1):
            for j, row in enumerate(table.rows, 1):
                yield f"표{i}.{j}", cells(c.text for c in row.cells)


def facts(rows):
    found = {field: [] for field in FIELDS}
    for ref, original in rows:
        t = original.strip(" \t#*-•")
        for field in ("excluded", "price", "start", "due", "name", "scope"):
            match = re.match(FIELDS[field] + r"(?:\s*[:：|]\s*|\s+)(.+)", t, re.I)
            if match:
                found[field].append((match[1].strip(), ref))
                break
        else:
            if re.search(r"제외|별도 협의|미포함|추후 협의|범위 밖", t):
                found["excluded"].append((t, ref))
            elif 4 <= len(t) <= 170 and SCOPE_WORDS.search(t):
                found["scope"].append((t, ref))
    return found


def get_date(items, field, notes):
    values = set()
    for text, _ in items:
        match = DATE.search(text)
        if match:
            try:
                values.add(date(*map(int, match.groups())))
            except ValueError:
                pass
    if len(values) == 1 and all(DATE.search(t) for t, _ in items):
        return values.pop()
    notes.append(f"{field} " + ("후보 불일치 또는 판독 필요" if items else "문서에서 확인 필요"))
    return None


def intake_date(files):
    proc = subprocess.run(["git", "log", "-1", "--format=%cs", "--", *map(str, files)],
                          cwd=pm.ROOT, capture_output=True, text=True)
    return date.fromisoformat(proc.stdout.strip()) if proc.returncode == 0 and proc.stdout.strip() else date.today()


def generate(folder, target):
    pid = pm.key(folder.name)
    files, notes = [], []
    for names, required in ((("견적서", "quote"), True), (("제안서", "proposal"), False)):
        selected = [p for p in folder.iterdir() if p.is_file() and
                    unicodedata.normalize("NFC", p.stem).lower() in names and p.suffix.lower() in FORMATS]
        if not selected and not required:
            notes.append(f"{names[0]} 미등록. 견적서 기준 초안이며 범위·검수 조건 확인 필요")
            continue
        pm.check(len(selected) == 1, f"{pid}: {names[0]} 파일 1개가 필요합니다")
        files.extend(selected)
    rows, fingerprints = [], {}
    for path in files:
        fingerprints[path.name] = hashlib.sha256(path.read_bytes()).hexdigest()
        records = [(f"{path.name} · {ref}", t.strip()) for ref, t in lines(path) if t.strip()]
        if not records:
            notes.append(f"{path.name} 텍스트 없음. OCR 또는 원본 문서 확인 필요")
        rows.extend(records)
    data = facts(rows)
    starts, ends = get_date(data["start"], "착수일", notes), get_date(data["due"], "납기", notes)
    if not starts:
        starts = ends - timedelta(days=41) if ends else intake_date(files)
    if not ends or ends < starts:
        if ends:
            notes.append("납기가 착수보다 빠름. 일정 가정 적용")
        ends = starts + timedelta(days=41)
    if len({x for x, _ in data["price"]}) != 1:
        notes.append("금액 후보 비교 필요. 공급가액·부가세·총액의 기준과 통화를 확인하세요.")
    if len({x for x, _ in data["name"]}) > 1:
        notes.append("사업명 후보 불일치. 표시명 확인 필요")
    project_name = data["name"][0][0] if data["name"] else pid
    plan = json.loads((pm.TEMPLATES / "starter.json").read_text())
    plan.update(id=pid, name=project_name, sync=False)
    phases = {p["id"]:p for p in plan["phases"]}
    build = phases["build"]["tasks"]
    grouped = {}
    for title, ref in data["scope"]:
        if re.search(r"제외|미포함|별도 협의|범위 밖", title):
            data["excluded"].append((title, ref))
            continue
        grouped.setdefault(title, []).append(ref)
    if not grouped:
        notes.append("기능 후보 없음. 요구사항을 확인한 후 WBS에 추가하세요.")
    for title, refs in grouped.items():
        t = deepcopy(build[0])
        tid = "wp-" + hashlib.sha256(title.encode()).hexdigest()[:12]
        t.update(id=tid, title=title, accept="검수 기준 초안 — " + title + "의 정상·예외 시나리오와 고객 확인 증적을 기록한다.",
                 source_refs=refs)
        build.append(t)
        phases["acceptance"]["tasks"][0]["after"].append(tid)
    def projected(offset):
        return str(starts + timedelta(days=offset * (ends-starts).days // 41))
    for phase in plan["phases"]:
        phase["due"] = projected(phase["due"])
        for task in phase["tasks"]:
            for k in ("start","due"):
                task[k] = projected(task[k])
    pm.validate(plan, pid)
    parent = target / "docs/projects"
    canonical = parent / pid
    canonical.mkdir(parents=True)
    (canonical/"plan.json").write_text(json.dumps(plan, ensure_ascii=False, indent=2)+"\n")
    sections = {}
    for field, values in data.items():
        sections[field] = "\n".join(f"- {x} ({r})" for x, r in values) or "- 확인 필요"
    review = ["# 원문 검토", "", "상태 — PM 검토 전", "",
              "기능 후보는 포함 범위, 견적 품목, 제외 조건과 대조한다. 일정은 두 끝점 사이를 배분한 초안이다. 역할과 검수 기준은 제안값이다.", "",
              "## 확인 사항", "", *["- "+n for n in notes], ""]
    for k in FIELDS:
        review.extend(["## "+LABELS[k],"",sections[k],""])
    review.extend(["## 원본 SHA-256","",*[f"- {n} — {h}" for n,h in fingerprints.items()]])
    (canonical/"INTAKE.md").write_text("\n".join(review)+"\n")
    (canonical/"evidence.json").write_text(json.dumps({"sources":fingerprints,"text":rows},ensure_ascii=False,indent=2)+"\n")
    original = pm.PROJECTS
    try:
        pm.PROJECTS = parent
        pm.render(plan)
        for phase in plan["phases"]:
            for t in phase["tasks"]:
                content = {"charter":sections["name"]+"\n"+sections["scope"], "baseline":"\n".join(sections[k] for k in ("price","start","due")),
                           "scope":sections["scope"]+"\n\n### 제외 조건\n\n"+sections["excluded"],
                           "risk":"\n".join("- "+n for n in notes)}.get(t["id"])
                if "source_refs" in t:
                    content = t["title"]+"\n\n"+"\n".join("- "+r for r in t["source_refs"])
                if content:
                    with pm.output(plan,phase,t).open("a") as f:
                        f.write("\n## 견적·제안 근거 (검토 전)\n\n"+content+"\n")
        pm_export.export_project(plan, target/"exports")
    finally:
        pm.PROJECTS = original


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("project", nargs="?")
    parser.add_argument("--install", action="store_true", help="Install a new draft in docs/projects")
    args = parser.parse_args()
    pm.check(not args.install or args.project, "--install requires a project ID")
    folders = [INBOX / pm.key(args.project)] if args.project else sorted(p for p in INBOX.iterdir() if p.is_dir())
    OUT.mkdir(parents=True, exist_ok=True)
    for folder in folders:
        with tempfile.TemporaryDirectory(dir=OUT) as temp:
            stage = Path(temp)/"draft"
            generate(folder, stage)
            dest = OUT / folder.name
            if dest.exists():
                shutil.rmtree(dest)
            stage.rename(dest)
        if args.install:
            dest = pm.PROJECTS / folder.name
            pm.check(not dest.exists(), "이미 운영 중인 프로젝트입니다. 새 후보와 기존 기준선을 비교하세요.")
            shutil.copytree(OUT/folder.name/"docs/projects"/folder.name, dest)
        print(f"{folder.name}: release/intake/{folder.name}")


if __name__ == "__main__":
    main()
