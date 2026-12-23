import test from 'node:test';
import assert from 'node:assert/strict';
import { cacheKey, createCache } from '../extension/lib/cache.js';
import { PRESETS } from '../extension/lib/params.js';

const memStore = () => {
  const m = new Map();
  return { get: async (k) => m.get(k), set: async (k, v) => void m.set(k, v), delete: async (k) => void m.delete(k), keys: async () => [...m.keys()], m };
};

test('cacheKey ignores whitespace, reacts to params', () => {
  const a = cacheKey('1. e4 e5 *', PRESETS.fast), b = cacheKey('1. e4\n  e5   *\n', PRESETS.fast);
  assert.equal(a, b);
  const p = structuredClone(PRESETS.fast); p.review.limit.value += 1;
  assert.notEqual(a, cacheKey('1. e4 e5 *', p));
  assert.notEqual(a, cacheKey('1. d4 d5 *', PRESETS.fast));
});
test('put/get round trip', async () => {
  const c = createCache(memStore(), 20);
  await c.put('k', { moves: [1] });
  assert.deepEqual(await c.get('k'), { moves: [1] });
  assert.equal(await c.get('missing'), undefined);
});
test('21st entry evicts the oldest; re-putting refreshes', async () => {
  const s = memStore();
  const c = createCache(s, 20);
  for (let i = 0; i < 20; i++) await c.put(`k${i}`, i);
  await c.put('k0', 0);        // refresh k0 -> k1 is now the oldest
  await c.put('k20', 20);
  assert.equal(await c.get('k1'), undefined);
  assert.equal(await c.get('k0'), 0);
  assert.equal(await c.get('k20'), 20);
});
