const path = require('path');
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const Store = require('electron-store');
const { DEFAULT_SETTINGS } = require('../shared/constants');
const { createMainWindow, toggleMainWindow } = require('./window-manager');
const { registerHotkeys, unregisterHotkeys } = require('./hotkeys');
const { setupTray, destroyTray } = require('./tray');
const { setupUpdater } = require('./updater');
const { setupCaptureIPC, closeWindowSelector } = require('./capturer');
const { getOverlayCloseFunction } = require('./overlay');
const { captureManager } = require('./capture-manager');

const store = new Store({ defaults: DEFAULT_SETTINGS });

let mainWindow;

function createWindow() {
  mainWindow = createMainWindow(store);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  createWindow();
  registerHotkeys(store, mainWindow);
  setupTray(mainWindow, store);
  setupUpdater(mainWindow);
  setupCaptureIPC(mainWindow, store);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  unregisterHotkeys();
  destroyTray();
});

ipcMain.handle('get-settings', () => {
  return store.store;
});

ipcMain.handle('update-settings', (_event, updates) => {
  for (const [key, value] of Object.entries(updates)) {
    store.set(key, value);
  }
  return store.store;
});

ipcMain.handle('get-app-version', () => {
  return app.getVersion();
});

ipcMain.handle('get-user-data-path', () => {
  return app.getPath('userData');
});

ipcMain.handle('open-external', (_event, url) => {
  shell.openExternal(url);
});

ipcMain.on('minimize-window', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on('maximize-window', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  }
});

ipcMain.on('close-window', () => {
  if (mainWindow) mainWindow.close();
});

ipcMain.on('toggle-maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  }
});

ipcMain.on('toggle-window', () => {
  toggleMainWindow();
});

ipcMain.on('window-select-cancel', () => {
  closeWindowSelector();
});
