const state = {
  currentTheme: 'dark',
  currentView: 'screenshot',
  sidebarCollapsed: false,
  captureHistory: [],
  currentCapture: null,
  settings: null,
  activeAnnotationTool: null,
  guideStep: 1
};

// Load history from localStorage
function loadHistoryFromStorage() {
  try {
    const saved = localStorage.getItem('klipshot-history');
    if (saved) {
      state.captureHistory = JSON.parse(saved);
      console.log('[Klipshot] Loaded', state.captureHistory.length, 'items from history');
    }
  } catch (err) {
    console.error('[Klipshot] Failed to load history:', err);
  }
}

// Save history to localStorage
function saveHistoryToStorage() {
  try {
    localStorage.setItem('klipshot-history', JSON.stringify(state.captureHistory));
  } catch (err) {
    console.error('[Klipshot] Failed to save history:', err);
  }
}

// Remove isCapturing from renderer - managed by main process now

async function init() {
  try {
    loadHistoryFromStorage(); // Load history first
    state.settings = await window.electron.invoke('get-settings');
    applyTheme(state.settings.general.theme);
    updateVersionDisplay();
    setupEventListeners();
    checkFirstLaunch();
    updateHotkeyBadges();
    listenForCaptureComplete();
    navigateTo('screenshot'); // Default to screenshot page
    console.log('[Klipshot] Initialized successfully');
  } catch (err) {
    console.error('[Klipshot] Init error:', err);
  }
}

function applyTheme(theme) {
  state.currentTheme = theme;
  document.documentElement.setAttribute('data-theme', theme);
}

async function updateVersionDisplay() {
  try {
    const version = await window.electron.invoke('get-app-version');
    const el = document.getElementById('versionText');
    if (el) el.textContent = 'v' + version;
  } catch (err) {}
}

function el(id, fn) {
  const e = document.getElementById(id);
  if (e) {
    fn(e);
  } else {
    console.warn('[Klipshot] Element not found:', id);
  }
}

function setupEventListeners() {
  console.log('[Klipshot] Setting up event listeners...');
  el('minimizeBtn', b => b.addEventListener('click', () => window.electron.send('minimize-window')));
  el('maximizeBtn', b => b.addEventListener('click', () => window.electron.send('toggle-maximize')));
  el('closeBtn', b => b.addEventListener('click', () => window.electron.send('close-window')));
  
  el('themeToggle', b => {
    console.log('[Klipshot] Theme toggle button found, attaching listener');
    b.addEventListener('click', () => {
      console.log('[Klipshot] Theme toggle clicked!');
      cycleTheme();
    });
  });
  
  el('sidebarCollapse', b => b.addEventListener('click', toggleSidebar));
  el('settingsBtn', b => b.addEventListener('click', () => navigateTo('settings')));
  
  el('historyBtn', b => {
    console.log('[Klipshot] History button found, attaching listener');
    b.addEventListener('click', () => {
      console.log('[Klipshot] History button clicked!');
      toggleHistoryStrip();
    });
  });
  
  el('showHistoryBtn', b => b.addEventListener('click', toggleHistoryStrip));
  
  el('shortcutsBtn', b => {
    console.log('[Klipshot] Shortcuts button found, attaching listener');
    b.addEventListener('click', () => {
      console.log('[Klipshot] Shortcuts button clicked!');
      showShortcutsModal();
    });
  });

  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      const page = item.dataset.page;
      navigateTo(page);
    });
  });

  document.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  el('qualitySlider', qs => {
    el('qualityValue', qv => {
      qs.addEventListener('input', () => { qv.textContent = qs.value + '%'; });
    });
  });

  el('captureBtn', b => b.addEventListener('click', () => {
    const activeType = document.querySelector('.toggle-btn.active');
    const type = activeType ? activeType.dataset.type : 'area';
    triggerCapture(type);
  }));

  el('copyBtn', b => b.addEventListener('click', () => {
    if (state.currentCapture) copyToClipboard(state.currentCapture);
  }));

  el('changeFolderBtn', b => b.addEventListener('click', async () => {
    const result = await window.electron.invoke('select-folder');
    if (result.success) {
      el('saveFolderPath', p => { p.textContent = result.path; });
      window.electron.invoke('update-settings', { 'capture.saveFolder': result.path });
    }
  }));

  setupGuide();
  setupResultPopup();

  window.electron.on('capture-requested', (type) => {
    console.log('[Klipshot] Hotkey triggered:', type);
    triggerCapture(type);
  });

  window.electron.on('capture-cancelled', () => {
    clearCaptureTimeout();
    updateStatusBar('Capture cancelled');
    const popup = document.getElementById('resultPopup');
    if (popup && popup.style.display === 'flex') {
      popup.style.display = 'none';
    }
  });

  window.electron.on('navigate-to', (page) => {
    navigateTo(page);
  });

  document.addEventListener('keydown', handleKeyboardShortcuts);
}

function listenForCaptureComplete() {
  window.electron.on('capture-complete', (data) => {
    if (data && data.dataUrl) handleCaptureComplete(data);
  });
  
  // Listen for trigger events from preview "New Capture" button
  window.electron.on('trigger-fullscreen-capture', () => {
    console.log('[Klipshot] Trigger fullscreen capture from preview');
    captureFullscreen();
  });
  
  window.electron.on('trigger-window-capture', () => {
    console.log('[Klipshot] Trigger window capture from preview');
    captureWindow();
  });
  
  // Listen for capture requests
  window.electron.on('capture-requested', async (action) => {
    console.log('[Klipshot] Capture requested:', action);
    
    if (action === 'region') {
      openOverlayForRegion();
    } else if (action === 'fullscreen') {
      captureFullscreen();
    } else if (action === 'windowCapture') {
      captureWindow();
    }
  });
  
  // Listen for notifications
  window.electron.on('show-notification', (message) => {
    showNotification(message);
  });
}

// Show toast notification
function showNotification(message) {
  const notification = document.createElement('div');
  notification.textContent = message;
  notification.style.cssText = `
    position: fixed;
    bottom: 80px;
    right: 24px;
    background: var(--accent-violet);
    color: white;
    padding: 12px 20px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 600;
    z-index: 10000;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    animation: slideIn 0.3s ease-out;
  `;
  
  document.body.appendChild(notification);
  
  setTimeout(() => {
    notification.style.animation = 'slideOut 0.3s ease-out';
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}

function toggleHistoryStrip() {
  el('historyStrip', s => { s.style.display = s.style.display === 'none' ? 'block' : 'none'; });
}

function showShortcutsModal() {
  // Get current hotkeys from settings
  const hotkeys = state.settings?.hotkeys || {
    launchBrowser: 'F5',
    region: 'F6',
    fullscreen: 'F7',
    browser: 'F8',
    windowCapture: 'F9',
    repeatCapture: 'Control+Shift+R'
  };
  
  // Create modal overlay
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.7);display:flex;align-items:center;justify-content:center;z-index:10000;';
  
  // Create modal content
  const modal = document.createElement('div');
  modal.style.cssText = 'background:var(--bg-surface);border-radius:12px;padding:32px;max-width:600px;width:90%;max-height:80vh;overflow-y:auto;box-shadow:0 20px 60px rgba(0,0,0,0.5);';
  
  modal.innerHTML = `
    <h2 style="color:var(--text-primary);margin:0 0 24px 0;font-size:24px;">Keyboard Shortcuts</h2>
    <div style="display:grid;gap:16px;">
      <div style="border-bottom:1px solid var(--border-color);padding-bottom:12px;">
        <h3 style="color:var(--accent-teal);margin:0 0 12px 0;font-size:16px;">Capture</h3>
        <div style="display:grid;gap:8px;">
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Launch Browser</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">${hotkeys.launchBrowser}</kbd></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Region Capture</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">${hotkeys.region}</kbd></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Fullscreen Capture</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">${hotkeys.fullscreen}</kbd></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Browser Capture</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">${hotkeys.browser || 'F8'}</kbd></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Window Capture</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">${hotkeys.windowCapture}</kbd></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Repeat Last Capture</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">${hotkeys.repeatCapture}</kbd></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Cancel Capture</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">Escape</kbd></div>
        </div>
      </div>
      <div style="border-bottom:1px solid var(--border-color);padding-bottom:12px;">
        <h3 style="color:var(--accent-teal);margin:0 0 12px 0;font-size:16px;">Image Resizer</h3>
        <div style="display:grid;gap:8px;">
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Browse Files</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">Ctrl+B</kbd></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Apply Changes</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">Ctrl+P</kbd></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Download</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">Ctrl+S</kbd></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Copy to Clipboard</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">Ctrl+C</kbd></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Reset</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">Ctrl+Z</kbd></div>
        </div>
      </div>
      <div>
        <h3 style="color:var(--accent-teal);margin:0 0 12px 0;font-size:16px;">Preview Window</h3>
        <div style="display:grid;gap:8px;">
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Save</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">Ctrl+S</kbd></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">New Capture</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">Ctrl+N</kbd></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Copy to Clipboard</span><kbd style="background:var(--input-bg);padding:4px 8px;border-radius:4px;color:var(--text-primary);font-size:12px;">Ctrl+C</kbd></div>
        </div>
      </div>
    </div>
    <button id="closeShortcutsModal" style="margin-top:24px;width:100%;background:var(--accent-violet);border:none;color:white;padding:12px;border-radius:8px;cursor:pointer;font-size:14px;font-weight:600;">Close</button>
  `;
  
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  
  // Close on button click or overlay click
  document.getElementById('closeShortcutsModal').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  
  // Close on Escape key
  const escHandler = (e) => {
    if (e.key === 'Escape') {
      overlay.remove();
      document.removeEventListener('keydown', escHandler);
    }
  };
  document.addEventListener('keydown', escHandler);
}

function cycleTheme() {
  const themes = ['dark', 'blue', 'light'];
  const idx = themes.indexOf(state.currentTheme);
  const next = themes[(idx + 1) % themes.length];
  
  console.log('[Klipshot] Changing theme from', state.currentTheme, 'to', next);
  
  // Update state
  state.currentTheme = next;
  
  // Update HTML attribute
  document.documentElement.setAttribute('data-theme', next);
  
  // Force repaint
  document.body.style.display = 'none';
  document.body.offsetHeight; // Trigger reflow
  document.body.style.display = '';
  
  // Save to settings
  window.electron.invoke('update-settings', { 'general.theme': next });
  
  console.log('[Klipshot] Theme changed! Current data-theme:', document.documentElement.getAttribute('data-theme'));
}

function navigateTo(page) {
  state.currentView = page;
  
  // Update active state
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.page === page);
  });

  const mainContent = document.getElementById('mainContent');
  if (!mainContent) return;

  if (page === 'screenshot') {
    loadScreenshotView();
  } else if (page === 'resizer') {
    loadResizerView();
  } else if (page === 'keyboard-guide') {
    loadKeyboardGuideView();
  } else {
    loadScreenshotView(); // Default
  }
}

