const { Tray, Menu, app } = require('electron');
const path = require('path');

let tray;

function setupTray(mainWindow, store) {
  const trayIconPath = path.join(__dirname, '..', 'renderer', 'assets', 'logo', 'logo-16.png');

  tray = new Tray(trayIconPath);

  tray.setToolTip('Klipshot');

  tray.on('click', () => {
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.show();
  });

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Capture Region',
      accelerator: 'F6',
      click: () => mainWindow.webContents.send('capture-requested', 'region')
    },
    {
      label: 'Capture Fullscreen',
      accelerator: 'F7',
      click: () => mainWindow.webContents.send('capture-requested', 'fullscreen')
    },
    {
      label: 'Browser Full-Page Capture',
      accelerator: 'F8',
      click: () => mainWindow.webContents.send('capture-requested', 'browserCapture')
    },
    {
      label: 'Window Capture',
      accelerator: 'F9',
      click: () => mainWindow.webContents.send('capture-requested', 'windowCapture')
    },
    { type: 'separator' },
    {
      label: 'Show Klipshot',
      click: () => {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
      }
    },
    {
      label: 'Settings',
      click: () => {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.webContents.send('navigate-to', 'settings');
      }
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => app.quit()
    }
  ]);

  tray.setContextMenu(contextMenu);
}

function destroyTray() {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}

module.exports = { setupTray, destroyTray };
