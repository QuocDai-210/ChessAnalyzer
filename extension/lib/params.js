import { DEFAULT_CLASSIFY } from './classify.js';
import { DEFAULT_SPECIAL } from './special.js';

const review = (value, multipv) => ({
  limit: { kind: 'depth', value }, multipv, exploreMultipv: 3,
  classify: { ...structuredClone(DEFAULT_CLASSIFY), ...DEFAULT_SPECIAL, accuracyFactor: 0.04354 },
});

export const PRESETS = {
  fast: { review: review(12, 2), uci: { Threads: 2, Hash: 64 } },
  balanced: { review: review(18, 3), uci: { Threads: 4, Hash: 256 } },
  deep: { review: review(24, 3), uci: { Threads: 8, Hash: 1024 } },
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

// Keep only keys that exist in `defaults`; fill the rest from it.
function mergeKnown(defaults, saved, openKeys = false) {
  if (!isObj(defaults) || !isObj(saved)) return saved === undefined ? structuredClone(defaults) : saved;
  const out = {};
  for (const k of Object.keys(defaults)) out[k] = mergeKnown(defaults[k], saved[k]);
  if (openKeys) for (const k of Object.keys(saved)) if (!(k in out)) out[k] = saved[k];
  return out;
}

export async function loadParams(storage) {
  const { params } = await storage.get('params');
  const base = PRESETS.balanced;
  if (!params) return structuredClone(base);
  return {
    review: mergeKnown(base.review, params.review),
    uci: { ...base.uci, ...(isObj(params.uci) ? params.uci : {}) },
  };
}

export async function saveParams(storage, params) { await storage.set({ params }); }

const stable = (v) => (isObj(v) ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`
  : Array.isArray(v) ? `[${v.map(stable).join(',')}]` : JSON.stringify(v));

export function paramsHash(params) {
  let h = 0x811c9dc5;
  for (const ch of new TextEncoder().encode(stable(params))) { h ^= ch; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

export function validateUci(options, uci) {
  const out = {};
  for (const o of options) {
    if (!(o.name in uci) || o.name.toLowerCase() === 'debug log file' || o.type === 'button') continue;
    const v = uci[o.name];
    if (o.type === 'spin') out[o.name] = Math.min(o.max, Math.max(o.min, Math.round(Number(v))));
    else if (o.type === 'check') out[o.name] = v === true || v === 'true';
    else out[o.name] = String(v);
  }
  return out;
}
