"""moco project planning and GitHub synchronization. Python 3.10+."""
import argparse
import json
import re
import subprocess
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROJECTS = ROOT / "docs/projects"
TEMPLATES = ROOT / "docs/templates"
KEY = re.compile(r"[a-z][a-z0-9-]{0,39}")


def check(value, message):
    if not value:
        raise ValueError(message)


def key(value):
    check(isinstance(value, str) and KEY.fullmatch(value), f"Invalid ID: {value}")
    return value


def validate(plan, folder):
    check(key(plan["id"]) == folder, "Project ID must match directory")
    check(plan["name"].strip(), "Missing project name")
    check(type(plan.get("sync")) is bool, "sync must be true or false")
    seen, phases = {}, set()
    titles = set()
    check(plan["phases"], "Empty project")
    for phase in plan["phases"]:
        pid = key(phase["id"])
        check(pid not in phases, f"Duplicate phase: {pid}")
        phases.add(pid)
        check(phase["name"] not in titles, "Duplicate milestone name")
        titles.add(phase["name"])
        finish = date.fromisoformat(phase["due"])
        check(phase["name"].strip() and phase["gate"].strip() and phase["tasks"], pid)
        for task in phase["tasks"]:
            tid = key(task["id"])
            check(tid not in seen, f"Duplicate task: {tid}")
            check(isinstance(task["after"], list) and set(task["after"]) <= seen.keys(), f"{tid}: predecessors must appear earlier")
            check(all(task[x].strip() for x in ("title", "owner", "accept")), tid)
            check(date.fromisoformat(task["start"]) <= date.fromisoformat(task["due"]) <= finish,
                  f"{tid}: dates outside schedule")
            template = TEMPLATES / (key(task["template"]) + ".md")
            check(template.is_file(), f"Unknown deliverable template: {template.name}")
            check(all(seen[dep] <= date.fromisoformat(task["start"]) for dep in task["after"]),
                  f"{tid}: starts before predecessor finishes")
            seen[tid] = date.fromisoformat(task["due"])


def plans():
    result = []
    for path in sorted(PROJECTS.glob("*/plan.json")):
        plan = json.loads(path.read_text())
        validate(plan, path.parent.name)
        result.append(plan)
    return result


def output(plan, phase, task):
    return PROJECTS / plan["id"] / "deliverables" / phase["id"] / (task["id"] + ".md")


def render(plan):
    control = PROJECTS / plan["id"] / "CONTROL.md"
    if not control.exists():
        with control.open("x") as file:
            file.write((TEMPLATES / "CONTROL.md").read_text())
    for phase in plan["phases"]:
        for task in phase["tasks"]:
            path = output(plan, phase, task)
            path.parent.mkdir(parents=True, exist_ok=True)
            if not path.exists():
                with path.open("x") as file:
                    file.write(f"# {task['title']}\n\n프로젝트 {plan['name']} · WBS {task['id']}\n\n")
                    file.write((TEMPLATES / (task["template"] + ".md")).read_text())
    lines = ["# " + plan["name"] + " WBS", "", "plan.json에서 생성됨. 일정·담당·검수 기준은 원본에서 수정합니다.", ""]
    for phase in plan["phases"]:
        lines.extend([f"## {phase['name']} · {phase['due']}", "", "종료 조건 — " + phase["gate"], "",
                      "| WBS | 작업 / 산출물 | 담당 | 시작 → 종료 | 선행 | 검수 기준 |",
                      "|---|---|---|---|---|---|"])
        for t in phase["tasks"]:
            rel = output(plan, phase, t).relative_to(PROJECTS / plan["id"])
            cells = [t["id"], f"[{t['title']}]({rel})", t["owner"], f"{t['start']} → {t['due']}",
                     ", ".join(t["after"]) or "—", t["accept"]]
            lines.append("| " + " | ".join(str(c).replace("|", r"\|").replace("\n", " ") for c in cells) + " |")
        lines.append("")
    (PROJECTS / plan["id"] / "WBS.md").write_text("\n".join(lines) + "\n")


