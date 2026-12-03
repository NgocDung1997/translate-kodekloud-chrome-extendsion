(() => {
  // src/settings.js
  var PROVIDERS = Object.freeze({
    GEMINI: "gemini",
    CLAUDE: "claude"
  });
  var DEFAULT_PROVIDER = PROVIDERS.GEMINI;
  var GEMINI_MODELS = Object.freeze([
    "gemini-4-hydrogen",
    "gemini-4-neon",
    "gemini-4-carbon",
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite"
  ]);
  var DEPRECATED_GEMINI_MODEL_MAP = Object.freeze({
    "gemini-2.5-pro": "gemini-4-hydrogen",
    "gemini-2.5-flash": "gemini-4-hydrogen",
    "gemini-2.5-flash-lite": "gemini-3.5-flash-lite"
  });
  var CLAUDE_MODELS = Object.freeze([
    "claude-opus-5-5",
    "claude-sonnet-5-5",
    "claude-haiku-5-5"
  ]);
  var DEFAULT_MODEL_BY_PROVIDER = Object.freeze({
    [PROVIDERS.GEMINI]: "gemini-4-hydrogen",
    [PROVIDERS.CLAUDE]: "claude-opus-5-5"
  });
  var DEFAULT_MODEL = DEFAULT_MODEL_BY_PROVIDER[DEFAULT_PROVIDER];
  var GLOSSARY_TOPICS = Object.freeze([
    { id: "common-it", label: "IT chung (lu\xF4n b\u1EADt)", alwaysOn: true },
    { id: "kubernetes", label: "Kubernetes / CKA / CKAD / CKS / Helm", alwaysOn: false },
    { id: "devops-linux", label: "DevOps / Docker / Linux / Terraform / Ansible", alwaysOn: false },
    { id: "cloud", label: "Cloud (AWS, EKS, AKS, GKE, IAM, VPC)", alwaysOn: false }
  ]);
  var SETTINGS_STORAGE_KEY = "kodekloudViSettings";
  var DISPLAY_MODES = Object.freeze({
    BILINGUAL: "bilingual",
    VI: "vi",
    OFF: "off"
  });
  var DISPLAY_MODE_ORDER = Object.freeze([
    DISPLAY_MODES.BILINGUAL,
    DISPLAY_MODES.VI,
    DISPLAY_MODES.OFF
  ]);
  var DISPLAY_MODE_LABELS = Object.freeze({
    [DISPLAY_MODES.BILINGUAL]: "Song ng\u1EEF (EN + VI)",
    [DISPLAY_MODES.VI]: "Ch\u1EC9 ti\u1EBFng Vi\u1EC7t",
    [DISPLAY_MODES.OFF]: "T\u1EAFt ph\u1EE5 \u0111\u1EC1"
  });
  var VALID_TOPICS = new Set(GLOSSARY_TOPICS.map((t) => t.id));
  var VALID_PROVIDERS = new Set(Object.values(PROVIDERS));
  var GEMINI_MODEL_ID_RE = /^gemini-[a-z0-9._-]+$/i;
  var DEFAULT_SETTINGS = Object.freeze({
    provider: DEFAULT_PROVIDER,
    geminiApiKey: "",
    claudeApiKey: "",
    model: DEFAULT_MODEL,
    displayMode: DISPLAY_MODES.BILINGUAL,
    fontSize: 22,
    bottomOffset: 64,
    glossaryAutoDetect: true,
    enabledTopics: ["common-it", "kubernetes", "devops-linux", "cloud"]
  });
  function normalizeModelForProvider(provider, rawModel) {
    const candidate = typeof rawModel === "string" ? rawModel.trim().replace(/^models\//, "") : "";
    if (provider === PROVIDERS.CLAUDE) {
      return CLAUDE_MODELS.includes(candidate) ? candidate : DEFAULT_MODEL_BY_PROVIDER[PROVIDERS.CLAUDE];
    }
    if (DEPRECATED_GEMINI_MODEL_MAP[candidate]) {
      return DEPRECATED_GEMINI_MODEL_MAP[candidate];
    }
    if (GEMINI_MODEL_ID_RE.test(candidate)) {
      return candidate;
    }
    return DEFAULT_MODEL_BY_PROVIDER[PROVIDERS.GEMINI];
  }
  function normalizeSettings(raw) {
    const input = raw && typeof raw === "object" ? raw : {};
    const provider = VALID_PROVIDERS.has(input.provider) ? input.provider : DEFAULT_SETTINGS.provider;
    const geminiApiKey = typeof input.geminiApiKey === "string" ? input.geminiApiKey.trim() : "";
    const claudeApiKey = typeof input.claudeApiKey === "string" ? input.claudeApiKey.trim() : "";
    const model = normalizeModelForProvider(provider, input.model);
    const displayMode = DISPLAY_MODE_ORDER.includes(input.displayMode) ? input.displayMode : DEFAULT_SETTINGS.displayMode;
    const fontSizeRaw = Number(input.fontSize);
    const fontSize = Number.isFinite(fontSizeRaw) ? Math.min(36, Math.max(14, Math.round(fontSizeRaw))) : DEFAULT_SETTINGS.fontSize;
    const bottomOffsetRaw = Number(input.bottomOffset);
    const bottomOffset = Number.isFinite(bottomOffsetRaw) ? Math.min(220, Math.max(20, Math.round(bottomOffsetRaw))) : DEFAULT_SETTINGS.bottomOffset;
    const glossaryAutoDetect = typeof input.glossaryAutoDetect === "boolean" ? input.glossaryAutoDetect : DEFAULT_SETTINGS.glossaryAutoDetect;
    let enabledTopics = [...DEFAULT_SETTINGS.enabledTopics];
    if (Array.isArray(input.enabledTopics)) {
      const filtered = input.enabledTopics.filter((t) => typeof t === "string" && VALID_TOPICS.has(t));
      if (!filtered.includes("common-it")) {
        filtered.unshift("common-it");
      }
      enabledTopics = Array.from(new Set(filtered));
    }
    return {
      provider,
      geminiApiKey,
      claudeApiKey,
      model,
      displayMode,
      fontSize,
      bottomOffset,
      glossaryAutoDetect,
      enabledTopics
    };
  }
  async function loadSettings(storage = globalThis.chrome?.storage?.local) {
    if (!storage) return normalizeSettings(DEFAULT_SETTINGS);
    const result = await storage.get(SETTINGS_STORAGE_KEY);
    return normalizeSettings(result?.[SETTINGS_STORAGE_KEY]);
  }
  async function saveSettings(partial, storage = globalThis.chrome?.storage?.local) {
    const current = await loadSettings(storage);
    const next = normalizeSettings({ ...current, ...partial });
    if (storage) {
      await storage.set({ [SETTINGS_STORAGE_KEY]: next });
    }
    return next;
  }

  // src/options.js
  var MODEL_OPTIONS_BY_PROVIDER = Object.freeze({
    [PROVIDERS.GEMINI]: [
      { value: "gemini-4-hydrogen", label: "gemini-4-hydrogen \u2014 Nhanh, \u1ED5n \u0111\u1ECBnh, d\u1ECBch k\u1EF9 thu\u1EADt m\u01B0\u1EE3t (M\u1EB7c \u0111\u1ECBnh)" },
      { value: "gemini-4-neon", label: "gemini-4-neon \u2014 Th\xF4ng minh cao h\u01A1n cho b\xE0i gi\u1EA3ng chuy\xEAn s\xE2u" },
      { value: "gemini-4-carbon", label: "gemini-4-carbon \u2014 Suy lu\u1EADn s\xE2u nh\u1EA5t c\u1EE7a d\xF2ng Gemini 4" },
      { value: "gemini-3.8-flash", label: "gemini-3.8-flash \u2014 C\xE2n b\u1EB1ng t\u1ED1c \u0111\u1ED9 & ch\u1EA5t l\u01B0\u1EE3ng (Gemini 3)" },
      { value: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite \u2014 Ti\u1EBFt ki\u1EC7m h\u1EA1n m\u1EE9c nh\u1EA5t" }
    ],
    [PROVIDERS.CLAUDE]: [
      { value: "claude-opus-5-5", label: "claude-opus-5-5 \u2014 Ch\u1EA5t l\u01B0\u1EE3ng cao nh\u1EA5t" },
      { value: "claude-sonnet-5-5", label: "claude-sonnet-5-5 \u2014 C\xE2n b\u1EB1ng" },
      { value: "claude-haiku-5-5", label: "claude-haiku-5-5 \u2014 Nhanh & ti\u1EBFt ki\u1EC7m" }
    ]
  });
  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  function setStatus(element, text, type = "") {
    element.textContent = text;
    element.classList.remove("status-ok", "status-err");
    if (type === "ok") element.classList.add("status-ok");
    if (type === "err") element.classList.add("status-err");
  }
  async function initOptionsPage() {
    const providerSelect = document.getElementById("provider");
    const apiKeyLabel = document.getElementById("apiKeyLabel");
    const apiKeyHint = document.getElementById("apiKeyHint");
    const apiKeyInput = document.getElementById("apiKey");
    const toggleKeyBtn = document.getElementById("toggleKeyBtn");
    const testKeyBtn = document.getElementById("testKeyBtn");
    const testKeyStatus = document.getElementById("testKeyStatus");
    const modelSelect = document.getElementById("model");
    const loadModelsBtn = document.getElementById("loadModelsBtn");
    const loadModelsStatus = document.getElementById("loadModelsStatus");
    const displayModeSelect = document.getElementById("displayMode");
    const fontSizeInput = document.getElementById("fontSize");
    const fontSizeValue = document.getElementById("fontSizeValue");
    const bottomOffsetInput = document.getElementById("bottomOffset");
    const bottomOffsetValue = document.getElementById("bottomOffsetValue");
    const previewEn = document.getElementById("previewEn");
    const previewVi = document.getElementById("previewVi");
    const glossaryAutoDetectInput = document.getElementById("glossaryAutoDetect");
    const topicsContainer = document.getElementById("topicsContainer");
    const cacheStatsEl = document.getElementById("cacheStats");
    const refreshCacheBtn = document.getElementById("refreshCacheBtn");
    const clearCacheBtn = document.getElementById("clearCacheBtn");
    const cacheStatus = document.getElementById("cacheStatus");
    const saveBtn = document.getElementById("saveBtn");
    const saveStatus = document.getElementById("saveStatus");
    const keyDrafts = { [PROVIDERS.GEMINI]: "", [PROVIDERS.CLAUDE]: "" };
    let activeProvider = PROVIDERS.GEMINI;
    let fetchedGeminiOptions = null;
    const populateModels = (options, selectedModel, fallbackModel) => {
      const list = [...options];
      if (selectedModel && !list.some((o) => o.value === selectedModel)) {
        list.unshift({ value: selectedModel, label: `${selectedModel} (\u0111\xE3 l\u01B0u)` });
      }
      modelSelect.innerHTML = "";
      for (const opt of list) {
        const el = document.createElement("option");
        el.value = opt.value;
        el.textContent = opt.label;
        modelSelect.append(el);
      }
      modelSelect.value = list.some((o) => o.value === selectedModel) ? selectedModel : list[0]?.value ?? fallbackModel;
    };
    const renderProviderFields = (provider, selectedModel) => {
      const isClaude = provider === PROVIDERS.CLAUDE;
      apiKeyLabel.textContent = isClaude ? "Anthropic API Key" : "Gemini API Key";
      apiKeyInput.placeholder = isClaude ? "sk-ant-..." : "AIza...";
      apiKeyInput.value = keyDrafts[provider] ?? "";
      apiKeyHint.textContent = isClaude ? "L\u1EA5y API key t\u1EA1i console.anthropic.com." : "L\u1EA5y key mi\u1EC5n ph\xED t\u1EA1i Google AI Studio: aistudio.google.com/apikey.";
      loadModelsBtn.style.display = isClaude ? "none" : "inline-block";
      setStatus(loadModelsStatus, "");
      const options = !isClaude && Array.isArray(fetchedGeminiOptions) && fetchedGeminiOptions.length > 0 ? fetchedGeminiOptions : MODEL_OPTIONS_BY_PROVIDER[provider];
      populateModels(options, selectedModel, DEFAULT_MODEL_BY_PROVIDER[provider]);
    };
    const fetchLiveGeminiModels = async () => {
      const apiKey = apiKeyInput.value.trim();
      if (!apiKey) {
        setStatus(loadModelsStatus, "Vui l\xF2ng nh\u1EADp Gemini API key tr\u01B0\u1EDBc.", "err");
        return;
      }
      loadModelsBtn.disabled = true;
      setStatus(loadModelsStatus, "\u0110ang t\u1EA3i danh s\xE1ch model t\u1EEB Google\u2026");
      try {
        const res = await chrome.runtime.sendMessage({ type: "LIST_GEMINI_MODELS", apiKey });
        if (res?.ok && Array.isArray(res.data?.models) && res.data.models.length > 0) {
          fetchedGeminiOptions = res.data.models.map((m) => ({
            value: m.id,
            label: m.displayName && m.displayName !== m.id ? `${m.id} \u2014 ${m.displayName}` : m.id
          }));
          const current = modelSelect.value;
          populateModels(
            fetchedGeminiOptions,
            fetchedGeminiOptions.some((o) => o.value === current) ? current : fetchedGeminiOptions[0].value,
            fetchedGeminiOptions[0].value
          );
          setStatus(loadModelsStatus, `\u0110\xE3 t\u1EA3i ${fetchedGeminiOptions.length} model Gemini kh\u1EA3 d\u1EE5ng.`, "ok");
        } else {
          setStatus(loadModelsStatus, res?.error ?? "Kh\xF4ng t\u1EA3i \u0111\u01B0\u1EE3c danh s\xE1ch model.", "err");
        }
      } finally {
        loadModelsBtn.disabled = false;
      }
    };
    const renderTopicCheckboxes = (enabledTopics, autoDetect) => {
      topicsContainer.innerHTML = "";
      for (const topic of GLOSSARY_TOPICS) {
        const label = document.createElement("label");
        label.className = "checkbox-item";
        const box = document.createElement("input");
        box.type = "checkbox";
        box.value = topic.id;
        box.checked = topic.alwaysOn || enabledTopics.includes(topic.id);
        box.disabled = topic.alwaysOn || autoDetect;
        const span = document.createElement("span");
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
      previewEn.style.display = mode === DISPLAY_MODES.BILINGUAL ? "block" : "none";
      previewVi.style.display = mode === DISPLAY_MODES.OFF ? "none" : "block";
    };
    const collectForm = () => {
      keyDrafts[activeProvider] = apiKeyInput.value.trim();
      const selectedTopics = Array.from(topicsContainer.querySelectorAll("input:checked")).map((el) => el.value);
      return {
        provider: activeProvider,
        geminiApiKey: keyDrafts[PROVIDERS.GEMINI],
        claudeApiKey: keyDrafts[PROVIDERS.CLAUDE],
        model: modelSelect.value,
        displayMode: displayModeSelect.value,
        fontSize: Number(fontSizeInput.value),
        bottomOffset: Number(bottomOffsetInput.value),
        glossaryAutoDetect: glossaryAutoDetectInput.checked,
        enabledTopics: selectedTopics
      };
    };
    const persist = async (silent = false) => {
      await saveSettings(collectForm());
      if (!silent) setStatus(saveStatus, "\u0110\xE3 l\u01B0u c\xE0i \u0111\u1EB7t.", "ok");
    };
    const refreshCacheStats = async () => {
      cacheStatsEl.textContent = "\u0110ang ki\u1EC3m tra dung l\u01B0\u1EE3ng cache\u2026";
      try {
        const res = await chrome.runtime.sendMessage({ type: "GET_CACHE_STATS" });
        cacheStatsEl.textContent = res?.ok ? `\u0110ang l\u01B0u ${res.data.count} b\xE0i d\u1ECBch (${formatBytes(res.data.bytes)}).` : res?.error ?? "Kh\xF4ng \u0111\u1ECDc \u0111\u01B0\u1EE3c dung l\u01B0\u1EE3ng cache.";
      } catch {
        cacheStatsEl.textContent = "Kh\xF4ng k\u1EBFt n\u1ED1i \u0111\u01B0\u1EE3c service worker.";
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
    providerSelect.addEventListener("change", () => {
      keyDrafts[activeProvider] = apiKeyInput.value.trim();
      activeProvider = providerSelect.value;
      setStatus(testKeyStatus, "");
      renderProviderFields(activeProvider, DEFAULT_MODEL_BY_PROVIDER[activeProvider]);
    });
    apiKeyInput.addEventListener("input", () => {
      keyDrafts[activeProvider] = apiKeyInput.value.trim();
    });
    toggleKeyBtn.addEventListener("click", () => {
      const isPwd = apiKeyInput.type === "password";
      apiKeyInput.type = isPwd ? "text" : "password";
      toggleKeyBtn.textContent = isPwd ? "\u1EA8n" : "Hi\u1EC7n";
    });
    loadModelsBtn.addEventListener("click", () => void fetchLiveGeminiModels());
    testKeyBtn.addEventListener("click", async () => {
      const apiKey = apiKeyInput.value.trim();
      if (!apiKey) {
        setStatus(testKeyStatus, "Vui l\xF2ng nh\u1EADp API key tr\u01B0\u1EDBc khi ki\u1EC3m tra.", "err");
        return;
      }
      const providerName = activeProvider === PROVIDERS.CLAUDE ? "Claude" : "Gemini";
      testKeyBtn.disabled = true;
      setStatus(testKeyStatus, `\u0110ang g\u1EEDi y\xEAu c\u1EA7u ki\u1EC3m tra t\u1EDBi ${providerName}\u2026`);
      try {
        const res = await chrome.runtime.sendMessage({
          type: "TEST_API_KEY",
          provider: activeProvider,
          apiKey,
          model: modelSelect.value
        });
        if (res?.ok) {
          setStatus(testKeyStatus, `K\u1EBFt n\u1ED1i th\xE0nh c\xF4ng t\u1EDBi ${providerName} (${res.data.model})!`, "ok");
        } else {
          setStatus(testKeyStatus, res?.error ?? "Ki\u1EC3m tra API key th\u1EA5t b\u1EA1i.", "err");
          if (activeProvider === PROVIDERS.GEMINI && String(res?.error).includes("404")) {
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
    displayModeSelect.addEventListener("change", handleVisual);
    fontSizeInput.addEventListener("input", handleVisual);
    bottomOffsetInput.addEventListener("input", handleVisual);
    glossaryAutoDetectInput.addEventListener("change", () => {
      const auto = glossaryAutoDetectInput.checked;
      for (const box of topicsContainer.querySelectorAll('input[type="checkbox"]')) {
        box.disabled = box.value === "common-it" || auto;
      }
    });
    saveBtn.addEventListener("click", async () => {
      saveBtn.disabled = true;
      try {
        await persist(false);
      } finally {
        saveBtn.disabled = false;
      }
    });
    refreshCacheBtn.addEventListener("click", () => {
      setStatus(cacheStatus, "");
      void refreshCacheStats();
    });
    clearCacheBtn.addEventListener("click", async () => {
      if (!window.confirm("B\u1EA1n c\xF3 ch\u1EAFc mu\u1ED1n x\xF3a to\xE0n b\u1ED9 b\u1EA3n d\u1ECBch \u0111\xE3 l\u01B0u trong cache kh\xF4ng?")) return;
      clearCacheBtn.disabled = true;
      try {
        const res = await chrome.runtime.sendMessage({ type: "CLEAR_CACHE" });
        if (res?.ok) {
          setStatus(cacheStatus, "\u0110\xE3 x\xF3a to\xE0n b\u1ED9 cache b\u1EA3n d\u1ECBch.", "ok");
          await refreshCacheStats();
        } else {
          setStatus(cacheStatus, res?.error ?? "Kh\xF4ng x\xF3a \u0111\u01B0\u1EE3c cache.", "err");
        }
      } finally {
        clearCacheBtn.disabled = false;
      }
    });
  }
  if (typeof document !== "undefined" && typeof chrome !== "undefined") {
    document.addEventListener("DOMContentLoaded", () => void initOptionsPage());
  }
})();
//# sourceMappingURL=options.js.map
