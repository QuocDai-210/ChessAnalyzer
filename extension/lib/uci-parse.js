// Parsers for UCI engine output lines.

const KEYWORDS = new Set(['name', 'type', 'default', 'min', 'max', 'var']);

export function parseOption(line) {
  if (!line.startsWith('option name ')) return null;
  const t = line.split(/\s+/).slice(1);
  const out = {};
  let i = 0;
  const vars = [];
  while (i < t.length) {
    const key = t[i];
    if (!KEYWORDS.has(key)) { i++; continue; }
    let j = i + 1;
    while (j < t.length && !KEYWORDS.has(t[j])) j++;
    const val = t.slice(i + 1, j).join(' ');
    if (key === 'var') vars.push(val);
    else out[key] = val;
    i = j;
  }
  if (!out.name || !out.type) return null;
  const opt = { name: out.name, type: out.type };
  if ('default' in out) {
    const d = out.default;
    opt.default = out.type === 'spin' ? Number(d) : out.type === 'check' ? d === 'true' : d === '<empty>' ? '' : d;
  }
  if ('min' in out) opt.min = Number(out.min);
  if ('max' in out) opt.max = Number(out.max);
  if (vars.length) opt.vars = vars;
  return opt;
}

export function parseInfo(line) {
  if (!line.startsWith('info ') || line.startsWith('info string')) return null;
  const t = line.split(/\s+/);
  const info = { multipv: 1, pv: [] };
  let hasScore = false;
  for (let i = 1; i < t.length; i++) {
    switch (t[i]) {
      case 'depth': case 'seldepth': case 'multipv': case 'nodes': case 'nps': case 'time':
        info[t[i]] = Number(t[++i]); break;
      case 'score': {
        const kind = t[++i];
        info.score = { [kind]: Number(t[++i]) };
        hasScore = true;
        if (t[i + 1] === 'lowerbound') { info.score.bound = 'lower'; i++; }
        else if (t[i + 1] === 'upperbound') { info.score.bound = 'upper'; i++; }
        break;
      }
      case 'wdl': info.wdl = [Number(t[++i]), Number(t[++i]), Number(t[++i])]; break;
      case 'pv': info.pv = t.slice(i + 1); i = t.length; break;
    }
  }
  return hasScore ? info : null;
}

export function parseBestmove(line) {
  const m = /^bestmove\s+(\S+)(?:\s+ponder\s+(\S+))?/.exec(line);
  if (!m) return null;
  const out = { best: m[1] === '(none)' ? null : m[1] };
  if (m[2]) out.ponder = m[2];
  return out;
}
