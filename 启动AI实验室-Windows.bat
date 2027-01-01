@echo off
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 scripts\start-ai-lab.py
) else (
  python scripts\start-ai-lab.py
)
pause
