import { parseKodeKloudUrl } from './kodekloud-parser.js';

/**
 * Chuyển slug khóa học thành tên dễ đọc khi chưa lấy được tiêu đề từ DOM.
 * @param {string} slug
 * @returns {string}
 */
function humanizeSlug(slug) {
  return String(slug || '')
    .replace(/[-_]+/g, ' ')
    .trim();
}

/**
 * Đọc tên khóa học và tên bài học hiện tại trên trang KodeKloud.
 */
function readLessonMetadata() {
  const parsed = parseKodeKloudUrl(location.href);
  if (!parsed) return null;

  const h1 = document.querySelector('h1')?.textContent?.trim() ?? '';
  const pageTitle = document.title?.replace(/\s*\|\s*KodeKloud.*$/i, '').trim() ?? '';

  return {
    courseSlug: parsed.courseSlug,
    courseTitle: humanizeSlug(parsed.courseSlug),
    lessonId: parsed.lessonId || `${parsed.courseSlug}:${parsed.moduleId || 'root'}`,
    lessonTitle: h1 || pageTitle || humanizeSlug(parsed.courseSlug),
  };
}

function sendCurrentContext() {
  const meta = readLessonMetadata();
  if (!meta) return;
  chrome.runtime
    .sendMessage({
      type: 'SET_TAB_CONTEXT',
      ...meta,
    })
    .catch(() => {});
}

function watchSpaNavigation(onChange) {
  let lastUrl = location.href;
  const check = () => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      onChange();
    }
  };

  for (const method of ['pushState', 'replaceState']) {
    const original = history[method];
    if (typeof original !== 'function') continue;
    history[method] = function wrapped(...args) {
      const res = original.apply(this, args);
      queueMicrotask(check);
      return res;
    };
  }

  window.addEventListener('popstate', check);
  setInterval(check, 1000);
}

if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage && typeof window !== 'undefined') {
  console.log('[KodeKloudVi] loaded trên trang KodeKloud');
  sendCurrentContext();
  // Gửi lại sau 1.5s khi React render xong thẻ <h1>
  setTimeout(sendCurrentContext, 1500);

  watchSpaNavigation(() => {
    console.log('[KodeKloudVi] Phát hiện chuyển bài trên KodeKloud.');
    sendCurrentContext();
    setTimeout(sendCurrentContext, 1500);
  });
}
