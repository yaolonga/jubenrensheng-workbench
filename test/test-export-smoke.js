// ffmpeg 冒烟测试：音频合成 + 视频渲染 + BGM + 剪映素材包。
// 用法：node test/test-export-smoke.js（本机没有 ffmpeg 时跳过，退出 0）
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const config = require("../src/config");
const exporter = require("../src/exporter");

const TMP = path.join(__dirname, "smoke-tmp");

async function main() {
  if (!(await exporter.ffmpegAvailable())) {
    console.log("SKIP：本机没有 ffmpeg，跳过导出冒烟测试");
    return;
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.mkdirSync(TMP, { recursive: true });

  // 造 2 张图 + 2 段 2 秒音频
  const img1 = path.join(TMP, "img1.png");
  const img2 = path.join(TMP, "img2.png");
  await exporter.run(config.ffmpegPath, [
    "-f",
    "lavfi",
    "-i",
    "color=c=0x336699:s=720x1280:d=1",
    "-frames:v",
    "1",
    "-y",
    img1,
  ]);
  await exporter.run(config.ffmpegPath, [
    "-f",
    "lavfi",
    "-i",
    "color=c=0x993366:s=720x1280:d=1",
    "-frames:v",
    "1",
    "-y",
    img2,
  ]);
  const a1 = path.join(TMP, "a1.mp3");
  const a2 = path.join(TMP, "a2.mp3");
  await exporter.run(config.ffmpegPath, [
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=2",
    "-y",
    a1,
  ]);
  await exporter.run(config.ffmpegPath, [
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=660:duration=2",
    "-y",
    a2,
  ]);

  // 1. BGM 合成
  const bgm = await exporter.ensureBgmTrack("温情");
  assert.ok(fs.statSync(bgm).size > 1000, "BGM 应生成");
  console.log("ok BGM 合成：", path.relative(config.assetsDir, bgm));

  // 2. 完整配音合成
  const merged = path.join(TMP, "full.mp3");
  await exporter.mergeAudio([a1, a2], merged);
  const mergedDur = await exporter.probeDuration(merged);
  assert.ok(
    mergedDur > 3.5 && mergedDur < 4.5,
    `合成音频应约 4 秒，实际 ${mergedDur}`,
  );
  console.log(`ok 完整配音合成：${mergedDur.toFixed(2)}s`);

  // 3. 视频渲染（2 幕 + 开场 + BGM）
  const pid = "test-smoke";
  const dir = path.join(config.assetsDir, pid);
  fs.mkdirSync(path.join(dir, "images"), { recursive: true });
  fs.mkdirSync(path.join(dir, "audio"), { recursive: true });
  fs.copyFileSync(img1, path.join(dir, "images", "scene-0.png"));
  fs.copyFileSync(img2, path.join(dir, "images", "scene-1.png"));
  fs.copyFileSync(a1, path.join(dir, "audio", "scene-0.mp3"));
  fs.copyFileSync(a2, path.join(dir, "audio", "scene-1.mp3"));
  const project = {
    id: pid,
    title: "冒烟测试",
    hook: "今天你要体验的人生副本是：冒烟测试。",
    tone: "扎心现实",
    visualStyle: "2D动漫",
    durationMinutes: 1,
    aspectRatio: "9:16",
    scenes: [
      {
        idx: 0,
        narration: "今天你要体验的人生，是从一声啼哭开始的。",
        imagePromptCn: "产房",
        stage: "开局",
        imagePath: `${pid}/images/scene-0.png`,
        audioPath: `${pid}/audio/scene-0.mp3`,
      },
      {
        idx: 1,
        narration: "小巷里长大的你，清瘦温和，爱笑也爱跑。",
        imagePromptCn: "老巷子",
        stage: "开局",
        imagePath: `${pid}/images/scene-1.png`,
        audioPath: `${pid}/audio/scene-1.mp3`,
      },
    ],
    publishSettings: {
      bgm: { enabled: true, track: "温情", volume: 0.5 },
      transition: "fade",
      opening: true,
    },
  };
  const stages = [];
  const rel = await exporter.renderVideo(project, (p) => stages.push(p.stage));
  const videoPath = path.join(config.assetsDir, rel);
  assert.ok(
    fs.existsSync(videoPath) && fs.statSync(videoPath).size > 10000,
    "视频应生成",
  );
  const vdur = await exporter.probeDuration(videoPath);
  // 开场 0.4*2 + 定格 2.2 + 两幕各 2 秒 ≈ 7 秒
  assert.ok(vdur > 6 && vdur < 8.5, `视频应约 7 秒，实际 ${vdur}`);
  assert.ok(stages.length >= 3, "应有渲染进度");
  console.log(
    `ok 视频渲染：${vdur.toFixed(2)}s，720x1280，含开场快切 + 定格 + BGM，进度 ${stages.length} 步`,
  );

  // 抽一帧（开场定格处，应有标题 + 钩子字幕），供人工核对中文烧录
  const frame = "/tmp/smoke-hook-frame.png";
  await exporter.run(config.ffmpegPath, [
    "-ss",
    "2",
    "-i",
    videoPath,
    "-frames:v",
    "1",
    "-y",
    frame,
  ]);
  console.log(
    "ok 抽帧：",
    frame,
    "（请人工看一眼中文标题/钩子字幕是否正常显示）",
  );

  // 4. 剪映素材包 ZIP（图片 + 配音 + 素材清单）
  const zipPath = path.join(TMP, "jianying.zip");
  const zipRes = await exporter.exportZip(project, zipPath);
  assert.deepStrictEqual(zipRes.missingImageScenes, []);
  assert.deepStrictEqual(zipRes.missingAudioScenes, []);
  const list = await exporter.runCapture("unzip", ["-l", zipPath]);
  assert.ok(
    list.includes("第1幕.png") && list.includes("第2幕.png"),
    "ZIP 应含两张图",
  );
  assert.ok(
    list.includes("第1幕.mp3") && list.includes("第2幕.mp3"),
    "ZIP 应含两段配音",
  );
  assert.ok(list.includes("素材清单.txt"), "ZIP 应含素材清单");
  console.log("ok 剪映素材包 ZIP：图片 + 配音 + 素材清单都在");

  // 清理
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log("导出冒烟测试通过");
}

main().catch((e) => {
  console.error("测试失败：", e);
  process.exit(1);
});
