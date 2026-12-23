// Runs on chess.com. When a game ends it reads the move list from the page and offers to analyse it.
// shortcut: selectors checked against a finished game page (2026-12), update them if chess.com changes its markup.
// On "Phân tích": Share dialog -> PGN tab -> read PGN -> close; the rebuilt move list is only a fallback.
const SEL = {
  over: '.game-over-modal-shell-content, .game-over-modal-header-component',
  name: '.user-username-component, [data-test-element="user-tagline-username"]',
};

function buildPgn(sans, white = '?', black = '?', result = '*') {
  let s = '';
  sans.forEach((m, i) => { s += (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + m + ' '; });
  return `[White "${white}"]\n[Black "${black}"]\n[Result "${result}"]\n\n${s}${result}`;
}

function readSans() {
  return [...document.querySelectorAll('.main-line-ply, .node.white-move, .node.black-move')]
    .map((el) => (el.querySelector('[data-figurine]')?.dataset.figurine ?? '') + (el.textContent ?? '').trim())
    .filter(Boolean);
}

function readGame() {
  const sans = readSans();
  if (!sans.length) return null;
  const names = [...document.querySelectorAll(SEL.name)].map((e) => e.textContent.trim()); // top player first
  const flipped = !!document.querySelector('.clock-top.clock-white'); // White's clock on top = White is the top player
  const [top, bottom] = names;
  const [white, black] = flipped ? [top, bottom] : [bottom, top];
  const hdr = document.querySelector('.game-over-modal-header-component')?.className ?? '';
  const result = /whiteWon/.test(hdr) ? '1-0' : /blackWon/.test(hdr) ? '0-1' : /draw/i.test(hdr) ? '1/2-1/2' : '*';
  return buildPgn(sans, white, black, result);
}

// The move list may still be rendering when the game-over box appears: retry for ~4 s.
async function waitPgn() {
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 500));
    const pgn = readGame();
    if (pgn) return pgn;
  }
  return null;
}

const isPgn = (t) => /^\s*\[\w+ "/.test(t ?? '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Clicks Share, switches to the PGN tab, reads the full PGN (headers, Elo, clocks), closes the dialog. null if anything is missing.
async function pgnFromShare() {
  const btn = document.querySelector('button[aria-label="Chia sẻ"], button[aria-label="Share"]');
  if (!btn) return null;
  btn.click();
  let ta = null;
  for (let i = 0; i < 15 && !ta; i++) {
    await sleep(200);
    [...document.querySelectorAll('button.cc-tab-item-component')].find((b) => /^\s*pgn\s*$/i.test(b.textContent))?.click();
    ta = document.querySelector('textarea[name="pgn"]');
    if (ta && !isPgn(ta.value)) ta = null;
  }
  if (!ta) return null;
  const pgn = ta.value;
  const modal = ta.closest('[role="dialog"], .cc-modal-component') ?? document;
  modal.querySelector('button[aria-label="Đóng"], button[aria-label="Close"]')?.click();
  return pgn;
}

function popup(pgn) {
  document.getElementById('sgr-popup')?.remove();
  const d = document.createElement('div');
  d.id = 'sgr-popup';
  d.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147483647;background:#262421;color:#fff;font:14px sans-serif;padding:14px 16px;border-radius:8px;box-shadow:0 4px 18px #0008;display:flex;gap:12px;align-items:center';
  const msg = document.createElement('span');
  msg.textContent = pgn ? 'Ván đã kết thúc.' : `Không đọc được nước đi (${readSans().length} nước, ${document.querySelectorAll('.node').length} node).`;
  d.append(msg);
  const go = document.createElement('button');
  go.textContent = 'Phân tích';
  go.style.cssText = 'background:#81b64c;color:#fff;border:0;border-radius:6px;padding:8px 14px;font-weight:700;cursor:pointer';
  go.onclick = async () => {
    try { go.disabled = true; const full = await pgnFromShare() ?? pgn; await chrome.runtime.sendMessage({ type: 'analyze', pgn: full }); d.remove(); } // pgn null: just opens the review page
    catch { go.disabled = false; msg.textContent = 'Extension vừa được reload: tải lại trang này.'; }
  };
  d.append(go);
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
    if (over && !shown) { shown = true; waitPgn().then(popup); }
    if (!over) shown = false; // next game on the same tab
  }).observe(document.body, { childList: true, subtree: true });
}

if (typeof module !== "undefined") module.exports = { buildPgn };
