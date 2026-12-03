# 운영 대시보드 (제어 영역)

여러 워크숍이 동시에 진행되는 구조에서 워크숍마다 Render 서비스를 하나씩 두고, 항상 켜져 있는 운영 대시보드가 만들기·켜기·끄기·배포·정산을 맡는다. 화면 시안은 [dashboard-mock.html](dashboard-mock.html), 데이터 보호 기준은 [data-protection.md](../security/data-protection.md)를 따른다.

## 구성

| 구성 요소 | 상태 | 역할 |
|---|---|---|
| 운영 대시보드 | 상시 (작은 인스턴스) | 워크숍 관리 화면·API, 일정 자동화, Render·Anthropic 호출. Render API 키와 Anthropic Admin 키는 여기 secrets에만 둔다 |
| 워크숍 서버 `ws-<고객사>-<MMDD>` | 워크숍 기간에만 켬 | 참가자 화면, 앱, SDK, 마스킹, AI 호출. 모든 워크숍 서버가 같은 릴리스 이미지를 쓰고 환경 변수만 다르다. 디스크 없음 |
| Render Postgres | 상시 | 워크숍, 참가 코드, 앱 버전, 응답, 사용량, 감사 기록. 모든 행에 `workshop_id` |
| GitHub | — | 이미지 빌드와 릴리스(`v*` 태그)만. 워크숍 일정 PR·cron은 쓰지 않는다 |

## 워크숍 상태

```
draft → ready → starting → open → closing → closed → settled → archived
          ↑        │ (health 실패)                     
          └────────┘
```

| 상태 | 뜻 | 서버 | 들어오는 조건 |
|---|---|---|---|
| draft | 등록 중 | 없음 | 운영자가 워크숍을 만듦 |
| ready | 준비 완료 | 만들어졌고 꺼짐 | 일정·인원·예산·앱·버전이 모두 정해짐 → 서비스 생성 후 즉시 suspend |
| starting | 켜는 중 | resume 요청됨 | 자동(시작 24시간 전) 또는 운영자 "켜기" |
| open | 진행 중 | 켜짐 | health check와 스모크 테스트 통과 |
| closing | 종료 중 | 켜짐 | 자동(종료 1시간 뒤) 또는 운영자 "끄기" |
| closed | 정산 대기 | 꺼짐 | 링크 만료 → CSV 백업 → suspend 완료 |
| settled | 정산 완료 | 꺼짐 | Anthropic 청구액 대조 후 운영자 확인 |
| archived | 보관 | 삭제됨 | settled 후 보관 기간(기본 30일) 경과. 데이터는 Postgres 보존 정책을 따른다 |

- starting에서 health check가 10분 안에 통과하지 못하면 ready로 되돌리고 운영자에게 알린다. 자동 재시도는 한 번만 한다.
- 모든 전환은 `workshop_events`에 기록하고, 같은 요청을 두 번 받아도 결과가 같게 한다(`Idempotency-Key`). 이미 켜진 서버에 resume을 다시 보내도 상태만 확인하고 끝낸다.
- 자동 일정은 대시보드 안의 스케줄러가 1분마다 확인한다. 대시보드가 상시 켜져 있으므로 GitHub cron 지연 문제가 없다.

## 안전 규칙

- 끄기: 접속 중인 참가자가 있으면 사유를 받아야 끈다. 끄기 전에 링크를 먼저 만료시키고 CSV를 백업한다. 다른 워크숍 서버에는 영향이 없다.
- 배포: open·starting·closing인 서버에는 새 버전을 배포하지 않는다(동결). 새 릴리스는 ready·closed 서버부터 갱신하고, 진행 중인 워크숍은 끝난 뒤 갱신한다.
- 예산: AI 예산 80%에 알림, 100%에 AI 호출을 막는다(`budget_exceeded`). 운영자가 예산을 늘리면 다시 열린다.
- 앱 게시: open 중에 앱 버전을 바꾸면 참가자 화면이 바뀌므로 확인을 받고 기록한다. 되돌리기는 이전 게시 버전으로만 한다.
- 권한: 켜기·끄기·배포·예산 변경은 moco 운영자만. 고객사 관리자는 자기 워크숍의 현황·참가 코드·앱·사용량만 보고 관리한다.
- 대시보드 로그인은 2단계 인증을 쓰고, 모든 조작은 감사 기록에 남는다.

## Render API 매핑

| 동작 | 호출 | 비고 |
|---|---|---|
| 서비스 생성 | `POST /v1/services` (이미지, 워크스페이스 `ownerId`, 사양, 환경 변수) | 요청 형식은 구현 전에 공식 문서로 확인 |
| 환경 변수 | `PUT /v1/services/{id}/env-vars` | 생성 요청에 넣을 수 없으면 생성 직후 설정 |
| 켜기·끄기 | `POST /v1/services/{id}/resume` · `/suspend` → 202 | 결과는 상태 조회로 확인 |
| 상태 | `GET /v1/services/{id}` | `suspended` 값 확인 |
| 배포 | `POST /v1/services/{id}/deploys` (이미지 태그) | 동결 규칙 적용 |
| 삭제 | `DELETE /v1/services/{id}` | archived 전환 때만 |

워크숍 서버 환경 변수: `WORKSHOP_ID`, `DATABASE_URL`(이 워크숍 전용 DB 역할), `ANTHROPIC_API_KEY`(고객사별 키), `APP_ORIGIN`, `RELEASE`. 워크숍 서버에는 Render API 키를 주지 않는다.

