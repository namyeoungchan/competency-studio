# 디자인 적용

관리자는 명세 작성 폼의 "2. 디자인"에서 디자인 템플릿을 고르고, 색·글꼴·배치를 바꾸고, 이미지를 등록하면서 미리보기로 확인한다. 미리보기와 실제 앱은 같은 디자인 키트 [assets/app-skeleton/theme.css](../assets/app-skeleton/theme.css)를 쓴다. 앱을 만들 때 아래 규칙대로 옮기면 미리보기와 같은 화면이 나온다.

## 말로 고치기

폼의 "말로 고치기"는 요청을 디자인 값 변경(`changes`)으로만 바꾼다. 관리자 페이지에서는 서버 전용 템플릿 [`docs/apps/builder/prompts/design-edit`](../../../../docs/apps/builder/prompts/design-edit.md)가 해석하고, 파일로 열었을 때는 폼 안의 빠른 명령 해석기가 처리한다. 결과는 폼이 다시 검증한다: 허용된 키·#RRGGBB·선택지·0~24만 적용하고 나머지는 무시하며, 글자 대비가 4.5:1 아래로 떨어지는 변경은 적용하지 않는다. 모든 변경은 기록되고 되돌릴 수 있다.

## 명세 → 앱

| 명세 `design` | 앱 |
|---|---|
| `tokens.primary` `accent` `background` `surface` `text` | `index.html`의 `<style id="design-tokens">`에 `--c-primary` `--c-accent` `--c-bg` `--c-surface` `--c-text` |
| (계산) | `--c-on-primary`: 주 색 위 글자. 흰색과 `#111111` 중 대비가 큰 쪽 |
| `font` | `--font`, 그리고 `/_moco/fonts/noto-sans-kr.css` 또는 `ibm-plex-sans-kr.css` 연결 |
| `radius` | `--radius: <값>px` |
| `layout` `header` `density` | `<body class="layout-<값> header-<값> density-<값>">` |
| `assets[]` | `data` URL을 디코드해 `assets/<filename>`으로 저장. 앱에는 파일 경로로 넣고 data URL은 남기지 않는다 |

`theme.css`는 고치지 않고 그대로 복사한다. 앱만의 스타일이 필요하면 `app.css`를 따로 두고, 색은 토큰 변수로만 쓴다.

## 화면 구조

미리보기가 쓰는 구조와 같아야 한다. 클래스 이름을 바꾸지 않는다.

```html
<header class="app-header">[<img class="app-logo" src="assets/logo-1.webp" alt="…">]<h1 class="app-title">앱 이름</h1><span class="app-save"></span></header>
<div class="app-hero [has-image]" [style="background-image:url('assets/hero-1.webp')"]><h2>앱 이름</h2><p>목적</p></div>
<div class="app-body">
  <nav class="app-steps"><button aria-current="step">1. 단계</button>…</nav>
  <main class="app-main">
    <div class="app-guide">[<img class="app-character" src="assets/character-1.webp" alt="…">]<p>안내 문장</p></div>
    <form class="app-fields"><label class="app-field"><span>라벨</span><input></label>…</form>
    <div class="app-actions"><button class="btn">주 동작</button><button class="btn sub">보조 동작</button></div>
    <section class="app-results result-list|result-cards|result-table|result-text"><div class="app-item">…</div></section>
  </main>
</div>
<div class="app-toast" role="status" aria-live="polite"></div>
```

- 파일 입력은 `<div class="app-file">`, AI 결과 표지는 `<span class="tag ai">`, 직접 고친 항목은 `<span class="tag">`.
- 첫 번째 AI 동작이 `.btn`, 나머지와 "더 추천받기"는 `.btn sub`.
- `character`는 모든 단계의 안내 문장 옆, `illustration`은 명세 `notes`에 위치가 없으면 첫 단계 안내 아래에 둔다.

## 이미지

- 폼이 등록 단계에서 사진을 webp로 다시 저장해 메타데이터를 지운다. 앱을 만들 때 원본 사진을 따로 받으면 같은 처리를 거치지 않은 것이므로 쓰지 않는다.
- SVG는 그림 요소만 남긴다. `<script>`, `on…` 속성, 외부 `href`·`url()`이 있으면 검사에서 막힌다.
- 대체 텍스트(`alt`)는 명세 값을 쓴다. 대표 이미지는 장식이므로 비워도 된다.
- 외부 이미지 주소를 쓰지 않는다. 모든 이미지는 `assets/` 안에 있다.

## 확인

미리보기와 다르게 보이면 클래스·토큰을 먼저 대조한다. 대비가 낮다는 폼 경고(`[design]`)가 남아 있으면 보고에 적는다.
