# WAFERS 팀별 업무 대시보드

설비 모듈의 냉각 고장 위험도를 보여 주고, 경보 확인부터 정비 결재·가동 복귀까지 운영팀과 설비팀의 업무를 한 화면에서 이어 주는 대시보드입니다.

이 저장소에는 두 가지가 있습니다.

| 구분 | 위치 | 용도 |
|---|---|---|
| 실행 대시보드 | `team-workspace/app/` | FastAPI 서버와 로그인·역할별 화면. Core API(실데이터)와 연결해 운영 |
| 2안 분리형 시안 | `team-workspace/BOARD_EX/option-2-split.html` | 최종 화면 구성 시안. 예시 데이터로 동작하며, DB 연동에 필요한 요청·응답 형태를 화면 안에서 확인 |

## 폴더 구조

```text
wafers-dashboard-live-data/
├── README.md
├── AGENTS.md                              # 작업 지침
└── team-workspace/
    ├── preview.py                         # 로컬 실행 시작점
    ├── requirements.txt
    ├── QR.ipynb                           # 로그인 주소 QR 생성
    ├── wafers_login_qr.png
    ├── app/
    │   ├── dashboard_server.py            # 화면 경로, 역할별 세션, API
    │   ├── demo_work_orders.py            # 데모 작업지시·이력용 SQLite
    │   └── web/
    │       ├── dashboard.html             # 공통 설비·정비 업무 화면 틀
    │       ├── login.html                 # 로그인 화면
    │       ├── maintenance.html           # 별도 설비팀 화면
    │       ├── ion-mill.html              # 설비 절개도 (시안의 절면도도 이 파일을 사용)
    │       └── assets/                    # 화면 스크립트, 스타일, 아이콘, 도움말
    ├── BOARD_EX/                          # 2안 화면 시안
    │   ├── option-2-split.html            # 2안 분리형 (최종 시안)
    │   ├── option-2-login.html            # 2안 로그인 시안
    │   ├── index.html                     # 2안 원본 (사이드바형)
    │   ├── evidence-cutaway.js            # 산출 근거 패널 ↔ 절면도 연결
    │   ├── evidence-cutaway.css
    │   └── _backup/                       # 단계별 백업 (step2~step7)
    ├── src/
    │   ├── config.py                      # 서버 기본값, Core 주소, 데이터·화면 경로
    │   └── core_client.py                 # Core API 요청과 오류 처리
    ├── data/
    │   └── demo/demo_fleet.json
    └── docs/
        ├── HANDOVER.md
        ├── dashboard-design-research.md   # 2안 설계 조사, API·ERD 대조
        ├── 대시보드·DB CRUD 명세.md
        └── api/                           # 화면별 필드 명세와 JSON 응답 예시
```

## 실행 방법

### 실행 대시보드

기본 데이터 소스는 `wafers-core` API(`http://127.0.0.1:8000`)입니다. Core의 DB·API를 먼저 실행한 다음 `team-workspace`에서 아래 명령을 실행합니다. 데이터 적재는 [실데이터 연동 인수인계](team-workspace/docs/HANDOVER.md)를 참고하세요.

```powershell
cd team-workspace
python -m pip install -r requirements.txt
python preview.py                 # 이 PC에서만 접속
python preview.py --host 0.0.0.0  # 같은 네트워크의 다른 PC에서도 접속
```

