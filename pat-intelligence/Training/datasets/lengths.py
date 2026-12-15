"""Token length of each example, exactly as mlx_lm renders it (the base model's chat template, with the tools).
   python -I lengths.py <base model dir> <examples.jsonl>  →  one number per line. Used by common.ts finalize()."""
import json, sys
from transformers import AutoTokenizer
from transformers.utils import logging
logging.set_verbosity_error()
tok = AutoTokenizer.from_pretrained(sys.argv[1])
for line in open(sys.argv[2]):
    if line.strip():
        ex = json.loads(line)
        print(len(tok.apply_chat_template(ex["messages"], tools=ex.get("tools"), return_dict=False)))
