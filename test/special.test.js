import test from 'node:test';
import assert from 'node:assert/strict';
import { isSacrifice, isGreat, isBrilliant, applySpecial, DEFAULT_SPECIAL } from '../extension/lib/special.js';

const O = { ...DEFAULT_SPECIAL, source: 'wdl', k: 0.00368208 };
const line = (n, win) => ({ multipv: n, score: { cp: 0 }, wdl: [win * 10, 0, 1000 - win * 10], pv: ['e2e4'] });
const mv = (wins) => ({ playedUci: 'd1d7', before: { lines: wins.map((w, i) => line(i + 1, w)) } });
const base = (label, winBefore, winAfter) => ({ label, loss: 0, winBefore, winAfter });
const Q_FOR_R = '4k3/3r4/8/8/8/8/8/3QK3 w - - 0 1';

test('isSacrifice', () => {
  assert.equal(isSacrifice(Q_FOR_R, 'd1d7'), true);
  assert.equal(isSacrifice('4k3/8/8/8/8/8/8/3QK3 w - - 0 1', 'd1d4'), false);
  assert.equal(isSacrifice('4k3/8/8/8/8/8/8/3QK3 w - - 0 1', 'd1d7'), true);
  assert.equal(isSacrifice('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'a7a8q'), false);
});
test('isGreat: only move gap, swing, needs best + 2 lines', () => {
  assert.equal(isGreat(mv([70, 50]), base('best', 70, 70), O), true);
  assert.equal(isGreat(mv([70, 65]), base('best', 70, 70), O), false);
  assert.equal(isGreat(mv([70]), base('best', 70, 70), O), false);
  assert.equal(isGreat(mv([70, 50]), base('good', 70, 66), O), false);
  assert.equal(isGreat(mv([35, 30]), base('best', 35, 47), O), true);   // swing out of a bad position
});
test('isBrilliant: sacrifice + not trivially winning', () => {
  assert.equal(isBrilliant(mv([70]), base('best', 70, 70), Q_FOR_R, O), true);
  assert.equal(isBrilliant(mv([99]), base('best', 99, 99), Q_FOR_R, O), false);
  assert.equal(isBrilliant(mv([70]), base('best', 70, 40), Q_FOR_R, O), false);
  assert.equal(isBrilliant(mv([70]), base('good', 70, 66), Q_FOR_R, O), false);
});
test('applySpecial upgrades only allowed labels', () => {
  const m = mv([70, 50]);
  assert.equal(applySpecial(m, base('best', 70, 70), Q_FOR_R, O), 'brilliant');
  assert.equal(applySpecial(m, base('best', 70, 70), Q_FOR_R, { ...O, brilliantEnabled: false }), 'great');
  assert.equal(applySpecial(m, base('best', 70, 70), Q_FOR_R, { ...O, brilliantEnabled: false, greatEnabled: false }), 'best');
  for (const l of ['forced', 'book', 'miss', 'good', 'blunder']) assert.equal(applySpecial(m, base(l, 70, 70), Q_FOR_R, O), l);
});