[로그인](http://127.0.0.1:8774/login)에서 **운영으로 로그인**, **설비로 로그인**, **관리자로 로그인**을 선택하거나 실행 터미널에 표시된 계정으로 로그인합니다.
로그인 화면의 DB 연결 여부는 화면이 활성화된 동안 약 10초마다 갱신됩니다.
비밀번호는 실행 시 생성됩니다. 고정하려면 실행 전에 환경 변수
`WAFERS_DEMO_OPERATIONS_PASSWORD`, `WAFERS_DEMO_MAINTENANCE_PASSWORD`, `WAFERS_DEMO_ADMIN_PASSWORD`를 설정합니다.

| 설정 | 역할 |
|---|---|
| `WAFERS_CORE_API` | 실데이터 제공 Core API 주소 |
| `WAFERS_DATA_SOURCE=demo` | 장비 배치도와 작업지시에 데모 데이터 사용 |
| `WAFERS_WORKSPACE_DB` | 데모 작업지시 SQLite 경로. 기본은 `.local/work-orders.sqlite3` |

### 2안 분리형 시안

서버 없이 `team-workspace/BOARD_EX/option-2-split.html`을 브라우저로 바로 열 수 있습니다. 절면도는 `../app/web/ion-mill.html`을 불러오므로 폴더 구조를 유지해야 합니다.
주소로 열려면 `team-workspace`에서 정적 서버를 실행합니다.

```powershell
cd team-workspace
python -m http.server 8780   # 시안 확인용 정적 서버
# 브라우저: http://127.0.0.1:8780/BOARD_EX/option-2-split.html
```

## 2안 분리형 시안 (`option-2-split.html`)

왼쪽에 **설비 상태판**과 **다음 조치**, 오른쪽에 **위험 추이 → 센서 원본 추이 → 최근 조치 기록**을 세로로 배치한 좌우 관제형 화면입니다. 화면 폭이 960px 이하이면 한 줄로 쌓이고, 다음 조치 카드가 조치 기록 위로 이동합니다.

### 이번에 추가된 기능

| 기능 | 화면 위치 | 내용 | 연결할 ERD |
|---|---|---|---|
| 경보 확인 | 위험 추이 제목 아래 | 미확인 경보에 **경보 확인** 버튼 표시. 확인 후에는 확인자·시각(KST)과 **확인 취소**를 보여 줌 | `alarms.ack_by`, `alarms.ack_at` |
| 판정 진행 상태 | 6시간·24시간 위험도 숫자 아래 | 경보 유지 중이면 유지 종료 시각, 기준 초과가 이어지면 연속 횟수(점 표시)와 발령까지 남은 횟수, 그 외에는 기준 미만. 고압 재가동 규칙(R2·R4)이 유지 중이면 별도 한 줄 | `alarm_states` (연속 초과 횟수, 경보 유지 종료 시각, `r2_active_until_sec`, `r4_active_until_sec`) |
| 모델 정보 | 헤더의 **모델** 버튼 → 대화상자 | 개요, 경보 판정 규칙(값과 화면에서 쓰는 곳), 학습 구성. 산출 근거 패널에도 모델 버전과 규칙을 짧게 표시 | `models` (`is_active`인 1건) |
| 모델 성능 | 모델 정보 대화상자 안 | 지표 × 예측 구간(6시간·24시간) 표, 값과 95% 신뢰구간 막대. **전체 / 최근 30일** 평가 범위 전환, 6시간 기준 한 줄 요약 | `evaluation_metrics` (`subset`, `track_or_rule`, `metric_name`, `metric_value`, `ci_lo`, `ci_hi`) |
| 센서 원본 추이 | 위험 추이 아래 | 헬륨 냉각 유량·압력, 챔버 진공도, 빔 전류, 회전 속도 중 선택. 정상 범위 띠, 10분 평균 선, 범위 밖 점, 위험 그래프에서 고른 시각을 세로선으로 함께 표시. 모듈을 바꾸면 위험 요인과 관련된 센서를 먼저 보여 줌 | `logs` (10분 평균 센서값) |
| 조치 기록 보강 | 최근 조치 기록 | 입력에 **처리 상태**(진행 중·보류·완료)와 **관련 경보 연결** 추가. 목록에 상태·작성자·연결 경보 표시, **전체 / 진행 중·보류 / 경보 관련** 필터(건수 포함), 브라우저에 저장한 기록 삭제 | `maintenance_records` (`maint_status`, `alarm_id`, `operator_id`) |
| 작업 지시·결재 | 다음 조치 카드 | 작업 지시 1건을 조치 기록 1건에 얹어 관리. 역할별로 가능한 버튼만 표시하고, 처리 이력과 정비 예정 일시를 함께 보여 줌 | `maintenance_records` (`maint_status`, `inspected_at`) |
| DB 연동 준비 | 다음 조치 카드의 **요청 JSON 확인** | 버튼을 누르면 서버에 보낼 요청 JSON을 화면에 표시. 지어낸 추이·센서 값 생성 코드는 주석 처리해 실제 데이터가 없으면 빈 상태로 표시 | — |
| 예시 모드 | 헤더 **예시 데이터** 표시, 다음 조치의 **예시 역할·예시 상태** | 로그인 없이 운영팀·설비팀 역할과 결재 단계를 바꿔 가며 화면 흐름 확인 | — |

### 작업 지시·결재 흐름

작업 지시는 별도 테이블을 만들지 않고 `maintenance_records` 한 건의 `maint_status` 값으로 관리합니다. 일반 조치 기록 상태(`progress`·`hold`·`done`)와 겹치지 않게 결재용 값을 따로 둡니다.

| `maint_status` | 화면 이름 | 다음 처리 | 버튼 (역할) |
|---|---|---|---|
| `ordered` | 지시됨 | 설비팀 결재 요청 | 결재 요청 (설비) |
| `approval_pending` | 결재 대기 | 운영팀 승인 검토 | 승인 · 반려 (운영) |
| `rejected` | 반려 | 설비팀 재요청 | 결재 재요청 (설비) |
| `approved` | 승인 · 정비 예정 | 설비팀 정비 완료 처리 | 정비 완료 (설비) |
| `completed` | 정비 완료 | 운영팀 가동 복귀 확인 | 가동 복귀 확인 (운영) |
| `returned` | 가동 복귀 | 처리 완료 | — |

결재 요청에는 정비 예정 일시와 점검 요청 내용이, 반려와 정비 완료에는 사유·결과가 필수입니다.

### 요청·응답 JSON 방식의 DB 연동

시안은 서버에 직접 쓰지 않고, 연동 시 보낼 요청을 JSON으로 보여 줍니다. 예를 들어 03M02에서 설비팀이 결재를 요청하면 다음 JSON이 만들어집니다.

```json
{
  "type": "maintenance.transition",
  "id": 301,
  "tool_id": "03M02",
  "alarm_id": 30302,
  "action": "submit",
  "expected_status": "ordered",
  "maint_status": "approval_pending",
  "note": "헬륨 유량 센서와 밸브 개도 확인",
  "inspected_at": "2026-12-04T10:00:00+09:00"
}
```

- `expected_status`는 화면에서 본 상태입니다. DB 상태가 다르면(다른 사람이 먼저 처리) 서버가 요청을 거절해 덮어쓰기를 막습니다.
- 작성자(`operator_id`)와 처리 시각은 서버가 로그인 정보로 채우므로 보내지 않습니다.
- 날짜·시간은 KST(`+09:00`)를 붙여 보냅니다.

연동할 때 바꿀 곳은 다음과 같습니다.

| 지금 (시안) | 연동 후 |
|---|---|
| 상단 `demo` 객체의 예시 설비·위험도·경보·작업 지시 | Core API 응답 |
| `demoUsers`의 예시 사용자 이름 | 로그인 세션의 사용자 이름 (`users.name`) |
| 경보 확인을 `localStorage`의 `wafers.option-2-split.alarm-ack.<경보 ID>`에 저장 | 경보 확인 API |
| 조치 기록을 `localStorage`의 `wafers.option-2-split.maintenance-log.<모듈 ID>.*`에 저장 | 조치 기록 생성·삭제 API |
| 요청 JSON을 화면에 표시 | 같은 JSON을 작업 상태 변경 API로 전송 |
| 센서 추이는 빈 목록(“센서 데이터 없음”) | `logs` 10분 평균값 |
| 개별 추이가 없는 모듈은 현재값 끝점만 표시 | 모듈별 24시간 예측 추이 |

```js
// 주석 처리한 예시 코드 위치 (option-2-split.html)
// getChartTrends(): 상태별 비율 × 현재값으로 곡선을 지어내던 코드 → [주석 처리 · DB 연동 대비]
// sensorSeries():   난수로 센서 값을 만들던 코드 → [주석 처리 · DB 연동 대비]
```

API와 ERD 대조, DB팀에 요청할 최소 변경은 [설계 조사 노트](team-workspace/docs/dashboard-design-research.md)의 6장을 참고하세요.

## 기능별 수정 위치

### 실행 대시보드

| 고치려는 것 | 열 파일과 검색할 위치 |
|---|---|
| 실행 포트·기본 주소·데이터 경로 | [config.py](team-workspace/src/config.py)의 `DEFAULT_PORT`, `DEFAULT_CORE_API`, `DEMO_FLEET_PATH` |
| 로그인 화면과 DB 연결 표시 | [login.html](team-workspace/app/web/login.html)의 로그인 양식, [login.js](team-workspace/app/web/assets/login.js)의 `refreshStatus()` |
| 로그인 세션·계정 권한 | [dashboard_server.py](team-workspace/app/dashboard_server.py)의 `current_account()`, `sign_in()`, `private_page()` |
| 설비 화면 카드의 배치 | [dashboard.html](team-workspace/app/web/dashboard.html)의 `equipment-heatmap`, [lab-dashboard.css](team-workspace/app/web/assets/lab-dashboard.css) |
| 배치도 모듈 버튼·우측 위험도 그래프 | [dashboard.js](team-workspace/app/web/assets/dashboard.js)의 `renderFloor()`, `select()`, `renderTrend()` |
| 경보 상세·절개도 강조 | [dashboard.js](team-workspace/app/web/assets/dashboard.js)의 `renderAlarmCard()`와 `updateCutaway()`, [lab-fleet.js](team-workspace/app/web/assets/lab-fleet.js)의 `SUBSYSTEM_PART`, [ion-mill.html](team-workspace/app/web/ion-mill.html) |
| 데이터 재생과 배속 | [replay.js](team-workspace/app/web/assets/replay.js)의 `mount()` |
| 정비 기록 목록·입력·수정·삭제 | [maintenance-log.js](team-workspace/app/web/assets/maintenance-log.js)의 `mount()`, [dashboard_server.py](team-workspace/app/dashboard_server.py)의 **정비 기록** 구분선 |
| 작업지시 목록·결재·이력 | [workspace.js](team-workspace/app/web/assets/workspace.js)의 `showWork()`, `workForm()`. 데모 규칙은 [demo_work_orders.py](team-workspace/app/demo_work_orders.py)의 `TRANSITIONS` |
| 별도 설비팀 화면 | [maintenance.html](team-workspace/app/web/maintenance.html), [maintenance.js](team-workspace/app/web/assets/maintenance.js), [maintenance.css](team-workspace/app/web/assets/maintenance.css) |
| 색상 테마와 배치도 도움말 | [theme.css](team-workspace/app/web/assets/theme.css), [theme-palettes.css](team-workspace/app/web/assets/theme-palettes.css), [equipment-layout.html](team-workspace/app/web/assets/help/equipment-layout.html) |
| Core 요청·응답 오류와 DB팀 명세 | [core_client.py](team-workspace/src/core_client.py), [대시보드·DB CRUD 명세](team-workspace/docs/대시보드·DB%20CRUD%20명세.md), [API 계약 JSON](team-workspace/docs/api/dashboard-data-contract.json) |

### 2안 분리형 시안

모두 [option-2-split.html](team-workspace/BOARD_EX/option-2-split.html) 안에 있습니다. 스크립트는 `// ===== 기능 이름 =====` 구분선으로 나뉘어 있습니다.

| 고치려는 것 | 검색할 위치 |
|---|---|
| 예시 설비·위험도·경보·작업 지시 데이터 | `const demo =`, `alarm03M02`, `demoUsers` |
| 경보 확인 | `===== 경보 확인`, `renderAlarmAck()`, `setAlarmAck()` |
| 판정 진행 상태 | `===== 판정 진행 상태`, `renderReadingState()`, `renderAlarmState()` |
| 모델 정보·성능 | `===== 모델 정보`, `renderModelInfo()`, `===== 모델 성능`, `demoMetrics`, `renderModelPerf()` |
| 센서 원본 추이 | `===== 센서 원본 추이`, `sensorDefs`, `sensorSeries()`, `drawSensorChart()` |
| 조치 기록 입력·필터·삭제 | `===== 조치 기록 보강`, `renderHistory()`, `submitHistory()`, `deleteHistory()` |
| 작업 지시 상태와 역할별 버튼 | `workOrderStatuses`, `workPreviewActions`, `renderWorkScenario()` |
| 요청 JSON 형식 | `showWorkPreviewRequest()` |
| 위험 추이 그래프 | `getChartTrends()`, `drawChart()` |
| 산출 근거 패널과 절면도 | `openEvidence()`, [evidence-cutaway.js](team-workspace/BOARD_EX/evidence-cutaway.js) |

## 실행 확인 체크리스트

### 화면과 조회 (실행 대시보드)

- [ ] Core DB·API를 실행한 뒤 `python preview.py`로 대시보드를 연다. [로그인 화면](http://127.0.0.1:8774/login)에서 로그인 폼과 **DB 연결됨** 표시를 확인한다.
- [ ] 운영·설비·관리자 계정으로 각각 로그인해 헤더의 역할을 확인한다. 로그아웃한 뒤 [설비 화면](http://127.0.0.1:8774/equipment)에 직접 접속했을 때 로그인 화면으로 이동하는지 확인한다.
- [ ] 식각 03의 M01과 M02를 번갈아 선택한다. 우측 상세와 하단 정비 기록의 모듈 ID가 선택과 함께 바뀌고, 위험도 데이터가 있는 모듈에서 6시간·24시간 수치와 그래프가 표시되는지 확인한다.
- [ ] 관찰·우선 점검 목록에서 활성 경보가 있는 모듈을 열어 **자세히 보기**의 의심 부위와 점검 항목을 확인한다. 설비·관리자 계정에서는 왼쪽 절개도와 추정 부위 강조도 확인한다.
- [ ] 재생을 시작하고 이동 막대와 배속을 바꿔 장비 상태가 갱신되는지 확인한다. 설정에서 밝은 화면과 어두운 화면을 전환한 뒤 새로고침해 테마가 유지되는지도 확인한다.
- [ ] [정비 업무](http://127.0.0.1:8774/maintenance-work)에서 작업 상세와 처리 이력을 열고, 관리자 계정의 조회 전용 표시를 확인한다. [별도 설비팀 화면](http://127.0.0.1:8774/maintenance)은 설비 계정으로 확인한다.

### 테스트 데이터의 저장과 결재 (실행 대시보드)

- [ ] 테스트 DB에서 새 정비 기록을 저장하고 새로고침한다. 같은 모듈의 목록에 작업 시각·구분·작성자·내용이 표시되는지 확인한다. 방금 만든 테스트 기록을 수정하고 삭제해 목록이 각각 갱신되는지 확인한다.
- [ ] 배정된 테스트 작업지시에서 설비 계정의 결재 요청, 운영 계정의 승인, 설비 계정의 완료, 운영 계정의 가동 복귀를 순서대로 확인한다. 각 단계의 상태와 처리 이력을 함께 확인한다.

### 2안 분리형 시안

- [ ] 03M02를 선택해 **경보 확인**을 누른다. 확인자·시각이 표시되고 새로고침 후에도 유지되는지, **확인 취소**로 되돌아가는지 확인한다.
- [ ] 6시간·24시간 위험도 아래에 경보 유지 종료 시각 또는 연속 초과 횟수가 표시되는지 확인한다.
- [ ] 헤더의 **모델** 버튼으로 모델 정보를 열고, 성능 표에서 **전체 / 최근 30일**을 바꿔 값과 범위 막대가 바뀌는지 확인한다.
- [ ] 센서 원본 추이에서 센서를 바꿔 본다. DB 연결 전에는 **센서 데이터 없음**이 보이는 것이 정상이다.
- [ ] 조치 기록을 처리 상태·경보 연결과 함께 저장하고, 필터와 **삭제**가 동작하는지 확인한다.
- [ ] 다음 조치에서 예시 역할과 예시 상태를 바꿔 가며 역할별 버튼이 맞게 보이는지 확인하고, **요청 JSON 확인**으로 만들어진 JSON의 `expected_status`·`maint_status`를 확인한다.
- [ ] 화면 폭을 960px 이하로 줄여 다음 조치 카드가 조치 기록 위로 이동하는지 확인한다.

### 실패 지점 찾기

| 화면 증상 | 먼저 확인할 곳 |
|---|---|
| 페이지는 열리는데 색상이나 버튼이 빠짐 | F12 → **네트워크**에서 `/assets/`로 시작하는 CSS·JS 요청 확인 |
| 로그인 화면에서 DB 연결 확인 불가 | [DB 연결 응답](http://127.0.0.1:8774/api/db-status)과 Core API 실행 상태, `WAFERS_CORE_API` 설정 확인 |
| 그래프나 정비 기록 요청이 `401` | 로그인 후 동일한 주소와 포트에서 다시 조회 |
| 그래프나 정비 기록 요청이 `502` | Core API 주소와 Core 서버 로그 확인. 데모 모드에서도 이 두 조회는 Core API를 사용 |
| 시안에서 절면도가 비어 있음 | `BOARD_EX`와 `app/web/ion-mill.html`의 상대 위치가 유지되는지 확인 |
| 시안의 경보 확인·조치 기록이 남아 있음 | F12 → **애플리케이션 → 로컬 저장소**에서 `wafers.option-2-split.`로 시작하는 항목 삭제 |

## 화면 동작 (실행 대시보드)

- **상단 재생 막대**로 테스트 구간(각 장비 70~100%)을 시간 순서대로 재생합니다. 메뉴를 옮겨도 재생이 이어집니다.
- **정비 업무**에서 정비 담당자는 결재 요청과 작업 완료를, 운영 계정은 승인·반려와 가동 복귀를 기록합니다. 기록은 메인 DB(`work_orders`)에 저장됩니다.
- 설비 계정으로 `/maintenance` 화면에서 절개도를 열 수 있습니다.

### 현황 화면 (`/equipment`)

- 운영팀, 설비팀, 관리자는 로그인 후 같은 현황 화면을 엽니다. 헤더에 로그인한 계정의 역할이 표시됩니다.
- 헤더의 **관찰**·**우선 점검** 숫자는 재생 시점에 맞춰 갱신됩니다. 숫자를 누르면 해당 모듈 목록이 열리고, 모듈을 고르면 배치도와 오른쪽 상세에 선택이 반영됩니다.
- **장비 배치도**는 TOOL 01~05와 TOOL 06~10을 좌우로 나눕니다. 각 줄은 `M01 · 설비 이름 · M02` 순서이며, 모듈 상태는 버튼 색과 테두리로 구분합니다.
- 오른쪽 **모듈 상세**에는 냉각 고장 위험도, 추이 그래프, 경보 요약이 표시됩니다. 경보의 **자세히 보기**에서 의심 부위와 점검 항목을 확인할 수 있습니다.
- **관찰 강화·우선 점검** 모듈의 경보 상세를 펼치면 배치도 아래에 선택 모듈의 절개도가 열립니다. 연결할 수 있는 추정 점검 부위가 있으면 모델에서 강조합니다.
- 배치도 아래 **정비 기록**에서 선택한 모듈의 기록을 확인합니다. 등록·수정·삭제는 운영·설비 계정에서 할 수 있습니다.
- 관리자 계정은 설비 현황, 정비 기록과 작업지시·결재 이력을 조회할 수 있습니다.
- 대시보드는 한국어로 표시됩니다. **설정 → 화면 테마**에서 밝은 화면과 어두운 화면을 선택할 수 있으며, 선택은 브라우저에 저장됩니다.
