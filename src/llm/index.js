// 通用大模型接口：generateText({ system, user, json })
// 内部统一这一个入口；三个适配器只负责“请求构造 + 响应解析”。
// 提供商报错时把状态码和原始返回原样抛出去，不吞掉、不改写。
const config = require("../config");

async function postJson(url, headers, body, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch (e) {
    clearTimeout(timer);
    if (e.name === "AbortError")
      throw new Error(`LLM 请求超时（${timeoutMs}ms）：${url}`);
    throw new Error(`LLM 请求失败：${e.message}`);
  }
  clearTimeout(timer);
  const text = await res.text();
  if (!res.ok) {
    // 原样展示提供商的错误：状态码 + 原始返回体
    throw new Error(
      `LLM 提供商报错 HTTP ${res.status}：${text.slice(0, 2000)}`,
    );
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`LLM 返回的不是 JSON：${text.slice(0, 500)}`);
  }
}

// 从模型返回里抠出 JSON：先整体解析，失败则找 ```json 代码块或首尾大括号。
function extractJson(raw) {
  const s = String(raw).trim();
  try {
    return JSON.parse(s);
  } catch {
    /* 继续 */
  }
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      /* 继续 */
    }
  }
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return JSON.parse(s.slice(start, end + 1));
  }
  throw new Error(`无法从模型返回中解析 JSON：${s.slice(0, 500)}`);
}

async function generateText({ system, user, json = false, llm = config.llm }) {
  if (!llm.apiKey) {
    throw new Error(
      `未配置大模型 API Key：请在「模型配置」页面填写，或在 .env 里设置 ${llm.provider === "anthropic" ? "ANTHROPIC_API_KEY" : "LLM_API_KEY"}（提供商 ${llm.provider}）`,
    );
  }
  let adapter;
  if (llm.provider === "openai-compatible")
    adapter = require("./openaiCompatible");
  else if (llm.provider === "openai-responses")
    adapter = require("./openaiResponses");
  else if (llm.provider === "anthropic") adapter = require("./anthropic");
  else
    throw new Error(
      `不支持的 LLM_PROVIDER：${llm.provider}（可选 openai-compatible / openai-responses / anthropic）`,
    );

  const raw = await adapter.generate({ system, user, json, llm });
  if (!json) return raw;
  return extractJson(raw);
}

module.exports = { generateText, postJson, extractJson };
