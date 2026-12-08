/**
 * Reviewer-owned minimal Chrome + CDP harness for independent FE-003 probes.
 * Isolated profile per run (mkdtemp under $env:TMP), static server on 127.0.0.1, no reuse of
 * candidate test helpers. Each probe owns its own scenario code.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

export function findChrome() {
  const candidates = [
    process.env.CHROME_EXE,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('No Chrome executable found');
}

export function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(path.resolve(rootDir)) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(full).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

export class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject, timer } = this.pending.get(msg.id);
        clearTimeout(timer);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
      }
    });
  }
  async waitOpen() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
  }
  send(method, params = {}, timeoutMs = 90000) {
    const id = this.nextId++;
    const err = new Error(`CDP timeout waiting for ${method}`);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(err);
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression, timeoutMs = 90000) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, timeoutMs);
    if (res.exceptionDetails) throw new Error(`Runtime exception: ${JSON.stringify(res.exceptionDetails)}`);
    return res.result?.value;
  }
  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function endpoint(port, pathName) {
  for (let i = 0; i < 100; i += 1) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}${pathName}`);
      if (r.ok) return await r.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Chrome endpoint ${pathName} unavailable on ${port}`);
}

/**
 * Boots an isolated Chrome instance, opens `tabs` pages on `url`, and hands the CDP clients to fn.
 * Returns fn's value; always kills Chrome and removes the profile dir.
 */
export async function withChrome({ staticRoot, tabs = 1, urlPath = '/', fn }) {
  const { server, port: httpPort } = await startStaticServer(staticRoot);
  const debugPort = 9500 + Math.floor(Math.random() * 400);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-review-obs-'));
  const chrome = spawn(
    findChrome(),
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--no-first-run',
      '--disable-extensions',
      '--disable-background-networking',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: 'ignore', windowsHide: true }
  );
  let browser = null;
  try {
    const version = await endpoint(debugPort, '/json/version');
    browser = new Cdp(version.webSocketDebuggerUrl);
    await browser.waitOpen();
    const clients = [];
    for (let i = 0; i < tabs; i += 1) {
      const created = await browser.send('Target.createTarget', { url: 'about:blank' });
      const list = await endpoint(debugPort, '/json/list');
      const target = list.find((t) => t.id === created.targetId);
      if (!target?.webSocketDebuggerUrl) throw new Error('new tab has no debugger url');
      const cdp = new Cdp(target.webSocketDebuggerUrl);
      await cdp.waitOpen();
      await cdp.send('Page.enable');
      await cdp.send('Runtime.enable');
      await cdp.send('Page.navigate', { url: `http://127.0.0.1:${httpPort}${urlPath}` });
      await new Promise((r) => setTimeout(r, 350));
      clients.push(cdp);
    }
    return await fn({ tabs: clients, browser, httpPort, userDataDir, debugPort });
  } finally {
    for (const c of [browser]) {
      try {
        c?.close();
      } catch {}
    }
    try {
      chrome.kill();
    } catch {}
    await new Promise((r) => server.close(() => r()));
    for (let i = 0; i < 10; i += 1) {
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 250));
      }
    }
  }
}

export function writeReport(outPath, report) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  const fails = Object.entries(report.assertions || {}).filter(([, v]) => !v);
  console.log(`[review-probe] ${report.schema} -> ${outPath}`);
  for (const [k, v] of Object.entries(report.assertions || {})) console.log(`  ${v ? 'PASS' : 'FAIL'} ${k}`);
  if (fails.length > 0) process.exitCode = 1;
}
