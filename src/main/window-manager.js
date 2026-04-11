const { BrowserWindow } = require('electron');
const path = require('path');

let mainWindow;

function createMainWindow(store) {
  const settings = store.store;

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    backgroundColor: '#080812',
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    icon: path.join(__dirname, '..', 'renderer', 'assets', 'logo', process.platform === 'win32' ? 'logo-ico.ico' : process.platform === 'darwin' ? 'logo-icns.icns' : 'logo-128.png')
  });

  mainWindow.once('ready-to-show', () => {
    if (settings.general && settings.general.startMinimized) {
      mainWindow.minimize();
    } else {
      mainWindow.show();
    }
  });

  return mainWindow;
}

function getMainWindow() {
  return mainWindow;
}

function showMainWindow() {
  if (mainWindow) {
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.focus();
    mainWindow.show();
  }
}

function toggleMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isVisible() && !mainWindow.isMinimized()) {
    mainWindow.hide();
  } else {
    showMainWindow();
  }
}

module.exports = { createMainWindow, getMainWindow, showMainWindow, toggleMainWindow };
