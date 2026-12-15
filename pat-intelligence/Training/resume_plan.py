"""How to continue a run that stopped early (morning stop, watchdog, power) without training anything twice: mlx_lm's
--resume-adapter-file reloads the weights only, so a plain restart would re-warm the learning rate, start the cosine over and
show the first examples again (same seed, same order). This works out exactly what the stopped run saw and writes:
  <out>/train.jsonl          the examples it had not reached yet (valid/test linked unchanged, so validation stays comparable)
  <out>/resume.json          checkpoint, iterations done/left, the learning rate it had reached, the schedule to continue with
Order, as mlx_lm 0.32.2 makes it (lora.py run: np.random.seed(seed); tuner/trainer.py iterate_batches): examples sorted by
len(record), which is the same for every chat record (stable sort: file order), batch size 1, then one np.random.permutation
per epoch. Checked against those sources; a different mlx_lm version refuses (the order could differ).
  train/venv/bin/python -I pat-intelligence/Training/resume_plan.py <stopped run dir> <out dir>"""
import json, math, os, re, sys
import numpy as np
from importlib.metadata import version

run, out = sys.argv[1], sys.argv[2]
assert version("mlx_lm") == "0.32.2", "mlx_lm %s: the data order was only checked for 0.32.2" % version("mlx_lm")
cfg = {}
for line in open(os.path.join(run, "config.yaml")):
    m = re.match(r'^\s*(\w+): (.*)$', line.rstrip())
    if m: cfg[m.group(1)] = m.group(2).strip().strip('"')
data, seed, iters, acc = cfg["data"], int(cfg["seed"]), int(cfg["iters"]), int(cfg["grad_accumulation_steps"])
assert int(cfg["batch_size"]) == 1, "only batch size 1 is planned here"
lr_args = [float(x) for x in re.findall(r'[0-9.e+-]+', cfg["arguments"])] if "arguments" in cfg else None
warm = int(cfg.get("warmup", 0))
ckpts = sorted(f for f in os.listdir(os.path.join(run, "adapters")) if re.match(r'^\d{7}_adapters\.safetensors$', f))
assert ckpts, "no checkpoint to resume from"
ck = ckpts[-1]; done = int(ck[:7])
rows = open(os.path.join(data, "train.jsonl")).read().splitlines()
recs = [json.loads(r) for r in rows]
lens = [len(r) for r in recs]
idx = sorted(range(len(recs)), key=lambda i: lens[i])
np.random.seed(seed)
order = []
while len(order) < iters: order += [idx[i] for i in np.random.permutation(len(idx))]
seen, left = order[:done], order[done:iters]
os.makedirs(out)
open(os.path.join(out, "train.jsonl"), "w").write("\n".join(rows[i] for i in left) + "\n")
for f in ("valid.jsonl", "test.jsonl", "manifest.json"):
    if os.path.exists(os.path.join(data, f)): os.symlink(os.path.join(data, f), os.path.join(out, f))
# the learning rate the stopped run had reached (mlx: linear warm-up over `warm` updates, then cosine_decay(init, steps, end))
upd = done // acc
if lr_args:
    init, steps, end = lr_args
    lr = (1e-6 + (init - 1e-6) * upd / warm) if upd < warm else end + (init - end) * 0.5 * (1 + math.cos(math.pi * min(upd - warm, steps) / steps))
else: lr = float(cfg.get("learning_rate", 1e-4)); end = lr
plan = {"from": os.path.abspath(run), "checkpoint": os.path.join(os.path.abspath(run), "adapters", ck), "done": done, "left": len(left),
        "epochs_planned": iters / len(recs), "lr_reached": lr, "lr_end": end,
        "schedule": "a 3-update warm-up back to lr_reached (the optimizer state was not saved), then cosine to lr_end over the rest",
        "unique_left": len(set(left)), "seen_twice_in_left": len(left) - len(set(left) - set(seen)) if iters <= len(recs) else None}
json.dump(plan, open(os.path.join(out, "resume.json"), "w"), indent=1)
print(json.dumps(plan, indent=1))
