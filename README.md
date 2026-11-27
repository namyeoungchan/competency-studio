# moco 프로젝트 하네스 1.0

Spring Boot API와 React 웹을 함께 납품하는 팀을 위한 저장소 오버레이. 기존 앱 위에 적용하며 비즈니스 코드, 고객 환경 변수, 배포 자격 증명은 각 서비스가 소유한다. 기본 배포 단위는 실행형 JAR와 웹 정적 파일을 담은 버전별 압축 파일이다.

## 처음 적용하기

1. 작업 브랜치에서 이 폴더의 내용을 저장소 루트에 병합한다. .github, .agents 등 숨김 폴더도 포함한다. 같은 이름의 기존 설정은 diff를 보고 병합한다. 앱 경로는 backend/와 frontend/를 전제로 한다.
2. backend는 JDK 21, Spring Boot, Gradle 단일 프로젝트로 구성한다. 기존 Boot 3.x 서비스는 호환 버전을 유지하고 신규 프로젝트는 검증한 Boot 4.x 패치와 호환 Gradle Wrapper를 고정한다. Boot 플러그인 버전은 빌드 파일에서 관리한다. policy/backend.gradle.kts.example에서 Checkstyle, JUnit Platform, strict locking 설정을 기존 빌드에 병합한다. Wrapper JAR·스크립트를 추적하고 공식 배포 ZIP의 SHA-256을 gradle-wrapper.properties의 distributionSha256Sum에 기록한다. backend에서 ./gradlew dependencies check bootJar --write-locks 실행 후 gradle.lockfile을 커밋한다.
3. frontend는 .node-version의 Node 버전과 npm, React, TypeScript, Vite를 사용한다. 기존 프레임워크 버전은 package-lock.json으로 고정한다. ESLint flat config와 Prettier를 프로젝트에 구성하고 아래 명령을 package.json에 연결한다. lockfile은 npm install로 갱신하고 PR에 포함한다.
4. 루트에서 bash scripts/verify와 bash scripts/package를 차례로 실행한다. Linux 또는 WSL과 Git, JDK, Node/npm, Python 3, Bash, unzip, tar, sha256sum이 필요하다. CI는 Ubuntu 24.04를 사용한다. output인 /release/를 서비스 .gitignore에 추가한다.
5. 첫 PR에서 moco-verify가 나타난 뒤 GitHub Settings → Rules → Rulesets에서 policy/main-ruleset.json을 가져온다. 실제 리뷰어가 두 명 이상인 팀 기준이다. 단독 운영은 approval count를 0으로 조정하되 CI 필수 조건은 유지한다. 저장소 merge 설정에서 squash를 활성화한다.
6. v* 태그는 별도 tag ruleset으로 생성·수정·삭제를 제한하고 릴리스 담당 팀 또는 전용 앱만 bypass하도록 설정한다. 워크플로와 scripts/, policy/, .agents/, AGENTS.md에는 실제 담당 팀을 CODEOWNERS로 지정하고 main 규칙에서 code owner review를 켠다. 팀명을 알기 전에는 빈 소유자 설정을 배포하지 않는다.

## 실행 계약

| 항목 | 프로젝트 설정 예시 | 판정 |
|---|---|---|
| Java 규칙·테스트 | Gradle check, checkstyleMain, test | check에 연결된 검사 실패 시 중단 |
| 웹 포맷 | format:check → prettier --check . | 변경이 필요한 파일이 있으면 실패. dist·coverage는 .prettierignore에 추가 |
| 웹 린트 | lint → eslint . --max-warnings=0 | 경고와 오류 차단 |
| 타입 검사 | typecheck → tsc -b (Vite 프로젝트 참조 구조), 단일 프로젝트는 tsc --noEmit | 실제 앱 tsconfig에 strict: true |
| 테스트 | test → vitest run | 테스트 미발견을 성공 처리하는 옵션 금지 |
| 빌드 | build → vite build | frontend/dist/index.html 생성 |
| 릴리스 | 보호된 main의 커밋에 v1.2.3 형태 태그 | 동일 실행에서 검증한 패키지·SHA-256을 GitHub Release에 게시 |

Node 패치값은 동작 기준을 명시하기 위한 초기값이다. 조직 승인 버전이 정해지면 .node-version과 lockfile을 한 PR에서 검증한다. JDK는 21 메이저를 검사하므로 호스티드 러너 업데이트에 따라 패치가 바뀐다. 의존성까지 망 분리가 필요하면 Wrapper와 npm·Gradle 저장소를 사내 미러로 연결한다.

