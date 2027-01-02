@echo off
title Journey to the Center of Arcanum (1935 High-Steam CRPG Sequel)
setlocal
cd /d "%~dp0journey-to-center-of-arcanum"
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
echo Python 3 is required to launch Journey to the Center of Arcanum locally.
pause
exit /b 1
:done
