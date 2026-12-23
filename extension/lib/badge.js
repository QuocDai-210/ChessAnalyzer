// Round move-quality badges drawn as inline SVG (white glyph on a coloured disc, colours in review.css).
const txt = (t, size = 12) => `<text x="10" y="${size > 11 ? 14.4 : 14}" text-anchor="middle" font-size="${size}" font-weight="900" font-family="Arial,sans-serif" fill="#fff">${t}</text>`;
const stroke = (d) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
const fill = (d) => `<path d="${d}" fill="#fff"/>`;

const GLYPH = {
  brilliant: txt('!!', 12),
  great: txt('!', 13),
  best: fill('M10 3.2 12 7.9 17 8.3 13.2 11.6 14.4 16.5 10 13.9 5.6 16.5 6.8 11.6 3 8.3 8 7.9Z'),
  excellent: fill('M3.8 9h3v7.2h-3zM8 9l2.8-5.4c2.4 0 2.6 2.2 1.7 4H16c1.2 0 1.6 1 1.3 2L16 15.2c-.2.9-.9 1-1.6 1H8z'),
  good: stroke('M5 10.5 8.6 14 15 6.6'),
  book: fill('M10 6.2C7.2 4.6 4.6 4.8 3.2 5.3v9.3c1.8-.6 4.2-.5 6.8 1 2.6-1.5 5-1.6 6.8-1V5.3c-1.4-.5-4-.7-6.8.9z'),
  inaccuracy: txt('?!', 11),
  mistake: txt('?', 13),
  miss: stroke('M6.2 6.2 13.8 13.8M13.8 6.2 6.2 13.8'),
  blunder: txt('??', 12),
  forced: stroke('M4.5 10h10M10.8 5.8 15 10l-4.2 4.2'),
};

export const badgeHtml = (label) =>
  `<span class="badge ${label}" title="${label}"><svg viewBox="0 0 20 20">${GLYPH[label]}</svg></span>`;
