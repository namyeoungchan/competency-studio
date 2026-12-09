# 컨테이너 앱

관리자 대시보드에 소스와 Dockerfile을 zip으로 올리면 플랫폼이 압축을 풀고, 검사하고, 빌드해서 워크숍 서버에 배포한다. 역량 스튜디오처럼 서버 쪽 로직(프롬프트 조립, 자료 검색, 엑셀 생성)이 필요한 앱을 위한 경로다. 서버 코드가 없는 설문·투표 앱은 지금처럼 [정적 앱](../apps/README.md) 경로를 쓴다.

컨테이너 안의 코드를 믿지 않아도 마스킹·참가자별 과금·워크숍 격리가 지켜지도록, 그 규칙은 컨테이너 밖의 **플랫폼 게이트웨이**가 맡는다. 컨테이너는 AI 키·Render 키·DB 접속 정보를 받지 않는다.

## 흐름

| 단계 | 하는 곳 | 내용 |
|---|---|---|
| ① 업로드 | 대시보드 | zip 받기. 고객사 관리자와 운영자 모두 가능 |
| ② 압축 해제·검사 | 대시보드 | 경로 탈출·심볼릭 링크·압축 폭탄 차단, `scripts/container_check.py` 규칙 (아래) |
| ③ 소스 보관 | 비공개 앱 레포 | `workshop-apps/<앱 ID>/<버전>/`에 커밋. 버전은 바꾸지 않는다 |
| ④ 빌드·스캔 | GitHub Actions `app-build.yml` | 다시 검사 → `docker build` → 취약점·비밀값 스캔(CRITICAL이면 중단) → SBOM → GHCR에 digest로 저장 → 대시보드에 결과 통보 |
| ⑤ 미리보기 | 대시보드 | 테스트 워크숍 서비스에 배포하고 `/healthz`·스모크 확인 |
| ⑥ 승인 | moco 운영자 | 코드 리뷰(게이트웨이 밖 송신, 서버 쪽 내장 자료 출처 포함) 후 승인. 고객사 관리자는 승인할 수 없다 |
| ⑦ 배포 | 대시보드 | 워크숍 서버에 같은 digest를 배포. 켜기·끄기·동결 규칙은 [운영 대시보드](control-plane.md) 그대로 |

한 버전은 한 번만 빌드하고, 여러 워크숍에 같은 이미지(digest)를 배포한다. Render는 빌드하지 않고 이미지만 받는다. 비공개 GHCR 이미지를 받으려면 Render에 레지스트리 자격 증명을 등록한다(구현 전 Render 문서로 확인).

## zip 구성

```
moco.json            앱 정보 (아래)
Dockerfile           빌드 방법
package.json + package-lock.json   (Node) 또는 requirements.txt (Python, --require-hashes 권장)
server/…             서버 코드. 프롬프트 템플릿은 여기(server/prompts)에 둔다
public/…             브라우저로 내려가는 파일 (moco.json static으로 바꿀 수 있음)
```

기준 프로젝트: [assets/container-skeleton](../../.agents/skills/build-workshop-app/assets/container-skeleton). `node --test test/*.test.mjs`로 가짜 게이트웨이를 띄워 세션·AI·저장·주입 무력화·보안 헤더·경로 탈출을 확인한다.

### moco.json

```json
{
  "id": "competency-studio", "name": "역량 스튜디오", "version": "24", "type": "container",
  "static": "public", "health": "/healthz", "plan": "starter",
  "capabilities": ["ai", "data", "sources"], "ai": { "maxTokens": 8192 },
  "serverData": "PSI 역량 Pool — 원 고객사 승인 2026-12-10 (문서 번호)"
}
```

`serverData`는 서버 쪽에 큰 자료(Pool 등)를 넣을 때 출처와 승인 근거를 적는다. 없는데 큰 자료가 있으면 검사가 막는다. 브라우저로 내려가는 폴더에는 어떤 경우에도 넣을 수 없다.

## Dockerfile 규칙

원본은 [container-policy.json](../apps/container-policy.json)이다.

