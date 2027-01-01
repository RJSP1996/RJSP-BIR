/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RJSP BIR — Native Windows Desktop Application Main Process
 * Author: RJSP (Rodney Jan S. Parian)
 */

'use strict';

const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  screen,
  shell,
  Tray,
} = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');

const APP_ID = 'com.rjsp.bir';
const DEFAULT_WIDTH = 1320;
const DEFAULT_HEIGHT = 820;
const MIN_WIDTH = 920;
const MIN_HEIGHT = 600;

let mainWindow = null;
let tray = null;
let isQuitting = false;
let hasShownTrayHint = false;
let desktopPrefs = {
  launchOnStartup: true,
  minimizeToTray: true,
};
const launchedAtStartup = process.argv.includes('--startup');
let serverProcess = null;
let serverPort = 0;
let serverExitInfo = null;
let serverLogTail = '';
let serverLogPath = '';

let appDataRoot = '';
let browserDataDir = '';
let storageMode = 'persistent-appdata';
let migratedFromDir = '';
let storageFallbackReason = '';

function getInstallDir() {
  return app.isPackaged ? path.dirname(process.execPath) : path.resolve(__dirname, '..');
}

function isDirWritable(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, `.write-test-${process.pid}-${Date.now()}`);
    fs.writeFileSync(probe, 'ok', 'utf8');
    fs.unlinkSync(probe);
    for (const fname of ['rjsp-bir.sqlite', 'rjsp-bir.sqlite-wal', 'rjsp-bir.sqlite-shm']) {
      const dbFile = path.join(dir, fname);
      if (fs.existsSync(dbFile)) {
        fs.accessSync(dbFile, fs.constants.R_OK | fs.constants.W_OK);
      }
    }
    return true;
  } catch {
    return false;
  }
}

function copyDirRecursiveIfMissing(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursiveIfMissing(srcPath, destPath);
    } else if (entry.isFile() && !fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function hasDatabaseFile(dir) {
  return Boolean(dir && fs.existsSync(path.join(dir, 'rjsp-bir.sqlite')));
}

function migrateDatabaseDir(srcDir, destDir) {
  try {
    if (!srcDir || path.resolve(srcDir) === path.resolve(destDir)) {
      return false;
    }
    if (!hasDatabaseFile(srcDir) || hasDatabaseFile(destDir)) {
      return false;
    }

    fs.mkdirSync(destDir, { recursive: true });
    // Remove any stale WAL/SHM before copying a database snapshot
    for (const staleSuffix of ['-wal', '-shm']) {
      const stale = path.join(destDir, `rjsp-bir.sqlite${staleSuffix}`);
      if (fs.existsSync(stale)) {
        try {
          fs.unlinkSync(stale);
        } catch {
          // Non-fatal
        }
      }
    }

    for (const suffix of ['', '-wal', '-shm']) {
      const src = path.join(srcDir, `rjsp-bir.sqlite${suffix}`);
      const dest = path.join(destDir, `rjsp-bir.sqlite${suffix}`);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, dest);
      }
    }

    copyDirRecursiveIfMissing(
      path.join(srcDir, 'attachments'),
      path.join(destDir, 'attachments')
    );

    for (const stateFile of ['window-state.json', 'desktop-settings.json']) {
      const src = path.join(srcDir, stateFile);
      const dest = path.join(destDir, stateFile);
      if (fs.existsSync(src) && !fs.existsSync(dest)) {
        try {
          fs.copyFileSync(src, dest);
        } catch {
          // Non-fatal
        }
      }
    }

    return true;
  } catch {
    return false;
  }
}

function copyMissingPreferences(srcDirs, destDir) {
  for (const srcDir of srcDirs) {
    if (!srcDir || path.resolve(srcDir) === path.resolve(destDir)) continue;
    for (const stateFile of ['window-state.json', 'desktop-settings.json']) {
      const src = path.join(srcDir, stateFile);
      const dest = path.join(destDir, stateFile);
      if (fs.existsSync(src) && !fs.existsSync(dest)) {
        try {
          fs.copyFileSync(src, dest);
        } catch {
          // Non-fatal
        }
      }
    }
  }
}

