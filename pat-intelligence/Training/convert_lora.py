"""Runs llama.cpp's convert_lora_to_gguf.py for a Ministral 3 adapter (PEFT format, from mlx_to_peft.py).
   Why this wrapper: in llama.cpp b12426, the Mistral3ForConditionalGeneration converter class hands its whole write() to an
   inner text model (Mistral3Model.Ministral3Model), so the LoRA subclass convert_lora_to_gguf.py makes of it is bypassed:
   it then tries to write a full model (vocabulary included) and fails. Here the inner class is given to the LoRA converter
   directly, so its LoRA overrides apply. llama.cpp's own files are not changed.
     convert-venv/bin/python -I pat-intelligence/Training/convert_lora.py <llama.cpp source> <peft dir> --base-model-id ... --outfile ..."""
import sys, runpy, os
src = sys.argv[1]; sys.argv = [os.path.join(src, "convert_lora_to_gguf.py")] + sys.argv[2:]
sys.path.insert(0, src); sys.path.insert(0, os.path.join(src, "gguf-py"))
import conversion
from conversion.mistral3 import Mistral3Model
_get = conversion.get_model_class
def get_model_class(arch, *a, **k):
    if arch == "Mistral3ForConditionalGeneration":
        return Mistral3Model.Ministral3Model
    return _get(arch, *a, **k)
conversion.get_model_class = get_model_class
runpy.run_path(sys.argv[0], run_name="__main__")
