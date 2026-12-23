import { Chess } from './vendor/chess.js';
import { Engine, connectNativeTransport } from './lib/engine.js';
import { parseGame, analyzeGame, LABELS } from './lib/analyzer.js';
import { loadParams, saveParams, validateUci, splitThreads } from './lib/params.js';
import { mountParamsPanel } from './lib/ui-params.js';
import { loadOpenings } from './lib/openings.js';
import { mountBoard } from './lib/ui-board.js';
import { renderGraph } from './lib/ui-graph.js';
import { coachText } from './lib/coach.js';
import { esc } from './lib/html.js';
import { badgeHtml } from './lib/badge.js';
import { PHASES } from './lib/phase.js';
import { cacheKey, createCache, idbStore } from './lib/cache.js';

const cache = createCache(idbStore(), 20);

const $ = (id) => document.getElementById(id);

// ---- shared state (other modules read/write S) ----
export const S = { username: null, engine: null, options: null, params: null, pgn: null, game: null, result: null, ply: 0, flipped: false, abort: null };
export const board = mountBoard($('board'));

export function banner(msg, kind = 'error') {
  const b = $('banner');
  b.textContent = msg; b.className = kind === 'info' ? 'info' : ''; b.hidden = !msg;
}
export const badge = badgeHtml;

// ---- engine ----
let connecting = null; // shared, so two callers never start two engines
export async function ensureEngine() {
  if (S.engine && !S.engine.dead) return true;
  return connecting ??= connect().finally(() => { connecting = null; });
}
async function connect() {
  resetEngine();
  let e;
  try {
    e = new Engine(connectNativeTransport());
    S.options = await e.init();
    S.engine = e;
    return true;
  } catch (err) {
    e?.close();
    banner(err.message);
    return false;
  }
}
function resetEngine() { S.engine?.close(); S.engine = null; }

// Engine for retry/explore, with the current UCI options. False if a review took the engine meanwhile.
let preparing = null;
export const engineReady = () => (preparing ??= prepare().finally(() => { preparing = null; }));
async function prepare() {
  if (!(await ensureEngine()) || S.abort) return false;
  try {
    S.params ??= await loadParams(chrome.storage.local);
    if (S.abort) return false;
    await applyUci();
  } catch (e) {
    if (!S.abort) { banner(e.message); resetEngine(); }
    return false;
  }
  return !S.abort;
}

export async function applyUci() {
  await S.engine.settle(); // setoption blocks the engine until a search ends, so it would never read "stop"
  await configure(S.engine, uciOptions());
}
function uciOptions() {
  const uci = validateUci(S.options, S.params.uci);
  if (S.params.review.classify.source === 'wdl') uci.UCI_ShowWDL = true; // engine only prints wdl when asked
  return uci;
}
async function configure(engine, uci) {
  for (const [name, value] of Object.entries(uci)) engine.setOption(name, value);
  await engine.newGame();
}

// ---- running a review ----
export const BUSY = 'Đang phân tích một ván. Hãy chờ xong hoặc bấm Huỷ.';
export async function startReview(pgn, { force = false } = {}) {
  if (S.abort) return banner(BUSY, 'info');
  banner('');
  let game;
  try { game = parseGame(pgn); } catch (e) { banner(e.message); return; }
  if (!game.moves.length) { banner('Ván này chưa có nước đi nào.'); return; }
  S.abort = new AbortController(); // set before the first await: it is what marks the engine as taken
  $('b-analyze').disabled = true;
  const { signal } = S.abort;
  const pool = []; // engines of this review only
  const closePool = () => pool.splice(0).forEach((e) => e.close());
  signal.addEventListener('abort', closePool);
  try {
    goTo(S.ply); // leaves retry/explore
    S.pgn = pgn;
    S.params = await loadParams(chrome.storage.local);
    const key = cacheKey(pgn, S.params);
    const cached = force ? undefined : await cache.get(key).catch(() => undefined);
    if (cached) {
      S.game = game; S.result = cached; S.ply = 0; S.flipped = startFlipped();
      renderAll(); showTab('moves');
      banner('Kết quả đã lưu từ lần phân tích trước (cùng ván, cùng tham số).', 'info');
      return;
    }
    await preparing; // a Retry/Explore click may still be setting the engine up
    if (!(await ensureEngine())) return;
    $('progress').hidden = false; $('prog').value = 0; $('prog-text').textContent = '';
    await S.engine.settle(); // leave the CPU to the review
    const uci = uciOptions();
    const { engines, ...share } = splitThreads(uci, S.params.review.limit.kind, game.moves.length + 1);
    signal.throwIfAborted();
    for (let i = 0; i < engines; i++) pool.push(new Engine(connectNativeTransport()));
    await Promise.all(pool.map(async (e) => { await e.init(); await configure(e, { ...uci, ...share }); }));
    const result = await analyzeGame(game, [...pool], S.params.review, {
      signal,
      onProgress: (d, t) => { $('prog').max = t; $('prog').value = d; $('prog-text').textContent = `${d}/${t} vị trí`; },
    });
    cache.put(key, result).catch(() => {});
    S.game = game; S.result = result; S.ply = 0;
    S.flipped = startFlipped(); // show the user's side at the bottom
    renderAll(); showTab('moves'); banner('');
  } catch (e) {
    if (signal.aborted) banner('Đã huỷ phân tích.', 'info');
    else { banner(e.message); resetEngine(); }
  } finally {
    closePool();
    $('progress').hidden = true; $('b-analyze').disabled = false; S.abort = null;
  }
}

