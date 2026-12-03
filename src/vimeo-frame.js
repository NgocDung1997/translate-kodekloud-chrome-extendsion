import {
  extractVimeoTextTracksFromScripts,
  selectBestEnglishTrack,
} from './kodekloud-parser.js';
import { createSubtitleOverlay, findCueAtTime } from './overlay.js';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  nextDisplayMode,
  saveSettings,
  subscribeSettings,
} from './settings.js';

/**
 * Selector vùng trình phát bên trong iframe `player.vimeo.com`.
 */
export const VIMEO_SELECTORS = Object.freeze({
  VIDEO: 'video',
  PLAYER_ROOT: '#player, .vp-player-layout, .vp-video-wrapper',
});

function getVimeoVideoId() {
  const match = location.pathname.match(/\/video\/(\d+)/);
  return match ? match[1] : location.pathname;
}

/**
 * Thu thập phụ đề tiếng Anh từ DOM `<track>` và thẻ `<script>` cấu hình của Vimeo.
 */
function findCaptionUrlInVimeoDom() {
  // Lớp 1: thẻ <track> trực tiếp trong <video>
  const trackElements = Array.from(document.querySelectorAll('video track'));
  const domTracks = trackElements
    .map((el) => ({
      lang: el.getAttribute('srclang') || '',
      kind: el.getAttribute('kind') || 'subtitles',
      label: el.getAttribute('label') || '',
      src: el.getAttribute('src') || '',
    }))
    .filter((t) => t.src);

  const fromDom = selectBestEnglishTrack(domTracks, location.origin);
  if (fromDom?.url) return fromDom.url;

  // Lớp 2: JSON `text_tracks` nhúng trong thẻ <script> của player.vimeo.com (chạy ngay cả khi CC đang tắt!)
  const scriptTexts = Array.from(document.scripts).map((s) => s.textContent || '');
  const scriptTracks = extractVimeoTextTracksFromScripts(scriptTexts, location.origin);
  const fromScript = selectBestEnglishTrack(scriptTracks, location.origin);
  if (fromScript?.url) return fromScript.url;

  return null;
}

/**
 * Dự phòng Lớp 3b: đọc trực tiếp cues từ `video.textTracks` nếu trình duyệt đã nạp cues vào bộ nhớ.
 * @param {HTMLVideoElement} video
 */
function readInlineTextTrackCues(video) {
  const tracks = Array.from(video?.textTracks ?? []);
  const enTrack =
    tracks.find((t) => /^(?:en|en[-_])/i.test(t.language || '')) ||
    tracks.find((t) => /english/i.test(t.label || ''));
  if (!enTrack || !enTrack.cues || enTrack.cues.length === 0) return null;

  const raw = [];
  for (const cue of Array.from(enTrack.cues)) {
    const text = String(cue.text || '').trim();
    if (!text) continue;
    raw.push({
      start: cue.startTime,
      end: cue.endTime,
      text,
    });
  }
  return raw.length > 0 ? raw : null;
}

