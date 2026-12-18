// 配置：环境变量（可用 .env 文件，见 .env.example）为默认值；
// 在「模型配置」页面保存的值写入 data/model-settings.json，优先于 .env，保存后立即生效。
// 不在代码里写死任何厂商的地址、key 或模型名。
const fs = require("fs");
const path = require("path");

const PROVIDERS = [
  {
    id: "openai-compatible",
    label: "OpenAI 兼容（Chat Completions）",
    baseUrlPlaceholder: "https://api.openai.com/v1",
    modelPlaceholder: "gpt-4o-mini",
  },
  {
    id: "openai-responses",
    label: "OpenAI Responses API",
    baseUrlPlaceholder: "https://api.openai.com/v1",
    modelPlaceholder: "gpt-4o-mini",
  },
  {
    id: "anthropic",
    label: "Anthropic Messages API",
    baseUrlPlaceholder: "https://api.anthropic.com",
    modelPlaceholder: "claude-sonnet-4-20250514",
  },
];
const PROVIDER_IDS = PROVIDERS.map((p) => p.id);

function loadEnvFile() {
  const p = path.join(__dirname, "..", ".env");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 0) continue;
    const k = t.slice(0, i).trim();
    const v = t
      .slice(i + 1)
      .trim()
      .replace(/^['"]|['"]$/g, "");
    if (!(k in process.env)) process.env[k] = v;
  }
}
loadEnvFile();

function env(name, def = "") {
  const v = process.env[name];
  return v === undefined || v === "" ? def : v;
}

const provider = env("LLM_PROVIDER", "openai-compatible");

// 按提供商解析三组配置：地址 / key / 模型全部来自环境变量。
function llmConfig() {
  if (provider === "anthropic") {
    return {
      provider,
      baseUrl: env("ANTHROPIC_BASE_URL", "https://api.anthropic.com").replace(
        /\/$/,
        "",
      ),
      apiKey: env("ANTHROPIC_API_KEY", ""),
      model: env("ANTHROPIC_MODEL", "claude-sonnet-4-20250514"),
    };
  }
  // openai-compatible / openai-responses 共用同一组环境变量
  return {
    provider,
    baseUrl: env("LLM_BASE_URL", "https://api.openai.com/v1").replace(
      /\/$/,
      "",
    ),
    apiKey: env("LLM_API_KEY", ""),
    model: env("LLM_MODEL", "gpt-4o-mini"),
  };
}

const config = {
  port: parseInt(env("PORT", "3000"), 10),
  dataDir: path.join(__dirname, "..", "data"),
  assetsDir: path.join(__dirname, "..", "assets"),
  llmTimeoutMs: parseInt(env("LLM_TIMEOUT_MS", "120000"), 10),
  ffmpegPath: env("FFMPEG_PATH", "ffmpeg"),
  ffprobePath: env("FFPROBE_PATH", "ffprobe"),
  fontPath: env(
    "FONT_PATH",
    "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc",
  ),
  llm: llmConfig(),
  image: {
    baseUrl: env("IMAGE_BASE_URL", "https://api.openai.com/v1").replace(
      /\/$/,
      "",
    ),
    apiKey: env("IMAGE_API_KEY", ""),
    model: env("IMAGE_MODEL", "dall-e-3"),
  },
  breeze: {
    baseUrl: env("BREEZE_BASE_URL", "https://api.breeze.blue").replace(
      /\/$/,
      "",
    ),
    apiKey: env("BREEZE_API_KEY", ""),
    model: env("BREEZE_MODEL", "breeze-tts-2"),
    voiceId: env("BREEZE_VOICE_ID", "voc_reys5un5t4ed"),
  },
};

// ---------- 页面保存的模型配置 ----------
// 测试可用 MODEL_SETTINGS_FILE 指向临时文件，避免污染本地 data/。
const SETTINGS_FILE = process.env.MODEL_SETTINGS_FILE
  ? path.resolve(process.env.MODEL_SETTINGS_FILE)
  : path.join(config.dataDir, "model-settings.json");

function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function cleanBaseUrl(value, label) {
  const raw = String(value ?? "")
    .trim()
    .replace(/\/+$/, "");
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw badRequest(`${label}必须是 http:// 或 https:// 开头的地址`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw badRequest(`${label}必须是 http:// 或 https:// 开头的地址`);
  }
  return raw;
}

function cleanText(value, label) {
  const text = String(value ?? "").trim();
  if (!text) throw badRequest(`${label}不能为空`);
  if (text.length > 200) throw badRequest(`${label}过长`);
  return text;
}

// 返回 null 表示“留空保持原值”。
function cleanApiKey(value) {
  const key = String(value ?? "").trim();
  return key || null;
}

function loadSavedSettings() {
  if (!fs.existsSync(SETTINGS_FILE)) return null;
  try {
    const data = JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8"));
    return data && typeof data === "object" ? data : null;
  } catch {
    return null; // 文件损坏时忽略，回退到 .env
  }
}

