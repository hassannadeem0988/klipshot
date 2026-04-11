const { BrowserWindow, screen, desktopCapturer, ipcMain } = require('electron');
const path = require('path');
const { captureManager } = require('./capture-manager');

let overlayWindow = null;
let overlayTimeout = null;
let mainWindowRef = null; // Store main window reference

function createOverlayWindow(mainWindow) {
  console.log('[Overlay] createOverlayWindow called');
  console.log('[Overlay] Current overlayWindow state:', overlayWindow ? 'exists' : 'null');
  
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    console.log('[Overlay] Window already exists, focusing');
    overlayWindow.focus();
    return;
  }

  // Check capture state
  console.log('[Overlay] Checking capture state...');
  if (!captureManager.startCapture('region', mainWindow)) {
    console.log('[Overlay] Capture already in progress - BLOCKED');
    return;
  }
  
  console.log('[Overlay] State after startCapture:', captureManager.getState());
  console.log('[Overlay] Creating overlay window...');
  
  try {
    const displays = screen.getAllDisplays();
    const primaryDisplay = displays[0];
    const bounds = primaryDisplay.bounds;

    console.log('[Overlay] Display bounds:', bounds);

    overlayWindow = new BrowserWindow({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      transparent: true,
      frame: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      fullscreenable: false,
      resizable: false,
      movable: false,
      hasShadow: false,
      enableLargerThanScreen: true,
      backgroundColor: '#00000000',
      show: false, // Don't show immediately, wait for ready-to-show
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, 'preload.js'),
        backgroundThrottling: false, // Faster rendering
        offscreen: false
      }
    });

    console.log('[Overlay] BrowserWindow created');

    overlayWindow.setIgnoreMouseEvents(false);
    overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

    const overlayPath = path.join(__dirname, '..', 'renderer', 'overlay.html');
    console.log('[Overlay] Loading file:', overlayPath);
    overlayWindow.loadFile(overlayPath);

    overlayWindow.once('ready-to-show', () => {
      console.log('[Overlay] Ready to show');
      if (overlayWindow && !overlayWindow.isDestroyed()) {
        overlayWindow.show();
        overlayWindow.focus();
        console.log('[Overlay] Window shown and focused');
        
        // Open DevTools for debugging
        if (process.argv.includes('--dev')) {
          console.log('[Overlay] Opening DevTools for overlay window');
          overlayWindow.webContents.openDevTools({ mode: 'detach' });
        }
      }
    });

    overlayWindow.webContents.on('did-finish-load', () => {
      console.log('[Overlay] Overlay content loaded successfully');
    });

    overlayWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
      console.error('[Overlay] Failed to load:', errorCode, errorDescription);
      // CRITICAL: Reset state on load failure
      captureManager.endCapture();
    });

    // CRITICAL: Reset state when overlay closes
    overlayWindow.on('closed', () => {
      console.log('[Overlay] Window closed - RESETTING STATE');
      overlayWindow = null;
      captureManager.endCapture();
      console.log('[Overlay] State after close:', captureManager.getState());
      
      if (overlayTimeout) {
        clearTimeout(overlayTimeout);
        overlayTimeout = null;
      }
      // Don't show main window when overlay closes - user might be on desktop
      // Only send cancel message if main window is visible
      if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()) {
        mainWindow.webContents.send('capture-cancelled');
      }
    });

    overlayWindow.on('unresponsive', () => {
      console.log('[Overlay] Window unresponsive');
    });

    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
      console.log('[Overlay] Minimizing main window');
      mainWindow.minimize();
    }

    overlayTimeout = setTimeout(() => {
      console.log('[Overlay] Auto-closing after 60s timeout');
      if (overlayWindow && !overlayWindow.isDestroyed()) {
        overlayWindow.webContents.send('overlay-timeout');
      }
      closeOverlayWindow(mainWindow);
    }, 60000);
    
    console.log('[Overlay] Overlay window setup complete');
    
  } catch (err) {
    console.error('[Overlay] Error creating overlay:', err);
    console.error('[Overlay] Error stack:', err.stack);
    // CRITICAL: Reset state on error
    captureManager.endCapture();
    console.log('[Overlay] State after error:', captureManager.getState());
  }
}

