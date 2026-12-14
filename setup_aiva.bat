@echo off
where python >nul 2>nul
if %errorlevel%==0 (
  python "%~dp0setup_aiva.py" %*
  exit /b %errorlevel%
)
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 "%~dp0setup_aiva.py" %*
  exit /b %errorlevel%
)
echo Error: Python 3 is required.
exit /b 1
