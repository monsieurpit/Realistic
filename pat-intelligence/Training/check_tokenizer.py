"""Checks that training and Pat tokenize text the same way: mlx_lm's tokenizer (transformers, as mlx_lm loads it, and with
fix_mistral_regex=True) against llama.cpp's (llama-tokenize over pat-intelligence-v1.gguf, vocabulary only), on examples
rendered from the datasets. If they differ, an adapter would learn token sequences Pat never sees. Nothing is trained.
    train/venv/bin/python -I pat-intelligence/Training/check_tokenizer.py [examples per dataset, default 40]
2026-12-15: identical on 200 examples from all five datasets; the fix_mistral_regex warning changes nothing for this model.
(llama-tokenize needs --no-escape: by default it turns \\n and \\" in the file into real characters.)"""
import json, sys, glob, subprocess, random, os, tempfile
from transformers import AutoTokenizer
from transformers.utils import logging
logging.set_verbosity_error()
H = os.environ.get('PAT_HOME') or os.path.expanduser('~/Documents/Projects/PatIntelligence.nosync')
base = H + '/train/base/Ministral-3-8B-Instruct-2512-4bit'
plain, fixed = AutoTokenizer.from_pretrained(base), AutoTokenizer.from_pretrained(base, fix_mistral_regex=True)
per = int(sys.argv[1]) if len(sys.argv) > 1 else 40
random.seed(1); same = {'plain': 0, 'fixed': 0}; n = 0; first = None
with tempfile.TemporaryDirectory() as tmp:
    for d in sorted(glob.glob(H + '/train/datasets/*-*-*')):
        rows = [json.loads(l) for l in open(d + '/train.jsonl')]
        for r in random.sample(rows, min(per, len(rows))):
            text = plain.apply_chat_template(r['messages'], tools=r.get('tools'), tokenize=False)
            p = os.path.join(tmp, 'x.txt'); open(p, 'w').write(text)
            out = subprocess.run([H + '/llama/llama-tokenize', '-m', H + '/models/pat-intelligence-v1.gguf', '-f', p, '--ids', '--no-bos', '--no-escape', '--log-disable'], capture_output=True, text=True).stdout.strip().splitlines()[-1]
            ref = json.loads(out); n += 1
            for k, t in (('plain', plain), ('fixed', fixed)):
                ok = t.encode(text, add_special_tokens=False) == ref; same[k] += ok
                if not ok and first is None: first = (os.path.basename(d), k)
print(f'{n} examples: mlx_lm tokenizer = llama.cpp on {same["plain"]}; with fix_mistral_regex on {same["fixed"]}' + (f'; first difference: {first}' if first else ''))
sys.exit(0 if same['plain'] == n else 1)
