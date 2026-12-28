import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function executable(file) {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

export function findBrowser(explicit) {
  const configured = explicit || process.env.CHROME_PATH || process.env.CHROME_BIN;
  if (configured) {
    if (executable(configured)) return path.resolve(configured);
    for (const dir of (process.env.PATH || '').split(path.delimiter)) {
      const candidate = path.join(dir, configured);
      if (!configured.includes(path.sep) && executable(candidate)) return path.resolve(candidate);
    }
    throw new Error(`Browser executable not found: ${configured}`);
  }
  const candidates = [];
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome', 'msedge']) {
    for (const dir of (process.env.PATH || '').split(path.delimiter)) {
      if (dir) candidates.push(path.join(dir, name));
    }
  }
  candidates.push(
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  );
  for (const base of [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]) {
    if (base) {
      candidates.push(path.join(base, 'Google/Chrome/Application/chrome.exe'));
      candidates.push(path.join(base, 'Microsoft/Edge/Application/msedge.exe'));
    }
  }
  const found = candidates.find(executable);
  if (!found) throw new Error('Chrome or Chromium not found. Set CHROME_PATH or pass --browser <path>.');
  return found;
}

export async function launchBrowser(options = {}) {
  if (typeof WebSocket === 'undefined') throw new Error('Node.js 22 or later is required.');
  const binary = findBrowser(options.browser);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'maintenance-os-browser-'));
  const args = [
    '--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync',
    '--disable-dev-shm-usage', '--disable-extensions', '--mute-audio',
    '--disable-gpu', '--force-color-profile=srgb', '--lang=en-US', 'about:blank',
  ];
  if (options.noSandbox || process.env.MAINTENANCE_TEST_NO_SANDBOX === '1' ||
      (typeof process.getuid === 'function' && process.getuid() === 0)) {
    args.push('--no-sandbox');
  }
  const child = spawn(binary, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  let spawnError = null;
  child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-8000); });
  child.on('error', error => { spawnError = error; });
  let socket;
  let closed = false;

  async function close() {
    if (closed) return;
    closed = true;
    try { socket?.close(); } catch { /* already closed */ }
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      const exited = new Promise(resolve => child.once('exit', resolve));
      child.kill();
      await Promise.race([exited, sleep(2000)]);
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
        await Promise.race([exited, sleep(1000)]);
      }
    }
    await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }

  try {
    let endpoint;
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) throw new Error(`Browser exited during startup (${child.exitCode}).\n${stderr}`);
      try {
        const [port, route] = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').trim().split(/\r?\n/);
        if (port && route) { endpoint = `ws://127.0.0.1:${port}${route}`; break; }
      } catch { /* browser is still starting */ }
      await sleep(50);
    }
    if (!endpoint) throw new Error(`Timed out starting browser.\n${stderr}`);
    socket = new WebSocket(endpoint);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out connecting to browser.')), 10000);
      socket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      socket.addEventListener('error', event => {
        clearTimeout(timer);
        reject(new Error(`Browser connection failed: ${event.message || 'WebSocket error'}`));
      }, { once: true });
    });

    let nextId = 0;
    const pending = new Map();
    const listeners = new Map();
    socket.addEventListener('message', event => {
      const msg = JSON.parse(String(event.data));
      if (msg.id) {
        const item = pending.get(msg.id);
        if (!item) return;
        pending.delete(msg.id);
        clearTimeout(item.timer);
        if (msg.error) item.reject(new Error(`${item.method}: ${msg.error.message}`));
        else item.resolve(msg.result);
      } else if (msg.method) {
        for (const listener of listeners.get(msg.method) || []) listener(msg.params, msg.sessionId);
      }
    });
    const failPending = () => {
      for (const item of pending.values()) {
        clearTimeout(item.timer);
        item.reject(new Error(`Browser connection closed during ${item.method}.`));
      }
      pending.clear();
    };
    socket.addEventListener('close', failPending);
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Timed out: ${method}`));
      }, 60000);
      pending.set(id, { resolve, reject, timer, method });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
    const on = (method, listener) => {
      if (!listeners.has(method)) listeners.set(method, []);
      listeners.get(method).push(listener);
    };

    async function newPage(viewport, initScript, origin) {
      const { browserContextId } = await send('Target.createBrowserContext');
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const call = (method, params) => send(method, params, sessionId);
      const errors = [];
      on('Runtime.exceptionThrown', (p, s) => {
        if (s === sessionId) errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
      });
      on('Fetch.requestPaused', (p, s) => {
        if (s !== sessionId) return;
        const url = p.request.url;
        const local = url.startsWith(origin + '/') || url.startsWith('data:') || url.startsWith('blob:');
        const action = local
          ? call('Fetch.continueRequest', { requestId: p.requestId })
          : call('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' });
        action.catch(error => { if (!closed) errors.push(error.message); });
      });
      await call('Page.enable');
      await call('Runtime.enable');
      await call('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
      await call('Emulation.setDeviceMetricsOverride', {
        width: viewport.width, height: viewport.height, deviceScaleFactor: 1,
        mobile: !!viewport.mobile,
      });
      if (viewport.mobile) {
        await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      }
      await call('Emulation.setTimezoneOverride', { timezoneId: 'UTC' });
      await call('Page.addScriptToEvaluateOnNewDocument', { source: initScript });

      async function evaluate(fn, ...args) {
        const expression = typeof fn === 'string' ? fn : `(${fn.toString()})(...${JSON.stringify(args)})`;
        const result = await call('Runtime.evaluate', {
          expression, awaitPromise: true, returnByValue: true, userGesture: true,
        });
        if (result.exceptionDetails) {
          throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        }
        return result.result.value;
      }
      async function waitFor(expression, timeout = 30000) {
        const end = Date.now() + timeout;
        while (Date.now() < end) {
          if (await evaluate(expression)) return;
          await sleep(100);
        }
        throw new Error(`Timed out waiting for ${expression}\n${errors.join('\n')}`);
      }
      return {
        errors, evaluate, waitFor,
        async goto(url) {
          const result = await call('Page.navigate', { url });
          if (result.errorText) throw new Error(result.errorText);
        },
        async close() {
          await send('Target.disposeBrowserContext', { browserContextId });
        },
      };
    }
    return { newPage, close };
  } catch (error) {
    await close();
    throw error;
  }
}