function loadScreenshotView() {
  const mainContent = document.getElementById('mainContent');
  mainContent.innerHTML = `
    <div style="padding:24px;height:calc(100vh - 120px);display:flex;flex-direction:column;gap:16px;overflow:hidden;">
      
      <!-- Two equal height sections -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;flex:1;min-height:0;">
        
        <!-- Capture History -->
        <div style="background:var(--bg-surface);border-radius:12px;padding:20px;border:1px solid var(--border-color);display:flex;flex-direction:column;height:100%;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
            <h3 style="color:var(--text-primary);margin:0;font-size:16px;">Capture History</h3>
            <button id="clearHistoryBtn" style="background:transparent;border:1px solid var(--border-color);color:var(--text-muted);padding:4px 12px;border-radius:6px;cursor:pointer;font-size:11px;">Clear All</button>
          </div>
          <div id="historyThumbnails" style="display:flex;flex-direction:column;gap:12px;overflow-y:auto;flex:1;min-height:0;">
            <div style="color:var(--text-muted);font-size:13px;text-align:center;padding:40px 20px;">No captures yet. Press F6, F7 or F9 to capture.</div>
          </div>
        </div>
        
        <!-- Current Capture -->
        <div style="background:var(--bg-surface);border-radius:12px;padding:20px;border:1px solid var(--border-color);display:flex;flex-direction:column;height:100%;">
          <h3 style="color:var(--text-primary);margin:0 0 16px 0;font-size:16px;">Current Capture</h3>
          <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;flex:1;min-height:0;">
            <div id="placeholderContent" style="display:flex;flex-direction:column;align-items:center;justify-content:center;flex:1;border:2px dashed var(--border-color);border-radius:8px;width:100%;">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" stroke-width="1.5" opacity="0.4">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                <circle cx="12" cy="13" r="4"/>
              </svg>
              <p style="color:var(--text-muted);margin-top:12px;font-size:13px;">No capture selected</p>
            </div>
            <img id="previewImage" style="display:none;width:auto;height:auto;max-width:100%;max-height:100%;object-fit:contain;border-radius:8px;flex:1;" />
            <div id="imageInfo" style="color:var(--text-muted);font-size:12px;text-align:center;min-height:20px;"></div>
            <div id="previewActions" style="display:none;gap:8px;justify-content:center;flex-wrap:wrap;">
              <button id="btnCopyCapture" style="background:var(--accent-violet);border:none;color:white;padding:8px 16px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;">Copy (Ctrl+C)</button>
              <button id="btnSaveCapture" style="background:var(--accent-teal);border:none;color:#080812;padding:8px 16px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;">Save (Ctrl+S)</button>
              <button id="btnNewCapture" style="background:transparent;border:1px solid var(--border-color);color:var(--text-primary);padding:8px 16px;border-radius:6px;cursor:pointer;font-size:12px;">New (Ctrl+N)</button>
            </div>
          </div>
        </div>
        
      </div>
      
      <!-- Capture Buttons - Smaller and at bottom -->
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;">
        <button id="btnRegionCapture" style="background:var(--bg-surface);border:1px solid var(--border-color);border-radius:8px;padding:10px 8px;cursor:pointer;transition:all 0.2s;display:flex;flex-direction:column;align-items:center;gap:6px;">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent-violet)" stroke-width="2">
            <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>
          </svg>
          <div style="color:var(--text-primary);font-size:12px;font-weight:600;">Region Capture</div>
          <div style="color:var(--text-muted);font-size:10px;">Press F6</div>
        </button>
        
        <button id="btnFullscreenCapture" style="background:var(--bg-surface);border:1px solid var(--border-color);border-radius:8px;padding:10px 8px;cursor:pointer;transition:all 0.2s;display:flex;flex-direction:column;align-items:center;gap:6px;">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent-teal)" stroke-width="2">
            <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>
          </svg>
          <div style="color:var(--text-primary);font-size:12px;font-weight:600;">Fullscreen</div>
          <div style="color:var(--text-muted);font-size:10px;">Press F7</div>
        </button>
        
        <button id="btnWindowCapture" style="background:var(--bg-surface);border:1px solid var(--border-color);border-radius:8px;padding:10px 8px;cursor:pointer;transition:all 0.2s;display:flex;flex-direction:column;align-items:center;gap:6px;">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent-violet)" stroke-width="2">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
            <line x1="3" y1="9" x2="21" y2="9"/>
          </svg>
          <div style="color:var(--text-primary);font-size:12px;font-weight:600;">Window Capture</div>
          <div style="color:var(--text-muted);font-size:10px;">Press F9</div>
        </button>
      </div>
    </div>
  `;
  
  // Attach event listeners
  el('btnRegionCapture', btn => {
    btn.addEventListener('click', () => openOverlayForRegion());
    btn.addEventListener('mouseenter', e => e.target.style.borderColor = 'var(--accent-violet)');
    btn.addEventListener('mouseleave', e => e.target.style.borderColor = 'var(--border-color)');
  });
  
  el('btnFullscreenCapture', btn => {
    btn.addEventListener('click', () => captureFullscreen());
    btn.addEventListener('mouseenter', e => e.target.style.borderColor = 'var(--accent-teal)');
    btn.addEventListener('mouseleave', e => e.target.style.borderColor = 'var(--border-color)');
  });
  
  el('btnWindowCapture', btn => {
    btn.addEventListener('click', () => captureWindow());
    btn.addEventListener('mouseenter', e => e.target.style.borderColor = 'var(--accent-violet)');
    btn.addEventListener('mouseleave', e => e.target.style.borderColor = 'var(--border-color)');
  });
  
  el('btnCopyCapture', btn => btn.addEventListener('click', () => {
    if (state.currentCapture) copyToClipboard(state.currentCapture);
  }));
  
  el('btnSaveCapture', btn => btn.addEventListener('click', () => {
    if (state.currentCapture) downloadCapture(state.currentCapture);
  }));
  
  el('btnNewCapture', btn => btn.addEventListener('click', () => {
    openOverlayForRegion();
  }));
  
  el('clearHistoryBtn', btn => btn.addEventListener('click', () => {
    if (confirm('Clear all capture history? This cannot be undone.')) {
      state.captureHistory = [];
      state.currentCapture = null;
      saveHistoryToStorage();
      updateHistoryStrip();
      showCaptureInPreview(null);
    }
  }));
  
  // Render history if we have captures
  updateHistoryStrip();
  
  // Show current capture if exists
  if (state.currentCapture) {
    showCaptureInPreview(state.currentCapture);
  }
}

function loadSettingsView() {
  const mainContent = document.getElementById('mainContent');
  mainContent.innerHTML = `
    <div style="padding:32px;max-width:800px;">
      <h2 style="color:var(--text-primary);margin-bottom:32px;">Settings</h2>
      
      <div style="display:flex;flex-direction:column;gap:24px;">
        <!-- Hotkeys Section -->
        <div style="background:var(--bg-surface);padding:24px;border-radius:12px;border:1px solid var(--border-color);">
          <h3 style="color:var(--accent-teal);margin:0 0 16px 0;font-size:18px;">⌨️ Keyboard Shortcuts</h3>
          <div style="display:grid;gap:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Launch Browser</span>
              <input type="text" id="hotkey-launchBrowser" value="F5" readonly style="padding:6px 12px;background:var(--bg-surface);border:1px solid var(--border-color);border-radius:6px;color:var(--text-primary);text-align:center;min-width:100px;cursor:pointer;" />
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Region Capture</span>
              <input type="text" id="hotkey-region" value="F6" readonly style="padding:6px 12px;background:var(--bg-surface);border:1px solid var(--border-color);border-radius:6px;color:var(--text-primary);text-align:center;min-width:100px;cursor:pointer;" />
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Fullscreen Capture</span>
              <input type="text" id="hotkey-fullscreen" value="F7" readonly style="padding:6px 12px;background:var(--bg-surface);border:1px solid var(--border-color);border-radius:6px;color:var(--text-primary);text-align:center;min-width:100px;cursor:pointer;" />
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Browser Capture</span>
              <input type="text" id="hotkey-browser" value="F8" readonly style="padding:6px 12px;background:var(--bg-surface);border:1px solid var(--border-color);border-radius:6px;color:var(--text-primary);text-align:center;min-width:100px;cursor:pointer;" />
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Window Capture</span>
              <input type="text" id="hotkey-windowCapture" value="F9" readonly style="padding:6px 12px;background:var(--bg-surface);border:1px solid var(--border-color);border-radius:6px;color:var(--text-primary);text-align:center;min-width:100px;cursor:pointer;" />
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Repeat Last Capture</span>
              <input type="text" id="hotkey-repeatCapture" value="Control+Shift+R" readonly style="padding:6px 12px;background:var(--bg-surface);border:1px solid var(--border-color);border-radius:6px;color:var(--text-primary);text-align:center;min-width:100px;cursor:pointer;" />
            </div>
          </div>
          <p style="color:var(--text-muted);font-size:12px;margin-top:12px;font-style:italic;">Click on any shortcut to change it. Press Escape to cancel.</p>
        </div>
        
        <!-- Save Folder Section -->
        <div style="background:var(--bg-surface);padding:24px;border-radius:12px;border:1px solid var(--border-color);">
          <h3 style="color:var(--accent-teal);margin:0 0 16px 0;font-size:18px;">📁 Save Location</h3>
          <div style="display:flex;gap:12px;align-items:center;">
            <input type="text" id="saveFolderPath" value="Default" readonly style="flex:1;padding:10px 12px;background:var(--input-bg);border:1px solid var(--border-color);border-radius:8px;color:var(--text-primary);" />
            <button id="changeSaveFolderBtn" style="padding:10px 20px;background:var(--accent-violet);border:none;color:white;border-radius:8px;cursor:pointer;font-weight:600;">Change</button>
          </div>
        </div>
        
        <!-- Theme Section -->
        <div style="background:var(--bg-surface);padding:24px;border-radius:12px;border:1px solid var(--border-color);">
          <h3 style="color:var(--accent-teal);margin:0 0 16px 0;font-size:18px;">🎨 Theme</h3>
          <div style="display:flex;gap:12px;">
            <button class="theme-btn" data-theme="dark" style="flex:1;padding:12px;background:var(--input-bg);border:2px solid var(--border-color);border-radius:8px;cursor:pointer;color:var(--text-primary);font-weight:600;">Dark</button>
            <button class="theme-btn" data-theme="blue" style="flex:1;padding:12px;background:var(--input-bg);border:2px solid var(--border-color);border-radius:8px;cursor:pointer;color:var(--text-primary);font-weight:600;">Blue</button>
            <button class="theme-btn" data-theme="light" style="flex:1;padding:12px;background:var(--input-bg);border:2px solid var(--border-color);border-radius:8px;cursor:pointer;color:var(--text-primary);font-weight:600;">Light</button>
          </div>
        </div>
      </div>
    </div>
  `;
  
  // Setup theme buttons
  document.querySelectorAll('.theme-btn').forEach(btn => {
    if (btn.dataset.theme === state.currentTheme) {
      btn.style.borderColor = 'var(--accent-violet)';
      btn.style.background = 'rgba(74, 58, 232, 0.2)';
    }
    btn.addEventListener('click', () => {
      const theme = btn.dataset.theme;
      state.currentTheme = theme;
      document.documentElement.setAttribute('data-theme', theme);
      window.electron.invoke('update-settings', { 'general.theme': theme });
      
      // Update button styles
      document.querySelectorAll('.theme-btn').forEach(b => {
        b.style.borderColor = 'var(--border-color)';
        b.style.background = 'var(--input-bg)';
      });
      btn.style.borderColor = 'var(--accent-violet)';
      btn.style.background = 'rgba(74, 58, 232, 0.2)';
    });
  });
  
  // Setup save folder button
  el('changeSaveFolderBtn', btn => {
    btn.addEventListener('click', async () => {
      const result = await window.electron.invoke('select-folder');
      if (result && result.path) {
        document.getElementById('saveFolderPath').value = result.path;
        await window.electron.invoke('update-settings', { 'general.saveFolder': result.path });
      }
    });
  });
  
  // Load current settings
  if (state.settings) {
    if (state.settings.general && state.settings.general.saveFolder) {
      el('saveFolderPath', input => input.value = state.settings.general.saveFolder);
    }
    
    // Load hotkeys
    if (state.settings.hotkeys) {
      Object.keys(state.settings.hotkeys).forEach(key => {
        el(`hotkey-${key}`, input => input.value = state.settings.hotkeys[key]);
      });
    }
  }
  
  // Setup hotkey inputs (click to change)
  document.querySelectorAll('[id^="hotkey-"]').forEach(input => {
    input.addEventListener('click', () => {
      input.value = 'Press key...';
      input.style.background = 'var(--accent-violet)';
      input.style.color = 'white';
      
      const handleKeyPress = async (e) => {
        e.preventDefault();
        
        if (e.key === 'Escape') {
          // Cancel
          input.value = state.settings.hotkeys[input.id.replace('hotkey-', '')] || 'Not set';
          input.style.background = 'var(--bg-surface)';
          input.style.color = 'var(--text-primary)';
          document.removeEventListener('keydown', handleKeyPress);
          return;
        }
        
        // Build hotkey string
        const parts = [];
        if (e.ctrlKey) parts.push('Control');
        if (e.shiftKey) parts.push('Shift');
        if (e.altKey) parts.push('Alt');
        if (e.metaKey) parts.push('Meta');
        
        const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
        if (!['Control', 'Shift', 'Alt', 'Meta'].includes(key)) {
          parts.push(key);
        }
        
        const hotkey = parts.join('+');
        input.value = hotkey;
        input.style.background = 'var(--bg-surface)';
        input.style.color = 'var(--text-primary)';
        
        // Save to settings
        const hotkeyName = input.id.replace('hotkey-', '');
        await window.electron.invoke('update-settings', { [`hotkeys.${hotkeyName}`]: hotkey });
        
        // Reload settings
        state.settings = await window.electron.invoke('get-settings');
        updateHotkeyBadges();
        
        document.removeEventListener('keydown', handleKeyPress);
      };
      
      document.addEventListener('keydown', handleKeyPress);
    });
  });
}

