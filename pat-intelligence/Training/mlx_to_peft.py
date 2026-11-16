"""MLX LoRA adapter -> Hugging Face PEFT adapter (which llama.cpp's convert_lora_to_gguf.py turns into a GGUF adapter).
   An MLX adapter can't be loaded by llama.cpp as it is: its matrices are stored the other way round and named differently.
     convert-venv/bin/python -I pat-intelligence/Training/mlx_to_peft.py <mlx adapters.safetensors> <adapter_config.json> <out dir>
   MLX:  y = W x + scale * (x @ lora_a) @ lora_b      lora_a: (in, r)   lora_b: (r, out)
   PEFT: y = W x + (alpha / r) * B (A x)               A: (r, in) = lora_a.T   B: (out, r) = lora_b.T   alpha = scale * r
   Names: language_model.model.layers.N.self_attn.q_proj.lora_a -> base_model.model.language_model.model.layers.N.self_attn
   .q_proj.lora_A.weight (the base model's own tensor names, which llama.cpp's Mistral 3 converter maps).
   Checked here, for every pair: B @ A * alpha / r equals (lora_a @ lora_b).T * scale (the same change to the weights)."""
import json, sys, os
import numpy as np
import torch
from safetensors.numpy import load_file
from safetensors.torch import save_file

src, cfg_path, out = sys.argv[1], sys.argv[2], sys.argv[3]
cfg = json.load(open(cfg_path)); lp = cfg["lora_parameters"]; r, scale = int(lp["rank"]), float(lp["scale"])
alpha = scale * r
w = load_file(src)
tensors, modules, worst = {}, set(), 0.0
for k in sorted(w):
    if not k.endswith(".lora_a"):
        continue
    base = k[: -len(".lora_a")]; a = w[k].astype(np.float32); b = w[base + ".lora_b"].astype(np.float32)
    A, B = np.ascontiguousarray(a.T), np.ascontiguousarray(b.T)
    # the same weight change, both ways (on a slice: the full products are big)
    d_mlx = (a[:256] @ b[:, :256]).T * scale; d_peft = (B[:256] @ A[:, :256]) * (alpha / r)
    worst = max(worst, float(np.abs(d_mlx - d_peft).max()))
    name = "base_model.model." + base
    tensors[name + ".lora_A.weight"] = torch.from_numpy(A).to(torch.bfloat16)
    tensors[name + ".lora_B.weight"] = torch.from_numpy(B).to(torch.bfloat16)
    modules.add(base.split(".")[-1])
assert worst < 1e-5, "the converted adapter doesn't compute the same change (max difference %g)" % worst
os.makedirs(out, exist_ok=True)
save_file(tensors, os.path.join(out, "adapter_model.safetensors"))
json.dump({"peft_type": "LORA", "task_type": "CAUSAL_LM", "r": r, "lora_alpha": alpha, "lora_dropout": 0.0, "bias": "none",
           "target_modules": sorted(modules), "fan_in_fan_out": False, "base_model_name_or_path": "mistralai/Ministral-3-8B-Instruct-2512"},
          open(os.path.join(out, "adapter_config.json"), "w"), indent=1)
print("PEFT adapter: %d pairs, r=%d, alpha=%g, modules=%s, same weight change (max difference %.1e)" % (len(tensors) // 2, r, alpha, sorted(modules), worst))
