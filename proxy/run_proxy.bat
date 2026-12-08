@echo off
REM 읽기 전용 중계 실행 (GET만 전달). 중지: 이 창에서 Ctrl + C 또는 창 닫기
chcp 65001 >nul
cd /d "%~dp0"
python readonly_proxy.py %*
pause
