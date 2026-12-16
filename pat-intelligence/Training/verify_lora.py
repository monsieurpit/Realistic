"""Checks that a converted GGUF adapter does in llama.cpp what the MLX adapter does in MLX (the conversion's real test).
   Both engines read the same prompts, without and with the adapter (amplified, so its effect is well above the noise of
   their two different 4-bit formats), and the change it makes to the next-token log-probabilities is compared, token by
   token, over the tokens both engines rank highest. A correct conversion moves them the same way (correlation near 1);
   a wrong one (matrices swapped, rows in the wrong order) doesn't.
     train/venv/bin/python -I pat-intelligence/Training/verify_lora.py <mlx base> <mlx adapters dir> <llama-server> <base gguf> <adapter gguf> [amplify]
   The two engines run one after the other (never both models in memory at once). Exits 1 if the correlation is under 0.9."""
import json, os, shutil, subprocess, sys, tempfile, time, urllib.request
import numpy as np

mlx_base, mlx_adapters, server, base_gguf, lora_gguf = sys.argv[1:6]
amp = float(sys.argv[6]) if len(sys.argv) > 6 else 20.0
PROMPTS = ["The capital of France is", "Pat, the assistant of PatOS, says hello and", "Bonjour! Aujourd'hui il fait", "def add(a, b):\n    return", "To open Spotlight in PatOS, press"]
PORT = 11470

def post(path, body):
    r = urllib.request.Request("http://127.0.0.1:%d%s" % (PORT, path), json.dumps(body).encode(), {"Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(r, timeout=120).read())

# 1. llama.cpp: the adapter loaded, its scale switched between 0 and the amplified value
proc = subprocess.Popen([server, "-m", base_gguf, "--lora", lora_gguf, "--lora-init-without-apply", "-c", "1024", "-ngl", "99", "--port", str(PORT), "--host", "127.0.0.1", "--no-webui"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(240):
        try:
            if json.loads(urllib.request.urlopen("http://127.0.0.1:%d/health" % PORT, timeout=2).read()).get("status") == "ok": break
        except Exception: pass
        time.sleep(0.5)
    llama = {}
    for scale in (0.0, amp):
        post("/lora-adapters", [{"id": 0, "scale": scale}])
        for p in PROMPTS:
            j = post("/completion", {"prompt": p, "n_predict": 1, "n_probs": 40, "temperature": 0, "cache_prompt": False, "post_sampling_probs": False})
            top = j["completion_probabilities"][0]["top_logprobs"]
            llama[(scale, p)] = {t["id"]: t["logprob"] for t in top}
finally:
    proc.terminate(); proc.wait(timeout=30)

# 2. MLX: the same adapter, its scale multiplied the same way
import mlx.core as mx
from mlx_lm import load
tmp = tempfile.mkdtemp()
for f in os.listdir(mlx_adapters):
    if f in ("adapters.safetensors", "adapter_config.json"): shutil.copy(os.path.join(mlx_adapters, f), tmp)
cfg = json.load(open(os.path.join(tmp, "adapter_config.json"))); cfg["lora_parameters"]["scale"] *= amp
json.dump(cfg, open(os.path.join(tmp, "adapter_config.json"), "w"))
def mlx_logprobs(adapter):
    model, tok = load(mlx_base, adapter_path=adapter) if adapter else load(mlx_base)
    out = {}
    for p in PROMPTS:
        ids = [tok.bos_token_id] + tok.encode(p, add_special_tokens=False)
        logits = model(mx.array([ids]))[0, -1].astype(mx.float32)
        lp = logits - mx.logsumexp(logits); out[p] = np.array(lp)
    del model; mx.clear_cache(); return out
m0, m1 = mlx_logprobs(None), mlx_logprobs(tmp)
shutil.rmtree(tmp)

# 3. the change, token by token, on the tokens llama.cpp ranks highest with and without the adapter
dl, dm = [], []
for p in PROMPTS:
    a, b = llama[(0.0, p)], llama[(amp, p)]
    for t in set(a) & set(b):
        dl.append(b[t] - a[t]); dm.append(float(m1[p][t] - m0[p][t]))
dl, dm = np.array(dl), np.array(dm)
if len(dl) < 30:  # (2026-12-16: a real adapter amplified x10 changed every top token, nothing was compared, and the run went on)
    print("FAIL: only %d tokens to compare: amplify less (a trained adapter: 1 or 2; the tiny test adapter: 20)" % len(dl)); sys.exit(1)
c = float(np.corrcoef(dl, dm)[0, 1])
print("tokens compared: %d · mean |change| llama.cpp %.3f, MLX %.3f · correlation %.3f" % (len(dl), np.abs(dl).mean(), np.abs(dm).mean(), c))
print("OK: the GGUF adapter does what the MLX adapter does" if c >= 0.9 else "FAIL: the converted adapter does not match")
sys.exit(0 if c >= 0.9 else 1)
