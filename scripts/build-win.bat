@echo off
setlocal EnableExtensions EnableDelayedExpansion

REM ============================================================================
REM  RJSP BIR — Automated Windows Desktop Build Kit (.bat)
REM  Made by: RJSP (Rodney Jan S. Parian)
REM
REM  Builds the standalone Windows installer: release\RJSP-BIR-Setup-<ver>.exe
REM  Automatically acquires portable Node.js 22 (if missing), installs all
REM  dependencies including Electron & electron-builder DLLs/runtimes, runs
REM  tests, builds the shared UI bundle, and compiles the NSIS installer.
REM ============================================================================

title RJSP BIR — Windows Installer Build Kit
color 0A

pushd "%~dp0.." >nul
if errorlevel 1 (
    echo [ERROR] Could not access project root directory.
    pause
    exit /b 1
)

echo.
echo ============================================================================
echo   RJSP BIR — Windows Desktop Installer Build Kit
echo   Made by: RJSP (Rodney Jan S. Parian)
echo ============================================================================
echo.

REM ----------------------------------------------------------------------------
REM Step 1: Locate or auto-download Node.js 22+ runtime (for built-in SQLite)
REM ----------------------------------------------------------------------------
set "NODE_VERSION=v22.14.0"
set "PORTABLE_NODE_DIR=%CD%\runtime\node"
set "USE_NODE="

if exist "%PORTABLE_NODE_DIR%\node.exe" (
    set "PATH=%PORTABLE_NODE_DIR%;%PATH%"
    set "USE_NODE=%PORTABLE_NODE_DIR%\node.exe"
    echo [1/6] Using bundled portable Node.js runtime.
    goto :check_node_ver
)

where node >nul 2>&1
if not errorlevel 1 (
    for /f "delims=" %%v in ('node -p "process.versions.node.split('.')[0]"') do set "NODE_MAJOR=%%v"
    if !NODE_MAJOR! GEQ 22 (
        echo [1/6] Using system Node.js (major v!NODE_MAJOR!).
        goto :node_ready
    )
    echo [WARN] System Node.js v!NODE_MAJOR! detected. Node.js 22+ is required for SQLite.
)

echo [1/6] Node.js 22+ not found. Downloading portable Node.js %NODE_VERSION% (win-x64)...
if not exist "%CD%\runtime" mkdir "%CD%\runtime"
set "NODE_ZIP=%CD%\runtime\node-%NODE_VERSION%-win-x64.zip"
set "NODE_URL=https://nodejs.org/dist/%NODE_VERSION%/node-%NODE_VERSION%-win-x64.zip"

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$ProgressPreference='SilentlyContinue'; " ^
    "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; " ^
    "Invoke-WebRequest -Uri '%NODE_URL%' -OutFile '%NODE_ZIP%'"
if errorlevel 1 (
    echo [ERROR] Failed to download portable Node.js from %NODE_URL%.
    echo         Check your internet connection or install Node.js 22+ manually.
    popd
    pause
    exit /b 1
)

echo       Extracting portable Node.js runtime...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$ProgressPreference='SilentlyContinue'; " ^
    "Expand-Archive -Path '%NODE_ZIP%' -DestinationPath '%CD%\runtime' -Force"
if errorlevel 1 (
    echo [ERROR] Failed to extract portable Node.js archive.
    popd
    pause
    exit /b 1
)

if exist "%PORTABLE_NODE_DIR%" rmdir /s /q "%PORTABLE_NODE_DIR%"
move "%CD%\runtime\node-%NODE_VERSION%-win-x64" "%PORTABLE_NODE_DIR%" >nul
del /f /q "%NODE_ZIP%" >nul 2>&1
set "PATH=%PORTABLE_NODE_DIR%;%PATH%"

:check_node_ver
for /f "delims=" %%v in ('node -v') do set "DETECTED_NODE=%%v"
echo       Active Node.js: !DETECTED_NODE!

:node_ready
for /f "delims=" %%v in ('node -v') do echo       Verified Node.js: %%v
echo.

REM ----------------------------------------------------------------------------
REM Step 2: Verify required source files and embedded Windows icon assets
REM ----------------------------------------------------------------------------
echo [2/6] Verifying project files and application icons...
for %%f in (package.json electron-builder.yml server.ts electron\main.cjs electron\preload.cjs build\icon.ico) do (
    if not exist "%%f" (
        echo [ERROR] Required file missing: %%f
        popd
        pause
        exit /b 1
    )
)
echo       All required project files and build\icon.ico verified.
echo.

REM ----------------------------------------------------------------------------
REM Step 3: Install runtime dependencies and Electron + NSIS packaging tools
REM ----------------------------------------------------------------------------
echo [3/6] Installing application dependencies...
call npm install --no-audit --no-fund
if errorlevel 1 (
    echo [ERROR] npm install failed. Review the error above.
    popd
    pause
    exit /b 1
)

echo       Ensuring Electron (with Chromium DLLs) and electron-builder are installed...
if not exist "node_modules\electron\dist\electron.exe" (
    call npm install --save-dev --no-audit --no-fund electron@^36.0.0 electron-builder@^26.0.0
    if errorlevel 1 (
        echo [ERROR] Failed to install Electron / electron-builder.
        popd
        pause
        exit /b 1
    )
) else (
    echo       Electron runtime already cached in node_modules.
)
echo.

REM ----------------------------------------------------------------------------
REM Step 4: Run automated unit tests (RDO list, XML parser, calculations)
REM ----------------------------------------------------------------------------
echo [4/6] Running core logic and eBIRForms XML parser tests...
call npm test
if errorlevel 1 (
    echo [ERROR] Unit tests failed. Installer build aborted.
    popd
    pause
    exit /b 1
)
echo.

REM ----------------------------------------------------------------------------
REM Step 5: Build shared production frontend UI (identical to Web Preview)
REM ----------------------------------------------------------------------------
echo [5/6] Building production React + Tailwind UI bundle...
call npm run build
if errorlevel 1 (
    echo [ERROR] Production frontend build failed.
    popd
    pause
    exit /b 1
)
echo.

REM ----------------------------------------------------------------------------
REM Step 6: Package standalone Windows NSIS Installer (.exe)
REM ----------------------------------------------------------------------------
echo [6/6] Compiling standalone Windows Installer (.exe)...
if not exist "release" mkdir "release"
call npx electron-builder --win nsis --config electron-builder.yml
if errorlevel 1 (
    echo [ERROR] electron-builder failed to generate the Windows installer.
    popd
    pause
    exit /b 1
)

echo.
echo ============================================================================
echo   BUILD COMPLETE!
echo   Your standalone Windows installer (.exe) is ready inside:
echo     %CD%\release\
echo.
echo   All Electron DLLs, Node runtime, SQLite engine, fonts, and icons are
echo   packaged inside the installer with no external dependencies required.
echo ============================================================================
echo.

if exist "release" explorer "release"
popd
pause
exit /b 0
