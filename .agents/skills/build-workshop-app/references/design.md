# 디자인 적용

관리자는 명세 작성 폼에서 디자인 템플릿·색·글꼴을 고르고, "3. 화면 구성"에서 화면마다 블록을 쌓고, 사용자 CSS로 자유롭게 꾸미고, 이미지를 등록하면서 미리보기로 확인한다. "말로 고치기"로 색·요소·CSS를 한꺼번에 바꿀 수도 있다. 미리보기와 실제 앱은 같은 파일을 쓴다.

| 파일 (assets/app-skeleton) | 역할 |
|---|---|
| `theme.css` | 디자인 키트. 토큰 변수, 단계 진행(app-*), 블록(ui-*) 스타일 |
| `blocks.js` | 블록 렌더러. `ui.js`를 HTML로 바꾼다. 모든 문구는 이스케이프되고 링크는 화면 ID, 이미지는 등록 ID만 받는다 |
| `blocks.schema.json` | 블록 종류·변형·속성·너비·바탕·여백의 원본. 폼·blocks.js·app_check가 같은 규칙을 쓴다 |

세 파일은 고치지 않고 그대로 복사한다. 블록 종류를 늘리려면 `blocks.schema.json`과 `blocks.js`·`theme.css`를 함께 고치고 `python3 scripts/app_constraints.py`로 폼에 반영한다.

## 명세 → 앱

| 명세 | 앱 |
|---|---|
| `design.tokens` `font` `radius` | `index.html`의 `<style id="design-tokens">`: `--c-primary` `--c-accent` `--c-bg` `--c-surface` `--c-text` `--radius` `--font`, 그리고 `--c-on-primary`(주 색 위 글자: 흰색과 `#111111` 중 대비가 큰 쪽) |
| `design.density` | `<body class="density-<값>">` |
| `design.font` | `/_moco/fonts/noto-sans-kr.css` 또는 `ibm-plex-sans-kr.css` 연결 |
| `design.css` | `app.css`에 그대로. 검사를 통과한 CSS만 |
| `design.assets[]` | `data` URL을 디코드해 `assets/<filename>`으로 저장 |
| `ui.pages` + 이미지 | `ui.js` 한 줄: `window.MOCO_UI = {"assets":{"<id>":{"src":"assets/<filename>","alt":"…"}},"pages":[…]};` 다른 코드는 넣지 않는다 |

앱 코드는 스켈레톤의 `show()` 그대로 `MocoBlocks.render(UI, page, ctx)`로 화면을 그리고, `[data-to]` 버튼으로 화면을 바꾸고, `[data-wizard]` 자리에 단계 진행을 붙인다. 화면 구성을 바꿔도 `ui.js`·`app.css`만 다시 쓰면 되고 앱 코드는 그대로다.

## 블록

| 종류 | 변형 | 쓰임 |
|---|---|---|
| `nav` | bar, transparent | 브랜드·로고·화면 메뉴 (`inNav: false`인 화면은 메뉴에서 뺌) |
| `hero` | split, banner, center | 큰 제목·부제·본문·버튼·이미지·말풍선 |
| `heading` | left, center | 구역 제목과 설명 |
| `panel` | list, empty | 제목·오른쪽 버튼·배지 목록 또는 빈 상태 |
| `cards` | grid, list | 1~4열 카드 |
| `wizard` | top, side, cards | 입력 단계·AI 동작·결과 (명세 `steps`) |
| `text`, `image`, `callout`, `stats`, `footer` | — | 글, 이미지, 안내 상자, 숫자 요약, 푸터 |

모든 블록에 `span`(full, two-thirds, half, third), `tone`(default, surface, primary, dark), `pad`(s, m, l), `className`(사용자 CSS용)을 줄 수 있다. 너비가 half인 블록 두 개는 나란히 놓인다. 버튼은 `to`(화면 ID)로 화면을 옮기고, `action`은 앱 코드가 처리할 동작 ID다.

## 사용자 CSS

생김새는 제한 없이 바꿀 수 있다: 그라데이션 글자, 그림자, 테두리, 글자 크기, 간격, 배치 조정. 블록 클래스(`ui-*`, `v-*`, `span-*`, `tone-*`, `pad-*`, `app-*`, `btn`)와 토큰 변수를 쓴다. 외부 `url()`·`@import`·`expression`·`javascript:`·`<style>`·`<script>`는 폼과 검사가 막는다. 이미지는 `url('assets/…')`나 블록의 이미지 칸으로만 넣는다.

## 말로 고치기

폼의 "말로 고치기"는 요청을 세 가지로만 바꾼다: 디자인 값(`changes`), 블록 작업(`ops`: add·remove·move·update·addPage), CSS(`css`: append·replace). 관리자 페이지에서는 서버 전용 템플릿 [`design-edit`](../../../../docs/apps/builder/prompts/design-edit.md)가 해석하고, 파일로 열었을 때는 빠른 명령 해석기가 처리한다. 결과는 폼이 다시 검증한다. 블록은 `blocks.schema.json` 규칙과 등록 이미지, CSS는 위험 구문 규칙, 색은 대비 4.5:1을 통과해야 적용된다. 모든 변경은 기록되고 되돌릴 수 있다.

## 이미지

- 폼이 등록 단계에서 사진을 webp로 다시 저장해 메타데이터를 지운다. 같은 처리를 거치지 않은 원본 사진은 쓰지 않는다.
- SVG는 그림 요소만 남긴다. `<script>`, `on…` 속성, 외부 `href`·`url()`이 있으면 검사에서 막힌다.
- 대체 텍스트(`alt`)는 명세 값을 쓴다. 장식 이미지는 비워도 된다.

## 확인

미리보기와 다르게 보이면 `ui.js`가 명세 `ui`와 같은지, 토큰·`app.css`가 명세와 같은지 먼저 대조한다. 폼의 `[design]`·`[blocks]`·`[css]` 경고가 남아 있으면 보고에 적는다.
