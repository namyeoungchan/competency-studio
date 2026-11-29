# 앱 구현 패턴

PSI 역량 스튜디오 수준(여러 단계, AI 추천·생성·검수, 직접 수정, 자동 저장, 엑셀 내보내기)의 앱을 SDK만으로 만드는 방법이다. 시작은 [assets/app-skeleton](../assets/app-skeleton)이다.

## 구조

- **한 파일 우선.** `index.html` 하나에 화면·스크립트를 두고, 스타일은 디자인 키트 `theme.css`와 토큰 블록을 쓴다([design.md](design.md)). 이미지는 `assets/`. 300KB를 넘으면 `app.js`, `app.css`로 나눈다.
- **상태 한 곳.** `S = { step, data, busy }` 객체 하나에 상태를 두고, `render()`가 상태에서 화면을 다시 그린다. 이벤트는 `data-act` 속성 하나로 위임한다.
- **단계.** 명세의 `steps` 순서대로 진행 표시줄을 두고, 다음 단계는 이전 단계의 필수 입력이 채워졌을 때만 연다. 각 단계 위쪽에 명세의 `guide` 문장을 보여 준다.

## AI 호출

```js
async function run(action, vars, attach) {
  S.busy = { action, ctrl: new AbortController() }; render();
  try {
    const { json } = await moco.ai.ask({ template: action.template, vars, attach, signal: S.busy.ctrl.signal });
    return json;
  } catch (e) {
    if (e.code !== 'cancelled') toast(ERRORS[e.code] || ERRORS.server, 'err');
    return null;
  } finally { S.busy = null; render(); }
}
```

- 실행 중에는 같은 버튼을 막고 "취소" 버튼을 보여 준다.
- 오류 문구는 `ERRORS` 표 하나에 모은다(스켈레톤 참조). `budget_exceeded`, `closed`는 다시 시도 버튼 대신 안내만 보여 준다.
- 템플릿에 넘길 값은 상태에서 그대로 꺼낸 구조 데이터다. 문자열을 이어 붙여 프롬프트처럼 만들지 않는다.
- 자료가 필요한 동작은 먼저 `moco.sources.search({ query, ids, limit })`로 참조를 받고 `attach`로 넘긴다.

## 결과 다루기

- **추천은 덧붙이기.** "더 추천"은 기존 목록을 유지하고 새 항목만 아래에 붙인다. 템플릿에 기존 항목 이름을 `existing` 목록 변수로 넘겨 중복을 막는다.
- **직접 고친 값 보호.** 항목마다 `by: 'ai' | 'user'`를 두고, 사용자가 고친 항목은 다시 생성해도 덮어쓰지 않는다.
- **출처 표시.** 결과 항목의 `origin`(source·case·ai)은 화면에 작은 표지로 보여 주되, 명세에서 숨기라고 하면 숨긴다.
- **출력은 데이터.** 결과 문자열은 `textContent`나 `esc()`를 거쳐 넣는다. `innerHTML`에 AI 결과를 그대로 넣지 않는다.

## 저장

```js
const store = moco.db.collection('projects');
let timer; function touch() { clearTimeout(timer); timer = setTimeout(() => store.doc(S.data.id).set(S.data), 900); }
```

- 입력·수정마다 `touch()`로 0.9초 뒤 저장하고, 상단에 "저장됨/저장 중" 상태를 보여 준다.
- 업로드한 파일 원문은 저장하지 않는다. 파일에서 뽑은 텍스트는 메모리에만 두고 템플릿 변수로만 쓴다. 결과물(역량, 지표, 답변)만 저장한다.
- 문서 하나는 64KB 이하다. 큰 프로젝트는 단계별 문서로 나눈다.

## 파일 업로드 (자료 읽기)

`/_moco/vendor`의 pdf.js·mammoth·xlsx·jszip으로 브라우저에서 텍스트만 뽑는다. 스캔 PDF처럼 글자가 없으면 안내한다. 뽑은 텍스트는 해당 템플릿 변수의 `maxLength` 안으로 사용자가 고르게 한다(자동으로 자르지 않고 "분량이 많습니다. 사용할 부분을 고르세요").

## 내보내기

`/_moco/vendor/xlsx@0.18.5/xlsx.full.min.js`로 통합 문서를 만들고 `moco.downloads.save({ filename, data, type: 'xlsx' })`로 저장한다. 명세의 `exports`에 적힌 시트·열 순서를 따른다.

## 워크숍 종료

`moco.on('closed', …)`에서 입력과 AI 버튼을 잠그고 "워크숍이 종료되었습니다. 결과는 내려받을 수 있습니다"를 보여 준다. 내보내기는 종료 후에도 쓸 수 있게 둔다.

## 문구

- 버튼은 동사로 끝낸다("역량 추천받기", "지표 만들기").
- 진행 중 문구는 무엇을 하는지 말한다("소스에서 역량을 찾고 있어요").
- 오류 문구는 다음 행동을 알려 준다("잠시 후 다시 눌러 주세요").
