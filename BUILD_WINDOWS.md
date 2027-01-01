# RJSP BIR — Windows Desktop Build & Installation Guide

**Project:** RJSP BIR (Bureau of Internal Revenue Profile & Compliance Tracker)  
**Author:** RJSP (Rodney Jan S. Parian)

## Shared Architecture

RJSP BIR uses **one shared React + Tailwind CSS UI** (`src/`) for both the Web UI Preview and the native Windows desktop application (`electron/`). Local persistence runs on SQLite (`node:sqlite`, WAL mode) with automatic eBIRForms XML scanning and zero cloud dependency after build.

- **Web UI Preview / Dev Server:** `npm run dev` (Express + Vite + SQLite on port 3000)
- **Native Windows Desktop Shell:** `electron/main.cjs` + `electron/preload.cjs`
  - Custom frameless dark charcoal title bar with native Minimize / Maximize / Restore / Close buttons
  - Multi-monitor safe window size and position persistence with automatic monitor scaling
  - Native Windows folder picker for selecting `C:\eBIRForms\IAF_RDO_Copy`
  - Context-isolated IPC (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`)
  - Stores all program data (SQLite database, attachments, logs, window state, desktop settings, and browser storage) safely inside `%APPDATA%\RJSP BIR\data\` outside the installation folder so installing updates never erases edited profiles (with automatic migration from legacy `<install-dir>\data\` and `%APPDATA%\RJSP BIR\database\`)

## Icon Assets Included

All icon assets are pre-generated from one master icon and embedded in `electron-builder.yml`:
- `build/icon.ico` — Multi-resolution Windows icon (`16×16`, `24×24`, `32×32`, `48×48`, `64×64`, `128×128`, `256×256`)
- `build/icons/icon-*.png` — High-resolution transparent PNG sizes (`16` to `512`)
- `public/icon-32.png`, `public/icon-128.png`, `public/icon-256.png`, `public/favicon.ico`

## Building the Windows Installer (`.exe`) Using the Build Kit

1. Download **`RJSP-BIR-Windows-Build-Kit.zip`** from the Web Preview (`Download Build Kit` button in the sidebar or Settings).
2. Extract the archive completely on a **Windows 10/11 (64-bit)** PC.
3. Double-click **`BUILD_INSTALLER.bat`** (or run `scripts\build-win.bat`).

What `BUILD_INSTALLER.bat` automatically does:
- Detects Node.js 22+ (or downloads official portable **Node.js v22.14.0 win-x64** into `runtime\node\` if missing)
- Verifies all project files and `build\icon.ico`
- Installs all npm dependencies, **Electron** (with Chromium DLLs & Node runtime), and **electron-builder** (NSIS)
- Runs unit tests (`npm test`)
- Rebuilds the production frontend (`npm run build`)
- Outputs the standalone installer: **`release\RJSP-BIR-Setup-1.0.0.exe`**

> **Note:** When exported from the Linux Web Preview environment, platform-specific Windows binaries (Electron `.exe`/DLLs, portable Windows Node.js, and NSIS compiler) are automatically acquired on Windows by `BUILD_INSTALLER.bat` and packaged inside the generated `.exe` installer. No user database, `.env`, or local tax records are ever included in the build kit zip.

### PowerShell Alternative

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-win.ps1
```

## Installed Application Features

The NSIS installer creates:
- Start Menu shortcut (`RJSP BIR`)
- Optional Desktop shortcut
- Clean Windows uninstall entry that preserves your saved profiles and records in `%APPDATA%\RJSP BIR\data\` during updates and uninstalls
- Embedded multi-resolution icon across the executable, installer, taskbar, title bar, and shortcuts
- Zero dependency on Google AI Studio, Chrome, or Edge after installation
