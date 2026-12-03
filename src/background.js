import { isCaptionVttUrl, parseKodeKloudUrl } from './kodekloud-parser.js';
import { parseVtt, mergeSentences } from './vtt.js';
import { buildGlossary, glossaryVersion } from './glossary.js';
import { listGeminiModels, testApiKey, translateCues } from './translator.js';
import {
  buildCacheKey,
  clearAll,
  deleteByLessonId,
  get as cacheGet,
  hashCaption,
  put as cachePut,
  sizeEstimate,
} from './cache.js';
import { getActiveApiKey, loadSettings } from './settings.js';

/**
 * Danh sách toàn bộ loại message của tiện ích KodeKloud Dịch Song Ngữ.
 */
export const MESSAGE_TYPES = Object.freeze({
  PING: 'PING',
  SET_TAB_CONTEXT: 'SET_TAB_CONTEXT',
  GET_TAB_CONTEXT: 'GET_TAB_CONTEXT',
  CAPTION_URL_CAPTURED: 'CAPTION_URL_CAPTURED',
  LOAD_LESSON: 'LOAD_LESSON',
  RETRANSLATE_LESSON: 'RETRANSLATE_LESSON',
  TRANSLATION_PROGRESS: 'TRANSLATION_PROGRESS',
  TEST_API_KEY: 'TEST_API_KEY',
  LIST_GEMINI_MODELS: 'LIST_GEMINI_MODELS',
  GET_CACHE_STATS: 'GET_CACHE_STATS',
  CLEAR_CACHE: 'CLEAR_CACHE',
  OPEN_OPTIONS: 'OPEN_OPTIONS',
});

const KODEKLOUD_ORIGIN = 'https://app.kodekloud.com';

/** @type {Map<number, { courseSlug: string, courseTitle: string, lessonId: string, lessonTitle: string, capturedVttUrl?: string }>} */
const tabContexts = new Map();

/** @type {Map<string, Promise<any>>} */
const inFlightTranslations = new Map();

const ETA_STATS_KEY = 'kodekloudViEtaStats';

async function loadSecPerCueHint(modelKey) {
  try {
    const data = await globalThis.chrome?.storage?.local?.get(ETA_STATS_KEY);
    const val = data?.[ETA_STATS_KEY]?.[modelKey];
    return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : undefined;
  } catch {
    return undefined;
  }
}

async function recordSecPerCue(modelKey, cuesCount, elapsedMs) {
  if (!cuesCount || cuesCount < 5 || !Number.isFinite(elapsedMs) || elapsedMs <= 0) return;
  try {
    const storage = globalThis.chrome?.storage?.local;
    if (!storage) return;
    const measured = Math.min(1.5, Math.max(0.12, (elapsedMs / 1000 / cuesCount) * 1.15));
    const data = await storage.get(ETA_STATS_KEY);
    const stats = data?.[ETA_STATS_KEY] && typeof data[ETA_STATS_KEY] === 'object'
      ? { ...data[ETA_STATS_KEY] }
      : {};
    const prev = typeof stats[modelKey] === 'number' ? stats[modelKey] : measured;
    stats[modelKey] = Math.round((0.65 * measured + 0.35 * prev) * 1000) / 1000;
    await storage.set({ [ETA_STATS_KEY]: stats });
  } catch {
    // Bỏ qua nếu không lưu được thống kê tốc độ
  }
}

export async function fetchVttText(captionUrl, fetchImpl = fetch) {
  if (typeof captionUrl !== 'string' || !captionUrl.startsWith('https://')) {
    throw new Error('Đường dẫn file phụ đề .vtt không hợp lệ.');
  }
  const response = await fetchImpl(captionUrl);
  if (!response.ok) {
    throw new Error(`Không tải được file phụ đề .vtt (HTTP ${response.status}).`);
  }
  return response.text();
}

/**
 * Xử lý 1 bài học KodeKloud: nhận `captionUrl` (hoặc `rawCues` trực tiếp từ video.textTracks),
 * ghép câu → kiểm tra cache IndexedDB → dịch bằng Gemini/Claude → lưu cache.
 */
