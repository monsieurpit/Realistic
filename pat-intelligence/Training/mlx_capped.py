"""Runs `mlx_lm lora` with MLX's buffer cache capped, so training leaves the Mac room to breathe.
MLX keeps freed GPU buffers in a cache for reuse; uncapped, that cache let the trainer's footprint swing to ~9.6 GB on the
16 GB M4, and one swing (2026-12-15 19:44) took free memory to 9% and stopped the run. Capping the cache costs a little speed
(buffers are reallocated more often) and changes no number the training computes.
  MLX_CACHE_GB (default 1) · MLX_MEMORY_GB (default 8: above it MLX frees its cache before allocating more)
  python mlx_capped.py lora -c config.yaml ...   (same arguments as python -m mlx_lm)"""
import os, runpy, sys
import mlx.core as mx
mx.set_cache_limit(int(float(os.environ.get("MLX_CACHE_GB", "1")) * 2**30))
mx.set_memory_limit(int(float(os.environ.get("MLX_MEMORY_GB", "8")) * 2**30))
print("mlx_capped: cache limit %s GB, memory limit %s GB" % (os.environ.get("MLX_CACHE_GB", "1"), os.environ.get("MLX_MEMORY_GB", "8")), flush=True)
sys.argv = ["mlx_lm"] + sys.argv[1:]
runpy.run_module("mlx_lm", run_name="__main__", alter_sys=True)
