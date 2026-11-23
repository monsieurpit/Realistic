/* Pat Intelligence training status, for watching a run from elsewhere (read-only: it reads logs and the Mac's memory
   counters, writes three JSON files in train/status/, and touches nothing else: not the run, its config or the models).
     node pat-intelligence/Training/status.ts [run name, default v2-e3]
   status.json  { rows: [one row: state, iteration, epoch, losses, checkpoints, early stopping, memory, heat] }
   losses.json  { rows: [{ iter, epoch, train_loss | val_loss }] }
   memory.json  { rows: [{ time, swap_mb, free_pct }] } (the run's own 10-second samples, thinned to ~200 points) */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const H = process.env.PAT_HOME || path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync'); const T = path.join(H, 'train');
const NAME = process.argv[2] || 'v2-e3'; const RUN = path.join(T, 'runs', NAME); const OUT = process.env.PAT_STATUS_OUT || path.join(T, 'status');
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } };
const sh = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', timeout: 15000 }); } catch (e) { return String(e.stdout || ''); } };
const META = [{ label: 'status.ts', value: fs.readFileSync(import.meta.filename, 'utf8'), type: 'code', lang: 'typescript' }, { label: 'Reads', value: 'train/overnight.log, train/runs/' + NAME + '/{log.txt, config.yaml, evals.csv, memory.csv, adapters/}, memory_pressure, sysctl vm.swapusage, vm_stat, pmset -g therm' }];