function loadResizerView() {
  const mainContent = document.getElementById('mainContent');
  mainContent.innerHTML = `
    <div style="padding:24px;height:calc(100vh - 120px);display:flex;flex-direction:column;gap:16px;overflow:hidden;">
      
      <!-- Page Title -->
      <h2 style="color:var(--text-primary);margin:0;font-size:20px;">Image Resizer & Converter</h2>
      
      <div style="display:flex;gap:20px;flex:1;min-height:0;">
        
        <!-- Left Column: Image Preview -->
        <div style="flex:1;display:flex;flex-direction:column;gap:16px;min-width:0;">
          
          <!-- Load Image Section -->
          <div style="background:var(--bg-surface);border-radius:12px;padding:16px;border:1px solid var(--border-color);">
            <div style="display:flex;gap:8px;margin-bottom:12px;">
              <button id="btnTakeFromHistory" style="background:var(--accent-violet);border:none;color:white;padding:8px 16px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;">Take from History</button>
              <button id="browseImagesBtn" style="background:var(--accent-teal);border:none;color:#080812;padding:8px 16px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;margin-left:auto;">Browse Files (Ctrl+B)</button>
            </div>
            <div id="dropZone" style="border:2px dashed var(--border-color);border-radius:8px;padding:20px;text-align:center;cursor:pointer;transition:all 0.2s;">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.4" style="margin:0 auto 8px;">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="17 8 12 3 7 8"/>
                <line x1="12" y1="3" x2="12" y2="15"/>
              </svg>
              <p style="color:var(--text-muted);font-size:12px;margin:0;">Drag & drop images here</p>
            </div>
            
            <!-- History Panel -->
            <div id="historyPanel" style="display:none;margin-top:12px;padding:12px;background:var(--input-bg);border-radius:6px;max-height:120px;overflow-y:auto;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <h4 style="color:var(--text-primary);margin:0;font-size:12px;">Select from History</h4>
                <button id="btnCloseHistory" style="background:transparent;border:none;color:var(--text-muted);cursor:pointer;font-size:18px;padding:0;width:20px;height:20px;">&times;</button>
              </div>
              <div id="historyPanelThumbnails" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(60px,1fr));gap:8px;">
                <div style="color:var(--text-muted);font-size:11px;">No captures</div>
              </div>
            </div>
          </div>
          
          <!-- Image Preview -->
          <div id="resizerPreview" style="display:none;background:var(--bg-surface);border-radius:12px;padding:16px;border:1px solid var(--border-color);flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;">
            <img id="resizerImage" style="max-width:100%;max-height:180px;object-fit:contain;border-radius:8px;margin-bottom:8px;" />
            <div id="resizerInfo" style="color:var(--text-muted);font-size:11px;text-align:center;margin-bottom:12px;"></div>
            
            <!-- Preview Result -->
            <div id="previewContainer" style="display:none;flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;">
              <h4 style="color:var(--text-primary);margin:0 0 8px 0;font-size:12px;">Preview</h4>
              <img id="resizerPreviewImage" style="max-width:100%;max-height:150px;object-fit:contain;border-radius:6px;margin-bottom:8px;" />
              <div id="resizerPreviewInfo" style="color:var(--text-muted);font-size:11px;text-align:center;"></div>
            </div>
          </div>
          
        </div>
        
        <!-- Right Column: Controls -->
        <div id="resizerControls" style="width:320px;display:none;flex-direction:column;gap:10px;">
          
          <!-- Resize -->
          <div style="background:var(--bg-surface);border-radius:12px;padding:12px;border:1px solid var(--border-color);">
            <h3 style="color:var(--text-primary);margin:0 0 8px 0;font-size:13px;">Resize</h3>
            <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:center;max-width:100%;">
              <input id="resizeWidth" type="number" placeholder="Width" style="padding:6px 8px;background:var(--input-bg);border:1px solid var(--border-color);border-radius:6px;color:var(--text-primary);font-size:12px;min-width:0;width:100%;" />
              <input id="resizeHeight" type="number" placeholder="Height" style="padding:6px 8px;background:var(--input-bg);border:1px solid var(--border-color);border-radius:6px;color:var(--text-primary);font-size:12px;min-width:0;width:100%;" />
              <button id="lockAspectRatio" style="padding:6px 10px;background:var(--accent-violet);border:none;border-radius:6px;color:white;cursor:pointer;font-size:10px;font-weight:600;flex-shrink:0;">🔒</button>
            </div>
          </div>
          
          <!-- Format -->
          <div style="background:var(--bg-surface);border-radius:12px;padding:12px;border:1px solid var(--border-color);">
            <h3 style="color:var(--text-primary);margin:0 0 8px 0;font-size:13px;">Format</h3>
            <select id="resizeFormat" style="width:100%;padding:7px;background:var(--input-bg);border:1px solid var(--border-color);border-radius:6px;color:var(--text-primary);font-size:12px;cursor:pointer;">
              <option value="image/png">PNG</option>
              <option value="image/jpeg">JPEG</option>
              <option value="image/webp">WebP</option>
              <option value="image/avif">AVIF</option>
              <option value="image/bmp">BMP</option>
              <option value="image/gif">GIF</option>
              <option value="image/x-icon">ICO</option>
              <option value="image/icns">ICNS</option>
            </select>
          </div>
          
          <!-- Compression -->
          <div style="background:var(--bg-surface);border-radius:12px;padding:12px;border:1px solid var(--border-color);">
            <h3 style="color:var(--text-primary);margin:0 0 8px 0;font-size:13px;">Compression</h3>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
              <input type="checkbox" id="compressionToggle" style="width:16px;height:16px;cursor:pointer;" />
              <label style="color:var(--text-muted);font-size:11px;cursor:pointer;" for="compressionToggle">Compress to target size</label>
            </div>
            <div id="compressionControls" style="display:none;">
              <div style="display:grid;grid-template-columns:1fr auto;gap:8px;">
                <input id="targetSize" type="number" min="1" placeholder="Target" style="padding:6px 8px;background:var(--input-bg);border:1px solid var(--border-color);border-radius:6px;color:var(--text-primary);font-size:12px;" />
                <select id="sizeUnit" style="padding:6px 8px;background:var(--input-bg);border:1px solid var(--border-color);border-radius:6px;color:var(--text-primary);font-size:12px;cursor:pointer;">
                  <option value="kb">KB</option>
                  <option value="mb">MB</option>
                </select>
              </div>
            </div>
            <div id="compressionMessage" style="margin-top:8px;padding:8px;border-radius:6px;display:none;font-size:10px;"></div>
          </div>
          
          <!-- Action Buttons -->
          <div style="display:flex;flex-direction:column;gap:8px;">
            <button id="resizePreview" style="background:var(--accent-teal);border:none;color:#080812;padding:10px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;">Apply (Ctrl+P)</button>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <button id="resizeApply" style="background:var(--accent-violet);border:none;color:white;padding:8px;border-radius:6px;cursor:pointer;font-size:11px;font-weight:600;display:none;">Download</button>
              <button id="resizeCopy" style="background:transparent;border:1px solid var(--border-color);color:var(--text-primary);padding:8px;border-radius:6px;cursor:pointer;font-size:11px;display:none;">Copy</button>
            </div>
            <button id="resizeReset" style="background:transparent;border:1px solid var(--border-color);color:var(--text-muted);padding:8px;border-radius:6px;cursor:pointer;font-size:11px;">Reset</button>
          </div>
          
        </div>
      </div>
    </div>
  `;

  setupResizer();
}

