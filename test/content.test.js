import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseGame } from '../extension/lib/analyzer.js';

const mod = { exports: {} };
vm.runInNewContext(readFileSync(new URL('../extension/content.js', import.meta.url), 'utf8'), { module: mod });

test('buildPgn output parses back into the same moves', () => {
  const pgn = mod.exports.buildPgn(['e4', 'e5', 'Nf3', 'Nc6'], 'odin_qdai', 'foe');
  const g = parseGame(pgn);
  assert.equal(g.moves.length, 4);
  assert.equal(g.headers.White, 'odin_qdai');
});
