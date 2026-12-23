import test from 'node:test';
import assert from 'node:assert/strict';
import { freshGames, notificationText } from '../extension/lib/poll.js';

const g = (id, endTime, result = 'win') => ({ id, endTime, result, opponent: 'bob', timeClass: 'blitz' });

test('freshGames: only games finished after lastSeen, newest first', () => {
  const games = [g('3', 300), g('2', 200), g('1', 100)];
  assert.deepEqual(freshGames(games, 150).map((x) => x.id), ['3', '2']);
  assert.deepEqual(freshGames(games, 300), []);
  assert.deepEqual(freshGames([], 0), []);
});
test('notificationText', () => {
  assert.deepEqual(notificationText(g('1', 1, 'win')), { title: 'Thắng · vs bob', message: 'Ván blitz vừa kết thúc. Bấm để phân tích.' });
  assert.match(notificationText(g('1', 1, 'loss')).title, /^Thua/);
  assert.match(notificationText(g('1', 1, 'draw')).title, /^Hoà/);
});
