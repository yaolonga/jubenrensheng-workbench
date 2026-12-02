// 适配器 3：Anthropic Messages API
// POST {baseUrl}/v1/messages，带 anthropic-version 请求头
const config = require("../config");
const { postJson } = require("./index");

async function generate({ system, user, json }) {
  const llm = config.llm;
  const userContent = json
    ? `${user}\n\n请只返回 JSON，不要附加任何解释文字。`
    : user;
  const body = {
    model: llm.model,
    max_tokens: 8192,
    system,
    messages: [{ role: "user", content: userContent }],
  };
  const data = await postJson(
    `${llm.baseUrl}/v1/messages`,
    {
      "x-api-key": llm.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body,
    config.llmTimeoutMs,
  );
  const parts = [];
  for (const c of data.content || []) {
    if (c.type === "text" && typeof c.text === "string") parts.push(c.text);
  }
  if (!parts.length) {
    throw new Error(
      `Anthropic 返回结构异常：${JSON.stringify(data).slice(0, 500)}`,
    );
  }
  return parts.join("");
}

module.exports = { generate };