function configureStoragePaths() {
  // Always capture Electron's default per-user roaming data directory BEFORE overriding userData
  const baseUserDataDir = app.getPath('userData');
  const persistentDataDir = path.join(baseUserDataDir, 'data');
  const installDataDir = path.join(getInstallDir(), 'data');
  const legacyDbDir = path.join(baseUserDataDir, 'database');
  const localAppDataRoot = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, 'RJSP BIR')
    : baseUserDataDir;
  const upgradeBackupDir = path.join(localAppDataRoot, 'upgrade-backup');

  if (isDirWritable(persistentDataDir)) {
    appDataRoot = persistentDataDir;
    browserDataDir = path.join(persistentDataDir, 'browser');
    storageMode = 'persistent-appdata';

    // One-time safe migration into persistent %APPDATA%\RJSP BIR\data\ (never overwrites existing DB)
    if (!hasDatabaseFile(persistentDataDir)) {
      const migrationSources = [installDataDir, upgradeBackupDir, legacyDbDir];
      for (const candidate of migrationSources) {
        if (migrateDatabaseDir(candidate, persistentDataDir)) {
          migratedFromDir = candidate;
          break;
        }
      }
    }
    copyMissingPreferences([installDataDir, upgradeBackupDir, baseUserDataDir], persistentDataDir);
  } else if (isDirWritable(installDataDir)) {
    appDataRoot = installDataDir;
    browserDataDir = path.join(installDataDir, 'browser');
    storageMode = 'install-dir-fallback';
    storageFallbackReason = `Persistent user data directory is not writable: ${persistentDataDir}`;
    if (!hasDatabaseFile(installDataDir)) {
      for (const candidate of [upgradeBackupDir, legacyDbDir]) {
        if (migrateDatabaseDir(candidate, installDataDir)) {
          migratedFromDir = candidate;
          break;
        }
      }
    }
    copyMissingPreferences([upgradeBackupDir, baseUserDataDir], installDataDir);
  } else {
    appDataRoot = path.join(localAppDataRoot, 'data');
    browserDataDir = baseUserDataDir;
    storageMode = 'localappdata-fallback';
    storageFallbackReason = `Neither ${persistentDataDir} nor ${installDataDir} is writable.`;
    fs.mkdirSync(appDataRoot, { recursive: true });
    if (!hasDatabaseFile(appDataRoot)) {
      for (const candidate of [installDataDir, upgradeBackupDir, legacyDbDir]) {
        if (migrateDatabaseDir(candidate, appDataRoot)) {
          migratedFromDir = candidate;
          break;
        }
      }
    }
    copyMissingPreferences([installDataDir, upgradeBackupDir, baseUserDataDir], appDataRoot);
  }

  fs.mkdirSync(browserDataDir, { recursive: true });
  app.setPath('userData', browserDataDir);
  app.setPath('sessionData', browserDataDir);
}

if (process.platform === 'win32') {
  app.setAppUserModelId(APP_ID);
}

// Configure persistent user-data storage (outside install dir) before single-instance lock & Chromium startup
configureStoragePaths();

// Single-instance lock so user data / SQLite DB is never opened twice
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    if (!Array.isArray(argv) || !argv.includes('--startup')) {
      showMainWindow();
    }
  });
}

function getDesktopPrefsPath() {
  return path.join(appDataRoot, 'desktop-settings.json');
}

function isLoginItemSupported() {
  return process.platform === 'win32' || process.platform === 'darwin';
}

function loadDesktopPrefs() {
  const file = getDesktopPrefsPath();
  const defaults = { launchOnStartup: true, minimizeToTray: true };
  try {
    if (!fs.existsSync(file)) {
      desktopPrefs = { ...defaults };
      fs.writeFileSync(file, JSON.stringify(desktopPrefs, null, 2), 'utf8');
      return desktopPrefs;
    }
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    desktopPrefs = {
      launchOnStartup:
        parsed.launchOnStartup !== undefined ? Boolean(parsed.launchOnStartup) : true,
      minimizeToTray:
        parsed.minimizeToTray !== undefined ? Boolean(parsed.minimizeToTray) : true,
    };
  } catch {
    desktopPrefs = { ...defaults };
  }
  return desktopPrefs;
}

