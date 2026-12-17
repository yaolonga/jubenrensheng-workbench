// 前端：作品库 / 新建 / 详情播放器 / 故事板 / 发布设置 / 导出
const $ = (s) => document.querySelector(s);
let current = null; // 当前作品详情
let curScene = 0;
let playing = false;
let audioEl = null;
let openingTimer = null;

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `请求失败 HTTP ${res.status}`);
  return data;
}

function esc(s) {
  return String(s ?? "").replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
}

// ---------- 健康检查 ----------
async function checkHealth() {
  try {
    const h = await api("/api/health");
    const el = $("#health");
    el.textContent = `服务正常｜大模型：${h.llmProvider}${h.llmConfigured ? "（已配 key）" : "（未配 key，先配 .env）"}｜图片：${h.imageConfigured ? "已配" : "未配"}｜配音：${h.breezeConfigured ? "已配" : "未配"}｜ffmpeg：${h.ffmpeg ? "可用" : "不可用（视频导出需要安装）"}`;
    el.title = el.textContent;
    el.classList.toggle("bad", !h.llmConfigured);
  } catch (e) {
    const el = $("#health");
    el.textContent = "服务异常：" + e.message;
    el.title = el.textContent;
    el.classList.add("bad");
  }
}

// ---------- 角色表单 ----------
function charRow(c = {}) {
  const d = document.createElement("div");
  d.className = "charRow";
  d.innerHTML = `
    <input class="cName" placeholder="名字，如：你 / 兄弟" value="${esc(c.name || "")}">
    <select class="cGender">
      <option ${c.gender === "女" ? "selected" : ""}>男</option>
      <option ${c.gender === "女" ? "selected" : ""}>女</option>
    </select>
    <input class="cApp" placeholder="长相，如：圆脸、温和眼睛、短黑发" value="${esc(c.appearance || "")}">
    <input class="cCloth" placeholder="常穿衣服，如：褪色蓝夹克" value="${esc(c.clothing || "")}">`;
  return d;
}

function readChars(container) {
  const out = [];
  container.querySelectorAll(".charRow").forEach((row) => {
    const name = row.querySelector(".cName").value.trim();
    const appearance = row.querySelector(".cApp").value.trim();
    const clothing = row.querySelector(".cCloth").value.trim();
    if (!name && !appearance && !clothing) return;
    out.push({
      name,
      gender: row.querySelector(".cGender").value,
      appearance,
      clothing,
    });
  });
  return out.slice(0, 6);
}

// ---------- 作品库 ----------
async function loadProjects() {
  const list = await api("/api/projects");
  const box = $("#projectList");
  box.innerHTML = "";
  if (!list.length) {
    box.innerHTML = '<p class="hint">还没有作品，先在上面新建一个。</p>';
    return;
  }
  for (const p of list) {
    const d = document.createElement("div");
    d.className = "proj";
    d.innerHTML = `
      ${p.cover ? `<img src="/assets/${esc(p.cover)}" alt="">` : '<div class="cover noimg"></div>'}
      <div class="t">${esc(p.title)}</div>
      <div class="m">${esc(p.tone)}｜${esc(p.visualStyle)}｜${esc(p.aspectRatio)}｜${p.sceneCount} 幕｜图 ${p.imageCount}/${p.sceneCount}｜音 ${p.audioCount}/${p.sceneCount}｜${esc(p.status)}</div>`;
    d.onclick = () => openDetail(p.id);
    box.appendChild(d);
  }
}

