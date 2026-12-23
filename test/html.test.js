import test from 'node:test';
import assert from 'node:assert/strict';
import { esc } from '../extension/lib/html.js';

test('esc neutralises markup from untrusted PGN headers and API data', () => {
  assert.equal(esc('<img src=x onerror=alert(1)>"&\''), '&lt;img src=x onerror=alert(1)&gt;&quot;&amp;&#39;');
  assert.equal(esc(undefined), '');
  assert.equal(esc(1500), '1500');
});
