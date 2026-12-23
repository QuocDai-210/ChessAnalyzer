import { Chess } from '../vendor/chess.js';
import { gamePhase, PHASES } from './phase.js';
import { winPct, moveAccuracy, gameAccuracy, estimateRating } from './score.js';
import { classifyMove } from './classify.js';
import { applySpecial, DEFAULT_SPECIAL } from './special.js';
import { lookup } from './openings.js';

const SKIP_PLIES = 8;
export const LABELS = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'forced', 'inaccuracy', 'mistake', 'miss', 'blunder'];
const KEY_LABELS = new Set(['brilliant', 'great', 'miss', 'mistake', 'blunder']);

export function parseGame(pgn) {
  const c = new Chess();
  try { c.loadPgn(pgn); } catch { throw new Error('PGN không hợp lệ'); }
  const headers = c.getHeaders();
  const history = c.history({ verbose: true });
  if (!history.length && !Object.keys(headers).length) throw new Error('PGN không hợp lệ');
  const startFen = headers.SetUp === '1' && headers.FEN ? headers.FEN : new Chess().fen();
  const moves = history.map((h) => ({
    san: h.san, uci: h.from + h.to + (h.promotion ?? ''), color: h.color,
    fenBefore: h.before, fenAfter: h.after,
    legalCount: new Chess(h.before).moves().length,
  }));
  return { headers, startFen, moves };
}

const white = (fen, v) => (fen.split(' ')[1] === 'w' ? v : 100 - v);
const flip = (s) => (s.mate !== undefined ? { mate: -s.mate } : { cp: -s.cp });

// `engines`: one engine, or several that share the positions between them.
export async function analyzeGame(game, engines, params, hooks = {}) {
  const { onProgress, signal } = hooks;
  const co = params.classify;
  const special = { ...DEFAULT_SPECIAL, ...co };
  const { moves } = game;
  const empty = () => Object.fromEntries(LABELS.map((l) => [l, 0]));
  const result = {
    headers: game.headers, startFen: game.startFen, moves: [], graph: [],
    accuracy: { w: null, b: null }, rating: { w: null, b: null },
    phaseAccuracy: { w: null, b: null }, counts: { w: empty(), b: empty() }, keyMoments: [], opening: null,
  };
  if (!moves.length) return result;

  const fens = [game.startFen, ...moves.map((m) => m.fenAfter)];
  const last = new Chess(fens.at(-1));
  const terminal = last.isCheckmate() ? 'mate' : last.isStalemate() ? 'stalemate' : null;
  const toAnalyze = [...new Set(terminal ? fens.slice(0, -1) : fens)];

  const evals = new Map();
  const queue = [...toAnalyze];
  await Promise.all([engines].flat().map(async (engine) => { while (queue.length) {
    signal?.throwIfAborted();
    const f = queue.shift();
    const r = await engine.analyze(f, params.limit, params.multipv);
    const lines = r.lines.length ? r.lines : [{ multipv: 1, score: { cp: 0 }, pv: r.best ? [r.best] : [] }];
    evals.set(f, { lines });
    onProgress?.(evals.size, toAnalyze.length);
  } }));
  signal?.throwIfAborted();

  const evalAt = (i) => (terminal && i === moves.length ? { terminal } : evals.get(fens[i]));
  const winOf = (e) => winPct(e.lines[0].score, e.lines[0].wdl, co);
  result.graph = fens.map((f, i) => {
    const e = evalAt(i);
    if (e.terminal) return e.terminal === 'mate' ? (moves.at(-1).color === 'w' ? 100 : 0) : 50;
    return white(f, winOf(e));
  });

  const perColor = { w: [], b: [] };
  const perPhase = { w: { opening: [], middlegame: [], endgame: [] }, b: { opening: [], middlegame: [], endgame: [] } };
  let prevLabel = null;
  moves.forEach((m, i) => {
    const before = evalAt(i), after = evalAt(i + 1);
    const input = { ply: i + 1, color: m.color, playedUci: m.uci, legalCount: m.legalCount,
      isBook: lookup(m.fenAfter) !== null, before, after, prevLabel };
    const base = classifyMove(input, co);
    const label = applySpecial({ ...input, playedUci: m.uci }, base, m.fenBefore, special);
    prevLabel = label;

    const bestUci = before.lines[0].pv[0] ?? null;
    let bestSan = null;
    if (bestUci) {
      try { bestSan = new Chess(m.fenBefore).move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] }).san; } catch { /* stale pv */ }
    }
    const evalAfter = after.terminal ? (after.terminal === 'mate' ? { mate: 0 } : { cp: 0 })
      : (fens[i + 1].split(' ')[1] === 'w' ? after.lines[0].score : flip(after.lines[0].score));
    const opening = lookup(m.fenAfter);
    if (opening) result.opening = opening;

    result.moves.push({ ...m, label, loss: base.loss, winBefore: base.winBefore, winAfter: base.winAfter,
      evalAfter, bestScore: before.lines[0].score, best: bestUci ? { uci: bestUci, san: bestSan } : null, pv: before.lines[0].pv, opening });
    result.counts[m.color][label]++;
    const entry = { acc: moveAccuracy(base.winBefore, base.winAfter, co.accuracyFactor), winBefore: base.winBefore };
    if (i >= SKIP_PLIES) { // chess.com-like: first 4 moves per side not counted (fit: MAE 5.0 -> 4.55)
      perColor[m.color].push(entry);
      perPhase[m.color][gamePhase(m.fenBefore, i)].push(entry);
    }
    if (KEY_LABELS.has(label)) result.keyMoments.push(i);
  });

  for (const c of ['w', 'b']) {
    result.accuracy[c] = gameAccuracy(perColor[c]);
    result.rating[c] = estimateRating(result.accuracy[c]);
    result.phaseAccuracy[c] = Object.fromEntries(PHASES.map((p) => [p, gameAccuracy(perPhase[c][p])]));
  }
  return result;
}
