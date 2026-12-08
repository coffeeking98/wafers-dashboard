# WAFERS 팀별 업무 대시보드

설비 모듈의 냉각 고장 위험도를 보여 주고, 경보 확인부터 정비 결재·가동 복귀까지 운영팀과 설비팀의 업무를 한 화면에서 이어 주는 대시보드입니다.

| 구분 | 위치 | 상태 |
|---|---|---|
| **2안 분리형 (최종 화면)** | `dashboard/index.html` (로그인: `dashboard/login.html`) | 서버 데이터를 **읽기 전용**으로 표시. 저장·결재는 예시 모드(브라우저 저장) |
| 실행 대시보드 (기존) | `legacy/` | FastAPI 서버와 역할별 화면. Core API(실데이터)와 연결해 운영 |

> 2안은 지금 **서버에서 읽기만** 합니다. 로그인 인증, 기록 저장, 결재, 센서·모델 조회는 DB팀의 API가 생긴 뒤 연결합니다. 자세한 내용은 [알려진 한계와 DB팀 의존 항목](#알려진-한계와-db팀-의존-항목)을 보세요.

## 폴더 구조

```text
wafers-dashboard-live-data/
├── README.md
├── dashboard/                     # 2안 화면 (최종)
│   ├── login.html                 # 2안 로그인 (시작 화면, 옛 option-2-login.html)
│   ├── index.html                 # 2안 분리형 현황 (옛 option-2-split.html)
│   ├── js/
│   │   ├── api-adapter.js         # 서버 조회 연결 층 (+ 로컬 시험 API 정비 기록 저장)
│   │   ├── replay-bar.js          # 헤더 재생 막대
│   │   └── evidence-cutaway.js    # 근거 창 ↔ 절면도 v3 연결
│   ├── css/
│   │   └── evidence-cutaway.css
│   └── assets/
│       └── ion-mill-v3.html       # 근거 창에서 쓰는 절면도 v3
├── proxy/                         # 읽기 전용 중계와 실행 파일
│   ├── start_board.bat            # 중계 실행 + 2안 로그인 화면 열기 (평소 이것만 실행)
│   ├── start_local_board.bat      # 로컬 시험 API(8100)로 2안 열기
│   ├── run_proxy.bat              # 중계만 실행
│   ├── readonly_proxy.py
│   └── README.md
├── legacy/                        # 기존 실행 대시보드 (FastAPI, python preview.py)
│   ├── preview.py, requirements.txt
│   ├── app/                       # dashboard_server.py, demo_work_orders.py, web/
│   ├── src/                       # config.py, core_client.py
│   └── unused/                    # 코드에서 참조하지 않는 파일 보관 (QR.ipynb, QR png, equipment-layout.html)
├── data/demo/demo_fleet.json      # 기존 대시보드 데모 데이터 (WAFERS_DATA_SOURCE=demo)
└── docs/
    ├── HANDOVER.md
    ├── dashboard-design-research.md   # 2안 설계 조사, API·ERD 대조
    ├── 대시보드·DB CRUD 명세.md
    └── api/                           # 화면별 필드 명세와 JSON 응답 예시
```

`_backup/`(수정 전 백업)과 `__pycache__/`는 `.gitignore`로 제외되어 GitHub에 없습니다.

## 2안 실행 방법

### 평소 실행 (컴퓨터를 켤 때마다)

1. `proxy\start_board.bat`을 더블클릭합니다.
2. **WAFERS 중계** 창이 새로 열리고, 기본 브라우저에 2안 로그인 화면이 열립니다. 중계가 이미 켜져 있으면 화면만 엽니다.
3. 역할(운영팀·설비팀)을 고르고 로그인하면 현황 화면으로 이동합니다.
4. 코드를 바꾼 뒤에는 브라우저에서 **Ctrl + F5**로 새로 고침해 캐시된 옛 스크립트를 버립니다.

중계를 끄려면 **WAFERS 중계** 창에서 `Ctrl + C`를 누르거나 창을 닫습니다.

```powershell
# 중계만 따로 켤 때 (proxy 폴더에서, 또는 proxy\run_proxy.bat)
python readonly_proxy.py                        # 기본: 포트 8001, 메인 서버는 DEFAULT_UPSTREAM
python readonly_proxy.py --port 8001 --upstream <메인 API 서버 주소>
```

### 로컬 시험 API로 실행 (정비 기록 저장 확인)

1. `C:\DB\wafers-core\run_local.bat`으로 로컬 시험 API(`http://127.0.0.1:8100`)를 먼저 켭니다.
2. `proxy\start_local_board.bat`을 더블클릭합니다. 로그인 화면이 `?api_base=http://127.0.0.1:8100`을 붙여 Edge 또는 Chrome으로 열리고, 로그인 뒤 현황 화면까지 이 값이 넘어갑니다.
3. 화면 위 출처 표시에 "서버 데이터 · http://127.0.0.1:8100"이 보이면 로컬 시험 데이터입니다. 이때만 다음 조치 카드의 정비 기록 저장(POST)이 로컬 API로 갑니다.

### 왜 중계가 필요한가 (CORS)

2안 화면은 파일(`file://`)로 열립니다. 이 화면이 메인 API 서버를 직접 부르면, 메인 서버가 CORS 허용 헤더를 주지 않아 **브라우저가 응답을 막습니다**. 메인 서버 설정은 DB팀 담당이라 바꿀 수 없으므로, 이 PC에 중계를 둡니다.

```text
2안 화면 → http://127.0.0.1:8001 (읽기 전용 중계) → 메인 API 서버
```

- 중계는 **GET만** 전달합니다. POST·PUT·PATCH·DELETE는 405로 거부하고 메인 서버로 보내지 않습니다.
- `/health`, `/api/...` 경로만 전달하고, 이 PC 안(`127.0.0.1`)에서만 접속됩니다.
- 파이썬 기본 라이브러리만 씁니다. 자세한 내용은 [중계 README](proxy/README.md)를 보세요.

### 화면 주소 옵션

| 주소 뒤에 붙이는 값 | 동작 |
|---|---|
| (없음) | 중계(`http://127.0.0.1:8001`)로 서버 데이터를 읽음 |
| `?api=off` | **예시 모드.** 서버를 부르지 않고 HTML 안의 예시 데이터로 엶. 작업지시·결재 흐름은 이 모드에서만 보임 |
| `?api_base=<주소>` | 이번에만 다른 API 주소를 씀 |
| `?replay=2880` | 재생 시점(분)을 정해서 엶. 없으면 마지막 시점 |

서버에 닿지 않으면 화면 위에 "중계(start_board.bat 또는 run_proxy.bat)를 먼저 실행하세요"가 뜨고, 예시 데이터로 열립니다.

## 2안 화면 구성과 기능

왼쪽에 **설비 상태판**과 **다음 조치**, 오른쪽에 **냉각 고장 위험 추이**와 **최근 조치 기록**을 배치한 좌우 관제형 화면입니다. 화면 폭이 960px 이하이면 한 줄로 쌓이고, 다음 조치 카드가 조치 기록 위로 이동합니다.

### 로그인과 로그아웃

- `dashboard/index.html`은 **로그인 필수**입니다. 이 탭에 로그인 기록(`sessionStorage`의 `wafers.option-2.session`)이 없으면 화면을 그리기 전에 로그인 화면(`?required=1`)으로 보내고 "로그인이 필요합니다" 안내를 띄웁니다. 로그아웃 후 브라우저 **뒤로 가기**로 캐시된 화면이 다시 보이는 경우도 막습니다.
- 헤더의 **로그아웃** 버튼 오른쪽에 로그인한 팀과 계정이 표시됩니다. 로그아웃하면 로그인 상태와 재생 위치만 지우고, 경보 확인·조치 기록(예시 저장분)은 남겨 둡니다.
- 지금 로그인은 **예시 로그인**입니다. 고른 역할로 들어가며 비밀번호는 확인하지 않습니다.

### 재생 막대 (`js/replay-bar.js`)

- 서버 데이터로 열렸을 때 헤더에 나타나며, **재생/정지**, **속도**(4초/초, 1분/초, 10분/초, 1시간/초, 6시간/초, 기본 1시간/초), **위치 슬라이더**로 시험 구간을 재생합니다.
- 현재 시점은 헤더의 **기준** 시각으로 보여 줍니다. 모델 예측이 10분 간격이므로 10분 경계를 넘을 때만 다시 조회하고, 앞 조회가 끝나지 않았으면 그 틱은 건너뜁니다.
- 서버 연결에 실패하면 막대를 숨기지 않고 재생 버튼을 끈 채 이유를 한 줄로 보여 줍니다.
- 재생 위치·속도는 이 탭의 `sessionStorage`(`wafers.option-2-split.replay`)에 저장됩니다.

### 서버 조회 연결 층 (`js/api-adapter.js`)

- 서버에서 **GET으로 읽기만** 합니다. 예외는 로컬 시험 API(`http://127.0.0.1:8100`)로 열었을 때의 정비 기록 추가(`POST /api/maintenance-logs`) 1건뿐이며, 중계(8001)·운영 서버로는 쓰지 않습니다. PUT·DELETE 함수는 없습니다.
- 받은 값을 화면의 `demo` 객체 모양으로 바꿔 넣으므로, 화면 코드는 예시 데이터와 서버 데이터를 같은 방식으로 그립니다. 이 파일이 없으면 화면은 예시 데이터로 동작합니다.
- 처음에는 장비 목록과 첫 모듈만 받아 화면을 띄우고, 나머지 장비는 뒤에서 4건씩 받아 채웁니다. 일부 항목을 못 받으면 화면 위에 "일부 항목 n건을 불러오지 못했습니다"를 띄우고 나머지는 그대로 보여 줍니다.
- 주소는 파일 위쪽 `DEFAULT_API_BASE` 한 곳만 고칩니다.

| 조회 | 화면에서 쓰는 곳 |
|---|---|
| `GET /health` | 서버 연결 확인 |
| `GET /api/fleet/summary` | 재생 범위, 기준 시각 |
| `GET /api/tools` | 설비 상태판, 현재 위험도, 활성 경보 |
| `GET /api/tools/{id}/predictions` | 24시간 위험 추이, 연속 초과 횟수 계산 |
| `GET /api/alarms/{id}` | 근거 창 기여 요인, 다음 조치 문구 |
| `GET /api/maintenance-logs?tool_id=` | 최근 조치 기록 (서버 저장분) |

```js
// api-adapter.js 위쪽 설정 (여기 한 곳만 고친다)
const DEFAULT_API_BASE = 'http://127.0.0.1:8001';   // 기본값: 이 PC의 읽기 전용 중계
const HEALTH_TIMEOUT_MS = 4000;                     // 서버 연결 확인 대기 시간
const REQUEST_TIMEOUT_MS = 8000;                    // 그 밖의 조회 대기 시간
```

### 위험 추이와 판정 상태

- 6시간·24시간 위험도와 최근 24시간 추이 그래프, 경보 발령 시각을 보여 줍니다. 추이만 있고 현재값이 없어도 그래프를 그립니다.
- **판정 진행 상태:** 위험도 아래에 경보 유지 종료 시각, 또는 기준 연속 초과 횟수(예: 1/2회)를 보여 줍니다. 서버가 연속 횟수를 직접 주지 않아 10분 간격 추이의 마지막 점들로 셉니다. 고압 재가동 규칙(R2·R4)이 걸리면 별도 한 줄로 표시합니다.
- **경보 확인:** 미확인 경보에 **경보 확인** 버튼이 있고, 누르면 확인자(로그인 계정)와 시각(화면 기준 시각)을 보여 줍니다. 지금은 브라우저에 저장합니다.
- **대기** 상태는 서버의 `hold`(30분 이상 비가동, 위험도 판단 보류)입니다. 모듈에 마우스를 올리면 뜻이 표시됩니다.

### 산출 근거 창과 절면도 v3

- 위험도 숫자(**근거 보기**)를 누르면 오른쪽에 산출 근거 창이 열립니다. 기여 요인마다 **▲ 위험 증가 / ▼ 위험 감소** 배지를 붙였습니다. 빨강·초록 색만으로 구분하지 않도록 삼각형과 글자, 왼쪽 색 띠를 함께 씁니다.
- 기여 요인이 없으면 버튼에 **근거 보기 · 요인 없음**이 미리 표시됩니다.
- 절면도는 `dashboard/assets/ion-mill-v3.html`을 **근거 창 모드**(`?embed=1&view=alarm&part=…&desc=…`)로 불러옵니다. 이 모드에서는 머리말·도구 막대를 숨기고, 추정 점검 부품을 강조합니다. 넓은 화면에서는 근거 창 옆에, 좁은 화면에서는 **절면도 보기** 접이식 안에 표시됩니다.

### 모델 정보·성능 (발표 자료 수치)

헤더의 **모델** 버튼으로 엽니다. 서버에 모델·성능 API가 없어서 **발표 자료(최종 모델) 값을 고정**으로 넣었습니다. 기준값 퍼센트와 모델 버전만 서버 값을 씁니다.

| 지표 | 값 | 근거 |
|---|---|---|
| 고장 포착률 | 70.3% | 123 / 175건 |
| 출동 적중률 | 44.3% | 191 / 431건 |
| 헛경보 | 장비당 주 1.07회 | 목표 주 1.5회 이하 |
| 선행 시간 (중앙값) | 11.75시간 | |
| F2 점수 | 0.629 | 무작위 0.099 · 기존 연구 LSTM 0.374 |

- 시험 구간 70~100%, 20대, 약 4.5개월, 관측 고장 175건(사건·출동 단위 집계) 기준입니다.
- 발표 자료에 6시간·24시간을 나눈 값과 신뢰구간이 없어 **통합 값 하나**만 보여 줍니다. 예전의 **전체 / 최근 30일** 전환과 95% 범위 막대는 뺐습니다.
- 학습 구성에는 모델 구조(LightGBM·XGBoost·CatBoost × 3폴드), 결합 방식, 판정 기준값, 헛경보 예산, 데이터 분할, 18개 피처 구성을 적었습니다.

### 다음 조치 카드 (작업 지시·결재)

- 작업 지시 1건을 조치 기록(`maintenance_records`) 1건에 얹어 `maint_status`로 관리하는 구조입니다.
- 역할은 **로그인으로 정해지며**, 카드에는 "내 차례"(로그인 역할이 지금 처리할 작업)와 역할에 맞는 버튼만 보입니다.
- **예시 모드(`?api=off`) 전용**입니다. 서버에는 작업지시 API가 없어 서버 모드에서는 "작업지시는 서버 연동 전입니다 · 예시 화면(?api=off)에서 확인"이 표시됩니다.

| `maint_status` | 화면 이름 | 다음 처리 | 버튼 (역할) |
|---|---|---|---|
| `ordered` | 지시됨 | 설비팀 결재 요청 | 결재 요청 (설비) |
| `approval_pending` | 결재 대기 | 운영팀 승인 검토 | 승인 · 반려 (운영) |
| `rejected` | 반려 | 설비팀 재요청 | 결재 재요청 (설비) |
| `approved` | 승인 · 정비 예정 | 설비팀 정비 완료 처리 | 정비 완료 (설비) |
| `completed` | 정비 완료 | 운영팀 가동 복귀 확인 | 가동 복귀 확인 (운영) |
| `returned` | 가동 복귀 | 처리 완료 | — |

버튼을 누르면 서버에 보낼 요청 JSON을 화면에 보여 줍니다. 연동 때는 같은 JSON을 작업 상태 변경 API로 보내면 됩니다.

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

- `expected_status`는 화면에서 본 상태입니다. DB 상태가 다르면(다른 사람이 먼저 처리) 서버가 거절해 덮어쓰기를 막습니다.
- 작성자(`operator_id`)와 처리 시각은 서버가 로그인 정보로 채우므로 보내지 않습니다. 날짜·시간에는 KST(`+09:00`)를 붙입니다.

### 최근 조치 기록

- 서버의 정비 기록, 추이 구간의 경보, 활성 경보를 함께 보여 줍니다. **처리 상태**(진행 중·보류·완료), **작성자**, **연결 경보**를 표시하고 **전체 / 진행 중·보류 / 경보 관련** 필터로 거릅니다.
- 새 기록은 처리 상태와 관련 경보 연결을 함께 입력합니다. 지금은 **이 브라우저에 저장**(`localStorage`의 `wafers.option-2-split.maintenance-log.<모듈>.*`)되며, 브라우저 저장분만 삭제할 수 있습니다. 삭제 후 10초 동안 **되돌리기**가 보입니다.
- 서버 모드에서는 기록 시각을 실제 지금이 아닌 **화면 기준 시각(재생 시점)**으로 남깁니다. 재생 시점 이후의 기록은 숨기고 "재생 시점 이후 기록 n건은 숨겼습니다"로 알려 줍니다.

### 꺼 둔 카드 (주석 처리)

| 카드 | 꺼 둔 이유 | 다시 켜는 조건과 방법 |
|---|---|---|
| 센서 원본 추이 | 서버에 센서 조회 API가 없음 | 센서(`logs` 10분 평균) API가 생기면 세 곳의 주석을 풉니다. ① HTML의 `[주석 처리 · 센서 API 대기]` section ② `showModule()` 안 `renderSensor(module);` ③ `drawChart()` 안 `drawSensorChart();`와 맨 아래 `ResizeObserver(drawSensorChart)`. 값은 `sensorSeries()`에서 넣습니다 |
| 현황 요약 (전체·감시·확인 필요·활성 경보) | 상태판 필터와 내용이 겹침 | 필요해지면 HTML의 `overview-summary` 주석과 스크립트 끝의 `renderOverview();` 주석을 함께 풉니다 |

```js
// 센서 카드를 다시 켤 때 함께 고칠 곳 (dashboard/index.html)
// renderSensor(module);   // showModule() 안: 주석 해제
// drawSensorChart();      // drawChart() 안: 주석 해제
// aria-controls 에 'sensor' 를 'trend' 뒤에 다시 넣는다
```

## 점검 후 수정사항 (12월 7일)

화면 점검에서 나온 문제를 우선순위별로 고쳤습니다.

**높음**
- 로그인 없이 현황 주소로 들어오면 로그인 화면으로 보냄. 로그아웃 후 뒤로 가기로 화면이 다시 보이던 문제 수정.
- 서버 모드에서 경보 확인·조치 기록·결재 시각을 화면 기준 시각으로 기록. 서버 시각(예: 2000년)과 실제 날짜가 달라 기록이 목록 맨 위로 가고 차트에 표시되지 않던 문제 수정.
- 서버 모드에서 예시 작업지시가 서버 데이터에 섞여 보이던 문제 수정.

**중간·낮음**
- 재생 시점 이후의 조치 기록 숨김과 건수 안내.
- 조치 기록 삭제 후 10초 되돌리기.
- 재생 중 다시 그려도, 필터에서 빠진 모듈이라도 보던 모듈은 유지.
- 근거 요인이 없으면 버튼에 미리 표시. 현재값이 없어도 추이가 있으면 그래프 표시.
- 대기 상태 뜻을 마우스 올림 설명으로 표시.
- 좁은 화면에서 헤더 상태 줄을 한 줄로 줄임(모델 버전은 모델 창에서 확인).
- 근거 창의 위험 증가·감소 표시 대비 강화.

## 백업 파일

수정 전 파일은 같은 폴더의 `_backup/`에 `<파일>.before-<작업>-<날짜>` 이름으로 남깁니다. 루트 `.gitignore`에 아래 규칙이 있어 **GitHub에 올라가지 않습니다.**

```gitignore
# 작업 중 생성하는 백업 파일 (GitHub에 올리지 않음)
_backup/
*.bak
*.backup
*.old
```

## 사용자가 해야 할 확인

- [ ] `start_board.bat`으로 중계를 먼저 켠 뒤 로그인 화면을 엽니다. 중계 없이 열면 예시 데이터로 열립니다.
- [ ] 코드를 받은 뒤에는 **Ctrl + F5**로 새로 고침합니다.
- [ ] 브라우저에서 `http://127.0.0.1:8001/health`가 열리면 중계와 메인 서버가 모두 정상입니다. `502`이면 중계는 켜졌지만 메인 서버에 닿지 못한 것입니다.
- [ ] 로그인하지 않고 `dashboard/index.html`을 열면 로그인 화면으로 돌아가는지 확인합니다.
- [ ] 재생 막대에서 재생·정지·속도·슬라이더를 바꿔 기준 시각과 상태판이 바뀌는지 확인합니다.
- [ ] 위험도의 **근거 보기**에서 위험 증가·감소 배지와 절면도 강조를 확인합니다.
- [ ] 헤더 **모델** 창의 수치가 발표 자료와 같은지 확인합니다.
- [ ] `?api=off`를 붙여 열고, 운영·설비 계정으로 번갈아 로그인해 결재 단계별 버튼과 요청 JSON을 확인합니다.
- [ ] 로그아웃 후 로그인 화면에 안내가 뜨고, 뒤로 가기로 현황이 다시 보이지 않는지 확인합니다.

## 알려진 한계와 DB팀 의존 항목

| 항목 | 지금 | DB팀 작업 후 |
|---|---|---|
| 로그인 | 예시 로그인. 역할만 고르고 비밀번호 확인 없음 (`sessionStorage`) | 인증 API로 계정·비밀번호 확인, 사용자 이름(`users.name`) 사용 |
| 저장 (경보 확인·조치 기록) | 이 브라우저의 `localStorage`에만 저장. 다른 PC·브라우저와 공유되지 않음 | 경보 확인(`alarms.ack_by`, `ack_at`)과 조치 기록 생성·삭제 API |
| 작업지시·결재 | 예시 모드(`?api=off`)에서만 동작, 요청 JSON 표시까지 | 작업 상태 변경 API (`maintenance_records.maint_status`) |
| 센서 원본 추이 | 카드 꺼 둠 | 센서(`logs` 10분 평균) 조회 API |
| 모델 정보·성능 | 발표 자료 값 고정. 6시간·24시간 분리 값과 신뢰구간 없음 | `models`, `evaluation_metrics` 조회 API |
| 연속 초과 횟수 | 추이에서 화면이 직접 계산 | `alarm_states` 조회 API |
| CORS | 이 PC의 읽기 전용 중계로 우회 | 메인 서버가 CORS를 허용하면 중계 없이 `DEFAULT_API_BASE`를 메인 서버 주소로 변경 |

## 2안 수정 위치

| 고치려는 것 | 파일과 검색할 위치 |
|---|---|
| API 주소, 대기 시간 | [api-adapter.js](dashboard/js/api-adapter.js)의 `DEFAULT_API_BASE` |
| 서버 값 → 화면 값 변환 | api-adapter.js의 `toModule()`, `toHistory()`, `toFactors()`, `STATUS_MAP` |
| 재생 속도 단계 | [replay-bar.js](dashboard/js/replay-bar.js)의 `SPEEDS`, `DEFAULT_SPEED` |
| 중계 포트·메인 서버·허용 경로 | [readonly_proxy.py](proxy/readonly_proxy.py)의 `DEFAULT_PORT`, `DEFAULT_UPSTREAM`, `ALLOWED_PREFIXES` |
| 로그인 화면·역할 | [login.html](dashboard/login.html)의 `signIn()` |
| 로그인 확인·로그아웃 | [index.html](dashboard/index.html)의 `[로그인 확인]`, `===== 예시 로그인 상태와 로그아웃` |
| 예시 데이터 | index.html의 `const demo =`, `demoFactors` |
| 모델 정보·성능 수치 | index.html의 `metricDefs`, `demoMetrics`, `demo.model` |
| 경보 확인 | `===== 경보 확인`, `renderAlarmAck()`, `setAlarmAck()` |
| 판정 진행 상태 | `===== 판정 진행 상태`, `renderReadingState()` |
| 근거 창·위험 증가/감소 배지 | `openEvidence()`, `위험 증가`, [evidence-cutaway.js](dashboard/js/evidence-cutaway.js) |
| 작업 지시·결재 | `workOrderStatuses`, `workPreviewActions`, `renderWorkScenario()`, `showWorkPreviewRequest()` |
| 조치 기록 | `===== 조치 기록 보강`, `renderHistory()`, `submitHistory()`, `deleteHistory()` |
| 센서 카드·현황 요약 (꺼 둠) | `[주석 처리 · 센서 API 대기]`, `===== 현황 요약` |

## 실행 대시보드 (기존 `legacy/`)

### 실행

기본 데이터 소스는 `wafers-core` API(`http://127.0.0.1:8000`)입니다. Core의 DB·API를 먼저 실행한 다음 아래 명령을 실행합니다. 데이터 적재는 [실데이터 연동 인수인계](docs/HANDOVER.md)를 참고하세요.

```powershell
cd legacy
python -m pip install -r requirements.txt
python preview.py                 # 이 PC에서만 접속
python preview.py --host 0.0.0.0  # 같은 네트워크의 다른 PC에서도 접속
```

[로그인](http://127.0.0.1:8774/login)에서 **운영으로 로그인**, **설비로 로그인**, **관리자로 로그인**을 선택하거나 실행 터미널에 표시된 계정으로 로그인합니다.
비밀번호는 실행 시 생성됩니다. 고정하려면 실행 전에 환경 변수
`WAFERS_DEMO_OPERATIONS_PASSWORD`, `WAFERS_DEMO_MAINTENANCE_PASSWORD`, `WAFERS_DEMO_ADMIN_PASSWORD`를 설정합니다.

| 설정 | 역할 |
|---|---|
| `WAFERS_CORE_API` | 실데이터 제공 Core API 주소 |
| `WAFERS_DATA_SOURCE=demo` | 장비 배치도와 작업지시에 데모 데이터 사용 |
| `WAFERS_WORKSPACE_DB` | 데모 작업지시 SQLite 경로. 기본은 `legacy/.local/work-orders.sqlite3` |

### 기능별 수정 위치

| 고치려는 것 | 열 파일과 검색할 위치 |
|---|---|
| 실행 포트·기본 주소·데이터 경로 | [config.py](legacy/src/config.py)의 `DEFAULT_PORT`, `DEFAULT_CORE_API`, `DEMO_FLEET_PATH` |
| 로그인 화면과 DB 연결 표시 | [login.html](legacy/app/web/login.html), [login.js](legacy/app/web/assets/login.js)의 `refreshStatus()` |
| 로그인 세션·계정 권한 | [dashboard_server.py](legacy/app/dashboard_server.py)의 `current_account()`, `sign_in()`, `private_page()` |
| 배치도·위험도 그래프 | [dashboard.js](legacy/app/web/assets/dashboard.js)의 `renderFloor()`, `select()`, `renderTrend()` |
| 경보 상세·절개도 강조 | dashboard.js의 `renderAlarmCard()`, `updateCutaway()`, [lab-fleet.js](legacy/app/web/assets/lab-fleet.js)의 `SUBSYSTEM_PART`, [ion-mill.html](legacy/app/web/ion-mill.html) |
| 데이터 재생과 배속 | [replay.js](legacy/app/web/assets/replay.js)의 `mount()` |
| 정비 기록 | [maintenance-log.js](legacy/app/web/assets/maintenance-log.js)의 `mount()`, dashboard_server.py의 **정비 기록** 구분선 |
| 작업지시·결재 | [workspace.js](legacy/app/web/assets/workspace.js)의 `showWork()`, `workForm()`, [demo_work_orders.py](legacy/app/demo_work_orders.py)의 `TRANSITIONS` |
| 별도 설비팀 화면 | [maintenance.html](legacy/app/web/maintenance.html), [maintenance.js](legacy/app/web/assets/maintenance.js) |
| 색상 테마와 도움말 | [theme.css](legacy/app/web/assets/theme.css), 도움말(미사용 보관, [equipment-layout.html](legacy/unused/equipment-layout.html)) |
| Core 요청·DB팀 명세 | [core_client.py](legacy/src/core_client.py), [대시보드·DB CRUD 명세](docs/대시보드·DB%20CRUD%20명세.md), [API 계약 JSON](docs/api/dashboard-data-contract.json) |

### 실패 지점 찾기

| 화면 증상 | 먼저 확인할 곳 |
|---|---|
| 2안에서 "중계를 먼저 실행하세요" | `start_board.bat` 실행, `http://127.0.0.1:8001/health` 응답 |
| 2안에서 고친 내용이 안 보임 | **Ctrl + F5** |
| 2안 절면도가 비어 있음 | `dashboard/assets/ion-mill-v3.html`이 있는지, `js/evidence-cutaway.js`의 `./assets/ion-mill-v3.html` 경로 |
| 2안의 예시 경보 확인·조치 기록을 지우고 싶음 | F12 → **애플리케이션 → 로컬 저장소**에서 `wafers.option-2-split.`로 시작하는 항목 삭제 |
| 실행 대시보드에서 색상이나 버튼이 빠짐 | F12 → **네트워크**에서 `/assets/` CSS·JS 요청 |
| 실행 대시보드 로그인 화면에서 DB 연결 확인 불가 | [DB 연결 응답](http://127.0.0.1:8774/api/db-status), `WAFERS_CORE_API` 설정 |
| 그래프나 정비 기록 요청이 `401` / `502` | `401`은 로그인 후 같은 주소·포트로 다시 조회. `502`는 Core API 주소와 Core 서버 로그 확인 |

## 경량 MLOps 연동 (프로토타입)
- 기존 실행 화면은 `legacy/app/web/assets/ops-mlops.js`·`legacy/app/web/assets/ops-mlops.css`와 인증 중계인 `legacy/app/dashboard_server.py`를 사용합니다.
- 2안 분리형은 `dashboard/js/mlops-panel.js`·`dashboard/css/mlops-panel.css`를 연결합니다. 화면 HTML에는 연결 2줄만 추가합니다.
- `:8001` 중계는 GET 조회만 허용합니다. 전환·1클릭 롤백은 로그인한 제어 서버 `:8774`와 같은 출처에서 확인 후 실행합니다. 다른 출처의 API는 조회 전용입니다.
- API가 꺼져 있으면 **미연결 · 오프라인 기준선** 한 버전만 표시합니다. 측정하지 못한 운영 지표는 `—`이며 전환·롤백은 잠깁니다. 실패한 요청을 성공으로 표시하지 않습니다.
- Core는 `MLOPS_CONTROL_ENABLED=1`을 명시해야 쓰기를 허용합니다. `MLOPS_CONTROL_TOKEN`을 사용하면 제어 서버에도 같은 값을 설정합니다. `legacy/app/mlops_proxy.py`가 비밀 토큰을 서버 사이에서만 전달합니다.
- 인증 중계는 기존 세션의 `X-Workflow-Token`을 검증하며, Origin이 없으면 같은 출처 Referer가 필요합니다. 외부 프록시의 `X-Forwarded-Proto`·`X-Forwarded-Host`도 주소 비교에 반영합니다.
- 현재 입력 검사·운영 지표 조회·게이트 검증·파일 레지스트리 전환/롤백을 구현했습니다. PostgreSQL 실쓰기·상시 추론 워커 연결은 별도 확장입니다.
- 단일 CPU 서버(Docker) · 외부 유료 도구 무의존의 교육용 경량 프로토타입입니다. 시연은 사전 녹화 영상으로 제공하며, 고정 오프라인 성적과 운영 재생 성적을 구분합니다.

- 읽기 전용 조회 중계는 `proxy/readonly_proxy.py`, 기본 화면은 `dashboard/index.html`, 인증 실행 진입점은 `legacy/preview.py`입니다.
