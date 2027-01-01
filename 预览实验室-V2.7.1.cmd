@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 -B scripts\preview.py
  if not errorlevel 1 exit /b 0
)
if exist "%LocalAppData%\Programs\Python\Python314\python.exe" (
  "%LocalAppData%\Programs\Python\Python314\python.exe" -B scripts\preview.py
) else (
  python -B scripts\preview.py
)
if errorlevel 1 pause
