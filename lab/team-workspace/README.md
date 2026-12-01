# WAFERS 팀별 업무 대시보드

냉각 손실 조기경보 모델의 테스트 구간 결과를 운영팀·정비팀 화면으로 보여줍니다.
데이터는 `wafers-core` API(기본 `http://127.0.0.1:8000`)에서 읽으므로 **core의 DB·API를 먼저 띄워야 합니다.**
설치·데이터 적재·화면 구성·남은 일은 [HANDOVER.md](HANDOVER.md)를 참고하세요.

```powershell
python -m pip install -r requirements.txt
python preview.py                 # 이 PC에서만
python preview.py --host 0.0.0.0  # 같은 네트워크에서 접속
```

[로그인](http://127.0.0.1:8774/login)은 터미널에 표시되는 계정을 사용합니다.
운영팀 ID는 `asdf`, 설비·정비팀 ID는 `lab-maintenance`입니다.
비밀번호는 실행 시 생성됩니다. 고정하려면 실행 전에 환경 변수
`WAFERS_DEMO_OPERATIONS_PASSWORD`와 `WAFERS_DEMO_MAINTENANCE_PASSWORD`를 설정합니다.

- **상단 재생 막대**로 테스트 구간(각 장비 70~100%)을 시간 순서대로 재생합니다. 메뉴를 옮겨도 재생이 이어집니다.
- **현황**은 설비 상태·위험도 추이·결재 현황을 표시합니다.
- **설비**는 장비 배치도, 위험도 차트, 알람 카드(원인 부위·권장 점검)를 표시합니다. 절개도는 정비 계정에서 엽니다.
- **정비 업무**에서 정비 담당자는 결재 요청과 작업 완료를, 운영 계정은 승인·반려와 가동 복귀를 기록합니다. 기록은 메인 DB(`work_orders`)에 저장됩니다.

환경 변수 `WAFERS_CORE_API`로 core API 주소를 바꿀 수 있고, `WAFERS_DATA_SOURCE=demo`이면 예전 데모 데이터(`demo_fleet.json`)로 실행됩니다.
