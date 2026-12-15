@echo off
cd /d "%~dp0"
call npm ci || goto end
call npm run dev -- --open
:end
pause
