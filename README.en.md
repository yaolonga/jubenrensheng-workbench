[中文](README.md) | [English](README.en.md)

# Scripted Life Workbench

> Turn a one-sentence life-script description into script illustrations, subtitles and a voiceover script — export to JianYing in one click.

Scripted Life Workbench (`jubenrensheng-workbench`) is an AI generation workbench. It expands a one-sentence, natural-language life-script description into script illustrations, subtitles and a voiceover script, and supports one-click export to JianYing for further editing.

The v1 runnable code is ready (see "Getting Started"); the four core capabilities below are implemented and verified locally.

> For a step-by-step illustrated walkthrough (in Chinese), see the [Operation Manual](docs/operation-manual.md) (full workflow, screenshots, CapCut import, troubleshooting); the [User Manual](docs/user-manual.md) is a concept-oriented companion.

## Table of Contents

- [Features](#features)
- [Project Status](#project-status)
- [Getting Started](#getting-started)
- [Repository Structure](#repository-structure)
- [Contributing](#contributing)
- [Resident Agent](#resident-agent)
- [Notes](#notes)
- [License](#license)

## Features

Aiming to generate script illustrations, subtitles and a voiceover script from a single sentence, the project provides:

- **One-sentence creation**: start the whole pipeline from a one-sentence life-script description.
- **Script illustrations**: generate illustrations from the script.
- **Subtitles and voiceover script**: produce subtitle text and a voiceover script ready for dubbing and editing.
- **One-click JianYing export**: pack the result as a JianYing material package (ZIP: all images + voiceovers + a subtitle/material list) to import into JianYing for further editing.

> The LLM goes through a generic custom provider (OpenAI-compatible / OpenAI Responses / Anthropic — pick one, see `.env.example`); images use an OpenAI Images-compatible API; voiceover uses Breeze TTS 2; all data stays local.

## Project Status

The project is at an early stage. What exists today is the repository setup, the collaboration pipeline, and the v1 runnable code:

- [x] Initialize the repository and bilingual documentation
- [x] Connect a resident coding agent and set up the Issue/PR workflow
- [x] Core script-generation pipeline
- [x] Script illustrations
- [x] Subtitles and voiceover script
- [x] One-click JianYing export

v1 (2026-12-02) is implemented and verified locally: two-phase script generation (outline + segmented expansion), per-scene image generation / Chinese-description redraw, per-scene Breeze voiceover, a player, full-voiceover and MP4 video export, and the JianYing material-package ZIP. Video export needs ffmpeg installed locally.

## Getting Started

```bash
npm install
cp .env.example .env   # fill in your keys
npm start
```

Open http://localhost:3000.

Model configuration has two options:

1. **In the app (recommended)**: open **Settings → Model Configuration** in the left sidebar, fill in the LLM, image generation and voiceover base URL / key / model on the dedicated page and save; you can test the LLM connection with one click. Changes take effect immediately and are stored locally in `data/model-settings.json`, overriding `.env`.
2. **`.env` file** (pick one provider — no vendor is hard-coded; used when nothing is saved in the app):

```env
# OpenAI-compatible Chat Completions
LLM_PROVIDER=openai-compatible
LLM_BASE_URL=https://api.openai.com/v1
LLM_API_KEY=sk-xxxx
LLM_MODEL=gpt-4o-mini

# Or OpenAI Responses API: LLM_PROVIDER=openai-responses (same three settings)
# Or Anthropic: LLM_PROVIDER=anthropic, ANTHROPIC_BASE_URL / ANTHROPIC_API_KEY / ANTHROPIC_MODEL
```

Images and voiceover can also be configured in the page or `.env`: `IMAGE_BASE_URL` / `IMAGE_API_KEY` / `IMAGE_MODEL` (OpenAI Images-compatible API) and `BREEZE_API_KEY` / `BREEZE_VOICE_ID` (Breeze TTS 2). Video export, full-voiceover merging and BGM synthesis need ffmpeg installed locally (`ffmpeg -version` should print a version); without it, scripts, images, voiceovers and the JianYing material package still work — only video export reports that ffmpeg is missing.

Tests (local mock services, no real paid APIs are called):

```bash
npm test            # the three LLM adapters + script generation + model configuration
npm run test:export # ffmpeg smoke test: audio merge + video render
```

## Repository Structure

```text
.
├── README.md       # Chinese README
├── README.en.md    # English README
├── .gitignore      # Git ignore rules
├── .env.example    # Config template (placeholders only, no real keys)
├── package.json    # Dependencies and start script (npm start)
├── server.js       # Entry point
├── src/
│   ├── config.js       # Environment-variable config
│   ├── app.js          # Express app
│   ├── routes.js       # API routes
│   ├── store.js        # Local JSON store (data/db.json)
│   ├── scriptgen.js    # Script generation: outline + segmented expansion
│   ├── llm/            # Generic LLM interface generateText
│   │   ├── index.js            # Entry point; provider errors pass through verbatim
│   │   ├── openaiCompatible.js # Chat Completions adapter
│   │   ├── openaiResponses.js  # Responses API adapter
│   │   └── anthropic.js        # Messages API adapter
│   ├── image.js        # Image generation (OpenAI Images-compatible)
│   ├── tts.js          # Breeze TTS 2 (serial queue)
│   └── exporter.js     # ffmpeg: audio merge / video render / BGM / ZIP
├── public/         # Static frontend (index.html / app.js / shell.js / config-page.js / style.css / config-page.css)
├── test/           # Mock service + adapter / script / export tests
├── data/           # Local data (not committed)
└── assets/         # Images / voiceovers / exports (not committed)
```

## Contributing

Contributions are welcome through [Issues](https://github.com/yaolonga/jubenrensheng-workbench/issues) and pull requests. Please search for an existing issue before opening a new one, and describe the purpose and verification of your change in the PR.

## Resident Agent

This repository also serves as the target repository of a resident online coding agent. The agent is powered by the `dsh-superagent` research prototype, runs as [@yaolong-bot](https://github.com/yaolong-bot), and watches issues and pull requests in this repository. It starts work only when an account on the allowlist makes a request; it does not look for work on its own.

Comment on an issue (or PR):

```text
@yaolong-bot <your request>
```

Within about a minute, the agent opens a ticket, works in its own directory and session, and delivers the result back in the original conversation, usually as a pull request.

## Notes

- This repository is the deployment target of the `dsh-superagent` research prototype and is not an official DeepSeek product.
- The agent's commits, comments and pull requests all appear under `@yaolong-bot`.
- External access to this repository goes through the enterprise proxy.
- The Feishu integration is connected.

## License

No open-source license has been declared yet. Until a license is chosen, all rights are reserved. This section will be updated once the license is decided.
