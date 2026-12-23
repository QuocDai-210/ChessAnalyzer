import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../extension/lib/engine.js';

// Fake transport: `script(line)` returns engine output lines for each command sent.
function fake(script) {
  const sent = [];
  let cb = () => {};
  const t = {
    sent,
    send(msg) {
      if (msg.t !== 'cmd') return;
      sent.push(msg.line);
      queueMicrotask(() => (script(msg.line, t) || []).forEach((line) => cb({ t: 'line', line })));
    },
    onMessage(f) { cb = f; },
    emit(m) { cb(m); },
    close() {},
  };
  return t;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test('init returns parsed options at uciok', async () => {
  const t = fake((l) => l === 'uci' ? ['id name SF', 'option name Threads type spin default 1 min 1 max 8', 'option name Clear Hash type button', 'uciok'] : []);
  const opts = await new Engine(t).init();
  assert.deepEqual(opts.map((o) => o.name), ['Threads', 'Clear Hash']);
});
test('init rejects with install hint on host error', async () => {
  const t = fake(() => []);
  const p = new Engine(t).init();
  t.emit({ t: 'error', message: 'boom' });
  await assert.rejects(p, /NativeMessagingHosts/);
});
test('analyze sends commands in order and returns lines sorted by multipv', async () => {
  const t = fake((l) => l.startsWith('go ') ? [
    'info depth 12 multipv 2 score cp 10 pv d2d4',
    'info depth 12 multipv 1 score cp 30 pv e2e4 e7e5',
    'info depth 12 multipv 3 score cp -5 pv g1f3',
    'bestmove e2e4'] : []);
  const e = new Engine(t);
  const r = await e.analyze('FEN1', { kind: 'depth', value: 12 }, 3);
  assert.deepEqual(t.sent, ['setoption name MultiPV value 3', 'position fen FEN1', 'go depth 12']);
  assert.deepEqual(r.lines.map((x) => x.multipv), [1, 2, 3]);
  assert.equal(r.best, 'e2e4');
});
test('movetime and nodes limits', async () => {
  const t = fake((l) => l.startsWith('go ') ? ['info depth 1 multipv 1 score cp 0 pv a2a3', 'bestmove a2a3'] : []);
  const e = new Engine(t);
  await e.analyze('F', { kind: 'movetime', value: 500 }, 1);
  await e.analyze('F', { kind: 'nodes', value: 9000 }, 1);
  assert.ok(t.sent.includes('go movetime 500'));
  assert.ok(t.sent.includes('go nodes 9000'));
});
test('fewer lines than multipv (one legal move)', async () => {
  const t = fake((l) => l.startsWith('go ') ? ['info depth 1 multipv 1 score cp 0 pv a2a3', 'bestmove a2a3'] : []);
  const r = await new Engine(t).analyze('F', { kind: 'depth', value: 5 }, 3);
  assert.equal(r.lines.length, 1);
});
test('concurrent analyze rejects; exit during analyze rejects', async () => {
  const t = fake(() => []);
  const e = new Engine(t);
  const first = e.analyze('F', { kind: 'depth', value: 5 }, 1);
  await assert.rejects(e.analyze('F', { kind: 'depth', value: 5 }, 1), /already/);
  t.emit({ t: 'exit', code: 1 });
  await assert.rejects(first, /engine/i);
});
test('setOption formats value and button', async () => {
  const t = fake(() => []);
  const e = new Engine(t);
  e.setOption('Hash', 64); e.setOption('Clear Hash', null); e.setOption('UCI_ShowWDL', true);
  assert.deepEqual(t.sent, ['setoption name Hash value 64', 'setoption name Clear Hash', 'setoption name UCI_ShowWDL value true']);
});
test('stop sends stop and the pending analyze still resolves', async () => {
  const t = fake(() => []);
  const e = new Engine(t);
  const p = e.analyze('F', { kind: 'depth', value: 99 }, 1);
  await tick(); e.stop();
  assert.equal(t.sent.at(-1), 'stop');
  t.emit({ t: 'line', line: 'info depth 3 multipv 1 score cp 1 pv a2a3' });
  t.emit({ t: 'line', line: 'bestmove a2a3' });
  assert.equal((await p).best, 'a2a3');
});
test('newGame during a search stops it first, and both finish', async () => {
  let searching = false;
  const t = fake((l) => {
    if (l.startsWith('go ')) searching = true;
    if (l === 'stop' && searching) { searching = false; return ['bestmove a2a3']; }
    return l === 'isready' && !searching ? ['readyok'] : [];
  });
  const e = new Engine(t);
  const search = e.analyze('F', { kind: 'depth', value: 60 }, 1);
  await e.newGame();
  assert.equal((await search).best, 'a2a3');
  assert.ok(t.sent.indexOf('stop') < t.sent.indexOf('ucinewgame'));
});
test('close ends the host and fails the pending operation', async () => {
  const t = fake(() => []);
  let closed = false;
  t.close = () => { closed = true; };
  const e = new Engine(t);
  const p = e.analyze('F', { kind: 'depth', value: 5 }, 1);
  e.close();
  await assert.rejects(p);
  assert.ok(closed);
});
