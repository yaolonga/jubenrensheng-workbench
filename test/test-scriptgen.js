// 测试剧本生成：提示词组装 + JSON 解析（走本地 mock，不调真实 API）。
// 用法：node test/test-scriptgen.js
process.env.LLM_PROVIDER = "openai-compatible";
process.env.LLM_BASE_URL = "http://127.0.0.1:4312/v1";
process.env.LLM_API_KEY = "test-key";
process.env.LLM_MODEL = "test-model";

const assert = require("assert");
const config = require("../src/config");
const scriptgen = require("../src/scriptgen");
const mock = require("./mock-llm-server");

async function main() {
  const { server } = await mock.start(4312);
  try {
    config.llm = {
      provider: "openai-compatible",
      baseUrl: "http://127.0.0.1:4312/v1",
      apiKey: "test-key",
      model: "test-model",
    };
    const project = {
      theme: "一个普通人的一生",
      tone: "扎心现实",
      visualStyle: "2D动漫",
      durationMinutes: 1,
      aspectRatio: "9:16",
      characters: [
        {
          name: "你",
          gender: "男",
          appearance: "圆脸、短黑发",
          clothing: "蓝夹克",
        },
      ],
    };
    const progress = [];
    const { outline, scenes } = await scriptgen.generateScript(project, (p) =>
      progress.push(p),
    );

    // 大纲
    assert.ok(outline.title, "大纲应有标题");
    assert.ok(
      outline.hook.startsWith("今天你要体验的人生副本是"),
      `钩子格式不对：${outline.hook}`,
    );
    assert.strictEqual(outline.chapters.length, 2);
    assert.ok(Array.isArray(outline.hashtags) && outline.hashtags.length > 0);

    // 扩写：1 分钟 = 10 幕
    assert.strictEqual(scenes.length, 10, `应为 10 幕，实际 ${scenes.length}`);
    assert.deepStrictEqual(
      progress.map((p) => p.done),
      [5, 10],
    );
    for (const s of scenes) {
      assert.ok(
        s.narration.length >= 10 && s.narration.length <= 45,
        `旁白长度异常：${s.narration}`,
      );
      assert.ok(s.imagePromptCn, "应有中文画面描述");
      assert.ok(s.stage, "应有章节标签");
      assert.ok(
        !/陈默|苏晓|赵润远|杨一一/.test(s.narration),
        "旁白不应出现人名",
      );
    }
    // 第一幕是钩子
    assert.ok(
      scenes[0].narration.includes("今天你要体验的人生"),
      "第一幕应包含钩子",
    );
    console.log("ok 剧本生成：大纲 + 分段扩写，10 幕，钩子格式与旁白规则正确");

    // 中文描述 → 英文提示词
    const en = await scriptgen.translatePromptCn(
      "老巷子里，小男孩追着纸飞机奔跑",
      project,
    );
    assert.strictEqual(en, "A sunny village street, 2D anime style");
    console.log("ok 中文画面描述 → 英文提示词");

    console.log("剧本生成测试通过");
  } finally {
    server.close();
  }
}

main().catch((e) => {
  console.error("测试失败：", e);
  process.exit(1);
});
