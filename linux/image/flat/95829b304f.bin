#!/bin/bash
# ollama, llama-cli and llama-server for PatOS Linux. The models run on this device, outside Linux: PatOS runs llama.cpp
# (built for WebAssembly) and answers Ollama's and OpenAI's API at $OLLAMA_HOST (http://192.168.86.1:11434), so the
# answers are fast and nothing is sent to a server. This script only talks to it (bash's /dev/tcp: no curl needed).
H=${OLLAMA_HOST:-http://192.168.86.1:11434}; H=${H#http://}; H=${H%%/*}
HOST=${H%%:*}; PORT=${H##*:}; [ "$PORT" = "$H" ] && PORT=11434
ME=$(basename "$0")

esc() { local s=$1; s=${s//\\/\\\\}; s=${s//\"/\\\"}; s=${s//$'\n'/\\n}; s=${s//$'\t'/\\t}; s=${s//$'\r'/}; printf '%s' "$s"; }
unesc() { local s=$1; s=${s//\\\"/\"}; s=${s//\\\//\/}; printf '%b' "$s"; }
field() { # field NAME JSON → the string value of "NAME":"…"
  local re="\"$1\":\"(([^\"\\\\]|\\\\.)*)\""; [[ $2 =~ $re ]] && unesc "${BASH_REMATCH[1]}"; }
num() { local re="\"$1\":([0-9]+)"; [[ $2 =~ $re ]] && printf '%s' "${BASH_REMATCH[1]}"; }

# open METHOD PATH [BODY]: sends the request on fd 3 and reads the headers; STATUS is the HTTP status
open() {
  { exec 3<>"/dev/tcp/$HOST/$PORT"; } 2>/dev/null || { echo "Error: could not connect to ollama at $HOST:$PORT (it's PatOS's local AI: is this Linux in PatOS?)" >&2; exit 1; }
  local body=$3 len; len=$(LC_ALL=C; printf '%s' "${#body}")
  printf '%s %s HTTP/1.1\r\nHost: %s\r\nContent-Type: application/json\r\nContent-Length: %s\r\nConnection: close\r\n\r\n%s' "$1" "$2" "$HOST:$PORT" "$len" "$body" >&3
  local line; IFS= read -r line <&3; STATUS=$(printf '%s' "$line" | cut -d' ' -f2)
  while IFS= read -r line <&3; do [ "$line" = $'\r' ] || [ -z "$line" ] && break; done
}
close() { { exec 3<&- 3>&-; } 2>/dev/null; }
fail() { local e; e=$(cat <&3); close; local m; m=$(field error "$e"); echo "Error: ${m:-$e}" >&2; exit 1; }
get() { open GET "$1"; [ "$STATUS" = 200 ] || fail; cat <&3; close; }
opts() { [ -n "$OPTS" ] && printf ',"options":{%s}' "$OPTS"; }
human() { awk -v b="$1" 'BEGIN { split("B KB MB GB",u," "); i=1; while (b>=1000 && i<4) { b/=1000; i++ } printf (i>1 ? "%.1f %s" : "%d %s"), b, u[i] }'; }

pull() { # pull MODEL [quiet]
  open POST /api/pull "{\"model\":\"$(esc "$1")\"}"
  [ "$STATUS" = 200 ] || fail
  local line st t c last=""
  while IFS= read -r line <&3; do
    [[ $line == *'"error"'* ]] && { echo; echo "Error: $(field error "$line")" >&2; close; exit 1; }
    st=$(field status "$line"); t=$(num total "$line"); c=$(num completed "$line")
    if [ -n "$t" ] && [ "$t" -gt 0 ]; then
      local p=$(( c * 100 / t )) w=$(( c * 20 / t )) bar cols=${COLUMNS:-$(tput cols 2>/dev/null || echo 80)}
      bar=$(printf '%*s' "$w" '' | tr ' ' '#')$(printf '%*s' $((20 - w)) '')
      local text; text=$(printf '%s %3d%% |%s| %s/%s' "$st" "$p" "$bar" "$(human "$c")" "$(human "$t")")
      [ ${#text} -ge "$cols" ] && text=$(printf 'pulling %3d%% |%s| %s/%s' "$p" "$bar" "$(human "$c")" "$(human "$t")")
      printf '\r\e[K%s' "${text:0:$((cols - 1))}"; last=bar
    elif [ -n "$st" ] && [ -z "$2" ]; then [ "$last" = bar ] && echo; printf '%s\n' "$st"; last=st; fi
  done
  close; [ "$last" = bar ] && echo
  return 0
}
have() { local tags; tags=$(get /api/tags); [[ $tags == *"\"name\":\"$1\""* ]]; }

# stream PATH BODY KEY: prints the answer as it comes; ANSWER holds all of it
stream() {
  ANSWER=""; local stopped=0
  trap 'stopped=1' INT
  open POST "$1" "$2"; [ "$STATUS" = 200 ] || { trap - INT; fail; }
  local line piece
  while [ $stopped = 0 ] && IFS= read -r line <&3; do
    [[ $line == *'"error"'* ]] && { echo; echo "Error: $(field error "$line")" >&2; break; }
    piece=$(field "$3" "$line"; printf x); piece=${piece%x}
    printf '%s' "$piece"; ANSWER+=$piece
  done
  close; trap - INT; echo
}

run() { # run MODEL [PROMPT…]
  local model=$1; shift
  [ -z "$model" ] && { echo "Error: requires at least 1 arg(s), only received 0" >&2; exit 1; }
  [ "$model" = pat ] || have "$model" || pull "$model" || exit 1
  if [ $# -gt 0 ] || [ ! -t 0 ]; then
    local prompt="$*"; [ ! -t 0 ] && prompt="$prompt${prompt:+$'\n\n'}$(cat)"
    stream /api/generate "{\"model\":\"$(esc "$model")\",\"prompt\":\"$(esc "$prompt")\"${SYSTEM:+,\"system\":\"$(esc "$SYSTEM")\"}$(opts)}" response
    return
  fi
  local msgs="" q
  [ -n "$SYSTEM" ] && msgs="{\"role\":\"system\",\"content\":\"$(esc "$SYSTEM")\"}"
  while true; do
    IFS= read -r -e -p $'\e[1m>>> \e[0m' q || { echo; break; }
    case "$q" in
      /bye|/exit|/quit) break ;;
      '') continue ;;
      /clear) msgs=""; echo "Cleared session context"; continue ;;
      /\?|/help) printf 'Available Commands:\n  /clear  Clear session context\n  /bye    Exit\n  /?       Help for a command\n\nUse """ to begin a multi-line message.\n'; continue ;;
      '"""'*) local more; q=${q#'"""'}; while IFS= read -r -e -p '... ' more; do [[ $more == *'"""' ]] && { q+=$'\n'${more%'"""'}; break; }; q+=$'\n'$more; done ;;
      /*) echo "Unknown command '$q'. Type /? for help"; continue ;;
    esac
    history -s "$q"
    msgs+="${msgs:+,}{\"role\":\"user\",\"content\":\"$(esc "$q")\"}"
    stream /api/chat "{\"model\":\"$(esc "$model")\",\"messages\":[$msgs]$(opts)}" content
    msgs+=",{\"role\":\"assistant\",\"content\":\"$(esc "$ANSWER")\"}"
    echo
  done
}

list() {
  local tags; tags=$(get /api/tags)
  printf '%-34s %-10s %s\n' NAME SIZE MODIFIED
  grep -o '"name":"[^"]*"[^}]*"size":[0-9]*' <<<"$tags" | while IFS= read -r m; do
    printf '%-34s %-10s %s\n' "$(field name "$m")" "$(human "$(num size "$m")")" "on this device"
  done
}

usage() {
  cat <<'EOF'
Large language model runner (PatOS: llama.cpp on this device)

Usage:
  ollama [command]

Available Commands:
  run         Run a model (ollama run llama3.2:1b, or ollama run qwen2.5:0.5b "Why is the sky blue?")
  pull        Download a model
  list        List models
  ps          List running models
  rm          Remove a model
  show        Show information for a model
  serve       (already running: PatOS answers at $OLLAMA_HOST)

Models: smollm2:135m, smollm2:360m, smollm2:1.7b, qwen2.5:0.5b, qwen2.5:1.5b, qwen2.5-coder:0.5b, qwen3:0.6b,
qwen3:1.7b, llama3.2:1b, llama3.2:3b, gemma3:1b, pat (Pat Intelligence), or any GGUF on Hugging Face.
Signed in, models run on PatOS's Mac when it's on (much faster), including bigger ones: gemma3:4b, qwen2.5:7b, llama3.1:8b.
Any GGUF on Hugging Face (on this device):
hf.co/<user>/<repo>[:Q4_K_M]
EOF
}

case "$ME" in
  llama-cli|llama|llama-run)
    model="" prompt="" n="" temp="" conv=0
    while [ $# -gt 0 ]; do
      case "$1" in
        -m|--model) model=$2; shift ;;
        -hf|-hfr|--hf-repo) model="hf.co/$2"; shift ;;
        -p|--prompt) prompt=$2; shift ;;
        -f|--file) prompt=$(cat "$2"); shift ;;
        -n|--n-predict|--predict) n=$2; shift ;;
        --temp) temp=$2; shift ;;
        -sys|--system-prompt) SYSTEM=$2; shift ;;
        -cnv|--conversation|-i|--interactive) conv=1 ;;
        -c|--ctx-size|-t|--threads|-ngl|--n-gpu-layers|-b|--batch-size|--top-k|--top-p|--seed|--repeat-penalty) shift ;;
        -h|--help) echo "usage: $ME -m MODEL [-p PROMPT] [-n N] [--temp T] [-sys SYSTEM] [-cnv]"; echo "MODEL: a name (llama3.2:1b, qwen2.5:0.5b, …) or -hf <user>/<repo>[:quant]; models live in PatOS (ollama list)"; exit 0 ;;
        *) [ -z "$prompt" ] && prompt=$1 ;;
      esac; shift
    done
    [ -z "$model" ] && { echo "error: no model (-m llama3.2:1b, or -hf <user>/<repo>)" >&2; exit 1; }
    if [[ $model == */*.gguf || $model == ./* ]] && [[ $model != http* ]]; then echo "error: models live in PatOS's storage, not in Linux's files: use a name (-m qwen2.5:0.5b), a Hugging Face repo (-hf user/repo) or an https://…gguf address" >&2; exit 1; fi
    OPTS=""; [ -n "$n" ] && OPTS="\"num_predict\":$n"; [ -n "$temp" ] && OPTS="${OPTS:+$OPTS,}\"temperature\":$temp"
    if [ $conv = 1 ] || [ -z "$prompt" ]; then run "$model"; else run "$model" "$prompt"; fi
    exit $? ;;
  llama-server)
    model=""; while [ $# -gt 0 ]; do case "$1" in -m|--model) model=$2; shift ;; -hf|--hf-repo) model="hf.co/$2"; shift ;; esac; shift; done
    [ -n "$model" ] && { have "$model" || pull "$model"; }
    echo "llama-server is already running in PatOS (llama.cpp on this device):"
    echo "  OpenAI API: http://$HOST:$PORT/v1   (chat/completions, completions, models)"
    echo "  Ollama API: http://$HOST:$PORT/api"
    [ -n "$model" ] && echo "  model: $model"
    exit 0 ;;
esac

case "$1" in
  run) shift; run "$@" ;;
  pull) shift; [ -z "$1" ] && { echo "Error: requires a model name" >&2; exit 1; }; pull "$1" ;;
  list|ls) list ;;
  ps) t=$(get /api/ps); printf '%-34s %s\n' NAME UNTIL; grep -o '"name":"[^"]*"' <<<"$t" | while IFS= read -r m; do printf '%-34s %s\n' "$(field name "$m")" "PatOS is open"; done ;;
  rm) shift; for m in "$@"; do open DELETE /api/delete "{\"model\":\"$(esc "$m")\"}"; [ "$STATUS" = 200 ] || fail; close; echo "deleted '$m'"; done ;;
  show) shift; open POST /api/show "{\"model\":\"$(esc "$1")\"}"; [ "$STATUS" = 200 ] || fail; s=$(cat <&3); close
        printf '  Model\n    family          %s\n    parameters      %s\n    quantization    %s\n' "$(field family "$s")" "$(field parameter_size "$s")" "$(field quantization_level "$s")" ;;
  serve) echo "ollama is already running in PatOS at http://$HOST:$PORT" ;;
  -v|--version|version) v=$(get /api/version); echo "ollama version is $(field version "$v")" ;;
  ''|-h|--help|help) usage ;;
  *) echo "Error: unknown command \"$1\" for \"ollama\"" >&2; exit 1 ;;
esac
