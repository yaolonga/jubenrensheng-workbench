// 适配器 1：OpenAI 兼容 Chat Completions API
// POST {baseUrl}/chat/completions
const config = require("../config");
const { postJson } = require("./index");

async function generate({ system, user, json }) {
  const llm = config.llm;
  const body = {
    model: llm.model,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature: 0.8,
  };
  if (json) body.response_format = { type: "json_object" };
  const data = await postJson(
    `${llm.baseUrl}/chat/completions`,
    { Authorization: `Bearer ${llm.apiKey}` },
    body,
    config.llmTimeoutMs,
  );
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content) {
    throw new Error(
      `Chat Completions 返回结构异常：${JSON.stringify(data).slice(0, 500)}`,
    );
  }
  return content;
}

module.exports = { generate };
