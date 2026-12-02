// 测试三个 LLM 适配器的请求构造与响应解析（走本地 mock，不调真实 API）。
// 用法：node test/test-adapters.js
process.env.LLM_PROVIDER = "openai-compatible";
process.env.LLM_BASE_URL = "http://127.0.0.1:4311/v1";
process.env.LLM_API_KEY = "test-key";
process.env.LLM_MODEL = "test-model";
process.env.ANTHROPIC_BASE_URL = "http://127.0.0.1:4311";
process.env.ANTHROPIC_API_KEY = "test-ant-key";
process.env.ANTHROPIC_MODEL = "test-ant-model";

const assert = require("assert");
const config = require("../src/config");
const { generateText } = require("../src/llm");
const mock = require("./mock-llm-server");

const BASE = "http://127.0.0.1:4311/v1";

async function main() {
  const { server, requests } = await mock.start(4311);
  try {
    // 1. OpenAI 兼容 Chat Completions
    config.llm = {
      provider: "openai-compatible",
      baseUrl: BASE,
      apiKey: "test-key",
      model: "test-model",
    };
    let text = await generateText({
      system: "sys",
      user: "hello",
      json: false,
    });
    assert.strictEqual(text, "这是一段测试回答。");
    let last = requests[requests.length - 1];
    assert.strictEqual(last.path, "/v1/chat/completions");
    assert.strictEqual(last.headers.authorization, "Bearer test-key");
    assert.strictEqual(last.body.model, "test-model");
    assert.deepStrictEqual(last.body.messages, [
      { role: "system", content: "sys" },
      { role: "user", content: "hello" },
    ]);
    console.log(
      "ok openai-compatible chat completions：路径/请求头/请求体正确",
    );

    // json:true 时 response_format 为 json_object，且 ```json 代码块能解析
    const obj = await generateText({
      system: "sys",
      user: "FENCED",
      json: true,
    });
    assert.deepStrictEqual(obj, { ok: true, n: 3 });
    last = requests[requests.length - 1];
    assert.deepStrictEqual(last.body.response_format, { type: "json_object" });
    console.log("ok openai-compatible json：response_format + 代码块解析正确");

    // 2. OpenAI Responses API
    config.llm = {
      provider: "openai-responses",
      baseUrl: BASE,
      apiKey: "test-key",
      model: "test-model",
    };
    text = await generateText({ system: "sys", user: "hello", json: false });
    assert.strictEqual(text, "这是一段测试回答。");
    last = requests[requests.length - 1];
    assert.strictEqual(last.path, "/v1/responses");
    assert.strictEqual(last.body.instructions, "sys");
    assert.strictEqual(last.body.input, "hello");
    assert.strictEqual(last.body.model, "test-model");
    console.log(
      "ok openai-responses：走 /responses 端点，instructions/input 正确",
    );

    // 3. Anthropic Messages API
    config.llm = {
      provider: "anthropic",
      baseUrl: "http://127.0.0.1:4311",
      apiKey: "test-ant-key",
      model: "test-ant-model",
    };
    text = await generateText({ system: "sys", user: "hello", json: false });
    assert.strictEqual(text, "这是一段测试回答。");
    last = requests[requests.length - 1];
    assert.strictEqual(last.path, "/v1/messages");
    assert.strictEqual(last.headers["x-api-key"], "test-ant-key");
    assert.strictEqual(last.headers["anthropic-version"], "2023-06-01");
    assert.strictEqual(last.body.model, "test-ant-model");
    assert.strictEqual(last.body.system, "sys");
    assert.deepStrictEqual(last.body.messages, [
      { role: "user", content: "hello" },
    ]);
    console.log(
      "ok anthropic：/v1/messages + x-api-key + anthropic-version 请求头正确",
    );

    // 4. 提供商报错原样展示
    config.llm = {
      provider: "openai-compatible",
      baseUrl: BASE,
      apiKey: "test-key",
      model: "error-model",
    };
    await assert.rejects(
      generateText({ system: "sys", user: "hello", json: false }),
      (e) => {
        assert.ok(e.message.includes("HTTP 400"), "应包含状态码");
        assert.ok(e.message.includes("mock bad model"), "应原样包含提供商错误");
        return true;
      },
    );
    console.log("ok 错误透传：提供商 400 原文出现在错误信息里");

    // 5. 未配置 key 时报错明确
    config.llm = {
      provider: "openai-compatible",
      baseUrl: BASE,
      apiKey: "",
      model: "test-model",
    };
    await assert.rejects(
      generateText({ system: "sys", user: "hello", json: false }),
      /未配置大模型 API Key/,
    );
    console.log("ok 未配 key 时报错明确");

    console.log("全部适配器测试通过");
  } finally {
    server.close();
  }
}

main().catch((e) => {
  console.error("测试失败：", e);
  process.exit(1);
});
