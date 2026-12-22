@echo off
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" -B server.py --open
) else (
  py -3.11 -B server.py --open
)
if errorlevel 1 pause

