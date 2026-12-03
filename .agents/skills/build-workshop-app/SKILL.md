---
name: build-workshop-app
description: 관리자가 웹 폼(docs/apps/spec-builder.html)에서 만든 app-spec.json으로 moco 워크숍 앱을 만든다. 프롬프트를 서버 전용 템플릿 파일로 분리·최적화하고 SDK·보안 규칙을 적용한 뒤, 관리자 페이지에 바로 올릴 zip까지 만든다. 설문·투표·AI 실습·역량 모델링 같은 워크숍 앱을 새로 만들거나, 바이브 코딩한 기존 앱(claude.ai 아티팩트 등)을 플랫폼으로 옮길 때 쓴다.
---
# 워크숍 앱 만들기

결과물은 `apps/<앱 ID>/`의 정적 앱과 `release/apps/<앱 ID>-<버전>.zip`이다. zip은 관리자 페이지에 그대로 올린다. 시작 전에 [docs/apps/sdk.md](../../../docs/apps/sdk.md), [references/prompt-templates.md](references/prompt-templates.md), [references/app-patterns.md](references/app-patterns.md), [references/design.md](references/design.md)를 읽는다.

## 설계 제약

설계 제약의 원본은 [docs/apps/constraints.json](../../../docs/apps/constraints.json)이다. 고정 제약(개인정보·프롬프트·앱 형태·자료·운영)은 바꿀 수 없고, 조정 제약(기능, 단계·과제 수, 토큰, 입력 길이, 참가자당 AI 호출, 자유 프롬프트, 파일 업로드, 내려받기 형식, 참조 소스)은 관리자가 명세의 `constraints`에 정한다. 비어 있으면 기본값이다. 결과물은 이 범위를 넘지 않는다. 요구가 제약을 넘으면 몰래 늦추지 말고, 어느 제약(`[id]`) 때문에 안 되는지와 관리자가 바꿀 수 있는 제약인지를 알리고 멈춘다.

## 절대 규칙

- 프롬프트 문구는 앱 코드(JS·HTML)에 두지 않는다. `prompts/<템플릿 ID>.md`와 `.json`에 두고, 앱은 `moco.ai.ask({ template, vars })`로 ID와 값만 보낸다. 서버만 템플릿을 읽고, 브라우저에는 내려가지 않는다.
- 참가자 개인정보 입력란을 만들지 않는다. 고객 자료·역량 사전·예시 데이터를 앱이나 템플릿에 넣지 않고 소스 라이브러리 ID로 참조한다.
- 저장·AI·다운로드는 SDK만 쓴다. `fetch`, 외부 AI 주소, API 키, 허용되지 않은 외부 리소스를 쓰지 않는다.
- AI 결과는 데이터로 다룬다. 화면에 넣을 때 `textContent` 또는 이스케이프 함수를 거친다.
- 다른 고객사 프로젝트에서 나온 자료(예: `examples/psi-skill-workshop-main`)는 읽기만 하고 저장소·결과물에 복사하지 않는다.

## 절차

0. **제약 보여 주기.** `python3 scripts/app_constraints.py --open`을 실행한다. 제약 원본을 명세 작성 폼에 반영하고 브라우저로 열어서, 관리자가 그 화면의 "0. 설계 제약"에서 범위를 보고 조정하게 한다. 명세가 있으면 `--spec <경로>`를 붙여 적용될 값을 출력하고 보고에 그대로 옮긴다.
1. **명세 확인.** `app-spec.json` 경로를 받는다. 없으면 관리자에게 `docs/apps/spec-builder.html`로 만들어 달라고 하거나, 대화로 받은 요구를 [app-spec 형식](../../../docs/apps/app-spec.schema.json)으로 정리해 보여 주고 확인받는다. 앱 목적, 단계, 템플릿별 입력·출력이 비어 있으면 그것만 묻는다. 확정한 명세는 `apps/<ID>/app-spec.json`에 둔다. 프롬프트 과제가 들어 있으므로 `--package`가 zip에서 자동으로 뺀다.
2. **템플릿 작성.** 명세의 템플릿마다 `apps/<ID>/prompts/<템플릿 ID>.json`(변수·출력 스키마)과 `.md`(본문)를 만든다. [prompt-templates.md](references/prompt-templates.md)의 형식·보안 규칙·최적화 점검표를 모두 적용하고, 템플릿마다 `.cases.json`에 정상·경계·악성 입력 사례를 3개 이상 쓴다. 여러 템플릿이 공유하는 규칙(문체 등)은 `prompts/_partials/`로 뺀다.
3. **앱 작성.** [assets/app-skeleton](assets/app-skeleton)을 `apps/<ID>/`로 복사해서 시작한다. 명세의 단계·입력·동작·결과 표시·내보내기를 [app-patterns.md](references/app-patterns.md) 방식으로 구현한다. 명세의 `design`과 `ui`는 [design.md](references/design.md)대로 토큰 블록·`app.css`·`ui.js`·`assets/` 파일로 옮긴다. 화면은 `blocks.js`가 `ui.js`로 그리므로 명세 작성 폼의 미리보기와 같다. 화면 구성·CSS가 바뀌면 `ui.js`·`app.css`만 다시 쓴다. 매니페스트의 `capabilities`, `templates`, `sources`는 실제로 쓰는 것만 적는다.
4. **검사.** `python3 scripts/app_check.py apps/<ID>`를 실행한다. 오류가 0이 될 때까지 고친다. 경고는 하나씩 확인하고, 남기는 경고는 이유를 보고에 쓴다.
매니페스트는 명세 제약에 맞춘다. `capabilities`는 허용된 것 안에서, `ai.maxTokens`는 `maxTokens` 이하, 참가자당 호출 한도가 있으면 `limits.aiCallsPerParticipant`에 적는다. 검사 스크립트가 폴더의 `app-spec.json`으로 이 제약을 함께 확인한다.
5. **패키지.** `python3 scripts/app_check.py apps/<ID> --package release/apps/<ID>-<버전>.zip`으로 zip을 만든다. 검사를 통과해야만 만들어진다.
6. **보고.** 적용한 제약 값, zip 경로, 화면 단계, 템플릿 목록(변수·출력), 사례 파일, 남은 경고, 관리자가 할 일(업로드 → 미리보기에서 사례 실행 → 승인)을 짧게 정리한다.

