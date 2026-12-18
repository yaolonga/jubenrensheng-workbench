// 配音：Breeze TTS 2
// POST {BREEZE_BASE_URL}/v1/text-to-speech/{voice_id}?output_format=mp3
// 请求头 xi-api-key；请求体 { text, model_id, language_code }；返回 MP3 二进制。
// 注意：Breeze 同一时间只允许一个生成任务，并行会返回 429。
const fs = require("fs");
const path = require("path");
const config = require("./config");

let queue = Promise.resolve();

// 串行化：所有 TTS 请求排队，一个一个发。
function synthesize({ text, voiceId, outPath }) {
  const task = queue.then(() => doSynthesize({ text, voiceId, outPath }));
  // 失败也不堵住队列
  queue = task.catch(() => {});
  return task;
}

async function doSynthesize({ text, voiceId, outPath }) {
  const b = config.breeze;
  if (!b.apiKey) {
    throw new Error(
      "未配置配音：请在「模型配置」页面填写，或在 .env 里设置 BREEZE_API_KEY",
    );
  }
  const url = `${b.baseUrl}/v1/text-to-speech/${encodeURIComponent(voiceId || b.voiceId)}?output_format=mp3`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 120000);
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "xi-api-key": b.apiKey },
      body: JSON.stringify({ text, model_id: b.model, language_code: "zh" }),
      signal: ctrl.signal,
    });
  } catch (e) {
    clearTimeout(timer);
    throw new Error(`Breeze 请求失败：${e.message}`);
  }
  clearTimeout(timer);
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`Breeze 报错 HTTP ${res.status}：${t.slice(0, 2000)}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1000) throw new Error("Breeze 返回的音频过小，可能生成失败");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  return outPath;
}

module.exports = { synthesize };
