import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extensionId } from '../scripts/ext-id.js';

const manifest = JSON.parse(readFileSync(new URL('../extension/manifest.json', import.meta.url), 'utf8'));

test('manifest is MV3 with required permissions', () => {
  assert.equal(manifest.manifest_version, 3);
  for (const p of ['nativeMessaging', 'storage', 'unlimitedStorage']) assert.ok(manifest.permissions.includes(p), p);
});

test('extension id derived from key equals host/extension-id.txt', () => {
  const id = extensionId(manifest.key);
  assert.match(id, /^[a-p]{32}$/);
  assert.equal(readFileSync(new URL('../host/extension-id.txt', import.meta.url), 'utf8').trim(), id);
});