### 실측 (2026-12-03, `scripts/render_ops.py`)

| 항목 | 결과 |
|---|---|
| 서비스 생성 `POST /v1/services` | 201. 공개 레포 + `rootDir` + `runtime: docker` + `envVars`(여러 줄 공개키 포함)로 생성됨 |
| 첫 빌드~live | 37초 (기준 컨테이너 앱, Free, 싱가포르) |
| suspend → 상태 반영 | 202, 즉시 `suspended` |
| resume → 주소 응답 | 202, 요청부터 HTTP 200까지 16초 |
| 권한 | API 키에 `services.read_write` 범위가 있어야 생성 가능 (읽기 전용 키는 403 `insufficient_token_scope`) |
| 결제 | 유료 사양(starter 이상)은 결제 수단이 등록되어 있어야 함 (402) |

Free 사양 측정값이다. 유료 사양에서 다시 재고, health check 대기 상한(지금 10분)은 실측값에 여유를 둔 값으로 정한다. 레포가 비공개면 Render에 GitHub 연결이나 레지스트리 자격 증명이 필요하다.

## 데이터 모델 (Postgres)

| 테이블 | 주요 열 |
|---|---|
| `customers` | id, name, anthropic_key_ref (secrets 참조, 키 원문 아님) |
| `workshops` | id, customer_id, title, start_at, end_at, status, render_service_id, plan, release, budget_krw, participants_planned |
| `workshop_events` | workshop_id, at, actor, action, from_status, to_status, reason, idempotency_key, result |
| `participant_codes` | workshop_id, code, issued_at, first_seen_at |
| `app_versions` | workshop_id, app_id, version, published_at, published_by, active |
| `responses` | workshop_id, app_id, form_id, participant_code, data(JSON, 마스킹 후), updated_at |
| `usage_records` | workshop_id, day, app_id, template_id, participant_code, model, input/output/cache tokens, unit_price, fx_rate, cost_krw, masked_counts, at |
| `reconciliations` | workshop_id, period, app_total_usd, provider_total_usd, diff_ratio, checked_at |

- 격리: 워크숍 서버마다 전용 DB 역할을 만들고 행 수준 보안(RLS)으로 자기 `workshop_id` 행만 읽고 쓰게 한다. 워크숍 서버 하나가 뚫려도 다른 워크숍 데이터는 보이지 않는다. 대시보드는 운영 역할로 전체를 읽는다.
- 업로드 원문·프롬프트·AI 응답 원문은 어느 테이블에도 저장하지 않는다.

## 대시보드 API

모든 요청은 로그인 세션과 역할 검사를 거친다. 상태를 바꾸는 요청은 `Idempotency-Key` 헤더를 받는다.

| 메서드·경로 | 역할 | 설명 |
|---|---|---|
| `GET /api/workshops?status=&customer=&q=` | 운영자, 고객사(자기 것) | 목록: 상태, 서버 상태, 접속·인원, 예산 사용률, 버전, 다음 자동 작업 |
| `POST /api/workshops` | 운영자 | 등록 (draft). 필수: customer, title, start_at, end_at, participants, budget, plan |
| `GET /api/workshops/{id}` | 운영자, 고객사 | 상세 |
| `PATCH /api/workshops/{id}` | 운영자 | 일정·인원·예산·사양. open 중에는 예산·종료 시각만 |
| `POST /api/workshops/{id}/provision` | 운영자 | draft → ready (서비스 생성 후 끔) |
| `POST /api/workshops/{id}/start` | 운영자 | ready → starting → open |
| `POST /api/workshops/{id}/stop` `{ reason }` | 운영자 | open → closing → closed. 접속자가 있으면 reason 필수 |
| `POST /api/workshops/{id}/settle` | 운영자 | closed → settled (대조 결과 확인 후) |
| `POST /api/workshops/{id}/upgrade` `{ release }` | 운영자 | 동결 상태가 아니면 새 이미지로 배포 |
| `POST /api/workshops/{id}/codes` `{ count }` | 운영자, 고객사 | 참가 코드 추가 발급. 목록 내려받기 `GET …/codes.csv` |
| `POST /api/workshops/{id}/apps` (zip) | 운영자, 고객사 | 업로드 → 검사(`app_check` 규칙) → 미리보기 |
| `POST /api/workshops/{id}/apps/{app}/publish` `{ version }` | 운영자, 고객사 | 게시·되돌리기 |
| `GET /api/workshops/{id}/usage?group=participant\|day\|app` | 운영자, 고객사 | 사용량·요금, CSV |
| `GET /api/workshops/{id}/reconcile` | 운영자 | Anthropic Usage & Cost와 대조 결과 |
| `GET /api/releases` | 운영자 | 릴리스 목록과 워크숍별 적용 버전 |
| `GET /api/audit?workshop=` | 운영자 | 감사 기록 |

오류 응답: `{ code, message }`. 코드는 `invalid_state`(지금 상태에서 할 수 없음), `frozen`(배포 동결), `reason_required`, `budget_exceeded`, `render_failed`, `health_failed`, `forbidden`.

## 비용 표시

워크숍마다 서버 가동 시간 × 사양 단가(추정)와 AI 비용(앱 계산 → 대조 후 확정)을 함께 보여 준다. 대시보드와 Postgres의 상시 비용은 워크숍에 나누지 않고 월 고정비로 따로 표시한다. 단가는 Render·Anthropic 요금표를 기준으로 운영자가 설정한다.
