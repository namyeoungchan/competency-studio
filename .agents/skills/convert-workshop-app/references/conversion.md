# 점검 기준과 변환 방식

목표 규격은 [컨테이너 앱](container-apps.md)이다: `moco.json` + digest 고정 `Dockerfile` + `/healthz` + 참가 코드 세션 + AI·저장은 게이트웨이. 기준 틀은 [`assets/container-skeleton`](../assets/container-skeleton)이다.

## 검토 목록

자동 점검(`scripts/app_intake.py`)은 패턴으로 찾는다. 에이전트는 코드를 읽고 아래를 확인해 `add-finding`으로 보탠다.

| 무엇 | 확인할 것 | 심각도 기준 |
|---|---|---|
| 비밀값 | 키·토큰·비밀번호 하드코딩, 설정 파일, 주석 속 키, git 기록 흔적 | 실제 값이면 critical |
| AI 호출 경로 | 브라우저·서버가 AI를 직접 부르는지, 임의 프롬프트를 받는 중계 API가 있는지, 프롬프트가 어디서 조립되는지(브라우저면 몇 곳·어떤 함수) | 중계·직접 호출 high |
| 내장 자료 | 큰 base64·JSON·내장 표의 정체(고객사명·인명·내부 문서 흔적). 출처를 모르면 고객 자료로 본다 | 고객 자료면 high |
| 출력 처리 | AI 응답·사용자 입력을 `innerHTML`·템플릿 문자열 HTML로 넣는지(이스케이프 함수가 있는지), `eval`, 동적 `<script>` | 이스케이프 없으면 high |
| 개인정보 | 이름·연락처·이메일 입력란, 참가자 식별을 실명으로 하는지, 로그에 입력 원문을 남기는지 | high |
| 인증·권한 | 공용 비밀번호, 인증 없는 API, 다른 참가자 데이터 접근 가능 여부 | 인증 없는 AI API high |
| 외부 통신 | CDN·글꼴·분석 스크립트·웹훅·외부 API. 참가자 입력이 밖으로 나가는지 | 입력 송신 high, 리소스 medium |
| 서버 입력 검증 | 본문 크기 제한, 경로 탈출(정적 파일), 타입·길이 검증, 오류 메시지에 내부 정보 | medium |
| 의존성 | 버전 미고정, lockfile 없음, 알려진 취약 버전(예: 오래된 xlsx·pdf.js), 설치 스크립트 | 알려진 취약점 medium~high |
| 저장 | localStorage 등 브라우저 저장의 범위(참가자·기기 간 섞임), 여러 날 이어 쓰기 필요 여부 | low |
| 운영 | 응답 시간(긴 생성), 동시 사용, 큰 업로드, 오류 시 사용자 안내 | low~medium |

근거는 파일·줄·짧은 인용으로 남기고, 비밀값은 앞 6자만 남긴다. 확인만 필요한 항목(고칠 수 없음, 리뷰 대상)은 `--no-fix`.

## 변환 방식

### 공통

- `moco.json`: `id`·`version`은 관리자가 고른 값, `type: "container"`, `static: "public"`, `health: "/healthz"`, `capabilities`는 실제로 쓰는 것만(`ai`, `data` …), `plan: "starter"`.
- `Dockerfile`: 기준 틀 그대로(허용 베이스 이미지 digest 고정, `npm ci --omit=dev --ignore-scripts`, 실행 이미지에서 npm 제거, `USER node`). `.dockerignore`에 `test`, `node_modules`, `*.md`.
- 서버: 기준 틀의 `session()`·`gateway()`·`readJson()`·보안 헤더·정적 파일(허용 목록 또는 경로 탈출 차단)을 쓴다. 환경 변수는 `PORT`, `WORKSHOP_ID`, `APP_ID`, `MOCO_GATEWAY_URL`, `MOCO_GATEWAY_TOKEN`, `MOCO_SESSION_PUBLIC_KEY`, `MOCO_RELEASE`만.
- 입장: 원본 앱 시작 전에 참가 코드 화면을 띄운다(`/api/me` 401이면 코드 입력 → `/api/session`). 세션 쿠키는 HttpOnly·SameSite=Strict. 이름·이메일을 받지 않는다.
- AI: 서버가 `/v1/ai/messages`로 보낸다. `label`은 기능 이름, JSON을 기대하면 `format: "json"`(+ 가능하면 `schema`), `maxTokens`는 원본 수준(최대 8000). 게이트웨이 오류 코드(`budget_exceeded`, `rate_limited`, `closed`, `session_expired`, `output_invalid`, `refused`)를 원본 화면의 오류 안내로 연결한다.
- 저장: 기본은 원본 방식을 유지한다. 관리자가 저장 항목을 체크했으면 `/v1/data/<collection>/<id>`로 옮긴다(참가자별 범위, 256KB 이하, 문자열은 게이트웨이가 마스킹).
- 외부 라이브러리: npm 정확한 버전으로 `package.json`에 넣고 서버가 `/vendor/<파일>`로 `node_modules`에서 허용 목록만 제공한다. 글꼴은 시스템 글꼴로 바꾸거나 npm 글꼴 패키지를 같은 방식으로 제공한다. 알려진 취약 버전은 올리거나 위험한 옵션을 끈다(예: pdf.js `isEvalSupported: false`).
- CSP: `default-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'`. 원본이 인라인 스크립트 한 파일이면 `script-src 'self' 'unsafe-inline'`을 허용하고 보고에 적는다. 이미지 `data: blob:`, 워커 `'self' blob:`은 필요할 때만.
- 내장 자료: 지우고, 그 자료에 기대던 기능이 어떻게 되는지(빈 목록, 사용자 업로드로 대체 등) 보고한다. 이미지·로고처럼 고객 자료가 아닌 자산은 `public/`의 파일로 꺼낸다(base64 data URI 대신).

