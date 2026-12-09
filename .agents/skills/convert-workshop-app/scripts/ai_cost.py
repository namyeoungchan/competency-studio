#!/usr/bin/env python3
"""AI 기능별 회당 예상 비용 (convert-workshop-app). 단가·환율·모델은 policy/ai-pricing.json — 스튜디오 게이트웨이가 요금을 매기는 값과 같다.

  python3 <skill>/scripts/ai_cost.py tokens <파일> [--lines 10-80]     텍스트 토큰 수 추정 (한글 1자 ≈ 1토큰, 그 밖은 3.5자 ≈ 1토큰, ±30%)
  python3 <skill>/scripts/ai_cost.py calc <features.json> [--participants 30] [--minutes 60]
                                                                      기능별 회당 비용·개선 제안을 표로 (저장은 app_intake.py cost)

features.json — 에이전트가 코드를 읽고 쓴다 (기능 하나 = AI 호출 한 종류):
  {"features": [{"id": "ideas", "name": "아이디어 생성", "file": "index.html", "line": 120,
                 "systemTokens": 2400, "inputTokens": 300, "outputTokens": 700, "maxTokens": 1500,
                 "cache": false, "callsPerParticipant": 3, "changes": ["…"], "simple": false}]}
  - systemTokens: 매번 같은 고정 지시(역할·규칙·형식·예시). inputTokens: 호출마다 달라지는 부분(참가자 입력·대화·자료).
    대신 "systemFrom" / "inputFrom": "경로[:시작-끝줄]"을 주면 그 텍스트로 추정한다 (경로는 features.json 기준).
  - outputTokens: 예상 출력(사고 토큰 포함). maxTokens: 출력 상한 → 최악의 경우 비용.
  - cache: 게이트웨이 요청에 cache: true를 보내는지 (system이 캐시 최소 길이 이상일 때만 실제로 캐시됨).
    cacheScope: "shared"(모든 참가자의 system이 같음, 기본) 또는 "participant"(system에 그 참가자의 자료가 들어 있어 본인 호출끼리만 재사용).
    burst: participant일 때 한 참가자가 5분 안에 이어서 부르는 횟수(예: 역량 5개를 차례로 생성하면 5).
  - repeatPrefixTokens / repeatScope / burst: (변환 전) 입력 앞부분 중 호출마다 똑같이 반복되는 길이와 범위 — 캐시 제안 계산에 쓴다.
  - changes: (변환 후) 이 기능에서 바꾼 것. simple: 분류·추출처럼 작은 모델로도 될 일이면 true.

캐시 가정: 같은 기능은 워크숍 시간(--minutes) 동안 고르게 불리고, 5분 창마다 처음 한 번만 캐시를 새로 쓴다.
Python 3.9+, 표준 라이브러리만.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1]
PRICING_FILE = SKILL / "policy/ai-pricing.json"
HANGUL = re.compile(r"[ㄱ-ㆎ가-힣]")
INT_FIELDS = ("systemTokens", "inputTokens", "outputTokens", "maxTokens")


def pricing() -> dict:
    return json.loads(PRICING_FILE.read_text(encoding="utf-8"))


def estimate_tokens(text: str) -> int:
    hangul = len(HANGUL.findall(text))
    other = len(re.sub(r"\s+", "", HANGUL.sub("", text)))
    return math.ceil(hangul + other / 3.5) if text.strip() else 0


def read_span(ref: str, base: Path) -> str:
    path, _, span = ref.partition(":")
    p = (base / path).resolve()
    if not p.is_file():
        raise ValueError(f"파일 없음: {ref}")
    lines = p.read_text(encoding="utf-8", errors="replace").splitlines()
    if span:
        a, _, b = span.partition("-")
        lines = lines[int(a) - 1:int(b or a)]
    return "\n".join(lines)


def normalize(features: list[dict], base: Path) -> list[dict]:
    out = []
    for f in features:
        f = dict(f)
        if not re.fullmatch(r"[A-Za-z0-9_.-]{1,40}", str(f.get("id", ""))):
            raise ValueError(f"기능 id는 영문·숫자·_.- 40자 이하: {f.get('id')!r}")
        for src, key in (("systemFrom", "systemTokens"), ("inputFrom", "inputTokens")):
            if f.get(src):
                f[key] = estimate_tokens(read_span(f[src], base))
        for k in INT_FIELDS:
            f[k] = int(f.get(k) or 0)
            if f[k] < 0:
                raise ValueError(f"{f['id']}.{k}는 0 이상")
        f["maxTokens"] = max(f["maxTokens"], f["outputTokens"])
        f["callsPerParticipant"] = float(f.get("callsPerParticipant") or 1)
        f["cache"] = bool(f.get("cache"))
        f["changes"] = [str(x)[:200] for x in f.get("changes") or []][:12]
        f["name"] = str(f.get("name") or f["id"])[:60]
        out.append(f)
    return out


def _usd(f: dict, p: dict, participants: int, minutes: int, output: int) -> tuple[float, bool]:
    model = f.get("model") or p["model"]
    price = p["prices"].get(model)
    if not price:
        raise ValueError(f"단가 없는 모델: {model}")
    sys_t = f["systemTokens"]
    cached = f["cache"] and sys_t >= p["cacheMinTokens"]
    if cached and f.get("cacheScope") == "participant":
        cpp = max(f["callsPerParticipant"], 1)
        writes = min(cpp, math.ceil(cpp / max(f.get("burst") or 1, 1)))
        system = (writes * price["cacheWrite"] + (cpp - writes) * price["cacheRead"]) * sys_t / cpp
    elif cached:
        calls = max(1, round(participants * f["callsPerParticipant"]))
        writes = min(calls, max(1, math.ceil(minutes / 5)))
        system = (writes * price["cacheWrite"] + (calls - writes) * price["cacheRead"]) * sys_t / calls
    else:
        system = sys_t * price["input"]
    return (system + f["inputTokens"] * price["input"] + output * price["output"]) / 1e6, cached


def per_call(f: dict, p: dict, participants: int, minutes: int) -> dict:
    usd, cached = _usd(f, p, participants, minutes, f["outputTokens"])
    worst, _ = _usd(f, p, participants, minutes, f["maxTokens"])
    rate = p["krwPerUsd"]
    return {"krw": round(usd * rate, 2), "worstKrw": round(worst * rate, 2), "cached": cached,
            "perParticipantKrw": round(usd * rate * f["callsPerParticipant"], 2)}


def suggestions(f: dict, p: dict, participants: int, minutes: int) -> list[str]:
    """원본(변환 전) 기능에 대한 개선 제안. 숫자는 이 기능 회당 기준."""
    out = []
    base = per_call(f, p, participants, minutes)["krw"]
    if not f["cache"] and f["systemTokens"] >= p["cacheMinTokens"]:
        alt = per_call({**f, "cache": True}, p, participants, minutes)["krw"]
        out.append(f"고정 지시 {f['systemTokens']:,}토큰을 system에 두고 cache: true → 회당 약 {base - alt:,.1f}원 절감 (참가자 입력은 messages로)")
    rep = int(f.get("repeatPrefixTokens") or 0)
    if not f["cache"] and rep >= p["cacheMinTokens"] and rep <= f["inputTokens"]:
        moved = {**f, "systemTokens": f["systemTokens"] + rep, "inputTokens": f["inputTokens"] - rep, "cache": True,
                 "cacheScope": f.get("repeatScope") or "shared"}
        alt = per_call(moved, p, participants, minutes)["krw"]
        who = "같은 참가자의 이어지는 호출" if moved["cacheScope"] == "participant" else "모든 참가자"
        if alt < base:
            out.append(f"입력 앞부분 {rep:,}토큰이 {who}에서 똑같이 반복됨 → 그 부분을 system으로 옮기고 cache: true → 회당 약 {base - alt:,.1f}원 절감")
        else:
            out.append(f"입력 앞부분 {rep:,}토큰이 반복되지만 5분 안에 이어 부르지 않아 캐시하면 쓰기 요금(1.25배)만 늘어남 — 캐시하지 않음")
    if f["cache"] and f.get("cacheScope") == "participant" and (f.get("burst") or 1) < 2:
        out.append("참가자별 캐시인데 5분 안에 다시 부르지 않음 — 캐시 쓰기(1.25배)만 늘어남. 캐시를 끄거나 이어지는 호출끼리 system을 같게 맞춤")
    if f["cache"] and f["systemTokens"] < p["cacheMinTokens"]:
        out.append(f"system이 {p['cacheMinTokens']}토큰보다 짧아 캐시가 되지 않음 — 공통 지시를 한 템플릿으로 모으거나 캐시를 끔")
    if f["inputTokens"] >= 3000:
        out.append(f"매번 보내는 입력이 {f['inputTokens']:,}토큰 — 내장 자료·전체 문서를 통째로 넣는지 확인하고 필요한 부분만(소스 검색·요약본) 보냄")
    if f["outputTokens"] >= 2000:
        out.append(f"출력 {f['outputTokens']:,}토큰 — 항목 수·문장 길이 제한, 짧은 JSON 키, 한 번에 다 만들지 말고 필요할 때 생성")
    if f["maxTokens"] >= 3 * max(f["outputTokens"], 1) and f["maxTokens"] > 1000:
        worst = per_call(f, p, participants, minutes)["worstKrw"]
        out.append(f"maxTokens {f['maxTokens']:,} — 최악의 경우 회당 {worst:,.1f}원. 예상 출력의 1.5~2배로 낮춤 (잘리면 게이트웨이가 output_invalid로 알려 줌)")
    if f.get("simple"):
        out.append("분류·추출처럼 단순한 일 — 작은 모델이면 훨씬 싸지만 게이트웨이는 지금 모델 하나만 씀(운영자 결정 필요)")
    return out


def compute(doc: dict, base: Path, participants: int, minutes: int, with_suggestions: bool) -> dict:
    p = pricing()
    features = normalize(doc.get("features") or [], base)
    rows = []
    for f in features:
        c = per_call(f, p, participants, minutes)
        rows.append({**{k: f[k] for k in ("id", "name", *INT_FIELDS, "callsPerParticipant", "cache", "changes")},
                     "cacheScope": f.get("cacheScope") or "shared", "burst": f.get("burst") or 1,
                     "file": str(f.get("file") or "")[:200], "line": int(f.get("line") or 0), **c,
                     "suggestions": suggestions(f, p, participants, minutes) if with_suggestions else []})
    per_participant = sum(r["perParticipantKrw"] for r in rows)
    return {"features": rows, "perParticipantKrw": round(per_participant, 1), "workshopKrw": round(per_participant * participants),
            "participants": participants, "minutes": minutes, "model": p["model"], "effort": p.get("effort"),
            "krwPerUsd": p["krwPerUsd"], "cacheMinTokens": p["cacheMinTokens"]}


def table(r: dict) -> str:
    lines = [f"{'기능':24} {'회당':>9} {'최악':>9} {'1인당':>9}  캐시"]
    for f in r["features"]:
        lines.append(f"{f['name'][:24]:24} {f['krw']:>8,.1f}원 {f['worstKrw']:>8,.1f}원 {f['perParticipantKrw']:>8,.1f}원  {'예' if f['cached'] else '-'}")
        lines += [f"    · {s}" for s in f["suggestions"]]
    lines.append(f"참가자 1명 {r['perParticipantKrw']:,.1f}원 · {r['participants']}명 워크숍 {r['workshopKrw']:,}원 ({r['model']}, $1={r['krwPerUsd']}원)")
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("tokens")
    s.add_argument("file")
    s.add_argument("--lines")
    s = sub.add_parser("calc")
    s.add_argument("file")
    s.add_argument("--participants", type=int, default=30)
    s.add_argument("--minutes", type=int, default=60)
    a = ap.parse_args()
    if a.cmd == "tokens":
        ref = a.file + (f":{a.lines}" if a.lines else "")
        print(estimate_tokens(read_span(ref, Path.cwd())))
        return
    path = Path(a.file)
    try:
        r = compute(json.loads(path.read_text(encoding="utf-8")), path.parent, a.participants, a.minutes, True)
    except (ValueError, json.JSONDecodeError) as e:
        sys.exit(f"오류: {e}")
    print(table(r))


if __name__ == "__main__":
    main()
