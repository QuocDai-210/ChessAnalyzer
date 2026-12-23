const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Win% (0..100) for the side to move.
export function winPct(score, wdl, opts) {
  if (score.mate !== undefined) return score.mate > 0 ? 100 : 0;
  if (opts.source === 'wdl' && wdl) return (wdl[0] + wdl[1] / 2) / 10;
  return 50 + 50 * (2 / (1 + Math.exp(-opts.k * score.cp)) - 1);
}

export function moveAccuracy(winBefore, winAfter, factor) {
  return clamp(103.1668 * Math.exp(-factor * (winBefore - winAfter)) - 3.1669, 0, 100);
}

const stddev = (xs) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
};

// Lichess method: mean of (volatility-weighted mean, harmonic mean).
export function gameAccuracy(perMove) {
  if (!perMove.length) return null;
  const weights = perMove.map((_, i) =>
    clamp(stddev(perMove.slice(Math.max(0, i - 1), i + 2).map((m) => m.winBefore)), 0.5, 12));
  const wsum = weights.reduce((a, b) => a + b, 0);
  const weighted = perMove.reduce((a, m, i) => a + m.acc * weights[i], 0) / wsum;
  const harmonic = perMove.length / perMove.reduce((a, m) => a + 1 / Math.max(m.acc, 0.1), 0);
  return (weighted + harmonic) / 2;
}

const RATING_TABLE = [[40, 400], [60, 800], [75, 1200], [85, 1600], [92, 2000], [96, 2400], [99, 2800]];

export function estimateRating(accuracy) {
  if (accuracy === null) return null;
  const t = RATING_TABLE;
  if (accuracy <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    if (accuracy <= t[i][0]) {
      const [x0, y0] = t[i - 1], [x1, y1] = t[i];
      return Math.round(y0 + ((accuracy - x0) / (x1 - x0)) * (y1 - y0));
    }
  }
  return t.at(-1)[1];
}
