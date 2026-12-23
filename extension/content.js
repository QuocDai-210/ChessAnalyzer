// Runs on chess.com. When a game ends it reads the move list from the page and offers to analyse it.
// shortcut: selectors are guessed from chess.com's current markup (untested on a live game), update them if chess.com changes it.
// PGN comes from the Share dialog (full headers); the move list on the page is only a fallback.
const SEL = {
  over: '.game-over-modal-content, .game-over-header-component, [data-cy="game-over-modal"], .board-modal-container-container .game-over-modal-shell-content',
  ply: '[data-ply]',
  name: '.user-username-component, [data-test-element="user-tagline-username"]',
};

function buildPgn(sans, white = '?', black = '?', result = '*') {
  let s = '';
  sans.forEach((m, i) => { s += (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + m + ' '; });
  return `[White "${white}"]\n[Black "${black}"]\n[Result "${result}"]\n\n${s}${result}`;
}

function readSans() {
  const seen = new Map();
  for (const el of document.querySelectorAll(SEL.ply)) {
    const n = +el.dataset.ply;
    const fig = el.querySelector('[data-figurine]')?.dataset.figurine ?? '';
    const txt = (el.textContent ?? '').trim();
    if (n && txt && !seen.has(n)) seen.set(n, fig + txt);
  }
  return [...seen.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
}

function readGame() {
  const sans = readSans();
  if (!sans.length) return null;
  const names = [...document.querySelectorAll(SEL.name)].map((e) => e.textContent.trim());
  const flipped = !!document.querySelector('wc-chess-board.flipped, .board.flipped');
  const [top, bottom] = names; // top player first in the DOM
  const [white, black] = flipped ? [top, bottom] : [bottom, top];
  return buildPgn(sans, white, black);
}

const isPgn = (t) => /^\s*\[\w+ "/.test(t ?? '') || /^\s*1\.\s*\S+/.test(t ?? '');
const findPgn = () => [...document.querySelectorAll('textarea, input')].map((e) => e.value).find(isPgn) ?? null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const byText = (sel, re) => [...document.querySelectorAll(sel)].find((e) => re.test(`${e.textContent} ${e.getAttribute('aria-label') ?? ''} ${e.title ?? ''} ${e.dataset?.cy ?? ''}`));

// Opens chess.com's Share dialog, switches to its PGN tab, reads the text, closes the dialog again.
async function pgnFromShare() {
  let pgn = findPgn();
  if (pgn) return pgn;
  byText('button, a, [role=button], [role=tab]', /share|chia sẻ/i)?.click();
  for (let i = 0; i < 10 && !pgn; i++) {
    await sleep(200);
    byText('button, [role=tab], .share-menu-tab-selector-tab, a', /^\s*pgn\s*$/i)?.click();
    pgn = findPgn();
  }
  if (pgn) document.querySelector('[aria-label*="close" i], .ui_outside-close-component, .ui_modal-close-icon')?.click();
  return pgn;
}

function popup(pgn) {
  document.getElementById('sgr-popup')?.remove();
  const d = document.createElement('div');
  d.id = 'sgr-popup';
  d.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147483647;background:#262421;color:#fff;font:14px sans-serif;padding:14px 16px;border-radius:8px;box-shadow:0 4px 18px #0008;display:flex;gap:12px;align-items:center';
  const msg = document.createElement('span');
  msg.textContent = pgn ? 'Ván đã kết thúc.' : 'Ván kết thúc nhưng không đọc được nước đi.';
  d.append(msg);
  if (pgn) {
    const go = document.createElement('button');
    go.textContent = 'Phân tích';
    go.style.cssText = 'background:#81b64c;color:#fff;border:0;border-radius:6px;padding:8px 14px;font-weight:700;cursor:pointer';
    go.onclick = () => { chrome.runtime.sendMessage({ type: 'analyze', pgn }); d.remove(); };
    d.append(go);
  }
  const x = document.createElement('button');
  x.textContent = '×';
  x.style.cssText = 'background:none;border:0;color:#aaa;font-size:18px;cursor:pointer';
  x.onclick = () => d.remove();
  d.append(x);
  document.body.append(d);
}

if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
  let shown = false;
  new MutationObserver(() => {
    const over = !!document.querySelector(SEL.over);
    if (over && !shown) { shown = true; setTimeout(async () => popup((await pgnFromShare()) ?? readGame()), 500); } // let the move list settle
    if (!over) shown = false; // next game on the same tab
  }).observe(document.body, { childList: true, subtree: true });
}

if (typeof module !== "undefined") module.exports = { buildPgn };
