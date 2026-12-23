import { DEFAULT_CLASSIFY } from './classify.js';
import { DEFAULT_SPECIAL } from './special.js';

const review = (value, multipv) => ({
  limit: { kind: 'depth', value }, multipv, exploreMultipv: 3,
  classify: { ...structuredClone(DEFAULT_CLASSIFY), ...DEFAULT_SPECIAL, accuracyFactor: 0.04354 },
});

// Threads = CPU threads in total: a review runs that many engines side by side (see splitThreads).
export const PRESETS = {
  fast: { review: review(12, 2), uci: { Threads: 12, Hash: 256 } },
  balanced: { review: review(18, 3), uci: { Threads: 12, Hash: 512 } },
  deep: { review: review(24, 3), uci: { Threads: 12, Hash: 1024 } },
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

// Keep only keys that exist in `defaults`; fill the rest from it.
function mergeKnown(defaults, saved) {
  if (!isObj(defaults) || !isObj(saved)) return saved === undefined ? structuredClone(defaults) : saved;
  const out = {};
  for (const k of Object.keys(defaults)) out[k] = mergeKnown(defaults[k], saved[k]);
  return out;
}

export async function loadParams(storage) {
  const { params } = await storage.get('params');
  const base = PRESETS.balanced;
  if (!params) return structuredClone(base);
  const review = mergeKnown(base.review, params.review);
  if (!(review.limit.value >= 1)) review.limit = { ...base.review.limit }; // "go depth 0" never ends
  return {
    review,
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

// Every option gets a value (the engine's default if unset): the engine keeps old values between reviews.
export function validateUci(options, uci) {
  const out = {};
  for (const o of options) {
    const v = uci[o.name] ?? o.default;
    if (v === undefined || o.name.toLowerCase() === 'debug log file' || o.type === 'button') continue;
    if (o.type === 'spin') out[o.name] = Math.min(o.max, Math.max(o.min, Math.round(Number(v))));
    else if (o.type === 'check') out[o.name] = v === true || v === 'true';
    else out[o.name] = String(v);
  }
  return out;
}

// More threads on one search barely shorten a fixed depth, so each thread gets its own engine and position.
// A movetime search does get deeper with more threads: it keeps them all on one engine.
export function splitThreads({ Threads = 1, Hash = 16 }, limitKind, positions) {
  const engines = limitKind === 'movetime' ? 1 : Math.max(1, Math.min(Threads, positions));
  return { engines, Threads: Math.floor(Threads / engines), Hash: Math.max(16, Math.floor(Hash / engines)) };
}