function loadKeyboardGuideView() {
  const mainContent = document.getElementById('mainContent');
  mainContent.innerHTML = `
    <div style="padding:32px;max-width:900px;margin:0 auto;overflow-y:auto;height:calc(100vh - 120px);">
      <h2 style="color:var(--text-primary);margin-bottom:16px;font-size:24px;">📖 User Guide</h2>
      <p style="color:var(--text-muted);margin-bottom:32px;font-size:14px;">Complete guide to using Klipshot - screenshot capture and image editing tool</p>
      
      <div style="display:flex;flex-direction:column;gap:24px;">
        
        <!-- Getting Started -->
        <div style="background:var(--bg-surface);padding:24px;border-radius:12px;border:1px solid var(--border-color);">
          <h3 style="color:var(--accent-violet);margin:0 0 16px 0;font-size:18px;">🚀 Getting Started</h3>
          <div style="color:var(--text-muted);font-size:13px;line-height:1.8;">
            <p style="margin-bottom:12px;">Klipshot is a powerful screenshot and image editing tool with three main sections:</p>
            <ul style="margin-left:20px;margin-bottom:12px;">
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Screenshot Page:</strong> Capture screenshots, view history, and manage your captures</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Image Resizer & Converter:</strong> Resize, convert formats, and compress images</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">User Guide:</strong> This page - complete documentation and keyboard shortcuts</li>
            </ul>
            <p style="margin-bottom:12px;"><strong style="color:var(--accent-teal);">Pro Tip:</strong> All capture shortcuts (F6, F7, F9) work globally - even when Klipshot is minimized or you're in another application!</p>
          </div>
        </div>
        
        <!-- Capture Modes -->
        <div style="background:var(--bg-surface);padding:24px;border-radius:12px;border:1px solid var(--border-color);">
          <h3 style="color:var(--accent-violet);margin:0 0 16px 0;font-size:18px;">📸 Screenshot Capture Modes</h3>
          <p style="color:var(--text-muted);font-size:13px;margin-bottom:16px;">Three ways to capture your screen - all open a preview window with annotation tools</p>
          <div style="display:grid;gap:12px;">
            <div style="padding:16px;background:var(--input-bg);border-radius:8px;border-left:4px solid var(--accent-violet);">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <div style="color:var(--text-primary);font-weight:600;font-size:15px;">Region Capture</div>
                <kbd style="background:var(--bg-surface);padding:6px 14px;border-radius:6px;color:var(--accent-violet);font-size:13px;font-weight:600;border:1px solid var(--border-color);">F6</kbd>
              </div>
              <div style="color:var(--text-muted);font-size:12px;line-height:1.6;">
                <strong style="color:var(--text-primary);">How to use:</strong><br/>
                1. Press F6 anywhere (works globally, even outside Klipshot)<br/>
                2. Click and drag to select the area you want to capture<br/>
                3. Release mouse to capture the selected region<br/>
                4. Preview window opens with annotation tools<br/>
                5. Edit with pen, highlighter, text, or eraser<br/>
                6. Save (Ctrl+S) or Copy (Ctrl+C) when done
              </div>
            </div>
            <div style="padding:16px;background:var(--input-bg);border-radius:8px;border-left:4px solid var(--accent-teal);">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <div style="color:var(--text-primary);font-weight:600;font-size:15px;">Fullscreen Capture</div>
                <kbd style="background:var(--bg-surface);padding:6px 14px;border-radius:6px;color:var(--accent-teal);font-size:13px;font-weight:600;border:1px solid var(--border-color);">F7</kbd>
              </div>
              <div style="color:var(--text-muted);font-size:12px;line-height:1.6;">
                <strong style="color:var(--text-primary);">How to use:</strong><br/>
                1. Press F7 to instantly capture your entire screen<br/>
                2. Preview window opens automatically with your screenshot<br/>
                3. Use annotation tools to highlight important areas<br/>
                4. Add text notes or draw with pen/highlighter<br/>
                5. Save or copy to clipboard when finished
              </div>
            </div>
            <div style="padding:16px;background:var(--input-bg);border-radius:8px;border-left:4px solid var(--accent-violet);">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <div style="color:var(--text-primary);font-weight:600;font-size:15px;">Window Capture</div>
                <kbd style="background:var(--bg-surface);padding:6px 14px;border-radius:6px;color:var(--accent-violet);font-size:13px;font-weight:600;border:1px solid var(--border-color);">F9</kbd>
              </div>
              <div style="color:var(--text-muted);font-size:12px;line-height:1.6;">
                <strong style="color:var(--text-primary);">How to use:</strong><br/>
                1. Press F9 to open the window selector<br/>
                2. Click on any open window to capture it<br/>
                3. Preview window opens with the captured window<br/>
                4. Annotate and edit as needed<br/>
                5. Save or copy your screenshot
              </div>
            </div>
          </div>
        </div>
        
        <!-- Capture History -->
        <div style="background:var(--bg-surface);padding:24px;border-radius:12px;border:1px solid var(--border-color);">
          <h3 style="color:var(--accent-teal);margin:0 0 16px 0;font-size:18px;">📚 Capture History & Management</h3>
          <div style="color:var(--text-muted);font-size:13px;line-height:1.8;margin-bottom:16px;">
            <p style="margin-bottom:12px;"><strong style="color:var(--text-primary);">Your captures are automatically saved and persist across app restarts!</strong></p>
            <ul style="margin-left:20px;">
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">View History:</strong> All captures appear in the Screenshot page (left panel)</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Persistent Storage:</strong> History saves automatically and stays until you remove it</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Remove Individual Items:</strong> Hover over any capture to see X button - click to delete</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Clear All:</strong> Click "Clear All" button at the top to remove entire history</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">View Captures:</strong> Click any thumbnail to display it in Current Capture panel</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Edit in Resizer:</strong> Click "Use in Resizer" button to edit any capture</li>
            </ul>
          </div>
        </div>
        
        <!-- Screenshot Page -->
        <div style="background:var(--bg-surface);padding:24px;border-radius:12px;border:1px solid var(--border-color);">
          <h3 style="color:var(--accent-violet);margin:0 0 16px 0;font-size:18px;">🖼️ Screenshot Page</h3>
          <div style="color:var(--text-muted);font-size:13px;line-height:1.8;margin-bottom:16px;">
            <p style="margin-bottom:12px;"><strong style="color:var(--text-primary);">Main hub for capturing and managing screenshots:</strong></p>
            <ul style="margin-left:20px;">
              <li style="margin-bottom:8px;">Left panel shows Capture History with thumbnails</li>
              <li style="margin-bottom:8px;">Right panel displays Current Capture with preview</li>
              <li style="margin-bottom:8px;">Bottom has three capture buttons (Region, Fullscreen, Window)</li>
              <li style="margin-bottom:8px;">Copy current capture to clipboard or save to folder</li>
              <li style="margin-bottom:8px;">Start new capture with Ctrl+N shortcut</li>
            </ul>
          </div>
          <h4 style="color:var(--accent-violet);margin:16px 0 12px 0;font-size:15px;">Keyboard Shortcuts:</h4>
          <div style="display:grid;gap:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">New Capture (Region)</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">Ctrl+N</kbd>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Copy to Clipboard</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">Ctrl+C</kbd>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Save to Folder</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">Ctrl+S</kbd>
            </div>
          </div>
        </div>
        
        <!-- Image Resizer Page -->
        <div style="background:var(--bg-surface);padding:24px;border-radius:12px;border:1px solid var(--border-color);">
          <h3 style="color:var(--accent-teal);margin:0 0 16px 0;font-size:18px;">🔧 Image Resizer & Converter</h3>
          <div style="color:var(--text-muted);font-size:13px;line-height:1.8;margin-bottom:16px;">
            <p style="margin-bottom:12px;"><strong style="color:var(--text-primary);">Powerful image editing and conversion tools:</strong></p>
            <ul style="margin-left:20px;">
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Load Images:</strong> Browse files (Ctrl+B) or use "Use in Resizer" from history</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Resize:</strong> Change width/height - lock aspect ratio button maintains proportions</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Convert Formats:</strong> PNG, JPEG, WebP, AVIF, BMP, GIF, ICO, ICNS</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Compress:</strong> Enable compression and set target size (KB/MB)</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Smart Compression:</strong> Automatically reduces dimensions if needed to reach target size</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Preview:</strong> Click "Apply" (Ctrl+P) to see changes before saving</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Save:</strong> Download (Ctrl+S) or Copy to clipboard (Ctrl+C)</li>
            </ul>
          </div>
          <h4 style="color:var(--accent-teal);margin:16px 0 12px 0;font-size:15px;">Keyboard Shortcuts:</h4>
          <div style="display:grid;gap:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Browse Files</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">Ctrl+B</kbd>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Apply Changes (Preview)</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">Ctrl+P</kbd>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Download</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">Ctrl+S</kbd>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Copy to Clipboard</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">Ctrl+C</kbd>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Reset to Original</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">Ctrl+Z</kbd>
            </div>
          </div>
        </div>
        
        <!-- Preview Window -->
        <div style="background:var(--bg-surface);padding:24px;border-radius:12px;border:1px solid var(--border-color);">
          <h3 style="color:var(--accent-violet);margin:0 0 16px 0;font-size:18px;">✏️ Preview Window & Annotation Tools</h3>
          <div style="color:var(--text-muted);font-size:13px;line-height:1.8;margin-bottom:16px;">
            <p style="margin-bottom:12px;"><strong style="color:var(--text-primary);">The preview window opens after captures (F6, F7, F9) with powerful annotation tools:</strong></p>
            <ul style="margin-left:20px;">
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Pen Tool (P):</strong> Draw freehand lines - adjust size (1-50px) and opacity (10-100%)</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Highlighter (H):</strong> Semi-transparent highlighting - perfect for emphasis</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Eraser (E):</strong> Remove annotations - adjust eraser size</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Text Tool (T):</strong> Add text - type in dialog, drag to position, double-click to finalize</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Color Picker:</strong> Choose any color for your annotations</li>
              <li style="margin-bottom:8px;"><strong style="color:var(--text-primary);">Size & Opacity Sliders:</strong> Precise control over tool settings</li>
            </ul>
          </div>
          <h4 style="color:var(--accent-violet);margin:16px 0 12px 0;font-size:15px;">Keyboard Shortcuts:</h4>
          <div style="display:grid;gap:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Pen Tool</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">P</kbd>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Highlighter Tool</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">H</kbd>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Eraser Tool</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">E</kbd>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Text Tool</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">T</kbd>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Save</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">Ctrl+S</kbd>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Copy to Clipboard</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">Ctrl+C</kbd>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">New Capture</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">Ctrl+N</kbd>
            </div>
          </div>
        </div>
        
        <!-- General -->
        <div style="background:var(--bg-surface);padding:24px;border-radius:12px;border:1px solid var(--border-color);">
          <h3 style="color:var(--accent-teal);margin:0 0 16px 0;font-size:18px;">⚙️ General Shortcuts</h3>
          <div style="display:grid;gap:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:var(--input-bg);border-radius:8px;">
              <span style="color:var(--text-primary);">Cancel Capture / Close Dialog</span>
              <kbd style="background:var(--bg-surface);padding:8px 16px;border-radius:6px;color:var(--text-primary);font-size:14px;border:1px solid var(--border-color);">Escape</kbd>
            </div>
          </div>
        </div>
        
      </div>
    </div>
  `;
}

let resizerImage = null;
let resizerOriginalWidth = 0;
let resizerOriginalHeight = 0;
let resizerOriginalFileSize = 0;
let resizerOriginalFileName = '';
let currentOptimizationId = 0;
let isOptimizing = false;
let autoPreviewEnabled = false;

