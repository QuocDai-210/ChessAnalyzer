import test from 'node:test';
import assert from 'node:assert/strict';
import { badgeHtml } from '../extension/lib/badge.js';
import { LABELS } from '../extension/lib/analyzer.js';

test('every label has a vector badge, with no emoji or font icons', () => {
  for (const l of LABELS) {
    const h = badgeHtml(l);
    assert.match(h, new RegExp(`class="badge ${l}"`));
    assert.match(h, /<svg/);
    assert.doesNotMatch(h, /\p{Extended_Pictographic}/u);
  }
});
