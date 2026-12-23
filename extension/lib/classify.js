import { winPct } from './score.js';

export const DEFAULT_CLASSIFY = {
  thresholds: { excellent: 0.02, good: 0.05, inaccuracy: 0.10, mistake: 0.20 },
  missMinLoss: 0.10,
  source: 'logistic',
  k: 0.003, // fitted to chess.com accuracies (lichess uses 0.00368)
  bookEnabled: true,
  bookMaxPly: 30,
};

const EPS = 1e-9;
const topWin = (pos, o) => { const l = pos.lines[0]; return winPct(l.score, l.wdl, o); };

// Win% (for the mover) before and after the move, plus the loss in expected points.
export function classifyMove(m, opts = DEFAULT_CLASSIFY) {
  const o = { ...DEFAULT_CLASSIFY, ...opts, thresholds: { ...DEFAULT_CLASSIFY.thresholds, ...opts.thresholds } };
  const winBefore = topWin(m.before, o);
  const winAfter = m.after.terminal ? (m.after.terminal === 'mate' ? 100 : 50) : 100 - topWin(m.after, o);
  const loss = Math.max(0, (winBefore - winAfter) / 100);
  const out = (label) => ({ label, loss, winBefore, winAfter });

  if (m.legalCount === 1) return out('forced');
  if (o.bookEnabled && m.isBook && m.ply <= o.bookMaxPly) return out('book');
  if (m.playedUci === m.before.lines[0].pv[0] || loss < EPS) return out('best');

  const t = o.thresholds;
  const base = loss <= t.excellent + EPS ? 'excellent' : loss <= t.good + EPS ? 'good'
    : loss <= t.inaccuracy + EPS ? 'inaccuracy' : loss <= t.mistake + EPS ? 'mistake' : 'blunder';
  const bad = base === 'inaccuracy' || base === 'mistake' || base === 'blunder';
  if (bad && (m.prevLabel === 'mistake' || m.prevLabel === 'blunder') && loss >= o.missMinLoss - EPS) return out('miss');
  return out(base);
}