// ---------- 新建 ----------
function initCreate() {
  $("#fDur").oninput = (e) => {
    $("#fDurLabel").textContent = `${e.target.value} 分钟`;
  };
  const list = $("#charList");
  list.appendChild(
    charRow({
      name: "你",
      gender: "男",
      appearance: "圆脸、温和眼睛、短黑发",
      clothing: "褪色蓝夹克",
    }),
  );
  list.appendChild(
    charRow({
      name: "她",
      gender: "女",
      appearance: "长发、眼睛亮亮的、爱笑",
      clothing: "白裙",
    }),
  );
  $("#addCharBtn").onclick = () => {
    if (list.children.length >= 6) {
      alert("最多 6 个角色");
      return;
    }
    list.appendChild(charRow());
  };
  $("#createForm").onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    btn.textContent = "正在生成剧本（大纲 + 分段扩写）…";
    try {
      const p = await api("/api/projects", {
        method: "POST",
        body: {
          theme: $("#fTheme").value.trim(),
          tone: $("#fTone").value,
          visualStyle: $("#fStyle").value,
          durationMinutes: parseInt($("#fDur").value, 10),
          aspectRatio: $("#fRatio").value,
          characters: readChars(list),
        },
      });
      await api(`/api/projects/${p.id}/generate-script`, { method: "POST" });
      await loadProjects();
      openDetail(p.id);
    } catch (err) {
      alert("生成失败：" + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "生成剧本";
    }
  };
}

// ---------- 详情 ----------
async function openDetail(id) {
  current = await api(`/api/projects/${id}`);
  curScene = 0;
  stopPlayback();
  $("#libraryView").hidden = true;
  $("#detailView").hidden = false;
  renderDetail();
  setActiveView("detail");
  window.scrollTo({ top: 0 });
}

function renderDetail() {
  const p = current;
  $("#dTitle").textContent = p.title;
  $("#dMeta").textContent =
    `${p.tone}｜${p.visualStyle}｜${p.durationMinutes} 分钟｜${p.aspectRatio}｜${p.scenes.length} 幕｜图 ${p.scenes.filter((s) => s.imagePath).length}/${p.scenes.length}｜音 ${p.scenes.filter((s) => s.audioPath).length}/${p.scenes.length}｜${p.status}`;
  $("#dHook").textContent = p.hook || "";
  const player = $("#player");
  player.classList.toggle("horizontal", p.aspectRatio === "16:9");
  player.classList.toggle("vertical", p.aspectRatio !== "16:9");
  // 发布设置
  const s = p.publishSettings || {};
  $("#sBgmEnabled").checked = Boolean(s.bgm?.enabled);
  $("#sBgmTrack").value = s.bgm?.track || "温情";
  $("#sBgmVol").value = s.bgm?.volume ?? 0.5;
  $("#sTransition").value = s.transition || "fade";
  $("#sOpening").checked = s.opening !== false;
  // 角色
  const dc = $("#dCharList");
  dc.innerHTML = "";
  (p.characters || []).forEach((c) => dc.appendChild(charRow(c)));
  if (!p.characters?.length) dc.appendChild(charRow());
  renderScene(0);
  renderScenes();
}

function renderScene(i) {
  const p = current;
  if (!p.scenes.length) {
    $("#pSub").textContent = "还没有剧本";
    $("#pProgress").textContent = "";
    return;
  }
  curScene = Math.max(0, Math.min(p.scenes.length - 1, i));
  const s = p.scenes[curScene];
  const img = $("#pImg");
  img.src = s.imagePath ? `/assets/${s.imagePath}` : "";
  img.style.visibility = s.imagePath ? "visible" : "hidden";
  $("#pSub").textContent = s.narration;
  $("#pProgress").textContent = `第 ${curScene + 1}/${p.scenes.length} 幕`;
}

// 播放器：逐幕播配音，没有配音用浏览器语音兜底
function stopPlayback() {
  playing = false;
  clearTimeout(openingTimer);
  if (audioEl) {
    audioEl.pause();
    audioEl = null;
  }
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  const btn = $("#playBtn");
  if (btn) btn.textContent = "▶ 播放";
}

function speak(text, onend) {
  if (!("speechSynthesis" in window)) {
    onend();
    return;
  }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "zh-CN";
  u.rate = 1.05;
  u.onend = onend;
  u.onerror = onend;
  speechSynthesis.speak(u);
}

function playScene(i) {
  const p = current;
  if (!playing || !p.scenes.length || i >= p.scenes.length) {
    stopPlayback();
    return;
  }
  renderScene(i);
  const s = p.scenes[i];
  const next = () => setTimeout(() => playScene(i + 1), 400);
  if (s.audioPath) {
    audioEl = new Audio(`/assets/${s.audioPath}`);
    audioEl.onended = next;
    audioEl.onerror = () => speak(s.narration, next);
    audioEl.play().catch(() => speak(s.narration, next));
  } else {
    speak(s.narration, next);
  }
}

