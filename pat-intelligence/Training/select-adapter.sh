#!/bin/sh
# Picks a training run's best adapter: never simply the newest checkpoint.
#   sh pat-intelligence/Training/select-adapter.sh <run name> [how many candidates, default 2]
# 1. the checkpoints with the lowest validation loss (evals.csv, written by train.sh: a checkpoint is saved at each validation)
# 2. each one converted for llama.cpp (mlx_to_peft.py → convert_lora.py) and verified against MLX (verify_lora.py)
# 3. each one run through the benchmark (eval/bench.ts, through Pat's real pipeline) with two seeds, beside v1
# 4. the winner: the most benchmark questions passed over both seeds; a tie goes to the lower validation loss
# Writes runs/<run>/selection.json and keeps each candidate's GGUF adapter in runs/<run>/gguf/. Installs nothing: putting an
# adapter in service is a separate, deliberate step (docs/PAT-INTELLIGENCE.md › Fine-tuning › Installing v2). The held-out
# test set (data/test.jsonl) is not used here; it is looked at once, for the final report.
set -e
H="${PAT_HOME:-$HOME/Documents/Projects/PatIntelligence.nosync}"; T="$H/train"
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
NAME="${1:?run name}"; N="${2:-2}"; RUN="$T/runs/$NAME"; NODE="${NODE:-$H/node/bin/node}"
[ -f "$RUN/evals.csv" ] || { echo "No evals.csv in $RUN"; exit 1; }
mkdir -p "$RUN/gguf" "$RUN/bench"
touch "$T/TRAINING"; trap 'rm -f "$T/TRAINING"' EXIT INT TERM   # (the live model stays unloaded while candidates are tested)

# the candidates: validated iterations that have a checkpoint, lowest validation loss first
CANDS=$(tail -n +2 "$RUN/evals.csv" | while IFS=, read -r it loss; do f="$RUN/adapters/$(printf '%07d' "$it")_adapters.safetensors"; [ -f "$f" ] && echo "$loss $it"; done | sort -n | head -n "$N")
[ -n "$CANDS" ] || { echo "No checkpoint matches a validation"; exit 1; }
echo "Candidates (validation loss, iteration):"; echo "$CANDS"

echo "$CANDS" | while read -r loss it; do
  tag=$(printf '%07d' "$it"); d="$RUN/gguf/$tag"; mkdir -p "$d"
  cp "$RUN/adapters/${tag}_adapters.safetensors" "$d/adapters.safetensors"; cp "$RUN/adapters/adapter_config.json" "$d/"
  "$T/convert-venv/bin/python" -I "$REPO/pat-intelligence/Training/mlx_to_peft.py" "$d/adapters.safetensors" "$d/adapter_config.json" "$d/peft"
  "$T/convert-venv/bin/python" -I "$REPO/pat-intelligence/Training/convert_lora.py" "$T/llama.cpp-src" "$d/peft" --base-model-id mistralai/Ministral-3-8B-Instruct-2512-BF16 --outtype f16 --outfile "$d/lora-f16.gguf" >/dev/null 2>&1
  # verified at its own strength (x1) and amplified (x10): llama.cpp must do what MLX does
  "$T/venv/bin/python" -I "$REPO/pat-intelligence/Training/verify_lora.py" "$T/base/Ministral-3-8B-Instruct-2512-4bit" "$d" "$H/llama/llama-server" "$H/models/pat-intelligence-v1.gguf" "$d/lora-f16.gguf" 10 2>/dev/null | tee "$d/verify.txt"
  for seed in 7 11; do
    "$NODE" "$REPO/pat-intelligence/eval/bench.ts" --name "$NAME-$tag-s$seed" --lora "$d/lora-f16.gguf" --seed "$seed" --out "$RUN/bench" | tail -3
  done
done

# the winner, from the benchmark files
"$NODE" -e '
const fs = require("fs"), path = require("path"); const [run, name] = process.argv.slice(1);
const evals = Object.fromEntries(fs.readFileSync(path.join(run, "evals.csv"), "utf8").trim().split("\n").slice(1).map((l) => { const [i, v] = l.split(","); return [String(i).padStart(7, "0"), +v]; }));
const files = fs.readdirSync(path.join(run, "bench")).filter((f) => f.endsWith(".json"));
const by = {}; files.forEach((f) => { const s = JSON.parse(fs.readFileSync(path.join(run, "bench", f))).summary; const m = /-(\d{7})-s(\d+)$/.exec(s.name); if (!m) return; (by[m[1]] = by[m[1]] || { checkpoint: m[1], valLoss: evals[m[1]], pass: 0, questions: 0, seeds: [] }); by[m[1]].pass += s.pass; by[m[1]].questions += s.questions; by[m[1]].seeds.push({ seed: +m[2], pass: s.pass, tps: s.tps, ttftMs: s.ttftMs, peakUsedGB: s.peakUsedGB }); });
const ranked = Object.values(by).sort((a, b) => b.pass - a.pass || a.valLoss - b.valLoss);
const out = { run: name, chosen: ranked[0] && ranked[0].checkpoint, adapter: ranked[0] && path.join(run, "gguf", ranked[0].checkpoint, "lora-f16.gguf"), ranked, rule: "most benchmark questions passed over seeds 7 and 11; tie: lower validation loss" };
fs.writeFileSync(path.join(run, "selection.json"), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));' "$RUN" "$NAME"
