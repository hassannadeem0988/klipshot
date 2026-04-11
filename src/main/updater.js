const { autoUpdater } = require('electron-updater');

function setupUpdater(mainWindow) {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    mainWindow.webContents.send('update-status', 'checking');
  });

  autoUpdater.on('update-available', (info) => {
    mainWindow.webContents.send('update-status', 'available', info);
  });

  autoUpdater.on('update-not-available', () => {
    mainWindow.webContents.send('update-status', 'not-available');
  });

  autoUpdater.on('error', (err) => {
    mainWindow.webContents.send('update-status', 'error', err);
  });

  autoUpdater.on('update-downloaded', (info) => {
    mainWindow.webContents.send('update-status', 'downloaded', info);
    autoUpdater.quitAndInstall();
  });
}

function checkForUpdates() {
  autoUpdater.checkForUpdates();
}

function downloadUpdate() {
  autoUpdater.downloadUpdate();
}

module.exports = { setupUpdater, checkForUpdates, downloadUpdate };