function initPlayer() {
  $("#playBtn").onclick = () => {
    if (playing) {
      stopPlayback();
      return;
    }
    playing = true;
    $("#playBtn").textContent = "■ 停止";
    const p = current;
    // 开场：前 6 幕快切 0.4 秒，再定格钩子 + 标题约 2.2 秒
    if (p.publishSettings?.opening !== false && p.scenes.length >= 6) {
      let i = 0;
      const flash = () => {
        if (!playing) return;
        if (i < 6) {
          renderScene(i);
          $("#pSub").textContent = "";
          i += 1;
          openingTimer = setTimeout(flash, 400);
        } else {
          const ov = $("#pOpening");
          ov.hidden = false;
          ov.innerHTML = `<div class="ot">${esc(p.title)}</div><div class="oh">${esc(p.hook || "")}</div>`;
          openingTimer = setTimeout(() => {
            ov.hidden = true;
            playScene(0);
          }, 2200);
        }
      };
      flash();
    } else {
      playScene(0);
    }
  };
  $("#prevBtn").onclick = () => {
    stopPlayback();
    renderScene(curScene - 1);
  };
  $("#nextBtn").onclick = () => {
    stopPlayback();
    renderScene(curScene + 1);
  };
  $("#backBtn").onclick = () => {
    stopPlayback();
    $("#detailView").hidden = true;
    $("#libraryView").hidden = false;
    setActiveView("library");
    loadProjects();
  };
}

// ---------- 故事板 ----------
function renderScenes() {
  const box = $("#sceneList");
  box.innerHTML = "";
  current.scenes.forEach((s, i) => {
    const d = document.createElement("div");
    d.className = "scene";
    d.innerHTML = `
<div class="row"><b>第 ${i + 1} 幕</b><span class="stage">${esc(s.stage || "")}</span>
<span>${s.imagePath ? "有图" : "无图"}｜${s.audioPath ? "有音" : "无音"}</span></div>
${s.imagePath ? `<img src="/assets/${esc(s.imagePath)}">` : ""}
<textarea class="sNarr" data-i="${i}">${esc(s.narration)}</textarea>
<label>中文画面描述
<textarea class="sDesc" data-i="${i}">${esc(s.imagePromptCn || "")}</textarea>
</label>
<div class="row">
<button data-act="save" data-i="${i}">保存旁白</button>
<button data-act="img" data-i="${i}">生成图片</button>
<button data-act="redraw" data-i="${i}">按中文描述重绘</button>
<button data-act="audio" data-i="${i}">生成配音</button>
<button data-act="play" data-i="${i}">试看这幕</button>
</div>
${s.imagePrompt ? `<p class="hint">英文提示词（自动生成，只读）：${esc(s.imagePrompt)}</p>` : ""}`;
    box.appendChild(d);
  });
  box.onclick = async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const i = parseInt(btn.dataset.i, 10);
    const act = btn.dataset.act;
    btn.disabled = true;
    try {
      if (act === "save") {
        const narr = box.querySelector(`.sNarr[data-i="${i}"]`).value;
        const desc = box.querySelector(`.sDesc[data-i="${i}"]`).value;
        current = await api(`/api/projects/${current.id}/scenes/${i}`, {
          method: "PUT",
          body: { narration: narr, imagePromptCn: desc },
        });
      } else if (act === "img") {
        current = await api(`/api/projects/${current.id}/scenes/${i}/image`, {
          method: "POST",
        });
      } else if (act === "redraw") {
        const desc = box.querySelector(`.sDesc[data-i="${i}"]`).value;
        current = await api(
          `/api/projects/${current.id}/scenes/${i}/regenerate-cn`,
          {
            method: "POST",
            body: { descriptionCn: desc },
          },
        );
      } else if (act === "audio") {
        current = await api(`/api/projects/${current.id}/scenes/${i}/audio`, {
          method: "POST",
        });
      } else if (act === "play") {
        stopPlayback();
        playing = true;
        $("#playBtn").textContent = "■ 停止";
        playScene(i);
        return;
      }
      renderDetail();
    } catch (err) {
      alert("失败：" + err.message);
    } finally {
      btn.disabled = false;
    }
  };
}

