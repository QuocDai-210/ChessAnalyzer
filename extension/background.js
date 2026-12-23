const PAGE = chrome.runtime.getURL('review.html');

// Focus the review page (or open it); a pending PGN is picked up by the page itself.
async function openReview(pgn) {
  if (pgn) await chrome.storage.session.set({ pendingGame: { pgn } });
  const [tab] = await chrome.tabs.query({ url: PAGE });
  if (tab) {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  } else await chrome.tabs.create({ url: PAGE });
}

// content.js reads the finished game from the chess.com page and sends its PGN.
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type === 'analyze' && sender.id === chrome.runtime.id && msg.pgn) openReview(msg.pgn);
});
chrome.action.onClicked.addListener(() => openReview());
