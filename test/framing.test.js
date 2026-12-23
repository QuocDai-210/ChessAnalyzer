import test from 'node:test';
import assert from 'node:assert/strict';
import { encode, createDecoder } from '../host/framing.js';

test('round trip', () => {
  const got = [];
  createDecoder((m) => got.push(m))(encode({ t: 'cmd', line: 'uci' }));
  assert.deepEqual(got, [{ t: 'cmd', line: 'uci' }]);
});
test('message split across three chunks', () => {
  const got = [];
  const d = createDecoder((m) => got.push(m));
  const b = encode({ t: 'line', line: 'héllo wörld' });
  d(b.subarray(0, 2)); d(b.subarray(2, 9)); assert.equal(got.length, 0);
  d(b.subarray(9));
  assert.deepEqual(got, [{ t: 'line', line: 'héllo wörld' }]);
});
test('two messages in one chunk', () => {
  const got = [];
  createDecoder((m) => got.push(m))(Buffer.concat([encode({ a: 1 }), encode({ a: 2 })]));
  assert.deepEqual(got, [{ a: 1 }, { a: 2 }]);
});
