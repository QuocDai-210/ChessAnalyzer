const DRAWS = new Set(['agreed', 'stalemate', 'repetition', 'insufficient', 'timevsinsufficient', '50move']);

export function summarizeGame(game, username) {
  const u = username.toLowerCase();
  const mine = game.white.username.toLowerCase() === u ? 'white' : 'black';
  const opp = game[mine === 'white' ? 'black' : 'white'];
  const r = game[mine].result;
  const m = /\/game\/(live|daily)\/(\d+)/.exec(game.url);
  return {
    id: m ? m[2] : game.url.split('/').pop(), kind: m ? m[1] : 'live', url: game.url, endTime: game.end_time,
    color: mine === 'white' ? 'w' : 'b', opponent: opp.username, opponentRating: opp.rating,
    result: r === 'win' ? 'win' : DRAWS.has(r) ? 'draw' : 'loss',
    timeClass: game.time_class, timeControl: game.time_control, rated: !!game.rated, pgn: game.pgn,
  };
}

// fetchJson(url) must throw an Error with .status on HTTP failure.
export async function fetchRecentGames(username, fetchJson, monthsBack) {
  const u = username.trim().toLowerCase();
  let list;
  try { list = await fetchJson(`https://api.chess.com/pub/player/${encodeURIComponent(u)}/games/archives`); }
  catch (e) { throw e.status === 404 ? new Error('Không tìm thấy người dùng') : e; }
  const months = await Promise.allSettled(list.archives.slice(-monthsBack).map((url) => fetchJson(url)));
  if (months.at(-1)?.status === 'rejected') throw months.at(-1).reason; // never pass off older games as the newest
  // shortcut: variants (chess960 etc.) skipped, the analyzer only handles standard chess
  return months.flatMap((m) => m.value?.games ?? []).filter((g) => g.rules === 'chess' && g.pgn)
    .map((g) => summarizeGame(g, u)).sort((a, b) => b.endTime - a.endTime);
}

// Default fetchJson: throws an Error carrying .status on HTTP failure. Adds the server's Last-Modified to the result.
export async function fetchJson(url, init) {
  const r = await fetch(url, init);
  if (!r.ok) { const e = new Error(`HTTP ${r.status}`); e.status = r.status; throw e; }
  return { ...(await r.json()), lastModified: r.headers.get('last-modified') };
}
