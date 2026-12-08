@echo off
REM 2안 대시보드 시작: 읽기 전용 중계를 켜고(이미 켜져 있으면 그대로) 로그인 화면을 연다.
REM 컴퓨터를 켤 때마다 이 파일만 더블클릭하면 된다. 중계 중지: "WAFERS 중계" 창에서 Ctrl + C 또는 창 닫기.
chcp 65001 >nul
cd /d "%~dp0"

REM 1) 중계가 이미 켜져 있는지 확인 (응답이 오면 켜져 있음. 502여도 중계 자체는 켜진 것)
curl -s -o nul -m 2 http://127.0.0.1:8001/health
if %errorlevel%==0 (
  echo 중계가 이미 실행 중입니다.
) else (
  REM 2) 새 창에서 중계 실행 (이 창을 닫아도 중계는 계속 돈다)
  echo 읽기 전용 중계를 시작합니다...
  start "WAFERS 중계" cmd /k python readonly_proxy.py
  REM 중계가 뜰 때까지 잠깐 기다림
  timeout /t 2 /nobreak >nul
)

REM 3) 2안 로그인 화면 열기 (기본 브라우저)
start "" "%~dp0..\..\BOARD_EX\option-2-login.html"
echo 2안 화면을 열었습니다. 이 창은 닫아도 됩니다.
timeout /t 3 >nul
