@echo off
echo Starting backend and frontend dev servers...
start "backend" cmd /k "cd /d %~dp0backend && npm run dev"
start "frontend" cmd /k "cd /d %~dp0frontend && npm run dev"
