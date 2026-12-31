# 在 Orca bot 中使用 agent-meeting

适用于 dsh、codex、antigravity、hermes 后端。先安装 Orca CLI、agent-meeting
及其 MCP 依赖，并启动需要的 agent-meeting profiles。MCP 是 stdio 客户端，
不会替你启动会议 app。Orca bot 的名字与会议 profile 可以不同。

## 安装

从仓库运行（路径替换为实际绝对路径）：

```sh
bash hosts/orca/install-orca-tools.sh \
  --bot codex --electron '/Applications/Agent Meeting.app/Contents/MacOS/Agent Meeting' \
  --server '/Applications/Agent Meeting.app/Contents/Resources/mcp-server/server.js' \
  --bot-name reviewer --room-id abc-defg-hij
```

默认 dry-run，只打印可复制到 Bash 的命令，不执行 Orca、不修改配置。
核对后在同一命令末尾加 `--apply`，脚本打印并执行：

```text
orca bot tools add "<包含 env、Electron 二进制及 mcp-server/server.js 的启动命令>" --name vibeconferencing --bot codex
```

`orca bot tools add` 没有独立的 `--env` 参数，因此脚本将 `/usr/bin/env`
及以下赋值放入被保存的 MCP 启动命令中；不能仅在安装进程前临时设置环境变量。
路径及值分别引用，支持空格和单引号，不通过 eval 执行。

| 环境变量 | 默认值 / 覆盖选项 |
| --- | --- |
| `ELECTRON_RUN_AS_NODE` | 固定 `1`，使用 Electron 内置 Node |
| `VIBECONF_BASE_URL` | `http://127.0.0.1:7865` / `--base-url` |
| `VIBECONF_SUPERVISOR_URL` | `http://127.0.0.1:7864` / `--supervisor-url` |
| `VIBECONF_BOT_NAME` | Orca bot 名称 / `--bot-name`，建议填实际 profile |
| `VIBECONF_ROOM_ID` | 空字符串 / `--room-id` |

四个 VIBECONF 值也可从安装时的环境读取；命令行选项优先。
未指定 `--server` 时使用本 checkout 的 `mcp-server/server.js`，不要随后删除该 checkout。
`--electron` 必填；`--apply` 检查其可执行性及 server 文件存在性。
`--orca` 可指定 CLI 的完整路径，默认使用 `ORCA_CLI_COMMAND` 或 `orca`。
脚本不直接改 `~/.orca`，也不改 `~/.hermes/config.yaml`；实际注册交给 Orca。

把 [meeting skill](../hosts/orca/SKILL.md) 加载到对应 bot 的技能上下文
（或把内容加入该 bot 的指令），并让 bot 检查可见的 `mcp__vibeconferencing__*` 工具。
注册脚本只安装 MCP，不自动分发 skill。`meeting` / `/meeting` 是 skill 的自然语言约定，
不是 shell 命令或 Orca 新子命令。可以说 `meeting abc-defg-hij reviewer`、
`meeting status`、`meeting leave`。若会话未刷新工具，重开 bot 会话后再检查。

## 多 bot 同房

对每个 bot 分别运行脚本。例如 codex 使用 `--bot-name reviewer --base-url http://127.0.0.1:7865`，
hermes 使用 `--bot-name recorder --base-url http://127.0.0.1:7866`，两者均传
`--room-id abc-defg-hij`。端口必须来自实际运行实例，不能假定第二个就是 7866。
每个 bot 控制独立 profile；用 join_call 的 bot_name 明确路由。
同一个 roomId 对应工具里的 room_id，非 Meet 平台应使用 join_call 返回的规范 ID。

指定主持、记录者及发言顺序；非主持 passive 等点名，一次一位，短句交棒，人类优先。
记录者负责最终笔记、行动项和产物，其他 bot 避免重复写入。
详细调用方式与例子见 skill。

## 已知限制

- 发言顺序是协作约定，没有跨 bot 的原子锁；passive 也不是分布式调度器。
- 每个 app 实例一次只承载一个会议；同房不等于共享本地笔记或 artifacts 目录。
  归档工具仅操作当前实例会议，不接受 room_id。
- 默认端口只适用于默认布局；多用户或自定义端口需显式传参。连接使用本机
  `~/.vibeconferencing/local-tokens/` 的 token，安装脚本不复制凭证。
- 本脚本面向有 Bash 和 `/usr/bin/env` 的 macOS/Linux；远程 Orca 主机必须能访问
  注册的绝对路径和本地 API。Windows 原生安装不在此脚本覆盖范围。
- 会议登录、主持人准入、字幕语言、平台能力和 bot 后端的 MCP 支持仍影响实际参会。
  详见 [MCP 工具](mcp-tools.md)、[API](api/mcp.md) 和 [Hermes 安装背景](hermes.md)。
- 当前 checkout 的 bundled skills 是 `mcp-server/*-skill.md`，没有
  `mcp-server/skills/` 目录；这里不改动 bundled skills 或后端安装逻辑。
