// 图片生成：默认 OpenAI Images 兼容接口，可插拔。
// POST {IMAGE_BASE_URL}/images/generations
// 返回 b64_json 或 url，统一落盘为本地文件，返回相对路径。
const fs = require("fs");
const path = require("path");
const config = require("./config");

function imageSize(aspectRatio) {
  return aspectRatio === "16:9" ? "1792x1024" : "1024x1792";
}

// 画面描述拼提示词：角色卡 + 风格 + 比例，全部写进英文提示词。
function buildImagePrompt({
  descriptionEn,
  visualStyle,
  aspectRatio,
  characters,
}) {
  const style =
    visualStyle === "电影写实"
      ? "cinematic realistic film still, natural light, photographic"
      : "2D anime style, clean line art, soft colors, animated film still";
  const ratio =
    aspectRatio === "16:9"
      ? "horizontal widescreen composition"
      : "vertical composition";
  const chars = (characters || [])
    .map(
      (c) =>
        `${c.name || "character"} (${c.gender === "女" ? "female" : "male"}): ${c.appearance || ""}; wearing ${c.clothing || ""}`,
    )
    .join("; ");
  return [
    descriptionEn,
    style,
    ratio,
    chars ? `Characters, keep consistent: ${chars}` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

async function generateImage({ prompt, aspectRatio, outPath }) {
  const img = config.image;
  if (!img.apiKey) {
    throw new Error(
      "未配置图片生成：请在「模型配置」页面填写，或在 .env 里设置 IMAGE_API_KEY（OpenAI Images 兼容接口）",
    );
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), config.llmTimeoutMs);
  let res;
  try {
    res = await fetch(`${img.baseUrl}/images/generations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${img.apiKey}`,
      },
      body: JSON.stringify({
        model: img.model,
        prompt,
        size: imageSize(aspectRatio),
        n: 1,
        response_format: "b64_json",
      }),
      signal: ctrl.signal,
    });
  } catch (e) {
    clearTimeout(timer);
    throw new Error(`图片生成请求失败：${e.message}`);
  }
  clearTimeout(timer);
  const text = await res.text();
  if (!res.ok)
    throw new Error(
      `图片提供商报错 HTTP ${res.status}：${text.slice(0, 2000)}`,
    );
  const data = JSON.parse(text);
  const item = data?.data?.[0];
  if (!item) throw new Error(`图片返回结构异常：${text.slice(0, 500)}`);
  if (item.b64_json) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, Buffer.from(item.b64_json, "base64"));
    return outPath;
  }
  if (item.url) {
    const r = await fetch(item.url);
    if (!r.ok) throw new Error(`下载图片失败 HTTP ${r.status}`);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, Buffer.from(await r.arrayBuffer()));
    return outPath;
  }
  throw new Error(`图片返回里没有 b64_json 也没有 url：${text.slice(0, 500)}`);
}

module.exports = { generateImage, buildImagePrompt, imageSize };