// the run
const EPOCH = (() => { try { return JSON.parse(read(path.join(RUN, 'dataset-manifest.json'))).split.train; } catch (e) { return 786; } })();
const total = +(/^iters: (\d+)/m.exec(read(path.join(RUN, 'config.yaml'))) || [0, 0])[1];
const every = +(/^steps_per_eval: (\d+)/m.exec(read(path.join(RUN, 'config.yaml'))) || [0, 0])[1];
const log = read(path.join(RUN, 'log.txt')).replace(/\x1b\[[0-9;]*m/g, '');
const losses = []; let lastTrain = null, lastVal = null;
log.split('\n').forEach((l) => {
  let m = /^\s*(\d+)\s+val\s+([\d.]+)/.exec(l); if (m) { lastVal = { iter: +m[1], loss: +m[2] }; losses.push({ iter: +m[1], epoch: +(+m[1] / EPOCH).toFixed(2), val_loss: +m[2] }); return; }
  m = /^\s*(\d+)\s+([\d.]+)\s*[▼▲=]?\s+\d/.exec(l); if (m) { lastTrain = { iter: +m[1], loss: +m[2] }; losses.push({ iter: +m[1], epoch: +(+m[1] / EPOCH).toFixed(2), train_loss: +m[2] }); }
});
const iter = Math.max(lastTrain ? lastTrain.iter : 0, lastVal ? lastVal.iter : 0);
const vals = losses.filter((x) => x.val_loss != null);
let best = null, worse = 0; vals.forEach((v) => { if (!best || v.val_loss < best.val_loss) { best = v; worse = 0; } else worse++; });
const ckpts = (() => { try { return fs.readdirSync(path.join(RUN, 'adapters')).filter((f) => /^\d{7}_adapters\.safetensors$/.test(f)).map((f) => +f.slice(0, 7)).sort((a, b) => a - b); } catch (e) { return []; } })();
const running = !!sh('pgrep', ['-f', 'mlx_lm lora']).trim();
const stopLine = (/STOPPING: (.+)/.exec(log) || [])[1]; const exitLine = /exit=(\d+) stop=(\S+)/.exec(log);
const overnight = read(path.join(T, 'overnight.log'));
let state;
if (running) state = stopLine ? 'stopping' : 'training';
else if (exitLine) state = stopLine ? 'stopped' : exitLine[1] === '0' ? 'completed' : 'failed';
else if (!fs.existsSync(RUN)) state = /baseline done/.test(overnight) ? 'starting' : /smoke selection done/.test(overnight) ? 'baseline (measuring v1 first)' : 'waiting';
else state = 'not running';
// time per iteration, from the log file's age and progress (rough)
const started = fs.existsSync(path.join(RUN, 'memory.csv')) ? fs.statSync(path.join(RUN, 'config.yaml')).mtimeMs : null;
const perIter = started && iter > 0 ? (Date.now() - started) / iter : null;
const eta = running && perIter && total ? new Date(Date.now() + perIter * (total - iter)).toISOString() : null;

// the Mac
const free = +(/free percentage: (\d+)%/.exec(sh('memory_pressure', [])) || [0, NaN])[1];
const swapTxt = sh('sysctl', ['-n', 'vm.swapusage']); const swap = +(/used = ([\d.]+)M/.exec(swapTxt) || [0, NaN])[1]; const swapTotal = +(/total = ([\d.]+)M/.exec(swapTxt) || [0, NaN])[1];
const vm = sh('vm_stat', []); const page = +(/page size of (\d+)/.exec(vm) || [0, 16384])[1]; const g = (k) => +((new RegExp(k + ':\\s+(\\d+)')).exec(vm) || [0, 0])[1] * page / 1e9;
const therm = sh('pmset', ['-g', 'therm']); const thermWarn = therm.split('\n').filter((l) => /level|limit/i.test(l) && !/No .* has been recorded/i.test(l)).map((l) => l.trim()).join('; ');
const baseline = ['v1-clean-s7', 'v1-clean-s11'].map((n) => { const f = (fs.existsSync(path.join(T, 'reports')) ? fs.readdirSync(path.join(T, 'reports')) : []).filter((x) => x.startsWith('bench-' + n + '-') && x.endsWith('.json')).sort().pop(); if (!f) return null; const s = JSON.parse(read(path.join(T, 'reports', f))).summary; return s.pass + '/' + s.questions; });

const status = {
  updated: new Date().toISOString(), run: NAME, state, stop_reason: stopLine || null,
  iteration: iter, total_iterations: total, percent: total ? Math.round(iter / total * 1000) / 10 : 0,
  epoch: +(iter / EPOCH).toFixed(2), total_epochs: total ? +(total / EPOCH).toFixed(1) : 0,
  train_loss: lastTrain && lastTrain.loss, val_loss: lastVal && lastVal.loss, val_iter: lastVal && lastVal.iter,
  best_val_loss: best && best.val_loss, best_val_iter: best && best.iter, worse_in_a_row: worse, early_stop_after: 2,
  checkpoints: ckpts.length, last_checkpoint: ckpts.length ? ckpts[ckpts.length - 1] : null, next_checkpoint: every && total ? Math.min(total, (Math.floor(iter / every) + 1) * every) : null,
  eta, seconds_per_iteration: perIter ? Math.round(perIter / 100) / 10 : null,
  free_pct: free, swap_mb: Math.round(swap), swap_total_mb: Math.round(swapTotal), app_gb: +(g('Anonymous pages') - g('Pages purgeable')).toFixed(1), wired_gb: +g('Pages wired down').toFixed(1), compressed_gb: +g('Pages occupied by compressor').toFixed(1),
  thermal: thermWarn || 'none recorded', v1_baseline_seed7: baseline[0], v1_baseline_seed11: baseline[1]
};
const mem = read(path.join(RUN, 'memory.csv')).trim().split('\n').slice(1).filter(Boolean).map((l) => { const [time, s, f] = l.split(','); return { time, swap_mb: +s, free_pct: f === '' ? null : +f }; });
const step = Math.max(1, Math.ceil(mem.length / 200));
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'status.json'), JSON.stringify({ rows: [status], meta: META }));
fs.writeFileSync(path.join(OUT, 'losses.json'), JSON.stringify({ rows: losses, meta: META }));
fs.writeFileSync(path.join(OUT, 'memory.json'), JSON.stringify({ rows: mem.filter((_, i) => i % step === 0 || i === mem.length - 1), meta: META }));
console.log(JSON.stringify(status));
