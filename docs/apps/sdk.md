# 워크숍 앱 SDK v1

워크숍 앱이 플랫폼과 주고받는 유일한 통로다. 앱은 격리된 iframe에서 실행되고 네트워크를 직접 쓰지 못하므로(`connect-src 'none'`), 저장·AI·다운로드는 모두 이 SDK를 거친다. 보안 기준은 [데이터 보호 기준](../security/data-protection.md)의 "워크숍 앱" 절을 따른다.

## 불러오기

```html
<script src="/_moco/sdk.v1.js"></script>
```

플랫폼이 앱과 같은 출처(`apps.<도메인>`)에서 SDK와 공용 라이브러리를 제공한다. 앱이 SDK 파일을 직접 복사해 넣지 않는다.

| 공용 경로 | 내용 |
|---|---|
| `/_moco/vendor/xlsx@0.18.5/xlsx.full.min.js` | 엑셀 읽기·쓰기 |
| `/_moco/vendor/jszip@3.10.1/jszip.min.js` | zip 풀기 |
| `/_moco/vendor/pdfjs@3.11.174/pdf.min.js`, `pdf.worker.min.js` | PDF 텍스트 추출 |
| `/_moco/vendor/mammoth@1.6.0/mammoth.browser.min.js` | docx 텍스트 추출 |
| `/_moco/fonts/noto-sans-kr.css`, `/_moco/fonts/ibm-plex-sans-kr.css` | 글꼴 |

공용 라이브러리를 추가하거나 버전을 올리면 이 표와 [바이브 코딩 안내문](vibe-coding-guide.md)을 같은 PR에서 고친다.

## 전송 규약

- 앱 → 플랫폼 화면: `parent.postMessage({ moco: 1, id, method, params }, "*")`
- 플랫폼 화면 → 앱: `{ moco: 1, id, ok: true, result }` 또는 `{ moco: 1, id, ok: false, error: { code, message } }`
- 앱은 sandbox iframe이라 출처가 `"null"`이다. 플랫폼 화면은 출처 대신 `event.source === iframe.contentWindow`로 보낸 쪽을 확인한다.
- 플랫폼 화면은 응답을 `"*"`로 보내므로, 응답에는 앱에 보여도 되는 값만 담는다. 세션 토큰·키·다른 참가자 데이터는 절대 담지 않는다.
- 플랫폼 화면은 매니페스트의 `capabilities`에 없는 메서드를 `not_granted`로 거부한다. 앱이 보낸 워크숍 ID·참가 코드는 쓰지 않고 세션 값을 쓴다.

## API

모든 메서드는 Promise를 반환한다.

### `moco.participant()`

```js
{ code: "P-017", workshopId: "ws-2027-01", day: 2, role: "participant" }  // 미리보기는 role: "preview"
```

개인정보는 없다. `code`는 고객사가 배정한 참가 코드다.

### `moco.ai.ask(request)` · capability `ai`

프롬프트 문구는 앱에 두지 않는다. 앱과 함께 올린 서버 전용 템플릿(`prompts/<ID>.json`·`.md`)을 ID로 부르고 변수 값만 보낸다. 브라우저에는 템플릿이 내려가지 않으므로, 앱 스크립트를 고쳐도 바꿀 수 있는 것은 선언된 변수 값뿐이다. 템플릿 형식·서버 처리·작성법은 [프롬프트 템플릿](../../.agents/skills/build-workshop-app/references/prompt-templates.md)에 있다.

| 필드 | 설명 |
|---|---|
| `template` | 매니페스트 `templates`에 있는 템플릿 ID. 필수 |
| `vars` | 템플릿 메타에 선언한 변수만. 형식·길이·개수를 넘으면 `invalid_vars` |
| `attach` | `moco.sources.search`가 돌려준 `ref` 목록. 템플릿에 `sources`가 있어야 한다 |
| `signal` | `AbortSignal`. 취소하면 `cancelled` |

```js
{ text, json, truncated, usage: { inputTokens, outputTokens } }
```

서버는 변수를 검증·무력화(`<` `>` `{{` `}}` → 전각)하고 한 번만 렌더링한 뒤, 고정 가드 문구를 붙이고 개인정보를 마스킹해 호출한다. JSON 출력은 템플릿 스키마로 검증한다. 사용량은 참가 코드·앱·템플릿 ID로 기록된다.

