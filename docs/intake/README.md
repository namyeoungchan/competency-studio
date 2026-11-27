# 견적·제안 기반 프로젝트 개설

새 계약을 준비할 때 docs/intake/<프로젝트-ID>/에 견적서와 제안서를 한 개씩 커밋한다. 예를 들어 docs/intake/customer-portal/견적서.xlsx와 docs/intake/customer-portal/제안서.pptx를 사용한다. 파일명은 견적서 또는 quote, 제안서 또는 proposal이다. 견적서는 필수이고 제안서는 선택이다. 제안서 없이 등록하면 견적서만으로 초안을 만들고 INTAKE.md 확인 사항에 범위·검수 조건 확인을 남긴다. PDF(텍스트), XLSX, PPTX, DOCX, UTF-8 MD·TXT를 혼용할 수 있다. 이미지, 스캔본, 구형 바이너리 문서, 암호화 문서는 먼저 텍스트가 포함된 파일로 준비한다. PPTX는 최상위 텍스트와 표, DOCX는 본문 문단과 표, XLSX는 저장된 셀 값이 대상이다. 파일과 추출 근거에는 견적 금액·고객 정보가 포함되므로 해당 프로젝트 열람자가 허용된 비공개 저장소에서 운영한다.

## 파일을 등록하면

Project intake 워크플로가 프로젝트별 초안을 만들어 Actions의 project-intake-drafts에 올린다. 프로젝트 ID별 docs/projects/ 아래에 plan.json, WBS, 통제 기록, 단계별 산출물과 INTAKE.md, evidence.json이 들어 있다. exports/에는 통합 PDF·엑셀과 작업별 개별 파일이 있다. 검토 초안은 기존 운영 기준선과 별도 디렉터리에 생성된다. 단가·납기 정보는 계획 근거에 남고 기능 후보는 구현 단계의 작업과 UAT 선행 관계로 연결된다.

INTAKE.md에서 각 후보를 원문의 파일·페이지·시트 행·슬라이드 위치와 대조한다. 시스템은 항목명, 표 머리글, 기능 관련 표현과 날짜를 규칙으로 인식한다. 동일 명칭은 하나의 작업으로 합치고 다른 표현은 PM이 정리한다. 해석이 필요한 영업 문구, 상대 기간, 분할 지급, 공급가액과 VAT의 관계, 견적 라인의 실제 구현 여부는 PM이 검토한다. 빠지거나 서로 다른 날짜는 확인 대상으로 남긴다. 정보가 부족하면 6주를 임시 배분한다. 두 날짜가 모두 없으면 소스의 최근 Git 변경일(로컬 미커밋 시 실행일)을 기준으로 한다. 각 단계의 세부 날짜는 원문에 명시된 일정으로 간주하지 않는다. 외부 AI 전송이나 API 키 없이 실행된다.

## PM이 초안을 기준선으로 채택하면

1. 아티팩트의 해당 프로젝트 docs/projects/<ID> 폴더를 저장소 같은 위치에 복사한다. 로컬에서는 아래 --install 한 번으로 같은 초안을 생성·설치할 수 있다.
2. 작업·제외 범위·검수 조건·단계별 소요일을 확인한다. INTAKE.md의 차이와 결정 근거를 CONTROL.md에 기록한다. 실제 계약에 맞춰 plan.json을 고치고 sync를 true로 바꾼다. python3 scripts/pm.py render 후 PR을 병합한다.
3. 기존 프로젝트 관리 워크플로가 승인된 계획에 맞춰 마일스톤·이슈와 최신 PDF·엑셀을 생성한다. 원본 교체 시 Project intake가 새 후보를 제공한다. 기존 운영 프로젝트는 PM이 변경 요청 PR에서 차이를 반영한다. 같은 이름의 기능은 재생성 시 같은 WBS ID를 사용한다. 명칭을 수정한 기존 작업은 기존 ID를 유지한다.

## 로컬 실행 예시

```bash
python3 -m venv .venv-pm
.venv-pm/bin/pip install -r scripts/intake-requirements.txt
cp -R examples/intake/sample-portal docs/intake/
.venv-pm/bin/python scripts/intake.py sample-portal --install
```

샘플은 납기 후보가 다른 두 문서로 구성했다. --install 없이 실행하면 release/intake/에만 결과를 만든다. 신규 프로젝트의 원본을 개별 서비스 저장소에 보관할 때는 이 하네스를 해당 저장소에 설치한다. 하나의 비공개 관리 저장소에 여러 프로젝트를 둘 경우 이슈와 마일스톤은 그 관리 저장소에 생성된다.

## 신규 프로젝트 기준선 PR도 자동으로 열기

저장소 Actions 변수 MOCO_INTAKE_PR=true와 Actions의 PR 생성 권한을 설정하면, main의 문서 입력으로 신규 프로젝트별 draft PR까지 생성한다. PR 속 plan.json은 sync=true이며 PM은 수정·검토 후 병합한다. 기존 운영 프로젝트는 후보 파일만 출력한다. 문서 개정으로 새 후보 PR이 열렸다면 가장 최근 원본의 PR을 사용하고 이전 후보 PR은 닫는다. GitHub가 봇 생성 PR의 검사 실행 승인을 요구하면 담당자가 Actions에서 승인한다. https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow
