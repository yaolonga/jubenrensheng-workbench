// Express 应用：静态前端 + /api 路由 + /assets 素材
const express = require("express");
const path = require("path");
const config = require("./config");
const routes = require("./routes");

const app = express();
app.use(express.json({ limit: "20mb" }));
app.use(express.static(path.join(__dirname, "..", "public")));
app.use("/assets", express.static(config.assetsDir));
app.use("/api", routes);

// 统一错误处理：提供商报错原样返回 message，不吞细节
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || 500;
  res.status(status).json({ error: err.message || "服务器内部错误" });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

module.exports = app;
