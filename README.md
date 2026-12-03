# WAFERS 팀별 업무 대시보드

냉각 손실 조기경보 모델의 테스트 구간 결과를 운영팀, 설비팀, 관리자가 공통 대시보드에서 봅니다.

## 폴더 구조

```text
team-workspace/
├── preview.py                         # 로컬 실행 시작점
├── requirements.txt
├── README.md
├── app/
│   ├── dashboard_server.py            # 화면 경로, 역할별 세션, API
│   ├── demo_work_orders.py            # 데모 작업지시·이력용 SQLite
│   └── web/
│       ├── dashboard.html             # 공통 설비·정비 업무 화면 틀
│       ├── login.html                 # 로그인 화면
│       ├── maintenance.html           # 별도 설비팀 화면
│       ├── ion-mill.html              # 설비 절개도
│       └── assets/                    # 화면 스크립트, 스타일, 아이콘, 도움말
├── src/
│   ├── config.py                      # 서버 기본값, Core 주소, 데이터·화면 경로
│   └── core_client.py                 # Core API 요청과 오류 처리
├── data/
│   └── demo/demo_fleet.json
└── docs/
    ├── HANDOVER.md
    ├── 대시보드·DB CRUD 명세.md
    └── api/                           # 화면별 필드 명세와 JSON 응답 예시
```

## 실행 방법

기본 데이터 소스는 `wafers-core` API(`http://127.0.0.1:8000`)입니다. Core의 DB·API를 먼저 실행한 다음 `team-workspace`에서 아래 명령을 실행합니다. 데이터 적재는 [실데이터 연동 인수인계](docs/HANDOVER.md)를 참고하세요.

```powershell
python -m pip install -r requirements.txt
python preview.py                 # 이 PC에서만
python preview.py --host 0.0.0.0  # 같은 네트워크에서 접속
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

## 기능별 수정 위치

| 고치려는 것 | 열 파일과 검색할 위치 |
|---|---|
| 실행 포트·기본 주소·데이터 경로 | [config.py](src/config.py)의 `DEFAULT_PORT`, `DEFAULT_CORE_API`, `DEMO_FLEET_PATH` |
| 로그인 화면과 DB 연결 표시 | [login.html](app/web/login.html)의 로그인 양식, [login.js](app/web/assets/login.js)의 `refreshStatus()` |
| 로그인 세션·계정 권한 | [dashboard_server.py](app/dashboard_server.py)의 `current_account()`, `sign_in()`, `private_page()` |
| 설비 화면 카드의 배치 | [dashboard.html](app/web/dashboard.html)의 `equipment-heatmap`, [lab-dashboard.css](app/web/assets/lab-dashboard.css) |
| 배치도 모듈 버튼·우측 위험도 그래프 | [dashboard.js](app/web/assets/dashboard.js)의 `renderFloor()`, `select()`, `renderTrend()` |
| 경보 상세·절개도 강조 | [dashboard.js](app/web/assets/dashboard.js)의 `renderAlarmCard()`와 `updateCutaway()`, [lab-fleet.js](app/web/assets/lab-fleet.js)의 `SUBSYSTEM_PART`, [ion-mill.html](app/web/ion-mill.html) |
| 데이터 재생과 배속 | [replay.js](app/web/assets/replay.js)의 `mount()` |
| 정비 기록 목록·입력·수정·삭제 | [maintenance-log.js](app/web/assets/maintenance-log.js)의 `mount()`, [dashboard_server.py](app/dashboard_server.py)의 **정비 기록** 구분선 |
| 작업지시 목록·결재·이력 | [workspace.js](app/web/assets/workspace.js)의 `showWork()`, `workForm()`. 데모 규칙은 [demo_work_orders.py](app/demo_work_orders.py)의 `TRANSITIONS` |
| 별도 설비팀 화면 | [maintenance.html](app/web/maintenance.html), [maintenance.js](app/web/assets/maintenance.js), [maintenance.css](app/web/assets/maintenance.css) |
| 색상 테마와 배치도 도움말 | [theme.css](app/web/assets/theme.css), [theme-palettes.css](app/web/assets/theme-palettes.css), [equipment-layout.html](app/web/assets/help/equipment-layout.html) |
| Core 요청·응답 오류와 DB팀 명세 | [core_client.py](src/core_client.py), [대시보드·DB CRUD 명세](docs/대시보드·DB%20CRUD%20명세.md), [API 계약 JSON](docs/api/dashboard-data-contract.json) |

## 실행 확인 체크리스트

### 화면과 조회

- [ ] Core DB·API를 실행한 뒤 `python preview.py`로 대시보드를 연다. [로그인 화면](http://127.0.0.1:8774/login)에서 로그인 폼과 **DB 연결됨** 표시를 확인한다.
- [ ] 운영·설비·관리자 계정으로 각각 로그인해 헤더의 역할을 확인한다. 로그아웃한 뒤 [설비 화면](http://127.0.0.1:8774/equipment)에 직접 접속했을 때 로그인 화면으로 이동하는지 확인한다.
- [ ] 식각 03의 M01과 M02를 번갈아 선택한다. 우측 상세와 하단 정비 기록의 모듈 ID가 선택과 함께 바뀌고, 위험도 데이터가 있는 모듈에서 6시간·24시간 수치와 그래프가 표시되는지 확인한다.
- [ ] 관찰·우선 점검 목록에서 활성 경보가 있는 모듈을 열어 **자세히 보기**의 의심 부위와 점검 항목을 확인한다. 설비·관리자 계정에서는 왼쪽 절개도와 추정 부위 강조도 확인한다.
- [ ] 재생을 시작하고 이동 막대와 배속을 바꿔 장비 상태가 갱신되는지 확인한다. 설정에서 밝은 화면과 어두운 화면을 전환한 뒤 새로고침해 테마가 유지되는지도 확인한다.
- [ ] [정비 업무](http://127.0.0.1:8774/maintenance-work)에서 작업 상세와 처리 이력을 열고, 관리자 계정의 조회 전용 표시를 확인한다. [별도 설비팀 화면](http://127.0.0.1:8774/maintenance)은 설비 계정으로 확인한다.

### 테스트 데이터의 저장과 결재

- [ ] 테스트 DB에서 새 정비 기록을 저장하고 새로고침한다. 같은 모듈의 목록에 작업 시각·구분·작성자·내용이 표시되는지 확인한다. 방금 만든 테스트 기록을 수정하고 삭제해 목록이 각각 갱신되는지 확인한다.
- [ ] 배정된 테스트 작업지시에서 설비 계정의 결재 요청, 운영 계정의 승인, 설비 계정의 완료, 운영 계정의 가동 복귀를 순서대로 확인한다. 각 단계의 상태와 처리 이력을 함께 확인한다.

### 실패 지점 찾기

| 화면 증상 | 먼저 확인할 곳 |
|---|---|
| 페이지는 열리는데 색상이나 버튼이 빠짐 | F12 → **네트워크**에서 `/assets/`로 시작하는 CSS·JS 요청 확인 |
| 로그인 화면에서 DB 연결 확인 불가 | [DB 연결 응답](http://127.0.0.1:8774/api/db-status)과 Core API 실행 상태, `WAFERS_CORE_API` 설정 확인 |
| 그래프나 정비 기록 요청이 `401` | 로그인 후 동일한 주소와 포트에서 다시 조회 |
| 그래프나 정비 기록 요청이 `502` | Core API 주소와 Core 서버 로그 확인. 데모 모드에서도 이 두 조회는 Core API를 사용 |

## 화면 동작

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
