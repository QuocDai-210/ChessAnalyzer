import { fetchRecentGames, fetchJson } from './lib/history.js';
import { freshGames, notificationText } from './lib/poll.js';

const PAGE = chrome.runtime.getURL('review.html');
const now = () => Math.floor(Date.now() / 1000);

// Focus the review page (or open it); a pending PGN is picked up by the page itself.
async function openReview(pgn) {
  if (pgn) await chrome.storage.session.set({ pendingGame: { pgn } });
  const [tab] = await chrome.tabs.query({ url: PAGE });
  if (tab) {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  } else await chrome.tabs.create({ url: PAGE });
}

// A game appearing in the user's public archive means it has finished; live games are never read.
async function poll() {
  const { username, lastSeen, autoOpen } = await chrome.storage.local.get(['username', 'lastSeen', 'autoOpen']);
  if (!username) return;
  if (lastSeen === undefined) return void (await chrome.storage.local.set({ lastSeen: now() }));
  let games;
  try { games = await fetchRecentGames(username, fetchJson, 1); } catch { return; } // offline / API hiccup: next tick
  const [g] = freshGames(games, lastSeen);
  if (!g) return;
  await chrome.storage.local.set({ lastSeen: g.endTime });
  if (autoOpen) return openReview(g.pgn);
  const id = `game-${g.id}`;
  await chrome.storage.session.set({ [id]: g.pgn });
  chrome.notifications.create(id, { type: 'basic', iconUrl: 'icons/icon128.png', ...notificationText(g) });
}

chrome.notifications.onClicked.addListener(async (id) => {
  const pgn = (await chrome.storage.session.get(id))[id];
  chrome.notifications.clear(id);
  if (pgn) openReview(pgn);
});
chrome.action.onClicked.addListener(() => openReview());
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'poll') poll(); });
chrome.alarms.get('poll').then((a) => a ?? chrome.alarms.create('poll', { periodInMinutes: 0.5 }));
