/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RJSP BIR — Native Windows Desktop Application Main Process
 * Author: RJSP (Rodney Jan S. Parian)
 */

'use strict';

const { app, BrowserWindow, dialog, ipcMain, Notification, screen, shell } = require('electron');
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
let serverProcess = null;
let serverPort = 0;
let serverExitInfo = null;
let serverLogTail = '';
let serverLogPath = '';

let appDataRoot = '';
let browserDataDir = '';
let usedInstallDirStorage = true;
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

function migrateLegacyAppData(legacyUserDataDir, targetDataDir) {
  try {
    if (!legacyUserDataDir || path.resolve(legacyUserDataDir) === path.resolve(targetDataDir)) {
      return;
    }
    const targetDb = path.join(targetDataDir, 'rjsp-bir.sqlite');
    if (fs.existsSync(targetDb)) return;

    const legacyDbDir = path.join(legacyUserDataDir, 'database');
    const legacyDb = path.join(legacyDbDir, 'rjsp-bir.sqlite');
    if (fs.existsSync(legacyDb)) {
      fs.mkdirSync(targetDataDir, { recursive: true });
      for (const suffix of ['', '-wal', '-shm']) {
        const src = `${legacyDb}${suffix}`;
        const dest = `${targetDb}${suffix}`;
        if (fs.existsSync(src) && !fs.existsSync(dest)) {
          fs.copyFileSync(src, dest);
        }
      }
      copyDirRecursiveIfMissing(
        path.join(legacyDbDir, 'attachments'),
        path.join(targetDataDir, 'attachments')
      );
    }

    const legacyWindowState = path.join(legacyUserDataDir, 'window-state.json');
    const targetWindowState = path.join(targetDataDir, 'window-state.json');
    if (fs.existsSync(legacyWindowState) && !fs.existsSync(targetWindowState)) {
      fs.copyFileSync(legacyWindowState, targetWindowState);
    }
  } catch {
    // Non-fatal migration attempt; app still launches cleanly
  }
}

function configurePortableStoragePaths() {
  const legacyUserDataDir = app.getPath('userData');
  const installDataDir = path.join(getInstallDir(), 'data');

  if (isDirWritable(installDataDir)) {
    appDataRoot = installDataDir;
    browserDataDir = path.join(installDataDir, 'browser');
    usedInstallDirStorage = true;
    migrateLegacyAppData(legacyUserDataDir, installDataDir);
  } else {
    appDataRoot = path.join(legacyUserDataDir, 'data');
    browserDataDir = legacyUserDataDir;
    usedInstallDirStorage = false;
    storageFallbackReason = `Install directory is not writable: ${installDataDir}`;
    fs.mkdirSync(appDataRoot, { recursive: true });
    // If a previous elevated launch wrote data into <install-dir>\data, copy it safely (read-only)
    if (fs.existsSync(installDataDir)) {
      migrateLegacyAppData(installDataDir, appDataRoot);
      const installDb = path.join(installDataDir, 'rjsp-bir.sqlite');
      const targetDb = path.join(appDataRoot, 'rjsp-bir.sqlite');
      if (fs.existsSync(installDb) && !fs.existsSync(targetDb)) {
        for (const suffix of ['', '-wal', '-shm']) {
          const src = `${installDb}${suffix}`;
          const dest = `${targetDb}${suffix}`;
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
  }

  fs.mkdirSync(browserDataDir, { recursive: true });
  app.setPath('userData', browserDataDir);
  app.setPath('sessionData', browserDataDir);
}

if (process.platform === 'win32') {
  app.setAppUserModelId(APP_ID);
}

// Configure install-directory storage before single-instance lock & Chromium startup
configurePortableStoragePaths();

// Single-instance lock so user data / SQLite DB is never opened twice
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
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
    `[launch] runtime=${process.execPath} node=${process.versions.node} electron=${process.versions.electron || 'n/a'} entry=${useBundled ? bundledEntry : tsEntry} cwd=${appRoot} dataDir=${dataDir} installDirStorage=${usedInstallDirStorage}\n`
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
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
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
      mainWindow.show();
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
  mainWindow.on('close', () => saveWindowState(mainWindow));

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
    registerIpcHandlers();
    createWindow().catch((err) => {
      dialog.showErrorBox('RJSP BIR Launch Error', err.message || 'Failed to open RJSP BIR window.');
      app.quit();
    });
  });
}

app.on('before-quit', () => {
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
  app.quit();
});
