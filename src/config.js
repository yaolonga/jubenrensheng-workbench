// 配置：全部走环境变量（可用 .env 文件，见 .env.example）。
// 不在代码里写死任何厂商的地址、key 或模型名。
const fs = require("fs");
const path = require("path");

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

module.exports = config;
