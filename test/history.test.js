import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarizeGame, fetchRecentGames } from '../extension/lib/history.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/archive-sample.json', import.meta.url), 'utf8'));
const [g1, g2, g3] = fixture.games;

test('summarizeGame from the user\'s side, case-insensitive', () => {
  assert.deepEqual(summarizeGame(g2, 'ALICE'), { id: '1002', kind: 'live', url: g2.url, endTime: 1700000100, color: 'b',
    opponent: 'carol', opponentRating: 1400, result: 'win', timeClass: 'rapid', timeControl: '600', rated: false, pgn: g2.pgn });
  assert.equal(summarizeGame(g1, 'bob').result, 'loss');
  assert.equal(summarizeGame(g3, 'alice').result, 'draw');
  assert.equal(summarizeGame(g3, 'alice').kind, 'daily');
});

const archives = ['2026/09', '2026/10', '2026/11', '2026/12'].map((m) => `https://api.chess.com/pub/player/alice/games/${m}`);
function fakeFetch(failMonth) {
  const calls = [];
  const f = async (url) => {
    calls.push(url);
    if (url.endsWith('/games/archives')) return { archives };
    if (failMonth && url.endsWith(failMonth)) throw new Error('boom');
    return url.endsWith('2026/12') ? { games: [g1, g2] } : { games: [g3, fixture.games[3]] };
  };
  f.calls = calls;
  return f;
}

test('fetchRecentGames reads only the newest months, newest game first, chess only', async () => {
  const f = fakeFetch();
  const r = await fetchRecentGames('Alice', f, 2);
  assert.deepEqual(f.calls.filter((u) => !u.endsWith('archives')).sort(), [archives[2], archives[3]].sort());
  assert.ok(f.calls[0].includes('/player/alice/games/archives'));
  assert.deepEqual(r.map((g) => g.id), ['1001', '2003', '1002']);
  assert.ok(r.every((g, i) => i === 0 || r[i - 1].endTime >= g.endTime));
});
test('unknown user and failing month', async () => {
  await assert.rejects(fetchRecentGames('nobody', async () => { const e = new Error('nf'); e.status = 404; throw e; }, 2), /Không tìm thấy người dùng/);
  const r = await fetchRecentGames('alice', fakeFetch('2026/11'), 2); // an older month failing is tolerated
  assert.deepEqual(r.map((g) => g.id), ['1001', '1002']);
  await assert.rejects(fetchRecentGames('alice', fakeFetch('2026/12'), 2), /boom/); // the newest is not
});
test('every month failing is an error, not an empty list', async () => {
  const f = async (url) => { if (url.endsWith('/archives')) return { archives }; throw new Error('HTTP 429'); };
  await assert.rejects(fetchRecentGames('alice', f, 2), /429/);
});
