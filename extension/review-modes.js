// Retry and Explore modes. Both leave automatically when the user navigates the review (ply-changed).
import { Chess } from './vendor/chess.js';
import { S, board, goTo, banner, fenAt, playerColor, engineReady, badge, moveNo, BUSY, setEval, showEvalAt, whiteScore } from './review.js';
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
  if (mode) S.engine?.stop();
  if (mode === 'explore') $('lines').hidden = true;
  if (mode === 'retry') $('retry-box').hidden = true;
  mode = null;
  $('b-retry').classList.remove('active'); $('b-explore').classList.remove('active');
}
document.addEventListener('ply-changed', exitMode);

// ---------------- Retry ----------------
const R = { targets: [], idx: 0, run: 0 };

$('b-retry').onclick = async () => {
  if (mode === 'retry') { exitMode(); return goTo(S.ply); }
  if (S.abort) return banner(BUSY, 'info');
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
  R.run++; S.engine?.stop(); // drops the verdict of a move still being checked
  const i = R.targets[R.idx];
  const m = S.result.moves[i];
  const chess = new Chess(m.fenBefore);
  showEvalAt(i);
  const box = $('retry-box');
  box.hidden = false;
  box.innerHTML = `<div><strong>Retry ${R.idx + 1}/${R.targets.length}</strong> — ${badge(m.label)} bạn đã đi ${m.san} ở nước ${moveNo(m)}. Hãy tìm nước tốt hơn.</div>
    <div class="head">${feedback}</div>
    <div class="row"><button id="r-hint">Gợi ý</button> <button id="r-solution">Xem đáp án</button> <button id="r-next">${R.idx + 1 < R.targets.length ? 'Bỏ qua / Tiếp' : 'Kết thúc'}</button></div>`;
  board.set(m.fenBefore, { orientation: orientation(), turn: chess.turn() === 'w' ? 'white' : 'black', arrows,
    movable: { dests: dests(chess), onMove: (from, to) => tryMove(i, chess, from, to) } });
  $('r-hint').onclick = () => showRetry(feedback, [{ from: m.best.uci.slice(0, 2), color: 'yellow' }]);
  $('r-solution').onclick = () => showRetry(`Đáp án: <b>${m.best.san ?? m.best.uci}</b>`, [{ from: m.best.uci.slice(0, 2), to: m.best.uci.slice(2, 4), color: 'green' }]);
  $('r-next').onclick = () => { if (++R.idx < R.targets.length) showRetry(); else { exitMode(); goTo(S.ply); } };
}

async function tryMove(i, chess, from, to) {
  const m = S.result.moves[i];
  const uci = m.best.uci.startsWith(from + to) ? m.best.uci : uciOf(from, to, chess); // the answer may promote to a knight
  const my = ++R.run;
  chess.move({ from, to, promotion: uci[4] });
  let verdict;
  if (uci === m.best.uci || chess.isCheckmate()) verdict = 'correct';
  else {
    $('retry-box').querySelector('.head').textContent = 'Đang kiểm tra…';
    let r;
    try {
      await S.engine.settle();
      if (my !== R.run || mode !== 'retry') return;
      r = await S.engine.analyze(chess.fen(), S.params.review.limit, 1);
    } catch (e) { if (my === R.run) banner(e.message); return; }
    if (my !== R.run || mode !== 'retry') return;
    const opp = r.lines[0];
    const winAfterTry = chess.isStalemate() || !opp ? 50 : 100 - winPct(opp.score, opp.wdl, S.params.review.classify);
    verdict = judgeRetry({ winBefore: m.winBefore, winAfterTry, thresholds: S.params.review.classify.thresholds });
  }
  showRetry(verdict === 'correct' ? '✔ Chính xác!' : `✘ Chưa phải. Thử nước khác (nước bạn đã đi: ${m.san}).`);
  if (verdict === 'correct') {
    board.set(chess.fen(), { orientation: orientation(), lastMove: [from, to] });
  }
}

// ---------------- Explore ----------------
const E = { chess: null, stack: [], run: 0 };

$('b-explore').onclick = async () => {
  if (mode === 'explore') { exitMode(); return goTo(S.ply); }
  if (S.abort) return banner(BUSY, 'info');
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
  await S.engine.settle(); // previous search must finish before a new one starts
  if (my !== E.run || mode !== 'explore') return;
  const fen = E.chess.fen();
  if (E.chess.isGameOver()) {
    const mate = E.chess.isCheckmate();
    setEval(mate ? (E.chess.turn() === 'w' ? 0 : 100) : 50, mate ? { mate: 0 } : { cp: 0 });
    $('x-out').textContent = mate ? 'Chiếu hết.' : 'Hoà.';
    return;
  }
  const whiteToMove = fen.split(' ')[1] === 'w';
  const infos = new Map();
  const draw = () => {
    if (my !== E.run || mode !== 'explore') return;
    const top = infos.get(1);
    if (top) { const win = winPct(top.score, top.wdl, S.params.review.classify); setEval(whiteToMove ? win : 100 - win, whiteScore(fen, top.score)); }
    $('x-out').innerHTML = [...infos.values()].sort((a, b) => a.multipv - b.multipv).map((i) => {
      const sc = i.score.mate !== undefined ? `#${whiteToMove ? i.score.mate : -i.score.mate}` : `${((whiteToMove ? i.score.cp : -i.score.cp) / 100).toFixed(2)}`;
      return `<div><b>${sc}</b> d${i.depth} ${pvToSan(fen, i.pv)}</div>`;
    }).join('');
  };
  try {
    await S.engine.analyze(fen, S.params.review.limit, S.params.review.exploreMultipv ?? 3, (i) => { infos.set(i.multipv, i); draw(); });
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
