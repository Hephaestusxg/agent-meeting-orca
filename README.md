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


## Orca plugin manifest (this repo is one)

`orca-plugin.json` (manifest format 2, `execution: declarative`, `engines.orca >=1.4.276`)
contributes one MCP server to the bots Orca launches:

```json
"contributes": { "mcpServers": [ { "name": "agent-meeting",
  "command": "sh", "args": ["-c", "exec \"${AGENT_MEETING_MCP:-$HOME/.agent-meeting/bin/agent-meeting-mcp}\""],
  "env": { "VIBECONF_BASE_URL": "http://127.0.0.1:7865", "VIBECONF_BOT_NAME": "Orca bot" } } ] }
```

`bin/agent-meeting-mcp` is the launcher: it finds the MCP server in the packaged app bundle
(Electron as node), an explicit `AGENT_MEETING_MCP_SERVER`, or a source checkout
(`AGENT_MEETING_HOME`), then execs it. Install it once:

```sh
mkdir -p ~/.agent-meeting/bin && cp bin/agent-meeting-mcp ~/.agent-meeting/bin/ && chmod +x ~/.agent-meeting/bin/agent-meeting-mcp
```

Then enable the plugin in Orca (Settings → Plugins) and pick which bots/workspaces get
`agent-meeting` under Settings → MCP servers → From plugins.

Local verification (2026-12-31):

```text
orca plugin validate .   → valid: true · pluginKey local.agent-meeting · contributes mcpServers agent-meeting
initialize handshake     → serverInfo {"name":"vibeconferencing"}  (shim → source checkout → mcp-server/server.js)
node --test tests/host-orca.test.mjs
```

To list on onorca.dev/plugins: add topic `orca-plugin`, push tag `v1.0.0`.

## Status / upstream

Early host adapter extracted from agent-meeting Wave L1. Next step: package as an
**Orca plugin** (`orca-plugin.json`, manifest version 2, declarative — `contributes.mcpServers`),
add the `orca-plugin` topic, tag `v1.0.0`, and it is listed on onorca.dev/plugins.

MIT License. agent-meeting is forked from
[`wanderingstan/vibeconf-app`](https://github.com/wanderingstan/vibeconf-app) (MIT).
