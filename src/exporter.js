// 导出：完整配音合成、视频渲染（ffmpeg）、BGM 合成、素材清单、打包 ZIP。
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const archiver = require("archiver");
const config = require("./config");
const { projectAssetDir } = require("./store");

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], ...opts });
    let err = "";
    p.stderr.on("data", (d) => {
      err += d.toString();
    });
    p.on("error", (e) => reject(new Error(`${cmd} 启动失败：${e.message}`)));
    p.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} 退出码 ${code}：${err.slice(-1500)}`));
    });
  });
}

function runCapture(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => {
      out += d.toString();
    });
    p.stderr.on("data", (d) => {
      err += d.toString();
    });
    p.on("error", (e) => reject(new Error(`${cmd} 启动失败：${e.message}`)));
    p.on("close", (code) => {
      if (code === 0) resolve(out);
      else reject(new Error(`${cmd} 退出码 ${code}：${err.slice(-1000)}`));
    });
  });
}

async function ffmpegAvailable() {
  try {
    await runCapture(config.ffmpegPath, ["-version"]);
    return true;
  } catch {
    return false;
  }
}

async function probeDuration(file) {
  try {
    const out = await runCapture(config.ffprobePath, [
      "-v",
      "quiet",
      "-show_entries",
      "format=duration",
      "-of",
      "json",
      file,
    ]);
    const d = parseFloat(JSON.parse(out)?.format?.duration);
    return Number.isFinite(d) && d > 0 ? d : null;
  } catch {
    return null;
  }
}

// 旁白估算时长：中文约 4.2 字/秒，最少 3 秒。
function estimateDuration(narration) {
  const chars = (narration || "").replace(/\s/g, "").length;
  return Math.max(3, chars / 4.2);
}

function dims(aspectRatio) {
  return aspectRatio === "16:9" ? { w: 1280, h: 720 } : { w: 720, h: 1280 };
}

// 中文按字折行（竖屏每行 13 字、横屏每行 24 字），供 drawtext 用。
function wrapText(text, charsPerLine) {
  const chars = [...(text || "")];
  const lines = [];
  for (let i = 0; i < chars.length; i += charsPerLine) {
    lines.push(chars.slice(i, i + charsPerLine).join(""));
  }
  return lines.join("\n") || " ";
}

// ---- BGM：ffmpeg 合成内置四轨（和弦垫音，60 秒循环） ----
const BGM_CHORDS = {
  温情: [261.63, 329.63, 392.0],
  励志: [196.0, 246.94, 293.66, 392.0],
  遗憾: [220.0, 261.63, 329.63],
  爽文: [293.66, 369.99, 440.0],
};

async function ensureBgmTrack(track) {
  const dir = path.join(config.assetsDir, "bgm");
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, `${track}.mp3`);
  if (fs.existsSync(out) && fs.statSync(out).size > 1000) return out;
  const freqs = BGM_CHORDS[track] || BGM_CHORDS["温情"];
  const inputs = freqs
    .map((f) => ["-f", "lavfi", "-i", `sine=frequency=${f}:duration=60`])
    .flat();
  const labels = freqs.map((_, i) => `[${i}:a]`).join("");
  const filter = `${labels}amix=inputs=${freqs.length}:normalize=0,volume=0.22,afade=t=in:st=0:d=3,afade=t=out:st=57:d=3`;
  await run(config.ffmpegPath, [
    ...inputs,
    "-filter_complex",
    filter,
    "-y",
    out,
  ]);
  return out;
}

// ---- 完整配音：多段 MP3 合成一个 ----
async function mergeAudio(files, outPath) {
  const listFile = outPath + ".list.txt";
  const lines = files
    .map((f) => `file '${f.replace(/'/g, "'\\''")}'`)
    .join("\n");
  fs.writeFileSync(listFile, lines);
  try {
    await run(config.ffmpegPath, [
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      listFile,
      "-c:a",
      "libmp3lame",
      "-q:a",
      "3",
      "-y",
      outPath,
    ]);
  } finally {
    fs.unlinkSync(listFile);
  }
  return outPath;
}

