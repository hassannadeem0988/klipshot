const COLORS = {
  primaryViolet: '#4A3AE8',
  primaryTeal: '#00D4AA',
  darkBackground: '#080812',
  darkSurface: '#0F0F1E',
  darkBorder: '#1E1E3A',
  textPrimaryDark: '#F0F0FF',
  textMuted: '#8888AA',
  lightBackground: '#FFFFFF',
  lightSurface: '#F4F6FF',
  textPrimaryLight: '#1A1A3E',
  blueBackground: '#0A0A2E',
  blueSurface: '#0F1445',
  blueAccent: '#3B82F6',
  cyanAccent: '#00CFFF'
};

const DEFAULT_SETTINGS = {
  general: {
    launchAtStartup: false,
    startMinimized: false,
    theme: 'dark',
    checkUpdates: true,
    language: 'en'
  },
  capture: {
    saveFolder: '',
    autoSave: false,
    fileNamePattern: 'Klipshot_{date}_{time}',
    format: 'png',
    quality: 100,
    includeCursor: true,
    includeShadow: true,
    delay: 'none',
    showPopup: true,
    popupAutoDismiss: '30s',
    popupPosition: 'bottom-right'
  },
  hotkeys: {
    launchBrowser: 'F5',
    region: 'F6',
    fullscreen: 'F7',
    browserCapture: 'F8',
    windowCapture: 'F9',
    toggleWindow: 'F10',
    repeatCapture: 'CmdOrCtrl+Shift+R',
    save: 'CmdOrCtrl+S',
    copy: 'CmdOrCtrl+C',
    cancel: 'Escape'
  },
  browserCapture: {
    cdpPort: 9222,
    defaultBrowser: 'chrome',
    customBrowserPath: ''
  },
  resizer: {
    defaultFormat: 'png',
    defaultQuality: 100,
    saveFolder: '',
    autoOpenAfterSave: false
  },
  firstLaunch: true,
  privacyAccepted: false
};

const HOTKEY_DEFAULTS = { ...DEFAULT_SETTINGS.hotkeys };

module.exports = { COLORS, DEFAULT_SETTINGS, HOTKEY_DEFAULTS };
