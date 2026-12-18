// API 路由
const express = require("express");
const fs = require("fs");
const path = require("path");
const config = require("./config");
const store = require("./store");
const scriptgen = require("./scriptgen");
const { generateText } = require("./llm");
const imageMod = require("./image");
const tts = require("./tts");
const exporter = require("./exporter");

const router = express.Router();
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// 视频导出任务（内存里记进度）
const videoJobs = new Map();

// ---------- 基础 ----------
router.get(
  "/health",
  asyncHandler(async (req, res) => {
    res.json({
      ok: true,
      llmProvider: config.llm.provider,
      llmConfigured: Boolean(config.llm.apiKey),
      imageConfigured: Boolean(config.image.apiKey),
      breezeConfigured: Boolean(config.breeze.apiKey),
      ffmpeg: await exporter.ffmpegAvailable(),
    });
  }),
);

router.get("/config", (req, res) => {
  res.json({
    llmProvider: config.llm.provider,
    llmModel: config.llm.model,
    llmBaseUrl: config.llm.baseUrl,
    imageModel: config.image.model,
    breezeVoiceId: config.breeze.voiceId,
    tones: scriptgen.TONES,
    styles: scriptgen.STYLES,
  });
});

// ---------- 模型配置（独立页面） ----------
router.get("/model-config", (req, res) => {
  res.json(config.publicModelConfig());
});

router.put("/model-config", (req, res) => {
  res.json(config.saveModelConfig(req.body || {}));
});

// 用当前表单值测试大模型连通性（不写盘；API Key 留空时沿用已保存的值）
router.post(
  "/model-config/test",
  asyncHandler(async (req, res) => {
    const llm = config.llmCandidate((req.body || {}).llm || {});
    const startedAt = Date.now();
    const text = await generateText({
      system: "你是配置连通性测试助手。",
      user: "请只回复：连接成功",
      json: false,
      llm,
    });
    res.json({
      ok: true,
      provider: llm.provider,
      model: llm.model,
      reply: String(text).trim().slice(0, 200),
      latencyMs: Date.now() - startedAt,
    });
  }),
);

// ---------- 作品 ----------
router.get("/projects", (req, res) => {
  res.json(store.listProjects());
});

router.post(
  "/projects",
  asyncHandler(async (req, res) => {
    const {
      theme,
      tone,
      visualStyle,
      durationMinutes,
      aspectRatio,
      characters,
    } = req.body || {};
    if (!theme || typeof theme !== "string") {
      return res.status(400).json({ error: "请填写主题（theme）" });
    }
    if (tone && !scriptgen.TONES.includes(tone)) {
      return res
        .status(400)
        .json({ error: `基调可选：${scriptgen.TONES.join(" / ")}` });
    }
    const p = store.createProject({
      theme,
      tone,
      visualStyle,
      durationMinutes,
      aspectRatio,
      characters,
    });
    res.status(201).json(p);
  }),
);

router.get("/projects/:id", (req, res) => {
  const p = store.getProject(req.params.id);
  if (!p) return res.status(404).json({ error: "作品不存在" });
  res.json(p);
});

router.put("/projects/:id", (req, res) => {
  const p = store.getProject(req.params.id);
  if (!p) return res.status(404).json({ error: "作品不存在" });
  const { title, hashtags, caption, characters, publishSettings } =
    req.body || {};
  const patch = {};
  if (typeof title === "string") patch.title = title;
  if (Array.isArray(hashtags)) patch.hashtags = hashtags;
  if (typeof caption === "string") patch.caption = caption;
  if (Array.isArray(characters)) patch.characters = characters.slice(0, 6);
  if (publishSettings && typeof publishSettings === "object") {
    patch.publishSettings = { ...p.publishSettings, ...publishSettings };
  }
  res.json(store.updateProject(req.params.id, patch));
});

router.delete("/projects/:id", (req, res) => {
  if (!store.deleteProject(req.params.id))
    return res.status(404).json({ error: "作品不存在" });
  res.json({ ok: true });
});