function closeOverlayWindow(mainWindow) {
  console.log('[Overlay] closeOverlayWindow called');
  
  if (overlayTimeout) {
    clearTimeout(overlayTimeout);
    overlayTimeout = null;
  }
  
  // CRITICAL: Reset state when overlay closes
  captureManager.endCapture();
  console.log('[Overlay] State after endCapture:', captureManager.getState());
  
  try {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.close();
      overlayWindow = null;
    }
  } catch (e) {
    console.error('[Overlay] Error closing overlay:', e);
    overlayWindow = null;
  }
  
  // Only show main window if it was already visible
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()) {
    mainWindow.focus();
    mainWindow.webContents.send('capture-cancelled');
  }
}

function closeOverlayWindowSilent() {
  console.log('[Overlay] closeOverlayWindowSilent called - NOT showing main window');
  
  if (overlayTimeout) {
    clearTimeout(overlayTimeout);
    overlayTimeout = null;
  }
  
  // CRITICAL: Reset state when overlay closes
  captureManager.endCapture();
  console.log('[Overlay] State after endCapture:', captureManager.getState());
  
  try {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.close();
      overlayWindow = null;
    }
  } catch (e) {
    console.error('[Overlay] Error closing overlay:', e);
    overlayWindow = null;
  }
  
  // Do NOT restore or show main window - user wants only preview
}

async function handleOverlayCapture(bounds, mainWindow) {
  console.log('[Overlay] handleOverlayCapture called with bounds:', bounds);
  
  if (!bounds || bounds.width < 10 || bounds.height < 10) {
    console.log('[Overlay] Invalid bounds, closing overlay');
    closeOverlayWindow(mainWindow);
    return;
  }

  try {
    // Hide overlay window WITHOUT closing it (to prevent state reset)
    console.log('[Overlay] Hiding overlay window for capture');
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.hide();
    }

    // CRITICAL FIX: Wait for overlay to fully hide and screen to update
    // This prevents capturing the overlay itself (white/half-white issue)
    // Reduced to 50ms for very fast UX
    console.log('[Overlay] Waiting 50ms for overlay to hide and screen to update...');
    await new Promise(resolve => setTimeout(resolve, 50));
    console.log('[Overlay] Starting screen capture now');

    const displays = screen.getAllDisplays();
    const primaryDisplay = displays[0];

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: primaryDisplay.size.width, height: primaryDisplay.size.height }
    });

    const source = sources.find(s => s.display_id === String(primaryDisplay.id)) || sources[0];
    if (!source) throw new Error('No screen source');

    const fullImage = source.thumbnail;
    const fullSize = fullImage.getSize();
    const scaleFactorX = fullSize.width / primaryDisplay.size.width;
    const scaleFactorY = fullSize.height / primaryDisplay.size.height;

    const screenX = (bounds.x - primaryDisplay.bounds.x) * scaleFactorX;
    const screenY = (bounds.y - primaryDisplay.bounds.y) * scaleFactorY;
    const screenW = bounds.width * scaleFactorX;
    const screenH = bounds.height * scaleFactorY;

    const cropped = fullImage.crop({
      x: Math.max(0, Math.round(screenX)),
      y: Math.max(0, Math.round(screenY)),
      width: Math.min(Math.round(screenW), fullSize.width - Math.max(0, Math.round(screenX))),
      height: Math.min(Math.round(screenH), fullSize.height - Math.max(0, Math.round(screenY)))
    });

    console.log('[Overlay] Cropped image size:', cropped.getSize());
    
    // Fast dataURL generation - no resizing unless absolutely necessary
    const croppedSize = cropped.getSize();
    const isExtremelyLarge = croppedSize.width > 2000 || croppedSize.height > 2000;
    
    let dataUrl;
    let format = 'png';
    
    if (isExtremelyLarge) {
      console.log('[Overlay] Extremely large image, resizing for performance');
      const maxDimension = 1600;
      const scale = maxDimension / Math.max(croppedSize.width, croppedSize.height);
      const newWidth = Math.round(croppedSize.width * scale);
      const newHeight = Math.round(croppedSize.height * scale);
      console.log('[Overlay] Resizing from', croppedSize.width, 'x', croppedSize.height, 'to', newWidth, 'x', newHeight);
      const resized = cropped.resize({ width: newWidth, height: newHeight, quality: 'good' });
      dataUrl = resized.toDataURL();
    } else {
      console.log('[Overlay] Using original size for maximum speed');
      // Use JPEG for faster encoding on large images
      if (croppedSize.width * croppedSize.height > 500000) {
        dataUrl = cropped.toJPEG(95); // High quality JPEG for speed
        format = 'jpeg';
      } else {
        dataUrl = cropped.toDataURL();
      }
    }
    
    console.log('[Overlay] DataURL generated, format:', format, 'length:', dataUrl.length);

    const captureData = {
      dataUrl: dataUrl,
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
      format: format,
      timestamp: Date.now(),
      type: 'region'
    };

    console.log('[Overlay] Capture data created:', {
      width: captureData.width,
      height: captureData.height,
      format: captureData.format,
      dataUrlLength: captureData.dataUrl.length,
      dataUrlValid: captureData.dataUrl.startsWith('data:image/')
    });
    console.log('[Overlay] Region capture complete, opening preview');

    // Close the overlay window silently (don't show main window)
    closeOverlayWindowSilent();

    // Open preview window (preview close will reset state)
    captureManager.openPreview(captureData);
    
    // Only send to main window for history if it's visible (not minimized/hidden)
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()) {
      mainWindow.webContents.send('capture-complete', captureData);
    }
  } catch (err) {
    console.error('[Overlay] Capture failed:', err);
    console.error('[Overlay] Error details:', err.message, err.stack);
    // CRITICAL: Reset state on error
    captureManager.endCapture();
    closeOverlayWindow(mainWindow);
  }
}

