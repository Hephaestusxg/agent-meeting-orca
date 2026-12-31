#!/usr/bin/env bash
# Sourceable pure command builders; installation only happens through main --apply.

orca_quote() {
  local value=${1//\'/\'\\\'\'}
  printf "'%s'" "$value"
}

orca_join_command() {
  local separator='' arg
  for arg in "$@"; do
    printf '%s' "$separator"
    orca_quote "$arg"
    separator=' '
  done
}

orca_mcp_command() {
  # env is part of the saved launch command, not merely the installer's environment.
  orca_join_command /usr/bin/env ELECTRON_RUN_AS_NODE=1 \
    "VIBECONF_BASE_URL=$3" "VIBECONF_SUPERVISOR_URL=$4" \
    "VIBECONF_BOT_NAME=$5" "VIBECONF_ROOM_ID=$6" "$1" "$2"
}

orca_install_usage() {
  cat <<'USAGE'
Usage: bash install-orca-tools.sh --bot NAME --electron PATH [options]
  --server PATH         Default: AGENT_MEETING_MCP_SERVER, AGENT_MEETING_HOME, or a common agent-meeting checkout
  --base-url URL        Default: VIBECONF_BASE_URL or http://127.0.0.1:7865
  --supervisor-url URL  Default: VIBECONF_SUPERVISOR_URL or http://127.0.0.1:7864
  --bot-name NAME       Meeting profile/name; default: VIBECONF_BOT_NAME or --bot
  --room-id ID          Default: VIBECONF_ROOM_ID or empty
  --orca PATH          Default: ORCA_CLI_COMMAND or orca (one executable, no args)
  --apply              Execute the printed registration (default: dry-run)
  --help               Print this help
USAGE
}

orca_install_main() {
  local bot='' electron='' server='' apply=0
  local base_url=${VIBECONF_BASE_URL:-http://127.0.0.1:7865}
  local supervisor_url=${VIBECONF_SUPERVISOR_URL:-http://127.0.0.1:7864}
  local bot_name=${VIBECONF_BOT_NAME:-} room_id=${VIBECONF_ROOM_ID:-}
  local orca_cli=${ORCA_CLI_COMMAND:-orca} launch
  while (( $# )); do
    case "$1" in
      --help) orca_install_usage; return 0 ;;
      --apply) apply=1; shift; continue ;;
      --bot|--electron|--server|--base-url|--supervisor-url|--bot-name|--room-id|--orca)
        if (( $# < 2 )) || [[ $2 == --* ]]; then
          printf 'Missing value for %s\n' "$1" >&2; return 2
        fi ;;
      *) printf 'Unknown option: %s\n' "$1" >&2; return 2 ;;
    esac
    case "$1" in
      --bot) bot=$2 ;; --electron) electron=$2 ;; --server) server=$2 ;;
      --base-url) base_url=$2 ;; --supervisor-url) supervisor_url=$2 ;;
      --bot-name) bot_name=$2 ;; --room-id) room_id=$2 ;; --orca) orca_cli=$2 ;;
    esac
    shift 2
  done
  if [[ -z $bot || -z $electron || -z $orca_cli ]]; then
    printf '%s\n' '--bot and --electron are required; --orca must not be empty.' >&2
    return 2
  fi
  if [[ -z $server ]]; then
    # Standalone fork: no bundled mcp-server. Resolution order: explicit env,
    # agent-meeting checkout via AGENT_MEETING_HOME, common checkout locations,
    # then this repo's own path (kept so dry-run always prints something).
    local here; here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
    for cand in "${AGENT_MEETING_MCP_SERVER:-}" \
                "${AGENT_MEETING_HOME:+$AGENT_MEETING_HOME/mcp-server/server.js}" \
                "${HOME}/orca/projects/Agent-meeting/mcp-server/server.js" \
                "${HOME}/Developer/agent-meeting/mcp-server/server.js" \
                "$here/mcp-server/server.js"; do
      [[ -n $cand && -f $cand ]] && { server=$cand; break; }
    done
    [[ -n $server ]] || server="$here/mcp-server/server.js"
  fi
  # Absolute paths remain valid when Orca launches from a different directory.
  if [[ $electron != /* || $server != /* ]]; then
    printf '%s\n' '--electron and --server must be absolute paths.' >&2; return 2
  fi
  launch=$(orca_mcp_command "$electron" "$server" "$base_url" "$supervisor_url" "${bot_name:-$bot}" "$room_id")
  local command=("$orca_cli" bot tools add "$launch" --name vibeconferencing --bot "$bot")
  orca_join_command "${command[@]}"
  printf '\n'
  if (( apply )); then
    if [[ ! -x $electron || ! -f $server ]]; then
      printf '%s\n' 'Electron must be executable and the MCP server file must exist.' >&2; return 2
    fi
    "${command[@]}"
  fi
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  set -euo pipefail
  orca_install_main "$@"
fi