function waitForVimeoVideo(timeoutMs = 15000) {
  const findPair = () => {
    const video = document.querySelector(VIMEO_SELECTORS.VIDEO);
    if (!video) return null;
    const container =
      document.querySelector(VIMEO_SELECTORS.PLAYER_ROOT) ||
      video.parentElement ||
      document.body;
    return { video, container };
  };

  const immediate = findPair();
  if (immediate) return Promise.resolve(immediate);

  return new Promise((resolve) => {
    let done = false;
    const finish = (pair) => {
      if (done) return;
      done = true;
      observer.disconnect();
      clearTimeout(timer);
      resolve(pair);
    };
    const observer = new MutationObserver(() => {
      const pair = findPair();
      if (pair) finish(pair);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    const timer = setTimeout(() => finish(findPair()), timeoutMs);
  });
}

async function bootstrapVimeoFrame() {
  // Chỉ chạy khi iframe nằm trong tab app.kodekloud.com
  const ctxRes = await chrome.runtime.sendMessage({ type: 'GET_TAB_CONTEXT' }).catch(() => null);
  if (!ctxRes?.ok || !ctxRes.data?.isKodeKloud) {
    return;
  }

  console.log('[KodeKloudVi] Kích hoạt trong khung video Vimeo của KodeKloud.');

  const pair = await waitForVimeoVideo();
  if (!pair) {
    console.warn('[KodeKloudVi] Không tìm thấy thẻ <video> trong khung Vimeo.');
    return;
  }

  let settings = await loadSettings().catch(() => ({ ...DEFAULT_SETTINGS }));
  let tabContext = ctxRes.data;
  let activeCues = [];
  let lastCaptionUrl = '';
  let isTranslating = false;
  let etaTimer = null;
  let etaState = { percent: 0, remainingSec: 0, initialized: false };

  const formatEta = (sec) => {
    if (!Number.isFinite(sec) || sec <= 0) return 'vài giây nữa';
    const rounded = Math.max(1, Math.round(sec));
    if (rounded < 60) return `~${rounded} giây`;
    const mins = Math.floor(rounded / 60);
    const rem = rounded % 60;
    return rem > 0 ? `~${mins} phút ${rem} giây` : `~${mins} phút`;
  };

  const stopEtaTimer = () => {
    if (etaTimer) {
      clearInterval(etaTimer);
      etaTimer = null;
    }
    etaState = { percent: 0, remainingSec: 0, initialized: false };
  };

  const lessonId = tabContext.lessonId || `vimeo-${getVimeoVideoId()}`;

  const overlay = createSubtitleOverlay({
    container: pair.container,
    cssUrl: chrome.runtime.getURL('dist/overlay.css'),
    settings,
    onCycleMode: () => void cycleDisplayMode(),
    onRetranslate: () => void runTranslation({ forceRetranslate: true }),
    onOpenOptions: () => void chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS' }),
  });

  const renderLoadingEta = () => {
    const pct = etaState.percent > 0 ? ` ${etaState.percent}%` : '';
    const etaLabel = etaState.initialized
      ? etaState.remainingSec > 0
        ? ` (còn ${formatEta(etaState.remainingSec)})`
        : ' (sắp hoàn thành…)'
      : '';
    overlay.setStatus(`Đang tải dữ liệu…${pct}${etaLabel}`, { loading: true });
  };

  const updateEta = (percent, etaSeconds) => {
    const nextPercent = typeof percent === 'number' ? percent : 0;
    const nextSec = typeof etaSeconds === 'number' && Number.isFinite(etaSeconds) ? etaSeconds : 0;

    if (etaState.initialized && nextPercent === 0 && etaState.percent === 0) {
      return;
    }

    const adjustedSec =
      etaState.initialized && nextSec > etaState.remainingSec && nextPercent < 100
        ? Math.round((etaState.remainingSec + nextSec) / 2)
        : nextSec;

    etaState = {
      percent: nextPercent,
      remainingSec: nextPercent >= 100 ? 0 : adjustedSec,
      initialized: true,
    };
    renderLoadingEta();

    if (etaTimer) {
      clearInterval(etaTimer);
      etaTimer = null;
    }

    if (etaState.remainingSec > 0) {
      etaTimer = setInterval(() => {
        if (etaState.remainingSec > 1) {
          etaState.remainingSec -= 1;
        } else {
          etaState.remainingSec = 0;
          clearInterval(etaTimer);
          etaTimer = null;
        }
        renderLoadingEta();
      }, 1000);
    }
  };

  const syncSubtitle = () => {
    const cue = findCueAtTime(activeCues, pair.video.currentTime);
    overlay.renderCue(cue);
  };

  pair.video.addEventListener('timeupdate', syncSubtitle);
  pair.video.addEventListener('seeked', syncSubtitle);

  const cycleDisplayMode = async () => {
    const nextMode = nextDisplayMode(settings.displayMode);
    settings = await saveSettings({ displayMode: nextMode });
    overlay.applySettings(settings);
    syncSubtitle();
  };

  const runTranslation = async ({ forceRetranslate = false, capturedUrl = '' } = {}) => {
    if (isTranslating && !forceRetranslate) return;

    // Làm mới thông tin bài học mới nhất từ background
    const latestCtx = await chrome.runtime.sendMessage({ type: 'GET_TAB_CONTEXT' }).catch(() => null);
    if (latestCtx?.ok && latestCtx.data?.isKodeKloud) {
      tabContext = latestCtx.data;
    }

    const captionUrl =
      capturedUrl ||
      findCaptionUrlInVimeoDom() ||
      tabContext.capturedVttUrl ||
      lastCaptionUrl;

    const inlineCues = captionUrl ? null : readInlineTextTrackCues(pair.video);

    if (!captionUrl && !inlineCues) {
      overlay.setStatus(
        'Chưa thấy phụ đề tiếng Anh. Hãy bật thử nút CC (English) trên video rồi bấm "Dịch lại bài này".',
      );
      return;
    }

    if (captionUrl) lastCaptionUrl = captionUrl;
    isTranslating = true;
    overlay.setStatus('Đang tải dữ liệu…', { loading: true });

    try {
      const response = await chrome.runtime.sendMessage({
        type: forceRetranslate ? 'RETRANSLATE_LESSON' : 'LOAD_LESSON',
        captionUrl: captionUrl || undefined,
        rawCues: inlineCues || undefined,
        courseSlug: tabContext.courseSlug,
        courseTitle: tabContext.courseTitle,
        lessonId: tabContext.lessonId || lessonId,
        lessonTitle: tabContext.lessonTitle,
      });

      stopEtaTimer();

      if (!response?.ok) {
        overlay.setStatus(response?.error ?? 'Không dịch được phụ đề bài học này.', { isError: true });
        return;
      }

      activeCues = response.data.cues ?? [];
      overlay.setStatus('');
      overlay.showToast(
        response.data.fromCache
          ? '✓ Hoàn thành! (đã tải từ bộ nhớ đệm)'
          : '✓ Hoàn thành! Phụ đề đã sẵn sàng.',
      );
      console.log(
        `[KodeKloudVi] Sẵn sàng ${activeCues.length} câu phụ đề (cache=${response.data.fromCache}).`,
      );
      syncSubtitle();
    } finally {
      stopEtaTimer();
      isTranslating = false;
    }
  };

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'TRANSLATION_PROGRESS') {
      updateEta(message.percent, message.etaSeconds);
    } else if (message?.type === 'CAPTION_URL_CAPTURED' && message.captionUrl) {
      if (activeCues.length === 0 && !isTranslating) {
        void runTranslation({ capturedUrl: message.captionUrl });
      } else {
        lastCaptionUrl = message.captionUrl;
      }
    }
  });

  subscribeSettings((nextSettings) => {
    settings = nextSettings;
    overlay.applySettings(settings);
    syncSubtitle();
  });

  window.addEventListener('keydown', (event) => {
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'v') {
      event.preventDefault();
      void cycleDisplayMode();
    }
  });

  void runTranslation();
}

if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage && typeof window !== 'undefined') {
  void bootstrapVimeoFrame();
}