// ---- rendering ----
export const fenAt = (p) => (p === 0 ? S.game.startFen : S.game.moves[p - 1].fenAfter);
export const moveNo = (m) => m.fenBefore.split(' ')[5]; // from the position: a PGN may start anywhere

// Eval bar. `win` = White's win%, `score` = from White's side. White's part is always `win` tall, on White's side of the board.
// The number has no sign: it sits on the side that is ahead.
export function setEval(win, score) {
  const fill = $('evalfill'), et = $('evaltext');
  fill.style.height = `${win}%`;
  fill.style.top = S.flipped ? '0' : 'auto'; fill.style.bottom = S.flipped ? 'auto' : '0';
  const whiteAhead = win >= 50, atBottom = whiteAhead !== S.flipped, pawns = Math.abs(score.cp) / 100;
  et.textContent = score.mate !== undefined ? `#${Math.abs(score.mate) || ''}` : pawns.toFixed(pawns < 9.95 ? 1 : 0); // 22px wide: no room for "12.3"
  et.className = whiteAhead ? 'w' : 'b';
  et.style.top = atBottom ? 'auto' : '0'; et.style.bottom = atBottom ? '0' : 'auto';
}
// `s` is from the side to move, as the engine reports it.
export const whiteScore = (fen, s) => (fen.split(' ')[1] === 'w' ? s : s.mate !== undefined ? { mate: -s.mate } : { cp: -s.cp });
export function showEvalAt(ply) {
  const ms = S.result.moves;
  setEval(S.result.graph[ply], ply > 0 ? ms[ply - 1].evalAfter : whiteScore(ms[0].fenBefore, ms[0].bestScore));
}

export function renderAll() {
  const { result: r, game: g } = S;
  const h = g.headers;
  $('game-title').textContent = `${h.White ?? '?'} vs ${h.Black ?? '?'} · ${h.Result ?? ''}${r.opening ? ' · ' + r.opening.name : ''}`;
  renderSummary(); renderMoves(); renderMoments(); renderPlayers();
  goTo(0);
}

function renderPlayers() {
  const h = S.game.headers;
  const p = (c) => `<span class="pc ${c}"></span><strong>${esc((c === 'w' ? h.White : h.Black) ?? '?')}</strong> ${esc((c === 'w' ? h.WhiteElo : h.BlackElo) ?? '')}
    <span class="accnum ${c}" title="accuracy">${S.result.accuracy[c]?.toFixed(1) ?? '–'}</span>`;
  const bottom = S.flipped ? 'b' : 'w';
  $('player-bottom').innerHTML = p(bottom);
  $('player-top').innerHTML = p(bottom === 'w' ? 'b' : 'w');
}

