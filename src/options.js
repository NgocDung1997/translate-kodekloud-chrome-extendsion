import {
  DEFAULT_MODEL_BY_PROVIDER,
  DISPLAY_MODES,
  GLOSSARY_TOPICS,
  PROVIDERS,
  loadSettings,
  saveSettings,
} from './settings.js';

const MODEL_OPTIONS_BY_PROVIDER = Object.freeze({
  [PROVIDERS.GEMINI]: [
    { value: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen — Nhanh, ổn định, dịch kỹ thuật mượt (Mặc định)' },
    { value: 'gemini-4-neon', label: 'gemini-4-neon — Thông minh cao hơn cho bài giảng chuyên sâu' },
    { value: 'gemini-4-carbon', label: 'gemini-4-carbon — Suy luận sâu nhất của dòng Gemini 4' },
    { value: 'gemini-3.8-flash', label: 'gemini-3.8-flash — Cân bằng tốc độ & chất lượng (Gemini 3)' },
    { value: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite — Tiết kiệm hạn mức nhất' },
  ],
  [PROVIDERS.CLAUDE]: [
    { value: 'claude-opus-5-5', label: 'claude-opus-5-5 — Chất lượng cao nhất' },
    { value: 'claude-sonnet-5-5', label: 'claude-sonnet-5-5 — Cân bằng' },
    { value: 'claude-haiku-5-5', label: 'claude-haiku-5-5 — Nhanh & tiết kiệm' },
  ],
});

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function setStatus(element, text, type = '') {
  element.textContent = text;
  element.classList.remove('status-ok', 'status-err');
  if (type === 'ok') element.classList.add('status-ok');
  if (type === 'err') element.classList.add('status-err');
}

async function initOptionsPage() {
  const providerSelect = document.getElementById('provider');
  const apiKeyLabel = document.getElementById('apiKeyLabel');
  const apiKeyHint = document.getElementById('apiKeyHint');
  const apiKeyInput = document.getElementById('apiKey');
  const toggleKeyBtn = document.getElementById('toggleKeyBtn');
  const testKeyBtn = document.getElementById('testKeyBtn');
  const testKeyStatus = document.getElementById('testKeyStatus');
  const modelSelect = document.getElementById('model');
  const loadModelsBtn = document.getElementById('loadModelsBtn');
  const loadModelsStatus = document.getElementById('loadModelsStatus');
  const displayModeSelect = document.getElementById('displayMode');
  const fontSizeInput = document.getElementById('fontSize');
  const fontSizeValue = document.getElementById('fontSizeValue');
  const bottomOffsetInput = document.getElementById('bottomOffset');
  const bottomOffsetValue = document.getElementById('bottomOffsetValue');
  const previewEn = document.getElementById('previewEn');
  const previewVi = document.getElementById('previewVi');
  const glossaryAutoDetectInput = document.getElementById('glossaryAutoDetect');
  const topicsContainer = document.getElementById('topicsContainer');
  const cacheStatsEl = document.getElementById('cacheStats');
  const refreshCacheBtn = document.getElementById('refreshCacheBtn');
  const clearCacheBtn = document.getElementById('clearCacheBtn');
  const cacheStatus = document.getElementById('cacheStatus');
  const saveBtn = document.getElementById('saveBtn');
  const saveStatus = document.getElementById('saveStatus');

  const keyDrafts = { [PROVIDERS.GEMINI]: '', [PROVIDERS.CLAUDE]: '' };
  let activeProvider = PROVIDERS.GEMINI;
  let fetchedGeminiOptions = null;

  const populateModels = (options, selectedModel, fallbackModel) => {
    const list = [...options];
    if (selectedModel && !list.some((o) => o.value === selectedModel)) {
      list.unshift({ value: selectedModel, label: `${selectedModel} (đã lưu)` });
    }
    modelSelect.innerHTML = '';
    for (const opt of list) {
      const el = document.createElement('option');
      el.value = opt.value;
      el.textContent = opt.label;
      modelSelect.append(el);
    }
    modelSelect.value = list.some((o) => o.value === selectedModel)
      ? selectedModel
      : list[0]?.value ?? fallbackModel;
  };

  const renderProviderFields = (provider, selectedModel) => {
    const isClaude = provider === PROVIDERS.CLAUDE;
    apiKeyLabel.textContent = isClaude ? 'Anthropic API Key' : 'Gemini API Key';
    apiKeyInput.placeholder = isClaude ? 'sk-ant-...' : 'AIza...';
    apiKeyInput.value = keyDrafts[provider] ?? '';
    apiKeyHint.textContent = isClaude
      ? 'Lấy API key tại console.anthropic.com.'
      : 'Lấy key miễn phí tại Google AI Studio: aistudio.google.com/apikey.';
    loadModelsBtn.style.display = isClaude ? 'none' : 'inline-block';
    setStatus(loadModelsStatus, '');

    const options =
      !isClaude && Array.isArray(fetchedGeminiOptions) && fetchedGeminiOptions.length > 0
        ? fetchedGeminiOptions
        : MODEL_OPTIONS_BY_PROVIDER[provider];
    populateModels(options, selectedModel, DEFAULT_MODEL_BY_PROVIDER[provider]);
  };

  const fetchLiveGeminiModels = async () => {
    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) {
      setStatus(loadModelsStatus, 'Vui lòng nhập Gemini API key trước.', 'err');
      return;
    }
    loadModelsBtn.disabled = true;
    setStatus(loadModelsStatus, 'Đang tải danh sách model từ Google…');
    try {
      const res = await chrome.runtime.sendMessage({ type: 'LIST_GEMINI_MODELS', apiKey });
      if (res?.ok && Array.isArray(res.data?.models) && res.data.models.length > 0) {
        fetchedGeminiOptions = res.data.models.map((m) => ({
          value: m.id,
          label: m.displayName && m.displayName !== m.id ? `${m.id} — ${m.displayName}` : m.id,
        }));
        const current = modelSelect.value;
        populateModels(
          fetchedGeminiOptions,
          fetchedGeminiOptions.some((o) => o.value === current) ? current : fetchedGeminiOptions[0].value,
          fetchedGeminiOptions[0].value,
        );
        setStatus(loadModelsStatus, `Đã tải ${fetchedGeminiOptions.length} model Gemini khả dụng.`, 'ok');
      } else {
        setStatus(loadModelsStatus, res?.error ?? 'Không tải được danh sách model.', 'err');
      }
    } finally {
      loadModelsBtn.disabled = false;
    }
  };

  const renderTopicCheckboxes = (enabledTopics, autoDetect) => {
    topicsContainer.innerHTML = '';
    for (const topic of GLOSSARY_TOPICS) {
      const label = document.createElement('label');
      label.className = 'checkbox-item';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.value = topic.id;
      box.checked = topic.alwaysOn || enabledTopics.includes(topic.id);
      box.disabled = topic.alwaysOn || autoDetect;
      const span = document.createElement('span');
      span.textContent = topic.label;
      label.append(box, span);
      topicsContainer.append(label);
    }
  };

  const updatePreview = () => {
    const size = Number(fontSizeInput.value);
    const offset = Number(bottomOffsetInput.value);
    const mode = displayModeSelect.value;
    fontSizeValue.textContent = `${size}px`;
    bottomOffsetValue.textContent = `${offset}px`;
    previewVi.style.fontSize = `${size}px`;
    previewEn.style.fontSize = `${Math.max(12, Math.round(size * 0.72))}px`;
    previewEn.style.display = mode === DISPLAY_MODES.BILINGUAL ? 'block' : 'none';
    previewVi.style.display = mode === DISPLAY_MODES.OFF ? 'none' : 'block';
  };

  const collectForm = () => {
    keyDrafts[activeProvider] = apiKeyInput.value.trim();
    const selectedTopics = Array.from(topicsContainer.querySelectorAll('input:checked')).map((el) => el.value);
    return {
      provider: activeProvider,
      geminiApiKey: keyDrafts[PROVIDERS.GEMINI],
      claudeApiKey: keyDrafts[PROVIDERS.CLAUDE],
      model: modelSelect.value,
      displayMode: displayModeSelect.value,
      fontSize: Number(fontSizeInput.value),
      bottomOffset: Number(bottomOffsetInput.value),
      glossaryAutoDetect: glossaryAutoDetectInput.checked,
      enabledTopics: selectedTopics,
    };
  };

  const persist = async (silent = false) => {
    await saveSettings(collectForm());
    if (!silent) setStatus(saveStatus, 'Đã lưu cài đặt.', 'ok');
  };

  const refreshCacheStats = async () => {
    cacheStatsEl.textContent = 'Đang kiểm tra dung lượng cache…';
    try {
      const res = await chrome.runtime.sendMessage({ type: 'GET_CACHE_STATS' });
      cacheStatsEl.textContent = res?.ok
        ? `Đang lưu ${res.data.count} bài dịch (${formatBytes(res.data.bytes)}).`
        : res?.error ?? 'Không đọc được dung lượng cache.';
    } catch {
      cacheStatsEl.textContent = 'Không kết nối được service worker.';
    }
  };

  const settings = await loadSettings();
  activeProvider = settings.provider;
  keyDrafts[PROVIDERS.GEMINI] = settings.geminiApiKey;
  keyDrafts[PROVIDERS.CLAUDE] = settings.claudeApiKey;
  providerSelect.value = activeProvider;
  renderProviderFields(activeProvider, settings.model);
  displayModeSelect.value = settings.displayMode;
  fontSizeInput.value = String(settings.fontSize);
  bottomOffsetInput.value = String(settings.bottomOffset);
  glossaryAutoDetectInput.checked = settings.glossaryAutoDetect;
  renderTopicCheckboxes(settings.enabledTopics, settings.glossaryAutoDetect);
  updatePreview();
  await refreshCacheStats();

  providerSelect.addEventListener('change', () => {
    keyDrafts[activeProvider] = apiKeyInput.value.trim();
    activeProvider = providerSelect.value;
    setStatus(testKeyStatus, '');
    renderProviderFields(activeProvider, DEFAULT_MODEL_BY_PROVIDER[activeProvider]);
  });

  apiKeyInput.addEventListener('input', () => {
    keyDrafts[activeProvider] = apiKeyInput.value.trim();
  });

  toggleKeyBtn.addEventListener('click', () => {
    const isPwd = apiKeyInput.type === 'password';
    apiKeyInput.type = isPwd ? 'text' : 'password';
    toggleKeyBtn.textContent = isPwd ? 'Ẩn' : 'Hiện';
  });

  loadModelsBtn.addEventListener('click', () => void fetchLiveGeminiModels());

  testKeyBtn.addEventListener('click', async () => {
    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) {
      setStatus(testKeyStatus, 'Vui lòng nhập API key trước khi kiểm tra.', 'err');
      return;
    }
    const providerName = activeProvider === PROVIDERS.CLAUDE ? 'Claude' : 'Gemini';
    testKeyBtn.disabled = true;
    setStatus(testKeyStatus, `Đang gửi yêu cầu kiểm tra tới ${providerName}…`);
    try {
      const res = await chrome.runtime.sendMessage({
        type: 'TEST_API_KEY',
        provider: activeProvider,
        apiKey,
        model: modelSelect.value,
      });
      if (res?.ok) {
        setStatus(testKeyStatus, `Kết nối thành công tới ${providerName} (${res.data.model})!`, 'ok');
      } else {
        setStatus(testKeyStatus, res?.error ?? 'Kiểm tra API key thất bại.', 'err');
        if (activeProvider === PROVIDERS.GEMINI && String(res?.error).includes('404')) {
          await fetchLiveGeminiModels();
        }
      }
    } finally {
      testKeyBtn.disabled = false;
    }
  });

  const handleVisual = () => {
    updatePreview();
    void persist(true);
  };
  displayModeSelect.addEventListener('change', handleVisual);
  fontSizeInput.addEventListener('input', handleVisual);
  bottomOffsetInput.addEventListener('input', handleVisual);

  glossaryAutoDetectInput.addEventListener('change', () => {
    const auto = glossaryAutoDetectInput.checked;
    for (const box of topicsContainer.querySelectorAll('input[type="checkbox"]')) {
      box.disabled = box.value === 'common-it' || auto;
    }
  });

  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    try {
      await persist(false);
    } finally {
      saveBtn.disabled = false;
    }
  });

  refreshCacheBtn.addEventListener('click', () => {
    setStatus(cacheStatus, '');
    void refreshCacheStats();
  });

  clearCacheBtn.addEventListener('click', async () => {
    if (!window.confirm('Bạn có chắc muốn xóa toàn bộ bản dịch đã lưu trong cache không?')) return;
    clearCacheBtn.disabled = true;
    try {
      const res = await chrome.runtime.sendMessage({ type: 'CLEAR_CACHE' });
      if (res?.ok) {
        setStatus(cacheStatus, 'Đã xóa toàn bộ cache bản dịch.', 'ok');
        await refreshCacheStats();
      } else {
        setStatus(cacheStatus, res?.error ?? 'Không xóa được cache.', 'err');
      }
    } finally {
      clearCacheBtn.disabled = false;
    }
  });
}

if (typeof document !== 'undefined' && typeof chrome !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => void initOptionsPage());
}
