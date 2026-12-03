export const TRANSLATION_OUTPUT_SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          vi: { type: 'string' },
        },
        required: ['id', 'vi'],
        additionalProperties: false,
      },
    },
  },
  required: ['items'],
  additionalProperties: false,
});

export const GEMINI_TRANSLATION_SCHEMA = Object.freeze({
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'INTEGER' },
          vi: { type: 'STRING' },
        },
        required: ['id', 'vi'],
      },
    },
  },
  required: ['items'],
});

export function formatGlossaryForPrompt(glossary = []) {
  if (!Array.isArray(glossary) || glossary.length === 0) {
    return '(Không có bảng thuật ngữ riêng.)';
  }

  return glossary
    .map((term) => {
      if (term.keep) {
        return term.vi_note
          ? `- ${term.en} => GIỮ NGUYÊN (lần đầu xuất hiện thêm giải thích ngắn: (${term.vi_note}))`
          : `- ${term.en} => GIỮ NGUYÊN`;
      }
      return `- ${term.en} => dịch là "${term.vi ?? term.en}"`;
    })
    .join('\n');
}

export function buildSystemPrompt(glossary = []) {
  return [
    'Bạn là chuyên gia dịch phụ đề bài giảng kỹ thuật cho người Việt học DevOps, Kubernetes, Linux và Cloud trên KodeKloud.',
    '',
    'Quy tắc dịch bắt buộc:',
    '1. Với các thuật ngữ ghi "GIỮ NGUYÊN" trong bảng thuật ngữ bên dưới: giữ nguyên từ tiếng Anh trong bản dịch. Lần đầu thuật ngữ xuất hiện trong bài (nếu có giải thích), thêm giải thích ngắn trong ngoặc đơn ngay sau từ đó; các lần sau chỉ giữ nguyên tiếng Anh.',
    '2. Với các thuật ngữ ghi "dịch là ...": luôn dịch đúng theo từ tiếng Việt đã chỉ định.',
    '3. Giữ nguyên tên lệnh CLI, tham số, cờ lệnh, đường dẫn file, khóa YAML và tên thành phần hệ thống (ví dụ: kubectl apply -f, /etc/kubernetes/manifests, kube-apiserver, etcd, Pod, Deployment).',
    '4. Dịch tự nhiên, mạch lạc, xưng hô như giảng viên nói với học viên, câu ngắn gọn dễ đọc kịp trên phụ đề video.',
    '5. Trả về JSON đúng schema { "items": [{ "id": <số>, "vi": "<bản dịch>" }] }. Phải trả về ĐẦY ĐỦ từng `id`, KHÔNG gộp câu, KHÔNG bỏ sót câu.',
    '',
    'Bảng thuật ngữ áp dụng:',
    formatGlossaryForPrompt(glossary),
  ].join('\n');
}

export function buildUserPrompt({ courseTitle = '', lessonTitle = '', cues, contextCues = [] }) {
  const sections = [];

  if (courseTitle || lessonTitle) {
    sections.push(
      `Ngữ cảnh bài giảng KodeKloud:\n- Khóa học: ${courseTitle || '(không rõ)'}\n- Bài học: ${lessonTitle || '(không rõ)'}`,
    );
  }

  if (Array.isArray(contextCues) && contextCues.length > 0) {
    const contextPayload = contextCues.map((c) => ({ id: c.id, en: c.en }));
    sections.push(
      'Các câu ngay trước đó (CHỈ dùng để hiểu ngữ cảnh mạch bài, KHÔNG đưa vào mảng `items` trả về):\n' +
        JSON.stringify(contextPayload, null, 2),
    );
  }

  const targetPayload = cues.map((c) => ({ id: c.id, en: c.en }));
  sections.push(
    'Dịch chính xác các câu sau sang tiếng Việt và trả về đủ mọi `id`:\n' +
      JSON.stringify(targetPayload, null, 2),
  );

  return sections.join('\n\n');
}