function applySection(target, saved, extraKeys = []) {
  if (!saved || typeof saved !== "object") return;
  if (PROVIDER_IDS.includes(saved.provider)) target.provider = saved.provider;
  for (const key of ["baseUrl", "model", "apiKey", ...extraKeys]) {
    if (typeof saved[key] === "string" && saved[key]) target[key] = saved[key];
  }
}

function applySavedSettings(settings) {
  if (!settings) return;
  applySection(config.llm, settings.llm);
  applySection(config.image, settings.image);
  applySection(config.breeze, settings.breeze, ["voiceId"]);
}
applySavedSettings(loadSavedSettings());

function maskKey(key) {
  if (!key) return "";
  if (key.length <= 8) return "••••";
  return `••••${key.slice(-4)}`;
}

function sectionView(section, extra = {}) {
  return {
    ...extra,
    baseUrl: section.baseUrl,
    model: section.model,
    hasApiKey: Boolean(section.apiKey),
    apiKeyHint: maskKey(section.apiKey),
  };
}

// 给前端的配置视图：绝不返回完整 API Key，只给是否已配置与尾号提示。
function publicModelConfig() {
  return {
    llm: sectionView(config.llm, { provider: config.llm.provider }),
    image: sectionView(config.image),
    breeze: sectionView(config.breeze, { voiceId: config.breeze.voiceId }),
    providers: PROVIDERS,
  };
}

function saveModelConfig(input = {}) {
  const next = {
    llm: { ...config.llm },
    image: { ...config.image },
    breeze: { ...config.breeze },
  };

  const llm = input.llm;
  if (llm && typeof llm === "object") {
    if (llm.provider !== undefined) {
      if (!PROVIDER_IDS.includes(llm.provider)) {
        throw badRequest(
          `不支持的提供商：${llm.provider}（可选 ${PROVIDER_IDS.join(" / ")}）`,
        );
      }
      next.llm.provider = llm.provider;
    }
    if (llm.baseUrl !== undefined) {
      next.llm.baseUrl = cleanBaseUrl(llm.baseUrl, "大模型接口地址");
    }
    if (llm.model !== undefined) {
      next.llm.model = cleanText(llm.model, "大模型名称");
    }
    const key = cleanApiKey(llm.apiKey);
    if (key) next.llm.apiKey = key;
  }

  const image = input.image;
  if (image && typeof image === "object") {
    if (image.baseUrl !== undefined) {
      next.image.baseUrl = cleanBaseUrl(image.baseUrl, "图片接口地址");
    }
    if (image.model !== undefined) {
      next.image.model = cleanText(image.model, "图片模型名称");
    }
    const key = cleanApiKey(image.apiKey);
    if (key) next.image.apiKey = key;
  }

  const breeze = input.breeze;
  if (breeze && typeof breeze === "object") {
    if (breeze.baseUrl !== undefined) {
      next.breeze.baseUrl = cleanBaseUrl(breeze.baseUrl, "配音接口地址");
    }
    if (breeze.model !== undefined) {
      next.breeze.model = cleanText(breeze.model, "配音模型名称");
    }
    if (breeze.voiceId !== undefined) {
      next.breeze.voiceId = cleanText(breeze.voiceId, "配音音色 ID");
    }
    const key = cleanApiKey(breeze.apiKey);
    if (key) next.breeze.apiKey = key;
  }

  // 原子写盘：先写临时文件再改名，避免写一半损坏。
  fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true });
  const tmp = `${SETTINGS_FILE}.tmp`;
  fs.writeFileSync(
    tmp,
    JSON.stringify(
      { llm: next.llm, image: next.image, breeze: next.breeze },
      null,
      2,
    ),
  );
  fs.renameSync(tmp, SETTINGS_FILE);

  // 立即生效：原地更新，保持其它模块持有的 config 引用有效。
  Object.assign(config.llm, next.llm);
  Object.assign(config.image, next.image);
  Object.assign(config.breeze, next.breeze);
  return publicModelConfig();
}

// 解析“测试连接”用的候选配置：表单里留空的 API Key 沿用已保存的值。
function llmCandidate(input = {}) {
  const candidate = {
    provider: input.provider ?? config.llm.provider,
    baseUrl:
      input.baseUrl !== undefined
        ? cleanBaseUrl(input.baseUrl, "大模型接口地址")
        : config.llm.baseUrl,
    model:
      input.model !== undefined
        ? cleanText(input.model, "大模型名称")
        : config.llm.model,
    apiKey: cleanApiKey(input.apiKey) || config.llm.apiKey,
  };
  if (!PROVIDER_IDS.includes(candidate.provider)) {
    throw badRequest(
      `不支持的提供商：${candidate.provider}（可选 ${PROVIDER_IDS.join(" / ")}）`,
    );
  }
  return candidate;
}

config.publicModelConfig = publicModelConfig;
config.saveModelConfig = saveModelConfig;
config.llmCandidate = llmCandidate;
config.settingsFile = SETTINGS_FILE;

module.exports = config;
