# RJSP BIR — Automated Windows Desktop Build Kit (PowerShell)
# Made by: RJSP (Rodney Jan S. Parian)

$ErrorActionPreference = "Stop"

Write-Host "==> RJSP BIR Windows Build Kit" -ForegroundColor Green

$root = Split-Path -Parent $PSScriptRoot
Push-Location $root

try {
  # 1. Locate bundled portable Node.js 22 or system Node.js 22+
  $portableNode = Join-Path $root "runtime\node"
  if (Test-Path (Join-Path $portableNode "node.exe")) {
    $env:PATH = "$portableNode;$env:PATH"
  }

  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
  $needPortable = $true
  if ($nodeCmd) {
    $nodeVersion = & node -v
    Write-Host "Detected Node.js: $nodeVersion"
    if ($nodeVersion -match "^v(2[2-9]|[3-9]\d)\.") {
      $needPortable = $false
    }
  }

  if ($needPortable) {
    $targetVer = "v22.14.0"
    $runtimeDir = Join-Path $root "runtime"
    New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
    $zipPath = Join-Path $runtimeDir "node-$targetVer-win-x64.zip"
    $url = "https://nodejs.org/dist/$targetVer/node-$targetVer-win-x64.zip"
    Write-Host "==> Downloading portable Node.js $targetVer (win-x64)..."
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri $url -OutFile $zipPath
    Expand-Archive -Path $zipPath -DestinationPath $runtimeDir -Force
    if (Test-Path $portableNode) { Remove-Item -Recurse -Force $portableNode }
    Move-Item (Join-Path $runtimeDir "node-$targetVer-win-x64") $portableNode
    Remove-Item -Force $zipPath
    $env:PATH = "$portableNode;$env:PATH"
    Write-Host "Active portable Node.js: $(& node -v)"
  }

  # 2. Verify master Windows icon exists (restore from public/ if missing)
  if (-not (Test-Path "build/icon.ico") -and (Test-Path "public/favicon.ico")) {
    Write-Host "==> Restoring build/icon.ico from public/favicon.ico..."
    New-Item -ItemType Directory -Force -Path "build/icons" | Out-Null
    Copy-Item "public/favicon.ico" "build/icon.ico" -Force
    foreach ($png in @("icon-32.png", "icon-128.png", "icon-256.png")) {
      $src = Join-Path "public" $png
      if (Test-Path $src) {
        Copy-Item $src (Join-Path "build/icons" $png) -Force
      }
    }
  }
  if (-not (Test-Path "build/icon.ico")) {
    throw "Missing build/icon.ico and fallback public/favicon.ico. Ensure icon assets are present before packaging."
  }

  # 3. Install dependencies
  Write-Host "==> Installing application dependencies..."
  npm install --no-audit --no-fund

  # 4. Ensure Electron and electron-builder are installed as devDependencies
  if (-not (Test-Path "node_modules/electron/dist/electron.exe")) {
    Write-Host "==> Installing Electron (with Chromium DLLs) & electron-builder..."
    npm install --save-dev --no-audit --no-fund electron@^36.0.0 electron-builder@^26.0.0
  }

  # 5. Run unit tests
  Write-Host "==> Running core logic & XML parser unit tests..."
  npm test

  # 6. Build shared React UI and backend bundle for production
  Write-Host "==> Building shared frontend and backend bundle..."
  npm run build
  if (-not (Test-Path "dist/index.html")) {
    throw "Build output missing: dist/index.html"
  }
  if (-not (Test-Path "dist-server/server.mjs")) {
    throw "Build output missing: dist-server/server.mjs"
  }

  # 7. Package standalone Windows NSIS Installer (.exe)
  Write-Host "==> Packaging RJSP BIR Windows Installer (.exe)..."
  npx electron-builder --win nsis --config electron-builder.yml

  Write-Host "==> Build complete! Installer is located inside the release\ folder." -ForegroundColor Green
} finally {
  Pop-Location
}