// ---------- 剧本生成（大纲 + 分段扩写） ----------
router.post(
  "/projects/:id/generate-script",
  asyncHandler(async (req, res) => {
    const p = store.getProject(req.params.id);
    if (!p) return res.status(404).json({ error: "作品不存在" });
    store.updateProject(p.id, { status: "writing" });
    try {
      const { outline, scenes } = await scriptgen.generateScript(p, (prog) => {
        // 进度先写进作品状态，前端轮询详情即可看到
        store.updateProject(p.id, { scriptProgress: prog });
      });
      const updated = store.updateProject(p.id, {
        status: "ready",
        outline,
        scenes,
        title: outline.title || p.title,
        hook: outline.hook || p.hook,
        caption: outline.caption || p.caption,
        hashtags: outline.hashtags || p.hashtags,
        scriptProgress: null,
      });
      res.json(updated);
    } catch (e) {
      store.updateProject(p.id, {
        status: "error",
        scriptProgress: null,
        scriptError: e.message,
      });
      throw e;
    }
  }),
);

// 单幕重写旁白
router.put("/projects/:id/scenes/:idx", (req, res) => {
  const p = store.getProject(req.params.id);
  if (!p) return res.status(404).json({ error: "作品不存在" });
  const idx = parseInt(req.params.idx, 10);
  const s = p.scenes[idx];
  if (!s) return res.status(404).json({ error: "场景不存在" });
  const { narration, imagePromptCn, stage } = req.body || {};
  if (typeof narration === "string") s.narration = narration;
  if (typeof imagePromptCn === "string") s.imagePromptCn = imagePromptCn;
  if (typeof stage === "string") s.stage = stage;
  store.updateProject(p.id, { scenes: p.scenes });
  res.json(s);
});

// ---------- 图片 ----------
async function renderSceneImage(p, idx) {
  const s = p.scenes[idx];
  if (!s) throw Object.assign(new Error("场景不存在"), { status: 404 });
  if (!s.imagePrompt) {
    // 英文提示词自动生成（只读）：中文描述 → 英文
    s.imagePrompt = await scriptgen.translatePromptCn(
      s.imagePromptCn || s.narration,
      p,
    );
  }
  const fullPrompt = imageMod.buildImagePrompt({
    descriptionEn: s.imagePrompt,
    visualStyle: p.visualStyle,
    aspectRatio: p.aspectRatio,
    characters: p.characters,
  });
  const dir = store.projectAssetDir(p.id);
  const outPath = path.join(dir, "images", `scene-${idx}.png`);
  await imageMod.generateImage({
    prompt: fullPrompt,
    aspectRatio: p.aspectRatio,
    outPath,
  });
  s.imagePath = `${p.id}/images/scene-${idx}.png`;
  store.updateProject(p.id, { scenes: p.scenes });
  return s;
}

router.post(
  "/projects/:id/scenes/:idx/image",
  asyncHandler(async (req, res) => {
    const p = store.getProject(req.params.id);
    if (!p) return res.status(404).json({ error: "作品不存在" });
    const s = await renderSceneImage(p, parseInt(req.params.idx, 10));
    res.json(s);
  }),
);

// 中文重绘：输入中文画面描述，英文提示词自动生成只读
router.post(
  "/projects/:id/scenes/:idx/regenerate-cn",
  asyncHandler(async (req, res) => {
    const p = store.getProject(req.params.id);
    if (!p) return res.status(404).json({ error: "作品不存在" });
    const idx = parseInt(req.params.idx, 10);
    const s = p.scenes[idx];
    if (!s) return res.status(404).json({ error: "场景不存在" });
    const { descriptionCn } = req.body || {};
    if (!descriptionCn || typeof descriptionCn !== "string") {
      return res
        .status(400)
        .json({ error: "请填写中文画面描述（descriptionCn）" });
    }
    s.imagePromptCn = descriptionCn;
    s.imagePrompt = await scriptgen.translatePromptCn(descriptionCn, p);
    store.updateProject(p.id, { scenes: p.scenes });
    const updated = await renderSceneImage(p, idx);
    res.json(updated);
  }),
);

