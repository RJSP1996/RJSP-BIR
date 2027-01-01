/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Strictly scoped preload bridge between the shared React UI and Electron main process.
 */

'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopAPI', {
  isDesktop: true,
  platform: process.platform,
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window:toggle-maximize'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  selectFolder: () => ipcRenderer.invoke('dialog:select-folder'),
  openPath: (targetPath) => ipcRenderer.invoke('shell:open-path', targetPath),
  showNotification: (payload) => ipcRenderer.invoke('notification:show', payload),
  getDesktopPrefs: () => ipcRenderer.invoke('desktop:get-prefs'),
  setDesktopPrefs: (patch) => ipcRenderer.invoke('desktop:set-prefs', patch),
  hideToTray: () => ipcRenderer.invoke('desktop:hide-to-tray'),
  quitApp: () => ipcRenderer.invoke('desktop:quit'),
  onDesktopPrefsChange: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, value) => callback(value);
    ipcRenderer.on('desktop:prefs-changed', handler);
    return () => ipcRenderer.removeListener('desktop:prefs-changed', handler);
  },
  onMaximizedChange: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, value) => callback(Boolean(value));
    ipcRenderer.on('window:maximized-changed', handler);
    return () => ipcRenderer.removeListener('window:maximized-changed', handler);
  },
});