// ---- 视频导出 ----
async function renderVideo(project, onProgress) {
  if (!(await ffmpegAvailable())) {
    throw new Error(
      "未找到 ffmpeg：请先安装 ffmpeg（视频导出需要），或只使用音频导出",
    );
  }
  const { w, h } = dims(project.aspectRatio);
  const dir = projectAssetDir(project.id);
  const workDir = path.join(dir, "exports", "work");
  fs.mkdirSync(workDir, { recursive: true });
  const outPath = path.join(dir, "exports", `video-${Date.now()}.mp4`);
  const scenes = project.scenes || [];
  const settings = project.publishSettings || {};
  const total = scenes.length + (settings.opening ? 7 : 0);
  let done = 0;
  const tick = (stage) => {
    done += 1;
    if (onProgress) onProgress({ done, total, stage });
  };

  const clips = [];
  const fontOpt = `fontfile=${config.fontPath.replace(/:/g, "\\:")}`;
  const charsPerLine = project.aspectRatio === "16:9" ? 24 : 13;
  const fontSize = project.aspectRatio === "16:9" ? 40 : 44;

  // 场景图片缺失时用纯色底图
  const blankImage = path.join(workDir, "blank.png");
  if (!fs.existsSync(blankImage)) {
    await run(config.ffmpegPath, [
      "-f",
      "lavfi",
      "-i",
      `color=c=0x1a1a1a:s=${w}x${h}:d=1`,
      "-frames:v",
      "1",
      "-y",
      blankImage,
    ]);
  }

  async function renderClip({
    image,
    audio,
    duration,
    subtitle,
    name,
    zoom = true,
  }) {
    const clip = path.join(workDir, `${name}.mp4`);
    const txtFile = path.join(workDir, `${name}.txt`);
    const frames = Math.max(1, Math.round(duration * 25));
    const vf = [
      `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`,
      zoom
        ? `zoompan=z='min(zoom+0.0006,1.12)':d=${frames}:s=${w}x${h}:fps=25`
        : "fps=25",
      settings.transition === "fade"
        ? `fade=t=in:st=0:d=0.3,fade=t=out:st=${Math.max(0, duration - 0.3)}:d=0.3`
        : "",
    ]
      .filter(Boolean)
      .join(",");
    const args = ["-y", "-loop", "1", "-i", image || blankImage];
    let filter = `[0:v]${vf}`;
    if (subtitle) {
      fs.writeFileSync(txtFile, wrapText(subtitle, charsPerLine));
      filter += `,drawtext=${fontOpt}:textfile='${txtFile.replace(/'/g, "'\\''")}':fontsize=${fontSize}:fontcolor=white:borderw=2:bordercolor=black@0.6:x=(w-text_w)/2:y=h-${project.aspectRatio === "16:9" ? 110 : 170}[v]`;
    } else {
      filter += "[v]";
    }
    if (audio) {
      args.push("-i", audio);
      filter += `;[1:a]afade=t=in:st=0:d=0.2,afade=t=out:st=${Math.max(0, duration - 0.2)}:d=0.2[a]`;
      args.push("-filter_complex", filter, "-map", "[v]", "-map", "[a]");
    } else {
      args.push("-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo");
      filter += `;[1:a]atrim=0:${duration},asetpts=PTS-STARTPTS[a]`;
      args.push("-filter_complex", filter, "-map", "[v]", "-map", "[a]");
    }
    args.push(
      "-t",
      String(duration),
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-shortest",
      clip,
    );
    await run(config.ffmpegPath, args);
    return clip;
  }

  // 开场：前 6 幕快切 0.4 秒，再定格钩子 + 标题约 2.2 秒
  if (settings.opening) {
    for (let i = 0; i < Math.min(6, scenes.length); i++) {
      const s = scenes[i];
      clips.push(
        await renderClip({
          image: s.imagePath ? path.join(config.assetsDir, s.imagePath) : null,
          audio: null,
          duration: 0.4,
          subtitle: null,
          name: `open${i}`,
          zoom: false,
        }),
      );
      tick("开场快切");
    }
    clips.push(
      await renderClip({
        image: scenes[0]?.imagePath
          ? path.join(config.assetsDir, scenes[0].imagePath)
          : null,
        audio: null,
        duration: 2.2,
        subtitle: `${project.title}\n${project.hook || ""}`,
        name: "hook",
        zoom: false,
      }),
    );
    tick("开场定格");
  }

  // 逐幕
  for (const s of scenes) {
    const imgPath = s.imagePath
      ? path.join(config.assetsDir, s.imagePath)
      : null;
    const audioPath = s.audioPath
      ? path.join(config.assetsDir, s.audioPath)
      : null;
    let dur = audioPath ? await probeDuration(audioPath) : null;
    if (!dur) dur = estimateDuration(s.narration);
    clips.push(
      await renderClip({
        image: imgPath,
        audio: audioPath,
        duration: dur,
        subtitle: s.narration,
        name: `s${s.idx}`,
      }),
    );
    tick(`第 ${s.idx + 1}/${scenes.length} 幕`);
  }

  // 拼接 + BGM 混音
  const listFile = path.join(workDir, "concat.txt");
  fs.writeFileSync(
    listFile,
    clips.map((c) => `file '${c.replace(/'/g, "'\\''")}'`).join("\n"),
  );
  const bgm = settings.bgm || {};
  const args = ["-y", "-f", "concat", "-safe", "0", "-i", listFile];
  if (bgm.enabled) {
    const trackPath = bgm.customAudioPath
      ? path.join(config.assetsDir, bgm.customAudioPath)
      : await ensureBgmTrack(bgm.track || "温情");
    args.push("-stream_loop", "-1", "-i", trackPath);
    const vol = 0.05 + (bgm.volume ?? 0.5) * 0.15; // BGM 始终低于旁白
    // 旁白做侧链，BGM 在有旁白时再压低（ducking）
    const filter = `[1:a]volume=${vol.toFixed(3)}[bgm];[bgm][0:a]sidechaincompress=threshold=0.02:ratio=6:attack=200:release=500[ducked];[0:a][ducked]amix=inputs=2:normalize=0[aout]`;
    args.push("-filter_complex", filter, "-map", "0:v", "-map", "[aout]");
  } else {
    args.push("-map", "0:v", "-map", "0:a");
  }
  args.push(
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-shortest",
    outPath,
  );
  await run(config.ffmpegPath, args);
  return path.relative(config.assetsDir, outPath);
}

