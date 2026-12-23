// Scenario for scripts/e2e.mjs: review, Retry and Explore share one engine without breaking each other.
import assert from 'node:assert/strict';

const PGN = '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qf3 Nd4 5. Qd1 d5 6. a3 dxc4 7. h4 Qd6 8. b4 Bg4 9. f3 Bxf3 10. gxf3 Nxf3+ *';
const PGN2 = '1. d4 d5 2. c4 e6 3. Nc3 Nf6 *';
const BLACK_FIRST = '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 b - - 0 7"]\n\n7... Kd7 8. e4 *';
const EXPLORING = `document.querySelector('#b-explore.active') && document.getElementById('x-out')?.textContent`;

export default async ({ openPage, extId }) => {
  const p = await openPage(`chrome-extension://${extId}/review.html`);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const mod = (body) => p.eval(`import('./review.js').then(async (m) => { ${body} })`);
  const params = (kind, value) => p.eval(`chrome.storage.local.set({ params: { review: { limit: { kind: '${kind}', value: ${value} } }, uci: { Threads: 3, Hash: 48 } } })`);
  const click = (id) => p.eval(`document.getElementById('${id}').click()`);
  const text = (id) => p.eval(`document.getElementById('${id}').textContent`);
  const review = async (pgn) => { await p.eval(`document.getElementById('pgn').value = ${JSON.stringify(pgn)}`); await click('b-analyze'); };
  const done = (n) => p.waitFor(`import('./review.js').then((m) => !m.S.abort && m.S.result?.moves.length === ${n})`, 15000);

  await params('depth', 6);
  await review(PGN); await done(20);

  // Retry: a verdict must not land on the next puzzle.
  await mod(`m.S.params.review.limit = { kind: 'movetime', value: 1500 }`);
  await click('b-retry'); await p.waitFor(`!document.getElementById('retry-box').hidden`);
  const [from, to] = JSON.parse(await mod(`
    const { Chess } = await import('./vendor/chess.js');
    const { retryTargets } = await import('./lib/retry.js');
    const x = m.S.result.moves[retryTargets(m.S.result, 'w')[0]];
    const mv = new Chess(x.fenBefore).moves({ verbose: true }).find((y) => y.from + y.to !== x.best.uci.slice(0, 4));
    const b = document.querySelector('#board cg-board').getBoundingClientRect();
    const at = (s) => [b.left + (s.charCodeAt(0) - 96.5) * b.width / 8, b.top + (8.5 - s[1]) * b.height / 8];
    return JSON.stringify([at(mv.from), at(mv.to)]);`));
  await p.click(...from); await sleep(100); await p.click(...to);
  await p.waitFor(`document.getElementById('retry-box').textContent.includes('Đang kiểm tra')`, 3000);
  await click('r-next'); await sleep(2000);
  assert.match(await text('retry-box'), /Retry 2\//);
  assert.doesNotMatch(await text('retry-box'), /Chưa phải|Chính xác/);

  // Review started during a long Explore search.
  await click('b-retry');
  await mod(`m.S.params.review.limit = { kind: 'depth', value: 60 }`);
  await click('b-explore'); await p.waitFor(EXPLORING, 5000);
  await review(PGN2); await done(6);
  assert.equal(await text('banner'), '');
  assert.equal(await p.eval(`document.getElementById('lines').hidden`), true);
  await click('b-explore'); await p.waitFor(EXPLORING, 5000); // Explore still works
  await click('b-explore');

  // Double click on Explore, then a review before the engine is ready.
  await params('depth', 7);
  await p.eval(`document.getElementById('b-explore').click(); document.getElementById('b-explore').click()`);
  await review(PGN); await done(20);
  assert.equal(await text('banner'), '');

  // A long search nobody stopped must not block the next review.
  await params('depth', 8);
  await mod(`m.S.engine.analyze(m.S.game.startFen, { kind: 'depth', value: 60 }, 1)`+'.catch(() => {})');
  await review(PGN2); await done(6);

  // Explore and a second game are refused while a review runs.
  await params('movetime', 300); await review(PGN2); await sleep(400);
  await click('b-explore');
  await mod(`m.startReview('1. a3 *')`);
  assert.match(await text('banner'), /Đang phân tích/);
  await done(6);

  // Same params: cached. "Phân tích lại": computed again, with engine options back at the panel's values.
  await p.eval(`(() => { window.sent = []; window.ports = 0; const open = chrome.runtime.connectNative.bind(chrome.runtime);
    chrome.runtime.connectNative = (n) => { window.ports++; const port = open(n), f = port.postMessage.bind(port); port.postMessage = (x) => { window.sent.push(x.line); f(x); }; return port; }; })()`);
  await review(PGN2); await p.waitFor(`document.getElementById('banner').textContent.includes('đã lưu')`, 5000);
  await p.eval(`document.querySelector('[data-tab=params]').click()`); await p.waitFor(`document.getElementById('p-rerun')`, 5000);

  // Clearing the limit keeps the old value.
  assert.equal(await p.eval(`(() => { const i = document.querySelector('[data-path="review.limit.value"]'); i.value = ''; i.dispatchEvent(new Event('change', { bubbles: true })); return i.value; })()`), '300');
  await click('p-rerun'); await sleep(300); await done(6);
  const sent = await p.eval('window.sent');
  assert.ok(sent.includes('setoption name Skill Level value 20'));
  assert.ok(sent.some((l) => l.startsWith('go movetime 300')));

  assert.equal(await p.eval('window.ports'), 1); // movetime: one engine

  // Depth: one engine per thread. Cancel ends them all and leaves the page usable.
  await params('depth', 40); await review(PGN); await p.waitFor('window.ports === 4', 3000); await sleep(500);
  await click('b-cancel'); await p.waitFor(`document.getElementById('banner').textContent.includes('Đã huỷ')`, 2000);
  assert.equal(await mod('return m.S.abort'), null);

  // A dead engine is replaced.
  await mod(`m.S.engine.close()`);
  await click('b-explore'); await p.waitFor(EXPLORING, 8000);
  await click('b-explore');

  await review(BLACK_FIRST); await done(2);
  assert.deepEqual(await p.eval(`[...document.querySelectorAll('#moves .num')].map((e) => e.textContent)`), ['7.', '8.']);
  // Eval bar: White's share stays on White's side, whichever way the board is turned.
  const bar = () => mod(`await new Promise((r) => setTimeout(r, 400)); // height is animated
    const b = document.getElementById('evalbar').getBoundingClientRect(), f = document.getElementById('evalfill').getBoundingClientRect(), t = document.getElementById('evaltext');
    return JSON.stringify([Math.round(100 * f.height / b.height), Math.abs(f.top - b.top) < 1, Math.abs(f.bottom - b.bottom) < 1, t.textContent, t.className, t.getBoundingClientRect().top - b.top < b.height / 2]);`).then(JSON.parse);
  const flip = () => click('b-flip');
  await params('depth', 8);
  await review('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0'); await done(7); await click('b-last');
  assert.deepEqual(await bar(), [100, true, true, '#', 'w', false]);
  await flip(); assert.deepEqual(await bar(), [100, true, true, '#', 'w', true]);
  await click('b-prev'); assert.deepEqual((await bar()).slice(0, 5), [100, true, true, '#1', 'w']);
  await flip();
  await review('1. f3 e5 2. g4 Qh4# 0-1'); await done(4); await click('b-last');
  assert.deepEqual((await bar()).filter((_, i) => [0, 3, 4, 5].includes(i)), [0, '#', 'b', true]);
  await flip(); assert.deepEqual((await bar()).filter((_, i) => [0, 3, 4, 5].includes(i)), [0, '#', 'b', false]);
  await flip();
  await review('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/8/QQ2K3 b - - 0 1"]\n\n1... Kd7 2. Kd2 *'); await done(2); // White far ahead from the start
  const [h, , bottom, num] = await bar();
  assert.ok(h > 90 && bottom && num !== '0.0' && num.length <= 3, `${h} ${num}`);
  await flip(); const [h2, top2] = await bar(); assert.ok(h2 === h && top2);
  await flip();
  await review('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 *'); await done(6); // Explore moves the bar with its own search
  await click('b-first'); await mod(`m.setEval(0, { cp: 0 })`); await click('b-explore'); await p.waitFor(EXPLORING, 5000);
  assert.ok((await bar())[0] > 40); await click('b-explore');

  // The reload button opens the list and fetches it again, past the browser cache.
  await p.eval(`(() => { window.n = 0; window.fetch = async (url, init) => {
    if (init?.cache !== 'no-cache') throw new Error('cached fetch');
    if (url.endsWith('/archives')) return Response.json({ archives: ['https://api.chess.com/m'] });
    window.n++;
    return Response.json({ games: Array.from({ length: window.n }, (_, i) => ({ url: 'https://www.chess.com/game/live/' + i, rules: 'chess', pgn: '1. e4 *', end_time: 1700000000 + i,
      time_class: 'blitz', time_control: '180', white: { username: 'me', result: 'win', rating: 1 }, black: { username: 'opp' + i, result: 'resigned', rating: 1 } })) }, { headers: { 'last-modified': 'Wednesday, 23-Dec-2026 09:46:14 GMT+0000' } });
  }; const u = document.getElementById('h-user'); u.value = 'me'; u.dispatchEvent(new Event('change')); })()`);
  await click('h-reload'); await p.waitFor(`document.querySelectorAll('tr.game').length === 1`, 3000);
  await click('h-reload'); await p.waitFor(`document.querySelectorAll('tr.game').length === 2 && !document.getElementById('h-reload').disabled`, 3000);
  assert.match(await p.eval(`document.querySelector('tr.game').textContent`), /opp1/); // newest first
  assert.equal(await p.eval(`document.getElementById('p-games').hidden`), false);
  assert.match(await text('view-history'), /Dữ liệu chess.com lúc \d\d:\d\d/);
  await p.eval(`chrome.storage.local.set({ lastSeen: 1 })`); // what the background poll does on a new game
  await p.waitFor(`document.querySelectorAll('tr.game').length === 3`, 3000);
  if (process.env.SHOT) await p.shot(process.env.SHOT);

  assert.deepEqual(p.logs, []);
  console.log('e2e-engine: ok');
};