### 앱 유형별

| 유형 | 방식 |
|---|---|
| 작은 앱 (AI 기능이 몇 개, 프롬프트가 짧음) | 기준 틀처럼 기능별 API(`POST /api/<기능>`)를 만들고, 프롬프트는 `server/prompts/<기능>.md` 템플릿 + 서버 렌더링(참가자 입력은 `<태그>` 안에, `< > {{ }}` 전각 치환). 브라우저는 값만 보낸다. |
| 큰 단일 HTML 앱 (프롬프트가 화면 로직과 얽혀 많음, 예: 역량 스튜디오) | **런타임 캡처** 방식. 아래 참고. 손으로 수십 개 프롬프트를 옮기면 원본과 어긋나기 쉽다. 예시 변환기 `assets/runtime-capture/conv.mjs`를 작업 폴더로 복사해 `[앱마다]` 표시를 맞춰 쓴다. |
| Node 서버가 이미 있는 앱 | 서버 구조는 살리고 AI 호출부만 게이트웨이로, 인증을 참가 코드 세션으로 바꾼다. 임의 프롬프트 중계 API는 기능별 API로 바꾼다. |
| 정적 앱 (AI 없음) | 기준 틀 서버로 정적 파일만 제공하고 입장 화면을 붙인다. 내장 자료·외부 리소스만 정리한다. |

### 런타임 캡처 (큰 단일 HTML 앱)

원본의 AI 함수가 브라우저 상태(`S.p` 같은 프로젝트 객체)로 프롬프트를 만들고 `ai(key, label, prompt)` 같은 한 곳에서 호출할 때 쓴다.

1. 원본 `<script>`를 JS 파서(acorn + acorn-walk, 작업 폴더에만 설치)로 읽는다.
2. **서버 모듈**: AI 함수 목록과, 그 함수들이 참조하는 최상위 선언을 의존성 닫힘으로 모아 그대로 복사한다. DOM·저장·화면 함수(`render`, `toast`, `$`, `Store` …)와 내장 자료 로더는 빈 구현으로 대신한다. `ai()`는 "n번째 호출이면 프롬프트를 던지고, 그 전 호출은 `{}`를 돌려주는" 대역으로 둔다. 요청마다 `createRuntime()`으로 새로 만들어 참가자 간 상태가 섞이지 않게 한다.
3. **브라우저**: AI 함수 안의 프롬프트 템플릿 선언·대입과 프롬프트 상수(규칙·문체 등), 소스 조립 함수를 지운다. `ai()`의 프롬프트 인자는 `{ fn: 함수명, args: [인자(객체는 ID로)], idx: 루프 번호 }`로 바꾸고, `ai()`는 `/api/ai`에 기능·인자·필요한 상태(프로젝트, 선택한 자료)를 보낸다.
4. **서버 `/api/ai`**: 허용 목록의 함수만, 인자 개수·호출 번호·상태 형태를 확인하고 런타임을 돌려 프롬프트를 얻은 뒤 게이트웨이로 보낸다. 본문 상한을 둔다(예: 8MB).
5. 확인: 모든 AI 함수를 표본 상태로 돌려 프롬프트가 나오는지, 브라우저 파일에 프롬프트 표식(`<과제>`, `출력 형식`, 역할 문장 등)이 0건인지, 헤드리스 브라우저에서 실제 버튼 하나가 끝까지 동작하는지.

입장 화면은 `assets/runtime-capture/gate.js`를 그대로 쓴다. 변환기 자체는 앱 zip에 넣지 않는다(원본 CDN 주소 등이 들어 있어 검사 경고가 난다). 다시 만들 일이 있으면 `.app-intake/<job>/`에 둔다.

## 보고에 꼭 넣을 것

- 고친 항목 ↔ 점검 ID, 규격 때문에 추가로 바꾼 것
- 지운 내장 자료와 그 때문에 달라진 기능
- 허용한 예외(`'unsafe-inline'`, 취약 버전 유지 등)와 이유
- 스튜디오에 올리면 소스가 레포에 커밋된다는 점(레포가 공개면 프롬프트 노하우가 공개됨)