function renderSummary() {
  const { result: r, game: { headers: h } } = S;
  const side = (c, name) => `<div class="accside"><span class="who">${esc(name ?? '?')}</span>
    <span class="accnum ${c}">${r.accuracy[c] === null ? '–' : r.accuracy[c].toFixed(1)}</span><span class="est" title="ước tính">≈${r.rating[c] ?? '–'}</span></div>`;
  const rows = LABELS.filter((l) => r.counts.w[l] || r.counts.b[l]).map((l) =>
    `<span class="lab t-${l}">${l[0].toUpperCase() + l.slice(1)}</span><span>${r.counts.w[l] || 0}</span>${badge(l)}<span>${r.counts.b[l] || 0}</span>`).join('');
  const f1 = (v) => (v == null ? '–' : v.toFixed(0));
  const phases = r.phaseAccuracy ? `<div class="phases"><span></span>${['Khai cuộc', 'Trung cuộc', 'Tàn cuộc'].map((t) => `<span>${t}</span>`).join('')}
    ${['w', 'b'].map((c) => `<span class="who">${c === 'w' ? 'Trắng' : 'Đen'}</span>${PHASES.map((p) => `<b>${f1(r.phaseAccuracy[c][p])}</b>`).join('')}`).join('')}</div>` : ''; // old cached results have no phaseAccuracy
  $('summary').innerHTML = `<div class="acc">${side('w', h.White)}${side('b', h.Black)}</div>${phases}<div class="cls">${rows}</div>`;
}

function renderMoves() {
  const ms = S.result.moves;
  let html = '';
  ms.forEach((m, i) => {
    if (m.color === 'w') html += `<div class="num">${moveNo(m)}.</div>`;
    else if (i === 0) html += `<div class="num">${moveNo(m)}.</div><div></div>`;
    html += `<button data-ply="${i + 1}">${badge(m.label)}${m.san}</button>`;
  });
  $('moves').innerHTML = html;
  $('moves').onclick = (e) => { const b = e.target.closest('button[data-ply]'); if (b) goTo(+b.dataset.ply); };
}

function renderMoments() {
  const r = S.result;
  const chips = r.keyMoments.map((i) => {
    const m = r.moves[i];
    return `<button class="m" data-ply="${i + 1}">${badge(m.label)} ${moveNo(m)}${m.color === 'w' ? '.' : '...'}${esc(m.san)}</button>`;
  }).join('');
  $('moments').innerHTML = `<strong>Key moments</strong> <button id="km-prev">◀</button><button id="km-next">▶</button> ${chips || '<em>Không có</em>'}`;
  $('moments').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.ply) return goTo(+b.dataset.ply);
    const plies = r.keyMoments.map((i) => i + 1);
    const next = b.id === 'km-next' ? plies.find((p) => p > S.ply) : [...plies].reverse().find((p) => p < S.ply);
    if (next) goTo(next);
  };
}

export function goTo(p) {
  if (!S.game) return;
  const n = S.game.moves.length;
  S.ply = Math.max(0, Math.min(n, p));
  const fen = fenAt(S.ply);
  const prev = S.ply > 0 ? S.game.moves[S.ply - 1] : null;
  const arrows = [];
  const played = prev ? S.result.moves[S.ply - 1] : null;
  // best move shown after the move is played (chess.com style), not before; skipped when the player already played it
  if ($('c-best').checked && played?.best && played.best.uci !== prev.uci) arrows.push({ from: played.best.uci.slice(0, 2), to: played.best.uci.slice(2, 4), color: 'green' });
  const lab = played?.label ?? null;
  board.set(fen, {
    mark: lab ? { square: prev.uci.slice(2, 4), html: badge(lab) } : undefined,
    lastMove: prev ? [prev.uci.slice(0, 2), prev.uci.slice(2, 4)] : undefined,
    arrows, turn: fen.split(' ')[1] === 'w' ? 'white' : 'black',
    orientation: S.flipped ? 'black' : 'white',
  });
  showEvalAt(S.ply);
  document.querySelectorAll('#moves button').forEach((b) => b.classList.toggle('cur', +b.dataset.ply === S.ply));
  scrollToCurrent();
  renderGraph($('graph'), S.result.graph, S.ply, goTo);
  renderCoach();
  document.dispatchEvent(new CustomEvent('ply-changed'));
}

function scrollToCurrent() {
  const cur = document.querySelector('#moves button.cur'); // scroll only the list, never the page
  if (cur) { const box = $('moves'); box.scrollTop = Math.max(0, cur.offsetTop - box.offsetTop - box.clientHeight / 2); }
}

