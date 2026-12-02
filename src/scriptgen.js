// 剧本生成：两段式 —— 先出大纲 + 主角卡，再分段扩写。
// 规则（写进提示词）：第二人称、不编造人名、每幕旁白约 25 字、
// 约 10 幕/分钟；开头简单两句后接“今天你要体验的人生副本是……”再继续讲。
const { generateText } = require("./llm");

const TONES = ["扎心现实", "温情治愈", "爽文逆袭", "遗憾青春", "爱情励志"];
const STYLES = ["2D动漫", "电影写实"];

function scenesPerMinute() {
  return 10;
}

function totalScenes(durationMinutes) {
  return Math.min(
    200,
    Math.max(5, Math.round(durationMinutes * scenesPerMinute())),
  );
}

function characterBlock(characters) {
  if (!characters || !characters.length) return "（未设定角色）";
  return characters
    .map(
      (c, i) =>
        `${i + 1}. ${c.name || "角色" + (i + 1)}（${c.gender || ""}）：长相 ${c.appearance || "未写"}；常穿 ${c.clothing || "未写"}`,
    )
    .join("\n");
}

const SCRIPT_RULES = `写作铁律（必须全部遵守）：
1. 全程第二人称“你”，不出现任何人名（主角、配角都不许起名字，只用“你/她/他/母亲/兄弟”这类称呼）。
2. 每幕旁白约 25 个字（20–30 字），一句或两句短句，口语化、有画面感。
3. 开头要简单：先写两句简单的开场白，然后接“今天你要体验的人生副本是……”点出主题，再继续讲故事。
4. 幕与幕之间要有过渡词（于是/后来/可谁知/转眼/没想到/就这样）和前后呼应的意象，不要写成孤立的句子清单。
5. 只输出 JSON，不要附加解释。`;

// ---- 第一段：大纲 + 主角卡 ----
async function generateOutline(project) {
  const n = totalScenes(project.durationMinutes);
  const system = "你是一位擅长写抖音人生副本短视频剧本的编剧。只输出 JSON。";
  const user = `${SCRIPT_RULES}

主题：${project.theme}
基调：${project.tone}
画面风格：${project.visualStyle}
时长：${project.durationMinutes} 分钟，约 ${n} 幕
画面比例：${project.aspectRatio === "16:9" ? "横屏 16:9" : "竖屏 9:16"}
角色设定：
${characterBlock(project.characters)}

请输出大纲 JSON：
{
  "title": "作品标题（10 字以内，带钩子）",
  "hook": "钩子句，必须是“今天你要体验的人生副本是：……”",
  "protagonist": "主角卡（一句话：身份、性格、标志性细节）",
  "chapters": [{"name": "章节名", "scenes": 幕数, "summary": "本章一句话梗概"}],
  "caption": "发布文案（2–3 句，带互动提问）",
  "hashtags": ["标签1", "标签2", "标签3", "标签4", "标签5", "标签6"]
}
要求：chapters 的 scenes 之和必须等于 ${n}；章节 4–8 个，按人生阶段划分；标题不要出现人名。`;
  const outline = await generateText({ system, user, json: true });
  if (
    !outline ||
    !Array.isArray(outline.chapters) ||
    !outline.chapters.length
  ) {
    throw new Error(
      `大纲解析失败：模型没有返回合法的 chapters：${JSON.stringify(outline).slice(0, 500)}`,
    );
  }
  // 幕数对不上的时候按比例修正，保证总数正确
  const sum = outline.chapters.reduce((a, c) => a + (c.scenes || 0), 0);
  if (sum !== n) {
    const diff = n - sum;
    outline.chapters[outline.chapters.length - 1].scenes = Math.max(
      1,
      (outline.chapters[outline.chapters.length - 1].scenes || 0) + diff,
    );
  }
  return outline;
}

// ---- 第二段：分段扩写 ----
async function expandSegment(
  project,
  outline,
  chapter,
  chapterIndex,
  startIdx,
  prevNarration,
) {
  const system = "你是一位擅长写抖音人生副本短视频剧本的编剧。只输出 JSON。";
  const user = `${SCRIPT_RULES}

主题：${project.theme}，基调：${project.tone}，画面风格：${project.visualStyle}
大纲标题：${outline.title}
钩子：${outline.hook}
主角卡：${outline.protagonist || ""}
本章：${chapter.name}（${chapter.summary || ""}），本章共 ${chapter.scenes} 幕
这是第 ${startIdx + 1} 幕起的 ${chapter.scenes} 幕（全局第 ${startIdx + 1}–${startIdx + chapter.scenes} 幕）
上一幕旁白：${prevNarration || "（开篇）"}
角色设定：
${characterBlock(project.characters)}

请输出 JSON：
{
  "scenes": [
    {"narration": "本幕旁白（约 25 字，第二人称，无人名）", "imagePromptCn": "本幕中文画面描述（一句话，写清人物、动作、场景、氛围）", "stage": "章节名"}
  ]
}
要求：scenes 必须正好 ${chapter.scenes} 条；每条的 stage 都填“${chapter.name}”；imagePromptCn 只写画面，不写旁白；如果是第 1 幕，narration 开头两句简单开场后必须接钩子句“${outline.hook}”。`;
  const data = await generateText({ system, user, json: true });
  if (!data || !Array.isArray(data.scenes) || !data.scenes.length) {
    throw new Error(
      `扩写解析失败：第 ${chapterIndex + 1} 章没有返回合法的 scenes：${JSON.stringify(data).slice(0, 500)}`,
    );
  }
  return data.scenes;
}

// 完整链路：大纲 → 逐章扩写，onProgress({done, total, chapter}) 回报进度。
async function generateScript(project, onProgress) {
  const outline = await generateOutline(project);
  const chapters = outline.chapters;
  const total = chapters.reduce((a, c) => a + c.scenes, 0);
  const scenes = [];
  let prev = "";
  for (let i = 0; i < chapters.length; i++) {
    const ch = chapters[i];
    const expanded = await expandSegment(
      project,
      outline,
      ch,
      i,
      scenes.length,
      prev,
    );
    for (const s of expanded.slice(0, ch.scenes)) {
      scenes.push({
        idx: scenes.length,
        narration: s.narration || "",
        imagePromptCn: s.imagePromptCn || s.narration || "",
        imagePrompt: "",
        stage: ch.name,
        imagePath: null,
        audioPath: null,
      });
      prev = s.narration || prev;
    }
    if (onProgress)
      onProgress({ done: scenes.length, total, chapter: ch.name });
  }
  return { outline, scenes };
}

// 中文画面描述 → 英文图片提示词（只读，自动生成）
async function translatePromptCn(descriptionCn, project) {
  const system =
    "你是一位图片提示词翻译，把中文画面描述翻成英文图片提示词。只输出英文提示词本身，不要解释。";
  const user = `画面风格：${project.visualStyle === "电影写实" ? "cinematic realistic film still" : "2D anime style"}；画面比例：${project.aspectRatio === "16:9" ? "horizontal widescreen" : "vertical"}。\n中文描述：${descriptionCn}`;
  const en = await generateText({ system, user, json: false });
  return String(en).trim();
}

module.exports = {
  TONES,
  STYLES,
  totalScenes,
  generateOutline,
  expandSegment,
  generateScript,
  translatePromptCn,
};