// 一键补齐全部缺失图片（串行，避免图片接口限流）
router.post(
  "/projects/:id/images/fill",
  asyncHandler(async (req, res) => {
    const p = store.getProject(req.params.id);
    if (!p) return res.status(404).json({ error: "作品不存在" });
    const failed = [];
    for (let i = 0; i < p.scenes.length; i++) {
      if (p.scenes[i].imagePath) continue;
      try {
        await renderSceneImage(p, i);
      } catch (e) {
        failed.push({ idx: i, error: e.message });
      }
    }
    res.json({
      ok: failed.length === 0,
      failed,
      project: store.getProject(p.id),
    });
  }),
);

// ---------- 配音（Breeze TTS 2，串行） ----------
router.post(
  "/projects/:id/scenes/:idx/audio",
  asyncHandler(async (req, res) => {
    const p = store.getProject(req.params.id);
    if (!p) return res.status(404).json({ error: "作品不存在" });
    const idx = parseInt(req.params.idx, 10);
    const s = p.scenes[idx];
    if (!s) return res.status(404).json({ error: "场景不存在" });
    const voiceId = (req.body || {}).voiceId || config.breeze.voiceId;
    const dir = store.projectAssetDir(p.id);
    const outPath = path.join(dir, "audio", `scene-${idx}.mp3`);
    await tts.synthesize({ text: s.narration, voiceId, outPath });
    s.audioPath = `${p.id}/audio/scene-${idx}.mp3`;
    store.updateProject(p.id, { scenes: p.scenes });
    res.json(s);
  }),
);

router.post(
  "/projects/:id/audio/fill",
  asyncHandler(async (req, res) => {
    const p = store.getProject(req.params.id);
    if (!p) return res.status(404).json({ error: "作品不存在" });
    const voiceId = (req.body || {}).voiceId || config.breeze.voiceId;
    const dir = store.projectAssetDir(p.id);
    const failed = [];
    for (let i = 0; i < p.scenes.length; i++) {
      const s = p.scenes[i];
      if (s.audioPath) continue;
      try {
        const outPath = path.join(dir, "audio", `scene-${i}.mp3`);
        await tts.synthesize({ text: s.narration, voiceId, outPath });
        s.audioPath = `${p.id}/audio/scene-${i}.mp3`;
      } catch (e) {
        failed.push({ idx: i, error: e.message });
      }
    }
    store.updateProject(p.id, { scenes: p.scenes });
    res.json({
      ok: failed.length === 0,
      failed,
      project: store.getProject(p.id),
    });
  }),
);

// ---------- 导出 ----------
// 完整配音合成一个 MP3
router.get(
  "/projects/:id/export/audio",
  asyncHandler(async (req, res) => {
    const p = store.getProject(req.params.id);
    if (!p) return res.status(404).json({ error: "作品不存在" });
    const missing = [];
    const files = [];
    p.scenes.forEach((s, i) => {
      if (
        s.audioPath &&
        fs.existsSync(path.join(config.assetsDir, s.audioPath))
      ) {
        files.push(path.join(config.assetsDir, s.audioPath));
      } else missing.push(i + 1);
    });
    if (!files.length)
      return res
        .status(400)
        .json({ error: "没有可用的配音", missingScenes: missing });
    const dir = store.projectAssetDir(p.id);
    const outPath = path.join(dir, "exports", "full-audio.mp3");
    await exporter.mergeAudio(files, outPath);
    res.json({
      file: `${p.id}/exports/full-audio.mp3`,
      missingScenes: missing,
    });
  }),
);

// 视频导出：开始任务（异步，轮询进度）
router.post(
  "/projects/:id/export/video/start",
  asyncHandler(async (req, res) => {
    const p = store.getProject(req.params.id);
    if (!p) return res.status(404).json({ error: "作品不存在" });
    if (!p.scenes.length)
      return res.status(400).json({ error: "还没有剧本，先生成剧本" });
    const jobId = `${p.id}-${Date.now()}`;
    videoJobs.set(jobId, {
      jobId,
      projectId: p.id,
      status: "running",
      done: 0,
      total: p.scenes.length,
      stage: "开始",
    });
    exporter
      .renderVideo(p, (prog) => {
        videoJobs.set(jobId, {
          jobId,
          projectId: p.id,
          status: "running",
          ...prog,
        });
      })
      .then((relPath) => {
        videoJobs.set(jobId, {
          jobId,
          projectId: p.id,
          status: "done",
          done: p.scenes.length,
          total: p.scenes.length,
          stage: "完成",
          file: relPath,
        });
      })
      .catch((e) => {
        videoJobs.set(jobId, {
          jobId,
          projectId: p.id,
          status: "error",
          stage: "失败",
          error: e.message,
        });
      });
    res.status(202).json({ jobId });
  }),
);

