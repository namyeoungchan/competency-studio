# moco 개발 규약

개발자와 에이전트는 같은 PR과 검증 명령을 사용한다. 기능 작업은 .agents/skills/implement-change, 납품은 prepare-release 절차를 따른다.

- 백엔드는 기능 단위로 패키징한다. 예를 들어 assessment 아래에 api, application, domain, infrastructure를 필요한 만큼 둔다. Controller는 요청 검증과 HTTP 변환을 맡고 트랜잭션은 서비스 경계에서 연다. 엔티티를 응답에 직접 노출하지 않는다.
- 프런트는 src/features/assessment처럼 기능을 묶는다. 컴포넌트는 PascalCase, 훅은 use 접두어, API 모듈은 기능 폴더의 api에 둔다. TypeScript strict와 ESLint 경고 0을 기본으로 한다.
- 멱등성이 필요한 외부 연계는 재시도와 중복 입력을 테스트한다. 테넌트 경계를 건드리는 변경은 다른 고객 데이터 접근이 차단되는지 검증한다.
- 개인정보·비밀값·외부 AI 전송·사용량 집계를 건드리는 변경은 docs/security/data-protection.md의 저장·마스킹·복호화 기준을 따른다. 참가자 개인정보는 수집하지 않고, 외부 AI 호출은 마스킹을 거친 텍스트만 보낸다.
- 작업 브랜치는 feat/이슈-요약 또는 fix/이슈-요약을 사용한다. PR 제목은 feat(scope): 요약 형식을 권장한다. squash merge 후 main에서 릴리스 태그를 만든다.
- 새 프레임워크, 패키지 매니저, 모듈 경계 변경은 PR에 이유·대안·전환비용을 기록한다. 승인된 기준 변경은 설정, CI와 이 파일에 함께 반영한다.

워크숍 앱(설문·투표·AI 실습)은 .agents/skills/build-workshop-app 절차를 따른다. 외부에서 만든 앱 zip을 점검해 스튜디오용으로 바꿀 때는 .agents/skills/convert-workshop-app 절차(로컬 대시보드 `python3 .agents/skills/convert-workshop-app/scripts/app_intake.py serve`. 스킬 폴더만 복사해 다른 프로젝트·개인 스킬로도 쓸 수 있고, 검사기·규격 원본을 고치면 `python3 scripts/sync_skill_vendor.py --write`)를 따른다. 프롬프트 문구는 앱 코드에 두지 않고 서버 전용 prompts/ 템플릿으로 둔다. 서버 로직이 필요한 앱은 docs/operations/container-apps.md의 컨테이너 앱 규격(게이트웨이 전용, 운영자 승인)을 따르고 scripts/container_check.py를 통과시킨다.

프로젝트 작업 전 docs/README.md와 해당 프로젝트 plan.json을 읽는다. 변경 요청이나 PR에 프로젝트 ID·WBS ID를 연결한다. 일정·검수 기준 변경은 python3 scripts/pm.py render로 반영하고 승인 근거를 CONTROL.md에 기록한다.