// Load image into resizer from dataUrl (used by "Use in Resizer" button)
function loadImageInResizer(dataUrl, fileName = 'capture.png') {
  const img = new Image();
  img.onload = () => {
    resizerImage = img;
    resizerOriginalWidth = img.naturalWidth;
    resizerOriginalHeight = img.naturalHeight;
    resizerOriginalFileName = fileName;
    
    // Estimate file size from dataUrl
    const base64Length = dataUrl.split(',')[1].length;
    resizerOriginalFileSize = (base64Length * 0.75); // Approximate bytes
    
    showResizerControls();
  };
  img.src = dataUrl;
}

function showResizerControls() {
  // Hide drop zone and history panel
  const dropZone = document.getElementById('dropZone');
  if (dropZone) dropZone.style.display = 'none';
  
  const historyPanel = document.getElementById('historyPanel');
  if (historyPanel) historyPanel.style.display = 'none';
  
  const resizerPreview = document.getElementById('resizerPreview');
  if (resizerPreview) {
    resizerPreview.style.display = 'flex';
  }
  
  const resizerControls = document.getElementById('resizerControls');
  if (resizerControls) {
    resizerControls.style.display = 'flex';
  }
  
  const resizerImg = document.getElementById('resizerImage');
  if (resizerImg && resizerImage) {
    resizerImg.src = resizerImage.src;
  }
  
  const resizerInfo = document.getElementById('resizerInfo');
  if (resizerInfo) {
    const sizeKB = (resizerOriginalFileSize / 1024).toFixed(2);
    resizerInfo.textContent = `${resizerOriginalFileName} - ${resizerOriginalWidth} × ${resizerOriginalHeight} - ${sizeKB} KB`;
  }
  
  // Reset preview container
  const previewContainer = document.getElementById('previewContainer');
  if (previewContainer) previewContainer.style.display = 'none';
  
  // Reset action buttons
  const applyBtn = document.getElementById('resizeApply');
  const copyBtn = document.getElementById('resizeCopy');
  if (applyBtn) applyBtn.style.display = 'none';
  if (copyBtn) copyBtn.style.display = 'none';
  
  // Set dimension inputs
  const widthInput = document.getElementById('resizeWidth');
  const heightInput = document.getElementById('resizeHeight');
  if (widthInput) widthInput.value = resizerOriginalWidth;
  if (heightInput) heightInput.value = resizerOriginalHeight;
}

// Helper function to convert canvas to ICO format
async function canvasToICO(canvas) {
  // ICO format supports multiple sizes, we'll create a single-size ICO
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  const arrayBuffer = await blob.arrayBuffer();
  const pngData = new Uint8Array(arrayBuffer);
  
  // Create ICO header (6 bytes) + directory entry (16 bytes) + PNG data
  const icoSize = 6 + 16 + pngData.length;
  const ico = new Uint8Array(icoSize);
  
  // ICO Header
  ico[0] = 0; ico[1] = 0; // Reserved
  ico[2] = 1; ico[3] = 0; // Type: 1 = ICO
  ico[4] = 1; ico[5] = 0; // Number of images: 1
  
  // Directory Entry
  const width = canvas.width > 255 ? 0 : canvas.width; // 0 means 256
  const height = canvas.height > 255 ? 0 : canvas.height;
  ico[6] = width;  // Width
  ico[7] = height; // Height
  ico[8] = 0;      // Color palette (0 = no palette)
  ico[9] = 0;      // Reserved
  ico[10] = 1; ico[11] = 0; // Color planes
  ico[12] = 32; ico[13] = 0; // Bits per pixel
  
  // Size of image data
  const dataSize = pngData.length;
  ico[14] = dataSize & 0xFF;
  ico[15] = (dataSize >> 8) & 0xFF;
  ico[16] = (dataSize >> 16) & 0xFF;
  ico[17] = (dataSize >> 24) & 0xFF;
  
  // Offset to image data (6 + 16 = 22)
  ico[18] = 22; ico[19] = 0; ico[20] = 0; ico[21] = 0;
  
  // Copy PNG data
  ico.set(pngData, 22);
  
  return new Blob([ico], { type: 'image/x-icon' });
}

// Helper function to convert canvas to ICNS format (simplified - single size)
async function canvasToICNS(canvas) {
  // ICNS is complex, we'll create a simple version with one size
  // For production, you'd want multiple sizes (16, 32, 64, 128, 256, 512, 1024)
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  const arrayBuffer = await blob.arrayBuffer();
  const pngData = new Uint8Array(arrayBuffer);
  
  // Determine icon type based on size
  let iconType = 'ic10'; // 1024x1024 retina
  if (canvas.width <= 16) iconType = 'icp4';
  else if (canvas.width <= 32) iconType = 'icp5';
  else if (canvas.width <= 64) iconType = 'icp6';
  else if (canvas.width <= 128) iconType = 'ic07';
  else if (canvas.width <= 256) iconType = 'ic08';
  else if (canvas.width <= 512) iconType = 'ic09';
  
  // ICNS file header (8 bytes) + icon entry header (8 bytes) + PNG data
  const icnsSize = 8 + 8 + pngData.length;
  const icns = new Uint8Array(icnsSize);
  
  // ICNS file header
  icns[0] = 0x69; icns[1] = 0x63; icns[2] = 0x6E; icns[3] = 0x73; // 'icns'
  icns[4] = (icnsSize >> 24) & 0xFF;
  icns[5] = (icnsSize >> 16) & 0xFF;
  icns[6] = (icnsSize >> 8) & 0xFF;
  icns[7] = icnsSize & 0xFF;
  
  // Icon entry header
  const typeBytes = new TextEncoder().encode(iconType);
  icns.set(typeBytes, 8); // Icon type (4 bytes)
  const entrySize = 8 + pngData.length;
  icns[12] = (entrySize >> 24) & 0xFF;
  icns[13] = (entrySize >> 16) & 0xFF;
  icns[14] = (entrySize >> 8) & 0xFF;
  icns[15] = entrySize & 0xFF;
  
  // Copy PNG data
  icns.set(pngData, 16);
  
  return new Blob([icns], { type: 'image/icns' });
}

function setupResizer() {
  const dropZone = document.getElementById('dropZone');
  const browseBtn = document.getElementById('browseImagesBtn');
  const btnTakeFromHistory = document.getElementById('btnTakeFromHistory');
  const btnCloseHistory = document.getElementById('btnCloseHistory');
  const historyPanel = document.getElementById('historyPanel');
  const compressionToggle = document.getElementById('compressionToggle');
  const compressionControls = document.getElementById('compressionControls');
  const compressionMessage = document.getElementById('compressionMessage');
  
  if (!dropZone) return;

  // Drag and drop
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.style.borderColor = 'var(--accent-violet)';
    dropZone.style.background = 'rgba(74, 58, 232, 0.05)';
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.style.borderColor = 'var(--border-color)';
    dropZone.style.background = 'transparent';
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.style.borderColor = 'var(--border-color)';
    dropZone.style.background = 'transparent';
    const files = e.dataTransfer.files;
    if (files.length > 0) loadResizerFile(files[0]);
  });

  // Browse button
  if (browseBtn) {
    browseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = (ev) => {
        if (ev.target.files.length > 0) loadResizerFile(ev.target.files[0]);
      };
      input.click();
    });
  }
  
  // Take from History button
  if (btnTakeFromHistory) {
    btnTakeFromHistory.addEventListener('click', () => {
      if (state.captureHistory.length === 0) {
        showCompressionMessage('No captures in history', 'error');
        return;
      }
      historyPanel.style.display = 'block';
      renderHistoryPanel();
    });
  }
  
  if (btnCloseHistory) {
    btnCloseHistory.addEventListener('click', () => {
      historyPanel.style.display = 'none';
    });
  }
  
  // Compression toggle
  if (compressionToggle) {
    compressionToggle.addEventListener('change', () => {
      if (compressionControls) {
        compressionControls.style.display = compressionToggle.checked ? 'flex' : 'none';
      }
      if (compressionMessage) {
        compressionMessage.style.display = 'none';
      }
    });
  }

  // Aspect ratio lock
  let aspectRatioLocked = true;
  const lockBtn = document.getElementById('lockAspectRatio');
  if (lockBtn) {
    lockBtn.addEventListener('click', () => {
      aspectRatioLocked = !aspectRatioLocked;
      lockBtn.textContent = aspectRatioLocked ? '🔒 LOCK' : '🔓 UNLOCK';
      lockBtn.style.background = aspectRatioLocked ? 'var(--accent-violet)' : 'var(--input-bg)';
    });
  }
  
  // Width/Height inputs with aspect ratio
  const resizeWidth = document.getElementById('resizeWidth');
  const resizeHeight = document.getElementById('resizeHeight');
  
  if (resizeWidth && resizeHeight) {
    resizeWidth.addEventListener('input', () => {
      if (aspectRatioLocked && resizerOriginalWidth && resizerOriginalHeight) {
        const w = parseInt(resizeWidth.value) || 0;
        if (w > 0) resizeHeight.value = Math.round(w * (resizerOriginalHeight / resizerOriginalWidth));
      }
    });
    
    resizeHeight.addEventListener('input', () => {
      if (aspectRatioLocked && resizerOriginalWidth && resizerOriginalHeight) {
        const h = parseInt(resizeHeight.value) || 0;
        if (h > 0) resizeWidth.value = Math.round(h * (resizerOriginalWidth / resizerOriginalHeight));
      }
    });
  }
  
  // Apply & Preview button
  const previewBtn = document.getElementById('resizePreview');
  if (previewBtn) {
    previewBtn.addEventListener('click', () => {
      if (validateAndApply()) {
        updateResizerPreview();
        document.getElementById('previewContainer').style.display = 'block';
        document.getElementById('resizeApply').style.display = 'inline-block';
        document.getElementById('resizeCopy').style.display = 'inline-block';
      }
    });
  }
  
  // Download button
  const applyBtn = document.getElementById('resizeApply');
  if (applyBtn) {
    applyBtn.addEventListener('click', resizeAndDownload);
  }
  
  // Copy button
  const copyBtn = document.getElementById('resizeCopy');
  if (copyBtn) {
    copyBtn.addEventListener('click', resizeAndCopy);
  }
  
  // Reset button
  const resetBtn = document.getElementById('resizeReset');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      document.getElementById('dropZone').style.display = 'block';
      document.getElementById('resizerPreview').style.display = 'none';
      document.getElementById('previewContainer').style.display = 'none';
      resizerImage = null;
    });
  }
}

