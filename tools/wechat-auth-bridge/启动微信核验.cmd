@echo off
setlocal
chcp 65001 >nul
set "DEST=%LOCALAPPDATA%\AIToolResearch\WeChatAuthBridge"
set "INSTALLER=%~dp0bridge.py"
where git >nul 2>&1 || (echo 需要本机已有 Git；安装失败，没有修改任何公众号设置。& pause & exit /b 1)
if not exist "%DEST%" mkdir "%DEST%"
if not exist "%DEST%\venv\Scripts\python.exe" (
  where py >nul 2>&1
  if not errorlevel 1 (
    py -3 -m venv "%DEST%\venv"
  ) else (
    python -m venv "%DEST%\venv"
  )
)
if not exist "%DEST%\venv\Scripts\python.exe" (
  echo 缺少独立 Python 3，请在 Codex 本机环境安装后重试。
  pause
  exit /b 1
)
"%DEST%\venv\Scripts\python.exe" -c "import playwright" >nul 2>&1
if errorlevel 1 (
  echo 正在为此独立核验程序安装官方 Playwright 库，不修改系统 Python。
  "%DEST%\venv\Scripts\python.exe" -m pip install --disable-pip-version-check playwright
  if errorlevel 1 (echo Playwright 安装失败。& pause & exit /b 1)
)
"%DEST%\venv\Scripts\python.exe" "%INSTALLER%" --setup
pause
