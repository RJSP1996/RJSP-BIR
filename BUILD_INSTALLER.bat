@echo off
setlocal
REM RJSP BIR - One-Click Windows Installer Builder
REM Made by: RJSP (Rodney Jan S. Parian)

if not exist "%~dp0scripts\build-win.bat" (
    echo [ERROR] Missing scripts\build-win.bat.
    echo         Extract the ENTIRE zip archive before running BUILD_INSTALLER.bat.
    pause
    exit /b 1
)

call "%~dp0scripts\build-win.bat" %*
set "EXIT_CODE=%ERRORLEVEL%"
if not "%EXIT_CODE%"=="0" (
    echo.
    echo [ERROR] Build exited with code %EXIT_CODE%.
    pause
)
exit /b %EXIT_CODE%
