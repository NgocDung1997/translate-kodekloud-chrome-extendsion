import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildGlossary, detectTopics, glossaryVersion } from '../src/glossary.js';
import { mergeSentences, parseVtt } from '../src/vtt.js';
import { findCueAtTime } from '../src/overlay.js';
import { DEFAULT_MODEL, normalizeSettings } from '../src/settings.js';
import { estimateRemainingSeconds, formatEtaVietnamese, translateCues } from '../src/translator.js';
import { handleMessage, MESSAGE_TYPES } from '../src/background.js';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));

describe('kodekloud-extension — kiểm thử lõi độc lập', () => {
  it('manifest.json đúng MV3, có webRequest, hỗ trợ app.kodekloud.com và iframe player.vimeo.com', async () => {
    const manifest = JSON.parse(await readFile(resolve(TEST_DIR, '../manifest.json'), 'utf8'));
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.name, 'KodeKloud Dịch Song Ngữ');
    assert.ok(manifest.permissions.includes('webRequest'));
    assert.ok(manifest.host_permissions.includes('https://app.kodekloud.com/*'));
    assert.ok(manifest.host_permissions.includes('https://player.vimeo.com/*'));
    assert.ok(manifest.host_permissions.includes('https://generativelanguage.googleapis.com/*'));
    assert.equal(manifest.content_scripts.length, 2);
    assert.equal(manifest.content_scripts[1].all_frames, true);
    assert.deepEqual(handleMessage({ type: MESSAGE_TYPES.PING }), { ok: true, data: 'pong' });
  });

  it('tự nhận diện chủ đề Kubernetes + DevOps cho khóa CKA và gộp thuật ngữ chuẩn', () => {
    const topics = detectTopics('cka-certification-course-certified-kubernetes-administrator');
    assert.deepEqual(topics, ['common-it', 'kubernetes', 'devops-linux']);

    const glossary = buildGlossary('CKA Kubernetes');
    assert.ok(glossary.some((t) => t.en === 'kube-apiserver' && t.keep === true));
    assert.ok(glossary.some((t) => t.en === 'Pod' && t.keep === true));
    assert.ok(glossary.some((t) => t.en === 'Docker' && t.keep === true));
    assert.match(glossaryVersion(glossary), /^kk-g-\d+-[0-9a-f]{8}$/);
  });

  it('đọc VTT, ghép câu và tìm kiếm nhị phân khớp thời gian', () => {
    const sample = [
      'WEBVTT',
      '',
      '00:00.500 --> 00:02.200',
      'In this lecture we inspect',
      '',
      '00:02.200 --> 00:04.800',
      'how kube-scheduler schedules a Pod.',
    ].join('\n');

    const sentences = mergeSentences(parseVtt(sample));
    assert.equal(sentences.length, 1);
    assert.equal(sentences[0].en, 'In this lecture we inspect how kube-scheduler schedules a Pod.');
    assert.equal(findCueAtTime(sentences, 2.5)?.id, 1);
    assert.equal(findCueAtTime(sentences, 6.0), null);
  });

  it('mặc định dùng Gemini gemini-4-hydrogen và tự chuyển dự phòng khi gặp HTTP 503', async () => {
    assert.equal(DEFAULT_MODEL, 'gemini-4-hydrogen');
    assert.equal(normalizeSettings({}).model, 'gemini-4-hydrogen');

    const modelsTried = [];
    const mockFetch = async (url) => {
      if (url.includes('/v1beta/models?pageSize=')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              models: [
                {
                  name: 'models/gemini-3.8-flash',
                  displayName: 'Gemini 3.8 Flash',
                  supportedGenerationMethods: ['generateContent'],
                },
              ],
            };
          },
        };
      }
      const m = url.match(/\/models\/([^:]+):generateContent$/)?.[1];
      modelsTried.push(m);
      if (m === 'gemini-4-hydrogen') {
        return {
          ok: false,
          status: 503,
          async json() {
            return { error: { message: 'High demand' } };
          },
        };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [
              { content: { parts: [{ text: '{"items":[{"id":1,"vi":"Pod đã chạy trên Node."}]}' }] } },
            ],
          };
        },
      };
    };

    const result = await translateCues({
      cues: [{ id: 1, en: 'The Pod is running on the Node.' }],
      apiKey: 'AIza-test',
      fetchImpl: mockFetch,
      sleepImpl: async () => {},
      maxTransientRetries: 0,
    });

    assert.deepEqual(modelsTried, ['gemini-4-hydrogen', 'gemini-3.8-flash']);
    assert.deepEqual(result, [{ id: 1, vi: 'Pod đã chạy trên Node.' }]);

    assert.equal(estimateRemainingSeconds({ completed: 0, total: 100, elapsedMs: 0, batchCount: 3 }), 47);
    assert.equal(estimateRemainingSeconds({ completed: 0, total: 100, elapsedMs: 10000, batchCount: 3 }), 37);
    assert.equal(formatEtaVietnamese(65), '~1 phút 5 giây');
  });
});
