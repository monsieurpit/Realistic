"""Checks a Pat Intelligence dataset the way mlx_lm.lora will read it (same tokenizer calls as mlx_lm/tuner/datasets.py,
ChatDataset with mask_prompt), before any training:
  - every rendered example fits in max_seq_length (mlx_lm would cut longer ones silently, answer included)
  - the prompt part (all messages but the last, as mlx_lm renders it for the mask) is an exact prefix of the whole example,
    so the loss falls exactly on the assistant's answer
  - every example has answer tokens to learn (at least 2: the answer and its end-of-turn)
    train/venv/bin/python -I pat-intelligence/Training/check_dataset.py <base model dir> <data dir> <max_seq_length>
Exits 1 if any example fails. Prints the length distribution and how many answer tokens are learned."""
import json, sys, os
from transformers import AutoTokenizer

base, data, max_len = sys.argv[1], sys.argv[2], int(sys.argv[3])
tok = AutoTokenizer.from_pretrained(base)
bad = []
for split in ("train", "valid", "test"):
    lens, learned = [], []
    for n, line in enumerate(open(os.path.join(data, split + ".jsonl"))):
        if not line.strip():
            continue
        ex = json.loads(line); msgs, tools = ex["messages"], ex.get("tools")
        full = tok.apply_chat_template(msgs, tools=tools, return_dict=False)
        gen = msgs[-1].get("role") == "assistant"
        prompt = tok.apply_chat_template(msgs[:-1], tools=tools, add_generation_prompt=gen, return_dict=False)
        lens.append(len(full)); learned.append(len(full) - len(prompt))
        if len(full) > max_len:
            bad.append((split, n, "too long: %d > %d tokens" % (len(full), max_len)))
        if full[: len(prompt)] != prompt:
            bad.append((split, n, "the prompt is not a prefix of the whole example (the mask would be wrong)"))
        if len(full) - len(prompt) < 2:
            bad.append((split, n, "no answer tokens to learn"))
    s = sorted(lens)
    print("%-5s %4d examples · tokens min %d, median %d, max %d · learned tokens per example: median %d, total %d"
          % (split, len(s), s[0], s[len(s) // 2], s[-1], sorted(learned)[len(learned) // 2], sum(learned)))
for b in bad[:20]:
    print("FAIL", *b)
print("OK: every example fits in %d tokens and is masked exactly on its answer" % max_len if not bad else "%d problems" % len(bad))
sys.exit(1 if bad else 0)
