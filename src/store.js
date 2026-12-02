// 本地 JSON 存储：所有数据只存在 data/ 目录，不用数据库。
const fs = require("fs");
const path = require("path");
const config = require("./config");

const DB_FILE = path.join(config.dataDir, "db.json");

function ensureDirs() {
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(config.assetsDir, { recursive: true });
}

function loadDb() {
  ensureDirs();
  if (!fs.existsSync(DB_FILE)) return { projects: [] };
  try {
    const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    if (!Array.isArray(db.projects)) db.projects = [];
    return db;
  } catch {
    return { projects: [] };
  }
}

// 原子写：先写临时文件再改名，避免写一半损坏。
function saveDb(db) {
  ensureDirs();
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function listProjects() {
  const db = loadDb();
  return db.projects.map((p) => ({
    id: p.id,
    title: p.title,
    theme: p.theme,
    tone: p.tone,
    visualStyle: p.visualStyle,
    durationMinutes: p.durationMinutes,
    aspectRatio: p.aspectRatio,
    status: p.status,
    sceneCount: (p.scenes || []).length,
    imageCount: (p.scenes || []).filter((s) => s.imagePath).length,
    audioCount: (p.scenes || []).filter((s) => s.audioPath).length,
    cover: (p.scenes || [])[0]?.imagePath || null,
    createdAt: p.createdAt,
  }));
}

function getProject(id) {
  const db = loadDb();
  return db.projects.find((p) => p.id === id) || null;
}

function createProject(fields) {
  const db = loadDb();
  const now = new Date().toISOString();
  const p = {
    id: newId(),
    title: fields.theme ? `人生副本：${fields.theme}` : "未命名作品",
    theme: fields.theme || "",
    tone: fields.tone || "扎心现实",
    visualStyle: fields.visualStyle || "2D动漫",
    durationMinutes: Math.min(20, Math.max(1, fields.durationMinutes || 10)),
    aspectRatio: fields.aspectRatio === "16:9" ? "16:9" : "9:16",
    characters: Array.isArray(fields.characters)
      ? fields.characters.slice(0, 6)
      : [],
    status: "writing",
    outline: null,
    hook: "",
    caption: "",
    hashtags: [],
    scenes: [],
    publishSettings: {
      bgm: {
        enabled: false,
        track: "温情",
        volume: 0.5,
        customAudioPath: null,
      },
      transition: "fade",
      opening: true,
    },
    createdAt: now,
    updatedAt: now,
  };
  db.projects.unshift(p);
  saveDb(db);
  return p;
}

function updateProject(id, patch) {
  const db = loadDb();
  const p = db.projects.find((x) => x.id === id);
  if (!p) return null;
  Object.assign(p, patch, { updatedAt: new Date().toISOString() });
  saveDb(db);
  return p;
}

function deleteProject(id) {
  const db = loadDb();
  const i = db.projects.findIndex((x) => x.id === id);
  if (i < 0) return false;
  db.projects.splice(i, 1);
  saveDb(db);
  const dir = path.join(config.assetsDir, id);
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  return true;
}

function projectAssetDir(id) {
  const dir = path.join(config.assetsDir, id);
  fs.mkdirSync(path.join(dir, "images"), { recursive: true });
  fs.mkdirSync(path.join(dir, "audio"), { recursive: true });
  fs.mkdirSync(path.join(dir, "exports"), { recursive: true });
  return dir;
}

module.exports = {
  loadDb,
  saveDb,
  listProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
  projectAssetDir,
};
