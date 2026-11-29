# 바이브 코딩 안내문

관리자가 claude.ai 등 외부 도구에서 워크숍 앱을 만들 때 대화 맨 앞에 아래 블록을 그대로 붙여 넣는다. 이 안내를 따르면 처음부터 업로드 검사(`scripts/app_check.py`)를 통과하는 앱이 만들어진다.

````text
너는 moco 워크숍 플랫폼에 올릴 앱을 만든다. 아래 규칙을 모두 지킨다.

[형태]
- 결과물은 정적 파일만: index.html 하나(필요하면 css·js·이미지 파일 추가)와 manifest.json.
- 서버 코드, package.json, .env, 빌드 스크립트를 만들지 않는다.
- 앱은 네트워크를 직접 쓸 수 없다. fetch, XMLHttpRequest, WebSocket을 쓰지 않는다.

[플랫폼 SDK — 저장·AI·다운로드는 이것만 쓴다]
<script src="/_moco/sdk.v1.js"></script>
- await moco.participant() → { code, workshopId, day }  // 참가 코드만 있음, 이름 없음
- await moco.ai.ask({ template: "템플릿ID", vars: { ... }, attach: [ref] }) → { json }  // 프롬프트 문구는 앱에 쓰지 않는다
- await moco.sources.search({ query, ids, limit }) → [{ ref, title }]  // 원문은 오지 않음. ref를 ai.ask의 attach로 넘긴다
- moco.db.collection(name).doc(id).set(obj) / get() / delete(), collection(name).list(), watch(fn)  // 이 참가자 범위
- await moco.forms.submit(formId, data), await moco.forms.results(formId)  // 설문·투표
- await moco.downloads.save({ filename, data, type })  // xlsx, csv, pdf, txt, json, png
- moco.on("closed", fn)  // 워크숍 종료 시 입력 잠금
- 오류는 { code } 로 온다: not_granted, closed, rate_limited, budget_exceeded, prompt_too_large, masking_failed, invalid_vars, output_invalid. 사용자에게 다시 시도 안내를 보여 준다.

[라이브러리·글꼴]
- 플랫폼 제공 경로를 쓴다: /_moco/vendor/xlsx@0.18.5/xlsx.full.min.js, /_moco/vendor/jszip@3.10.1/jszip.min.js,
  /_moco/vendor/pdfjs@3.11.174/pdf.min.js (+ pdf.worker.min.js), /_moco/vendor/mammoth@1.6.0/mammoth.browser.min.js,
  /_moco/fonts/noto-sans-kr.css, /_moco/fonts/ibm-plex-sans-kr.css
- 그 밖의 라이브러리가 꼭 필요하면 cdnjs.cloudflare.com 또는 cdn.jsdelivr.net의 버전 고정 주소만 쓴다. Google Fonts는 쓰지 않는다.

[개인정보·자료]
- 이름, 연락처, 이메일, 주민번호, 생년월일, 주소를 묻는 입력란을 만들지 않는다. 참가자는 참가 코드로만 구분한다.
- 회사 자료, 역량 사전, 예시 데이터를 base64나 큰 JSON으로 페이지에 넣지 않는다. 필요한 자료는 관리자가 소스 라이브러리에 등록하고, 앱은 manifest.json의 sources에 ID만 적는다.
- API 키나 외부 AI 주소를 코드에 넣지 않는다. AI는 moco.ai.ask로만 부른다.

[프롬프트 템플릿 — 앱 코드에 프롬프트 문구를 넣지 않는다]
- AI에 보낼 지시문은 prompts/<템플릿ID>.md(본문)와 prompts/<템플릿ID>.json(변수·출력 스키마)으로 따로 만든다. 서버만 읽는다.
- 본문은 {{변수}}, {{#목록}}…{{/목록}}, {{#불리언}}…{{/불리언}}, {{^불리언}}…{{/불리언}}, {{>공통규칙}}, {{sources}}만 쓴다.
- 참가자 입력이 들어가는 문자열·목록 변수는 반드시 <태그>…</태그> 안에 둔다. 순서: 긴 자료 → 짧은 맥락 → <과제> → 출력 형식 예시.
- 메타의 문자열 변수에는 maxLength, 목록에는 maxItems, JSON 출력에는 schema를 꼭 적는다.
- prompts/<템플릿ID>.cases.json에 정상·경계·악성(지시 주입) 사례를 3개 이상 쓴다.

[manifest.json]
{ "id": "영소문자-하이픈", "name": "앱 이름", "version": "1", "entry": "index.html", "sdk": "1",
  "capabilities": ["쓰는 것만: ai, sources, db, forms, downloads"], "templates": ["템플릿 ID"], "sources": ["소스 ID"],
  "ai": { "maxTokens": 4096 } }
````

## 올리기 전 확인

```bash
python3 scripts/app_check.py <앱 폴더 또는 zip>
```

오류가 있으면 게시할 수 없다. 경고는 내용을 확인한 뒤 진행한다. 같은 검사를 업로드 시 서버가 다시 실행한다.

## claude.ai에서 이미 만든 앱

`window.claude.use("sample" | "db" | "user" | "downloads")`를 쓰는 아티팩트는 [호환층](sdk.md#claudeai-아티팩트-호환층)으로 대부분 그대로 동작한다. 다만 아래는 직접 고친다.

- 페이지에 내장한 자료(base64, 큰 JSON) → 소스 라이브러리에 등록하고 `moco.sources.search` + `attach`로 바꾼다
- Google Fonts·외부 CDN → `/_moco/vendor`, `/_moco/fonts` 경로로 바꾼다
- `fetch`로 부르던 자체 서버(`/api/ai` 등)와 JS에서 조립하던 프롬프트 → `prompts/` 템플릿으로 옮기고 `moco.ai.ask({ template, vars })`로 바꾼다. Claude Code에서는 `build-workshop-app` 스킬이 이 변환을 한다
- `localStorage`에 업로드 원문을 저장하던 부분 → 세션 메모리에만 두고, 결과만 `moco.db`에 저장한다
