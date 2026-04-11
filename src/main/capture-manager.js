const { BrowserWindow } = require('electron');
const path = require('path');

// Centralized capture state management
class CaptureManager {
  constructor() {
    this.isCapturing = false;
    this.lastCaptureType = null;
    this.previewWindow = null;
  }

  startCapture(type, mainWindow = null) {
    if (this.isCapturing) {
      console.log('[CaptureManager] Capture already in progress');
      
      // Show user-friendly notification
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('capture-blocked', {
          message: 'Another capture is in progress. Please close the preview window first.'
        });
      }
      
      return false;
    }
    
    // CRITICAL: If preview window is open, bring it to front instead of blocking
    if (this.previewWindow && !this.previewWindow.isDestroyed()) {
      console.log('[CaptureManager] Preview window open, bringing to front');
      this.previewWindow.show();
      this.previewWindow.focus();
      this.previewWindow.moveTop();
      
      // Show notification
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('capture-blocked', {
          message: 'Please close the current preview window before taking a new capture.'
        });
      }
      
      return false;
    }
    
    this.isCapturing = true;
    this.lastCaptureType = type;
    console.log('[CaptureManager] Started capture:', type);
    return true;
  }

  endCapture() {
    this.isCapturing = false;
    console.log('[CaptureManager] Ended capture');
  }

  reset() {
    this.isCapturing = false;
    this.lastCaptureType = null;
    this.closePreview();
  }

  openPreview(captureData) {
    // Close existing preview
    this.closePreview();

    console.log('[CaptureManager] Opening preview window');
    console.log('[CaptureManager] State before preview:', this.getState());

    this.previewWindow = new BrowserWindow({
      width: 900,
      height: 700,
      minWidth: 600,
      minHeight: 400,
      frame: false,
      backgroundColor: '#080812',
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, 'preload.js'),
        backgroundThrottling: false // Prevent throttling for faster rendering
      }
    });

    this.previewWindow.setMenu(null);

    // Load preview HTML
    this.previewWindow.loadFile(path.join(__dirname, '..', 'renderer', 'preview.html'));

    // Wait for DOM to be ready before sending data
    this.previewWindow.webContents.on('did-finish-load', () => {
      console.log('[CaptureManager] Preview loaded, sending capture data');
      if (this.previewWindow && !this.previewWindow.isDestroyed()) {
        // Open DevTools to see console logs
        if (process.argv.includes('--dev')) {
          this.previewWindow.webContents.openDevTools({ mode: 'detach' });
        }
        
        // Send data and show window immediately for speed
        this.previewWindow.webContents.send('load-capture', captureData);
        this.previewWindow.show();
        this.previewWindow.focus();
      }
    });

    // CRITICAL: Reset state when preview closes
    this.previewWindow.on('closed', () => {
      console.log('[CaptureManager] Preview window closed - RESETTING STATE');
      this.previewWindow = null;
      this.endCapture(); // MUST reset state here
      console.log('[CaptureManager] State after preview closed:', this.getState());
    });

    return this.previewWindow;
  }

  closePreview() {
    if (this.previewWindow && !this.previewWindow.isDestroyed()) {
      try {
        this.previewWindow.close();
      } catch (e) {
        console.error('[CaptureManager] Error closing preview:', e);
      }
      this.previewWindow = null;
    }
  }

  getState() {
    return {
      isCapturing: this.isCapturing,
      lastCaptureType: this.lastCaptureType,
      hasPreview: this.previewWindow !== null
    };
  }
}

// Singleton instance
const captureManager = new CaptureManager();

module.exports = { captureManager };
