#!/bin/sh
# Pat Intelligence fine-tuning (LoRA with MLX, on this Mac): trains a small adapter over the 4-bit MLX copy of the same base
# model as pat-intelligence-v1 (Ministral 3 8B Instruct 2512). The base weights are never changed; v1 stays as it is.
#   sh pat-intelligence/Training/train.sh <run name> <iterations> [more mlx_lm lora options]
#   e.g. sh pat-intelligence/Training/train.sh smoke 24 --val-batches 6
#   DATA=<dataset folder> (default train/data; e.g. train/datasets/pitcode-<date>-<hash>) · LAYERS=16 · STOP_HOUR=7 (stops
#   cleanly at that hour, checkpoints kept, so Pat is back for the day)
#   Resuming a stopped run: train/venv/bin/python -I pat-intelligence/Training/resume_plan.py <stopped run> <plan dir>, then
#   RESUME=<plan dir> sh pat-intelligence/Training/train.sh <new run name> 0   (the examples it had not reached, from its checkpoint,
#   at the learning rate it had reached: mlx_lm's own resume would start the schedule and the data order over)
#   Before and after every run, verify-base.sh checks the original model is byte-for-byte what it was.
# Everything goes in PAT_HOME/train/runs/<run name> (outside the repo): config, log, memory samples, a checkpoint at every
# validation (evals.csv lists each one's validation loss; select-adapter.sh picks the best with the benchmark).
# Options checked against mlx-lm 0.32.2 (mlx_lm/lora.py CONFIG_DEFAULTS, tuner/utils.py build_schedule, tuner/trainer.py).
# While it runs:
#   - train/TRAINING exists, so the Pat Intelligence service doesn't load its model (PatOS answers the classic way). It is
#     removed on every exit: normal end, error, Ctrl-C, kill (trap EXIT)
#   - training starts only once the live model is verified unloaded, and only on a dataset check_dataset.py passed
#   - a watchdog samples memory every 10 s; it stops training once (not repeatedly) if swap grows by more than 3 GB, free
#     memory falls under 10 %, or the validation loss got worse two evaluations in a row (early stopping). It then waits
#     for MLX to exit by itself (2 minutes), and only then forces it
H="${PAT_HOME:-$HOME/Documents/Projects/PatIntelligence.nosync}"; T="$H/train"
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
NAME="${1:?run name}"; ITERS="${2:?iterations}"; shift 2
RUN="$T/runs/$NAME"; BASE="$T/base/Ministral-3-8B-Instruct-2512-4bit"
DATA="${DATA:-$T/data}"; LAYERS="${LAYERS:-16}"; STOP_HOUR="${STOP_HOUR:-}"
MAXLEN="${MAXLEN:-2304}"; ACC=8   # patos datasets need MAXLEN=2816 (French prompts are longer)
[ -f "$BASE/config.json" ] || { echo "Missing the base model: $BASE"; exit 1; }
sh "$REPO/pat-intelligence/Training/verify-base.sh" || { echo "The base model is not the original: not training"; exit 1; }
LR=1.0e-4; LR0=1.0e-6; LREND=1.0e-6; RESUME_ARGS=""
if [ -n "${RESUME:-}" ]; then
  [ -f "$RESUME/resume.json" ] || { echo "RESUME=$RESUME has no resume.json (make it with resume_plan.py)"; exit 1; }
  rj() { "$T/venv/bin/python" -I -c "import json,sys; print(json.load(open(sys.argv[1]))[sys.argv[2]])" "$RESUME/resume.json" "$1"; }
  DATA="$RESUME"; ITERS=$(rj left); LR=$(rj lr_reached); LREND=$(rj lr_end); RESUME_ARGS="--resume-adapter-file $(rj checkpoint)"
  echo "Resuming $(rj from) at its iteration $(rj done): $ITERS iterations left, learning rate $LR"
fi
[ -f "$DATA/train.jsonl" ] || { echo "Build the dataset first: node pat-intelligence/Training/build-datasets.ts"; exit 1; }
[ -e "$RUN" ] && { echo "$RUN already exists: pick another run name (runs are never overwritten)"; exit 1; }

