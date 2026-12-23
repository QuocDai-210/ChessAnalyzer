import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyMove, DEFAULT_CLASSIFY } from '../extension/lib/classify.js';

const W = { source: 'wdl' }; // wdl makes win% exact: (w + d/2)/10
const pos = (win, pv = ['d2d4']) => ({ lines: [{ multipv: 1, score: { cp: 0 }, wdl: [win * 10, 0, 1000 - win * 10], pv }] });
// mover win% before = wb, after the move = wa  (opponent to move after => opp win = 100 - wa)
const mv = (wb, wa, extra = {}) => ({
  ply: 10, color: 'w', playedUci: 'e2e4', legalCount: 30, isBook: false,
  before: pos(wb), after: pos(100 - wa), prevLabel: null, ...extra,
});
const label = (m, o = {}) => classifyMove(m, { ...DEFAULT_CLASSIFY, ...W, ...o }).label;

test('threshold labels', () => {
  assert.equal(label(mv(50, 50)), 'best');
  assert.equal(label(mv(50, 49)), 'excellent');   // 0.01
  assert.equal(label(mv(50, 46)), 'good');        // 0.04
  assert.equal(label(mv(50, 42)), 'inaccuracy');  // 0.08
  assert.equal(label(mv(50, 35)), 'mistake');     // 0.15
  assert.equal(label(mv(50, 20)), 'blunder');     // 0.30
});
test('boundaries are inclusive', () => {
  assert.equal(label(mv(50, 48)), 'excellent');   // 0.02
  assert.equal(label(mv(50, 45)), 'good');        // 0.05
  assert.equal(label(mv(50, 40)), 'inaccuracy');  // 0.10
  assert.equal(label(mv(50, 30)), 'mistake');     // 0.20
});
test('played == engine best is best even with tiny noise', () => {
  const m = mv(50, 49, { playedUci: 'd2d4' });
  assert.equal(label(m), 'best');
});
test('loss, winBefore, winAfter reported; gains clamp to loss 0', () => {
  const r = classifyMove(mv(50, 35), { ...DEFAULT_CLASSIFY, ...W });
  assert.deepEqual([r.winBefore, r.winAfter, Math.round(r.loss * 100)], [50, 35, 15]);
  assert.equal(classifyMove(mv(50, 60), { ...DEFAULT_CLASSIFY, ...W }).loss, 0);
});
test('forced beats everything', () => assert.equal(label(mv(50, 0, { legalCount: 1 })), 'forced'));
test('book respects bookEnabled and bookMaxPly', () => {
  assert.equal(label(mv(50, 20, { isBook: true, ply: 6 })), 'book');
  assert.equal(label(mv(50, 20, { isBook: true, ply: 40 })), 'blunder');
  assert.equal(label(mv(50, 20, { isBook: true, ply: 6 }), { bookEnabled: false }), 'blunder');
});
test('miss', () => {
  assert.equal(label(mv(50, 38, { prevLabel: 'blunder' })), 'miss');         // loss 0.12
  assert.equal(label(mv(50, 49, { prevLabel: 'blunder' })), 'excellent');    // small loss
  assert.equal(label(mv(50, 38, { prevLabel: 'good' })), 'mistake');
});
test('thresholds overridable', () => {
  assert.equal(label(mv(50, 42), { thresholds: { ...DEFAULT_CLASSIFY.thresholds, inaccuracy: 0.05, mistake: 0.09 } }), 'mistake');
});
test('mate scores and terminal positions (logistic)', () => {
  const m = { ...mv(0, 0), before: { lines: [{ multipv: 1, score: { mate: 3 }, pv: ['d2d4'] }] },
    after: { lines: [{ multipv: 1, score: { mate: 2 }, pv: ['a7a6'] }] } };
  assert.equal(classifyMove(m, DEFAULT_CLASSIFY).label, 'blunder');
  const t = { ...mv(0, 0), before: { lines: [{ multipv: 1, score: { mate: 1 }, pv: ['d1h5'] }] }, playedUci: 'd1h5', after: { terminal: 'mate' } };
  assert.equal(classifyMove(t, DEFAULT_CLASSIFY).label, 'best');
  const s = { ...mv(0, 0), before: pos(95), after: { terminal: 'stalemate' } };
  assert.equal(classifyMove(s, { ...DEFAULT_CLASSIFY, ...W }).label, 'blunder');
});
