# moco 프로젝트 운영

PM은 프로젝트별 plan.json에서 일정과 범위를 관리한다. 팀은 같은 디렉터리의 WBS.md를 읽고 GitHub 이슈에서 작업한다. 합의한 기준선은 Git 커밋으로 식별한다.

| 경로 | 용도 | 수정 주체 |
|---|---|---|
| docs/templates/starter.json | 신규 프로젝트의 단계·작업·상대 일정 | 표준 관리 담당 |
| docs/templates/*.md | 산출물 및 통제 기록 원본 양식 | 표준 관리 담당 |
| docs/projects/<id>/plan.json | 프로젝트 이름, 동기화 여부, 단계, WBS와 검수 조건 | PM이 PR로 수정 |
| docs/projects/<id>/WBS.md | 단계별 일정과 산출물 링크 | render가 매번 갱신 |
| docs/projects/<id>/deliverables/<단계>/<작업>.md | 프로젝트별 실제 내용·증적·승인 | 최초 생성 후 사람이 작성 |
| docs/projects/<id>/CONTROL.md | 주간 현황, 기준선 변경, 단계 승인, 효과 측정 | PM이 유지 |
| .github/ISSUE_TEMPLATE/ | 작업 요청, 리스크, 변경 요청, 결함·현안, 단계 승인 접수 양식 | 표준 관리 담당이 PR로 수정 |

## 신규 프로젝트 시작

저장소 루트에서 Python 3.10 이상으로 실행한다.

```bash
python3 scripts/pm.py init capability-studio --name "역량 스튜디오" --start 2026-12-01
python3 scripts/pm.py check
python3 scripts/pm.py render
```

시작일은 예시다. 초기값은 달력일 기준 6주이며 휴일과 팀별 가용량은 PM이 조정한다. 실제 승인자, 담당자, 날짜, 선행 관계와 검수 기준을 plan.json과 산출물에 입력한다. 예를 들어 진단 리포트 개발 작업의 검수 기준은 “승인된 3개 표본의 척도 점수가 기준표와 일치하고 타 조직 데이터 조회가 거부된다”처럼 판정할 수 있게 쓴다. 기본 역할명은 GitHub 사용자 자동 배정에 사용하지 않는다.

## WBS 작성과 동기화

1. 프로젝트 폴더명, 프로젝트·단계·작업 ID는 영문 소문자로 시작하는 영소문자·숫자·하이픈을 쓴다. 생성 후 ID와 작업의 단계 경로를 유지한다. 단계 마감은 due, 작업은 start/due, after는 선행 작업 ID 목록이다. 선행 작업을 문서에 먼저 적는다.
2. 새 작업에는 docs/templates에 있는 template 이름을 지정한다. 새 양식은 같은 이름의 Markdown 파일을 추가한다. render를 실행하면 누락된 산출물과 WBS가 생성된다. 기존 산출물 본문은 보존되므로 범위가 바뀌면 해당 산출물의 실제 내용도 함께 검토한다.
3. PM이 해당 plan.json에서 sync를 true로 바꾸고 계획·산출물 파일을 함께 커밋한다. PR의 moco-pm-check는 날짜·참조·중복 ID와 생성 결과를 검사한다. 이 검사를 필수로 설정한다. 샘플 studio-demo는 sync가 꺼져 있다.
4. main에 병합하면 GitHub Actions가 단계당 마일스톤 하나, 작업당 이슈 하나를 생성하거나 갱신한다. 저장소 Issues와 Actions가 활성화돼 있어야 한다. 이슈 쓰기 권한을 조직 정책이 허용해야 한다.
5. 수동 미리보기는 로그인된 gh CLI로 아래 명령을 실행한다. --apply가 없으면 원격 변경 없이 POST/PATCH/KEEP 예정 목록을 출력한다. 부분 실패 시 Actions의 workflow_dispatch로 main에서 재실행한다.

```bash
python3 scripts/pm.py sync --repo ORG/REPO
```

마일스톤 설명과 이슈 본문의 HTML 표식으로 같은 대상을 식별한다. 표식을 유지하고 현장 메모는 관리 블록 밖에 작성한다. 제목·마감·배정 마일스톤 등 계획 소유 필드는 동기화 때 갱신된다. 이슈 상태, 댓글과 실제 GitHub assignee는 팀이 관리한다. 계획에서 항목을 제거하거나 sync를 끄면 기존 이슈·파일은 보관된다. 취소 작업은 변경 요청에 근거를 남기고 PM이 직접 종료한다. ID 변경이나 단계 이동은 기존 산출물 내용 이전과 원격 항목 정리를 포함한 별도 변경으로 처리한다.

## 단계별 운영과 PMBOK 적용

PMBOK Guide 제8판의 7개 성과 영역을 아래 기록에 연결했다. 기본 6단계와 각 단계 종료 조건은 moco의 소프트웨어 납품 방식에 맞춘 설계다. 계약이나 프로젝트 규모에 따라 plan.json에서 단계를 합치거나 나누고 헌장에 이유를 기록한다.

| 성과 영역 | 프로젝트 기록 | 검토 시점 |
|---|---|---|
| 거버넌스 | 헌장의 결정 권한, CONTROL의 기준선·단계 승인 이력 | 착수·단계 종료·중요 변경 |
| 범위 | 요구사항 추적표, WBS 작업별 검수 기준, 변경 이슈 | 계획 승인·변경 심의 |
| 일정 | 작업 시작·종료·선행 관계, 마일스톤, 주간 지연 현황 | 주간·마일스톤 전 |
| 재무 | 계획 원가·실제 원가·완료 예상 금액과 차이 | 계획 승인·주간 또는 월간 |
| 이해관계자 | 이해관계자 대장, 소통 주기, 고객 인수 결정 | 착수·검수 |
| 자원 | 역할별 가용 인일·필요 인일, 외주 인수·인계 | 계획 수립·재계획 |
| 리스크 | 확률·영향·대응·책임자, 발생 이슈와 잔여 위험 수용 | 주간·단계 종료 |

**변경 통제.** 범위·납기·비용 변경은 변경 요청 양식으로 접수한다. PM이 영향과 대안을 분석하고 결정권자가 승인하면 이슈에 연결된 PR에서 plan.json을 변경한다. 승인된 커밋을 CONTROL에 기록한다.

**단계 종료.** PM은 단계 승인 이슈를 열고 WBS 산출물과 검증 증적을 첨부한다. 권한자가 승인·조건부 승인·반려를 결정한다. PM은 CONTROL에 결과를 남기고 승인된 마일스톤을 닫는다. 실제 승인은 사람의 결정이다. 이 템플릿은 단계 승인을 배포 차단 조건으로 강제하지 않는다.

**표준 출처.** PMI PMBOK Guide 8th Edition (2025). https://www.pmi.org/standards/pmbok
GitHub Issues·Milestones REST API. https://docs.github.com/en/rest/issues

## PDF·Excel 산출물

아래 명령은 프로젝트별 통합 PDF와 엑셀 관리대장, 작업별 개별 PDF·XLSX를 release/pm/<프로젝트 ID>/에 생성한다. 프로젝트 ID를 생략하면 모든 프로젝트를 내보낸다. 원본은 plan.json, CONTROL.md와 deliverables의 문서다. 엑셀에 작성한 내용은 원본에 자동 반영되지 않으므로 별도 제출본으로 보관한다. 파일명이 같은 내보내기 결과는 다음 실행 때 갱신된다. PR과 main에서는 Project management 워크플로의 project-deliverables 아티팩트에서 내려받는다.

```bash
python3 -m venv .venv-pm
.venv-pm/bin/pip install -r scripts/pm-export-requirements.txt
.venv-pm/bin/python scripts/pm_export.py studio-demo
```

신규 견적서·제안서에서 계획 초안을 생성할 때는 [견적·제안 기반 프로젝트 개설](intake/README.md)을 따른다.
