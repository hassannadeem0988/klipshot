const { globalShortcut } = require('electron');
const overlay = require('./overlay');
const { captureManager } = require('./capture-manager');

let registeredHotkeys = [];
let mainWindowRef = null;
const lastHotkeyTime = {};
const HOTKEY_DEBOUNCE_MS = 300;

function registerHotkeys(store, mainWindow) {
  unregisterHotkeys();
  mainWindowRef = mainWindow;

  const settings = store.store;
  const hotkeys = settings.hotkeys || {};

  const hotkeyMap = [
    { action: 'region', key: hotkeys.region || 'F6' },
    { action: 'fullscreen', key: hotkeys.fullscreen || 'F7' },
    { action: 'windowCapture', key: hotkeys.windowCapture || 'F9' }
  ];

  hotkeyMap.forEach(({ action, key }) => {
    const normalizedKey = normalizeHotkey(key);
    lastHotkeyTime[action] = 0;
    
    try {
      if (globalShortcut.isRegistered(normalizedKey)) {
        console.log(`[Hotkeys] ${normalizedKey} already registered, skipping`);
        return;
      }
      const success = globalShortcut.register(normalizedKey, () => {
        const now = Date.now();
        if (lastHotkeyTime[action] && (now - lastHotkeyTime[action]) < HOTKEY_DEBOUNCE_MS) {
          return;
        }
        lastHotkeyTime[action] = now;
        
        console.log('[Hotkeys] Hotkey pressed:', action);
        
        if (mainWindowRef && mainWindowRef.webContents && !mainWindowRef.isDestroyed()) {
          mainWindowRef.webContents.send('capture-requested', action);
        }
      });
      if (success) {
        registeredHotkeys.push({ action, key: normalizedKey });
        console.log(`[Hotkeys] Registered: ${action} -> ${normalizedKey}`);
      }
    } catch (err) {
      console.error(`Failed to register hotkey ${action} (${normalizedKey}):`, err);
    }
  });

  try {
    if (!globalShortcut.isRegistered('Escape')) {
      lastHotkeyTime['Escape'] = 0;
      globalShortcut.register('Escape', () => {
        const now = Date.now();
        if (lastHotkeyTime['Escape'] && (now - lastHotkeyTime['Escape']) < HOTKEY_DEBOUNCE_MS) {
          return;
        }
        lastHotkeyTime['Escape'] = now;
        
        console.log('[Hotkeys] Escape pressed - resetting capture state');
        
        try {
          // Reset capture state
          captureManager.reset();
          
          // Close overlay
          overlay.closeOverlayWindow(mainWindowRef);
          
          // Notify renderer
          if (mainWindowRef && !mainWindowRef.isDestroyed()) {
            mainWindowRef.webContents.send('capture-cancelled');
          }
        } catch (err) {
          console.error('[Hotkeys] Error in Escape handler:', err);
        }
      });
      console.log('[Hotkeys] Registered: Escape');
    }
  } catch (err) {
    console.error('Failed to register Escape hotkey:', err);
  }
}

function unregisterHotkeys() {
  registeredHotkeys.forEach(({ key }) => {
    try {
      globalShortcut.unregister(key);
    } catch (e) {
      console.error('[Hotkeys] Error unregistering:', key, e);
    }
  });
  try {
    globalShortcut.unregister('Escape');
  } catch (e) {}
  registeredHotkeys = [];
}

function normalizeHotkey(hotkey) {
  return hotkey
    .replace(/CmdOrCtrl/g, process.platform === 'darwin' ? 'Command' : 'Control')
    .replace(/\s+/g, '+');
}

function checkHotkeyConflict(hotkey) {
  const normalized = normalizeHotkey(hotkey);
  return globalShortcut.isRegistered(normalized);
}

module.exports = { registerHotkeys, unregisterHotkeys, checkHotkeyConflict };
