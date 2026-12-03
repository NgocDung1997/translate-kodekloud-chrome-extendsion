const TIMESTAMP_LINE_RE =
  /^((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{3})(?:\s+.*)?$/;

const SENTENCE_END_RE = /[.?!]["')\]”’]*$/;

const HTML_ENTITIES = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

/**
 * Đổi chuỗi mốc thời gian VTT (`hh:mm:ss.mmm` hoặc `mm:ss.mmm`) sang số giây.
 * @param {string} timestamp
 * @returns {number}
 */
export function parseTimestamp(timestamp) {
  const normalized = timestamp.trim().replace(',', '.');
  const parts = normalized.split(':');

  if (parts.length === 2) {
    const minutes = Number.parseInt(parts[0], 10);
    const seconds = Number.parseFloat(parts[1]);
    return roundMs(minutes * 60 + seconds);
  }

  if (parts.length === 3) {
    const hours = Number.parseInt(parts[0], 10);
    const minutes = Number.parseInt(parts[1], 10);
    const seconds = Number.parseFloat(parts[2]);
    return roundMs(hours * 3600 + minutes * 60 + seconds);
  }

  throw new Error(`Mốc thời gian VTT không hợp lệ: ${timestamp}`);
}

/**
 * Làm sạch thẻ định dạng VTT (`<v>`, `<c>`, `<i>`, thẻ timestamp...) và khoảng trắng thừa.
 * @param {string} rawText
 * @returns {string}
 */
export function cleanCueText(rawText) {
  let cleaned = rawText
    .replace(/<\/?(?:v|c|i|b|u|lang|ruby|rt)(?:[.\s][^>]*)?>/gi, '')
    .replace(/<\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3}>/g, '')
    .replace(/<[^>]+>/g, '');

  cleaned = cleaned.replace(
    /&(?:amp|lt|gt|quot|#39|apos|nbsp);/g,
    (entity) => HTML_ENTITIES[entity] ?? entity,
  );

  return cleaned.replace(/\s+/g, ' ').trim();
}

/**
 * Đọc nội dung file WebVTT thành danh sách cue thô có mốc thời gian tính bằng giây.
 * @param {string} vttText
 * @returns {Array<{ start: number, end: number, text: string }>}
 */
export function parseVtt(vttText) {
  if (typeof vttText !== 'string' || !vttText.trim()) {
    return [];
  }

  const normalized = vttText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const blocks = normalized.split(/\n{2,}/);
  const cues = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (lines.length === 0) continue;

    const firstLine = lines[0];
    if (
      firstLine.startsWith('WEBVTT') ||
      firstLine.startsWith('NOTE') ||
      firstLine.startsWith('STYLE') ||
      firstLine.startsWith('REGION')
    ) {
      continue;
    }

    let timeLineIndex = -1;
    let timeMatch = null;
    for (let i = 0; i < lines.length; i += 1) {
      const match = lines[i].match(TIMESTAMP_LINE_RE);
      if (match) {
        timeLineIndex = i;
        timeMatch = match;
        break;
      }
    }

    if (!timeMatch || timeLineIndex === -1) {
      continue;
    }

    const start = parseTimestamp(timeMatch[1]);
    const end = parseTimestamp(timeMatch[2]);
    if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
      continue;
    }

    const payloadLines = lines.slice(timeLineIndex + 1);
    const text = cleanCueText(payloadLines.join(' '));
    if (!text) continue;

    cues.push({ start, end, text });
  }

  return cues;
}

/**
 * Ghép các cue liền nhau thành câu hoàn chỉnh (dừng khi gặp `. ? !` hoặc vượt `maxDuration` giây).
 * Đánh số `id` từ 1.
 * @param {Array<{ start: number, end: number, text: string }>} cues
 * @param {{ maxDuration?: number }} [options]
 * @returns {Array<{ id: number, start: number, end: number, en: string }>}
 */
export function mergeSentences(cues, options = {}) {
  if (!Array.isArray(cues) || cues.length === 0) {
    return [];
  }

  const maxDuration = typeof options.maxDuration === 'number' && options.maxDuration > 0
    ? options.maxDuration
    : 8;

  const merged = [];
  let current = null;

  const flush = () => {
    if (!current) return;
    merged.push({
      id: merged.length + 1,
      start: current.start,
      end: current.end,
      en: current.en.trim(),
    });
    current = null;
  };

  for (const cue of cues) {
    const text = typeof cue.text === 'string' ? cue.text.trim() : '';
    if (!text) continue;

    if (!current) {
      current = {
        start: cue.start,
        end: cue.end,
        en: text,
      };
    } else if (roundMs(cue.end - current.start) > maxDuration) {
      flush();
      current = {
        start: cue.start,
        end: cue.end,
        en: text,
      };
    } else {
      current.end = cue.end;
      current.en = `${current.en} ${text}`;
    }

    if (SENTENCE_END_RE.test(current.en) || roundMs(current.end - current.start) >= maxDuration) {
      flush();
    }
  }

  flush();
  return merged;
}

function roundMs(value) {
  return Math.round(value * 1000) / 1000;
}