def api(method, endpoint, data=None):
    args = ["gh", "api", "--method", method, endpoint]
    if data is None:
        args.extend(["--paginate", "--slurp"])
    else:
        args.extend(["--input", "-"])
    raw = subprocess.check_output(args, input=json.dumps(data) if data is not None else None, text=True)
    parsed = json.loads(raw)
    return [item for page in parsed for item in page] if data is None else parsed


def sync(projects, repo, apply, request=api):
    base = f"repos/{repo}/"
    end = "<!-- /moco-pm -->"
    if not any(plan["sync"] for plan in projects):
        print("No project enabled for sync")
        return
    for resource, field in [("milestones", "description"), ("issues", "body")]:
        existing = request("GET", base + resource + "?state=all&per_page=100")
        lookup = {}
        for row in existing:
            if "pull_request" in row:
                continue
            body = row.get(field) or ""
            for marker in re.findall(r"^<!-- moco-pm:[a-z0-9-]+:[a-z0-9-]+ -->$", body, re.M):
                check(marker not in lookup, f"Duplicate GitHub marker {marker}")
                lookup[marker] = row
        for plan in projects:
            if not plan["sync"]:
                continue
            for phase in plan["phases"]:
                items = [phase] if resource == "milestones" else phase["tasks"]
                for item in items:
                    marker = f"<!-- moco-pm:{plan['id']}:{item['id']} -->"
                    if resource == "milestones":
                        title = f"[{plan['id']}] {phase['name']}"
                        target = {"title": title, "due_on": phase["due"] + "T00:00:00Z"}
                        content = "종료 조건 — " + phase["gate"]
                    else:
                        path = output(plan, phase, item).relative_to(ROOT)
                        content = (f"WBS {item['id']} · 담당 {item['owner']} · {item['start']} → {item['due']}\n\n"
                                   f"선행 작업 — {', '.join(item['after']) or '없음'}\n\n"
                                   f"검수 기준 — {item['accept']}\n\n산출물 경로 — `{path}`")
                        target = {"title": f"[{plan['id']}/{item['id']}] {item['title']}",
                                  "milestone": phase["_number"]}
                    block = f"{marker}\n{content}\n{end}"
                    old = lookup.get(marker)
                    if old:
                        before, _, tail = old[field].partition(marker)
                        _, found, after = tail.partition(end)
                        check(found, f"Broken managed block: {marker}")
                        target[field] = before + block + after
                        current = dict(old)
                        if resource == "issues":
                            current["milestone"] = (old.get("milestone") or {}).get("number")
                        if all(current.get(k) == v for k, v in target.items()):
                            operation = "KEEP"
                        else:
                            operation = "PATCH"
                    else:
                        check(not any(r.get("title") == target["title"] and "pull_request" not in r for r in existing),
                              f"Unmanaged title collision: {target['title']}")
                        operation = "POST"
                        target[field] = block
                    print(operation, resource, target["title"])
                    if apply and operation != "KEEP":
                        url = base + resource + (f"/{old['number']}" if old else "")
                        old = request(operation, url, target)
                    if resource == "milestones":
                        phase["_number"] = old["number"] if old else -1


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    init = commands.add_parser("init")
    init.add_argument("id", type=key)
    init.add_argument("--name", required=True)
    init.add_argument("--start", required=True, type=date.fromisoformat)
    for command in ["check", "render"]:
        commands.add_parser(command)
    remote = commands.add_parser("sync")
    remote.add_argument("--repo", required=True)
    remote.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if args.command == "init":
        plan = json.loads((TEMPLATES / "starter.json").read_text())
        plan.update(id=args.id, name=args.name)
        for phase in plan["phases"]:
            phase["due"] = str(args.start + timedelta(days=phase["due"]))
            for task in phase["tasks"]:
                for field in ("start", "due"):
                    task[field] = str(args.start + timedelta(days=task[field]))
        validate(plan, args.id)
        folder = PROJECTS / args.id
        folder.mkdir(exist_ok=False, parents=True)
        (folder / "plan.json").write_text(json.dumps(plan, ensure_ascii=False, indent=2) + "\n")
        render(plan)
        return
    projects = plans()
    if args.command == "render":
        for plan in projects:
            render(plan)
    elif args.command == "sync":
        sync(projects, args.repo, args.apply)
    else:
        print(f"Validated {len(projects)} project(s)")


if __name__ == "__main__":
    main()
