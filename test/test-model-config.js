// 测试模型配置：脱敏读取、保存校验、留空保留 Key、重载后从文件恢复。
// 用法：node test/test-model-config.js（使用临时文件，不污染 data/）
process.env.LLM_PROVIDER = "openai-compatible";
process.env.LLM_BASE_URL = "https://env.example.com/v1";
process.env.LLM_API_KEY = "sk-env-12345678";
process.env.LLM_MODEL = "env-model";
process.env.IMAGE_API_KEY = "sk-image-12345678";
process.env.BREEZE_API_KEY = "";

const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jbrs-config-"));
const settingsFile = path.join(tmpDir, "model-settings.json");
process.env.MODEL_SETTINGS_FILE = settingsFile;

const config = require("../src/config");

async function main() {
  // 1. 默认读取 .env，接口只给脱敏提示
  const before = config.publicModelConfig();
  assert.strictEqual(before.llm.provider, "openai-compatible");
  assert.strictEqual(before.llm.model, "env-model");
  assert.strictEqual(before.llm.hasApiKey, true);
  assert.strictEqual(before.llm.apiKeyHint, "••••5678");
  const dump = JSON.stringify(before);
  assert.ok(!dump.includes("sk-env-12345678"), "不能返回完整大模型 key");
  assert.ok(!dump.includes("sk-image-12345678"), "不能返回完整图片 key");

  // 2. 保存：换提供商/模型/地址，API Key 留空保持原值
  const saved = config.saveModelConfig({
    llm: {
      provider: "anthropic",
      baseUrl: "https://api.anthropic.com/",
      model: "claude-test",
      apiKey: "",
    },
    image: {
      baseUrl: "https://img.example.com/v1",
      model: "img-test",
      apiKey: "sk-new-image-9999",
    },
    breeze: {
      baseUrl: "https://tts.example.com",
      model: "breeze-test",
      voiceId: "voc_123",
      apiKey: "breeze-key-8888",
    },
  });
  assert.strictEqual(config.llm.provider, "anthropic");
  assert.strictEqual(config.llm.baseUrl, "https://api.anthropic.com");
  assert.strictEqual(config.llm.model, "claude-test");
  assert.strictEqual(config.llm.apiKey, "sk-env-12345678", "留空应保持原 Key");
  assert.strictEqual(saved.image.apiKeyHint, "••••9999");
  assert.strictEqual(saved.breeze.hasApiKey, true);
  assert.ok(fs.existsSync(settingsFile), "应写入配置文件");

  // 3. 校验：非法提供商 / 地址 / 空模型都返回 400
  assert.throws(
    () => config.saveModelConfig({ llm: { provider: "nope" } }),
    (e) => e.status === 400,
  );
  assert.throws(
    () => config.saveModelConfig({ llm: { baseUrl: "ftp://x" } }),
    (e) => e.status === 400,
  );
  assert.throws(
    () => config.saveModelConfig({ llm: { model: "  " } }),
    (e) => e.status === 400,
  );

  // 4. 测试连接候选配置：留空 Key 沿用已保存值，且不写盘
  const candidate = config.llmCandidate({
    provider: "anthropic",
    baseUrl: "https://api.anthropic.com",
    model: "claude-test",
    apiKey: "",
  });
  assert.strictEqual(candidate.apiKey, "sk-env-12345678");
  const candidate2 = config.llmCandidate({
    provider: "openai-compatible",
    baseUrl: "https://x.example.com/v1",
    model: "m",
    apiKey: "sk-temp-0000",
  });
  assert.strictEqual(candidate2.apiKey, "sk-temp-0000");

  // 5. 重新加载模块：保存的值优先于 .env
  delete require.cache[require.resolve("../src/config")];
  const reloaded = require("../src/config");
  assert.strictEqual(reloaded.llm.provider, "anthropic");
  assert.strictEqual(reloaded.llm.model, "claude-test");
  assert.strictEqual(reloaded.image.model, "img-test");
  assert.strictEqual(reloaded.breeze.voiceId, "voc_123");

  console.log("全部模型配置测试通过");
}

main()
  .catch((e) => {
    console.error("测试失败：", e);
    process.exitCode = 1;
  })
  .finally(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