- 모든 `FROM`은 허용 베이스 이미지를 `@sha256:` digest로 고정한다 (예: `node:22-alpine@sha256:…`).
- 마지막 단계에 root가 아닌 `USER`와 `CMD`/`ENTRYPOINT`가 있다.
- `ADD https://…`, `curl … | sh` 같은 원격 실행을 쓰지 않는다. Node는 `npm ci`로 lockfile 그대로 설치한다.
- `ARG`/`ENV`에 비밀값 기본값을 넣지 않고, `ANTHROPIC_API_KEY`·`RENDER_API_KEY`·`DATABASE_URL`을 두지 않는다. `.env`·키 파일을 올리지 않는다.
- 서버는 `PORT`로 대기하고 `GET /healthz`에 응답한다.

## 런타임 계약

| 환경 변수 | 뜻 |
|---|---|
| `PORT` | 대기 포트 |
| `WORKSHOP_ID`, `APP_ID` | 이 서버가 맡은 워크숍·앱 |
| `MOCO_GATEWAY_URL`, `MOCO_GATEWAY_TOKEN` | 게이트웨이 주소와 이 워크숍·앱 범위로 제한한 토큰. 배포할 때마다 새로 발급 |
| `MOCO_SESSION_PUBLIC_KEY` | 참가자 세션 서명 검증용 Ed25519 공개키 |
| `MOCO_RELEASE` | 배포된 버전 |

- 참가자는 컨테이너 화면에서 참가 코드를 입력한다. 컨테이너는 코드를 게이트웨이 `/v1/sessions`에 넘기고, 게이트웨이가 서명한 세션 토큰을 HttpOnly·SameSite=Strict 쿠키로 둔다. 컨테이너는 요청마다 서명·워크숍·앱·만료를 검증하고, 게이트웨이 호출에 토큰을 그대로 넘긴다. 신원을 정하는 것은 게이트웨이다.
- 프롬프트는 서버 코드에서 만든다. 참가자 입력은 `<태그>` 블록 안에만 넣고 `<` `>` `{{` `}}`를 전각으로 바꾼다(기준 프로젝트의 `template.mjs`).
- 응답에 CSP(`connect-src 'self'`, `frame-ancestors 'none'`)와 `nosniff`를 건다. 라이브러리·글꼴은 이미지 안에 넣어 직접 제공한다.

## 게이트웨이 API

모든 요청에 `Authorization: Bearer <MOCO_GATEWAY_TOKEN>`, 참가자 작업에는 `X-Moco-Session: <세션 토큰>`을 붙인다.

| 호출 | 동작 |
|---|---|
| `POST /v1/sessions` `{ code }` | 참가 코드 확인 → `{ token, participant: { code, day }, expiresAt }`. 틀리면 `invalid_code` |
| `POST /v1/ai/messages` `{ system?, messages, maxTokens, format?, schema?, label, cache? }` | 마스킹 → 예산·대기열 → Anthropic 호출 → (json이면) 스키마 검증 → 참가자·앱·label별 사용량 기록 → `{ text, json, usage }`. `cache: true`면 system을 5분 캐시에 올린다(다시 읽으면 system 입력 요금 1/20, 처음 쓸 때 1.25배). 고정 지시만 system에 두고 호출마다 달라지는 입력은 messages에 둘 때만 켠다 |
| `POST /v1/ai/count_tokens` | 호출 전 토큰 확인 |
| `GET·PUT·DELETE /v1/data/<collection>/<id>`, `GET /v1/data/<collection>` | 저장. 범위는 워크숍 × 앱 × 참가 코드. 문자열은 저장 전 마스킹. 문서 256KB 이하 |
| `POST /v1/forms/<form>/submit`, `GET /v1/forms/<form>/results` | 설문·투표 |
| `GET /v1/sources/search?q=&ids=` · `POST /v1/sources/text` `{ refs }` | 소스 라이브러리 검색과 원문 (서버 쪽에서만) |

`label`은 사용량을 기능별로 나눠 보는 이름(예: `recommendComps`)이다. 오류는 `{ code, message }`:

| 코드 | HTTP | 뜻 |
|---|---|---|
| `forbidden` | 401 | 게이트웨이 토큰이 없거나 폐기됨 |
| `invalid_code` · `session_expired` | 401 | 참가 코드가 틀림 · 세션 서명·만료·워크숍 범위가 맞지 않음 |
| `budget_exceeded` | 403 | 워크숍 AI 예산이 없거나 소진됨 |
| `closed` | 409 | 진행 중(OPEN)인 워크숍이 아님 |
| `prompt_too_large` | 413 | 프롬프트 20만 자 또는 문서 256KB 초과 |
| `output_invalid` · `refused` | 422 | 응답이 스키마에 맞지 않거나 잘림 · AI가 답하지 않음 (둘 다 사용량은 기록) |
| `rate_limited` | 429 | 참가자당 분당 호출 수, 워크숍 동시 호출 수, 제공자 한도 |
| `masking_failed` | 500 | 마스킹 실패 — 외부로 보내지 않음 |
| `upstream_failed` · `not_configured` | 502 · 503 | AI 제공자 오류 · 키 미설정 |

### 구현 (운영 대시보드 `/v1/**`)

- 게이트웨이는 운영 대시보드 백엔드 안에 있다(`backend/.../gateway`). 같은 Postgres에 사용량·참가 코드·앱 저장소를 둔다.
- 토큰: 서버 배포마다 `mgw_…` 토큰을 새로 발급해 환경 변수로 넘기고 DB에는 SHA-256만 둔다. 새 배포가 live가 되면 이전 토큰을 폐기한다.
- 세션: Ed25519(`MOCO_SESSION_PRIVATE_KEY`)로 서명, 12시간. 대시보드는 시작할 때 개인키·공개키가 한 쌍인지 확인한다. 틀린 참가 코드는 워크숍마다 분당 20번까지.
- AI: 시스템 지시문 맨 앞에 고정 가드 → 마스킹 → 참가자당 분당 20회·워크숍당 동시 8건 → Anthropic(공식 Java SDK, 모델 `MOCO_AI_MODEL`, effort `MOCO_AI_EFFORT`) → JSON이면 스키마 검증 → `usage_records`에 토큰·단가·환율·원화 요금·마스킹 건수 기록. `/v1/forms`·`/v1/sources`는 아직 없다.
- 운영자 화면: 워크숍 상세에서 참가 코드 발급·CSV, 참가자·일차·앱·기능·모델별 사용량과 요금, 예산 사용률(80% 주의, 100% 차단 — 감사 기록에 남음).


## 남는 위험

참가자 입력은 게이트웨이 마스킹보다 먼저 컨테이너에 들어온다. Render는 서비스별로 외부 송신을 막지 못하므로, 악의적인 코드가 원문을 밖으로 보내는 것은 기술로 완전히 막을 수 없다. 그래서 다음을 지킨다.

- 컨테이너 앱 배포는 moco 운영자의 코드 리뷰와 승인이 있어야 한다. 검사기는 게이트웨이 밖 주소를 경고로 모두 보여 준다.
- 컨테이너에는 게이트웨이 토큰(이 워크숍·앱 범위, 배포마다 새로 발급) 말고는 비밀값이 없다. 토큰이 새도 다른 워크숍에 접근할 수 없다.
- 소스·빌드 기록·SBOM·승인자를 버전마다 남겨, 문제가 생기면 어느 코드가 어디에 배포됐는지 추적한다.

## 예시 프로젝트를 옮길 때

`examples/competency-studio-complete`를 이 경로로 옮기면:

| 지금 | 컨테이너 앱 |
|---|---|
| `server.js` — BASIC_AUTH, `/api/ai`로 아무 프롬프트 중계 | 참가 코드 세션, 기능별 API만, AI는 게이트웨이 |
| 브라우저 JS에서 프롬프트 18개 조립 | 서버 코드(`server/prompts`)에서 조립. 브라우저는 값만 보냄 |
| `pool.b64`가 페이지 안에 | 서버 쪽 자료(`serverData`, 승인 필요) 또는 소스 라이브러리 |
| 브라우저 `localStorage` 저장 | 게이트웨이 `/v1/data` — 여러 날 이어 쓰기 |
| CDN 5곳 | 이미지 안에 포함 |
| 화면 흐름·문구·엑셀 | 그대로 |
