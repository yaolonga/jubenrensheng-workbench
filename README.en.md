[中文](README.md) | [English](README.en.md)

# jubenrensheng-workbench

Scripted Life Workbench.

This repository also doubles as the target repository of a resident online coding agent. The agent is driven by the `dsh-superagent` research prototype, runs under the account `@yaolong-bot`, and watches issues and PR comments in this repository. It only starts work when an account on the allowlist makes a request — it does not look for work on its own.

## How to start work

Comment on an issue (or PR):

```
@yaolong-bot <your request>
```

Within about a minute, it can: open a ticket, work in its own directory and session, and then deliver back in the original conversation (usually by opening a Pull Request).

## Current status

The repository was initialized by the deployment pipeline to exercise the agent's end-to-end flow (trigger → ticket → executor → pull request). Actual engineering content is still to be added.

## Notes

- This repository is the deployment target of the `dsh-superagent` research prototype and is not an official DeepSeek product.
- The agent's commits, comments, and PRs all appear under `@yaolong-bot`.
- External access to this repository goes through the enterprise proxy.