자유 프롬프트 `moco.ai.ask({ prompt, system })`는 매니페스트에 `ai.freeform: true`를 선언하고 관리자가 승인한 AI 실습 앱에서만 쓸 수 있다. 이때도 마스킹·예산·사용량 기록은 같다.

### `moco.sources.list()` · `moco.sources.search(query)` · capability `sources`

```js
await moco.sources.list();
// [{ id: "psi-bars-rules", title: "PSI BARS 개발 규칙", kind: "작성 원칙", mode: "always" }]
await moco.sources.search({ query: "고객 응대 성과", ids: ["competency-pool"], limit: 8 });
// [{ ref: "src_9f2…", sourceId: "competency-pool", title: "고객 지향", heading: "행동지표" }]
```

매니페스트 `sources`에 적은 소스만 보인다. 결과에는 원문이 없다. 원문은 `ai.ask`의 `attach`로 서버 안에서만 합쳐진다.

### `moco.db` · capability `db`

```js
const notes = moco.db.collection("projects");          // 기본 범위: 이 참가자
await notes.doc(id).set(obj);  await notes.doc(id).get();  await notes.doc(id).delete();
await notes.list({ where: ["projectId", "==", pid] });
const off = notes.watch(docs => render(docs));          // 변경 구독, off()로 해제
```

- 범위는 워크숍 × 앱 × 참가 코드다. 다른 참가자의 문서는 읽을 수 없다.
- 문서는 JSON 64KB 이하, 참가자당 앱별 500개 이하다. 문자열 값은 저장 전에 마스킹한다.
- 업로드한 자료의 원문은 저장하지 않는다. 결과물(역량 정의, 설문 답 등)만 저장한다.

### `moco.forms.submit(form, data)` · `moco.forms.results(form)` · capability `forms`

설문·투표 응답용이다. `submit`은 참가 코드당 폼별 최신 응답 하나를 유지한다. `results`는 선택형 항목의 집계(항목별 건수)만 돌려주고 개별 응답은 돌려주지 않는다. 개별 응답은 관리자 화면에서만 본다.

### `moco.downloads.save({ filename, data, type })` · capability `downloads`

sandbox iframe은 직접 내려받지 못하므로 플랫폼 화면이 대신 저장한다. `data`는 `Blob`·`ArrayBuffer`·문자열, 20MB 이하. 허용 확장자는 xlsx, csv, pdf, txt, json, png다.

### `moco.on(event, fn)`

| 이벤트 | 시점 |
|---|---|
| `closed` | 워크숍 종료. 이후 `ai`·`db` 쓰기·`forms.submit`은 `closed` 오류 |
| `budget` | 워크숍 AI 예산 80%·100% 도달. `{ ratio }` |

## 오류 코드

`not_granted`, `closed`, `cancelled`, `rate_limited`, `budget_exceeded`, `prompt_too_large`, `masking_failed`, `invalid_vars`, `template_not_found`, `output_invalid`, `refused`, `quota_exceeded`, `server`

## claude.ai 아티팩트 호환층

claude.ai에서 만든 앱을 크게 고치지 않고 올릴 수 있도록, SDK는 `window.claude.use(name)`을 아래 범위에서 제공한다. 실제 아티팩트(PSI 역량 스튜디오 v22)가 쓰는 호출만 맞췄다. claude.ai 쪽 형태가 바뀌면 이 표와 SDK를 함께 고친다.

| `use(name)` | 반환 | SDK 대응 |
|---|---|---|
| `"sample"` | `fn(prompt, { signal })` → `{ text, truncated }`, `fn.json(prompt)` → 객체 | 자유 프롬프트 `ai.ask({ prompt })`. `ai.freeform` 승인이 없으면 `not_granted`이므로, 옮길 때는 템플릿 호출로 바꾼다 |
| `"db"` | `collection(path).doc(id).set/delete`, `.where(f, "==", v)`, `.onSnapshot(cb, err)` | `db`. `data/users/<id>/ws/<이름>` 경로는 `<이름>`으로, 공용 `sources`는 읽기 전용 빈 목록으로 바꾼다 |
| `"user"` | `id()` → 참가 코드, `isOwner()` → `false` | `participant()` |
| `"downloads"` | `save({ filename, data })` | `downloads.save` |

그 밖의 이름은 `{ code: "not_granted" }`로 거부한다. 호환층을 쓰는 앱도 매니페스트에 해당 capability를 적는다.
