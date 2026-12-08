@echo off
chcp 65001 >nul
cd /d "%~dp0"

git add -A

set /p msg=Commit message (press Enter for default): 
if "%msg%"=="" set msg=update

git commit -m "%msg%"
git push origin main

if %errorlevel%==0 (
  echo Push success!
) else (
  echo Push failed. Try: git pull origin main --rebase
)

pause