"""Exercise the Render API the operations dashboard will use (docs/operations/control-plane.md).

Usage: python3 scripts/render_ops.py <command> [args]
  owners                          list workspaces (read-only)
  list                            list services with suspended state (read-only)
  status <service-id>             show one service (read-only)
  suspend <service-id> --yes      suspend, then poll until suspended
  resume <service-id> --yes       resume, then poll until running and the URL answers
  cycle <service-id> --yes        suspend → resume, and print how long each step took
  create-test <owner-id> --yes    create a small test web service from a public image
  create-repo <owner-id> <repo-url> <root-dir> <env-file> [--plan=free|starter] --yes
                                  create a test web service that Render builds from a public repo's Dockerfile
                                  (env-file: KEY=VALUE lines, test values only)
  deploys <service-id>            recent deploys and their status (read-only)
  create-dashboard <owner-id> <repo-url> [--plan=free|starter] --yes
                                  create the operations dashboard service (deploy/dashboard/Dockerfile). Secrets come from
                                  ~/.config/moco/{render,dashboard,dashboard-db}.env and are never printed
  set-env <service-id> <KEY> <env-file> --yes
                                  set one env var on a service from KEY=value in env-file (value never printed)
  create-postgres <owner-id> <name> [--plan=free] --yes
                                  create a Render Postgres for the dashboard
  postgres-env <postgres-id> <out-file>
                                  write DATABASE_URL (internal and external) to out-file (chmod 600); nothing is printed
  delete <service-id> --yes       delete a service (only names starting with moco-test-)

The API key is read from RENDER_API_KEY or ~/.config/moco/render.env (RENDER_API_KEY=...).
It is never printed. Commands that change anything need --yes.
"""
from pathlib import Path
import json
import os
import sys
import time
import urllib.error
import urllib.request

API = "https://api.render.com/v1"
KEY_FILE = Path.home() / ".config/moco/render.env"
TEST_PREFIX = "moco-test-"


def api_key():
    key = os.environ.get("RENDER_API_KEY", "").strip()
    if not key and KEY_FILE.is_file():
        if KEY_FILE.stat().st_mode & 0o077:
            sys.exit(f"{KEY_FILE} 권한이 너무 넓음 — chmod 600 {KEY_FILE}")
        for line in KEY_FILE.read_text().splitlines():
            if line.strip().startswith("RENDER_API_KEY="):
                key = line.split("=", 1)[1].strip().strip('"\'')
    if not key:
        sys.exit(f"API 키 없음 — {KEY_FILE}에 RENDER_API_KEY=… 를 적고 chmod 600")
    return key


def call(method, path, body=None):
    req = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode(),
                                 headers={"Authorization": f"Bearer {api_key()}", "Accept": "application/json", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read()
            return r.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors="replace")[:500]
        return e.code, {"error": raw}


def service(sid):
    code, data = call("GET", f"/services/{sid}")
    if code != 200:
        sys.exit(f"서비스 조회 실패 {code}: {data}")
    return data


def summary(s):
    d = s.get("serviceDetails") or {}
    return {"id": s.get("id"), "name": s.get("name"), "type": s.get("type"), "suspended": s.get("suspended"),
            "plan": d.get("plan"), "region": d.get("region"), "url": d.get("url"), "updatedAt": s.get("updatedAt")}


def need_yes():
    if "--yes" not in sys.argv:
        sys.exit("바꾸는 명령은 --yes가 필요함")


def wait(sid, want, limit=600):
    t0 = time.time()
    while time.time() - t0 < limit:
        if service(sid).get("suspended") == want:
            return time.time() - t0
        time.sleep(5)
    sys.exit(f"{limit}초 안에 {want} 상태가 되지 않음")