export async function loadOrTranslateLesson(payload, deps = {}) {
  const {
    captionUrl,
    rawCues: inlineRawCues,
    courseSlug = '',
    courseTitle = '',
    lessonId,
    lessonTitle = '',
    forceRetranslate = false,
  } = payload ?? {};

  if (!lessonId) {
    throw new Error('Thiếu mã bài học để dịch.');
  }

  if (forceRetranslate) {
    await deleteByLessonId(lessonId);
  }

  let rawCues = [];
  let hashInput = '';

  if (captionUrl) {
    const vttText = await fetchVttText(captionUrl, deps.fetchImpl ?? fetch);
    rawCues = parseVtt(vttText);
    hashInput = vttText;
  } else if (Array.isArray(inlineRawCues) && inlineRawCues.length > 0) {
    rawCues = inlineRawCues;
    hashInput = JSON.stringify(inlineRawCues);
  } else {
    throw new Error('Không tìm thấy nguồn phụ đề tiếng Anh cho bài học này.');
  }

  const mergedCues = mergeSentences(rawCues);
  if (mergedCues.length === 0) {
    return { cues: [], fromCache: false, model: '' };
  }

  const settings = deps.settingsOverride ?? (await loadSettings());
  const enabledTopics = settings.glossaryAutoDetect ? undefined : settings.enabledTopics;
  const glossary = buildGlossary(`${courseTitle} ${courseSlug}`, enabledTopics);
  const gVersion = glossaryVersion(glossary);
  const captionHash = await hashCaption(hashInput);
  const cacheKey = buildCacheKey({
    lessonId,
    captionHash,
    glossaryVersion: gVersion,
    model: settings.model,
  });

  if (!forceRetranslate) {
    const cached = await cacheGet(cacheKey);
    if (cached && Array.isArray(cached.cues) && cached.cues.length > 0) {
      console.log(`[KodeKloudVi] Đọc bản dịch bài ${lessonId} từ cache (${cached.cues.length} câu).`);
      return { cues: cached.cues, fromCache: true, model: settings.model };
    }
  }

  if (inFlightTranslations.has(cacheKey)) {
    return inFlightTranslations.get(cacheKey);
  }

  const work = (async () => {
    const modelStatKey = `${settings.provider}:${settings.model}`;
    const secPerCueHint = await loadSecPerCueHint(modelStatKey);
    const startedAt = Date.now();

    console.log(
      `[KodeKloudVi] Dịch bài ${lessonId} (${mergedCues.length} câu) bằng ${settings.provider}/${settings.model}…`,
    );
    const translated = await translateCues({
      cues: mergedCues,
      glossary,
      courseTitle: courseTitle || courseSlug,
      lessonTitle,
      provider: settings.provider,
      model: settings.model,
      apiKey: getActiveApiKey(settings),
      secPerCueHint,
      onProgress: deps.onProgress,
    });

    await recordSecPerCue(modelStatKey, mergedCues.length, Date.now() - startedAt);

    const viById = new Map(translated.map((item) => [item.id, item.vi]));
    const fullCues = mergedCues.map((cue) => ({
      ...cue,
      vi: viById.get(cue.id) ?? '',
    }));

    await cachePut(cacheKey, {
      courseSlug,
      lessonId,
      lessonTitle,
      cues: fullCues,
      createdAt: Date.now(),
    });

    return { cues: fullCues, fromCache: false, model: settings.model };
  })();

  inFlightTranslations.set(cacheKey, work);
  try {
    return await work;
  } finally {
    inFlightTranslations.delete(cacheKey);
  }
}

export function handleMessage(message) {
  if (!message || typeof message !== 'object' || typeof message.type !== 'string') {
    return { ok: false, error: 'Tin nhắn không hợp lệ.' };
  }
  if (message.type === MESSAGE_TYPES.PING) {
    return { ok: true, data: 'pong' };
  }
  return { ok: false, error: `Không hỗ trợ loại tin nhắn: ${message.type}` };
}

