const DB_NAME = 'kodekloud_vi_cache';
const DB_VERSION = 1;
const STORE_NAME = 'translations';

/**
 * Tạo khóa cache: `${lessonId}:${captionHash}:${glossaryVersion}:${model}`.
 * @param {{ lessonId: string | number, captionHash: string, glossaryVersion: string, model: string }} params
 * @returns {string}
 */
export function buildCacheKey({ lessonId, captionHash, glossaryVersion, model }) {
  return `${String(lessonId)}:${captionHash}:${glossaryVersion}:${model}`;
}

/**
 * Băm nội dung phụ đề bằng SHA-256 (crypto.subtle).
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function hashCaption(text) {
  const bytes = new TextEncoder().encode(typeof text === 'string' ? text : '');
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function sanitizeEntry(key, entry) {
  return {
    key,
    courseSlug: entry.courseSlug ?? '',
    lessonId: entry.lessonId ?? key.split(':')[0] ?? '',
    lessonTitle: entry.lessonTitle ?? '',
    cues: Array.isArray(entry.cues)
      ? entry.cues.map((cue) => ({
          id: cue.id,
          start: cue.start,
          end: cue.end,
          en: cue.en,
          vi: cue.vi ?? '',
        }))
      : [],
    createdAt: typeof entry.createdAt === 'number' ? entry.createdAt : Date.now(),
  };
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Lỗi thao tác IndexedDB.'));
  });
}

export function createTranslationCache(idbFactory) {
  let dbPromise = null;

  function openDb() {
    const factory = idbFactory ?? globalThis.indexedDB;
    if (!factory) {
      return Promise.reject(new Error('Trình duyệt không hỗ trợ IndexedDB.'));
    }

    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const request = factory.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => {
          dbPromise = null;
          reject(request.error ?? new Error('Không mở được IndexedDB cache.'));
        };
      });
    }

    return dbPromise;
  }

  async function get(key) {
    const db = await openDb();
    const store = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME);
    return (await requestToPromise(store.get(key))) ?? null;
  }

  async function put(key, value) {
    const db = await openDb();
    const store = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME);
    await requestToPromise(store.put(sanitizeEntry(key, value)));
  }

  async function del(key) {
    const db = await openDb();
    const store = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME);
    await requestToPromise(store.delete(key));
  }

  async function deleteByLessonId(lessonId) {
    const prefix = `${String(lessonId)}:`;
    const db = await openDb();
    const store = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME);
    const keys = await requestToPromise(store.getAllKeys());
    const matching = keys.filter((k) => typeof k === 'string' && k.startsWith(prefix));
    for (const key of matching) {
      await requestToPromise(store.delete(key));
    }
    return matching.length;
  }

  async function clearAll() {
    const db = await openDb();
    const store = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME);
    await requestToPromise(store.clear());
  }

  async function sizeEstimate() {
    const db = await openDb();
    const store = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME);
    const entries = await requestToPromise(store.getAll());
    const encoder = new TextEncoder();
    let bytes = 0;
    for (const entry of entries) {
      bytes += encoder.encode(JSON.stringify(entry)).byteLength;
    }
    return { count: entries.length, bytes };
  }

  return {
    get,
    put,
    delete: del,
    deleteByLessonId,
    clearAll,
    sizeEstimate,
  };
}

export const translationCache = createTranslationCache();
export const get = (...args) => translationCache.get(...args);
export const put = (...args) => translationCache.put(...args);
export const deleteByLessonId = (...args) => translationCache.deleteByLessonId(...args);
export const clearAll = (...args) => translationCache.clearAll(...args);
export const sizeEstimate = (...args) => translationCache.sizeEstimate(...args);