# 1. the dataset: everything fits in MAXLEN tokens and is masked exactly on its answer (mlx_lm would truncate silently)
"$T/venv/bin/python" -I "$REPO/pat-intelligence/Training/check_dataset.py" "$BASE" "$DATA" "$MAXLEN" 2>/dev/null || { echo "Dataset check failed: not training"; exit 1; }

# 2. the schedule counts optimizer updates (one every ACC iterations), not iterations
UPD=$(( (ITERS + ACC - 1) / ACC ))
WARM=$(( UPD >= 40 ? UPD / 15 : 0 ))            # ~7 % warm-up on a real run; none on a few-step smoke test
[ -n "$RESUME_ARGS" ] && WARM=3                  # (a resumed run: the optimizer state is new, so 3 updates back up to the rate it had)
EVAL=$(( ITERS >= 400 ? 192 : ITERS / 2 ))       # validation (and a checkpoint) every 192 iterations = 24 updates (a full validation takes ~7 min)
[ "$EVAL" -lt 1 ] && EVAL=1
mkdir -p "$RUN"
cat > "$RUN/config.yaml" <<YAML
model: "$BASE"
train: true
data: "$DATA"
fine_tune_type: lora
optimizer: adamw
mask_prompt: true
num_layers: $LAYERS
batch_size: 1
grad_accumulation_steps: $ACC
iters: $ITERS
learning_rate: $LR
lr_schedule:
  name: cosine_decay
  warmup: $WARM
  warmup_init: $LR0
  arguments: [$LR, $(( UPD - WARM > 1 ? UPD - WARM : 1 )), $LREND]
steps_per_report: 8
steps_per_eval: $EVAL
save_every: $EVAL
val_batches: -1
adapter_path: "$RUN/adapters"
max_seq_length: $MAXLEN
grad_checkpoint: true
seed: 7
lora_parameters:
  keys: ["self_attn.q_proj", "self_attn.k_proj", "self_attn.v_proj", "self_attn.o_proj", "mlp.gate_proj", "mlp.up_proj", "mlp.down_proj"]
  rank: 16
  scale: 2.0
  dropout: 0.05
YAML
cp "$DATA/manifest.json" "$RUN/dataset-manifest.json"
shasum -a 256 "$DATA/"*.jsonl > "$RUN/dataset-sha256.txt"
[ -n "${RESUME:-}" ] && cp "$RESUME/resume.json" "$RUN/resume.json"
# what made this run: code, libraries, base model (so a result can be reproduced or explained later)
{ echo "repo $(git -C "$REPO" rev-parse --short HEAD)$(git -C "$REPO" status --porcelain -- pat-intelligence | grep -q . && echo +dirty)"; "$T/venv/bin/python" -I -c "from importlib.metadata import version as v; print('mlx', v('mlx')); print('mlx_lm', v('mlx_lm')); print('transformers', v('transformers'))"; cat "$H/train/checksums-full.txt"; } > "$RUN/env.txt" 2>&1

# 3. the marker, removed whatever happens from here on
PID=""
cleanup() { [ -n "$PID" ] && kill -0 "$PID" 2>/dev/null && { kill -TERM "$PID"; sleep 5; kill -KILL "$PID" 2>/dev/null; }; rm -f "$T/TRAINING"; }
trap cleanup EXIT
trap 'echo "interrupted"; exit 130' INT TERM HUP
touch "$T/TRAINING"

