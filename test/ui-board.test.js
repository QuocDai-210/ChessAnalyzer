import test from 'node:test';
import assert from 'node:assert/strict';
import { markPos } from '../extension/lib/ui-board.js';

test('markPos gives the top-right corner of the square, in % of the board', () => {
  assert.deepEqual(markPos('a1', 'white'), { left: 12.5, top: 87.5 });
  assert.deepEqual(markPos('h8', 'white'), { left: 100, top: 0 });
  assert.deepEqual(markPos('e4', 'white'), { left: 62.5, top: 50 });
});
test('markPos mirrors both axes when the board is flipped', () => {
  assert.deepEqual(markPos('a1', 'black'), { left: 100, top: 0 });
  assert.deepEqual(markPos('h8', 'black'), { left: 12.5, top: 87.5 });
});
