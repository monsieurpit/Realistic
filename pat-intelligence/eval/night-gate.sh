#!/bin/sh
# The three runs the training gate compares (eval/gate.ts), one after the other, on the same code: A v1 alone, B the adapter
# routed like the service, C the adapter forced on every message (diagnostic). Then the gate's verdict. Night only, ~3 hours of
# model time (loud fans); it never runs during training (night-baseline.sh checks the TRAINING marker) and stops for the 3 a.m. loop.
#   sh pat-intelligence/eval/night-gate.sh pitcode-r16 /path/to/lora-f16.gguf [--now]
# Verdict: PAT_HOME/train/reports/gate-<name>.md (exit 0 GO, 1 NO-GO, 2 reports missing: run it again the next night)
set -u
NAME="${1:?name}"; FILE="${2:?adapter gguf}"; NOW="${3:-}"
HOME_DIR="${PAT_HOME:-$HOME/Documents/Projects/PatIntelligence.nosync}"; NODE="$HOME_DIR/node/bin/node"; [ -x "$NODE" ] || NODE="$HOME/.local/node/bin/node"
D="$(cd "$(dirname "$0")" && pwd)"
[ -f "$FILE" ] || { echo "no adapter at $FILE" >&2; exit 2; }
sh "$D/night-baseline.sh" v1 "" $NOW
sh "$D/night-baseline.sh" "$NAME" "pitcode=$FILE" $NOW
FORCE_ADAPTER=pitcode sh "$D/night-baseline.sh" "$NAME-forced" "pitcode=$FILE" $NOW
"$NODE" "$D/gate.ts" --a v1 --b "$NAME" --c "$NAME-forced"
