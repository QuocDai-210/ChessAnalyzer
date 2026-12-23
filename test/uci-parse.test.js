import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOption, parseInfo, parseBestmove } from '../extension/lib/uci-parse.js';

test('parseOption spin', () => {
  assert.deepEqual(parseOption('option name Threads type spin default 1 min 1 max 1024'),
    { name: 'Threads', type: 'spin', default: 1, min: 1, max: 1024 });
});
test('parseOption string with spaces in name and <empty> default', () => {
  assert.deepEqual(parseOption('option name Debug Log File type string default <empty>'),
    { name: 'Debug Log File', type: 'string', default: '' });
});
test('parseOption button and check', () => {
  assert.deepEqual(parseOption('option name Clear Hash type button'), { name: 'Clear Hash', type: 'button' });
  assert.deepEqual(parseOption('option name Ponder type check default false'), { name: 'Ponder', type: 'check', default: false });
});
test('parseOption combo vars and non-option line', () => {
  assert.deepEqual(parseOption('option name Style type combo default Normal var Solid var Normal var Risky'),
    { name: 'Style', type: 'combo', default: 'Normal', vars: ['Solid', 'Normal', 'Risky'] });
  assert.equal(parseOption('uciok'), null);
});
test('parseInfo full line', () => {
  const i = parseInfo('info depth 20 seldepth 28 multipv 2 score cp -35 wdl 120 780 100 nodes 123456 nps 900000 time 137 pv e2e4 e7e5 g1f3');
  assert.deepEqual(i, { depth: 20, seldepth: 28, multipv: 2, score: { cp: -35 }, wdl: [120, 780, 100],
    nodes: 123456, nps: 900000, time: 137, pv: ['e2e4', 'e7e5', 'g1f3'] });
});
test('parseInfo mate, bound, default multipv', () => {
  assert.deepEqual(parseInfo('info depth 5 score mate -3 pv a1a2').score, { mate: -3 });
  assert.deepEqual(parseInfo('info depth 5 score cp 10 lowerbound pv a1a2').score, { cp: 10, bound: 'lower' });
  assert.equal(parseInfo('info depth 5 score cp 10 pv a1a2').multipv, 1);
});
test('parseInfo ignores string and score-less lines', () => {
  assert.equal(parseInfo('info string NNUE evaluation using x'), null);
  assert.equal(parseInfo('info depth 1 currmove e2e4 currmovenumber 1'), null);
});
test('parseBestmove', () => {
  assert.deepEqual(parseBestmove('bestmove e2e4 ponder e7e5'), { best: 'e2e4', ponder: 'e7e5' });
  assert.deepEqual(parseBestmove('bestmove e2e4'), { best: 'e2e4' });
  assert.equal(parseBestmove('bestmove (none)').best, null);
  assert.equal(parseBestmove('info depth 1'), null);
});
