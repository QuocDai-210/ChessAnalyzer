const BAD = new Set(['inaccuracy', 'mistake', 'blunder', 'miss']);

// Move indexes (0-based) of the player's bad moves, in game order.
export function retryTargets(result, playerColor) {
  return result.moves.flatMap((m, i) => (m.color === playerColor && BAD.has(m.label) ? [i] : []));
}

export function judgeRetry({ winBefore, winAfterTry, thresholds }) {
  const loss = Math.max(0, (winBefore - winAfterTry) / 100);
  return loss <= thresholds.good + 1e-9 ? 'correct' : 'wrong';
}