// ---------- 发布设置 & 导出 ----------
function initDetailActions() {
  $("#saveSettingsBtn").onclick = async () => {
    const s = {
      bgm: {
        enabled: $("#sBgmEnabled").checked,
        track: $("#sBgmTrack").value,
        volume: parseFloat($("#sBgmVol").value),
        customAudioPath: current.publishSettings?.bgm?.customAudioPath || null,
      },
      transition: $("#sTransition").value,
      opening: $("#sOpening").checked,
    };
    current = await api(`/api/projects/${current.id}`, {
      method: "PUT",
      body: { publishSettings: s },
    });
    alert("发布设置已保存");
  };
  $("#bgmPreviewBtn").onclick = () => {
    const a = $("#bgmAudio");
    a.src = `/api/bgm/${encodeURIComponent($("#sBgmTrack").value)}`;
    a.hidden = false;
    a.play().catch((e) => alert("试听失败：" + e.message));
  };
  $("#sBgmUpload").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 15 * 1024 * 1024) {
      alert("音频不能超过 15MB");
      return;
    }
    const buf = await f.arrayBuffer();
    const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
    try {
      current = await api(`/api/projects/${current.id}/bgm/upload`, {
        method: "POST",
        body: { name: f.name, data: b64 },
      });
      alert("已上传自己的 BGM，导出视频时会用它");
    } catch (err) {
      alert("上传失败：" + err.message);
    }
  };
  $("#saveCharsBtn").onclick = async () => {
    current = await api(`/api/projects/${current.id}`, {
      method: "PUT",
      body: { characters: readChars($("#dCharList")) },
    });
    renderDetail();
    alert("角色已保存");
  };
  $("#fillImgBtn").onclick = async (e) => {
    e.target.disabled = true;
    $("#exportStatus").textContent = "正在逐幕生成图片，请稍候…";
    try {
      const r = await api(`/api/projects/${current.id}/images/fill`, {
        method: "POST",
      });
      current = r.project;
      $("#exportStatus").textContent = r.ok
        ? "图片全部补齐"
        : `有 ${r.failed.length} 幕失败：` +
          r.failed.map((f) => `第${f.idx + 1}幕 ${f.error}`).join("；");
      renderDetail();
    } catch (err) {
      $("#exportStatus").textContent = "失败：" + err.message;
    }
    e.target.disabled = false;
  };
  $("#fillAudioBtn").onclick = async (e) => {
    e.target.disabled = true;
    $("#exportStatus").textContent =
      "正在逐幕生成配音（Breeze 一次只做一段），请稍候…";
    try {
      const r = await api(`/api/projects/${current.id}/audio/fill`, {
        method: "POST",
      });
      current = r.project;
      $("#exportStatus").textContent = r.ok
        ? "配音全部补齐"
        : `有 ${r.failed.length} 幕失败：` +
          r.failed.map((f) => `第${f.idx + 1}幕 ${f.error}`).join("；");
      renderDetail();
    } catch (err) {
      $("#exportStatus").textContent = "失败：" + err.message;
    }
    e.target.disabled = false;
  };
  $("#expAudioBtn").onclick = async () => {
    try {
      const r = await api(`/api/projects/${current.id}/export/audio`);
      const a = document.createElement("a");
      a.href = `/assets/${r.file}`;
      a.download = "full-audio.mp3";
      a.click();
      $("#exportStatus").textContent = r.missingScenes?.length
        ? `已导出，但缺配音的幕：${r.missingScenes.join("、")}（没有静默跳过）`
        : "完整配音已导出";
    } catch (err) {
      $("#exportStatus").textContent = "失败：" + err.message;
    }
  };
  $("#expVideoBtn").onclick = async () => {
    try {
      const { jobId } = await api(
        `/api/projects/${current.id}/export/video/start`,
        { method: "POST" },
      );
      $("#exportStatus").textContent = "视频渲染中…";
      const poll = setInterval(async () => {
        const job = await api(
          `/api/projects/${current.id}/export/video/${jobId}`,
        );
        $("#exportStatus").textContent =
          `视频渲染中：第 ${job.done}/${job.total} 幕（${job.stage}）`;
        if (job.status === "done") {
          clearInterval(poll);
          $("#exportStatus").textContent = "视频完成，开始下载";
          const a = document.createElement("a");
          a.href = `/assets/${job.file}`;
          a.download = "video.mp4";
          a.click();
        } else if (job.status === "error") {
          clearInterval(poll);
          $("#exportStatus").textContent = "视频导出失败：" + job.error;
        }
      }, 2000);
    } catch (err) {
      $("#exportStatus").textContent = "失败：" + err.message;
    }
  };
  $("#expZipBtn").onclick = async () => {
    try {
      const r = await api(`/api/projects/${current.id}/export/zip`);
      const a = document.createElement("a");
      a.href = `/assets/${r.file}`;
      a.download = "assets.zip";
      a.click();
      const missing = [];
      if (r.missingImageScenes?.length)
        missing.push(`缺图的幕：${r.missingImageScenes.join("、")}`);
      if (r.missingAudioScenes?.length)
        missing.push(`缺配音的幕：${r.missingAudioScenes.join("、")}`);
      $("#exportStatus").textContent = missing.length
        ? `剪映素材包已导出，但${missing.join("；")}（没有静默漏掉）`
        : "剪映素材包已导出";
    } catch (err) {
      $("#exportStatus").textContent = "失败：" + err.message;
    }
  };
  $("#matListBtn").onclick = async () => {
    const res = await fetch(`/api/projects/${current.id}/material-list`);
    const t = await res.text();
    const pre = $("#matList");
    pre.hidden = false;
    pre.textContent = t;
  };
}

