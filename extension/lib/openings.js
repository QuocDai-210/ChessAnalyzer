import { Chess } from '../vendor/chess.js';

let table = {};

// First four FEN fields; the en-passant square is kept only if a legal en-passant capture exists.
export function epd(fen) {
  const f = fen.split(' ').slice(0, 4);
  if (f[3] !== '-') {
    const hasEp = new Chess(fen).moves({ verbose: true }).some((m) => m.flags.includes('e'));
    if (!hasEp) f[3] = '-';
  }
  return f.join(' ');
}

export function loadOpenings(json) { table = json; }
export function lookup(fen) { return table[epd(fen)] ?? null; }
export function isBook(fen) { return lookup(fen) !== null; }
