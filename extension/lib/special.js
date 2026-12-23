import { Chess } from '../vendor/chess.js';
import { winPct } from './score.js';

export const DEFAULT_SPECIAL = {
  greatEnabled: true, brilliantEnabled: true,
  greatGap: 0.15, brilliantMaxWinAfter: 97,
};

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function balance(chess, color) {
  let b = 0;
  for (const row of chess.board()) for (const sq of row) {
    if (sq) b += (sq.color === color ? 1 : -1) * VAL[sq.type];
  }
  return b;
}

// True when, after the move, the opponent can capture (and the mover recapture once)
// leaving the mover at least 2 points of material worse off than before the move.
export function isSacrifice(fenBefore, uci) {
  const c = new Chess(fenBefore);
  const me = c.turn();
  const before = balance(c, me);
  const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  if (mv.promotion) return false;
  let worst = balance(c, me);
  for (const cap of c.moves({ verbose: true }).filter((m) => m.captured)) {
    c.move(cap);
    const recapture = Math.max(0, ...c.moves({ verbose: true }).filter((m) => m.captured).map((m) => VAL[m.captured]));
    worst = Math.min(worst, balance(c, me) + recapture);
    c.undo();
  }
  return worst <= before - 2;
}

const win = (line, o) => winPct(line.score, line.wdl, o);

export function isGreat(m, base, o) {
  if (base.label !== 'best') return false;
  const lines = m.before.lines;
  if (lines.length >= 2 && win(lines[0], o) - win(lines[1], o) >= o.greatGap * 100) return true;
  return base.winBefore < 40 && base.winAfter >= 45;
}

export function isBrilliant(m, base, fenBefore, o) {
  if (base.label !== 'best' && base.label !== 'excellent') return false;
  if (base.winBefore >= o.brilliantMaxWinAfter) return false;
  if (base.winAfter < 50 || base.winAfter > o.brilliantMaxWinAfter) return false;
  return isSacrifice(fenBefore, m.playedUci);
}

export function applySpecial(m, base, fenBefore, o) {
  if (o.brilliantEnabled && isBrilliant(m, base, fenBefore, o)) return 'brilliant';
  if (o.greatEnabled && isGreat(m, base, o)) return 'great';
  return base.label;
}
