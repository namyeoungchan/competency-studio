"""Export project WBS, control records and authored deliverables."""
import argparse
import re
import tempfile
from datetime import date
from html import escape
from pathlib import Path

import pymupdf
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

import pm


def document_rows(path):
    previous_table = False
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("# "):
            previous_table = False
            continue
        if line.startswith("|"):
            values = [v.strip().replace(r"\|", "|") for v in re.split(r"(?<!\\)\|", line.strip("|"))]
            if all(re.fullmatch(r":?-+:?", v) for v in values):
                continue
            yield ("row" if previous_table else "header", values)
            previous_table = True
        else:
            previous_table = False
            if line.startswith("##"):
                yield "section", [line.lstrip("# ")]
            elif " / " in line:
                yield "header", line.split(" / ")
                yield "row", [""] * len(line.split(" / "))
            else:
                yield "text", [line]


def pages(plan):
    scheduled = []
    details = []
    for phase in plan["phases"]:
        scheduled.extend([("section", [phase["name"] + " · " + phase["due"]]),
                          ("text", ["종료 조건 — " + phase["gate"]]),
                          ("header", ["작업", "담당", "시작", "종료", "선행 작업", "검수 기준"])])
        for task in phase["tasks"]:
            scheduled.append(("row", [task["title"] + " (" + task["id"] + ")", task["owner"],
                                      date.fromisoformat(task["start"]), date.fromisoformat(task["due"]),
                                      ", ".join(task["after"]) or "—", task["accept"]]))
            details.append((task["id"], task["title"], list(document_rows(pm.output(plan, phase, task)))))
    return [("WBS", "작업분류체계 및 일정", scheduled),
            ("CONTROL", "프로젝트 통제 기록", list(document_rows(pm.PROJECTS / plan["id"] / "CONTROL.md"))),
            *details]


def workbook(parts, path, project):
    book = Workbook()
    book.remove(book.active)
    for idx, (_, title, rows) in enumerate(parts, 1):
        short = re.sub(r'[\\/*?:\[\]]', '-', title)
        sheet = book.create_sheet(f"{idx:02d} {short[:27]}")
        count = max(4, max((len(values) for _, values in rows), default=1))
        for n in range(1, count + 1):
            sheet.column_dimensions[get_column_letter(n)].width = 23
        for n, (kind, values) in enumerate([("title", [title]), ("text", [project]), *rows], 1):
            if kind in ("title", "text", "section"):
                sheet.merge_cells(start_row=n, start_column=1, end_row=n, end_column=count)
            for col, value in enumerate(values, 1):
                cell = sheet.cell(n, col, value)
                if isinstance(value, str):
                    cell.data_type = 's'
                cell.alignment = Alignment(vertical="center", wrap_text=True)
                dark = kind in ("title", "header")
                cell.font = Font(name="맑은 고딕", size=15 if kind == "title" else 10,
                                 bold=dark or kind == "section", color="FFFFFF" if dark else "15364A")
                color = {"title":"17384B","header":"286B70","section":"DCEDEF"}.get(kind)
                if color:
                    cell.fill = PatternFill("solid", fgColor=color)
                if isinstance(value, date):
                    cell.number_format = "yyyy-mm-dd"
            width = 12 if len(values) > 1 else 12 * count
            sheet.row_dimensions[n].height = max(28, 16 * max(1 + len(str(v)) // width for v in values))
        sheet.freeze_panes = "A3"
        sheet.sheet_view.showGridLines = True
        sheet.sheet_properties.pageSetUpPr.fitToPage = True
        sheet.page_setup.orientation = "landscape"
        sheet.page_setup.fitToWidth = 1
        sheet.page_setup.fitToHeight = 0
    book.save(path)


def pdf(parts, path, project):
    result = pymupdf.open()
    for code, title, rows in parts:
        html = ['<div lang="ko"><p>MOCO &nbsp; / &nbsp; ' + escape(project) + '</p>',
                '<h1>' + escape(title) + '</h1>']
        table = False
        for kind, values in rows:
            if kind not in ("header", "row") and table:
                html.append("</table>")
                table = False
            if kind in ("header", "row"):
                if not table:
                    html.append("<table>")
                    table = True
                tag = "th" if kind == "header" else "td"
                html.append("<tr>" + "".join(f"<{tag}>{escape(str(v)) or '&#160;'}</{tag}>" for v in values) + "</tr>")
            else:
                tag = "h2" if kind == "section" else "p"
                html.append(f"<{tag}>{escape(str(values[0]))}</{tag}>")
        html.append(("</table>" if table else "") + "</div>")
        style = """body{font-family:sans-serif;color:#17384b;font-size:10pt}
        h1{font-size:22pt;color:#17384b} h2{font-size:14pt;color:#246b70;margin-top:15pt}
        table{border-collapse:collapse;width:100%} td,th{padding:4pt;border:0.5pt solid #cad8df}
        th{background-color:#dcecef;text-align:left}"""
        story = pymupdf.Story("".join(html), user_css=style)
        box = pymupdf.Rect(0, 0, 842, 595) if code == "WBS" else pymupdf.Rect(0, 0, 595, 842)
        with tempfile.TemporaryDirectory() as tmp:
            item = Path(tmp) / "page.pdf"
            writer = pymupdf.DocumentWriter(str(item))
            content = pymupdf.Rect(38, 30, box.width - 38, box.height - 38)
            more = True
            while more:
                device = writer.begin_page(box)
                more, _ = story.place(content)
                story.draw(device)
                writer.end_page()
            writer.close()
            with pymupdf.open(item) as part:
                result.insert_pdf(part)
    for n, page in enumerate(result, 1):
        page.insert_text((40, page.rect.height-18), f"MOCO   /   {n} of {len(result)}", fontsize=8)
    result.subset_fonts()
    result.save(path, garbage=4, deflate=True)
    result.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("project", nargs="?")
    args = parser.parse_args()
    plans = [p for p in pm.plans() if not args.project or p["id"] == args.project]
    pm.check(plans, "No matching project")
    for plan in plans:
        export_project(plan, pm.ROOT / "release" / "pm" / plan["id"])


def export_project(plan, out):
    pm.render(plan)
    parts = pages(plan)
    out.mkdir(parents=True, exist_ok=True)
    for label, group in [(plan["id"], parts), *[(f"deliverables/{t[0]}", [t]) for t in parts[2:]]]:
        dest = out / label
        dest.parent.mkdir(parents=True, exist_ok=True)
        pdf(group, dest.with_suffix(".pdf"), plan["name"])
        workbook(group, dest.with_suffix(".xlsx"), plan["name"])
    print(out)


if __name__ == "__main__":
    main()