// ---------- 工作台外壳：左侧导航 / 主题 ----------
const THEME_KEY = "jbrs-theme-mode";
const themeMedia = window.matchMedia("(prefers-color-scheme: dark)");

function getThemeMode() {
  try {
    const mode = localStorage.getItem(THEME_KEY);
    return mode === "light" || mode === "dark" || mode === "system"
      ? mode
      : "system";
  } catch {
    return "system";
  }
}

function applyTheme(mode) {
  const dark = mode === "dark" || (mode === "system" && themeMedia.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.dataset.themeMode = mode;
  document.querySelectorAll(".theme-btn").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.themeMode === mode));
  });
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    /* 存不了就只在本次会话生效 */
  }
}

function setActiveView(view) {
  const detail = view === "detail";
  document.querySelectorAll(".nav-item[data-nav]").forEach((el) => {
    const active = el.dataset.nav === view;
    el.classList.toggle("active", active);
    if (active) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
  $("#pageTitle").textContent = detail ? "作品详情" : "作品库";
  $("#pageSub").textContent = detail
    ? "播放器 · 发布设置 · 角色 · 故事板"
    : "新建作品 · 管理你的剧本项目";
  const navDetail = $("#navDetail");
  if (navDetail) {
    navDetail.disabled = !current;
    $("#navDetailLabel").textContent = current ? current.title : "未打开";
    navDetail.title = current ? current.title : "先打开一个作品";
  }
}

function showDetailView() {
  if (!current) return;
  $("#libraryView").hidden = true;
  $("#detailView").hidden = false;
  setActiveView("detail");
  window.scrollTo({ top: 0 });
}

function showLibraryView(target) {
  if (!$("#detailView").hidden) $("#backBtn").click();
  setActiveView("library");
  if (target) {
    setTimeout(() => {
      const el = $(target);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function initShell() {
  applyTheme(getThemeMode());
  document.querySelectorAll(".theme-btn").forEach((btn) => {
    btn.addEventListener("click", () => applyTheme(btn.dataset.themeMode));
  });
  themeMedia.addEventListener("change", () => {
    if (getThemeMode() === "system") applyTheme("system");
  });
  $("#navLibrary").addEventListener("click", () => showLibraryView());
  $("#navCreate").addEventListener("click", () =>
    showLibraryView("#createForm"),
  );
  $("#newProjectBtn").addEventListener("click", () =>
    showLibraryView("#createForm"),
  );
  $("#navDetail").addEventListener("click", showDetailView);
  setActiveView($("#detailView").hidden ? "library" : "detail");
}

initShell();
initCreate();
initPlayer();
initDetailActions();
checkHealth();
loadProjects();
