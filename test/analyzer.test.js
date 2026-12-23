import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../extension/vendor/chess.js';
import { parseGame, analyzeGame } from '../extension/lib/analyzer.js';
import { DEFAULT_CLASSIFY } from '../extension/lib/classify.js';
import { DEFAULT_SPECIAL } from '../extension/lib/special.js';
import { loadOpenings } from '../extension/lib/openings.js';

loadOpenings(JSON.parse(readFileSync(new URL('../extension/data/openings.json', import.meta.url), 'utf8')));
const P = { limit: { kind: 'depth', value: 10 }, multipv: 3,
  classify: { ...DEFAULT_CLASSIFY, ...DEFAULT_SPECIAL, accuracyFactor: 0.04354 } };

function fakeEngine(byFen = {}, hook) {
  const calls = [];
  return {
    calls,
    async analyze(fen, limit, multipv) {
      calls.push(fen);
      hook?.(calls.length);
      const lines = byFen[fen] ?? [{ multipv: 1, score: { cp: 0 }, pv: [] }];
      return { lines, best: lines[0].pv[0] ?? null };
    },
  };
}
const fen = (...sans) => { const c = new Chess(); sans.forEach((s) => c.move(s)); return c.fen(); };

test("fool's mate: terminal never sent to engine; g4 is a blunder, Qh4# is best", async () => {
  const g = parseGame('1. f3 e5 2. g4 Qh4# 0-1');
  assert.equal(g.moves.length, 4);
  const eng = fakeEngine({
    [fen('f3', 'e5')]: [{ multipv: 1, score: { cp: 0 }, pv: ['d2d4'] }],
    [fen('f3', 'e5', 'g4')]: [{ multipv: 1, score: { mate: 1 }, pv: ['d8h4'] }],
  });
  const r = await analyzeGame(g, eng, { ...P, classify: { ...P.classify, bookEnabled: false } }); // fool's mate is in the opening book
  assert.ok(eng.calls.length <= 4);
  assert.ok(!eng.calls.includes(fen('f3', 'e5', 'g4', 'Qh4#')));
  assert.equal(r.moves[2].label, 'blunder');
  assert.equal(r.moves[3].label, 'best');
  assert.equal(r.graph.length, 5);
  assert.equal(r.graph[4], 0);               // black mated white
  assert.equal(r.accuracy.w, null);           // first 4 moves per side are not counted in accuracy
  assert.equal(r.accuracy.b, null);
  assert.deepEqual(r.keyMoments, [2]);
  assert.equal(r.counts.w.blunder, 1);
  assert.equal(r.phaseAccuracy.w.opening, r.accuracy.w); // all 4 plies are opening
  assert.equal(r.phaseAccuracy.w.endgame, null);        // no endgame moves → no number
});
test('comments, clock tags and variations parse like the clean PGN', () => {
  const clean = parseGame('1. e4 e5 2. Nf3 Nc6 *');
  const messy = parseGame('1. e4 {[%clk 0:03:00]} e5 ( 1... c5 2. Nf3 ) 2. Nf3 $1 Nc6 {x} *');
  assert.deepEqual(messy.moves.map((m) => m.uci), clean.moves.map((m) => m.uci));
});
test('SetUp FEN, castling and promotion', () => {
  const g = parseGame('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/8/4K2R w K - 0 1"]\n\n1. O-O *');
  assert.equal(g.startFen, '4k3/8/8/8/8/8/8/4K2R w K - 0 1');
  assert.equal(g.moves[0].uci, 'e1g1');
  const p = parseGame('[SetUp "1"]\n[FEN "8/4P3/8/8/8/8/k7/4K3 w - - 0 1"]\n\n1. e8=Q+ *');
  assert.equal(p.moves[0].uci, 'e7e8q');
});
test('no moves: no engine calls, null accuracy; garbage throws', async () => {
  const eng = fakeEngine();
  const r = await analyzeGame(parseGame('[Event "x"]\n\n*'), eng, P);
  assert.equal(eng.calls.length, 0);
  assert.deepEqual(r.accuracy, { w: null, b: null });
  assert.throws(() => parseGame('this is not chess at all'), /PGN không hợp lệ/);
});
test('abort stops further searches', async () => {
  const ac = new AbortController();
  const eng = fakeEngine({}, (n) => { if (n === 1) ac.abort(); });
  await assert.rejects(analyzeGame(parseGame('1. e4 e5 2. Nf3 *'), eng, P, { signal: ac.signal }), { name: 'AbortError' });
  assert.equal(eng.calls.length, 1);
});
test('progress increases up to total', async () => {
  const seen = [];
  await analyzeGame(parseGame('1. e4 e5 2. Nf3 *'), fakeEngine(), P, { onProgress: (d, t) => seen.push([d, t]) });
  assert.deepEqual(seen, [[1, 4], [2, 4], [3, 4], [4, 4]]);
});
test('single legal move is forced even when engine returns fewer lines than multipv', async () => {
  const g = parseGame('[SetUp "1"]\n[FEN "k7/7R/1K6/8/8/8/8/8 b - - 0 1"]\n\n1... Kb8 *');
  const r = await analyzeGame(g, fakeEngine(), P);
  assert.equal(r.moves[0].label, 'forced');
});
test('several engines share the positions and give the same result as one', async () => {
  const g = parseGame('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *');
  const slow = (ms) => { const e = fakeEngine(); const a = e.analyze; e.analyze = async (...x) => { await new Promise((r) => setTimeout(r, ms)); return a(...x); }; return e; };
  const pool = [slow(5), slow(1), slow(3)];
  const r = await analyzeGame(g, pool, P);
  assert.deepEqual(r, await analyzeGame(g, fakeEngine(), P));
  assert.equal(pool.flatMap((e) => e.calls).length, 7);           // each position once
  assert.ok(pool.every((e) => e.calls.length > 0));
});