function renderHistoryPanel() {
  const container = document.getElementById('historyPanelThumbnails');
  if (!container) return;
  
  if (state.captureHistory.length === 0) {
    container.innerHTML = '<div style="color:var(--text-muted);font-size:11px;grid-column:1/-1;text-align:center;">No captures in history</div>';
    return;
  }
  
  container.innerHTML = '';
  state.captureHistory.forEach((capture, index) => {
    const img = document.createElement('img');
    img.src = capture.dataUrl;
    img.style.cssText = 'width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:4px;cursor:pointer;border:2px solid var(--border-color);transition:border-color 0.2s;';
    img.addEventListener('click', () => {
      loadImageInResizer(capture.dataUrl, `capture_${index + 1}.png`);
      document.getElementById('historyPanel').style.display = 'none';
    });
    img.addEventListener('mouseenter', () => img.style.borderColor = 'var(--accent-violet)');
    img.addEventListener('mouseleave', () => img.style.borderColor = 'var(--border-color)');
    container.appendChild(img);
  });
}

function validateAndApply() {
  const compressionToggle = document.getElementById('compressionToggle');
  if (!compressionToggle || !compressionToggle.checked) {
    return true; // No compression, just resize
  }
  
  const targetSize = parseFloat(document.getElementById('targetSize').value);
  const sizeUnit = document.getElementById('sizeUnit').value;
  
  if (!targetSize || targetSize <= 0) {
    showCompressionMessage('Please enter a valid target size', 'error');
    return false;
  }
  
  const targetKB = sizeUnit === 'mb' ? targetSize * 1024 : targetSize;
  const originalKB = resizerOriginalFileSize / 1024;
  
  // Validation 1: Target must be smaller than original
  if (targetKB >= originalKB) {
    showCompressionMessage(`Target must be smaller than original (${originalKB.toFixed(2)} KB)`, 'error');
    return false;
  }
  
  // Validation 2: Auto-switch MB to KB if file is small
  if (sizeUnit === 'mb' && originalKB < 1024) {
    document.getElementById('sizeUnit').value = 'kb';
    document.getElementById('targetSize').value = targetKB;
    showCompressionMessage(`File is ${originalKB.toFixed(2)} KB — switched unit to KB automatically`, 'info');
    return false; // User needs to review
  }
  
  return true;
}

function showCompressionMessage(message, type) {
  const msgEl = document.getElementById('compressionMessage');
  if (!msgEl) return;
  
  msgEl.textContent = message;
  msgEl.style.display = 'block';
  msgEl.style.background = type === 'error' ? 'rgba(239, 68, 68, 0.1)' : 
                           type === 'warning' ? 'rgba(251, 191, 36, 0.1)' : 
                           'rgba(59, 130, 246, 0.1)';
  msgEl.style.color = type === 'error' ? '#EF4444' : 
                      type === 'warning' ? '#FBB F24' : 
                      '#3B82F6';
  msgEl.style.border = `1px solid ${type === 'error' ? '#EF4444' : type === 'warning' ? '#FBBF24' : '#3B82F6'}`;
}

function loadResizerFile(file) {
  if (!file.type.startsWith('image/')) return;

  resizerOriginalFileName = file.name;
  resizerOriginalFileSize = file.size;

  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      resizerImage = img;
      resizerOriginalWidth = img.naturalWidth;
      resizerOriginalHeight = img.naturalHeight;

      showResizerControls();
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function updateResizerPreview() {
  if (!resizerImage) return;
  
  // Cancel any ongoing optimization
  currentOptimizationId++;
  const myOptimizationId = currentOptimizationId;

  let w = parseInt(document.getElementById('resizeWidth').value) || resizerOriginalWidth;
  let h = parseInt(document.getElementById('resizeHeight').value) || resizerOriginalHeight;
  let format = document.getElementById('resizeFormat').value;
  
  // Check if compression is enabled
  const compressionToggle = document.getElementById('compressionToggle');
  const compressionEnabled = compressionToggle && compressionToggle.checked;
  let targetSizeBytes = null;
  
  if (compressionEnabled) {
    const targetSize = parseFloat(document.getElementById('targetSize').value);
    const sizeUnit = document.getElementById('sizeUnit').value;
    if (targetSize && targetSize > 0) {
      targetSizeBytes = sizeUnit === 'mb' ? targetSize * 1024 * 1024 : targetSize * 1024;
    }
  }
  
  console.log('[Resizer] Generating preview:', w + 'x' + h, format, compressionEnabled ? `target: ${targetSizeBytes} bytes` : 'no compression');
  
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(resizerImage, 0, 0, w, h);

  const supportedFormats = ['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/bmp', 'image/gif', 'image/x-icon', 'image/icns'];
  const actualFormat = supportedFormats.includes(format) ? format : 'image/png';
  
  // Handle ICO and ICNS formats specially
  if (actualFormat === 'image/x-icon') {
    // Create ICO file
    canvasToICO(canvas).then(icoBlob => {
      if (icoBlob && myOptimizationId === currentOptimizationId) {
        // For preview, show PNG version (browsers can't display ICO directly)
        canvas.toBlob((pngBlob) => {
          if (pngBlob) {
            // Store ICO blob for download, but show PNG preview
            window.currentResizerBlob = icoBlob;
            displayPreview(pngBlob, w, h, format);
          }
        }, 'image/png');
      }
    });
  } else if (actualFormat === 'image/icns') {
    // Create ICNS file
    canvasToICNS(canvas).then(icnsBlob => {
      if (icnsBlob && myOptimizationId === currentOptimizationId) {
        // For preview, show PNG version (browsers can't display ICNS directly)
        canvas.toBlob((pngBlob) => {
          if (pngBlob) {
            // Store ICNS blob for download, but show PNG preview
            window.currentResizerBlob = icnsBlob;
            displayPreview(pngBlob, w, h, format);
          }
        }, 'image/png');
      }
    });
  } else if (compressionEnabled && targetSizeBytes) {
    // Compression mode - binary search for optimal quality
    compressToTargetSize(canvas, actualFormat, targetSizeBytes, myOptimizationId).then(result => {
      if (result && myOptimizationId === currentOptimizationId) {
        window.currentResizerBlob = result.blob;
        displayPreview(result.blob, result.width, result.height, format);
        
        // Show compression result message
        const achievedKB = (result.blob.size / 1024).toFixed(1);
        const targetKB = (targetSizeBytes / 1024).toFixed(1);
        
        if (result.blob.size <= targetSizeBytes) {
          if (result.width !== w || result.height !== h) {
            showCompressionMessage(`✓ Compressed to ${achievedKB} KB at ${result.width}×${result.height} (target: ${targetKB} KB)`, 'info');
          } else {
            showCompressionMessage(`✓ Compressed to ${achievedKB} KB (target: ${targetKB} KB)`, 'info');
          }
        } else {
          const diffKB = ((result.blob.size - targetSizeBytes) / 1024).toFixed(1);
          if (result.width === 20 || result.height === 20) {
            showCompressionMessage(`⚠ Minimum dimensions reached (${result.width}×${result.height}). Closest: ${achievedKB} KB (target: ${targetKB} KB)`, 'warning');
          } else {
            showCompressionMessage(`⚠ Closest: ${achievedKB} KB at ${result.width}×${result.height} (target: ${targetKB} KB, diff: +${diffKB} KB)`, 'warning');
          }
        }
      }
    });
  } else {
    // Standard formats without compression
    const quality = 0.92; // Fixed quality at 92%
    canvas.toBlob((blob) => {
      if (!blob || myOptimizationId !== currentOptimizationId) return;
      window.currentResizerBlob = blob; // Store for download
      displayPreview(blob, w, h, format);
    }, actualFormat, quality);
  }
}

// Binary search to find optimal quality for target file size
// If quality alone can't reach target, reduce dimensions
async function compressToTargetSize(canvas, format, targetBytes, optimizationId) {
  return new Promise((resolve) => {
    let currentWidth = canvas.width;
    let currentHeight = canvas.height;
    const aspectRatio = currentWidth / currentHeight;
    
    // Try with original dimensions first
    tryCompressionWithDimensions(canvas, format, targetBytes, currentWidth, currentHeight, optimizationId)
      .then(result => {
        if (result.blob.size <= targetBytes * 1.02) {
          // Success! Within 2% of target
          resolve(result);
        } else {
          // Need to reduce dimensions
          reduceAndCompress();
        }
      });
    
    function reduceAndCompress() {
      // Reduce dimensions by 5% each iteration for finer control
      currentWidth = Math.max(20, Math.floor(currentWidth * 0.95));
      currentHeight = Math.max(20, Math.floor(currentHeight * 0.95));
      
      // Create smaller canvas
      const smallerCanvas = document.createElement('canvas');
      smallerCanvas.width = currentWidth;
      smallerCanvas.height = currentHeight;
      const ctx = smallerCanvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, 0, 0, currentWidth, currentHeight);
      
      tryCompressionWithDimensions(smallerCanvas, format, targetBytes, currentWidth, currentHeight, optimizationId)
        .then(result => {
          if (result.blob.size <= targetBytes || currentWidth <= 20 || currentHeight <= 20) {
            // Either reached target or hit minimum dimensions
            resolve(result);
          } else {
            // Keep reducing
            reduceAndCompress();
          }
        });
    }
  });
}

async function tryCompressionWithDimensions(canvas, format, targetBytes, width, height, optimizationId) {
  return new Promise((resolve) => {
    let minQuality = 0.01;
    let maxQuality = 1.0;
    let bestBlob = null;
    let bestDiff = Infinity;
    let iterations = 0;
    const maxIterations = 20; // Increased iterations for better accuracy
    
    function tryQuality(quality) {
      if (iterations >= maxIterations || optimizationId !== currentOptimizationId) {
        resolve({ blob: bestBlob, quality: quality, width: width, height: height });
        return;
      }
      
      canvas.toBlob((blob) => {
        if (!blob || optimizationId !== currentOptimizationId) {
          resolve({ blob: bestBlob, quality: quality, width: width, height: height });
          return;
        }
        
        iterations++;
        const diff = Math.abs(blob.size - targetBytes);
        
        // Update best result
        if (diff < bestDiff) {
          bestDiff = diff;
          bestBlob = blob;
        }
        
        // If we're within 2% of target, that's good enough
        if (diff < targetBytes * 0.02) {
          resolve({ blob: bestBlob, quality: quality, width: width, height: height });
          return;
        }
        
        // Binary search
        if (blob.size > targetBytes) {
          maxQuality = quality;
        } else {
          minQuality = quality;
        }
        
        const newQuality = (minQuality + maxQuality) / 2;
        
        // If range is too small, we're done
        if (maxQuality - minQuality < 0.005) {
          resolve({ blob: bestBlob, quality: quality, width: width, height: height });
          return;
        }
        
        tryQuality(newQuality);
      }, format, quality);
    }
    
    tryQuality(0.90); // Start with 90% quality
  });
}


function displayPreview(blob, w, h, format) {
  const previewUrl = URL.createObjectURL(blob);
  const previewImg = document.getElementById('resizerPreviewImage');
  const previewInfo = document.getElementById('resizerPreviewInfo');
  
  if (previewImg) {
    previewImg.src = previewUrl;
  }
  
  if (previewInfo) {
    const formatName = format.split('/')[1].toUpperCase();
    const sizeKB = (blob.size / 1024).toFixed(1);
    const sizeMB = (blob.size / 1024 / 1024).toFixed(2);
    const displaySize = blob.size > 1024 * 1024 ? `${sizeMB} MB` : `${sizeKB} KB`;
    previewInfo.textContent = `${w} × ${h} • ${formatName} • ${displaySize}`;
  }
}

