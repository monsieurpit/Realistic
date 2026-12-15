#!/bin/sh
# The original model is never changed (docs/PAT-INTELLIGENCE.md §27): pat-intelligence-v1.gguf (what Pat serves) and the MLX
# 4-bit base that training reads, weights, config and tokenizer, checked against train/checksums-full.txt (recorded once, from
# the files setup.sh downloaded and checksums.txt confirmed). train.sh runs this before and after every run.
#   sh pat-intelligence/Training/verify-base.sh        exit 0: untouched · 1: a file changed or is missing (stop and restore it)
# Recovery: the GGUF is the stock Ministral 3 8B Instruct 2512 Q4_K_M renamed (a copy is linked in models/ from iCloud › AI ›
# Models); the MLX base is mlx-community/Ministral-3-8B-Instruct-2512-4bit (setup.sh downloads it again).
H="${PAT_HOME:-$HOME/Documents/Projects/PatIntelligence.nosync}"
[ -f "$H/train/checksums-full.txt" ] || { echo "no train/checksums-full.txt"; exit 1; }
cd "$H" && if shasum -a 256 -c --quiet "$H/train/checksums-full.txt"; then echo "base model untouched ($(wc -l < "$H/train/checksums-full.txt" | tr -d ' ') files)"; else echo "BASE MODEL CHANGED OR MISSING: do not train or serve until it is restored"; exit 1; fi
