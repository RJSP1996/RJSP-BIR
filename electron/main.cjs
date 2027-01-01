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

if (process.platform === 'win32') {
  app.setAppUserModelId(APP_ID);
}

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
  return path.join(app.getPath('userData'), 'window-state.json');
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

function waitForHealth(port, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
        res.resume();
        if (res.statusCode === 200) {
          resolve();
        } else if (Date.now() - start < timeoutMs) {
          setTimeout(check, 200);
        } else {
          reject(new Error('Local backend health check timed out.'));
        }
      });
      req.on('error', () => {
        if (Date.now() - start < timeoutMs) {
          setTimeout(check, 200);
        } else {
          reject(new Error('Unable to connect to local RJSP BIR service.'));
        }
      });
    };
    check();
  });
}

function startLocalBackend(port) {
  const appRoot = app.getAppPath();
  const dataDir = path.join(app.getPath('userData'), 'database');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const serverEntry = path.join(appRoot, 'server.ts');
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(port),
    RJSP_BIR_DATA_DIR: dataDir,
  };

  // Use packaged Electron node runtime with built-in Node 22 TS/SQLite support
  serverProcess = spawn(process.execPath, ['--experimental-strip-types', serverEntry], {
    cwd: appRoot,
    env: { ...env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: 'ignore',
    windowsHide: true,
  });

  serverProcess.on('error', (err) => {
    dialog.showErrorBox('RJSP BIR Startup Error', `Failed to start local database service:\n${err.message}`);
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

app.whenReady().then(() => {
  registerIpcHandlers();
  createWindow().catch((err) => {
    dialog.showErrorBox('RJSP BIR Launch Error', err.message || 'Failed to open RJSP BIR window.');
    app.quit();
  });
});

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
