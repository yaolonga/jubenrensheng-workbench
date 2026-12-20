[中文](README.md) | [English](README.en.md)

# 剧本人生工作台

> 输入一句人生剧本描述，生成剧本配图与字幕语音脚本，一键导出剪映。

剧本人生（`jubenrensheng-workbench`）是一个 AI 生成工作台：把一句自然语言的人生剧本描述，扩展为剧本配图、字幕与语音脚本，并支持一键导出到剪映继续剪辑。

v1 可运行代码已就绪（见“快速开始”），下面四项核心能力已实现并本地验证通过。

> 完整操作说明（含全部界面截图、剪映导入步骤与排查清单）见 [操作手册](docs/operation-manual.md)；更偏概念介绍的图文说明见 [用户手册](docs/user-manual.md)。

## 目录

- [核心特性](#核心特性)
- [项目状态](#项目状态)
- [快速开始](#快速开始)
- [操作手册](docs/operation-manual.md)
- [用户手册](docs/user-manual.md)
- [仓库结构](#仓库结构)
- [参与贡献](#参与贡献)
- [常驻 Agent](#常驻-agent)
- [说明](#说明)
- [许可证](#许可证)

## 核心特性

围绕“一句话生成剧本配图与字幕语音脚本”的目标，项目提供：

- **一句话创作**：输入一句人生剧本描述，作为整条创作流程的起点。
- **剧本配图**：根据剧本内容生成配图。
- **字幕与语音脚本**：输出可直接用于配音和剪辑的字幕文本与语音脚本。
- **一键导出剪映**：将生成结果打包为剪映素材包（ZIP：全部图片 + 配音 + 素材清单字幕），导入剪映继续剪辑。

> 大模型走通用自定义提供商（OpenAI 兼容 / OpenAI Responses / Anthropic，三选一，见 `.env.example`）；图片走 OpenAI Images 兼容接口；配音用 Breeze TTS 2；数据只存本地。

## 项目状态

项目处于早期阶段，目前完成的是仓库初始化与协作链路搭建，以及 v1 可运行代码：

- [x] 初始化仓库与中英文文档
- [x] 接入常驻编码 Agent，打通 Issue/PR 协作流程
- [x] 剧本生成工作台核心流程
- [x] 剧本配图生成
- [x] 字幕与语音脚本生成
- [x] 一键导出剪映

v1（2026-12-02）已实现并本地验证：剧本两段生成（大纲 + 分段扩写）、按幕图片生成/中文重绘、Breeze 按幕配音、播放器、完整配音与 MP4 视频导出、剪映素材包 ZIP。视频导出需要本机安装 ffmpeg。

## 快速开始

```bash
npm install
cp .env.example .env   # 填好 key
npm start
```

打开 http://localhost:3000 。

模型配置有两种方式：

1. **页面配置（推荐）**：启动后点击左侧导航「设置 → 模型配置」，在独立页面里填写大模型、图片生成、配音的地址 / Key / 模型并保存，可一键测试大模型连接。保存后立即生效，配置只存在本机 `data/model-settings.json`，优先级高于 `.env`。
2. **`.env` 文件**（三选一，不写死厂商，未在页面保存时生效）：

```env
# OpenAI 兼容 Chat Completions
LLM_PROVIDER=openai-compatible
LLM_BASE_URL=https://api.openai.com/v1
LLM_API_KEY=sk-xxxx
LLM_MODEL=gpt-4o-mini

# 或 OpenAI Responses API：LLM_PROVIDER=openai-responses（同样三项）
# 或 Anthropic：LLM_PROVIDER=anthropic，ANTHROPIC_BASE_URL / ANTHROPIC_API_KEY / ANTHROPIC_MODEL
```

图片、配音同样可在页面或 `.env` 里配：`IMAGE_BASE_URL` / `IMAGE_API_KEY` / `IMAGE_MODEL`（OpenAI Images 兼容接口），`BREEZE_API_KEY` / `BREEZE_VOICE_ID`（Breeze TTS 2）。视频导出、完整配音合成、BGM 合成需要本机安装 ffmpeg（`ffmpeg -version` 有输出即可）；没装的话，剧本、图片、配音、剪映素材包都能用，只有视频导出会报错提示安装。

测试（本地 mock 服务，不调用真实付费 API）：

```bash
npm test            # 三个 LLM 适配器 + 剧本生成 + 模型配置
npm run test:export # ffmpeg 冒烟：音频合成 + 视频渲染
```

## 仓库结构

```text
.
├── README.md       # 中文说明
├── README.en.md    # English README
├── .gitignore      # Git 忽略规则
├── .env.example    # 配置模板（只有占位符，不含真实 key）
├── package.json    # 依赖与启动脚本（npm start）
├── server.js       # 入口
├── src/
│   ├── config.js       # 环境变量配置
│   ├── app.js          # Express 应用
│   ├── routes.js       # API 路由
│   ├── store.js        # 本地 JSON 存储（data/db.json）
│   ├── scriptgen.js    # 剧本生成：大纲 + 分段扩写
│   ├── llm/            # 通用大模型接口 generateText
│   │   ├── index.js            # 入口，报错原样抛出
│   │   ├── openaiCompatible.js # Chat Completions 适配器
│   │   ├── openaiResponses.js  # Responses API 适配器
│   │   └── anthropic.js        # Messages API 适配器
│   ├── image.js        # 图片生成（OpenAI Images 兼容）
│   ├── tts.js          # Breeze TTS 2（串行队列）
│   └── exporter.js     # ffmpeg：音频合成 / 视频渲染 / BGM / ZIP
├── public/         # 静态前端（index.html / app.js / shell.js / config-page.js / style.css / config-page.css）
├── test/           # mock 服务 + 适配器 / 剧本 / 导出测试
├── data/           # 本地数据（git 不提交）
└── assets/         # 图片 / 配音 / 导出文件（git 不提交）
```

## 参与贡献

欢迎通过 [Issues](https://github.com/yaolonga/jubenrensheng-workbench/issues) 反馈问题、提出需求或参与讨论，也欢迎提交 Pull Request 改进项目。

提交前请先搜索是否已有相同 Issue，并在 PR 中说明改动目的与验证方式。

## 常驻 Agent

本仓库同时是一个常驻在线编码 Agent 的目标仓库。该 Agent 由 `dsh-superagent` 研究原型驱动，以账号 [@yaolong-bot](https://github.com/yaolong-bot) 运行，监听本仓库的 Issue 与 PR 评论。它只在允许名单内的账号发起请求时才开始工作，不会主动寻找任务。

在 Issue（或 PR）下评论：

```text
@yaolong-bot <你的请求>
```

约一分钟内，Agent 会创建工单、在自己的目录与会话中执行，并回到原对话交付结果，通常是一个 Pull Request。

## 说明

- 本仓库是 `dsh-superagent` 研究原型的部署目标，不是 DeepSeek 官方产品。
- Agent 的提交、评论与 PR 均以 `@yaolong-bot` 名义出现。
- 本仓库的外网访问经由企业代理。
- 飞书来源已接通。

## 许可证

本仓库尚未声明开源许可证。在许可证确定之前，仓库内容默认保留所有权利；许可证确定后会在此更新。
