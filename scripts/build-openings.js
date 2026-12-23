// One-off: builds extension/data/openings.json from lichess-org/chess-openings (CC0).
import { writeFileSync } from 'node:fs';
import { Chess } from '../extension/vendor/chess.js';
import { epd } from '../extension/lib/openings.js';

const out = {};
const len = {};
for (const f of 'abcde') {
  const res = await fetch(`https://raw.githubusercontent.com/lichess-org/chess-openings/master/${f}.tsv`);
  if (!res.ok) throw new Error(`${f}.tsv: ${res.status}`);
  for (const row of (await res.text()).split('\n').slice(1)) {
    const [eco, name, pgn] = row.split('\t');
    if (!pgn) continue;
    const c = new Chess();
    c.loadPgn(pgn);
    const key = epd(c.fen());
    const plies = c.history().length;
    if (!(key in out) || plies > len[key]) { out[key] = { eco, name }; len[key] = plies; }
  }
}
writeFileSync(new URL('../extension/data/openings.json', import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, 'positions');