## 디자인을 말로 고치기

관리자가 "버튼을 남색으로", "어둡게", "왼쪽 단계 목록으로"처럼 디자인 변경을 요청하면:

1. 대상 명세(`apps/<ID>/app-spec.json` 또는 관리자가 준 파일)의 `design`과 `ui`만 고친다. 바꿀 수 있는 것은 [design-edit 템플릿](../../../docs/apps/builder/prompts/design-edit.json)의 출력과 같다: 색 토큰 5개(#RRGGBB)·글꼴·모서리·간격, 블록 추가·삭제·이동·수정과 화면 추가(`blocks.schema.json`의 종류·변형·속성, 등록된 이미지만), 사용자 CSS(외부 `url()`·`@import`·`expression`·스크립트 금지). 원본 HTML 블록과 애니메이션은 지원하지 않는다고 답한다.
2. 요청하지 않은 값은 건드리지 않는다. 바꾼 뒤 글자 색과 배경·면 색의 대비가 4.5:1 이상인지 계산하고, 못 맞추면 적용하지 않고 이유를 말한다. 배경을 어둡게 하면 글자·면 색도 함께 맞춘다.
3. `design.template`을 `custom`으로 바꾸고, 바뀐 값을 "주 색 #0F6E6A → #2F3C7E"처럼 보고한다.
4. 앱이 이미 만들어져 있으면 `index.html`의 `design-tokens` 블록, `app.css`, `ui.js`를 [design.md](references/design.md)대로 다시 쓰고 검사·패키지를 다시 돈다.
5. 관리자가 폼의 "불러오기"로 명세를 열면 미리보기에서 결과를 확인할 수 있다고 알린다.

명세 작성 폼에서도 같은 요청을 "말로 고치기"에 적을 수 있다. 관리자 페이지에서는 서버 템플릿 `design-edit`가, 파일로 열었을 때는 빠른 명령 해석기가 처리하고, 두 경우 모두 허용된 값과 대비 기준만 통과한다.

## 컨테이너 앱으로 만들기

서버 쪽 로직(프롬프트 조립, 자료 검색, 엑셀 생성)이 필요하면 정적 앱 대신 컨테이너 앱으로 만든다. 규격은 [docs/operations/container-apps.md](../../../docs/operations/container-apps.md).

1. [assets/container-skeleton](assets/container-skeleton)을 `workshop-apps/<앱 ID>/<버전>/`으로 복사해서 시작한다. `moco.json`의 id·version을 경로와 맞춘다.
2. 프롬프트는 `server/prompts/`에 템플릿으로 두고 `template.mjs`로 렌더링한다. 브라우저 코드(`public/`)에는 프롬프트 문구를 두지 않는다.
3. AI는 게이트웨이 `/v1/ai/messages`, 저장은 `/v1/data`로만 한다. 기능마다 `label`을 붙여 사용량을 나눈다. Anthropic 키·DB 접속 정보를 쓰지 않는다.
4. 큰 서버 쪽 자료(Pool 등)를 넣으면 `moco.json` `serverData`에 출처·승인 근거를 적는다. 브라우저 폴더에는 넣지 않는다.
5. `node --test test/*.test.mjs`(가짜 게이트웨이)와 `python3 scripts/container_check.py <폴더>`를 통과시킨다. 경고(게이트웨이 밖 주소 등)는 보고에 적는다.
6. zip으로 묶어 관리자 대시보드에 올린다. 빌드·스캔은 `app-build.yml`, 배포는 운영자 승인 후 대시보드가 한다.

## 기존 바이브 코딩 앱 옮기기

1. 앱에서 AI를 부르는 곳(`window.claude.use('sample')`, `fetch('/api/ai')` 등)과 프롬프트를 조립하는 함수를 찾는다.
2. 프롬프트마다 고정 문구는 템플릿 본문으로, 조립에 쓰인 값은 `vars`로 나눈다. 조건 분기(`more ? … : …`)는 섹션(`{{#more}}`)으로, 반복(`map(...).join`)은 목록 변수로 바꾼다. 문자열 길이·개수 자르기(`slice(0, 6000)`)는 변수 스키마의 `maxLength`·`maxItems`로 옮긴다.
3. 모든 요청에 붙던 공통 규칙(예: 문체 상수)은 `_partials`로 옮긴다.
4. 페이지에 내장된 자료(base64, 큰 JSON)와 브라우저 쪽 검색은 지우고 `moco.sources.search` + `attach`로 바꾼다. 원본 자료는 관리자가 소스 라이브러리에 따로 등록한다고 보고에 적는다.
5. 저장소는 `moco.db`, 내려받기는 `moco.downloads`, 외부 라이브러리·글꼴은 `/_moco/vendor`·`/_moco/fonts`로 바꾼다.
6. 원본 앱의 화면 흐름과 문구는 유지한다. 바꾼 곳과 바꾸지 못한 곳을 보고한다.