async function resizeAndDownload() {
  console.log('[Resizer] Download button clicked');
  
  // Use stored blob if available (for ICO/ICNS), otherwise regenerate
  let blob = window.currentResizerBlob;
  const format = document.getElementById('resizeFormat').value;
  
  if (!blob) {
    console.error('[Resizer] No blob available');
    return;
  }

  // Show loading state
  const applyBtn = document.getElementById('resizeApply');
  const originalText = applyBtn.textContent;
  applyBtn.textContent = 'Saving...';
  applyBtn.disabled = true;
  applyBtn.style.opacity = '0.6';

  // Map format to file extension
  const formatExtMap = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/avif': 'avif',
    'image/bmp': 'bmp',
    'image/gif': 'gif',
    'image/x-icon': 'ico',
    'image/icns': 'icns'
  };
  const ext = formatExtMap[format] || 'png';

  try {
    // Get folder selection
    const folderResult = await window.electron.invoke('select-folder');
      if (!folderResult.success) {
        applyBtn.textContent = originalText;
        applyBtn.disabled = false;
        applyBtn.style.opacity = '1';
        return;
      }

      // Convert blob to dataURL
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target.result;
      
      // Save using IPC
      const result = await window.electron.invoke('save-resized-image', {
        dataUrl: dataUrl,
        format: ext,
        folderPath: folderResult.path
      });

      applyBtn.textContent = originalText;
      applyBtn.disabled = false;
      applyBtn.style.opacity = '1';

      if (result.success) {
        updateStatusBar('✓ Saved: ' + result.filePath);
      } else {
        updateStatusBar('✗ Save failed: ' + (result.error || 'Unknown error'));
      }
    };
    reader.readAsDataURL(blob);
  } catch (err) {
    console.error('[Resizer] Save error:', err);
    updateStatusBar('✗ Save failed: ' + err.message);
    applyBtn.textContent = originalText;
    applyBtn.disabled = false;
    applyBtn.style.opacity = '1';
  }
}

async function resizeAndCopy() {
  if (!resizerImage) return;

  const w = parseInt(document.getElementById('resizeWidth').value) || resizerOriginalWidth;
  const h = parseInt(document.getElementById('resizeHeight').value) || resizerOriginalHeight;
  const format = document.getElementById('resizeFormat').value;
  const quality = 0.92;

  // Show loading state
  const copyBtn = document.getElementById('resizeCopy');
  const originalText = copyBtn.textContent;
  copyBtn.textContent = 'Copying...';
  copyBtn.disabled = true;
  copyBtn.style.opacity = '0.6';

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(resizerImage, 0, 0, w, h);

  // Only use formats that work
  const supportedFormats = ['image/png', 'image/jpeg', 'image/webp', 'image/avif'];
  const actualFormat = supportedFormats.includes(format) ? format : 'image/png';

  canvas.toBlob(async (blob) => {
    if (!blob) {
      updateStatusBar('✗ Error: Failed to create image');
      copyBtn.textContent = originalText;
      copyBtn.disabled = false;
      copyBtn.style.opacity = '1';
      return;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
      updateStatusBar('✓ Copied to clipboard');
    } catch (err) {
      console.error('[Resizer] Copy error:', err);
      updateStatusBar('✗ Copy failed - try downloading instead');
    }
    
    copyBtn.textContent = originalText;
    copyBtn.disabled = false;
    copyBtn.style.opacity = '1';
  }, actualFormat, quality);
}

window.navigateToMain = function() {
  navigateTo('screenshot');
};

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  state.sidebarCollapsed = !state.sidebarCollapsed;
  sidebar.classList.toggle('collapsed', state.sidebarCollapsed);
}

function triggerCapture(type) {
  console.log('[Klipshot] Trigger capture:', type);
  if (type === 'launchBrowser') {
    launchBrowser();
  } else if (type === 'region' || type === 'area') {
    openOverlayForRegion();
  } else if (type === 'fullscreen') {
    captureFullscreen();
  } else if (type === 'browserCapture') {
    captureBrowser();
  } else if (type === 'windowCapture') {
    captureWindow();
  } else {
    openOverlayForRegion();
  }
}

async function launchBrowser() {
  updateStatusBar('Launching Chrome...');

  let timeoutId;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error('Launch timeout')), 15000);
  });

  try {
    const result = await Promise.race([
      window.electron.invoke('launch-chrome'),
      timeoutPromise
    ]);
    clearTimeout(timeoutId);
    if (result.success) {
      updateStatusBar('Chrome launched successfully. Navigate to the page you want to capture, then press F8.');
    } else {
      updateStatusBar('Failed to launch Chrome: ' + (result.error || 'Unknown error'));
    }
  } catch (err) {
    clearTimeout(timeoutId);
    console.error('Launch browser failed:', err);
    updateStatusBar('Failed to launch Chrome: ' + err.message);
  }
}

let captureTimeout = null;
const CAPTURE_TIMEOUT_MS = 30000;

function openOverlayForRegion() {
  updateStatusBar('Select area on screen... (Press ESC to cancel)');
  window.electron.send('show-overlay');
  
  captureTimeout = setTimeout(() => {
    console.log('[Klipshot] Capture timeout - resetting state');
    updateStatusBar('Capture timed out');
    window.electron.send('overlay-cancel');
  }, CAPTURE_TIMEOUT_MS);
}

function clearCaptureTimeout() {
  if (captureTimeout) {
    clearTimeout(captureTimeout);
    captureTimeout = null;
  }
}

async function captureFullscreen() {
  updateStatusBar('Capturing fullscreen...');

  let timeoutId;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error('Fullscreen capture timed out')), 15000);
  });

  try {
    const result = await Promise.race([
      window.electron.invoke('capture-fullscreen'),
      timeoutPromise
    ]);
    clearTimeout(timeoutId);
    handleCaptureComplete(result);
  } catch (err) {
    clearTimeout(timeoutId);
    console.error('Fullscreen capture failed:', err);
    updateStatusBar('Fullscreen capture failed: ' + err.message);
  }
}

async function captureBrowser() {
  updateStatusBar('Launching browser for capture... (Press ESC to cancel)');

  let timeoutId;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error('Browser capture timed out after 60 seconds')), 60000);
  });

  try {
    const result = await Promise.race([
      window.electron.invoke('capture-browser'),
      timeoutPromise
    ]);
    clearTimeout(timeoutId);
    handleCaptureComplete(result);
    updateStatusBar('Browser capture complete');
  } catch (err) {
    clearTimeout(timeoutId);
    console.error('Browser capture failed:', err);
    updateStatusBar('Browser capture failed: ' + err.message);
  }
}

async function captureWindow() {
  updateStatusBar('Opening window selector... (Press ESC to cancel)');

  try {
    await window.electron.invoke('capture-window');
  } catch (err) {
    console.error('Window capture failed:', err);
    updateStatusBar('Window capture failed');
  }
}

function handleCaptureComplete(capture) {
  clearCaptureTimeout();
  
  // Validate capture data
  if (!capture || !capture.dataUrl) {
    console.error('[Klipshot] Invalid capture data received');
    updateStatusBar('Capture failed - invalid data');
    return;
  }

  console.log('[Klipshot] Capture complete:', capture.width, 'x', capture.height);
  
  // Check if this capture already exists in history (prevent duplicates)
  const isDuplicate = state.captureHistory.some(c => c.dataUrl === capture.dataUrl);
  
  if (!isDuplicate) {
    // Store in history
    state.captureHistory.unshift(capture);
    
    // Limit history to 50 items
    if (state.captureHistory.length > 50) {
      state.captureHistory = state.captureHistory.slice(0, 50);
    }
    
    // Save to localStorage
    saveHistoryToStorage();
  }
  
  // Always update current capture
  state.currentCapture = capture;

  // Update status
  updateStatusBar('Capture complete - ' + capture.width + 'x' + capture.height);
  
  // If we're on the screenshot page, update the UI
  if (state.currentView === 'screenshot') {
    updateHistoryStrip();
    showCaptureInPreview(capture);
  }
  
  // Note: Preview window is opened by main process via captureManager.openPreview()
  // We don't need to show anything here - just update history
}

function updateHistoryStrip() {
  const container = document.getElementById('historyThumbnails');
  if (!container) return;
  
  if (state.captureHistory.length === 0) {
    container.innerHTML = '<div style="color:var(--text-muted);font-size:13px;text-align:center;padding:40px 20px;">No captures yet. Press F6, F7 or F9 to capture.</div>';
    return;
  }
  
  container.innerHTML = '';

  state.captureHistory.forEach((capture, index) => {
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-bottom:12px;position:relative;';
    
    // Remove button
    const removeBtn = document.createElement('button');
    removeBtn.innerHTML = '&times;';
    removeBtn.style.cssText = 'position:absolute;top:4px;right:4px;background:rgba(0,0,0,0.7);border:none;color:white;width:24px;height:24px;border-radius:50%;cursor:pointer;font-size:18px;line-height:1;z-index:10;display:none;';
    removeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.captureHistory.splice(index, 1);
      saveHistoryToStorage();
      updateHistoryStrip();
      if (state.currentCapture === capture) {
        state.currentCapture = state.captureHistory[0] || null;
        showCaptureInPreview(state.currentCapture);
      }
    });
    
    const img = document.createElement('img');
    img.src = capture.dataUrl;
    img.style.cssText = 'width:100%;height:180px;object-fit:cover;border-radius:8px;cursor:pointer;border:2px solid ' + (index === 0 ? 'var(--accent-violet)' : 'var(--border-color)') + ';transition:border-color 0.2s;';
    img.alt = 'Capture ' + (index + 1);
    img.addEventListener('click', () => {
      state.currentCapture = capture;
      showCaptureInPreview(capture);
      container.querySelectorAll('img').forEach(i => i.style.borderColor = 'var(--border-color)');
      img.style.borderColor = 'var(--accent-violet)';
    });
    img.addEventListener('mouseenter', () => {
      removeBtn.style.display = 'block';
      if (img.style.borderColor !== 'rgb(74, 58, 232)') {
        img.style.borderColor = 'var(--accent-teal)';
      }
    });
    img.addEventListener('mouseleave', () => {
      removeBtn.style.display = 'none';
      if (img.style.borderColor !== 'rgb(74, 58, 232)') {
        img.style.borderColor = 'var(--border-color)';
      }
    });
    
    const btnUseInResizer = document.createElement('button');
    btnUseInResizer.textContent = 'Use in Resizer';
    btnUseInResizer.style.cssText = 'background:var(--accent-teal);border:none;color:#080812;padding:6px 12px;border-radius:6px;cursor:pointer;font-size:11px;font-weight:600;transition:opacity 0.2s;';
    btnUseInResizer.addEventListener('click', () => {
      loadImageInResizer(capture.dataUrl, `capture_${Date.now()}.png`);
      navigateTo('resizer');
    });
    btnUseInResizer.addEventListener('mouseenter', () => btnUseInResizer.style.opacity = '0.8');
    btnUseInResizer.addEventListener('mouseleave', () => btnUseInResizer.style.opacity = '1');
    
    wrapper.appendChild(removeBtn);
    wrapper.appendChild(img);
    wrapper.appendChild(btnUseInResizer);
    container.appendChild(wrapper);
  });
}

