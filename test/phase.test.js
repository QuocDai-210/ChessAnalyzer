import test from 'node:test';
import assert from 'node:assert/strict';
import { gamePhase } from '../extension/lib/phase.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
test('opening for the first 10 moves, middlegame after', () => {
  assert.equal(gamePhase(START, 0), 'opening');
  assert.equal(gamePhase(START, 19), 'opening');
  assert.equal(gamePhase(START, 20), 'middlegame');
});
test('endgame once 6 or fewer minor/major pieces remain, whatever the move number', () => {
  assert.equal(gamePhase('4k3/pp3ppp/8/8/8/8/PP3PPP/R3K2R w - - 0 1', 5), 'endgame');                 // 2 pieces
  assert.equal(gamePhase('r3k2r/ppp2ppp/8/8/8/8/PPP2PPP/RN2K1NR w - - 0 1', 40), 'endgame');          // exactly 6
  assert.equal(gamePhase('r3k2r/ppp2ppp/8/8/8/8/PPP2PPP/RNB1K1NR w - - 0 1', 40), 'middlegame');      // 7
});
