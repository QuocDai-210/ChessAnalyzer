import test from 'node:test';
import assert from 'node:assert/strict';
import { retryTargets, judgeRetry } from '../extension/lib/retry.js';

const result = { moves: [
  { color: 'w', label: 'book' }, { color: 'b', label: 'blunder' }, { color: 'w', label: 'mistake' },
  { color: 'b', label: 'good' }, { color: 'w', label: 'miss' }, { color: 'b', label: 'inaccuracy' }, { color: 'w', label: 'inaccuracy' },
] };

test('retryTargets returns the player\'s bad plies in order', () => {
  assert.deepEqual(retryTargets(result, 'w'), [2, 4, 6]);
  assert.deepEqual(retryTargets(result, 'b'), [1, 5]);
});
test('judgeRetry', () => {
  const t = { good: 0.05 };
  assert.equal(judgeRetry({ winBefore: 60, winAfterTry: 58, thresholds: t }), 'correct');
  assert.equal(judgeRetry({ winBefore: 60, winAfterTry: 40, thresholds: t }), 'wrong');
  assert.equal(judgeRetry({ winBefore: 60, winAfterTry: 55, thresholds: t }), 'correct'); // boundary 0.05
  assert.equal(judgeRetry({ winBefore: 60, winAfterTry: 70, thresholds: t }), 'correct');
});