// ---- 素材清单 ----
function materialList(project) {
  const lines = [];
  lines.push(`标题：${project.title}`);
  lines.push(`钩子：${project.hook || ""}`);
  lines.push(`发布文案：${project.caption || ""}`);
  lines.push(`标签：${(project.hashtags || []).join(" ")}`);
  lines.push(
    `基调：${project.tone}｜风格：${project.visualStyle}｜时长：${project.durationMinutes} 分钟｜比例：${project.aspectRatio}`,
  );
  lines.push("");
  for (const s of project.scenes || []) {
    lines.push(`第 ${s.idx + 1} 幕`);
    lines.push(`旁白：${s.narration}`);
    lines.push(`画面：${s.imagePromptCn || ""}`);
    lines.push(
      `图片：${s.imagePath ? "有" : "缺"}｜配音：${s.audioPath ? "有" : "缺"}`,
    );
    lines.push("");
  }
  return lines.join("\n");
}

// ---- 一键导出剪映：素材包 ZIP（全部图片 + 全部配音 + 素材清单字幕） ----
// 注意：这只是剪映用的素材包，不是剪映工程文件；导入剪映后按清单顺序剪辑。
async function exportZip(project, outPath) {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(outPath);
    const archive = archiver("zip", { zlib: { level: 9 } });
    const missingImageScenes = [];
    const missingAudioScenes = [];
    output.on("close", () =>
      resolve({ outPath, missingImageScenes, missingAudioScenes }),
    );
    archive.on("error", reject);
    archive.pipe(output);
    for (const s of project.scenes || []) {
      if (s.imagePath) {
        const abs = path.join(config.assetsDir, s.imagePath);
        if (fs.existsSync(abs)) {
          archive.file(abs, { name: `${project.title}-第${s.idx + 1}幕.png` });
        } else missingImageScenes.push(s.idx + 1);
      } else missingImageScenes.push(s.idx + 1);
      if (s.audioPath) {
        const abs = path.join(config.assetsDir, s.audioPath);
        if (fs.existsSync(abs)) {
          archive.file(abs, { name: `${project.title}-第${s.idx + 1}幕.mp3` });
        } else missingAudioScenes.push(s.idx + 1);
      } else missingAudioScenes.push(s.idx + 1);
    }
    archive.append(materialList(project), {
      name: `${project.title}-素材清单.txt`,
    });
    archive.finalize();
  });
}

module.exports = {
  run,
  runCapture,
  ffmpegAvailable,
  probeDuration,
  estimateDuration,
  ensureBgmTrack,
  mergeAudio,
  renderVideo,
  materialList,
  exportZip,
  dims,
};