// Board side at game start: the saved "Hướng bàn cờ" option (auto = the user's side at the bottom).
export const startFlipped = () => { const o = $('o-orient').value; return o === 'black' || (o === 'auto' && playerColor() === 'b'); };

export function playerColor() {
  const u = S.username?.toLowerCase();
  if (!u) return null;
  const h = S.game.headers;
  return h.White?.toLowerCase() === u ? 'w' : h.Black?.toLowerCase() === u ? 'b' : null;
}

function renderCoach() {
  const m = S.ply > 0 ? S.result.moves[S.ply - 1] : null;
  if (!m) { $('coach').innerHTML = '<div class="detail">Chọn một nước đi (hoặc dùng ← →) để xem nhận xét.</div>'; return; }
  const t = coachText(m, { playerColor: playerColor() });
  $('coach').innerHTML = `<div class="head t-${m.label}">${badge(m.label)} ${esc(t.headline)}</div><div class="detail">${esc(t.detail)}</div>`;
}

// ---- wiring ----
$('b-first').onclick = () => goTo(0);
$('b-prev').onclick = () => goTo(S.ply - 1);
$('b-next').onclick = () => goTo(S.ply + 1);
$('b-last').onclick = () => goTo(1e9);
$('b-flip').onclick = () => { S.flipped = !S.flipped; if (S.game) { renderPlayers(); goTo(S.ply); } };
$('c-best').onchange = () => goTo(S.ply);
chrome.storage.local.get('orient').then(({ orient }) => { if (orient) $('o-orient').value = orient; });
$('o-orient').onchange = () => {
  chrome.storage.local.set({ orient: $('o-orient').value });
  if (S.game) { S.flipped = startFlipped(); renderPlayers(); goTo(S.ply); }
};
$('b-analyze').onclick = () => startReview($('pgn').value);
$('b-cancel').onclick = () => { S.abort?.abort(); S.engine?.stop(); };
document.addEventListener('keydown', (e) => {
  if (/^(TEXTAREA|INPUT|SELECT)$/.test(e.target.tagName)) return;
  if (e.key === 'ArrowLeft') goTo(S.ply - 1);
  else if (e.key === 'ArrowRight') goTo(S.ply + 1);
  else if (e.key === 'Home') goTo(0);
  else if (e.key === 'End') goTo(1e9);
});
export function showTab(name) {
  document.querySelectorAll('.pane').forEach((p) => { p.hidden = p.id !== `p-${name}`; });
  document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === name));
  if (name === 'moves') scrollToCurrent(); // a hidden list cannot scroll
  if (name === 'params') openParams();
  document.dispatchEvent(new CustomEvent('tab-shown', { detail: name }));
}
$('tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); };
async function openParams() {
  if (!(await ensureEngine())) return showTab('moves');
  S.params ??= await loadParams(chrome.storage.local);
  mountParamsPanel($('params'), {
    options: S.options, params: S.params,
    onChange: (p) => saveParams(chrome.storage.local, p), // at once: "Phân tích lại" reads it back
    onButton: (name) => S.engine?.setOption(name, null),
    onRerun: () => { if (S.pgn) { showTab('moves'); startReview(S.pgn, { force: true }); } else banner('Chưa có ván nào để phân tích lại.'); },
  });
}

// ---- boot ----
// A pending game is set by the background script (notification click / auto-open); it may arrive while the page is open.
async function consumePending() {
  const { pendingGame } = await chrome.storage.session.get('pendingGame');
  if (!pendingGame?.pgn) return;
  await chrome.storage.session.remove('pendingGame');
  if (S.abort) { S.abort.abort(); S.engine?.stop(); while (S.abort) await new Promise((r) => setTimeout(r, 50)); }
  $('pgn').value = pendingGame.pgn;
  startReview(pendingGame.pgn);
}
chrome.storage.onChanged.addListener((changes, area) => { if (area === 'session' && changes.pendingGame?.newValue) consumePending(); });

board.set(new Chess().fen());
$('coach').innerHTML = '<div class="detail">Ván vừa kết thúc sẽ tự hiện thông báo. Hoặc chọn một ván trong tab “Ván đấu”.</div>';
(async () => {
  S.username = (await chrome.storage.local.get('username')).username ?? null;
  loadOpenings(await (await fetch('data/openings.json')).json());
  consumePending();
})();
