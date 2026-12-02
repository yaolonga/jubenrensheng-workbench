// 本地 mock 大模型服务：模拟三家提供商的请求格式与返回，供测试用。
// 不调用任何真实付费 API。会记录每个请求（方法/路径/请求头/请求体）供断言。
const http = require("http");

const PNG_1X1 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const OUTLINE = {
  title: "测试人生副本",
  hook: "今天你要体验的人生副本是：一个普通人的一生。",
  protagonist: "你，一个普通人，平凡但不服输。",
  chapters: [
    { name: "开局", scenes: 5, summary: "出生与童年" },
    { name: "结局", scenes: 5, summary: "中年与回望" },
  ],
  caption: "普通人的一生，也值得被认真讲一遍。你身边有这样的人吗？",
  hashtags: ["人生副本", "普通人", "第二人称", "治愈", "短视频", "故事"],
};

const EXPANSION = {
  scenes: [
    {
      narration: "今天你要体验的人生，是从一声啼哭开始的。",
      imagePromptCn: "产房里，婴儿的第一声啼哭，窗外阳光正好",
      stage: "开局",
    },
    {
      narration: "小巷里长大的你，清瘦温和，爱笑也爱跑。",
      imagePromptCn: "老巷子里，小男孩追着纸飞机奔跑",
      stage: "开局",
    },
    {
      narration: "后来你背上书包，第一次一个人走去学校。",
      imagePromptCn: "清晨，孩子背着书包走在上学路上",
      stage: "开局",
    },
    {
      narration: "转眼你长大了，开始为生活四处奔波。",
      imagePromptCn: "青年在城市街头赶路，神色坚定",
      stage: "开局",
    },
    {
      narration: "可你从没停下，总相信明天会更好。",
      imagePromptCn: "夜晚，青年站在天台望着城市灯火",
      stage: "开局",
    },
  ],
};

// 按提示词内容决定返回什么（模拟三家真实返回结构）
function pickContent(userText) {
  if (!userText) return "hello";
  if (userText.includes("输出大纲 JSON")) return JSON.stringify(OUTLINE);
  if (userText.includes("FENCED"))
    return "```json\n" + JSON.stringify({ ok: true, n: 3 }) + "\n```";
  if (userText.includes("TRANSLATE_MARKER"))
    return "A sunny village street, 2D anime style";
  if (userText.includes("只输出英文提示词本身"))
    return "A sunny village street, 2D anime style";
  if (userText.includes('"scenes"') || userText.includes("scenes"))
    return JSON.stringify(EXPANSION);
  return "这是一段测试回答。";
}

function start(port) {
  const requests = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => {
      body += c;
    });
    req.on("end", () => {
      let parsed = null;
      try {
        parsed = JSON.parse(body);
      } catch {
        /* 非 JSON 请求体 */
      }
      requests.push({
        method: req.method,
        path: req.url,
        headers: req.headers,
        body: parsed,
        raw: body,
      });
      res.setHeader("Content-Type", "application/json");
      if (parsed && parsed.model === "error-model") {
        res.statusCode = 400;
        res.end(
          JSON.stringify({
            error: { message: "mock bad model", type: "invalid_request_error" },
          }),
        );
        return;
      }
      const userText =
        parsed?.messages?.map((m) => m.content).join("\n") ||
        parsed?.input ||
        "";
      const content = pickContent(userText);
      if (req.url === "/v1/chat/completions") {
        res.end(JSON.stringify({ choices: [{ message: { content } }] }));
      } else if (req.url === "/v1/responses") {
        res.end(JSON.stringify({ output_text: content }));
      } else if (req.url === "/v1/messages") {
        res.end(JSON.stringify({ content: [{ type: "text", text: content }] }));
      } else if (req.url === "/v1/images/generations") {
        res.end(JSON.stringify({ data: [{ b64_json: PNG_1X1 }] }));
      } else {
        res.statusCode = 404;
        res.end(JSON.stringify({ error: "not found" }));
      }
    });
  });
  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => resolve({ server, requests }));
  });
}

module.exports = { start, OUTLINE, EXPANSION };
