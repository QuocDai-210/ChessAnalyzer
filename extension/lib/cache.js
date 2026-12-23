import { paramsHash } from './params.js';

// Bump the version when results change for the same input; older entries are then ignored.
export const cacheKey = (pgn, params) => `v2-${paramsHash(pgn.replace(/\s+/g, ' ').trim())}-${paramsHash(params)}`;

// Keeps the `limit` most recently written results. `store` is an async key-value store.
export function createCache(store, limit = 20) {
  const INDEX = '__index';
  return {
    get: (key) => store.get(key),
    async put(key, result) {
      let index = ((await store.get(INDEX)) ?? []).filter((k) => k !== key);
      index.push(key);
      await store.set(key, result);
      while (index.length > limit) await store.delete(index.shift());
      await store.set(INDEX, index);
    },
  };
}

export function idbStore() {
  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open('review-cache', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const req = fn(db.transaction('kv', mode).objectStore('kv'));
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  };
  return {
    get: (k) => run('readonly', (s) => s.get(k)),
    set: (k, v) => run('readwrite', (s) => s.put(v, k)),
    delete: (k) => run('readwrite', (s) => s.delete(k)),
  };
}
