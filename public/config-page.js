// 模型配置独立页面：展示并保存大模型 / 图片 / 配音配置，测试大模型连通性
(function () {
  const q = (s) => document.querySelector(s);

  const SECTIONS = {
    llm: {
      provider: "#cfgLlmProvider",
      model: "#cfgLlmModel",
      baseUrl: "#cfgLlmBaseUrl",
      key: "#cfgLlmKey",
      hint: "#cfgLlmKeyHint",
      badge: "#llmBadge",
      ovModel: "#ovLlmModel",
      ovSub: "#ovLlmSub",
      ovDot: "#ovLlmDot",
      subText: (cfg) =>
        `${providerLabel(cfg.provider)} · ${cfg.hasApiKey ? "Key 已配置" : "未配置 Key"}`,
    },
    image: {
      model: "#cfgImageModel",
      baseUrl: "#cfgImageBaseUrl",
      key: "#cfgImageKey",
      hint: "#cfgImageKeyHint",
      badge: "#imageBadge",
      ovModel: "#ovImageModel",
      ovSub: "#ovImageSub",
      ovDot: "#ovImageDot",
      subText: (cfg) =>
        `图片接口 · ${cfg.hasApiKey ? "Key 已配置" : "未配置 Key"}`,
    },
    breeze: {
      model: "#cfgBreezeModel",
      voiceId: "#cfgBreezeVoiceId",
      baseUrl: "#cfgBreezeBaseUrl",
      key: "#cfgBreezeKey",
      hint: "#cfgBreezeKeyHint",
      badge: "#breezeBadge",
      ovModel: "#ovBreezeModel",
      ovSub: "#ovBreezeSub",
      ovDot: "#ovBreezeDot",
      subText: (cfg) =>
        `音色 ${cfg.voiceId || "—"} · ${cfg.hasApiKey ? "Key 已配置" : "未配置 Key"}`,
    },
  };

  let providers = [];

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      ...opts,
      headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `请求失败 HTTP ${res.status}`);
    return data;
  }

  function providerLabel(id) {
    const p = providers.find((x) => x.id === id);
    return p ? p.label : id;
  }

  function setMsg(sel, text, kind) {
    const el = q(sel);
    el.textContent = text;
    el.classList.toggle("ok", kind === "ok");
    el.classList.toggle("err", kind === "err");
  }

  function renderProviders(list) {
    providers = list || [];
    const sel = q("#cfgLlmProvider");
    sel.innerHTML = "";
    for (const p of providers) {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = p.label;
      sel.appendChild(opt);
    }
  }

  function syncProviderPlaceholders() {
    const sel = q("#cfgLlmProvider");
    const p = providers.find((x) => x.id === sel.value) || providers[0];
    if (!p) return;
    q("#cfgLlmBaseUrl").placeholder = p.baseUrlPlaceholder || "";
    q("#cfgLlmModel").placeholder = p.modelPlaceholder || "";
  }

  function fillSection(name, cfg) {
    const s = SECTIONS[name];
    if (!cfg) return;
    if (s.provider) q(s.provider).value = cfg.provider || "";
    q(s.model).value = cfg.model || "";
    q(s.baseUrl).value = cfg.baseUrl || "";
    if (s.voiceId) q(s.voiceId).value = cfg.voiceId || "";
    if (s.provider) syncProviderPlaceholders();

    const keyInput = q(s.key);
    keyInput.value = "";
    keyInput.type = "password";
    const toggle = document.querySelector(
      `.key-toggle[data-key-target="${keyInput.id}"]`,
    );
    if (toggle) {
      toggle.textContent = "显示";
      toggle.setAttribute("aria-pressed", "false");
    }

    const hint = q(s.hint);
    const badge = q(s.badge);
    if (cfg.hasApiKey) {
      keyInput.placeholder = `已保存 ${cfg.apiKeyHint}，留空保持不变`;
      hint.textContent = `已配置 ${cfg.apiKeyHint}`;
      badge.textContent = "已配置";
      badge.classList.add("ok");
    } else {
      keyInput.placeholder = "请输入 API Key";
      hint.textContent = "尚未配置 API Key";
      badge.textContent = "未配置";
      badge.classList.remove("ok");
    }

    q(s.ovModel).textContent = cfg.model || "—";
    q(s.ovSub).textContent = s.subText(cfg);
    const dot = q(s.ovDot);
    dot.classList.toggle("ok", Boolean(cfg.hasApiKey));
    dot.classList.toggle("off", !cfg.hasApiKey);
  }

  function applyConfig(data) {
    renderProviders(data.providers);
    fillSection("llm", data.llm);
    fillSection("image", data.image);
    fillSection("breeze", data.breeze);
  }

  async function loadConfig() {
    try {
      applyConfig(await api("/api/model-config"));
    } catch (err) {
      setMsg("#saveConfigResult", "读取配置失败：" + err.message, "err");
    }
  }

  function readLlmForm() {
    return {
      provider: q("#cfgLlmProvider").value,
      model: q("#cfgLlmModel").value.trim(),
      baseUrl: q("#cfgLlmBaseUrl").value.trim(),
      apiKey: q("#cfgLlmKey").value.trim(),
    };
  }

  async function saveConfig(e) {
    e.preventDefault();
    const btn = q("#saveConfigBtn");
    btn.disabled = true;
    setMsg("#saveConfigResult", "正在保存…", "");
    try {
      const data = await api("/api/model-config", {
        method: "PUT",
        body: {
          llm: readLlmForm(),
          image: {
            model: q("#cfgImageModel").value.trim(),
            baseUrl: q("#cfgImageBaseUrl").value.trim(),
            apiKey: q("#cfgImageKey").value.trim(),
          },
          breeze: {
            model: q("#cfgBreezeModel").value.trim(),
            voiceId: q("#cfgBreezeVoiceId").value.trim(),
            baseUrl: q("#cfgBreezeBaseUrl").value.trim(),
            apiKey: q("#cfgBreezeKey").value.trim(),
          },
        },
      });
      applyConfig(data);
      setMsg("#saveConfigResult", "配置已保存并立即生效", "ok");
      if (typeof window.refreshHealth === "function") window.refreshHealth();
    } catch (err) {
      setMsg("#saveConfigResult", "保存失败：" + err.message, "err");
    } finally {
      btn.disabled = false;
    }
  }

  async function testLlm() {
    const btn = q("#testLlmBtn");
    btn.disabled = true;
    setMsg("#testLlmResult", "正在测试连接…", "");
    try {
      const r = await api("/api/model-config/test", {
        method: "POST",
        body: { llm: readLlmForm() },
      });
      setMsg(
        "#testLlmResult",
        `连接成功 · ${r.model} · ${r.latencyMs} ms`,
        "ok",
      );
    } catch (err) {
      setMsg("#testLlmResult", "连接失败：" + err.message, "err");
    } finally {
      btn.disabled = false;
    }
  }

  function init() {
    document.querySelectorAll(".key-toggle").forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = document.getElementById(btn.dataset.keyTarget);
        if (!input) return;
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        btn.textContent = show ? "隐藏" : "显示";
        btn.setAttribute("aria-pressed", String(show));
      });
    });
    q("#modelConfigForm").addEventListener("submit", saveConfig);
    q("#testLlmBtn").addEventListener("click", testLlm);
    q("#reloadConfigBtn").addEventListener("click", () => {
      setMsg("#saveConfigResult", "", "");
      setMsg("#testLlmResult", "", "");
      loadConfig();
    });
    q("#cfgLlmProvider").addEventListener("change", syncProviderPlaceholders);
  }

  function onShow() {
    setMsg("#saveConfigResult", "", "");
    setMsg("#testLlmResult", "", "");
    loadConfig();
  }

  window.ModelConfigPage = { init, onShow };
})();
