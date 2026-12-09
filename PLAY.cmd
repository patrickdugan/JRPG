@echo off
setlocal
cd /d "%~dp0game"
where python >nul 2>nul
if not errorlevel 1 (
  python tools\launch-game.py %*
  goto :done
)
where py >nul 2>nul
if not errorlevel 1 (
  py -3 tools\launch-game.py %*
  goto :done
)
echo Python 3 is required to launch Bells of the Black Chrysanthemum.
echo Install Python 3 from https://www.python.org/downloads/ (enable "Add python.exe to PATH"), then run PLAY.cmd again.
pause
exit /b 1

:done
if errorlevel 1 pause
