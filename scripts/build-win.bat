@echo off
setlocal EnableExtensions

REM ============================================================================
REM  RJSP BIR - Automated Windows Desktop Build Kit
REM  Made by: RJSP (Rodney Jan S. Parian)
REM
REM  Builds the standalone Windows installer in release\
REM  Uses pure ASCII and flat label flow so cmd.exe never crashes on parse.
REM ============================================================================

title RJSP BIR - Windows Installer Build Kit
color 0A

set "ROOT_DIR=%~dp0.."
pushd "%ROOT_DIR%" >nul
if errorlevel 1 (
    echo [ERROR] Could not access project root directory: "%ROOT_DIR%"
    goto :fail
)

echo.
echo ============================================================================
echo   RJSP BIR - Windows Desktop Installer Build Kit
echo   Made by: RJSP (Rodney Jan S. Parian)
echo ============================================================================
echo.
echo Project folder: "%CD%"
echo.

REM ----------------------------------------------------------------------------
REM Step 1: Locate or auto-download portable Node.js 22+ runtime
REM ----------------------------------------------------------------------------
set "NODE_VERSION=v22.14.0"
set "PORTABLE_NODE_DIR=%CD%\runtime\node"
set "NODE_MAJOR=0"

if exist "%PORTABLE_NODE_DIR%\node.exe" (
    set "PATH=%PORTABLE_NODE_DIR%;%PATH%"
    echo [1/6] Using bundled portable Node.js runtime.
    goto :verify_node
)

where node >nul 2>&1
if errorlevel 1 goto :download_node

set "RAW_NODE_VER="
for /f "delims=" %%v in ('node -v 2^>nul') do set "RAW_NODE_VER=%%v"
if not defined RAW_NODE_VER goto :download_node

set "CLEAN_VER=%RAW_NODE_VER:v=%"
for /f "tokens=1 delims=." %%m in ("%CLEAN_VER%") do set "NODE_MAJOR=%%m"
echo [1/6] Found system Node.js %RAW_NODE_VER% [major %NODE_MAJOR%].

if %NODE_MAJOR% GEQ 22 goto :verify_node
echo [WARN] Node.js 22 or newer is required for built-in SQLite support.

:download_node
echo [1/6] Downloading portable Node.js %NODE_VERSION% for Windows x64...
set "RUNTIME_DIR=%CD%\runtime"
if not exist "%RUNTIME_DIR%" mkdir "%RUNTIME_DIR%"
set "NODE_ZIP=%RUNTIME_DIR%\node-%NODE_VERSION%-win-x64.zip"
set "NODE_URL=https://nodejs.org/dist/%NODE_VERSION%/node-%NODE_VERSION%-win-x64.zip"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri $env:NODE_URL -OutFile $env:NODE_ZIP"
if errorlevel 1 (
    echo [ERROR] Failed to download portable Node.js from %NODE_URL%.
    echo         Check your internet connection or install Node.js 22+ manually.
    goto :fail
)

echo       Extracting portable Node.js runtime...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; Expand-Archive -Path $env:NODE_ZIP -DestinationPath $env:RUNTIME_DIR -Force"
if errorlevel 1 (
    echo [ERROR] Failed to extract portable Node.js archive.
    goto :fail
)

if exist "%PORTABLE_NODE_DIR%" rmdir /s /q "%PORTABLE_NODE_DIR%"
move "%CD%\runtime\node-%NODE_VERSION%-win-x64" "%PORTABLE_NODE_DIR%" >nul
if errorlevel 1 (
    echo [ERROR] Failed to move extracted Node.js folder into runtime\node.
    goto :fail
)
del /f /q "%NODE_ZIP%" >nul 2>&1
set "PATH=%PORTABLE_NODE_DIR%;%PATH%"

:verify_node
set "ACTIVE_NODE_VER="
for /f "delims=" %%v in ('node -v 2^>nul') do set "ACTIVE_NODE_VER=%%v"
if not defined ACTIVE_NODE_VER (
    echo [ERROR] Node.js executable could not be started.
    goto :fail
)
echo       Active Node.js: %ACTIVE_NODE_VER%
echo.

