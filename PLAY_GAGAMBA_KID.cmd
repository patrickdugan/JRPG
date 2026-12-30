@echo off
setlocal
cd /d "%~dp0gagamba-kid"
where python >nul 2>nul
if not errorlevel 1 (
  python launch.py %*
  goto :done
)
where py >nul 2>nul
if not errorlevel 1 (
  py -3 launch.py %*
  goto :done
)
echo Python 3 is required to launch Gagamba Kid: Kalye Skyline locally.
pause
exit /b 1
:done
