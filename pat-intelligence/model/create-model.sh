#!/bin/sh
# Creates pat-intelligence-v1.gguf from Ministral 3 8B (no training: a copy with Pat's name and description in its metadata).
# Usage: sh pat-intelligence/model/create-model.sh   (expects ~/Documents/Projects/PatIntelligence.nosync/models/Ministral-3-8B-Instruct-2512-Q4_K_M.gguf
# and the gguf tools in its venv; install.sh does both)
set -e
HOME_DIR="${PAT_HOME:-$HOME/Documents/Projects/PatIntelligence.nosync}"
BASE="$HOME_DIR/models/Ministral-3-8B-Instruct-2512-Q4_K_M.gguf"
OUT="$HOME_DIR/models/pat-intelligence-v1.gguf"
[ -f "$BASE" ] || { echo "Missing $BASE"; exit 1; }
"$HOME_DIR/venv/bin/gguf-new-metadata" --force \
  --general-name "pat-intelligence-v1" \
  --general-description "Pat Intelligence v1, the assistant of PatOS: Ministral 3 8B Instruct (Mistral AI, Apache 2.0), not retrained, text only. English and Québécois French, never swears, uses PatOS tools for math, weather and actions." \
  "$BASE" "$OUT"
echo "Created $OUT"
