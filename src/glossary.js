import commonIt from '../glossary/common-it.json' with { type: 'json' };
import kubernetes from '../glossary/kubernetes.json' with { type: 'json' };
import devopsLinux from '../glossary/devops-linux.json' with { type: 'json' };
import cloud from '../glossary/cloud.json' with { type: 'json' };

export const GLOSSARY_BUNDLES = Object.freeze({
  'common-it': commonIt,
  kubernetes,
  'devops-linux': devopsLinux,
  cloud,
});

const TOPIC_MATCHERS = [
  {
    topic: 'kubernetes',
    pattern: /kubernetes|\bk8s\b|\bcka\b|\bckad\b|\bcks\b|\bkcna\b|helm|istio|openshift/i,
  },
  {
    topic: 'devops-linux',
    pattern: /docker|linux|devops|terraform|ansible|jenkins|gitops|argocd|prometheus|grafana|ci\/?cd|bash|shell/i,
  },
  {
    topic: 'cloud',
    pattern: /\baws\b|azure|\bgcp\b|google\s+cloud|\beks\b|\baks\b|\bgke\b|cloud/i,
  },
];

/**
 * Tự chọn chủ đề glossary theo tên khóa học / slug KodeKloud.
 * Luôn bắt đầu bằng `common-it`; nếu là khóa CKA/Kubernetes sẽ tự bật thêm `devops-linux` (Docker/Linux).
 * @param {string} [courseTitle='']
 * @returns {string[]}
 */
export function detectTopics(courseTitle = '') {
  const title = typeof courseTitle === 'string' ? courseTitle : '';
  const topics = ['common-it'];

  for (const { topic, pattern } of TOPIC_MATCHERS) {
    if (pattern.test(title)) {
      topics.push(topic);
    }
  }

  if (topics.includes('kubernetes') && !topics.includes('devops-linux')) {
    topics.push('devops-linux');
  }

  return topics;
}

/**
 * Gộp danh sách thuật ngữ; `common-it` luôn bật, chủ đề cụ thể thắng khi trùng `en` (không phân biệt hoa thường).
 * @param {string} [courseTitle='']
 * @param {string[] | null | undefined} [enabledTopics]
 */
export function buildGlossary(courseTitle = '', enabledTopics) {
  const rawTopics = Array.isArray(enabledTopics)
    ? ['common-it', ...enabledTopics]
    : detectTopics(courseTitle);

  const selected = [];
  for (const topic of rawTopics) {
    if (GLOSSARY_BUNDLES[topic] && !selected.includes(topic)) {
      selected.push(topic);
    }
  }
  if (!selected.includes('common-it')) {
    selected.unshift('common-it');
  }

  const merged = new Map();
  for (const topic of selected) {
    const bundle = GLOSSARY_BUNDLES[topic];
    for (const term of bundle.terms ?? []) {
      if (!term || typeof term.en !== 'string' || !term.en.trim()) continue;
      merged.set(term.en.trim().toLowerCase(), { ...term });
    }
  }

  return Array.from(merged.values());
}

/**
 * Tạo chuỗi phiên bản glossary ổn định dùng cho khóa cache.
 * @param {Array<{ en: string, keep: boolean, vi_note?: string, vi?: string }> | null} [terms]
 * @returns {string}
 */
export function glossaryVersion(terms = null) {
  const payload = Array.isArray(terms)
    ? terms
    : Object.keys(GLOSSARY_BUNDLES)
        .sort()
        .map((topic) => ({
          topic,
          version: GLOSSARY_BUNDLES[topic].version,
          terms: GLOSSARY_BUNDLES[topic].terms,
        }));

  const hash = fnv1aHex(JSON.stringify(payload));
  return Array.isArray(terms) ? `kk-g-${terms.length}-${hash}` : `kk-g-all-${hash}`;
}

function fnv1aHex(input) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
