import { Chess } from '../vendor/chess.js';

const NAMES = { brilliant: 'Brilliant', great: 'Great', best: 'Best', excellent: 'Excellent', good: 'Good',
  book: 'Book', forced: 'Forced', inaccuracy: 'Inaccuracy', mistake: 'Mistake', miss: 'Miss', blunder: 'Blunder' };
const PIECE = { p: 'Tốt', n: 'Mã', b: 'Tượng', r: 'Xe', q: 'Hậu' };

// First capture the mover makes within the first two of their own plies of the best line.
function captureInPv(fen, pv) {
  try {
    const c = new Chess(fen);
    for (let i = 0; i < Math.min(pv.length, 3); i++) {
      const m = c.move({ from: pv[i].slice(0, 2), to: pv[i].slice(2, 4), promotion: pv[i][4] });
      if (i % 2 === 0 && m.captured) return PIECE[m.captured];
    }
  } catch { /* stale pv */ }
  return null;
}

export function coachText(m, ctx = { playerColor: null }) {
  const who = ctx.playerColor ? (m.color === ctx.playerColor ? 'Bạn' : 'Đối thủ') : (m.color === 'w' ? 'Trắng' : 'Đen');
  const san = m.san;
  switch (m.label) {
    case 'brilliant': return { headline: `${san} là nước Brilliant!`, detail: `${who} hy sinh quân nhưng vẫn giữ được thế tốt.` };
    case 'great': return { headline: `${san} là nước Great`, detail: `${who} tìm được nước then chốt trong thế này.` };
    case 'best': return { headline: `${san} là nước tốt nhất`, detail: 'Trùng với lựa chọn số một của engine.' };
    case 'excellent': return { headline: `${san} là nước rất tốt`, detail: 'Gần như ngang nước tốt nhất.' };
    case 'good': return { headline: `${san} là nước ổn`, detail: 'Không mất nhiều, nhưng vẫn có lựa chọn nhỉnh hơn.' };
    case 'book': return { headline: `${san} là nước lý thuyết`, detail: m.opening ? `${m.opening.name} (${m.opening.eco})` : 'Nằm trong sách khai cuộc.' };
    case 'forced': return { headline: `${san} là nước duy nhất`, detail: 'Chỉ có một nước đi hợp lệ.' };
  }
  const pct = Math.round(m.loss * 100);
  const lead = m.label === 'miss'
    ? `${who} đã bỏ lỡ cơ hội sau sai lầm của đối phương: mất ${pct}% cơ hội thắng.`
    : `${who} mất ${pct}% cơ hội thắng.`;
  const parts = [lead];
  if (m.best) {
    parts.push(`Nước tốt hơn là ${m.best.san ?? m.best.uci}.`);
    if (m.bestScore?.mate > 0) parts.push(`${m.best.san ?? m.best.uci} dẫn tới chiếu hết sau ${m.bestScore.mate} nước.`);
    else {
      const cap = captureInPv(m.fenBefore, m.pv);
      if (cap) parts.push(`Nó ăn ${cap}.`);
    }
  }
  const headline = m.label === 'miss' ? `${san} — Miss` : `${san} là ${NAMES[m.label]}`;
  return { headline, detail: parts.join(' ') };
}