function saveDesktopPrefs(patch) {
  desktopPrefs = {
    launchOnStartup:
      patch?.launchOnStartup !== undefined
        ? Boolean(patch.launchOnStartup)
        : desktopPrefs.launchOnStartup,
    minimizeToTray:
      patch?.minimizeToTray !== undefined
        ? Boolean(patch.minimizeToTray)
        : desktopPrefs.minimizeToTray,
  };
  try {
    fs.writeFileSync(getDesktopPrefsPath(), JSON.stringify(desktopPrefs, null, 2), 'utf8');
  } catch {
    // Non-fatal persistence error
  }
  return desktopPrefs;
}

function applyLoginItemSetting(enabled) {
  if (!isLoginItemSupported()) return false;
  try {
    const args = app.isPackaged ? ['--startup'] : [app.getAppPath(), '--startup'];
    app.setLoginItemSettings({
      openAtLogin: Boolean(enabled),
      path: process.execPath,
      args,
    });
    return true;
  } catch {
    return false;
  }
}

function getTrayIconImage() {
  const candidates = [
    path.join(app.getAppPath(), 'build', 'icons', 'icon-32.png'),
    path.join(app.getAppPath(), 'dist', 'icon-32.png'),
    path.join(app.getAppPath(), 'public', 'icon-32.png'),
    path.join(app.getAppPath(), 'build', 'icon.ico'),
    path.join(process.resourcesPath || '', 'build', 'icon.ico'),
    path.join(app.getAppPath(), 'build', 'icons', 'icon-256.png'),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      const img = nativeImage.createFromPath(candidate);
      if (!img.isEmpty()) return img;
    }
  }
  return nativeImage.createEmpty();
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
}

function hideMainWindowToTray() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  saveWindowState(mainWindow);
  mainWindow.hide();
  if (!hasShownTrayHint && Notification.isSupported()) {
    hasShownTrayHint = true;
    try {
      const notification = new Notification({
        title: 'RJSP BIR is running in the system tray',
        body: 'Click the RJSP BIR tray icon to reopen, or right-click and choose Quit RJSP BIR to exit.',
        icon: getAppIconPath(),
        silent: true,
      });
      notification.on('click', () => showMainWindow());
      notification.show();
    } catch {
      // Ignore notification errors
    }
  }
}

function notifyRendererDesktopPrefs() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('desktop:prefs-changed', {
      ...desktopPrefs,
      loginItemSupported: isLoginItemSupported(),
    });
  }
}

function updateTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: 'Open RJSP BIR',
      click: () => showMainWindow(),
    },
    { type: 'separator' },
    {
      label: 'Start Automatically on Login',
      type: 'checkbox',
      checked: desktopPrefs.launchOnStartup,
      enabled: isLoginItemSupported(),
      click: (item) => {
        saveDesktopPrefs({ launchOnStartup: item.checked });
        applyLoginItemSetting(desktopPrefs.launchOnStartup);
        updateTrayMenu();
        notifyRendererDesktopPrefs();
      },
    },
    {
      label: 'Minimize to System Tray on Close',
      type: 'checkbox',
      checked: desktopPrefs.minimizeToTray,
      click: (item) => {
        saveDesktopPrefs({ minimizeToTray: item.checked });
        updateTrayMenu();
        notifyRendererDesktopPrefs();
      },
    },
    { type: 'separator' },
    {
      label: 'Quit RJSP BIR',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  if (tray) return tray;
  tray = new Tray(getTrayIconImage());
  tray.setToolTip('RJSP BIR — Tax Profile & Compliance Tracker');
  tray.on('click', () => showMainWindow());
  tray.on('double-click', () => showMainWindow());
  updateTrayMenu();
  return tray;
}

