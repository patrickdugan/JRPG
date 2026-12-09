@echo off
setlocal
cd /d "%~dp0game"
where python >nul 2>nul
if not errorlevel 1 (
  python tools\launch-opening-playtest.py %*
  goto :done
)
where py >nul 2>nul
if not errorlevel 1 (
  py -3 tools\launch-opening-playtest.py %*
  goto :done
)
echo Python 3 is required to run the opening playtest launcher.
echo Install Python 3 from https://www.python.org/downloads/ (enable "Add python.exe to PATH"), then run PLAYTEST_OPENING.cmd again.
pause
exit /b 1

:done
if errorlevel 1 pause
