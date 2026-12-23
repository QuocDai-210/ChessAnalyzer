import { Chessground } from '../vendor/chessground/chessground.js';

// Top-right corner of `square` as % of the board (the move badge is anchored there).
export function markPos(square, orientation) {
  const f = square.charCodeAt(0) - 97, r = +square[1] - 1;
  const x = orientation === 'white' ? f : 7 - f, y = orientation === 'white' ? 7 - r : r;
  return { left: (x + 1) * 12.5, top: y * 12.5 };
}

// Thin wrapper over chessground. set() redraws the position; mark = { square, html } pins a badge on that square.
// Not viewOnly: chessground binds its input handlers only when created interactive; no movable color = no moves.
export function mountBoard(el) {
  const cg = Chessground(el, { coordinates: true, animation: { duration: 150 } });
  const overlay = document.createElement('div');
  overlay.className = 'mark';
  el.after(overlay); // el's parent is position:relative; the overlay covers the board
  return {
    set(fen, { lastMove, arrows = [], orientation, turn, movable, mark } = {}) {
      cg.set({
        fen, lastMove, turnColor: turn,
        orientation: orientation ?? cg.state.orientation,
        movable: movable
          ? { free: false, color: 'both', dests: movable.dests, events: { after: (from, to) => movable.onMove(from, to) } }
          : { color: undefined, dests: new Map() },
      });
      cg.setAutoShapes(arrows.map((a) => ({ orig: a.from, dest: a.to, brush: a.color })));
      if (mark) {
        const { left, top } = markPos(mark.square, cg.state.orientation);
        overlay.innerHTML = `<div class="markpos" style="left:${left}%;top:${top}%">${mark.html}</div>`;
      } else overlay.innerHTML = '';
    },
  };
}
