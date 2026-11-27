# 모코 공통 Markdown 배포

중앙 하네스 저장소에는 전체 배포본을 두고 서비스 저장소에는 루트 AGENTS.md의 작은 안내 블록과 .moco/ 아래의 공통 문서를 커밋한다. 새로 클론한 개발자나 에이전트가 같은 문서를 즉시 읽을 수 있다. 서비스 저장소에서 공유 파일을 열 때 중앙 저장소 인증은 필요하지 않다.

1. 하네스를 별도 디렉터리에 압축 해제하거나 중앙 저장소에서 검토한 릴리스 태그·커밋을 체크아웃한다.
2. 서비스 저장소 루트에서 아래 명령을 실행한다. 예시는 하네스 디렉터리가 ../moco-project-harness인 경우다.
3. git diff와 git status를 검토하고 AGENTS.md와 .moco/를 한 PR로 커밋한다. 중앙 규약이 바뀌면 새 버전의 같은 명령으로 업데이트 PR을 만든다. --check를 붙이면 쓰기 없이 차이가 있을 때 종료 코드 1을 반환한다.

```bash
python3 ../moco-project-harness/sharing/sync.py .
git add -- AGENTS.md .moco/
git diff --cached
```

기존 AGENTS.md의 블록 밖 내용은 보존한다. .moco/manifest.json은 배포한 파일별 해시를 기록한다. 수정한 공통 파일이 중앙 변경과 충돌하면 쓰기 전에 중단한다. 서비스별 기술 예외나 실행 방법은 루트 AGENTS.md에 작성한다. 이 배포 명령은 Markdown 규약·스킬 지침·운영 가이드를 대상으로 한다. 스킬 지침은 공통 규약을 통해 파일로 읽는다. 코드 검사·견적 접수·PDF·엑셀·GitHub 이슈 자동화를 실행할 저장소에는 기존 하네스 설치 절차로 scripts/, docs/templates/, .github/ 등을 적용한다.
