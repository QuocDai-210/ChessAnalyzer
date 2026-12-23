// Retry and Explore modes. Both leave automatically when the user navigates the review (ply-changed).
import { Chess } from './vendor/chess.js';
import { S, board, goTo, banner, fenAt, playerColor, engineReady, badge } from './review.js';
import { retryTargets, judgeRetry } from './lib/retry.js';
import { winPct } from './lib/score.js';

const $ = (id) => document.getElementById(id);
const dests = (chess) => {
  const m = new Map();
  for (const mv of chess.moves({ verbose: true })) (m.get(mv.from) ?? m.set(mv.from, []).get(mv.from)).push(mv.to);
  return m;
};
const orientation = () => (S.flipped ? 'black' : 'white');
const uciOf = (from, to, chess) => from + to + (chess.get(from)?.type === 'p' && /[18]$/.test(to) ? 'q' : '');

let mode = null; // 'retry' | 'explore' | null
function exitMode() {
  if (mode === 'explore') { S.engine?.stop(); $('lines').hidden = true; }
  if (mode === 'retry') $('retry-box').hidden = true;
  mode = null;
  $('b-retry').classList.remove('active'); $('b-explore').classList.remove('active');
}
document.addEventListener('ply-changed', exitMode);

// ---------------- Retry ----------------
const R = { targets: [], idx: 0, solved: false };

$('b-retry').onclick = async () => {
  if (mode === 'retry') { exitMode(); return goTo(S.ply); }
  if (!S.result) return banner('Hãy phân tích một ván trước.', 'info');
  exitMode();
  const color = playerColor() ?? (S.flipped ? 'b' : 'w');
  R.targets = retryTargets(S.result, color);
  R.idx = 0;
  if (!R.targets.length) return banner('Không có nước sai nào để thử lại. 👍', 'info');
  if (!(await engineReady())) return;
  mode = 'retry'; $('b-retry').classList.add('active');
  showRetry();
};

function showRetry(feedback = '', arrows = []) {
  const i = R.targets[R.idx];
  const m = S.result.moves[i];
  const chess = new Chess(m.fenBefore);
  const box = $('retry-box');
  box.hidden = false;
  box.innerHTML = `<div><strong>Retry ${R.idx + 1}/${R.targets.length}</strong> — ${badge(m.label)} bạn đã đi ${m.san} ở nước ${Math.floor(i / 2) + 1}. Hãy tìm nước tốt hơn.</div>
    <div class="head">${feedback}</div>
    <button id="r-hint">Gợi ý</button> <button id="r-solution">Xem đáp án</button> <button id="r-next">${R.idx + 1 < R.targets.length ? 'Bỏ qua / Tiếp' : 'Kết thúc'}</button>`;
  board.set(m.fenBefore, { orientation: orientation(), turn: chess.turn() === 'w' ? 'white' : 'black', arrows,
    movable: { dests: dests(chess), onMove: (from, to) => tryMove(i, chess, from, to) } });
  $('r-hint').onclick = () => showRetry(feedback, [{ from: m.best.uci.slice(0, 2), color: 'yellow' }]);
  $('r-solution').onclick = () => showRetry(`Đáp án: <b>${m.best.san ?? m.best.uci}</b>`, [{ from: m.best.uci.slice(0, 2), to: m.best.uci.slice(2, 4), color: 'green' }]);
  $('r-next').onclick = () => { if (++R.idx < R.targets.length) showRetry(); else { exitMode(); goTo(S.ply); } };
}

async function tryMove(i, chess, from, to) {
  const m = S.result.moves[i];
  const uci = uciOf(from, to, chess);
  chess.move({ from, to, promotion: uci[4] });
  let verdict;
  if (uci === m.best.uci || chess.isCheckmate()) verdict = 'correct';
  else {
    $('retry-box').querySelector('.head').textContent = 'Đang kiểm tra…';
    const r = await S.engine.analyze(chess.fen(), S.params.review.limit, 1);
    const opp = r.lines[0];
    const winAfterTry = chess.isStalemate() || !opp ? 50 : 100 - winPct(opp.score, opp.wdl, S.params.review.classify);
    verdict = judgeRetry({ winBefore: m.winBefore, winAfterTry, thresholds: S.params.review.classify.thresholds });
  }
  if (mode !== 'retry') return;
  showRetry(verdict === 'correct' ? '✔ Chính xác!' : `✘ Chưa phải. Thử nước khác (nước bạn đã đi: ${m.san}).`);
  if (verdict === 'correct') {
    board.set(chess.fen(), { orientation: orientation(), lastMove: [from, to] });
  }
}

// ---------------- Explore ----------------
const E = { chess: null, stack: [], run: 0, pending: null };

$('b-explore').onclick = async () => {
  if (mode === 'explore') { exitMode(); return goTo(S.ply); }
  if (!S.result) return banner('Hãy phân tích một ván trước.', 'info');
  exitMode();
  if (!(await engineReady())) return;
  mode = 'explore'; $('b-explore').classList.add('active');
  E.chess = new Chess(fenAt(S.ply)); E.stack = [];
  $('lines').hidden = false;
  exploreHere();
};

function exploreHere(lastMove) {
  const c = E.chess;
  board.set(c.fen(), { orientation: orientation(), turn: c.turn() === 'w' ? 'white' : 'black', lastMove,
    movable: { dests: dests(c), onMove: (from, to) => { E.stack.push(c.fen()); const mv = c.move({ from, to, promotion: uciOf(from, to, c)[4] }); exploreHere([mv.from, mv.to]); } } });
  const box = $('lines');
  box.innerHTML = `<div><button id="x-back" ${E.stack.length ? '' : 'disabled'}>↶ Đi lại</button> Explore — thử đi bất kỳ nước nào</div><div id="x-out"></div>`;
  $('x-back').onclick = () => { E.chess = new Chess(E.stack.pop()); exploreHere(); };
  runSearch();
}

async function runSearch() {
  const my = ++E.run;
  S.engine.stop();
  await E.pending?.catch(() => {}); // previous search must finish before a new one starts
  if (my !== E.run || mode !== 'explore') return;
  const fen = E.chess.fen();
  if (E.chess.isGameOver()) { $('x-out').textContent = E.chess.isCheckmate() ? 'Chiếu hết.' : 'Hoà.'; return; }
  const whiteToMove = fen.split(' ')[1] === 'w';
  const infos = new Map();
  const draw = () => {
    if (my !== E.run) return;
    $('x-out').innerHTML = [...infos.values()].sort((a, b) => a.multipv - b.multipv).map((i) => {
      const sc = i.score.mate !== undefined ? `#${whiteToMove ? i.score.mate : -i.score.mate}` : `${((whiteToMove ? i.score.cp : -i.score.cp) / 100).toFixed(2)}`;
      return `<div><b>${sc}</b> d${i.depth} ${pvToSan(fen, i.pv)}</div>`;
    }).join('');
  };
  try {
    E.pending = S.engine.analyze(fen, S.params.review.limit, S.params.review.exploreMultipv ?? 3, (i) => { infos.set(i.multipv, i); draw(); });
    await E.pending;
    draw();
  } catch (e) { if (my === E.run) banner(e.message); }
}

function pvToSan(fen, pv) {
  const c = new Chess(fen);
  const out = [];
  for (const u of pv.slice(0, 8)) {
    try { out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; }
  }
  return out.join(' ');
}