# 4. the live model must be unloaded (it unloads after its idle minute; the marker keeps it from loading again)
loaded() { curl -s -m 3 http://127.0.0.1:11435/status 2>/dev/null | grep -q '"chat":true'; }
i=0; while loaded && [ $i -lt 30 ]; do echo "waiting for the live model to unload…"; sleep 5; i=$((i + 1)); done
if loaded; then echo "The live model is still loaded after 150 s: not training (two models at once would swap)"; exit 1; fi

swap() { sysctl -n vm.swapusage | sed -n 's/.*used = \([0-9.]*\)M.*/\1/p'; }
freep() { memory_pressure 2>/dev/null | sed -n 's/.*free percentage: \([0-9]*\)%.*/\1/p'; }
S0=$(swap); echo "time,swap_mb,free_pct" > "$RUN/memory.csv"; echo "iter,val_loss" > "$RUN/evals.csv"
echo "Training $NAME: $ITERS iterations = $UPD updates (warm-up $WARM), validation every $EVAL · log: $RUN/log.txt"
# -u: the log is written as it happens (buffered, it lagged up to an hour behind and early stopping read old numbers)
# mlx_capped.py: same as -m mlx_lm, with MLX's buffer cache capped (MLX_CACHE_GB=1, MLX_MEMORY_GB=8) so free memory stays up
# set -m: a job started with & in a script ignores SIGINT; with job control it doesn't (and stop() sends SIGTERM anyway)
set -m
PYTHONUNBUFFERED=1 "$T/venv/bin/python" -u "$REPO/pat-intelligence/Training/mlx_capped.py" lora -c "$RUN/config.yaml" $RESUME_ARGS "$@" > "$RUN/log.txt" 2>&1 &
PID=$!

# 5. the watchdog: one stop at most, then wait for MLX to finish by itself
STOP=""; STOPAT=0; WORSE=0; BEST=""
stop() { [ -n "$STOP" ] && return; STOP="$1"; STOPAT=$(date +%s); echo "STOPPING: $1" | tee -a "$RUN/log.txt"; kill -TERM "$PID" 2>/dev/null; } # (checkpoints already on disk are kept)
while kill -0 "$PID" 2>/dev/null; do
  S=$(swap); F=$(freep); echo "$(date +%H:%M:%S),$S,$F" >> "$RUN/memory.csv"
  if [ -z "$STOP" ]; then
    [ -n "$S" ] && [ "$(echo "$S - $S0 > 3072" | bc)" = 1 ] && stop "swap grew from ${S0} MB to ${S} MB"
    [ -n "$F" ] && [ "$F" -lt 10 ] && stop "free memory at ${F}%"
    [ -n "$STOP_HOUR" ] && [ "$(date +%H)" -eq "$STOP_HOUR" ] && stop "morning: ${STOP_HOUR}:00, Pat is back for the day (resume next night)"
    # validation losses so far (the log's table, colors removed): early stopping after two worse ones in a row
    sed 's/\x1b\[[0-9;]*m//g' "$RUN/log.txt" | sed -n 's/^ *\([0-9][0-9]*\) *val \([0-9.][0-9.]*\).*/\1,\2/p' > "$RUN/evals.tmp"
    if [ "$(wc -l < "$RUN/evals.tmp")" -gt "$(($(wc -l < "$RUN/evals.csv") - 1))" ]; then
      L=$(tail -1 "$RUN/evals.tmp" | cut -d, -f2); tail -1 "$RUN/evals.tmp" >> "$RUN/evals.csv"
      if [ -z "$BEST" ] || [ "$(echo "$L < $BEST" | bc)" = 1 ]; then BEST=$L; WORSE=0; else WORSE=$((WORSE + 1)); fi
      [ "$WORSE" -ge 2 ] && stop "early stop: validation loss worse twice in a row (best $BEST, now $L)"
    fi
  elif [ $(( $(date +%s) - STOPAT )) -gt 120 ]; then
    echo "MLX did not exit 2 minutes after being asked: forcing it" | tee -a "$RUN/log.txt"; kill -KILL "$PID" 2>/dev/null
  fi
  sleep 10
done
wait "$PID"; CODE=$?; PID=""
rm -f "$RUN/evals.tmp"
echo "exit=$CODE stop=${STOP:-none}" >> "$RUN/log.txt"
sh "$REPO/pat-intelligence/Training/verify-base.sh" >> "$RUN/log.txt" 2>&1 || echo "WARNING: the base model changed during the run (see $RUN/log.txt)"
# the best checkpoint by validation loss (select-adapter.sh still decides with the benchmark)
[ -s "$RUN/evals.csv" ] && sort -t, -k2 -g "$RUN/evals.csv" | grep -v "^iter" | head -1 > "$RUN/best-val.txt"
if [ -n "$STOP" ]; then echo "Stopped ($STOP); MLX exited with $CODE. Checkpoints kept: $(ls "$RUN/adapters" | grep -c safetensors)"
elif [ "$CODE" -ne 0 ]; then echo "Training failed (exit $CODE): see $RUN/log.txt"
else echo "Done: $(ls "$RUN/adapters" | grep -c safetensors) checkpoints; validation losses in $RUN/evals.csv; pick the best with select-adapter.sh"; fi
exit "$CODE"
