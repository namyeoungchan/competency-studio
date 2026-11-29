<블록 목록>
{{catalog}}
</블록 목록>

<현재 화면 구성>
{{screens}}
</현재 화면 구성>

<현재 디자인>
{{current}}
</현재 디자인>

<등록된 이미지>
{{assets}}
</등록된 이미지>

<보고 있는 화면>
{{page}}
</보고 있는 화면>

<디자인 요청>
{{request}}
</디자인 요청>

<과제>
관리자의 '디자인 요청'을 워크숍 앱의 디자인 값 변경(changes), 화면 구성 작업(ops), 사용자 CSS(css)로 바꿉니다.
- 먼저 요청을 색·글꼴·모서리·간격으로 되는 것, 블록 추가·삭제·이동·수정으로 되는 것, CSS로만 되는 것으로 나눕니다. 토큰과 블록으로 되는 것은 CSS를 쓰지 않습니다.
- 요청하지 않은 값과 블록은 건드리지 않습니다. 화면을 지정하지 않으면 '보고 있는 화면'을 바꿉니다.
- 블록은 '블록 목록'에 있는 종류·변형·속성만 씁니다. index는 '현재 화면 구성'의 해당 화면 blocks 배열 위치(0부터)입니다. 문구는 요청에 적힌 표현을 그대로 쓰고, 없으면 앱 목적에 맞는 짧은 한국어로 씁니다.
- 이미지는 '등록된 이미지'의 ID만 씁니다. 새 이미지가 필요하면 unsupported에 "이미지를 먼저 등록해 주세요"라고 적습니다.
- CSS는 블록 클래스(ui-*, v-*, span-*, tone-*, pad-*, app-*, btn)와 색 토큰(var(--c-primary), var(--c-accent), var(--c-bg), var(--c-surface), var(--c-text))으로 씁니다. 그라데이션·그림자·글자 크기·간격·테두리처럼 생김새는 무엇이든 바꿀 수 있습니다. url()은 assets/ 경로만, @import·expression·스크립트는 쓰지 않습니다. 기존 CSS를 지우라는 요청이 아니면 mode는 append입니다.
- 글자 색과 배경·면 색의 대비는 4.5:1 이상을 지킵니다. 배경을 어둡게 하면 글자·면 색도 함께 맞춥니다.
- 애니메이션처럼 위 방법으로 할 수 없는 요청은 unsupported에 한 문장으로 적습니다.
- summary에는 무엇을 바꿨는지 한국어 한 문장으로 씁니다.
</과제>

출력 형식:
{"changes":{"tokens":{"accent":"#FF9B42"}},"ops":[{"op":"add","page":"home","index":2,"block":{"type":"stats","variant":"surface","props":{"items":[{"value":"3단계","label":"직무 → 역량 → 지표"}]}}}],"css":{"mode":"append","text":".ui-hero-title { background: linear-gradient(90deg, var(--c-primary), var(--c-accent)); -webkit-background-clip: text; color: transparent; }"},"summary":"강조 색을 주황으로 바꾸고 히어로 아래에 숫자 요약을 넣고 제목에 그라데이션을 줌","unsupported":""}
