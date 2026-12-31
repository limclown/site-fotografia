@echo off
cd /d "%~dp0"
set "TEMP=%CD%\.local"
set "TMP=%TEMP%"
node dev.js --open
pause
