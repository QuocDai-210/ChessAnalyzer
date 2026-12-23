import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../extension/vendor/chess.js';
import { loadOpenings, lookup, isBook, epd } from '../extension/lib/openings.js';

loadOpenings(JSON.parse(readFileSync(new URL('../extension/data/openings.json', import.meta.url), 'utf8')));
const after = (...sans) => { const c = new Chess(); sans.forEach((s) => c.move(s)); return c.fen(); };

test('Ruy Lopez is found', () => {
  const o = lookup(after('e4', 'e5', 'Nf3', 'Nc6', 'Bb5'));
  assert.match(o.name, /Ruy Lopez/);
  assert.match(o.eco, /^C6/);
});
test('start position and a random middlegame are not book', () => {
  assert.equal(lookup(new Chess().fen()), null);
  assert.equal(lookup('8/8/4k3/8/8/4K3/4P3/8 w - - 0 1'), null);
});
test('isBook agrees with lookup; epd ignores move counters', () => {
  const f = after('e4', 'e5', 'Nf3', 'Nc6', 'Bb5');
  assert.equal(isBook(f), true);
  assert.equal(isBook(new Chess().fen()), false);
  assert.equal(epd(f).split(' ').length, 4);
});
