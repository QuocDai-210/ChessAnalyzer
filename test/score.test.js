import test from 'node:test';
import assert from 'node:assert/strict';
import { winPct, moveAccuracy, gameAccuracy, estimateRating } from '../extension/lib/score.js';

const L = { source: 'logistic', k: 0.00368208 };
const near = (a, b, e) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);

test('winPct logistic', () => {
  near(winPct({ cp: 0 }, undefined, L), 50, 1e-9);
  near(winPct({ cp: 100 }, undefined, L), 59.1, 0.1);
  near(winPct({ cp: -100 }, undefined, L), 40.9, 0.1);
});
test('winPct mate', () => {
  assert.equal(winPct({ mate: 3 }, undefined, L), 100);
  assert.equal(winPct({ mate: -2 }, undefined, L), 0);
  assert.equal(winPct({ mate: 0 }, undefined, L), 0);
});
test('winPct wdl source and fallback', () => {
  assert.equal(winPct({ cp: 0 }, [600, 300, 100], { source: 'wdl', k: 0.00368208 }), 75);
  near(winPct({ cp: 100 }, undefined, { source: 'wdl', k: 0.00368208 }), 59.1, 0.1);
});
test('moveAccuracy', () => {
  near(moveAccuracy(50, 50, 0.04354), 100, 0.01);
  assert.ok(moveAccuracy(80, 20, 0.04354) < 10);
  for (const [a, b] of [[0, 100], [100, 0], [50, 99], [99, 0]]) {
    const v = moveAccuracy(a, b, 0.04354);
    assert.ok(v >= 0 && v <= 100);
  }
});
test('gameAccuracy', () => {
  assert.equal(gameAccuracy([]), null);
  assert.ok(Number.isFinite(gameAccuracy([{ acc: 90, winBefore: 50 }])));
  const v = gameAccuracy([{ acc: 100, winBefore: 50 }, { acc: 60, winBefore: 60 }, { acc: 80, winBefore: 40 }]);
  assert.equal(v, 80); // plain mean: closest fit to chess.com's published accuracies
});
test('estimateRating', () => {
  assert.equal(estimateRating(null), null);
  assert.equal(estimateRating(85), 1600);
  const r = estimateRating(70);
  assert.ok(r > 800 && r < 1200);
  assert.equal(estimateRating(10), 400);
  assert.equal(estimateRating(100), 2800);
});
