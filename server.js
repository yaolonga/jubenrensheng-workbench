// 入口：npm start
const config = require("./src/config");
const app = require("./src/app");

app.listen(config.port, () => {
  console.log(
    `人生副本 AI 生成（标准品）已启动：http://localhost:${config.port}`,
  );
  console.log(
    `大模型提供商：${config.llm.provider}（模型 ${config.llm.model}，${config.llm.apiKey ? "已配置 key" : "未配置 key，请看 .env.example"}）`,
  );
});
