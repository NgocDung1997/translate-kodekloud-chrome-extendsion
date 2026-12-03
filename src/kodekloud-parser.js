const KODEKLOUD_LESSON_RE =
  /^\/learn\/course\/([^/?#]+)(?:\/module\/([^/?#]+))?(?:\/lesson\/([^/?#]+))?(?:\/|$)/;

const CAPTION_URL_RE = /(?:\.vtt(?:[?#]|$)|\/texttrack\/\d+)/i;

/**
 * Tách `courseSlug`, `moduleId`, `lessonId` từ URL hoặc `pathname` của KodeKloud.
 * Hỗ trợ dạng `/learn/course/{slug}/module/{moduleId}/lesson/{lessonId}`.
 * @param {string} urlOrPathname
 * @returns {{ courseSlug: string, moduleId: string | null, lessonId: string | null } | null}
 */
export function parseKodeKloudUrl(urlOrPathname) {
  if (typeof urlOrPathname !== 'string' || !urlOrPathname.trim()) {
    return null;
  }

  let pathname = urlOrPathname.trim();
  if (/^https?:\/\//i.test(pathname)) {
    try {
      pathname = new URL(pathname).pathname;
    } catch {
      return null;
    }
  } else {
    pathname = pathname.split('#')[0].split('?')[0];
  }

  const match = pathname.match(KODEKLOUD_LESSON_RE);
  if (!match) {
    return null;
  }

  return {
    courseSlug: decodeURIComponent(match[1]),
    moduleId: match[2] ? decodeURIComponent(match[2]) : null,
    lessonId: match[3] ? decodeURIComponent(match[3]) : null,
  };
}

/**
 * Kiểm tra một URL mạng có phải là file phụ đề WebVTT / texttrack của Vimeo hay không.
 * @param {string} url
 * @returns {boolean}
 */
export function isCaptionVttUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url) && CAPTION_URL_RE.test(url);
}

/**
 * Chuẩn hóa URL phụ đề tương đối (vd `/texttrack/12345.vtt?token=...`) sang URL tuyệt đối.
 * @param {string} rawUrl
 * @param {string} [baseOrigin='https://player.vimeo.com']
 * @returns {string | null}
 */
export function resolveTrackUrl(rawUrl, baseOrigin = 'https://player.vimeo.com') {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return null;
  }
  try {
    return new URL(rawUrl.trim(), baseOrigin).href;
  } catch {
    return null;
  }
}

/**
 * Trích xuất mảng JSON `"text_tracks":[...]` từ nội dung các thẻ `<script>` trong iframe `player.vimeo.com`.
 * Dùng bộ đếm ngoặc vuông cân bằng để không bị gãy khi phần tử có mảng/chuỗi chứa dấu `]`.
 * @param {string[]} scriptTexts
 * @param {string} [baseOrigin='https://player.vimeo.com']
 * @returns {Array<{ lang: string, kind: string, label: string, url: string }>}
 */
export function extractVimeoTextTracksFromScripts(scriptTexts, baseOrigin = 'https://player.vimeo.com') {
  if (!Array.isArray(scriptTexts)) return [];

  for (const script of scriptTexts) {
    if (typeof script !== 'string' || !script.includes('text_tracks')) continue;

    const markerIdx = script.indexOf('"text_tracks"');
    if (markerIdx === -1) continue;

    const startBracket = script.indexOf('[', markerIdx);
    if (startBracket === -1) continue;

    const jsonArrayText = extractBalancedJsonArray(script, startBracket);
    if (!jsonArrayText) continue;

    try {
      const parsed = JSON.parse(jsonArrayText);
      if (!Array.isArray(parsed)) continue;

      const tracks = [];
      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue;
        const resolvedUrl = resolveTrackUrl(item.url || item.src, baseOrigin);
        if (!resolvedUrl) continue;
        tracks.push({
          lang: String(item.lang || item.srclang || '').trim(),
          kind: String(item.kind || 'subtitles').trim(),
          label: String(item.label || '').trim(),
          url: resolvedUrl,
        });
      }

      if (tracks.length > 0) {
        return tracks;
      }
    } catch {
      // Bỏ qua script không phải JSON chuẩn, thử script tiếp theo
    }
  }

  return [];
}

/**
 * Chọn phụ đề tiếng Anh tốt nhất từ danh sách track (DOM `<track>` hoặc Vimeo `text_tracks`).
 * Ưu tiên: `en-US` thủ công → `en*` thủ công → `en*` tự động.
 * @param {Array<{ lang?: string, srclang?: string, kind?: string, label?: string, url?: string, src?: string }>} tracks
 * @param {string} [baseOrigin='https://player.vimeo.com']
 * @returns {{ lang: string, kind: string, label: string, url: string } | null}
 */
export function selectBestEnglishTrack(tracks, baseOrigin = 'https://player.vimeo.com') {
  if (!Array.isArray(tracks) || tracks.length === 0) {
    return null;
  }

  const normalized = tracks
    .map((t) => {
      if (!t || typeof t !== 'object') return null;
      const url = resolveTrackUrl(t.url || t.src, baseOrigin);
      const lang = String(t.lang || t.srclang || '').trim();
      const label = String(t.label || '').trim();
      const kind = String(t.kind || 'subtitles').trim().toLowerCase();
      if (!url) return null;
      return { lang, label, kind, url };
    })
    .filter(Boolean)
    .filter((t) => {
      const langLower = t.lang.toLowerCase();
      const labelLower = t.label.toLowerCase();
      return (
        langLower === 'en' ||
        langLower.startsWith('en-') ||
        langLower.startsWith('en_') ||
        labelLower.includes('english')
      );
    });

  if (normalized.length === 0) {
    return null;
  }

  const score = (track) => {
    const langLower = track.lang.toLowerCase();
    const labelLower = track.label.toLowerCase();
    const isAuto =
      labelLower.includes('auto') ||
      langLower.includes('autogenerated') ||
      track.kind === 'captions-auto';
    const isEnUs = langLower === 'en-us' || langLower === 'en_us' || langLower === 'en';
    const isSubtitle = track.kind === 'subtitles' || track.kind === 'captions';

    let pts = 0;
    if (!isAuto) pts += 10;
    if (isEnUs) pts += 4;
    if (isSubtitle) pts += 2;
    return pts;
  };

  normalized.sort((a, b) => score(b) - score(a));
  return normalized[0];
}

/**
 * Tách một mảng JSON `[...]` cân bằng bắt đầu tại `startIdx` (tôn trọng chuỗi và escape).
 * @param {string} source
 * @param {number} startIdx
 * @returns {string | null}
 */
function extractBalancedJsonArray(source, startIdx) {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIdx; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(startIdx, i + 1);
      }
    }
  }

  return null;
}