REM ----------------------------------------------------------------------------
REM Step 2: Verify required source files and embedded Windows icon assets
REM ----------------------------------------------------------------------------
echo [2/6] Verifying project files and application icons...
if not exist "package.json" (
    echo [ERROR] Missing package.json. Make sure the full zip was extracted.
    goto :fail
)
if not exist "electron-builder.yml" (
    echo [ERROR] Missing electron-builder.yml.
    goto :fail
)
if not exist "server.ts" (
    echo [ERROR] Missing server.ts.
    goto :fail
)
if not exist "electron\main.cjs" (
    echo [ERROR] Missing electron\main.cjs.
    goto :fail
)
if not exist "electron\preload.cjs" (
    echo [ERROR] Missing electron\preload.cjs.
    goto :fail
)
if not exist "electron\installer.nsh" (
    echo [ERROR] Missing electron\installer.nsh.
    goto :fail
)
if not exist "build\icon.ico" (
    if exist "public\favicon.ico" (
        echo       Restoring build\icon.ico from public\favicon.ico...
        if not exist "build\icons" mkdir "build\icons"
        copy /Y "public\favicon.ico" "build\icon.ico" >nul
        if exist "public\icon-32.png" copy /Y "public\icon-32.png" "build\icons\icon-32.png" >nul
        if exist "public\icon-128.png" copy /Y "public\icon-128.png" "build\icons\icon-128.png" >nul
        if exist "public\icon-256.png" copy /Y "public\icon-256.png" "build\icons\icon-256.png" >nul
    )
)
if not exist "build\icon.ico" (
    echo [ERROR] Missing build\icon.ico and fallback public\favicon.ico.
    goto :fail
)
echo       All required project files and build\icon.ico verified.
echo.

REM ----------------------------------------------------------------------------
REM Step 3: Install runtime dependencies and Electron + NSIS packaging tools
REM ----------------------------------------------------------------------------
echo [3/6] Installing application dependencies...
call npm install --no-audit --no-fund
if errorlevel 1 (
    echo [ERROR] npm install failed. Review the error output above.
    goto :fail
)

echo       Checking Electron and electron-builder packaging tools...
if exist "node_modules\electron\dist\electron.exe" goto :electron_ready

call npm install --save-dev --no-audit --no-fund "electron@36" "electron-builder@26"
if errorlevel 1 (
    echo [ERROR] Failed to install Electron and electron-builder.
    goto :fail
)

:electron_ready
echo       Electron runtime and builder ready.
echo.

REM ----------------------------------------------------------------------------
REM Step 4: Run automated unit tests
REM ----------------------------------------------------------------------------
echo [4/6] Running core logic and eBIRForms XML parser tests...
call npm test
if errorlevel 1 (
    echo [ERROR] Unit tests failed. Installer build aborted.
    goto :fail
)
echo.

REM ----------------------------------------------------------------------------
REM Step 5: Build shared production frontend UI
REM ----------------------------------------------------------------------------
echo [5/6] Building production React + Tailwind UI and backend bundle...
call npm run build
if errorlevel 1 (
    echo [ERROR] Production build failed.
    goto :fail
)
if not exist "dist\index.html" (
    echo [ERROR] Build output missing: dist\index.html
    goto :fail
)
if not exist "dist-server\server.mjs" (
    echo [ERROR] Build output missing: dist-server\server.mjs
    goto :fail
)
echo.

REM ----------------------------------------------------------------------------
REM Step 6: Package standalone Windows NSIS Installer
REM ----------------------------------------------------------------------------
echo [6/6] Compiling standalone Windows Installer...
if not exist "release" mkdir "release"
call npx electron-builder --win nsis --config electron-builder.yml
if errorlevel 1 (
    echo [ERROR] electron-builder failed to generate the Windows installer.
    goto :fail
)

echo.
echo ============================================================================
echo   BUILD COMPLETE!
echo   Your standalone Windows installer is ready inside:
echo     "%CD%\release\"
echo.
echo   All Electron DLLs, Node runtime, SQLite engine, fonts, and icons are
echo   packaged inside the installer with no external dependencies required.
echo ============================================================================
echo.

if exist "release" explorer "release"
popd >nul
pause
exit /b 0

:fail
echo.
echo ============================================================================
echo   BUILD FAILED - See the error message above.
echo ============================================================================
echo.
popd >nul 2>&1
pause
exit /b 1
