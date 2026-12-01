# WAFERS 팀별 업무 미리보기

이 디렉터리에서 Python 환경의 의존성을 설치하고 로컬 미리보기를 실행합니다.

```powershell
python -m pip install -r requirements.txt
python preview.py
```

[공용 로그인](http://127.0.0.1:8774/login)에서 터미널에 표시되는 계정을 사용합니다.
운영팀 ID는 `asdf`, 설비·정비팀 ID는 `qwer`입니다.
비밀번호는 실행 시 생성됩니다. 로컬에서 값을 지정하려면 실행 전에 환경 변수
`WAFERS_DEMO_OPERATIONS_PASSWORD`와 `WAFERS_DEMO_MAINTENANCE_PASSWORD`를 설정합니다.

시연할 때는 `python preview.py --demo-login`으로 실행한 뒤 공용 로그인 화면에서
**운영팀으로 입장** 또는 **설비·정비팀으로 입장**을 누릅니다. 다른 역할은 로그아웃 후 선택합니다.

- **현황**은 역할별 데모 지표와 처리할 요청을 표시합니다.
- **설비**는 기존 배치도와 센서 추이를 사용합니다. 절개도는 설비·정비 계정에서 엽니다.
- **정비 업무**에서 정비 담당자는 결재 요청과 작업 완료를 기록하고, 운영 계정은 승인·반려와 가동 복귀를 확인합니다.

설비 데이터는 `role-preview`의 `demo_fleet.json` 사본입니다.
`04M02`의 승인 상태, `07M01`의 결재 대기, `09M02`의 검토 필요 상태와 일정은 데모용으로 초기화합니다.
정비 담당은 실험판 정비 계정에 배정합니다.
업무 상태와 이력은 기본적으로 `.local/work-orders.sqlite3`에 저장됩니다.
이 디렉터리는 Git에서 제외되며, 다른 테스트 DB는 `WAFERS_WORKSPACE_DB`에 경로를 지정해 사용합니다.
