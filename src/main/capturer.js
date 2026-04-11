const { ipcMain, dialog, clipboard, nativeImage, desktopCapturer, screen, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const { generateFileName, dataUrlToBlob } = require('../shared/utils');
const { setupOverlayIPC } = require('./overlay');
const { captureManager } = require('./capture-manager');

let windowSelectWindow = null;
let mainWindowRef = null; // Store main window reference

function setupCaptureIPC(mainWindow, store) {
  mainWindowRef = mainWindow; // Store reference
  setupOverlayIPC(mainWindow);

  ipcMain.handle('capture-fullscreen', async () => {
    console.log('[Capturer] Fullscreen capture requested');
    
    if (!captureManager.startCapture('fullscreen', mainWindow)) {
      console.log('[Capturer] Capture already in progress');
      throw new Error('Capture already in progress');
    }

    try {
      console.log('[Capturer] Starting fullscreen capture');
      const displays = screen.getAllDisplays();
      const primaryDisplay = displays[0];

      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: primaryDisplay.size
      });

      const source = sources.find(s => s.display_id === String(primaryDisplay.id)) || sources[0];
      if (!source) throw new Error('No screen source found');

      const size = source.thumbnail.getSize();
      const captureData = {
        dataUrl: source.thumbnail.toDataURL(),
        width: size.width,
        height: size.height,
        format: 'png',
        timestamp: Date.now(),
        type: 'fullscreen'
      };

      console.log('[Capturer] Fullscreen capture complete, opening preview');
      
      // Open preview window (preview close will reset state)
      captureManager.openPreview(captureData);
      
      // Only send to main window for history if it's visible (not minimized/hidden)
      if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()) {
        mainWindow.webContents.send('capture-complete', captureData);
      }

      return captureData;
    } catch (err) {
      console.error('[Capturer] Fullscreen capture error:', err);
      // CRITICAL: Reset state on error
      captureManager.endCapture();
      throw err;
    }
  });

  ipcMain.handle('get-windows', async () => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['window'],
        thumbnailSize: { width: 150, height: 150 }
      });
      return sources
        .filter(s => s.name && s.name !== '' && !s.name.startsWith('Klipshot'))
        .map(s => ({
          id: s.id,
          name: s.name,
          thumbnail: s.thumbnail.toDataURL()
        }));
    } catch (err) {
      console.error('Get windows error:', err);
      return [];
    }
  });

  ipcMain.handle('capture-window', async () => {
    console.log('[Capturer] Window capture requested');
    
    if (!captureManager.startCapture('window', mainWindow)) {
      console.log('[Capturer] Capture already in progress');
      return { error: 'Capture already in progress' };
    }
    
    try {
      createWindowSelector();
      
      // Safety timeout: reset state if window selector doesn't complete within 30 seconds
      setTimeout(() => {
        if (captureManager.getState().isCapturing && captureManager.getState().lastCaptureType === 'window') {
          console.log('[Capturer] Window selector timeout - resetting state');
          captureManager.endCapture();
        }
      }, 30000); // Increased to 30 seconds
      
      return { selectorOpened: true };
    } catch (err) {
      console.error('[Capturer] Window capture error:', err);
      captureManager.endCapture();
      throw err;
    }
  });

  ipcMain.on('window-selected', async (_event, windowId) => {
    console.log('[Capturer] Window selected:', windowId);
    
    try {
      const sources = await desktopCapturer.getSources({
        types: ['window'],
        thumbnailSize: { width: 1920, height: 1080 }
      });
      const source = sources.find(s => s.id === windowId);
      if (!source) throw new Error('Window not found');
      
      const size = source.thumbnail.getSize();
      closeWindowSelector();
      
      const captureData = {
        dataUrl: source.thumbnail.toDataURL(),
        width: size.width,
        height: size.height,
        format: 'png',
        timestamp: Date.now(),
        type: 'window',
        windowName: source.name
      };

      console.log('[Capturer] Window capture complete, opening preview');

      // Open preview window (preview close will reset state)
      captureManager.openPreview(captureData);
      
      // Only send to main window for history if it's visible (not minimized/hidden)
      if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()) {
        mainWindow.webContents.send('capture-complete', captureData);
      }
    } catch (err) {
      console.error('[Capturer] Window capture error:', err);
      // CRITICAL: Reset state on error
      captureManager.endCapture();
      closeWindowSelector();
    }
  });

  ipcMain.on('window-select-cancel', () => {
    closeWindowSelector();
  });

  ipcMain.handle('save-capture', async (_event, capture) => {
    try {
      const settings = store.store;
      const cs = settings.capture || {};
      let saveDir = cs.saveFolder;
      if (!saveDir) saveDir = require('electron').app.getPath('pictures');
      if (!fs.existsSync(saveDir)) fs.mkdirSync(saveDir, { recursive: true });

      const pattern = cs.fileNamePattern || 'Klipshot_{date}_{time}';
      const format = capture.format || 'png';
      const fileName = generateFileName(pattern, format);
      const filePath = path.join(saveDir, fileName);

      const blob = dataUrlToBlob(capture.dataUrl);
      const buffer = Buffer.from(await blob.arrayBuffer());
      fs.writeFileSync(filePath, buffer);
      return { success: true, filePath };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('save-resized-image', async (_event, { dataUrl, format, folderPath }) => {
    try {
      if (!folderPath) {
        return { success: false, error: 'No folder selected' };
      }
      
      if (!fs.existsSync(folderPath)) {
        fs.mkdirSync(folderPath, { recursive: true });
      }

      const fileName = 'resized_' + Date.now() + '.' + format;
      const filePath = path.join(folderPath, fileName);

      const blob = dataUrlToBlob(dataUrl);
      const buffer = Buffer.from(await blob.arrayBuffer());
      fs.writeFileSync(filePath, buffer);
      
      return { success: true, filePath };
    } catch (err) {
      console.error('[Capturer] Save resized image error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('save-capture-to-folder', async (_event, { capture, folderPath }) => {
    try {
      if (!folderPath) {
        return { success: false, error: 'No folder selected' };
      }
      
      if (!fs.existsSync(folderPath)) {
        fs.mkdirSync(folderPath, { recursive: true });
      }

      const settings = store.store;
      const cs = settings.capture || {};
      const pattern = cs.fileNamePattern || 'Klipshot_{date}_{time}';
      const format = capture.format || 'png';
      const fileName = generateFileName(pattern, format);
      const filePath = path.join(folderPath, fileName);

      const blob = dataUrlToBlob(capture.dataUrl);
      const buffer = Buffer.from(await blob.arrayBuffer());
      fs.writeFileSync(filePath, buffer);
      
      return { success: true, filePath };
    } catch (err) {
      console.error('[Capturer] Save capture to folder error:', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('copy-to-clipboard', async (_event, capture) => {
    try {
      const image = nativeImage.createFromDataURL(capture.dataUrl);
      clipboard.writeImage(image);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // Open crop window from Image Resizer
  ipcMain.on('open-crop-window', (_event, captureData) => {
    console.log('[Capturer] Opening crop window');
    captureManager.openPreview(captureData);
  });

    ipcMain.handle('select-folder', async () => {
      // Ensure we have a valid window to parent the dialog to
      let parentWindow = BrowserWindow.getFocusedWindow();
      if (!parentWindow && mainWindowRef) parentWindow = mainWindowRef;
      if (!parentWindow) {
        return { success: false, error: 'No active window found' };
      }
      
      const { filePaths } = await dialog.showOpenDialog(parentWindow, { properties: ['openDirectory'] });
      if (filePaths && filePaths.length > 0) return { success: true, path: filePaths[0] };
      return { success: false, cancelled: true };
    });

    ipcMain.handle('open-file', async () => {
      // Ensure we have a valid window to parent the dialog to
      let parentWindow = BrowserWindow.getFocusedWindow();
      if (!parentWindow && mainWindowRef) parentWindow = mainWindowRef;
      if (!parentWindow) {
        return { success: false, error: 'No active window found' };
      }
      
      const { filePaths } = await dialog.showOpenDialog(parentWindow, { properties: ['openFile'] });
      if (filePaths && filePaths.length > 0) return { success: true, filePaths };
      return { success: false, cancelled: true };
    });
}

function createWindowSelector() {
  console.log('[Window Selector] createWindowSelector called');
  console.log('[Window Selector] Current windowSelectWindow state:', windowSelectWindow ? 'exists' : 'null');
  
  if (windowSelectWindow && !windowSelectWindow.isDestroyed()) {
    console.log('[Window Selector] Window already exists, focusing');
    windowSelectWindow.show();
    windowSelectWindow.focus();
    windowSelectWindow.moveTop();
    windowSelectWindow.setAlwaysOnTop(true, 'screen-saver');
    return;
  }

  console.log('[Window Selector] Creating new window selector');
  
  // Center the window on screen
  const { screen } = require('electron');
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;
  const windowWidth = 600;
  const windowHeight = 500;
  
  windowSelectWindow = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    x: Math.floor((width - windowWidth) / 2),
    y: Math.floor((height - windowHeight) / 2),
    frame: true,
    modal: false,
    parent: null, // Don't set parent to avoid hiding issues
    backgroundColor: '#0F0F1E',
    show: false,
    alwaysOnTop: true,
    skipTaskbar: false, // Show in taskbar so user can see it
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  windowSelectWindow.setMenu(null);
  const selectPath = path.join(__dirname, '..', 'renderer', 'window-select.html');
  console.log('[Window Selector] Loading file:', selectPath);
  windowSelectWindow.loadFile(selectPath);

  windowSelectWindow.once('ready-to-show', () => {
    console.log('[Window Selector] Ready to show');
    if (windowSelectWindow && !windowSelectWindow.isDestroyed()) {
      windowSelectWindow.show();
      windowSelectWindow.focus();
      windowSelectWindow.moveTop();
      windowSelectWindow.setAlwaysOnTop(true, 'screen-saver');
      console.log('[Window Selector] Window shown and focused');
    }
  });

  windowSelectWindow.on('closed', () => {
    console.log('[Window Selector] Window closed');
    windowSelectWindow = null;
    captureManager.endCapture();
    console.log('[Window Selector] State reset after close');
  });
  
  console.log('[Window Selector] Window selector created');
}

function closeWindowSelector() {
  console.log('[Window Selector] Closing window selector');
  
  if (windowSelectWindow && !windowSelectWindow.isDestroyed()) {
    try {
      windowSelectWindow.close();
    } catch (e) {
      console.error('[Window Selector] Error closing:', e);
    }
    windowSelectWindow = null;
  }
  
  captureManager.endCapture();
  console.log('[Window Selector] State reset after close');
}

module.exports = { setupCaptureIPC, createWindowSelector, closeWindowSelector };
