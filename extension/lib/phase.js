// shortcut: fixed rule (opening = first 10 moves, endgame = ≤6 knights/bishops/rooks/queens left), not lichess' full divider; refine if phases feel off.
export function gamePhase(fen, ply) {
  const pieces = (fen.split(' ')[0].match(/[nbrq]/gi) ?? []).length;
  if (pieces <= 6) return 'endgame';
  return ply < 20 ? 'opening' : 'middlegame';
}
export const PHASES = ['opening', 'middlegame', 'endgame'];
