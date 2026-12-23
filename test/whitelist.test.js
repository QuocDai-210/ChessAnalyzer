import test from 'node:test';
import assert from 'node:assert/strict';
import { allowed } from '../host/whitelist.js';

test('allows normal commands', () => {
  for (const l of ['uci', 'isready', 'ucinewgame', 'stop', 'go depth 10', 'position fen 8/8/8/8/8/8/8/8 w - - 0 1',
    'setoption name Hash value 64', 'setoption name Clear Hash']) assert.equal(allowed(l), true, l);
});
test('rejects quit, debug log file, newlines, non-strings', () => {
  for (const l of ['quit', 'setoption name Debug Log File value /tmp/x', 'setoption name debug log file value /tmp/x',
    'setoption name Debug  Log\tFile value /tmp/x', 'uci\nquit', 'bench', '', 42]) assert.equal(allowed(l), false, String(l));
});
