import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { encode, createDecoder } from '../host/framing.js';

function start() {
  const child = spawn(process.execPath, [new URL('../host/host.js', import.meta.url).pathname], { stdio: ['pipe', 'pipe', 'inherit'] });
  const waiters = [];
  const seen = [];
  child.stdout.on('data', createDecoder((m) => { seen.push(m); waiters.slice().forEach((w) => w()); }));
  const send = (o) => child.stdin.write(encode(o));
  const waitFor = (pred, ms = 10000) => new Promise((res, rej) => {
    const check = () => { const m = seen.find(pred); if (m) { waiters.splice(waiters.indexOf(check), 1); clearTimeout(t); res(m); } };
    const t = setTimeout(() => rej(new Error('timeout')), ms);
    waiters.push(check); check();
  });
  return { child, send, waitFor };
}

test('host relays uci, search, rejects quit', async () => {
  const { child, send, waitFor } = start();
  try {
    send({ t: 'cmd', line: 'uci' });
    await waitFor((m) => m.t === 'line' && m.line === 'uciok');
    send({ t: 'cmd', line: 'position startpos' });
    send({ t: 'cmd', line: 'go depth 8' });
    await waitFor((m) => m.t === 'line' && m.line.startsWith('bestmove'));
    send({ t: 'cmd', line: 'quit' });
    const e = await waitFor((m) => m.t === 'error');
    assert.match(e.message, /command not allowed: quit/);
  } finally { child.kill(); }
});
