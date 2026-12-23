// Headless-Chrome end-to-end driver (manual verification aid, not part of `npm test`).
// Usage: node scripts/e2e.mjs <script.mjs-with-default-export(async (page)=>...)> 
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const extId = readFileSync(join(root, 'host/extension-id.txt'), 'utf8').trim();
const scenario = process.argv[2];

const profile = mkdtempSync(join(tmpdir(), 'cr-profile-'));
mkdirSync(join(profile, 'NativeMessagingHosts'));
copyFileSync(join(homedir(), '.config/google-chrome/NativeMessagingHosts/com.chessreview.stockfish.json'),
  join(profile, 'NativeMessagingHosts/com.chessreview.stockfish.json'));

const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn('google-chrome-stable', [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--enable-unsafe-extension-debugging',
  '--no-sandbox', '--window-size=1400,900', 'about:blank'], { stdio: 'ignore' });

async function connect() {
  for (let i = 0; i < 50; i++) {
    try { return (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl; }
    catch { await new Promise((r) => setTimeout(r, 200)); }
  }
  throw new Error('chrome did not start');
}

const ws = new WebSocket(await connect());
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map(); const listeners = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else listeners.forEach((l) => l(m)); };
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const i = ++id; pending.set(i, (m) => (m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)));
  ws.send(JSON.stringify({ id: i, method, params, sessionId }));
});

const loaded = await send('Extensions.loadUnpacked', { path: join(root, 'extension') });
if (loaded.id !== extId) throw new Error(`extension id ${loaded.id} != ${extId}`);

export const targets = async () => (await send('Target.getTargets')).targetInfos;

export async function openPage(url, existingTargetId) {
  const targetId = existingTargetId ?? (await send('Target.createTarget', { url })).targetId;
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Runtime.enable', {}, sessionId); await send('Page.enable', {}, sessionId).catch(() => {}); // not available on service-worker targets
  const logs = [];
  listeners.push((m) => { if (m.sessionId === sessionId && m.method === 'Runtime.exceptionThrown') logs.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.sessionId === sessionId && m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push(m.params.args.map((a) => a.value ?? a.description).join(' ')); });
  const page = {
    logs, targetId,
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, sessionId);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async waitFor(expr, ms = 60000) {
      const t = Date.now();
      while (Date.now() - t < ms) { if (await page.eval(expr).catch(() => false)) return true; await new Promise((r) => setTimeout(r, 300)); }
      throw new Error('timeout waiting for ' + expr);
    },
    async click(x, y) {
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }, sessionId);
    },
    async shot(file) { const r = await send('Page.captureScreenshot', { format: 'png' }, sessionId); writeFileSync(file, Buffer.from(r.data, 'base64')); return file; },
  };
  await new Promise((r) => setTimeout(r, 800));
  return page;
}

try {
  const mod = await import(pathToFileURL(resolve(scenario)).href);
  await mod.default({ openPage, targets, extId, root, profile });
} catch (e) { console.error('E2E FAILED:', e.message); process.exitCode = 1; }
finally { ws.close(); chrome.kill(); }
