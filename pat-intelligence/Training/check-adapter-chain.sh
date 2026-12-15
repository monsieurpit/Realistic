#!/bin/sh
# The whole adapter chain on one MLX adapter, before trusting it (docs/PAT-INTELLIGENCE.md §27):
#   MLX → PEFT (mlx_to_peft.py) → GGUF (convert_lora.py) → llama.cpp applies it like MLX (verify_lora.py) → loaded at scale 0
#   it changes nothing, and turned on per request it does (check_isolation.py).
#   sh pat-intelligence/Training/check-adapter-chain.sh <dir with adapters.safetensors + adapter_config.json>
# Runs the model (a few minutes): the live model is paused with the TRAINING marker meanwhile (PatOS answers the classic
# way), then the marker is removed, unless a training run already owned it.
set -u
H="${PAT_HOME:-$HOME/Documents/Projects/PatIntelligence.nosync}"; T="$H/train"; REPO="$(cd "$(dirname "$0")/../.." && pwd)"; TR="$REPO/pat-intelligence/Training"
D="${1:?adapter dir}"; OK=0
OWN=""; [ -e "$T/TRAINING" ] || { touch "$T/TRAINING"; OWN=1; }
trap '[ -n "$OWN" ] && rm -f "$T/TRAINING"' EXIT
loaded() { curl -s -m 3 http://127.0.0.1:11435/status 2>/dev/null | grep -q '"chat":true'; }
i=0; while loaded && [ $i -lt 30 ]; do sleep 5; i=$((i + 1)); done
loaded && { echo "the live model is still loaded: not checking"; exit 1; }
echo "== $(date) · $D"
"$T/convert-venv/bin/python" -I "$TR/mlx_to_peft.py" "$D/adapters.safetensors" "$D/adapter_config.json" "$D/peft" || OK=1
"$T/convert-venv/bin/python" -I "$TR/convert_lora.py" "$T/llama.cpp-src" "$D/peft" --base-model-id mistralai/Ministral-3-8B-Instruct-2512-BF16 --outtype f16 --outfile "$D/lora-f16.gguf" >/dev/null 2>&1 || { echo "GGUF conversion failed"; OK=1; }
[ -f "$D/lora-f16.gguf" ] && {
  "$T/venv/bin/python" -I "$TR/verify_lora.py" "$T/base/Ministral-3-8B-Instruct-2512-4bit" "$D" "$H/llama/llama-server" "$H/models/pat-intelligence-v1.gguf" "$D/lora-f16.gguf" || OK=1
  "$T/venv/bin/python" -I "$TR/check_isolation.py" "$H" "$D/lora-f16.gguf" || OK=1
}
[ $OK = 0 ] && echo "ADAPTER CHAIN OK" || echo "ADAPTER CHAIN FAILED"
exit $OK
