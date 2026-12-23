// Derives the Chrome extension ID from manifest.key and writes host/extension-id.txt.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function extensionId(keyB64) {
  const hex = createHash('sha256').update(Buffer.from(keyB64, 'base64')).digest('hex').slice(0, 32);
  return [...hex].map((c) => String.fromCharCode('a'.charCodeAt(0) + parseInt(c, 16))).join('');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const m = JSON.parse(readFileSync(join(root, 'extension/manifest.json'), 'utf8'));
  const id = extensionId(m.key);
  writeFileSync(join(root, 'host/extension-id.txt'), id + '\n');
  console.log(id);
}