router.get("/projects/:id/export/video/:jobId", (req, res) => {
  const job = videoJobs.get(req.params.jobId);
  if (!job || job.projectId !== req.params.id)
    return res.status(404).json({ error: "任务不存在" });
  res.json(job);
});

// 素材清单（txt）
router.get("/projects/:id/material-list", (req, res) => {
  const p = store.getProject(req.params.id);
  if (!p) return res.status(404).json({ error: "作品不存在" });
  res.type("text/plain; charset=utf-8").send(exporter.materialList(p));
});

// 打包 ZIP：全部图片 + 素材清单
router.get(
  "/projects/:id/export/zip",
  asyncHandler(async (req, res) => {
    const p = store.getProject(req.params.id);
    if (!p) return res.status(404).json({ error: "作品不存在" });
    const dir = store.projectAssetDir(p.id);
    const outPath = path.join(dir, "exports", `assets-${Date.now()}.zip`);
    const result = await exporter.exportZip(p, outPath);
    res.json({
      file: `${p.id}/exports/${path.basename(outPath)}`,
      missingImageScenes: result.missingImageScenes,
      missingAudioScenes: result.missingAudioScenes,
    });
  }),
);

// ---------- 发布设置 ----------
// BGM 试听（内置四轨，ffmpeg 现场合成）
router.get(
  "/bgm/:track",
  asyncHandler(async (req, res) => {
    const track = req.params.track;
    if (!["温情", "励志", "遗憾", "爽文"].includes(track)) {
      return res
        .status(400)
        .json({ error: "内置曲目只有：温情 / 励志 / 遗憾 / 爽文" });
    }
    const file = await exporter.ensureBgmTrack(track);
    res.sendFile(file);
  }),
);

// 上传自己的 BGM（JSON base64：{ name, data }）
router.post("/projects/:id/bgm/upload", (req, res) => {
  const p = store.getProject(req.params.id);
  if (!p) return res.status(404).json({ error: "作品不存在" });
  const { name, data } = req.body || {};
  if (!name || !data)
    return res.status(400).json({ error: "需要 name 和 base64 的 data" });
  const buf = Buffer.from(data, "base64");
  if (buf.length > 15 * 1024 * 1024)
    return res.status(400).json({ error: "音频不能超过 15MB" });
  const ext = path.extname(name).toLowerCase() || ".mp3";
  if (![".mp3", ".wav", ".m4a", ".aac", ".ogg"].includes(ext)) {
    return res
      .status(400)
      .json({ error: "只支持 mp3 / wav / m4a / aac / ogg" });
  }
  const dir = store.projectAssetDir(p.id);
  const rel = `${p.id}/bgm-custom${ext}`;
  fs.mkdirSync(path.dirname(path.join(config.assetsDir, rel)), {
    recursive: true,
  });
  fs.writeFileSync(path.join(config.assetsDir, rel), buf);
  const settings = {
    ...p.publishSettings,
    bgm: { ...(p.publishSettings.bgm || {}), customAudioPath: rel },
  };
  store.updateProject(p.id, { publishSettings: settings });
  res.json({ customAudioPath: rel });
});

// LLM 直通测试（只返回文本，不写库；方便验证提供商配置）
router.post(
  "/llm/test",
  asyncHandler(async (req, res) => {
    const { prompt } = req.body || {};
    const text = await generateText({
      system: "你是一个简短回答问题的助手。",
      user: prompt || "用一句话介绍你自己。",
      json: false,
    });
    res.json({ provider: config.llm.provider, model: config.llm.model, text });
  }),
);

module.exports = router;
