#!/usr/bin/env node
// Native messaging host: relays whitelisted UCI commands to Stockfish.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { encode, createDecoder } from './framing.js';
import { allowed } from './whitelist.js';

const here = dirname(fileURLToPath(import.meta.url));
const send = (o) => process.stdout.write(encode(o));
const { engine: enginePath } = JSON.parse(readFileSync(join(here, 'config.json'), 'utf8'));

const sf = spawn(resolve(here, enginePath), [], { stdio: ['pipe', 'pipe', 'ignore'] });
sf.on('error', (e) => { send({ t: 'error', message: `cannot start engine: ${e.message}` }); process.exit(1); });
sf.on('exit', (code) => { send({ t: 'exit', code }); process.exit(0); });
createInterface({ input: sf.stdout }).on('line', (line) => send({ t: 'line', line }));

process.stdin.on('data', createDecoder((m) => {
  if (m && m.t === 'cmd' && allowed(m.line)) sf.stdin.write(m.line + '\n');
  else send({ t: 'error', message: `command not allowed: ${String(m && m.line).trim().split(/\s+/)[0]}` });
}));
process.stdin.on('end', () => { sf.kill(); process.exit(0); });
