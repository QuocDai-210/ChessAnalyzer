import test from 'node:test';
import assert from 'node:assert/strict';
import { coachText } from '../extension/lib/coach.js';

const base = { san: 'Qd1', color: 'w', label: 'best', loss: 0, best: { uci: 'd1h5', san: 'Qh5#' }, bestScore: { cp: 0 },
  pv: ['d1h5'], fenBefore: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', opening: null };
const c = (o, ctx = { playerColor: 'w' }) => coachText({ ...base, ...o }, ctx);

test('blunder names the move, the best move and the mate', () => {
  const r = c({ label: 'blunder', loss: 0.5, bestScore: { mate: 2 } });
  assert.match(r.headline, /Blunder/);
  assert.match(r.headline, /Qd1/);
  assert.match(r.detail, /Qh5#/);
  assert.match(r.detail, /chiếu hết sau 2 nước/);
  assert.match(r.detail, /50%/);
});
test('miss mentions the missed chance', () => assert.match(c({ label: 'miss', loss: 0.15 }).detail, /bỏ lỡ/));
test('forced and book', () => {
  assert.match(c({ label: 'forced' }).headline, /duy nhất/);
  assert.match(c({ label: 'book', opening: { eco: 'C60', name: 'Ruy Lopez' } }).detail + c({ label: 'book', opening: { eco: 'C60', name: 'Ruy Lopez' } }).headline, /Ruy Lopez/);
});
test('best never suggests an alternative', () => {
  const r = c({ label: 'best' });
  assert.doesNotMatch(r.headline + r.detail, /tốt hơn/);
});
test('capture in best line is described (Qxd5)', () => {
  const r = c({ label: 'mistake', loss: 0.15, fenBefore: 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
    best: { uci: 'e4d5', san: 'exd5' }, pv: ['e4d5'] });
  assert.match(r.detail, /ăn Tốt/);
});
test('opponent move uses "Đối thủ"', () => assert.match(c({ label: 'mistake', loss: 0.15 }, { playerColor: 'b' }).detail, /Đối thủ/));
