const RES = { win: 'Thắng', loss: 'Thua', draw: 'Hoà' };

// Summaries (newest first, from fetchRecentGames) finished after `lastSeen` (unix seconds).
export const freshGames = (games, lastSeen) => games.filter((g) => g.endTime > lastSeen);

export const notificationText = (g) => ({
  title: `${RES[g.result]} · vs ${g.opponent}`,
  message: `Ván ${g.timeClass} vừa kết thúc. Bấm để phân tích.`,
});