## 무엇을 어디서 강제하는가

scripts/policy.py는 필수 파일, Gradle 배포 체크섬 형식, 프런트 필수 의존성과 스크립트, 기본 형식의 외부 uses SHA 참조를 검사한다. scripts/verify는 실제 설치·검사·빌드를 호출한다. 패키지 계층, 트랜잭션 경계, 테스트의 적절성은 PR 리뷰 대상이다. 프로젝트가 스크립트를 빈 명령으로 바꾸거나 YAML 표기를 바꿀 수 있으므로 조직 차원의 Actions SHA 정책 및 담당자 리뷰를 함께 적용한다. 서비스별 DB 통합 테스트는 Gradle check에 연결한다.

## 납품과 복구

태그 실행은 main 포함 여부를 검사한 뒤 패키지를 읽기 전용 빌드 job에서 쓰기 권한을 가진 게시 job으로 전달한다. Release에서 tar.gz와 .sha256을 내려받아 sha256sum -c로 확인한다. REVISION에 원본 커밋이 있다. 정적 웹은 웹 서버의 릴리스별 디렉터리, app.jar는 서비스 실행 디렉터리에 놓는다. 프런트 설정이 환경마다 다르면 런타임 설정 파일에서 읽어 승격 중 재빌드를 피한다. 직전 릴리스와 설정을 보관하고 장애 시 함께 복구한다. 운영 배포 어댑터와 스모크 테스트는 서버·인증·서비스 관리자 확정 후 연결한다. 이미 게시한 태그의 수정은 새 패치 릴리스로 처리한다.

## 여러 저장소로 확장

moco-platform-template를 기준 저장소로 두고 표준 변경에 버전 태그를 붙인다. 서비스마다 채택한 버전을 기록한다. 템플릿 변경은 기존 서비스에 자동 전파되지 않으므로 변경 파일과 변경 이유를 담은 업데이트 PR로 반영한다. 같은 workflow가 여러 곳에서 분기하기 시작하면 중앙 저장소의 workflow_call로 옮기고 소비 저장소에서 커밋 SHA로 참조한다. 스택 예외는 사유, 담당자, 대체 검사, 재검토 시점을 서비스 README에 남긴다.

## 공식 자료와 도입 판단 · 2026-11-28

- 프로젝트 스킬은 이름·발동 조건·작업 절차를 가진 SKILL.md로 작성한다. 구현과 릴리스 두 작업에 적용했다. https://developers.openai.com/codex/skills/
- GitHub의 액션 SHA 고정과 workflow dependency lockfile은 워크플로 의존성을 통제한다. 이 버전은 저장소에서 바로 검토 가능한 SHA 고정을 사용한다. https://docs.github.com/en/actions/how-tos/administer/control-workflow-execution
- GitHub ruleset으로 검사와 리뷰를 병합 조건으로 승격한다. 비공개 저장소는 요금제와 권한을 확인한다. https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets
- npm ci는 manifest와 잠금 파일이 어긋나면 실패하므로 설치 재현성 검사에 쓴다. https://docs.npmjs.com/cli/v11/commands/npm-ci/
- Spring Boot와 Gradle 호환 범위를 기준으로 Wrapper를 서비스별 고정한다. https://docs.spring.io/spring-boot/system-requirements.html
- 납품 출처 증명이 필요한 고객은 artifact attestation을 다음 단계로 추가할 수 있다. 이 템플릿의 체크섬은 전송 무결성 검사다. https://docs.github.com/en/actions/concepts/security/artifact-attestations

## 프로젝트 관리

[docs/README.md](docs/README.md)에서 프로젝트 초기화, PMBOK 성과 영역, 문서와 GitHub 동기화 절차를 확인한다. [역량 스튜디오 예시 WBS](docs/projects/studio-demo/WBS.md)에서 작업별 산출물로 이동할 수 있다. 신규 ruleset은 moco-verify와 moco-pm-check를 함께 요구한다. 기존 설치는 새 검사를 추가한다.

[신규 프로젝트 접수](docs/intake/README.md) — docs/intake/<프로젝트-ID>/에 견적서와 제안서를 등록하면 WBS, 단계별 산출물, PDF·엑셀 검토본을 생성한다.

여러 서비스 저장소에 공통 개발 규약과 스킬 지침만 배포하려면 [Markdown 공유 방법](sharing/README.md)을 사용한다.
