// "Ván gần đây": the user's recent games (public chess.com archive), the username and the auto-open switch.
import { S, startReview } from './review.js';
import { fetchRecentGames, fetchJson } from './lib/history.js';
import { esc } from './lib/html.js';

const $ = (id) => document.getElementById(id);
const view = $('view-history');
const H = { months: 3, games: [] };
const RES = { win: 'Thắng', loss: 'Thua', draw: 'Hoà' };

function render(msg = '') {
  const rows = H.games.map((g, i) => `<tr class="game" data-i="${i}">
    <td>${new Date(g.endTime * 1000).toLocaleDateString('vi-VN')}</td>
    <td>${esc(g.opponent)} <small>${esc(g.opponentRating)}</small></td><td>${g.color === 'w' ? 'Trắng' : 'Đen'}</td>
    <td class="res-${g.result}">${RES[g.result]}</td><td>${esc(g.timeClass)} ${esc(g.timeControl)}</td></tr>`).join('');
  view.innerHTML = `<p>${msg}</p>${H.games.length ? `<table>${rows}</table><button id="h-more">Tải thêm tháng cũ hơn</button>` : ''}`;
}

async function load() {
  if (!S.username) return render('Nhập tên chess.com ở góc trên bên trái.');
  render('Đang tải…');
  try {
    H.games = await fetchRecentGames(S.username, fetchJson, H.months);
    render(H.games.length ? '' : 'Không có ván nào trong khoảng thời gian này.');
  } catch (e) { H.games = []; render(`<span style="color:#e8664c">${esc(e.message)}</span>`); }
}

$('h-user').onchange = async () => {
  S.username = $('h-user').value.trim() || null;
  H.months = 3; H.games = [];
  // lastSeen = now: only games finished from now on trigger a notification
  await chrome.storage.local.set({ username: S.username ?? '', lastSeen: Math.floor(Date.now() / 1000) });
  if ($('games').open) load();
};
$('h-auto').onchange = () => chrome.storage.local.set({ autoOpen: $('h-auto').checked });
$('games').ontoggle = () => { if ($('games').open && !H.games.length) load(); };

view.onclick = (e) => {
  if (e.target.id === 'h-more') { H.months += 3; return load(); }
  const tr = e.target.closest('tr.game');
  if (tr) startReview(H.games[+tr.dataset.i].pgn);
};

chrome.storage.local.get(['username', 'autoOpen']).then((v) => {
  $('h-user').value = v.username ?? '';
  $('h-auto').checked = !!v.autoOpen;
});