def answers(url, limit=600):
    t0 = time.time()
    while time.time() - t0 < limit:
        try:
            with urllib.request.urlopen(url, timeout=10) as r:
                if r.status < 500:
                    return time.time() - t0, r.status
        except urllib.error.HTTPError as e:
            if e.code < 500:
                return time.time() - t0, e.code
        except (urllib.error.URLError, TimeoutError, OSError):
            pass
        time.sleep(5)
    return None, None


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__.strip())
    cmd, args = sys.argv[1], [a for a in sys.argv[2:] if a != "--yes" and not a.startswith("--plan=")]
    plan = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--plan=")), "starter")
    if cmd == "owners":
        code, data = call("GET", "/owners?limit=20")
        print(code, json.dumps([{"id": o["owner"]["id"], "name": o["owner"].get("name"), "type": o["owner"].get("type")} for o in data or []] if code == 200 else data, ensure_ascii=False, indent=1))
    elif cmd == "list":
        code, data = call("GET", "/services?limit=50")
        print(code, json.dumps([summary(x["service"]) for x in data or []] if code == 200 else data, ensure_ascii=False, indent=1))
    elif cmd == "status":
        print(json.dumps(summary(service(args[0])), ensure_ascii=False, indent=1))
    elif cmd in ("suspend", "resume", "cycle"):
        need_yes()
        sid = args[0]
        steps = ["suspend", "resume"] if cmd == "cycle" else [cmd]
        for step in steps:
            t0 = time.time()
            code, data = call("POST", f"/services/{sid}/{step}")
            print(f"{step} 요청 → {code}{'' if code in (200, 202) else f' {data}'}")
            if code not in (200, 202):
                sys.exit(1)
            took = wait(sid, "suspended" if step == "suspend" else "not_suspended")
            print(f"  상태 반영 {took:.0f}초")
            if step == "resume":
                url = (service(sid).get("serviceDetails") or {}).get("url")
                if url:
                    t, status = answers(url)
                    print(f"  {url} 응답 {status} — 요청부터 {time.time() - t0:.0f}초" if t is not None else f"  {url} 600초 안에 응답 없음")
    elif cmd == "create-test":
        need_yes()
        name = f"{TEST_PREFIX}{time.strftime('%m%d%H%M')}"
        body = {"type": "web_service", "name": name, "ownerId": args[0], "autoDeploy": "no",
                "image": {"ownerId": args[0], "imagePath": "docker.io/nginxdemos/hello:latest"},
                "serviceDetails": {"runtime": "image", "plan": "starter", "region": "singapore", "numInstances": 1}}
        code, data = call("POST", "/services", body)
        print(code, json.dumps(summary(data.get("service", data)) if code in (200, 201) else data, ensure_ascii=False, indent=1))
    elif cmd == "create-repo":
        need_yes()
        owner, repo, root, env_file = args[:4]
        env = [{"key": k, "value": v.replace("\\n", "\n")} for k, v in (l.split("=", 1) for l in Path(env_file).read_text().splitlines() if "=" in l and not l.startswith("#"))]
        name = f"{TEST_PREFIX}{time.strftime('%m%d%H%M')}"
        body = {"type": "web_service", "name": name, "ownerId": owner, "repo": repo, "branch": "main", "autoDeploy": "no",
                "rootDir": root, "envVars": env,
                "serviceDetails": {"runtime": "docker", "plan": plan, "region": "singapore", "numInstances": 1,
                                   "healthCheckPath": "/healthz", "envSpecificDetails": {"dockerfilePath": "./Dockerfile", "dockerContext": "."}}}
        code, data = call("POST", "/services", body)
        print(code, json.dumps(summary(data.get("service", data)) if code in (200, 201) else data, ensure_ascii=False, indent=1))
    elif cmd == "deploys":
        code, data = call("GET", f"/services/{args[0]}/deploys?limit=5")
        print(code, json.dumps([{k: x["deploy"].get(k) for k in ("id", "status", "createdAt", "finishedAt")} for x in data or []] if code == 200 else data, ensure_ascii=False, indent=1))
    elif cmd == "create-dashboard":
        need_yes()
        env = {}
        for name in ("render.env", "dashboard.env", "dashboard-db.env"):
            for line in (Path.home() / ".config/moco" / name).read_text().splitlines():
                if "=" in line:
                    k, v = line.split("=", 1)
                    env[k.strip()] = v.strip().strip("'\"")
        env["DATABASE_URL"] = env.pop("DATABASE_URL_INTERNAL")
        env["COOKIE_SECURE"] = "true"
        body = {"type": "web_service", "name": "moco-dashboard", "ownerId": args[0], "repo": args[1], "branch": "main",
                "autoDeploy": "no", "envVars": [{"key": k, "value": v} for k, v in env.items()],
                "serviceDetails": {"runtime": "docker", "plan": plan, "region": "singapore", "numInstances": 1,
                                   "healthCheckPath": "/healthz",
                                   "envSpecificDetails": {"dockerfilePath": "./deploy/dashboard/Dockerfile", "dockerContext": "."}}}
        code, data = call("POST", "/services", body)
        print(code, json.dumps(summary(data.get("service", data)) if code in (200, 201) else data, ensure_ascii=False, indent=1))
        print("환경 변수:", ", ".join(sorted(env)), "(값은 출력하지 않음)")
    elif cmd == "set-env":
        need_yes()
        sid, key, env_file = args[:3]
        values = dict(l.split("=", 1) for l in Path(env_file).expanduser().read_text().splitlines() if "=" in l)
        value = values[key].strip().strip("'\"")
        code, data = call("PUT", f"/services/{sid}/env-vars/{key}", {"value": value})
        print(code, key, "설정됨 (값은 출력하지 않음)" if code in (200, 201) else data)
    elif cmd == "create-postgres":
        need_yes()
        body = {"name": args[1], "ownerId": args[0], "plan": plan if plan != "starter" else "free", "region": "singapore", "version": "16"}
        code, data = call("POST", "/postgres", body)
        keep = ("id", "name", "plan", "region", "status", "version", "expiresAt")
        print(code, json.dumps({k: data.get(k) for k in keep} if code in (200, 201) else data, ensure_ascii=False, indent=1))
    elif cmd == "postgres-env":
        code, data = call("GET", f"/postgres/{args[0]}/connection-info")
        if code != 200:
            sys.exit(f"연결 정보 조회 실패 {code}: {data}")
        out = Path(args[1])
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(f"DATABASE_URL={data['externalConnectionString']}\nDATABASE_URL_INTERNAL={data['internalConnectionString']}\n")
        out.chmod(0o600)
        print(f"저장: {out} (권한 600, 내용은 출력하지 않음)")
    elif cmd == "delete":
        need_yes()
        s = service(args[0])
        if not str(s.get("name", "")).startswith(TEST_PREFIX):
            sys.exit(f"{s.get('name')}: 테스트 서비스({TEST_PREFIX}…)만 지울 수 있음")
        code, data = call("DELETE", f"/services/{args[0]}")
        print("삭제" if code in (200, 204) else f"실패 {code} {data}")
    else:
        sys.exit(__doc__.strip())


if __name__ == "__main__":
    main()
