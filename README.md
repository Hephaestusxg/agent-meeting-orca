# agent-meeting-orca

Orca host integration for **[agent-meeting](https://github.com/Hephaestusxg/agent-meeting)** —
give Orca bots the meeting MCP server so multi-bot rooms can open, join and collaborate in
real meetings.

This repository is the **Orca-side fork** of the project: it holds everything Orca needs
(bot skill, MCP registration helper) and stays thin — the meeting runtime itself lives in
agent-meeting. The Hermes-side integration lives in
[agent-meeting-hermes](https://github.com/Hephaestusxg/agent-meeting-hermes).

## What you get

- `install-orca-tools.sh` — prints (dry-run) or applies (`--apply`) the
  `orca bot tools add "<electron> <mcp-server/server.js>" --name vibeconferencing --bot <name>`
  command plus the `VIBECONF_*` env a bot needs.
- `skills/meeting/SKILL.md` — tells an Orca bot which `mcp__vibeconferencing__*` tools to
  use (`join_call`, `get_room_info`, `read_transcripts`, `send_chat`, `speak`, `add_note`,
  `add_action_item`, `create_artifact`, `leave_call`, …) and the multi-bot room conventions
  (same `roomId` = same meeting; one bot = one persona).

## Quick start

```sh
git clone https://github.com/Hephaestusxg/agent-meeting-orca.git
cd agent-meeting-orca
bash install-orca-tools.sh --bot gan-random            # dry-run: prints the commands
bash install-orca-tools.sh --bot gan-random --apply    # registers the MCP server for that bot
```

Then copy `skills/meeting/SKILL.md` into the bot's skills folder (or import it) and ask
the bot to join a meeting.

## Tests

```sh
node --test tests/host-orca.test.mjs
```

## Status / upstream

Early host adapter extracted from agent-meeting Wave L1. Next step: package as an
**Orca plugin** (`orca-plugin.json`, manifest version 2, declarative — `contributes.mcpServers`),
add the `orca-plugin` topic, tag `v1.0.0`, and it is listed on onorca.dev/plugins.

MIT License. agent-meeting is forked from
[`wanderingstan/vibeconf-app`](https://github.com/wanderingstan/vibeconf-app) (MIT).
