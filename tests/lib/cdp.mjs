import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function findChrome() {
  const candidates = [];
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH);
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || '';
    candidates.push(
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
      localAppData ? path.join(localAppData, 'Google/Chrome/Application/chrome.exe') : null,
      'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      localAppData ? path.join(localAppData, 'Microsoft/Edge/Application/msedge.exe') : null,
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    );
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
    );
  }
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    'Chrome/Chromium introuvable. Définissez CHROME_PATH vers un navigateur compatible CDP.',
  );
}

function killProcessTree(child) {
  if (!child || child.killed) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGKILL');
    }
  } catch {
    /* already gone */
  }
}

export async function launchBrowser(options = {}) {
  const { width = 1280, height = 800, preloadScript = null, port: forcedPort } = options;
  const chromePath = options.executablePath || findChrome();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alsico-qc-chrome-'));
  const port = forcedPort || 9400 + Math.floor(Math.random() * 500);
  const child = spawn(
    chromePath,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--hide-scrollbars',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-sync',
      '--mute-audio',
      `--window-size=${width},${height}`,
      'about:blank',
    ],
    { stdio: 'ignore', windowsHide: true },
  );

  let wsUrl = null;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline && !wsUrl) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (response.ok) {
        const targets = await response.json();
        const page = targets.find((target) => target.type === 'page' && target.webSocketDebuggerUrl);
        if (page) wsUrl = page.webSocketDebuggerUrl;
      }
    } catch {
      /* browser still starting */
    }
    if (!wsUrl) await sleep(120);
  }
  if (!wsUrl) {
    killProcessTree(child);
    throw new Error('Impossible de joindre Chrome via CDP.');
  }

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();
  const errors = [];

  ws.addEventListener('message', (event) => {
    const message = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
    if (message.id) {
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      if (message.error) entry.reject(new Error(`${entry.method}: ${message.error.message}`));
      else entry.resolve(message.result);
      return;
    }
    if (message.method === 'Runtime.exceptionThrown') {
      const details = message.params.exceptionDetails;
      const text =
        (details.exception && details.exception.description) || details.text || 'Exception JS';
      errors.push(text);
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      const text = message.params.args
        .map((arg) => (arg.value !== undefined ? String(arg.value) : arg.description || ''))
        .join(' ');
      if (!/favicon\.ico/.test(text)) errors.push(text);
    }
    const set = listeners.get(message.method);
    if (set) {
      for (const handler of Array.from(set)) handler(message.params || {});
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject, method });
      ws.send(JSON.stringify({ id, method, params }));
    });

  const waitForEvent = (method, timeout = 15000) =>
    new Promise((resolve, reject) => {
      let timer = null;
      const handler = (params) => {
        cleanup();
        resolve(params);
      };
      const cleanup = () => {
        if (timer) clearTimeout(timer);
        const set = listeners.get(method);
        if (set) set.delete(handler);
      };
      if (!listeners.has(method)) listeners.set(method, new Set());
      listeners.get(method).add(handler);
      timer = setTimeout(() => {
        cleanup();
        reject(new Error(`Événement CDP non reçu : ${method}`));
      }, timeout);
    });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  if (preloadScript) {
    await send('Page.addScriptToEvaluateOnNewDocument', { source: preloadScript });
  }

  const api = {
    send,
    errors,
    clearErrors() {
      errors.length = 0;
    },
    async evaluate(expression, evalOptions = {}) {
      const result = await send('Runtime.evaluate', {
        expression,
        awaitPromise: evalOptions.awaitPromise !== false,
        returnByValue: true,
        userGesture: true,
      });
      if (result.exceptionDetails) {
        const details = result.exceptionDetails;
        const description =
          (details.exception && details.exception.description) || details.text || 'Erreur JS';
        throw new Error(description);
      }
      return result.result ? result.result.value : undefined;
    },
    async navigate(url, waitMs = 120) {
      const loaded = waitForEvent('Page.loadEventFired', 20000).catch(() => null);
      await send('Page.navigate', { url });
      await loaded;
      if (waitMs) await sleep(waitMs);
    },
    async reload(waitMs = 120) {
      const loaded = waitForEvent('Page.loadEventFired', 20000).catch(() => null);
      await send('Page.reload');
      await loaded;
      if (waitMs) await sleep(waitMs);
    },
    async waitFor(expression, waitOptions = {}) {
      const { timeout = 6000, interval = 50, message } = waitOptions;
      const start = Date.now();
      let lastError = null;
      while (Date.now() - start < timeout) {
        try {
          const value = await api.evaluate(expression);
          if (value) return value;
        } catch (error) {
          lastError = error;
        }
        await sleep(interval);
      }
      throw new Error(
        message ||
          `Condition non satisfaite après ${timeout} ms : ${expression}${lastError ? ` — ${lastError.message}` : ''}`,
      );
    },
    async setViewport(newWidth, newHeight) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: newWidth,
        height: newHeight,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(120);
    },
    async screenshot(filePath) {
      const result = await send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: false,
      });
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, Buffer.from(result.data, 'base64'));
    },
    async close() {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
      killProcessTree(child);
      await sleep(150);
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          fs.rmSync(profileDir, { recursive: true, force: true });
          break;
        } catch {
          await sleep(150);
        }
      }
    },
  };

  return api;
}
