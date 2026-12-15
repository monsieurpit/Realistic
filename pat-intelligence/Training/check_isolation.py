"""The isolation proof for per-subject adapters (docs/PAT-INTELLIGENCE.md §27): llama-server started the way runtime.ts starts it
   with adapters (-np 7, the adapter loaded at scale 0) must answer byte for byte like v1 alone when a request names no
   adapter, still after a request that used it; and naming it must change the answer. Greedy decoding, fixed seed.
     python3 -I pat-intelligence/Training/check_isolation.py <PAT_HOME> <adapter.gguf>
   Loads the model twice in a row: the live model must be unloaded (the M4's GPU holds one copy). Exits 1 if it fails."""
import json, subprocess, sys, time, urllib.request
H, lora = sys.argv[1], sys.argv[2]
PORT = 11471
PROMPTS = ["Explain what a loop is in one sentence.", "Écris un programme PitCode qui affiche 1 à 3.", "What is PatOS?"]
def post(path, body):
    r = urllib.request.Request("http://127.0.0.1:%d%s" % (PORT, path), json.dumps(body).encode(), {"Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(r, timeout=180).read())
def run(extra, requests):
    p = subprocess.Popen([H + "/llama/llama-server", "-m", H + "/models/pat-intelligence-v1.gguf", "-c", "4096", "-np", "7", "-kvu", "-ngl", "99", "-fa", "on", "--cache-type-k", "q8_0", "--cache-type-v", "q8_0", "--jinja", "--port", str(PORT), "--host", "127.0.0.1", "--no-webui"] + extra, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(240):
            try:
                if json.loads(urllib.request.urlopen("http://127.0.0.1:%d/health" % PORT, timeout=2).read()).get("status") == "ok": break
            except Exception: pass
            time.sleep(0.5)
        out = {}
        for name, lora_field, slot in requests:
            for q in PROMPTS:
                b = {"messages": [{"role": "user", "content": q}], "temperature": 0, "max_tokens": 48, "seed": 7, "cache_prompt": True, "id_slot": slot}
                if lora_field is not None: b["lora"] = lora_field
                out[(name, q)] = post("/v1/chat/completions", b)["choices"][0]["message"]["content"]
        return out
    finally:
        p.terminate(); p.wait(30)
a = run([], [("v1", None, 5)])
b = run(["--lora-init-without-apply", "--lora-scaled", lora + ":0"], [("plain", None, 5), ("adapter", [{"id": 0, "scale": 1.0}], 6), ("plain-again", None, 5)])
same = sum(a[("v1", q)] == b[("plain", q)] for q in PROMPTS); again = sum(a[("v1", q)] == b[("plain-again", q)] for q in PROMPTS); diff = sum(a[("v1", q)] != b[("adapter", q)] for q in PROMPTS)
print("isolation (adapter loaded at 0 = v1, byte for byte): %d/%d" % (same, len(PROMPTS)))
print("after an adapter request, plain is still v1: %d/%d" % (again, len(PROMPTS)))
print("switching (naming the adapter changes the answer): %d/%d" % (diff, len(PROMPTS)))
print("sample v1:      ", repr(a[("v1", PROMPTS[0])][:90])); print("sample adapter: ", repr(b[("adapter", PROMPTS[0])][:90]))
sys.exit(0 if same == again == len(PROMPTS) and diff >= 1 else 1)