function getBoundsStatePath() {
  return path.join(appDataRoot, 'window-state.json');
}

function computeAdaptiveDefaultSize() {
  const { workAreaSize } = screen.getPrimaryDisplay();
  const width = Math.min(1360, Math.max(MIN_WIDTH, Math.round(workAreaSize.width * 0.84)));
  const height = Math.min(860, Math.max(MIN_HEIGHT, Math.round(workAreaSize.height * 0.84)));
  return { width, height };
}

function loadWindowState() {
  const adaptive = computeAdaptiveDefaultSize();
  const fallback = { width: adaptive.width, height: adaptive.height, isMaximized: false };
  try {
    const file = getBoundsStatePath();
    if (!fs.existsSync(file)) return fallback;
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    const displays = screen.getAllDisplays();

    const width = Math.max(MIN_WIDTH, Number(saved.width) || adaptive.width);
    const height = Math.max(MIN_HEIGHT, Number(saved.height) || adaptive.height);
    const x = Number(saved.x);
    const y = Number(saved.y);

    if (Number.isFinite(x) && Number.isFinite(y)) {
      const visibleOnMonitor = displays.some((display) => {
        const area = display.workArea;
        return (
          x + 100 > area.x &&
          x < area.x + area.width - 100 &&
          y + 60 > area.y &&
          y < area.y + area.height - 60
        );
      });
      if (visibleOnMonitor) {
        return { x, y, width, height, isMaximized: Boolean(saved.isMaximized) };
      }
    }

    return { width, height, isMaximized: Boolean(saved.isMaximized) };
  } catch {
    return fallback;
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = win.getNormalBounds();
    fs.writeFileSync(
      getBoundsStatePath(),
      JSON.stringify({ ...bounds, isMaximized }, null, 2),
      'utf8'
    );
  } catch {
    // Non-fatal persistence error
  }
}

function findAvailablePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = address && typeof address === 'object' ? address.port : 3000;
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });
}

function appendServerLog(chunk) {
  const text = String(chunk || '');
  if (!text) return;
  serverLogTail = (serverLogTail + text).slice(-2500);
  if (serverLogPath) {
    try {
      fs.appendFileSync(serverLogPath, text, 'utf8');
    } catch {
      // Non-fatal logging error
    }
  }
}

function buildStartupErrorDetails(fallbackMessage) {
  const lines = [fallbackMessage];
  if (serverExitInfo) {
    lines.push(
      `Backend exited early (code: ${serverExitInfo.code ?? 'null'}, signal: ${serverExitInfo.signal ?? 'none'}).`
    );
  }
  const trimmed = serverLogTail.trim();
  if (trimmed) {
    lines.push('', 'Details:', trimmed.slice(-900));
  }
  if (serverLogPath) {
    lines.push('', `Log file: ${serverLogPath}`);
  }
  return lines.join('\n');
}

function waitForHealth(port, timeoutMs = 45000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      if (serverExitInfo) {
        reject(new Error(buildStartupErrorDetails('Local RJSP BIR service stopped during startup.')));
        return;
      }

      const req = http.get(
        { host: '127.0.0.1', port, path: '/api/health', timeout: 2000 },
        (res) => {
          res.resume();
          if (res.statusCode === 200) {
            resolve();
          } else if (Date.now() - start < timeoutMs) {
            setTimeout(check, 200);
          } else {
            reject(new Error(buildStartupErrorDetails('Local backend health check timed out.')));
          }
        }
      );

      req.on('timeout', () => {
        req.destroy();
      });

      req.on('error', () => {
        if (serverExitInfo) {
          reject(
            new Error(buildStartupErrorDetails('Local RJSP BIR service stopped during startup.'))
          );
        } else if (Date.now() - start < timeoutMs) {
          setTimeout(check, 200);
        } else {
          reject(new Error(buildStartupErrorDetails('Unable to connect to local RJSP BIR service.')));
        }
      });
    };
    check();
  });
}

