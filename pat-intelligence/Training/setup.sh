#!/bin/sh
# Pat Intelligence training: installs what training needs, all under PAT_HOME/train (nothing system-wide, never trains).
#   sh pat-intelligence/Training/setup.sh
#   - train/venv          Python 3.12 + mlx-lm (the version train.sh's options were checked against) + hf downloader
#   - train/convert-venv  Python 3.12 + torch (CPU) + transformers: MLX adapter -> PEFT -> GGUF (select-adapter.sh)
#   - train/llama.cpp-src llama.cpp's source at the commit of the llama-server Pat runs (its LoRA converter)
#   - train/base/Ministral-3-8B-Instruct-2512-4bit   the 4-bit MLX copy of pat-intelligence-v1's base model (~5 GB)
#   - train/checksums.txt sha256 of v1 (never changed) and of the base, to check later
# Safe to run again: every step skips what's already there.
set -e
H="${PAT_HOME:-$HOME/Documents/Projects/PatIntelligence.nosync}"; T="$H/train"
UV="${UV:-$HOME/.local/bin/uv}"; MLXLM_VERSION=0.32.2
BASE_REPO=mlx-community/Ministral-3-8B-Instruct-2512-4bit
mkdir -p "$T/base"
say() { echo "== $(date '+%H:%M:%S') $*"; }

say "1/5 training venv"
[ -x "$T/venv/bin/python" ] || "$UV" venv --python 3.12 "$T/venv"
VIRTUAL_ENV="$T/venv" "$UV" pip install --python "$T/venv/bin/python" "mlx-lm==$MLXLM_VERSION" "huggingface_hub[cli]" pyyaml

say "2/5 conversion venv"
[ -x "$T/convert-venv/bin/python" ] || "$UV" venv --python 3.12 "$T/convert-venv"
"$UV" pip install --python "$T/convert-venv/bin/python" --index-strategy unsafe-best-match \
  --extra-index-url https://download.pytorch.org/whl/cpu torch safetensors transformers numpy sentencepiece protobuf mistral-common

say "3/5 llama.cpp source (same commit as Pat's llama-server)"
COMMIT=$("$H/llama/llama-server" --version 2>&1 | sed -n 's/.*commit \([0-9a-f]*\).*/\1/p')
BUILD=$("$H/llama/llama-server" --version 2>&1 | sed -n 's/.*build \([0-9]*\).*/\1/p')
if [ ! -d "$T/llama.cpp-src/.git" ]; then
  git init -q "$T/llama.cpp-src"; git -C "$T/llama.cpp-src" remote add origin https://github.com/ggml-org/llama.cpp.git
fi
# llama.cpp tags each build "b<number>"; the tag must point at the same commit as Pat's llama-server
git -C "$T/llama.cpp-src" fetch -q --depth 1 origin "refs/tags/b$BUILD:refs/tags/b$BUILD" && git -C "$T/llama.cpp-src" checkout -q "b$BUILD"
case "$(git -C "$T/llama.cpp-src" rev-parse HEAD)" in "$COMMIT"*) ;; *) echo "llama.cpp b$BUILD is not commit $COMMIT"; exit 1;; esac
"$UV" pip install --python "$T/convert-venv/bin/python" -e "$T/llama.cpp-src/gguf-py"

say "4/5 base model ($BASE_REPO)"
"$T/venv/bin/hf" download "$BASE_REPO" --local-dir "$T/base/Ministral-3-8B-Instruct-2512-4bit"

say "5/5 checksums"
( cd "$H/models" && shasum -a 256 pat-intelligence-v1.gguf
  cd "$T/base/Ministral-3-8B-Instruct-2512-4bit" && shasum -a 256 *.safetensors ) > "$T/checksums.txt"
cat "$T/checksums.txt"
say "SETUP_DONE (llama.cpp $COMMIT, mlx-lm $MLXLM_VERSION)"
