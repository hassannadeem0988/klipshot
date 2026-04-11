const { ipcRenderer } = require('electron');

const SettingsPanel = {
  state: {
    settings: null,
    activeTab: 'general',
    hotkeyEditing: null
  },

  elements: {},

  async init(container) {
    this.container = container;
    this.state.settings = await ipcRenderer.invoke('get-settings');
    this.render();
    this.cacheElements();
    this.bindEvents();
    this.populateFields();
  },

  render() {
    this.container.innerHTML = `
      <div class="settings-container">
        <div class="settings-header">
          <h2>Settings</h2>
          <button class="btn-back" id="settingsBackBtn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="15 18 9 12 15 6"/>
            </svg>
            Back
          </button>
        </div>

        <div class="settings-layout">
          <nav class="settings-tabs">
            <a class="settings-tab active" data-tab="general">General</a>
            <a class="settings-tab" data-tab="capture">Capture</a>
            <a class="settings-tab" data-tab="hotkeys">Hotkeys</a>
            <a class="settings-tab" data-tab="browser">Browser Capture</a>
            <a class="settings-tab" data-tab="resizer">Image Resizer</a>
            <a class="settings-tab" data-tab="about">About</a>
          </nav>

          <div class="settings-content">
            <!-- General Tab -->
            <div class="settings-panel active" id="panel-general">
              <h3>General</h3>

              <div class="setting-item">
                <label class="setting-label">Launch at system startup</label>
                <label class="toggle-switch">
                  <input type="checkbox" id="setting-launchAtStartup">
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div class="setting-item">
                <label class="setting-label">Start minimized to tray</label>
                <label class="toggle-switch">
                  <input type="checkbox" id="setting-startMinimized">
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div class="setting-item">
                <label class="setting-label">Theme</label>
                <div class="theme-selector">
                  <div class="theme-option" data-theme="dark">
                    <div class="theme-preview theme-preview-dark"></div>
                    <span>Dark</span>
                  </div>
                  <div class="theme-option" data-theme="blue">
                    <div class="theme-preview theme-preview-blue"></div>
                    <span>Blue</span>
                  </div>
                  <div class="theme-option" data-theme="light">
                    <div class="theme-preview theme-preview-light"></div>
                    <span>Light</span>
                  </div>
                </div>
              </div>

              <div class="setting-item">
                <label class="setting-label">Check for updates automatically</label>
                <label class="toggle-switch">
                  <input type="checkbox" id="setting-checkUpdates">
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div class="setting-item">
                <label class="setting-label">Language</label>
                <select class="setting-select" id="setting-language">
                  <option value="en">English</option>
                </select>
              </div>
            </div>

            <!-- Capture Tab -->
            <div class="settings-panel" id="panel-capture">
              <h3>Capture</h3>

              <div class="setting-item">
                <label class="setting-label">Default save folder</label>
                <div class="folder-row">
                  <span class="folder-path" id="setting-saveFolderPath">Default</span>
                  <button class="btn-small" id="setting-browseFolder">Browse</button>
                </div>
              </div>

              <div class="setting-item">
                <label class="setting-label">Auto-save all captures</label>
                <label class="toggle-switch">
                  <input type="checkbox" id="setting-autoSave">
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div class="setting-item">
                <label class="setting-label">File name pattern</label>
                <input type="text" class="setting-input" id="setting-fileNamePattern" placeholder="Klipshot_{date}_{time}">
                <span class="setting-hint">Use {date} and {time} as placeholders</span>
              </div>

              <div class="setting-item">
                <label class="setting-label">Default output format</label>
                <select class="setting-select" id="setting-format">
                  <option value="png">PNG</option>
                  <option value="jpg">JPG</option>
                  <option value="webp">WEBP</option>
                  <option value="avif">AVIF</option>
                </select>
              </div>

              <div class="setting-item">
                <label class="setting-label">Default quality: <span id="setting-qualityValue">100%</span></label>
                <input type="range" class="setting-range" id="setting-quality" min="10" max="100" value="100">
              </div>

              <div class="setting-item">
                <label class="setting-label">Include cursor in captures</label>
                <label class="toggle-switch">
                  <input type="checkbox" id="setting-includeCursor">
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div class="setting-item">
                <label class="setting-label">Include window shadow</label>
                <label class="toggle-switch">
                  <input type="checkbox" id="setting-includeShadow">
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div class="setting-item">
                <label class="setting-label">Default capture delay</label>
                <select class="setting-select" id="setting-delay">
                  <option value="none">No Delay</option>
                  <option value="2s">2 seconds</option>
                  <option value="5s">5 seconds</option>
                  <option value="10s">10 seconds</option>
                </select>
              </div>

              <div class="setting-item">
                <label class="setting-label">Show popup after every capture</label>
                <label class="toggle-switch">
                  <input type="checkbox" id="setting-showPopup">
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div class="setting-item">
                <label class="setting-label">Popup auto-dismiss delay</label>
                <select class="setting-select" id="setting-popupAutoDismiss">
                  <option value="10s">10 seconds</option>
                  <option value="30s">30 seconds</option>
                  <option value="60s">60 seconds</option>
                  <option value="Never">Never</option>
                </select>
              </div>

              <div class="setting-item">
                <label class="setting-label">Popup default position</label>
                <select class="setting-select" id="setting-popupPosition">
                  <option value="bottom-right">Bottom Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="top-right">Top Right</option>
                  <option value="center">Center</option>
                </select>
              </div>
            </div>

            <!-- Hotkeys Tab -->
            <div class="settings-panel" id="panel-hotkeys">
              <h3>Hotkeys</h3>
              <p class="settings-description">Click "Change" and press your desired key combination.</p>

              <div class="hotkey-list" id="hotkeyList">
                <div class="hotkey-item">
                  <span class="hotkey-label">Capture Region</span>
                  <span class="hotkey-value" id="hk-region">F6</span>
                  <button class="btn-small hotkey-change" data-key="region">Change</button>
                </div>
                <div class="hotkey-item">
                  <span class="hotkey-label">Capture Fullscreen</span>
                  <span class="hotkey-value" id="hk-fullscreen">F7</span>
                  <button class="btn-small hotkey-change" data-key="fullscreen">Change</button>
                </div>
                <div class="hotkey-item">
                  <span class="hotkey-label">Browser Full-Page</span>
                  <span class="hotkey-value" id="hk-browserCapture">F8</span>
                  <button class="btn-small hotkey-change" data-key="browserCapture">Change</button>
                </div>
                <div class="hotkey-item">
                  <span class="hotkey-label">Window Capture</span>
                  <span class="hotkey-value" id="hk-windowCapture">F9</span>
                  <button class="btn-small hotkey-change" data-key="windowCapture">Change</button>
                </div>
                <div class="hotkey-item">
                  <span class="hotkey-label">Toggle Klipshot Window</span>
                  <span class="hotkey-value" id="hk-toggleWindow">F10</span>
                  <button class="btn-small hotkey-change" data-key="toggleWindow">Change</button>
                </div>
                <div class="hotkey-item">
                  <span class="hotkey-label">Repeat Last Capture</span>
                  <span class="hotkey-value" id="hk-repeatCapture">Ctrl+Shift+R</span>
                  <button class="btn-small hotkey-change" data-key="repeatCapture">Change</button>
                </div>
              </div>

              <div class="hotkey-conflict" id="hotkeyConflict" style="display: none;">
                <span class="conflict-icon">⚠</span>
                <span class="conflict-text">This hotkey is already in use by another application.</span>
              </div>

              <button class="btn-reset-hotkeys" id="resetHotkeysBtn">Reset all hotkeys to defaults</button>
            </div>

            <!-- Browser Capture Tab -->
            <div class="settings-panel" id="panel-browser">
              <h3>Browser Capture</h3>

              <div class="setting-item">
                <label class="setting-label">CDP Port</label>
                <input type="number" class="setting-input" id="setting-cdpPort" value="9222" min="1024" max="65535">
                <span class="setting-hint">Default: 9222. Change if port is in use.</span>
              </div>

              <div class="setting-item">
                <label class="setting-label">Default Browser</label>
                <select class="setting-select" id="setting-defaultBrowser">
                  <option value="chrome">Google Chrome</option>
                  <option value="edge">Microsoft Edge</option>
                  <option value="brave">Brave</option>
                  <option value="opera">Opera</option>
                  <option value="vivaldi">Vivaldi</option>
                  <option value="custom">Custom Path</option>
                </select>
              </div>

              <div class="setting-item" id="customBrowserPathItem" style="display: none;">
                <label class="setting-label">Custom Browser Path</label>
                <div class="folder-row">
                  <span class="folder-path" id="setting-customBrowserPath">Not set</span>
                  <button class="btn-small" id="setting-browseBrowser">Browse</button>
                </div>
              </div>

              <div class="setting-item">
                <label class="setting-label">Connection Status</label>
                <div class="connection-status" id="connectionStatus">
                  <span class="status-dot status-disconnected"></span>
                  <span class="status-text">Disconnected</span>
                </div>
              </div>

              <div class="setting-actions">
                <button class="btn-small btn-primary" id="testConnectionBtn">Test Connection</button>
                <button class="btn-small" id="configureBrowserBtn">Configure Browser Capture</button>
              </div>

              <div class="setting-hint" style="margin-top: 16px;">
                <strong>One-time setup:</strong>
                <ol>
                  <li>Close your browser completely</li>
                  <li>Click "Configure Browser Capture"</li>
                  <li>Klipshot will launch your browser with CDP enabled</li>
                  <li>After setup, press F8 to capture full pages</li>
                </ol>
              </div>
            </div>

            <!-- Image Resizer Tab -->
            <div class="settings-panel" id="panel-resizer">
              <h3>Image Resizer</h3>

              <div class="setting-item">
                <label class="setting-label">Default output format</label>
                <select class="setting-select" id="setting-resizerFormat">
                  <option value="image/png">PNG</option>
                  <option value="image/jpeg">JPG</option>
                  <option value="image/webp">WEBP</option>
                  <option value="image/avif">AVIF</option>
                  <option value="application/pdf">PDF</option>
                </select>
              </div>

              <div class="setting-item">
                <label class="setting-label">Default quality: <span id="setting-resizerQualityValue">92%</span></label>
                <input type="range" class="setting-range" id="setting-resizerQuality" min="1" max="100" value="92">
              </div>

              <div class="setting-item">
                <label class="setting-label">Save folder for resized images</label>
                <div class="folder-row">
                  <span class="folder-path" id="setting-resizerSaveFolder">Default</span>
                  <button class="btn-small" id="setting-browseResizerFolder">Browse</button>
                </div>
              </div>

              <div class="setting-item">
                <label class="setting-label">Auto-open resized image after saving</label>
                <label class="toggle-switch">
                  <input type="checkbox" id="setting-resizerAutoOpen">
                  <span class="toggle-slider"></span>
                </label>
              </div>
            </div>

            <!-- About Tab -->
            <div class="settings-panel" id="panel-about">
              <h3>About Klipshot</h3>

              <div class="about-content">
                <img src="../assets/logo/logo-128.png" alt="Klipshot" class="about-logo">
                <h2 class="about-name">Klipshot</h2>
                <p class="about-version" id="aboutVersion">Version 1.0.0</p>
                <p class="about-build" id="aboutBuild">Build date: April 2026</p>

                <div class="about-links">
                  <a class="about-link" id="aboutGithub" href="#">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
                    </svg>
                    GitHub Repository
                  </a>
                  <a class="about-link" id="aboutPrivacy" href="#">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                      <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                    </svg>
                    Privacy Policy
                  </a>
                  <a class="about-link" id="aboutLicenses" href="#">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                      <polyline points="14 2 14 8 20 8"/>
                      <line x1="16" y1="13" x2="8" y2="13"/>
                      <line x1="16" y1="17" x2="8" y2="17"/>
                      <polyline points="10 9 9 9 8 9"/>
                    </svg>
                    Open Source Licenses
                  </a>
                </div>

                <button class="btn-check-updates" id="checkUpdatesBtn">Check for updates now</button>
                <div class="update-status" id="updateStatus"></div>

                <div class="about-privacy-notice">
                  <p>Klipshot collects <strong>zero user data</strong>. No screenshots are ever sent to any server. No analytics, no telemetry, no accounts. Everything runs locally on your device.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  cacheElements() {
    this.elements = {
      settingsBackBtn: this.container.querySelector('#settingsBackBtn'),
      launchAtStartup: this.container.querySelector('#setting-launchAtStartup'),
      startMinimized: this.container.querySelector('#setting-startMinimized'),
      checkUpdates: this.container.querySelector('#setting-checkUpdates'),
      language: this.container.querySelector('#setting-language'),
      saveFolderPath: this.container.querySelector('#setting-saveFolderPath'),
      browseFolder: this.container.querySelector('#setting-browseFolder'),
      autoSave: this.container.querySelector('#setting-autoSave'),
      fileNamePattern: this.container.querySelector('#setting-fileNamePattern'),
      format: this.container.querySelector('#setting-format'),
      quality: this.container.querySelector('#setting-quality'),
      qualityValue: this.container.querySelector('#setting-qualityValue'),
      includeCursor: this.container.querySelector('#setting-includeCursor'),
      includeShadow: this.container.querySelector('#setting-includeShadow'),
      delay: this.container.querySelector('#setting-delay'),
      showPopup: this.container.querySelector('#setting-showPopup'),
      popupAutoDismiss: this.container.querySelector('#setting-popupAutoDismiss'),
      popupPosition: this.container.querySelector('#setting-popupPosition'),
      cdpPort: this.container.querySelector('#setting-cdpPort'),
      defaultBrowser: this.container.querySelector('#setting-defaultBrowser'),
      customBrowserPathItem: this.container.querySelector('#customBrowserPathItem'),
      customBrowserPath: this.container.querySelector('#setting-customBrowserPath'),
      browseBrowser: this.container.querySelector('#setting-browseBrowser'),
      connectionStatus: this.container.querySelector('#connectionStatus'),
      testConnectionBtn: this.container.querySelector('#testConnectionBtn'),
      configureBrowserBtn: this.container.querySelector('#configureBrowserBtn'),
      resizerFormat: this.container.querySelector('#setting-resizerFormat'),
      resizerQuality: this.container.querySelector('#setting-resizerQuality'),
      resizerQualityValue: this.container.querySelector('#setting-resizerQualityValue'),
      resizerSaveFolder: this.container.querySelector('#setting-resizerSaveFolder'),
      browseResizerFolder: this.container.querySelector('#setting-browseResizerFolder'),
      resizerAutoOpen: this.container.querySelector('#setting-resizerAutoOpen'),
      aboutVersion: this.container.querySelector('#aboutVersion'),
      aboutBuild: this.container.querySelector('#aboutBuild'),
      checkUpdatesBtn: this.container.querySelector('#checkUpdatesBtn'),
      updateStatus: this.container.querySelector('#updateStatus'),
      resetHotkeysBtn: this.container.querySelector('#resetHotkeysBtn'),
      hotkeyConflict: this.container.querySelector('#hotkeyConflict')
    };
  },

  bindEvents() {
    this.elements.settingsBackBtn.addEventListener('click', () => {
      window.navigateToMain();
    });

    this.container.querySelectorAll('.settings-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        this.switchTab(tab.dataset.tab);
      });
    });

    this.container.querySelectorAll('.theme-option').forEach(option => {
      option.addEventListener('click', () => {
        this.container.querySelectorAll('.theme-option').forEach(o => o.classList.remove('active'));
        option.classList.add('active');
        const theme = option.dataset.theme;
        document.documentElement.setAttribute('data-theme', theme);
        ipcRenderer.invoke('update-settings', { 'general.theme': theme });
      });
    });

    this.elements.launchAtStartup.addEventListener('change', () => {
      this.saveSetting('general.launchAtStartup', this.elements.launchAtStartup.checked);
    });

    this.elements.startMinimized.addEventListener('change', () => {
      this.saveSetting('general.startMinimized', this.elements.startMinimized.checked);
    });

    this.elements.checkUpdates.addEventListener('change', () => {
      this.saveSetting('general.checkUpdates', this.elements.checkUpdates.checked);
    });

    this.elements.language.addEventListener('change', () => {
      this.saveSetting('general.language', this.elements.language.value);
    });

    this.elements.browseFolder.addEventListener('click', async () => {
      const result = await ipcRenderer.invoke('select-folder');
      if (result.success) {
        this.elements.saveFolderPath.textContent = result.path;
        this.saveSetting('capture.saveFolder', result.path);
      }
    });

    this.elements.autoSave.addEventListener('change', () => {
      this.saveSetting('capture.autoSave', this.elements.autoSave.checked);
    });

    this.elements.fileNamePattern.addEventListener('change', () => {
      this.saveSetting('capture.fileNamePattern', this.elements.fileNamePattern.value);
    });

    this.elements.format.addEventListener('change', () => {
      this.saveSetting('capture.format', this.elements.format.value);
    });

    this.elements.quality.addEventListener('input', () => {
      this.elements.qualityValue.textContent = `${this.elements.quality.value}%`;
    });

    this.elements.quality.addEventListener('change', () => {
      this.saveSetting('capture.quality', parseInt(this.elements.quality.value));
    });

    this.elements.includeCursor.addEventListener('change', () => {
      this.saveSetting('capture.includeCursor', this.elements.includeCursor.checked);
    });

    this.elements.includeShadow.addEventListener('change', () => {
      this.saveSetting('capture.includeShadow', this.elements.includeShadow.checked);
    });

    this.elements.delay.addEventListener('change', () => {
      this.saveSetting('capture.delay', this.elements.delay.value);
    });

    this.elements.showPopup.addEventListener('change', () => {
      this.saveSetting('capture.showPopup', this.elements.showPopup.checked);
    });

    this.elements.popupAutoDismiss.addEventListener('change', () => {
      this.saveSetting('capture.popupAutoDismiss', this.elements.popupAutoDismiss.value);
    });

    this.elements.popupPosition.addEventListener('change', () => {
      this.saveSetting('capture.popupPosition', this.elements.popupPosition.value);
    });

    this.elements.cdpPort.addEventListener('change', () => {
      this.saveSetting('browserCapture.cdpPort', parseInt(this.elements.cdpPort.value));
    });

    this.elements.defaultBrowser.addEventListener('change', () => {
      this.saveSetting('browserCapture.defaultBrowser', this.elements.defaultBrowser.value);
      this.elements.customBrowserPathItem.style.display =
        this.elements.defaultBrowser.value === 'custom' ? 'flex' : 'none';
    });

    this.elements.browseBrowser.addEventListener('click', async () => {
      const { filePaths } = await ipcRenderer.invoke('open-file');
      if (filePaths && filePaths.length > 0) {
        this.elements.customBrowserPath.textContent = filePaths[0];
        this.saveSetting('browserCapture.customBrowserPath', filePaths[0]);
      }
    });

    this.elements.testConnectionBtn.addEventListener('click', async () => {
      const port = parseInt(this.elements.cdpPort.value) || 9222;
      const result = await ipcRenderer.invoke('test-cdp-connection');
      this.updateConnectionStatus(result.connected, result.browser || result.error);
    });

    this.elements.configureBrowserBtn.addEventListener('click', () => {
      ipcRenderer.invoke('open-external', 'https://github.com/anomalyco/opencode/issues');
    });

    this.elements.resizerFormat.addEventListener('change', () => {
      this.saveSetting('resizer.defaultFormat', this.elements.resizerFormat.value);
    });

    this.elements.resizerQuality.addEventListener('input', () => {
      this.elements.resizerQualityValue.textContent = `${this.elements.resizerQuality.value}%`;
    });

    this.elements.resizerQuality.addEventListener('change', () => {
      this.saveSetting('resizer.defaultQuality', parseInt(this.elements.resizerQuality.value));
    });

    this.elements.browseResizerFolder.addEventListener('click', async () => {
      const result = await ipcRenderer.invoke('select-folder');
      if (result.success) {
        this.elements.resizerSaveFolder.textContent = result.path;
        this.saveSetting('resizer.saveFolder', result.path);
      }
    });

    this.elements.resizerAutoOpen.addEventListener('change', () => {
      this.saveSetting('resizer.autoOpenAfterSave', this.elements.resizerAutoOpen.checked);
    });

    this.container.querySelectorAll('.hotkey-change').forEach(btn => {
      btn.addEventListener('click', () => this.startHotkeyEdit(btn.dataset.key));
    });

    this.elements.resetHotkeysBtn.addEventListener('click', () => this.resetHotkeys());

    this.elements.checkUpdatesBtn.addEventListener('click', async () => {
      this.elements.updateStatus.textContent = 'Checking for updates...';
      this.elements.updateStatus.className = 'update-status checking';
    });

    document.addEventListener('keydown', (e) => {
      if (this.state.hotkeyEditing) {
        e.preventDefault();
        const key = this.state.hotkeyEditing;
        let hotkey = '';

        if (e.ctrlKey || e.metaKey) hotkey += 'CmdOrCtrl+';
        if (e.shiftKey) hotkey += 'Shift+';
        if (e.altKey) hotkey += 'Alt+';

        const keyName = e.key.length === 1 ? e.key.toUpperCase() : e.key;
        if (!['Control', 'Shift', 'Alt', 'Meta'].includes(keyName)) {
          hotkey += keyName;
        }

        if (hotkey) {
          this.state.settings.hotkeys[key] = hotkey;
          const displayEl = this.container.querySelector(`#hk-${key}`);
          if (displayEl) displayEl.textContent = hotkey.replace('CmdOrCtrl', 'Ctrl');
          this.saveSetting(`hotkeys.${key}`, hotkey);
        }

        this.state.hotkeyEditing = null;
        this.container.querySelectorAll('.hotkey-change').forEach(b => {
          b.textContent = 'Change';
          b.classList.remove('listening');
        });
        this.elements.hotkeyConflict.style.display = 'none';
      }
    });
  },

  populateFields() {
    const s = this.state.settings;

    if (s.general) {
      this.elements.launchAtStartup.checked = s.general.launchAtStartup || false;
      this.elements.startMinimized.checked = s.general.startMinimized || false;
      this.elements.checkUpdates.checked = s.general.checkUpdates !== false;
      this.elements.language.value = s.general.language || 'en';

      const themeOption = this.container.querySelector(`.theme-option[data-theme="${s.general.theme || 'dark'}"]`);
      if (themeOption) themeOption.classList.add('active');
    }

    if (s.capture) {
      this.elements.saveFolderPath.textContent = s.capture.saveFolder || 'Default';
      this.elements.autoSave.checked = s.capture.autoSave || false;
      this.elements.fileNamePattern.value = s.capture.fileNamePattern || 'Klipshot_{date}_{time}';
      this.elements.format.value = s.capture.format || 'png';
      this.elements.quality.value = s.capture.quality || 100;
      this.elements.qualityValue.textContent = `${s.capture.quality || 100}%`;
      this.elements.includeCursor.checked = s.capture.includeCursor !== false;
      this.elements.includeShadow.checked = s.capture.includeShadow !== false;
      this.elements.delay.value = s.capture.delay || 'none';
      this.elements.showPopup.checked = s.capture.showPopup !== false;
      this.elements.popupAutoDismiss.value = s.capture.popupAutoDismiss || '30s';
      this.elements.popupPosition.value = s.capture.popupPosition || 'bottom-right';
    }

    if (s.hotkeys) {
      const hk = s.hotkeys;
      const regionEl = this.container.querySelector('#hk-region');
      const fullscreenEl = this.container.querySelector('#hk-fullscreen');
      const browserEl = this.container.querySelector('#hk-browserCapture');
      const windowEl = this.container.querySelector('#hk-windowCapture');
      const toggleEl = this.container.querySelector('#hk-toggleWindow');
      const repeatEl = this.container.querySelector('#hk-repeatCapture');

      if (regionEl) regionEl.textContent = (hk.region || 'F6').replace('CmdOrCtrl', 'Ctrl');
      if (fullscreenEl) fullscreenEl.textContent = (hk.fullscreen || 'F7').replace('CmdOrCtrl', 'Ctrl');
      if (browserEl) browserEl.textContent = (hk.browserCapture || 'F8').replace('CmdOrCtrl', 'Ctrl');
      if (windowEl) windowEl.textContent = (hk.windowCapture || 'F9').replace('CmdOrCtrl', 'Ctrl');
      if (toggleEl) toggleEl.textContent = (hk.toggleWindow || 'F10').replace('CmdOrCtrl', 'Ctrl');
      if (repeatEl) repeatEl.textContent = (hk.repeatCapture || 'CmdOrCtrl+Shift+R').replace('CmdOrCtrl', 'Ctrl');
    }

    if (s.browserCapture) {
      this.elements.cdpPort.value = s.browserCapture.cdpPort || 9222;
      this.elements.defaultBrowser.value = s.browserCapture.defaultBrowser || 'chrome';
      if (s.browserCapture.customBrowserPath) {
        this.elements.customBrowserPath.textContent = s.browserCapture.customBrowserPath;
      }
      this.elements.customBrowserPathItem.style.display =
        this.elements.defaultBrowser.value === 'custom' ? 'flex' : 'none';
    }

    if (s.resizer) {
      this.elements.resizerFormat.value = s.resizer.defaultFormat || 'image/png';
      this.elements.resizerQuality.value = s.resizer.defaultQuality || 92;
      this.elements.resizerQualityValue.textContent = `${s.resizer.defaultQuality || 92}%`;
      this.elements.resizerSaveFolder.textContent = s.resizer.saveFolder || 'Default';
      this.elements.resizerAutoOpen.checked = s.resizer.autoOpenAfterSave || false;
    }

    ipcRenderer.invoke('get-app-version').then(version => {
      this.elements.aboutVersion.textContent = `Version ${version}`;
    });
  },

  switchTab(tabName) {
    this.state.activeTab = tabName;

    this.container.querySelectorAll('.settings-tab').forEach(t => {
      t.classList.toggle('active', t.dataset.tab === tabName);
    });

    this.container.querySelectorAll('.settings-panel').forEach(p => {
      p.classList.toggle('active', p.id === `panel-${tabName}`);
    });
  },

  async saveSetting(path, value) {
    const updates = {};
    updates[path] = value;
    this.state.settings = await ipcRenderer.invoke('update-settings', updates);
  },

  startHotkeyEdit(key) {
    this.state.hotkeyEditing = key;
    const btn = this.container.querySelector(`.hotkey-change[data-key="${key}"]`);
    if (btn) {
      btn.textContent = 'Press key...';
      btn.classList.add('listening');
    }
  },

  resetHotkeys() {
    const defaults = {
      region: 'F6',
      fullscreen: 'F7',
      browserCapture: 'F8',
      windowCapture: 'F9',
      toggleWindow: 'F10',
      repeatCapture: 'CmdOrCtrl+Shift+R'
    };

    for (const [key, value] of Object.entries(defaults)) {
      this.state.settings.hotkeys[key] = value;
      const displayEl = this.container.querySelector(`#hk-${key}`);
      if (displayEl) displayEl.textContent = value.replace('CmdOrCtrl', 'Ctrl');
      this.saveSetting(`hotkeys.${key}`, value);
    }
  },

  updateConnectionStatus(connected, message) {
    const statusEl = this.elements.connectionStatus;
    if (connected) {
      statusEl.innerHTML = `
        <span class="status-dot status-connected"></span>
        <span class="status-text">Connected — ${message}</span>
      `;
    } else {
      statusEl.innerHTML = `
        <span class="status-dot status-disconnected"></span>
        <span class="status-text">Disconnected — ${message}</span>
      `;
    }
  }
};

module.exports = SettingsPanel;
