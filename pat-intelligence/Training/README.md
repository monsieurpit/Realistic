# Pat Intelligence: training (pat-intelligence-v2)

LoRA fine-tuning of Pat's model on the Mac that runs it, with MLX. A small adapter (about 42 MB) is trained over the
4-bit MLX copy of the same base model as pat-intelligence-v1 (Ministral 3 8B Instruct 2512, Apache 2.0); the base model
and v1 are never changed. The adapter is converted to GGUF and loaded by llama.cpp with `--lora`, over the unchanged v1
file, so going back to v1 means leaving the adapter out.

Only code is here. The datasets, the hand-written examples, the reports, the checkpoints and the models stay on the Mac in
`~/Documents/Projects/PatIntelligence.nosync/train/` and are never committed. No one's conversations are used.

| File | What it does |
| --- | --- |
| `build-dataset.js` | Builds the examples exactly as PatOS sends them (`brain.build`: same instructions, notes, facts, tools), checks them (no swearing, emoji, secrets, personal data, benchmark questions; right language) and splits them: train / valid / test (held out) |
| `check_dataset.py` | Reads the dataset the way `mlx_lm.lora` will: every example fits in the maximum length, and the loss falls exactly on the answer |
| `train.sh` | Trains (`mlx_lm lora`, 16 layers, rank 16): checks the dataset, keeps the live model unloaded (`TRAINING` marker), schedule counted in optimizer updates, a checkpoint at each validation, a memory watchdog and early stopping |
| `mlx_to_peft.py` | MLX adapter → Hugging Face PEFT adapter (checked: the same change to the weights) |
| `convert_lora.py` | PEFT adapter → GGUF adapter with llama.cpp's converter (works around its Mistral 3 LoRA bug without changing llama.cpp) |
| `verify_lora.py` | Checks that the GGUF adapter does in llama.cpp what the MLX adapter does in MLX |
| `select-adapter.sh` | Picks the best checkpoint: lowest validation losses, then the benchmark (`../eval/bench.js`) on two seeds; never simply the newest |

The benchmark (72 questions graded by a program, with speed and memory) is in `../eval/`. Full details:
[docs/PAT-INTELLIGENCE.md](../../docs/PAT-INTELLIGENCE.md).
