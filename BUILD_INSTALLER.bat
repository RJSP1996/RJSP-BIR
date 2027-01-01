@echo off
setlocal
REM RJSP BIR — One-Click Windows Installer Builder
REM Made by: RJSP (Rodney Jan S. Parian)
call "%~dp0scripts\build-win.bat" %*
exit /b %ERRORLEVEL%
