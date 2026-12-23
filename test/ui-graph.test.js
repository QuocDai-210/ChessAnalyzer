import test from 'node:test';
import assert from 'node:assert/strict';
import { graphPoints } from '../extension/lib/ui-graph.js';

test('graphPoints maps win% to y and index to x', () => {
  assert.deepEqual(graphPoints([50, 100, 0], 100, 200), [{ x: 0, y: 100 }, { x: 50, y: 0 }, { x: 100, y: 200 }]);
});
test('single point does not divide by zero', () => {
  assert.deepEqual(graphPoints([50], 100, 200), [{ x: 0, y: 100 }]);
});