function startLocalBackend(port) {
  const appRoot = app.getAppPath();
  const dataDir = appDataRoot;
  const logsDir = path.join(appDataRoot, 'logs');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }

  serverExitInfo = null;
  serverLogTail = '';
  serverLogPath = path.join(logsDir, 'server.log');
  try {
    fs.writeFileSync(
      serverLogPath,
      `[${new Date().toISOString()}] Starting RJSP BIR backend on 127.0.0.1:${port}\n`,
      'utf8'
    );
  } catch {
    // Non-fatal
  }

  const bundledEntry = path.join(appRoot, 'dist-server', 'server.mjs');
  const tsEntry = path.join(appRoot, 'server.ts');
  const useBundled = fs.existsSync(bundledEntry);
  const spawnArgs = useBundled ? [bundledEntry] : ['--experimental-strip-types', tsEntry];

  appendServerLog(
    `[launch] runtime=${process.execPath} node=${process.versions.node} electron=${process.versions.electron || 'n/a'} entry=${useBundled ? bundledEntry : tsEntry} cwd=${appRoot} dataDir=${dataDir} storageMode=${storageMode}${migratedFromDir ? ` migratedFrom=${migratedFromDir}` : ''}\n`
  );
  if (storageFallbackReason) {
    appendServerLog(`[storage-warning] ${storageFallbackReason}\n`);
  }

  const env = {
    ...process.env,
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: String(port),
    RJSP_BIR_DATA_DIR: dataDir,
    ELECTRON_RUN_AS_NODE: '1',
  };
  delete env.NODE_OPTIONS;

  serverProcess = spawn(process.execPath, spawnArgs, {
    cwd: appRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  if (serverProcess.stdout) {
    serverProcess.stdout.on('data', appendServerLog);
  }
  if (serverProcess.stderr) {
    serverProcess.stderr.on('data', appendServerLog);
  }

  serverProcess.on('error', (err) => {
    serverExitInfo = { code: null, signal: err.message };
    appendServerLog(`[spawn-error] ${err.stack || err.message}\n`);
  });

  serverProcess.on('exit', (code, signal) => {
    serverExitInfo = { code, signal };
    appendServerLog(`[exit] code=${code} signal=${signal}\n`);
  });
}

function getAppIconPath() {
  const candidates = [
    path.join(app.getAppPath(), 'build', 'icon.ico'),
    path.join(process.resourcesPath || '', 'build', 'icon.ico'),
    path.join(app.getAppPath(), 'build', 'icons', 'icon-256.png'),
  ];
  return candidates.find((p) => p && fs.existsSync(p));
}

function registerIpcHandlers() {
  ipcMain.handle('window:minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });

  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });

  ipcMain.handle('window:is-maximized', () => {
    return Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isMaximized());
  });

  ipcMain.handle('window:close', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (desktopPrefs.minimizeToTray) {
      hideMainWindowToTray();
    } else {
      isQuitting = true;
      mainWindow.close();
    }
  });

  ipcMain.handle('desktop:get-prefs', () => {
    return {
      ...desktopPrefs,
      loginItemSupported: isLoginItemSupported(),
    };
  });

  ipcMain.handle('desktop:set-prefs', (_event, patch) => {
    const prevLaunch = desktopPrefs.launchOnStartup;
    saveDesktopPrefs(patch && typeof patch === 'object' ? patch : {});
    if (desktopPrefs.launchOnStartup !== prevLaunch) {
      applyLoginItemSetting(desktopPrefs.launchOnStartup);
    }
    updateTrayMenu();
    return {
      ...desktopPrefs,
      loginItemSupported: isLoginItemSupported(),
    };
  });

  ipcMain.handle('desktop:hide-to-tray', () => {
    hideMainWindowToTray();
    return true;
  });

  ipcMain.handle('desktop:quit', () => {
    isQuitting = true;
    app.quit();
  });

  ipcMain.handle('dialog:select-folder', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select eBIRForms Installation Directory',
      buttonLabel: 'Use Folder',
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('shell:open-path', async (_event, targetPath) => {
    if (typeof targetPath !== 'string' || !targetPath.trim()) return false;
    const resolved = path.resolve(targetPath);
    if (!fs.existsSync(resolved)) return false;
    const err = await shell.openPath(resolved);
    return err === '';
  });

  ipcMain.handle('notification:show', (_event, payload) => {
    try {
      if (!Notification.isSupported()) return false;
      const title = typeof payload?.title === 'string' && payload.title.trim()
        ? payload.title.trim().slice(0, 120)
        : 'RJSP BIR';
      const body = typeof payload?.body === 'string' ? payload.body.trim().slice(0, 400) : '';
      if (!body) return false;
      const iconPath = getAppIconPath();
      const notification = new Notification({
        title,
        body,
        icon: iconPath,
        silent: false,
      });
      notification.on('click', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.focus();
        }
      });
      notification.show();
      return true;
    } catch {
      return false;
    }
  });
}