function setupOverlayIPC(mainWindow) {
  mainWindowRef = mainWindow; // Store reference
  console.log('[Overlay] setupOverlayIPC called, mainWindow:', mainWindow ? 'exists' : 'null');
  
  ipcMain.on('show-overlay', () => {
    console.log('[Overlay] show-overlay received');
    createOverlayWindow(mainWindowRef);
  });

  ipcMain.on('overlay-capture', (_event, bounds) => {
    console.log('[Overlay] overlay-capture received');
    handleOverlayCapture(bounds, mainWindowRef);
  });

  ipcMain.on('overlay-cancel', () => {
    console.log('[Overlay] overlay-cancel received');
    closeOverlayWindow(mainWindowRef);
  });

  ipcMain.on('new-capture-requested', (_event, captureType) => {
    console.log('[Overlay] new-capture-requested received, type:', captureType);
    
    // Trigger the appropriate capture based on type
    if (captureType === 'region') {
      createOverlayWindow(mainWindowRef);
    } else if (captureType === 'window') {
      // Trigger window capture
      if (mainWindowRef && !mainWindowRef.isDestroyed()) {
        mainWindowRef.webContents.send('trigger-window-capture');
      }
    } else if (captureType === 'fullscreen') {
      // Trigger fullscreen capture
      if (mainWindowRef && !mainWindowRef.isDestroyed()) {
        mainWindowRef.webContents.send('trigger-fullscreen-capture');
      }
    } else {
      // Default to region
      createOverlayWindow(mainWindowRef);
    }
  });
}

function getOverlayCloseFunction() {
  return () => closeOverlayWindow(mainWindowRef);
}

module.exports = { createOverlayWindow, closeOverlayWindow, setupOverlayIPC, handleOverlayCapture, getOverlayCloseFunction };
