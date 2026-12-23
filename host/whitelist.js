const COMMANDS = new Set(['uci', 'isready', 'setoption', 'ucinewgame', 'position', 'go', 'stop']);
const BLOCKED_OPTIONS = new Set(['debug log file']); // arbitrary file write

export function allowed(line) {
  if (typeof line !== 'string' || /[\r\n]/.test(line)) return false;
  const first = line.trim().split(/\s+/)[0];
  if (!COMMANDS.has(first)) return false;
  if (first === 'setoption') {
    const m = /^setoption\s+name\s+(.*?)(?:\s+value\s+.*)?$/i.exec(line.trim());
    if (!m || BLOCKED_OPTIONS.has(m[1].trim().replace(/\s+/g, ' ').toLowerCase())) return false;
  }
  return true;
}
