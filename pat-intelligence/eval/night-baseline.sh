#!/bin/sh
# One model's numbers for the training gate (docs/PAT-INTELLIGENCE.md §27): the held-out PitCode test on 3 seeds and the
# main benchmark on 2, through a second copy of Pat's server (bench.ts), at low priority. Night only: it runs the model
# for about an hour (loud fans), never while a training run is going (TRAINING marker), and stops before the nightly
# PatCode loop (3 a.m.).
#   sh pat-intelligence/eval/night-baseline.sh v1                       today's model (config.json)
#   sh pat-intelligence/eval/night-baseline.sh pitcode-r16 path/to.gguf the same model with an adapter
#   (--now as a third argument runs it in the daytime anyway)
# Reports: PAT_HOME/train/reports/bench-<name>-s<seed>-*.json / .md, and night-<name>-<date>.log
set -u
NAME="${1:?name}"; LORA="${2:-}"; NOW="${3:-}"
HOME_DIR="${PAT_HOME:-$HOME/Documents/Projects/PatIntelligence.nosync}"
NODE="$HOME_DIR/node/bin/node"; ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; BENCH="$ROOT/pat-intelligence/eval/bench.ts"
LOG="$HOME_DIR/train/reports/night-$NAME-$(date +%Y-%m-%d).log"; mkdir -p "$HOME_DIR/train/reports"
H=$(date +%H)
if [ "$NOW" != "--now" ] && [ "$H" -ge 7 ] && [ "$H" -lt 22 ]; then echo "night only (22:00-7:00), or pass --now" >&2; exit 2; fi
[ -e "$HOME_DIR/TRAINING" ] && { echo "a training run is going: not now" >&2; exit 2; }
LORA_ARGS=""; [ -n "$LORA" ] && LORA_ARGS="--lora $LORA"
{
  echo "== $NAME · $(date) · lora: ${LORA:-none}"
  for SEED in 1 2 3; do
    [ "$(date +%H)" = "03" ] && { echo "3 a.m.: stopping for the nightly PatCode loop"; break; }
    nice -n 10 "$NODE" "$BENCH" --name "$NAME-heldout-s$SEED" --seed $SEED --port 11450 $LORA_ARGS --questions "$ROOT/pat-intelligence/eval/pitcode-heldout.cjs"
  done
  for SEED in 1 2; do
    [ "$(date +%H)" = "03" ] && { echo "3 a.m.: stopping for the nightly PatCode loop"; break; }
    nice -n 10 "$NODE" "$BENCH" --name "$NAME-main-s$SEED" --seed $SEED --port 11450 $LORA_ARGS
  done
  echo "== done · $(date)"
} >> "$LOG" 2>&1
