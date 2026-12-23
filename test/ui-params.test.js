import test from 'node:test';
import assert from 'node:assert/strict';
import { fieldFor, getPath, setPath } from '../extension/lib/ui-params.js';
import { parseOption } from '../extension/lib/uci-parse.js';

const f = (line) => fieldFor(parseOption(line));

test('fieldFor maps UCI option types', () => {
  assert.deepEqual(f('option name Threads type spin default 1 min 1 max 1024'), { kind: 'number', name: 'Threads', min: 1, max: 1024, value: 1 });
  assert.deepEqual(f('option name Ponder type check default false'), { kind: 'toggle', name: 'Ponder', value: false });
  assert.deepEqual(f('option name SyzygyPath type string default <empty>'), { kind: 'text', name: 'SyzygyPath', value: '' });
  assert.deepEqual(f('option name Clear Hash type button'), { kind: 'button', name: 'Clear Hash' });
  assert.deepEqual(f('option name Skill Level type spin default 20 min 0 max 20'), { kind: 'number', name: 'Skill Level', min: 0, max: 20, value: 20 });
  assert.deepEqual(f('option name Style type combo default A var A var B'), { kind: 'select', name: 'Style', value: 'A', options: ['A', 'B'] });
});
test('getPath / setPath', () => {
  const o = { a: { b: 1 } };
  assert.equal(getPath(o, 'a.b'), 1);
  setPath(o, 'a.c.d', 5);
  assert.deepEqual(o, { a: { b: 1, c: { d: 5 } } });
});

test('splitUci keeps only quality-critical engine options in the core list', async () => {
  const { splitUci } = await import('../extension/lib/ui-params.js');
  const o = (n) => parseOption(`option name ${n} type spin default 1 min 0 max 9`);
  const { core, rest } = splitUci(['Threads', 'Hash', 'Skill Level', 'Move Overhead', 'MultiPV', 'Debug Log File', 'UCI_Elo'].map(o));
  assert.deepEqual(core.map((x) => x.name), ['Threads', 'Hash', 'Skill Level']);
  assert.deepEqual(rest.map((x) => x.name), ['Move Overhead', 'UCI_Elo']); // MultiPV / Debug Log File never listed
});
