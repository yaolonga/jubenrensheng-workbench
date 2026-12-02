// 适配器 2：OpenAI Responses API
// POST {baseUrl}/responses
const config = require("../config");
const { postJson } = require("./index");

async function generate({ system, user, json }) {
  const llm = config.llm;
  const body = {
    model: llm.model,
    instructions: system,
    input: user,
  };
  if (json) body.text = { format: { type: "json_object" } };
  const data = await postJson(
    `${llm.baseUrl}/responses`,
    { Authorization: `Bearer ${llm.apiKey}` },
    body,
    config.llmTimeoutMs,
  );
  // 优先用 output_text；没有则从 output[].content[] 里拼 output_text
  if (typeof data.output_text === "string" && data.output_text)
    return data.output_text;
  const parts = [];
  for (const item of data.output || []) {
    for (const c of item.content || []) {
      if (c.type === "output_text" && typeof c.text === "string")
        parts.push(c.text);
    }
  }
  if (parts.length) return parts.join("");
  throw new Error(
    `Responses API 返回结构异常：${JSON.stringify(data).slice(0, 500)}`,
  );
}

module.exports = { generate };
