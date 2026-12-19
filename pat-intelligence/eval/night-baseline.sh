#!/bin/sh
# One model's numbers for the training gate (docs/PAT-INTELLIGENCE.md §27): the held-out PitCode test on 3 seeds and the
# main benchmark on 2, through a second copy of Pat's server (bench.ts), at low priority. Night only: it runs the model
# for about an hour (loud fans), never while a training run is going (TRAINING marker), and stops before the nightly
# PatCode loop (3 a.m.).
#   sh pat-intelligence/eval/night-baseline.sh v1                       today's model (config.json)
#   sh pat-intelligence/eval/night-baseline.sh pitcode-r16 pitcode=path/to.gguf   v1 + that adapter, routed like the service
#   FORCE_ADAPTER=pitcode sh …/night-baseline.sh pitcode-r16-forced pitcode=path/to.gguf   the adapter forced on every message (diagnostic)
#   (--now as a third argument runs it in the daytime anyway; HELDOUT_FILE=patos-heldout.cjs for a PatOS adapter's held-out test;
#    WAIT_3AM=1 pauses for the 3 a.m. PatCode loop instead of stopping)
# Reports: PAT_HOME/train/reports/bench-<name>-s<seed>-*.json / .md, and night-<name>-<date>.log
set -u
NAME="${1:?name}"; LORA="${2:-}"; NOW="${3:-}"
HOME_DIR="${PAT_HOME:-$HOME/Documents/Projects/PatIntelligence.nosync}"
NODE="$HOME_DIR/node/bin/node"; ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; BENCH="$ROOT/pat-intelligence/eval/bench.ts"
LOG="$HOME_DIR/train/reports/night-$NAME-$(date +%Y-%m-%d).log"; mkdir -p "$HOME_DIR/train/reports"
H=$(date +%H)
if [ "$NOW" != "--now" ] && [ "$H" -ge 7 ] && [ "$H" -lt 22 ]; then echo "night only (22:00-7:00), or pass --now" >&2; exit 2; fi
[ -e "$HOME_DIR/train/TRAINING" ] && { echo "a training run is going: not now" >&2; exit 2; }
# the M4's GPU holds one copy of the model: the live one is paused (PatOS answers the classic way) while the test copy runs
touch "$HOME_DIR/train/TRAINING"; trap 'rm -f "$HOME_DIR/train/TRAINING"' EXIT
i=0; while curl -s -m 3 http://127.0.0.1:11435/status 2>/dev/null | grep -q '"chat":true' && [ $i -lt 30 ]; do sleep 5; i=$((i + 1)); done
LORA_ARGS=""; [ -n "$LORA" ] && LORA_ARGS="--adapters $LORA"
[ -n "${FORCE_ADAPTER:-}" ] && LORA_ARGS="$LORA_ARGS --force-adapter $FORCE_ADAPTER" # (the diagnostic run C: the adapter on every message)
[ -z "$LORA" ] && export PAT_ADAPTERS="" # (no adapter named: plain v1, even once config.json has adapters)
{
  echo "== $NAME · $(date) · lora: ${LORA:-none}"
  for SEED in 1 2 3; do
    if [ "$(date +%H)" = "03" ] || pgrep -f patcode-nightly.ts >/dev/null; then [ -n "${WAIT_3AM:-}" ] || { echo "3 a.m.: stopping for the nightly PatCode loop"; break; }; echo "3 a.m.: pausing for the nightly PatCode loop"; rm -f "$HOME_DIR/train/TRAINING"; sleep 120; while [ "$(date +%H)" = "03" ] || pgrep -f patcode-nightly.ts >/dev/null; do sleep 60; done; touch "$HOME_DIR/train/TRAINING"; i=0; while curl -s -m 3 http://127.0.0.1:11435/status 2>/dev/null | grep -q '"chat":true' && [ $i -lt 60 ]; do sleep 5; i=$((i + 1)); done; echo "resuming after the nightly loop"; fi
    nice -n 10 "$NODE" "$BENCH" --name "$NAME-heldout-s$SEED" --seed $SEED --port 11450 $LORA_ARGS --questions "$ROOT/pat-intelligence/eval/${HELDOUT_FILE:-pitcode-heldout.cjs}"
  done
  for SEED in 1 2; do
    if [ "$(date +%H)" = "03" ] || pgrep -f patcode-nightly.ts >/dev/null; then [ -n "${WAIT_3AM:-}" ] || { echo "3 a.m.: stopping for the nightly PatCode loop"; break; }; echo "3 a.m.: pausing for the nightly PatCode loop"; rm -f "$HOME_DIR/train/TRAINING"; sleep 120; while [ "$(date +%H)" = "03" ] || pgrep -f patcode-nightly.ts >/dev/null; do sleep 60; done; touch "$HOME_DIR/train/TRAINING"; i=0; while curl -s -m 3 http://127.0.0.1:11435/status 2>/dev/null | grep -q '"chat":true' && [ $i -lt 60 ]; do sleep 5; i=$((i + 1)); done; echo "resuming after the nightly loop"; fi
    nice -n 10 "$NODE" "$BENCH" --name "$NAME-main-s$SEED" --seed $SEED --port 11450 $LORA_ARGS
  done
  echo "== done · $(date)"
} >> "$LOG" 2>&1
