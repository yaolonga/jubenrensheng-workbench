[中文](README.md) | [English](README.en.md)

# Scripted Life Workbench

> Turn a one-sentence life-script description into script illustrations, subtitles and a voiceover script — export to JianYing in one click.

Scripted Life Workbench (`jubenrensheng-workbench`) is an AI generation workbench. It expands a one-sentence, natural-language life-script description into script illustrations, subtitles and a voiceover script, and supports one-click export to JianYing for further editing.

The project is at an early planning stage; the repository does not yet contain runnable code.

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

Aiming to generate script illustrations, subtitles and a voiceover script from a single sentence, the project plans to provide:

- **One-sentence creation**: start the whole pipeline from a one-sentence life-script description.
- **Script illustrations**: generate illustrations from the script.
- **Subtitles and voiceover script**: produce subtitle text and a voiceover script ready for dubbing and editing.
- **One-click JianYing export**: export the result as a JianYing project for further editing.

> These capabilities are planned and are not implemented yet.

## Project Status

The project is at an early stage. What exists today is the repository setup and the collaboration pipeline:

- [x] Initialize the repository and bilingual documentation
- [x] Connect a resident coding agent and set up the Issue/PR workflow
- [ ] Core script-generation pipeline
- [ ] Script illustrations
- [ ] Subtitles and voiceover script
- [ ] One-click JianYing export

## Getting Started

The repository does not yet contain runnable code, so there are no installation or run instructions. Once the core features are usable, this section will cover requirements, setup and usage examples.

## Repository Structure

```text
.
├── README.md       # Chinese README
├── README.en.md    # English README
└── .gitignore      # Git ignore rules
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
