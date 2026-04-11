const CDP = require('chrome-remote-interface');
const { exec, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const http = require('http');

let cdpClient = null;
let chromeProcess = null;

function findChromePath() {
  const paths = {
    win32: [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Google\\Chrome\\Application\\chrome.exe') : null,
      process.env.ProgramFiles ? path.join(process.env.ProgramFiles, 'Google\\Chrome\\Application\\chrome.exe') : null
    ].filter(Boolean),
    darwin: [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    ],
    linux: [
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/snap/bin/chromium'
    ]
  };

  const candidates = paths[process.platform] || [];
  for (const p of candidates) {
    try {
      fs.accessSync(p, fs.constants.X_OK);
      return p;
    } catch (e) {}
  }
  return null;
}

function isPortInUse(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/json`, (res) => {
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForCDPPort(port, maxAttempts = 30, delayMs = 500) {
  console.log(`[Browser Capture] Waiting for CDP port ${port}...`);
  for (let i = 0; i < maxAttempts; i++) {
    const inUse = await isPortInUse(port);
    if (inUse) {
      console.log(`[Browser Capture] CDP port ${port} is ready (attempt ${i + 1})`);
      return true;
    }
    await new Promise(r => setTimeout(r, delayMs));
  }
  return false;
}

async function launchChromeWithCDP(port = 9222) {
  const chromePath = findChromePath();
  if (!chromePath) {
    return { success: false, error: 'Chrome not found. Install Google Chrome first.' };
  }

  const portInUse = await isPortInUse(port);
  if (portInUse) {
    console.log(`[Browser Capture] Chrome already running on port ${port}`);
    return { success: true, path: chromePath, port, alreadyRunning: true };
  }

  return new Promise((resolve) => {
    console.log('[Browser Capture] Launching Chrome with CDP port', port);
    
    const userDataDir = path.join(require('electron').app.getPath('userData'), 'chrome-debug');
    if (!fs.existsSync(userDataDir)) {
      fs.mkdirSync(userDataDir, { recursive: true });
    }

    chromeProcess = spawn(chromePath, [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--disable-software-rasterizer',
      '--disable-extensions',
      '--disable-popup-blocking',
      '--disable-translate',
      '--no-sandbox'
    ], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    });

    chromeProcess.unref();
    
    chromeProcess.on('error', (err) => {
      console.log('[Browser Capture] Chrome spawn error:', err.message);
      resolve({ success: false, error: err.message });
    });

    chromeProcess.on('close', (code) => {
      if (code && code !== 0) {
        console.log('[Browser Capture] Chrome exited with code:', code);
      }
      chromeProcess = null;
    });

    waitForCDPPort(port, 60, 500).then((ready) => {
      if (ready) {
        console.log('[Browser Capture] Chrome launched successfully');
        resolve({ success: true, path: chromePath, port });
      } else {
        console.log('[Browser Capture] Chrome launch timeout');
        resolve({ success: false, error: 'Chrome launch timeout' });
      }
    });
  });
}

async function connectToBrowser(port = 9222) {
  if (cdpClient) {
    try { await cdpClient.close(); } catch (e) {}
    cdpClient = null;
  }

  try {
    console.log('[Browser Capture] Connecting to CDP...');
    cdpClient = await CDP({ port, secure: false });
    await cdpClient.Page.enable();
    console.log('[Browser Capture] Connected to CDP successfully');
    return { connected: true, port };
  } catch (err) {
    console.log('[Browser Capture] CDP connection failed:', err.message);
    return { connected: false, error: err.message, port };
  }
}

async function disconnectFromBrowser() {
  if (cdpClient) {
    try { await cdpClient.close(); } catch (e) {}
    cdpClient = null;
  }
}

async function captureBrowserFullPage(format = 'png', quality = 100) {
  if (!cdpClient) {
    throw new Error('Not connected to browser. Make sure Chrome is running with --remote-debugging-port=9222');
  }

  try {
    const { Page } = cdpClient;

    const metrics = await Page.getLayoutMetrics();
    const { width, height } = metrics.cssContentSize || metrics.contentSize;
    const contentWidth = Math.ceil(width);
    const contentHeight = Math.ceil(height);

    console.log(`[Browser Capture] Page size: ${contentWidth}x${contentHeight}`);

    const result = await Page.captureScreenshot({
      format: format === 'jpg' ? 'jpeg' : format,
      captureBeyondViewport: true,
      fromSurface: true,
      quality: format === 'png' ? undefined : Math.round(quality * 0.98)
    });

    const dataUrl = `data:image/${format === 'jpg' ? 'jpeg' : format};base64,${result.data}`;

    return {
      dataUrl,
      width: contentWidth || 1920,
      height: contentHeight || 3000,
      format,
      type: 'browser'
    };
  } catch (err) {
    throw new Error(`Browser capture failed: ${err.message}`);
  }
}

async function testCDPConnection(port = 9222) {
  try {
    const client = await CDP({ port });
    const { Browser } = client;
    const version = await Browser.getVersion();
    await client.close();
    return {
      connected: true,
      browser: version.product,
      protocol: version.protocolVersion
    };
  } catch (err) {
    return { connected: false, error: err.message };
  }
}

module.exports = {
  findChromePath,
  launchChromeWithCDP,
  connectToBrowser,
  disconnectFromBrowser,
  captureBrowserFullPage,
  testCDPConnection
};
