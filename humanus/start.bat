@echo off
REM Start Humanus on Windows and open it in your browser.
cd /d "%~dp0"
set PORT=%1
if "%PORT%"=="" set PORT=8000
start "" http://localhost:%PORT%
python server.py --port %PORT%
