// "Ván gần đây": the user's recent games (public chess.com archive), the username and the auto-open switch.
import { S, startReview, showTab } from './review.js';
import { fetchRecentGames, fetchJson } from './lib/history.js';
import { esc } from './lib/html.js';

const $ = (id) => document.getElementById(id);
const view = $('view-history');
const H = { months: 3, games: [] };
const RES = { win: 'Thắng', loss: 'Thua', draw: 'Hoà' };

function render(msg = '') {
  const when = (s) => new Date(s * 1000).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  const rows = H.games.map((g, i) => `<tr class="game" data-i="${i}">
    <td>${when(g.endTime)}</td>
    <td>${esc(g.opponent)} <small>${esc(g.opponentRating)}</small></td><td>${g.color === 'w' ? 'Trắng' : 'Đen'}</td>
    <td class="res-${g.result}">${RES[g.result]}</td><td>${esc(g.timeClass)} ${esc(g.timeControl)}</td></tr>`).join('');
  view.innerHTML = `<p>${msg}</p>${H.games.length ? `<table>${rows}</table><button id="h-more">Tải thêm tháng cũ hơn</button>` : ''}`;
}

async function load() {
  if (!S.username) return render('Nhập tên chess.com ở góc trên bên trái.');
  render('Đang tải…');
  $('h-reload').disabled = true;
  let newest = { url: '' }; // newest month: its Last-Modified says how fresh chess.com's own copy is
  const get = async (url) => {
    const j = await fetchJson(url, { cache: 'no-cache' });
    if (j.games && url > newest.url) newest = { url, at: new Date(j.lastModified) };
    return j;
  };
  try {
    H.games = await fetchRecentGames(S.username, get, H.months);
    const fresh = newest.at > 0 ? `Dữ liệu chess.com lúc ${newest.at.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}${newest.at.toDateString() === new Date().toDateString() ? '' : ` ngày ${newest.at.toLocaleDateString('vi-VN')}`}. Ván kết thúc sau đó sẽ tự hiện khi chess.com cập nhật.` : '';
    render(H.games.length ? fresh : `Không có ván nào trong khoảng thời gian này. ${fresh}`);
  } catch (e) { H.games = []; render(`<span style="color:#e8664c">${esc(e.message)}</span>`); }
  finally { $('h-reload').disabled = false; }
}

$('h-user').onchange = async () => {
  S.username = $('h-user').value.trim() || null;
  H.months = 3; H.games = [];
  // lastSeen = now: only games finished from now on trigger a notification
  await chrome.storage.local.set({ username: S.username ?? '', lastSeen: Math.floor(Date.now() / 1000) });
  if (!$('p-games').hidden) load();
};
$('h-reload').onclick = () => { H.games = []; showTab('games'); }; // an empty list is loaded when its tab shows
// The background poll moves lastSeen when it finds a newly finished game.
chrome.storage.onChanged.addListener((c, area) => {
  if (area !== 'local' || !c.lastSeen || c.username) return;
  H.games = [];
  if (!$('p-games').hidden) load();
});
$('h-auto').onchange = () => chrome.storage.local.set({ autoOpen: $('h-auto').checked });
document.addEventListener('tab-shown', (e) => { if (e.detail === 'games' && !H.games.length) load(); });

view.onclick = (e) => {
  if (e.target.id === 'h-more') { H.months += 3; return load(); }
  const tr = e.target.closest('tr.game');
  if (tr) startReview(H.games[+tr.dataset.i].pgn);
};

chrome.storage.local.get(['username', 'autoOpen']).then((v) => {
  $('h-user').value = v.username ?? '';
  $('h-auto').checked = !!v.autoOpen;
  S.username ??= v.username || null;
  if (!$('p-games').hidden) load();
});
