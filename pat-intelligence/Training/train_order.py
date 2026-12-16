"""Which example a run trains at each step, for `pit training`: writes <run>/order.json once.
Same order as mlx_lm 0.32.2 (see resume_plan.py): records sorted by len (stable: file order), np.random.seed(seed), one
permutation per epoch, batch size 1. Each step gets the question (the last user message) and the example's kind and language
from the dataset's train.meta.jsonl (a resumed run's rows are copies: looked up in its first run's dataset).
  train/venv/bin/python -I pat-intelligence/Training/train_order.py <run dir>"""
import json, os, re, sys
import numpy as np

run = os.path.abspath(sys.argv[1])
def cfg_of(d):
    c = {}
    for line in open(os.path.join(d, "config.yaml")):
        m = re.match(r'^\s*(\w+): (.*)$', line.rstrip())
        if m: c[m.group(1)] = m.group(2).strip().strip('"')
    return c
cfg = cfg_of(run); data, seed, iters = cfg["data"], int(cfg["seed"]), int(cfg["iters"])
rows = open(os.path.join(data, "train.jsonl")).read().splitlines()
# the meta of each row: from this dataset, or from the first run's dataset for a resume
root, guard = run, 0
while os.path.exists(os.path.join(root, "resume.json")) and guard < 10:
    root = json.load(open(os.path.join(root, "resume.json")))["from"]; guard += 1
rdata = cfg_of(root)["data"]; meta = {}
try:
    for r, m in zip(open(os.path.join(rdata, "train.jsonl")).read().splitlines(), open(os.path.join(rdata, "train.meta.jsonl")).read().splitlines()):
        meta[r] = json.loads(m)
except FileNotFoundError: pass
def question(r):
    msgs = json.loads(r)["messages"]; u = [m for m in msgs if m.get("role") == "user"]
    q = str(u[-1]["content"]) if u else ""
    q = q.split("[their message]")[-1].strip()
    return re.sub(r"\s+", " ", q)[:160]
idx = sorted(range(len(rows)), key=lambda i: len(rows[i]))
np.random.seed(seed); order = []
while len(order) < iters: order += [idx[i] for i in np.random.permutation(len(idx))]
out = [{"q": question(rows[i]), "k": meta.get(rows[i], {}).get("kind", ""), "l": meta.get(rows[i], {}).get("lang", "")} for i in order[:iters]]
json.dump({"examples": len(rows), "steps": out}, open(os.path.join(run, "order.json"), "w"), ensure_ascii=False)
print(len(out), "steps")