function showCaptureInPreview(capture) {
  const previewImage = document.getElementById('previewImage');
  const placeholder = document.getElementById('placeholderContent');
  const imageInfo = document.getElementById('imageInfo');
  const previewActions = document.getElementById('previewActions');
  
  if (placeholder) {
    placeholder.style.display = 'none';
  }
  
  if (previewImage) {
    previewImage.src = capture.dataUrl;
    previewImage.style.display = 'block';
    previewImage.style.flex = '1';
    previewImage.style.width = 'auto';
    previewImage.style.height = 'auto';
    previewImage.style.maxWidth = '100%';
    previewImage.style.maxHeight = '100%';
    previewImage.style.objectFit = 'contain';
    previewImage.style.margin = '0 auto';
  }
  
  if (imageInfo) {
    imageInfo.textContent = capture.width + ' × ' + capture.height + ' • ' + (capture.format || 'PNG').toUpperCase();
    imageInfo.style.display = 'block';
  }
  
  if (previewActions) {
    previewActions.style.display = 'flex';
  }
}

function showResultPopup(capture) {
  if (state.settings && state.settings.capture && state.settings.capture.showPopup === false) return;

  const popup = document.getElementById('resultPopup');
  const popupImage = document.getElementById('popupImage');
  const popupDimensions = document.getElementById('popupDimensions');
  const popupFormat = document.getElementById('popupFormat');

  popupImage.src = capture.dataUrl;
  popupDimensions.textContent = capture.width + ' x ' + capture.height;
  popupFormat.textContent = capture.format.toUpperCase();
  popup.style.display = 'flex';
}

function setupResultPopup() {
  el('popupClose', b => b.addEventListener('click', () => {
    document.getElementById('resultPopup').style.display = 'none';
  }));

  el('popupDownload', b => b.addEventListener('click', () => {
    if (state.currentCapture) downloadCapture(state.currentCapture);
  }));

  el('popupCopy', b => b.addEventListener('click', () => {
    if (state.currentCapture) copyToClipboard(state.currentCapture);
  }));

  document.querySelectorAll('.annotation-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.annotation-btn').forEach(b => b.classList.remove('active'));
      btn.classList.toggle('active');
      state.activeAnnotationTool = btn.classList.contains('active') ? btn.dataset.tool : null;
      console.log('[Klipshot] Annotation tool:', state.activeAnnotationTool);
      setupAnnotationCanvas();
    });
  });
}

let isDrawing = false;
let lastX = 0;
let lastY = 0;

function setupAnnotationCanvas() {
  const popup = document.getElementById('resultPopup');
  const popupImage = document.getElementById('popupImage');
  const canvas = document.createElement('canvas');

  if (!popup || !popupImage) return;

  const existingCanvas = popup.querySelector('.annotation-canvas');
  if (existingCanvas) existingCanvas.remove();

  if (!state.activeAnnotationTool) return;

  popupImage.onload = () => {
    canvas.width = popupImage.naturalWidth;
    canvas.height = popupImage.naturalHeight;
    canvas.className = 'annotation-canvas';
    canvas.style.cssText = 'position:absolute;top:0;left:0;cursor:crosshair;';
    popup.querySelector('.popup-image-container').style.position = 'relative';
    popup.querySelector('.popup-image-container').appendChild(canvas);

    const ctx = canvas.getContext('2d');
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (state.activeAnnotationTool === 'pen') {
      ctx.strokeStyle = '#FF0000';
      ctx.lineWidth = 3;
    } else if (state.activeAnnotationTool === 'highlight') {
      ctx.strokeStyle = 'rgba(255, 255, 0, 0.4)';
      ctx.lineWidth = 20;
    } else if (state.activeAnnotationTool === 'arrow') {
      ctx.strokeStyle = '#FF0000';
      ctx.lineWidth = 3;
    } else if (state.activeAnnotationTool === 'rect') {
      ctx.strokeStyle = '#00D4AA';
      ctx.lineWidth = 3;
    }

    canvas.addEventListener('mousedown', (e) => {
      isDrawing = true;
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      lastX = (e.clientX - rect.left) * scaleX;
      lastY = (e.clientY - rect.top) * scaleY;
    });

    canvas.addEventListener('mousemove', (e) => {
      if (!isDrawing) return;
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;

      if (state.activeAnnotationTool === 'pen' || state.activeAnnotationTool === 'highlight') {
        ctx.beginPath();
        ctx.moveTo(lastX, lastY);
        ctx.lineTo(x, y);
        ctx.stroke();
        lastX = x;
        lastY = y;
      }
    });

    canvas.addEventListener('mouseup', (e) => {
      if (!isDrawing) return;
      isDrawing = false;
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;

      if (state.activeAnnotationTool === 'arrow') {
        drawArrow(ctx, lastX, lastY, x, y);
      } else if (state.activeAnnotationTool === 'rect') {
        ctx.strokeRect(lastX, lastY, x - lastX, y - lastY);
      }
    });
  };

  if (popupImage.complete && popupImage.naturalWidth > 0) {
    popupImage.dispatchEvent(new Event('load'));
  }
}

function drawArrow(ctx, fromX, fromY, toX, toY) {
  const headLength = 15;
  const angle = Math.atan2(toY - fromY, toX - fromX);

  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(toX - headLength * Math.cos(angle - Math.PI / 6), toY - headLength * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(toX - headLength * Math.cos(angle + Math.PI / 6), toY - headLength * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
}

async function downloadCapture(capture) {
  try {
    // First, let user select folder
    const folderResult = await window.electron.invoke('select-folder');
    if (!folderResult || !folderResult.success) {
      console.log('[Klipshot] Folder selection cancelled');
      return;
    }
    
    // Now save to selected folder
    const result = await window.electron.invoke('save-capture-to-folder', {
      capture: capture,
      folderPath: folderResult.path
    });
    
    if (result.success) {
      updateStatusBar('✓ Saved to ' + result.filePath);
    } else {
      updateStatusBar('✗ Save failed: ' + (result.error || 'Unknown'));
    }
  } catch (err) {
    console.error('[Klipshot] Save error:', err);
    updateStatusBar('✗ Save failed');
  }
}

async function copyToClipboard(capture) {
  try {
    await window.electron.invoke('copy-to-clipboard', capture);
    updateStatusBar('Copied to clipboard');
  } catch (err) {
    updateStatusBar('Copy failed');
  }
}

function updateStatusBar(message) {
  const statusText = document.querySelector('.status-text');
  if (statusText) statusText.textContent = message;
}

function checkFirstLaunch() {
  if (state.settings && state.settings.firstLaunch) {
    document.getElementById('firstLaunchOverlay').style.display = 'flex';
  }
}

function setupGuide() {
  el('gotItBtn', b => b.addEventListener('click', dismissGuide));
  el('dontShowAgain', b => b.addEventListener('change', (e) => {
    if (e.target.checked) window.electron.invoke('update-settings', { firstLaunch: false });
  }));

  document.querySelectorAll('.guide-dot').forEach(dot => {
    dot.addEventListener('click', () => {
      goToGuideStep(parseInt(dot.dataset.dot));
    });
  });
}

function goToGuideStep(step) {
  state.guideStep = step;
  document.querySelectorAll('.guide-step').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.guide-dot').forEach(d => d.classList.remove('active'));
  const stepEl = document.querySelector('.guide-step[data-step="' + step + '"]');
  const dotEl = document.querySelector('.guide-dot[data-dot="' + step + '"]');
  if (stepEl) stepEl.classList.add('active');
  if (dotEl) dotEl.classList.add('active');
}

function dismissGuide() {
  document.getElementById('firstLaunchOverlay').style.display = 'none';
  if (document.getElementById('dontShowAgain').checked) {
    window.electron.invoke('update-settings', { firstLaunch: false });
  }
}

function updateHotkeyBadges() {
  if (state.settings && state.settings.hotkeys) {
    const hk = state.settings.hotkeys;
    const regionBadge = document.querySelector('#navRegion .hotkey-badge');
    const fullscreenBadge = document.querySelector('#navFullscreen .hotkey-badge');
    const browserBadge = document.querySelector('#navBrowser .hotkey-badge');
    if (regionBadge) regionBadge.textContent = hk.region || 'F6';
    if (fullscreenBadge) fullscreenBadge.textContent = hk.fullscreen || 'F7';
    if (browserBadge) browserBadge.textContent = hk.browserCapture || 'F8';
  }
}

function handleKeyboardShortcuts(e) {
  if (e.key === 'Escape') {
    window.electron.send('overlay-cancel');
    const popup = document.getElementById('resultPopup');
    if (popup && popup.style.display === 'flex') {
      popup.style.display = 'none';
    }
  }

  // Ctrl+S - Save/Download (works on both screenshot and resizer pages)
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault();
    if (state.currentView === 'resizer') {
      // On resizer page, trigger download button
      const applyBtn = document.getElementById('resizeApply');
      if (applyBtn && applyBtn.style.display !== 'none') {
        applyBtn.click();
      }
    } else if (state.currentCapture) {
      // On screenshot page, download current capture
      downloadCapture(state.currentCapture);
    }
  }

  // Ctrl+C - Copy to clipboard
  if ((e.ctrlKey || e.metaKey) && e.key === 'c' && document.activeElement.tagName !== 'INPUT') {
    e.preventDefault();
    if (state.currentView === 'resizer') {
      // On resizer page, trigger copy button
      const copyBtn = document.getElementById('resizeCopy');
      if (copyBtn && copyBtn.style.display !== 'none') {
        copyBtn.click();
      }
    } else if (state.currentCapture) {
      // On screenshot page, copy current capture
      copyToClipboard(state.currentCapture);
    }
  }

  // Ctrl+B - Browse files (only on resizer page)
  if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
    e.preventDefault();
    if (state.currentView === 'resizer') {
      const browseBtn = document.getElementById('browseImagesBtn');
      if (browseBtn) {
        browseBtn.click();
      }
    }
  }

  // Ctrl+P - Apply/Preview (only on resizer page)
  if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
    e.preventDefault();
    if (state.currentView === 'resizer') {
      const previewBtn = document.getElementById('resizePreview');
      if (previewBtn) {
        previewBtn.click();
      }
    }
  }

  // Ctrl+Z - Reset (only on resizer page)
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && document.activeElement.tagName !== 'INPUT') {
    e.preventDefault();
    if (state.currentView === 'resizer') {
      const resetBtn = document.getElementById('resizeReset');
      if (resetBtn) {
        resetBtn.click();
      }
    }
  }

  // Ctrl+N - New Capture (triggers region capture on screenshot page)
  if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
    e.preventDefault();
    if (state.currentView === 'screenshot') {
      // Trigger region capture (F6)
      openOverlayForRegion();
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  init().catch(err => console.error('[Klipshot] Fatal init error:', err));
});