async function createWindow() {
  serverPort = await findAvailablePort();
  startLocalBackend(serverPort);
  await waitForHealth(serverPort);

  const state = loadWindowState();
  const iconPath = getAppIconPath();

  mainWindow = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    frame: false,
    title: 'RJSP BIR',
    icon: iconPath,
    backgroundColor: '#161619',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  if (state.isMaximized) {
    mainWindow.maximize();
  }

  const applyAdaptiveZoom = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const bounds = mainWindow.getBounds();
    const display = screen.getDisplayMatching(bounds);
    // Keep UI crisp and never overly zoomed on 125%-200% Windows scaling or compact monitors
    const scale = display.scaleFactor || 1;
    let factor = 1.0;
    if (display.workAreaSize.width <= 1366 && scale >= 1.25) {
      factor = 0.9;
    } else if (display.workAreaSize.width <= 1280) {
      factor = 0.88;
    } else if (display.workAreaSize.width >= 2560 && scale <= 1.25) {
      factor = 1.05;
    }
    mainWindow.webContents.setZoomFactor(factor);
  };

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      applyAdaptiveZoom();
      if (!(launchedAtStartup && desktopPrefs.minimizeToTray)) {
        mainWindow.show();
      }
    }
  });

  mainWindow.on('moved', applyAdaptiveZoom);
  screen.on('display-metrics-changed', applyAdaptiveZoom);

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', true);
    saveWindowState(mainWindow);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', false);
    saveWindowState(mainWindow);
  });

  mainWindow.on('resize', () => saveWindowState(mainWindow));
  mainWindow.on('move', () => saveWindowState(mainWindow));
  mainWindow.on('close', (event) => {
    saveWindowState(mainWindow);
    if (!isQuitting && desktopPrefs.minimizeToTray) {
      event.preventDefault();
      hideMainWindowToTray();
    }
  });

  // Prevent navigation outside the local app origin
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowedOrigin = `http://127.0.0.1:${serverPort}`;
    if (!url.startsWith(allowedOrigin)) {
      event.preventDefault();
    }
  });

  await mainWindow.loadURL(`http://127.0.0.1:${serverPort}`);
}

if (gotLock) {
  app.whenReady().then(() => {
    loadDesktopPrefs();
    applyLoginItemSetting(desktopPrefs.launchOnStartup);
    registerIpcHandlers();
    createTray();
    createWindow().catch((err) => {
      dialog.showErrorBox('RJSP BIR Launch Error', err.message || 'Failed to open RJSP BIR window.');
      isQuitting = true;
      app.quit();
    });
  });
}

app.on('before-quit', () => {
  isQuitting = true;
  if (tray) {
    try {
      tray.destroy();
    } catch {
      // Ignore tray cleanup errors
    }
    tray = null;
  }
  if (serverProcess && !serverProcess.killed) {
    try {
      serverProcess.kill('SIGTERM');
    } catch {
      // Ignore cleanup errors
    }
    serverProcess = null;
  }
});

app.on('window-all-closed', () => {
  if (isQuitting || !desktopPrefs.minimizeToTray) {
    app.quit();
  }
});