export async function handleAsyncMessage(message, sender) {
  if (!message || typeof message !== 'object' || typeof message.type !== 'string') {
    return { ok: false, error: 'Tin nhắn không hợp lệ.' };
  }

  const tabId = sender?.tab?.id;
  const tabUrl = sender?.tab?.url ?? '';

  try {
    switch (message.type) {
      case MESSAGE_TYPES.PING:
        return { ok: true, data: 'pong' };

      case MESSAGE_TYPES.SET_TAB_CONTEXT: {
        if (typeof tabId === 'number') {
          const prev = tabContexts.get(tabId) ?? {};
          const lessonChanged = prev.lessonId && message.lessonId && prev.lessonId !== message.lessonId;
          tabContexts.set(tabId, {
            courseSlug: message.courseSlug ?? prev.courseSlug ?? '',
            courseTitle: message.courseTitle ?? prev.courseTitle ?? '',
            lessonId: message.lessonId ?? prev.lessonId ?? '',
            lessonTitle: message.lessonTitle ?? prev.lessonTitle ?? '',
            capturedVttUrl: lessonChanged ? '' : prev.capturedVttUrl ?? '',
          });
        }
        return { ok: true, data: true };
      }

      case MESSAGE_TYPES.GET_TAB_CONTEXT: {
        const isKodeKloudTab = tabUrl.startsWith(KODEKLOUD_ORIGIN);
        if (!isKodeKloudTab) {
          return { ok: true, data: { isKodeKloud: false } };
        }

        const parsed = parseKodeKloudUrl(tabUrl);
        const stored = typeof tabId === 'number' ? tabContexts.get(tabId) ?? {} : {};

        return {
          ok: true,
          data: {
            isKodeKloud: true,
            courseSlug: stored.courseSlug || parsed?.courseSlug || '',
            courseTitle: stored.courseTitle || parsed?.courseSlug || '',
            lessonId: stored.lessonId || parsed?.lessonId || '',
            lessonTitle: stored.lessonTitle || '',
            capturedVttUrl: stored.capturedVttUrl || '',
          },
        };
      }

      case MESSAGE_TYPES.LOAD_LESSON:
      case MESSAGE_TYPES.RETRANSLATE_LESSON: {
        const frameId = sender?.frameId;
        const result = await loadOrTranslateLesson(
          {
            ...message,
            forceRetranslate: message.type === MESSAGE_TYPES.RETRANSLATE_LESSON,
          },
          {
            onProgress: (progress) => {
              if (typeof tabId === 'number' && globalThis.chrome?.tabs?.sendMessage) {
                const options = typeof frameId === 'number' ? { frameId } : undefined;
                chrome.tabs
                  .sendMessage(
                    tabId,
                    {
                      type: MESSAGE_TYPES.TRANSLATION_PROGRESS,
                      lessonId: message.lessonId,
                      ...progress,
                    },
                    options,
                  )
                  .catch(() => {});
              }
            },
          },
        );
        return { ok: true, data: result };
      }

      case MESSAGE_TYPES.TEST_API_KEY: {
        const result = await testApiKey({
          provider: message.provider,
          apiKey: message.apiKey,
          model: message.model,
        });
        return { ok: true, data: result };
      }

      case MESSAGE_TYPES.LIST_GEMINI_MODELS: {
        const models = await listGeminiModels({ apiKey: message.apiKey });
        return { ok: true, data: { models } };
      }

      case MESSAGE_TYPES.GET_CACHE_STATS: {
        const stats = await sizeEstimate();
        return { ok: true, data: stats };
      }

      case MESSAGE_TYPES.CLEAR_CACHE: {
        await clearAll();
        return { ok: true, data: true };
      }

      case MESSAGE_TYPES.OPEN_OPTIONS: {
        if (globalThis.chrome?.runtime?.openOptionsPage) {
          await chrome.runtime.openOptionsPage();
        }
        return { ok: true, data: true };
      }

      default:
        return { ok: false, error: `Không hỗ trợ loại tin nhắn: ${message.type}` };
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === MESSAGE_TYPES.PING) {
      sendResponse(handleMessage(message));
      return false;
    }
    handleAsyncMessage(message, sender).then(sendResponse);
    return true;
  });

  // Lắng nghe file .vtt / texttrack tải về trong tab KodeKloud (phương án dự phòng chắc chắn)
  if (chrome.webRequest?.onCompleted) {
    chrome.webRequest.onCompleted.addListener(
      (details) => {
        if (details.tabId < 0 || !isCaptionVttUrl(details.url)) return;
        const ctx = tabContexts.get(details.tabId);
        if (!ctx) return;

        ctx.capturedVttUrl = details.url;
        tabContexts.set(details.tabId, ctx);

        chrome.tabs
          .sendMessage(
            details.tabId,
            {
              type: MESSAGE_TYPES.CAPTION_URL_CAPTURED,
              captionUrl: details.url,
            },
            typeof details.frameId === 'number' && details.frameId >= 0
              ? { frameId: details.frameId }
              : undefined,
          )
          .catch(() => {});
      },
      {
        urls: [
          'https://player.vimeo.com/*',
          'https://*.vimeocdn.com/*',
          'https://*.vimeo.com/*',
          'https://app.kodekloud.com/*',
        ],
      },
    );
  }

  chrome.tabs?.onRemoved?.addListener((removedTabId) => {
    tabContexts.delete(removedTabId);
  });

  console.log('[KodeKloudVi] background ready');
}
