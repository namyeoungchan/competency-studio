# 워크숍 앱 공통화

관리자가 외부 도구로 만든 설문·투표·AI 실습 앱을 같은 보안 기준으로 받아 게시하기 위한 규격이다. 앱은 정적 파일만 올리고, 저장·AI·자료 참조는 플랫폼 SDK를 거친다. 그래서 마스킹, 참가자별 과금, 워크숍 간 격리가 모든 앱에 같은 방식으로 적용된다.

| 파일 | 내용 | 수정 주체 |
|---|---|---|
| [spec-builder.html](spec-builder.html) | 관리자가 코드 없이 앱 단계·입력·AI 동작·프롬프트 과제를 적어 `app-spec.json`을 만드는 웹 폼. 관리자 페이지에 그대로 옮겨 쓸 수 있음 | 플랫폼 담당이 PR로 |
| [builder/prompts/](builder/prompts/) | 명세 작성 폼이 쓰는 서버 전용 템플릿 (`design-edit`: 디자인 요청 → 허용된 디자인 값 변경) | 플랫폼 담당이 PR로 |
| [app-spec.schema.json](app-spec.schema.json) | 앱 명세 형식 (웹 폼 출력, 스킬 입력) | 플랫폼 담당이 PR로 |
| [build-workshop-app 스킬](../../.agents/skills/build-workshop-app/SKILL.md) | Claude Code가 명세로 앱·서버 전용 프롬프트 템플릿·업로드 zip을 만드는 절차, 템플릿 작성·최적화·보안 기준 | 플랫폼 담당이 PR로 |
| [sdk.md](sdk.md) | SDK v1 API, 전송 규약, claude.ai 아티팩트 호환층 | 플랫폼 담당이 PR로 |
| [manifest.schema.json](manifest.schema.json) | 앱 매니페스트 형식 | 플랫폼 담당이 PR로 |
| [vibe-coding-guide.md](vibe-coding-guide.md) | 관리자가 외부 도구에 붙여 넣을 안내문 | 플랫폼 담당이 PR로 |
| [../../scripts/app_check.py](../../scripts/app_check.py) | 업로드 검사. 관리자 로컬과 서버 업로드에서 같은 규칙을 씀 | 플랫폼 담당이 PR로 |
| [../../examples/apps/](../../examples/apps/) | 검사를 통과하는 기준 앱 | 플랫폼 담당 |

## 흐름

1. 관리자가 [명세 작성 폼](spec-builder.html)에서 설계 제약 안에서 단계·입력·AI 동작·프롬프트 과제를 적고, 디자인 템플릿·색·이미지, 화면별 블록 구성(요소 추가·삭제·이동·수정), 사용자 CSS를 실시간 미리보기로 맞춘 뒤(말로 고치기도 가능) `app-spec.json`을 내려받는다.
2. Claude Code에서 `build-workshop-app 스킬로 app-spec.json에서 앱을 만들어 줘`라고 요청한다. 스킬이 `apps/<ID>/`에 앱과 `prompts/` 템플릿을 만들고, 검사를 통과하면 `release/apps/<ID>-<버전>.zip`을 만든다. 외부 도구에서 직접 만들 때는 [안내문](vibe-coding-guide.md)을 붙여 넣는다.
3. `python3 scripts/app_check.py <폴더 또는 zip>`으로 확인한 뒤 관리자 화면에 올린다.
4. 서버가 같은 검사를 다시 실행하고 `prompts/`를 템플릿 라이브러리로 옮긴다. 통과하면 테스트 참가 코드로 미리보기를 열고 템플릿 사례 파일을 돌린다.
5. 관리자가 승인하면 [운영 대시보드](../operations/control-plane.md)에서 해당 워크숍 서버에 게시한다. `apps.<도메인>/w/<워크숍>/<앱>/<버전>/`으로 열린다. 게시한 버전은 바꾸지 않는다.

## 업로드 패키지

```
manifest.json
index.html, assets/…          앱 출처에서 제공
prompts/<ID>.json · .md      서버 템플릿 라이브러리로만 저장 (브라우저에 제공하지 않음)
prompts/<ID>.cases.json      미리보기 사례
prompts/_partials/<이름>.md   공유 규칙
```

## 소스 라이브러리

역량 사전, 역량 Pool, 작성 원칙처럼 여러 앱이 참조하는 자료는 앱에 넣지 않는다. 관리자가 고객사·워크숍 단위로 서버에 등록하고, 앱은 매니페스트 `sources`에 ID만 적는다. 앱은 제목과 참조값(`ref`)만 받고, 원문은 AI 호출 때 서버 안에서만 합쳐진다. 다른 고객사 프로젝트에서 나온 자료는 해당 고객사의 승인 없이 다른 워크숍의 소스로 등록하지 않는다.

## 규격 변경

SDK 메서드나 검사 규칙을 바꾸면 sdk.md, vibe-coding-guide.md, app_check.py, [데이터 보호 기준](../security/data-protection.md)을 같은 PR에서 고치고, `examples/apps/`의 기준 앱이 여전히 통과하는지 확인한다. 호환되지 않는 변경은 `sdk.v2.js`로 따로 낸다.
