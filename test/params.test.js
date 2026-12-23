import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, loadParams, saveParams, paramsHash, validateUci, splitThreads } from '../extension/lib/params.js';

const memStorage = (init = {}) => {
  const d = { ...init };
  return { d, get: async (k) => (k in d ? { [k]: d[k] } : {}), set: async (o) => Object.assign(d, o) };
};

test('presets match the plan', () => {
  assert.deepEqual([PRESETS.fast.review.limit, PRESETS.fast.review.multipv, PRESETS.fast.uci], [{ kind: 'depth', value: 12 }, 2, { Threads: 12, Hash: 256 }]);
  assert.deepEqual([PRESETS.balanced.review.limit.value, PRESETS.balanced.uci], [18, { Threads: 12, Hash: 512 }]);
  assert.deepEqual([PRESETS.deep.review.limit.value, PRESETS.deep.uci], [24, { Threads: 12, Hash: 1024 }]);
  assert.equal(PRESETS.balanced.review.classify.accuracyFactor, 0.04354);
});
test('loadParams: empty storage gives balanced; partial saved merges; unknown ignored', async () => {
  assert.deepEqual(await loadParams(memStorage()), PRESETS.balanced);
  const s = memStorage({ params: { review: { limit: { kind: 'movetime', value: 300 }, classify: { thresholds: { good: 0.07 } }, bogus: 1 }, uci: { Hash: 32 }, nope: 1 } });
  const p = await loadParams(s);
  assert.deepEqual(p.review.limit, { kind: 'movetime', value: 300 });
  assert.equal(p.review.classify.thresholds.good, 0.07);
  assert.equal(p.review.classify.thresholds.mistake, 0.20);
  assert.equal(p.uci.Hash, 32);
  assert.equal(p.uci.Threads, 12);
  assert.ok(!('bogus' in p.review) && !('nope' in p));
});
test('saveParams round trip', async () => {
  const s = memStorage();
  const p = structuredClone(PRESETS.fast);
  await saveParams(s, p);
  assert.deepEqual(await loadParams(s), p);
});
test('paramsHash stable and sensitive', () => {
  const a = { x: 1, y: { b: 2, a: 3 } }, b = { y: { a: 3, b: 2 }, x: 1 };
  assert.equal(paramsHash(a), paramsHash(b));
  assert.notEqual(paramsHash(PRESETS.fast), paramsHash({ ...PRESETS.fast, review: { ...PRESETS.fast.review, classify: { ...PRESETS.fast.review.classify, thresholds: { ...PRESETS.fast.review.classify.thresholds, good: 0.06 } } } }));
});
test('validateUci clamps, coerces, drops', () => {
  const opts = [{ name: 'Threads', type: 'spin', min: 1, max: 1024 }, { name: 'Hash', type: 'spin', min: 1, max: 4096 },
    { name: 'Ponder', type: 'check' }, { name: 'SyzygyPath', type: 'string' }, { name: 'Debug Log File', type: 'string' }, { name: 'Clear Hash', type: 'button' }];
  assert.deepEqual(validateUci(opts, { Threads: 5000, Hash: 0, Ponder: 'true', SyzygyPath: '/x', 'Debug Log File': '/tmp/a', Bogus: 1, 'Clear Hash': 1 }),
    { Threads: 1024, Hash: 1, Ponder: true, SyzygyPath: '/x' });
});
test('validateUci sends the default for options the preset leaves out', () => {
  const opts = [{ name: 'Skill Level', type: 'spin', min: 0, max: 20, default: 20 }, { name: 'SyzygyPath', type: 'string', default: '' }];
  assert.deepEqual(validateUci(opts, { Hash: 64 }), { 'Skill Level': 20, SyzygyPath: '' });
});
test('loadParams repairs a saved limit of 0 (endless search)', async () => {
  const p = await loadParams(memStorage({ params: { review: { limit: { kind: 'nodes', value: 0 } } } }));
  assert.deepEqual(p.review.limit, PRESETS.balanced.review.limit);
});
test('splitThreads: one engine per thread, never more than positions, movetime keeps one', () => {
  assert.deepEqual(splitThreads({ Threads: 12, Hash: 1024 }, 'depth', 80), { engines: 12, Threads: 1, Hash: 85 });
  assert.deepEqual(splitThreads({ Threads: 12, Hash: 64 }, 'nodes', 5), { engines: 5, Threads: 2, Hash: 16 });
  assert.deepEqual(splitThreads({ Threads: 12, Hash: 512 }, 'movetime', 80), { engines: 1, Threads: 12, Hash: 512 });
});
