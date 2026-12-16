/* A llama-server (llama.cpp, on the Mac's GPU) that is started when needed and stopped when idle.
   Nothing is loaded until someone talks to Pat; after idleSeconds without a message the process is stopped, so the model uses
   no memory the rest of the time. idleSeconds 0, or "keepLoaded": true in config.json, keep it for the maximum: 15 minutes. */
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { log, wait, HOME, type Config } from '../config.ts';

/** (§27) a training run owns the GPU while train/TRAINING exists: no model of the live service loads, and a loaded one is
    unloaded within seconds once it is idle (two 5 GB models at once swap). Every caller goes through Model.ensure, so this holds
    for Pat, Félix, his life, the racer and the preload alike. The benchmark's own copy (PAT_NO_RELAY) is what's being tested. */
export function trainingOwnsGpu(): boolean { return !process.env.PAT_NO_RELAY && fs.existsSync(path.join(HOME, 'train', 'TRAINING')); }

/** at most 15 minutes loaded without a message (Patrick, 4.5): idleSeconds, and "keepLoaded"/0 mean the 15 minutes */
export const MAX_IDLE_SECONDS = 15 * 60;
export function idleSecondsOf(c: Config): number { return c.keepLoaded || c.idleSeconds <= 0 ? MAX_IDLE_SECONDS : Math.min(c.idleSeconds, MAX_IDLE_SECONDS); }

export class Model {
  name: string;
  args: string[];
  port: number;
  proc: ChildProcess | null = null;
  starting: Promise<void> | null = null;
  busy = 0;
  timer: NodeJS.Timeout | null = null;
  loadedAt = 0;
  /** (4.5) slots whose prompt cache is saved to disk before unloading and restored when loading again (llama-server's
   *  --slot-save-path): the prompts read before come back in a fraction of a second instead of being read again
   *  (~200 tokens/s on the M4: ~10 s for Félix's). Nothing stays in memory between: the 15-minute rule holds. */
  keepSlots: number[] = []; slotDir = '';
  /** (§27) the adapters' default scales (adapters.ts loraDefaults): set right after loading and checked, or the model is
   *  stopped: an adapter left at llama.cpp's default scale would change every answer */
  loraDefaults: Array<{ id: number; scale: number }> = [];
  /** (language evaluation) attached to a model server another process runs: never started, stopped, saved or restored here */
  external = false;
  private cfg: () => Config;

  constructor(name: string, args: string[], port: number, cfg: () => Config) { this.name = name; this.args = args; this.port = port; this.cfg = cfg; }
  url(p: string): string { return 'http://127.0.0.1:' + this.port + p; }
  async healthy(): Promise<boolean> { try { const r = await fetch(this.url('/health'), { signal: AbortSignal.timeout(1500) }); return r.ok; } catch { return false; } }
  async ensure(): Promise<void> {
    if (!this.external && trainingOwnsGpu()) throw new Error(this.name + ' not loaded: a training run is using the GPU (train/TRAINING)');
    if (this.external) { if (await this.healthy()) return; throw new Error(this.name + ' (attached) is not running on port ' + this.port); }
    if (this.timer) clearTimeout(this.timer);
    if (this.proc && !this.starting) return;
    if (this.starting) return this.starting;
    this.starting = (async () => {
      const t0 = Date.now(); log('loading', this.name);
      const proc = spawn(this.cfg().llama, this.args.concat(['--port', String(this.port), '--host', '127.0.0.1']), { stdio: ['ignore', 'ignore', 'pipe'] });
      this.proc = proc;
      let err = ''; proc.stderr!.on('data', (d: Buffer) => { err = (err + d).slice(-4000); });
      proc.on('exit', (code) => { if (this.proc === proc) { log(this.name, 'stopped', code == null ? '' : code); this.proc = null; } });
      for (let i = 0; i < 600; i++) { if (!this.proc) throw new Error(this.name + ' did not start: ' + err.split('\n').filter(Boolean).slice(-3).join(' | ')); if (await this.healthy()) break; await wait(150); }
      if (!(await this.healthy())) { this.stop(); throw new Error(this.name + ' took too long to load'); }
      if (this.loraDefaults.length) {
        let ok = false;
        try {
          await fetch(this.url('/lora-adapters'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.loraDefaults), signal: AbortSignal.timeout(5000) });
          const now = await (await fetch(this.url('/lora-adapters'), { signal: AbortSignal.timeout(5000) })).json() as Array<{ id: number; scale: number }>;
          ok = this.loraDefaults.every((d) => now.some((a) => a.id === d.id && Math.abs(a.scale - d.scale) < 1e-6));
        } catch { ok = false; }
        if (!ok) { this.stop(); throw new Error(this.name + ': the adapters could not be switched off by default: not serving with them'); }
        log(this.name + ': adapters off by default (' + this.loraDefaults.map((d) => d.id + '=' + d.scale).join(', ') + ')');
      }
      this.loadedAt = Date.now(); log(this.name, 'ready in', ((Date.now() - t0) / 1000).toFixed(1) + 's');
      await this.restoreSlots();
    })().finally(() => { this.starting = null; });
    return this.starting;
  }
  /** (§27) checked every 10 s: the marker appeared and nothing is generating: unload now, not after the idle minutes */
  private watch = setInterval(() => { if (this.proc && !this.starting && !this.busy && !this.external && trainingOwnsGpu()) { log('unloading', this.name, '(a training run needs the GPU)'); this.stop(); } }, 10000).unref();
  hold(): void { this.busy++; if (this.timer) clearTimeout(this.timer); this.lastUse = Date.now(); }
  release(): void { this.busy = Math.max(0, this.busy - 1); this.idle(); }
  /** when it was last used for a real answer (the keep-hot heartbeat only runs for 15 minutes after that) */
  lastUse = 0;
  idle(): void {
    if (this.timer) clearTimeout(this.timer); if (this.busy || this.external) return;
    const s = idleSecondsOf(this.cfg());
    this.timer = setTimeout(async () => { if (this.busy) return; await this.saveSlots(); if (this.busy) return; log('unloading', this.name, '(idle ' + s + 's)'); this.stop(); }, s * 1000);
  }
  stop(): void { if (this.external) return; if (this.timer) clearTimeout(this.timer); const p = this.proc; this.proc = null; if (p) { p.kill('SIGTERM'); setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* already gone */ } }, 5000); } }
  get loaded(): boolean { return this.external || (!!this.proc && !this.starting); }
  private file(id: number): string { return this.name.replace(/[^\w.-]/g, '_') + '-slot' + id + '.bin'; }
  /** the prepared prompts, to disk (before unloading) */
  async saveSlots(): Promise<void> {
    if (this.external || !this.keepSlots.length || !this.slotDir || !this.proc) return; const t0 = Date.now(); let n = 0;
    for (const id of this.keepSlots) { try { const r = await fetch(this.url('/slots/' + id + '?action=save'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filename: this.file(id) }), signal: AbortSignal.timeout(15000) }); if (r.ok) n++; } catch { /* that slot was empty */ } }
    if (n) log(this.name + ': saved ' + n + ' prepared prompts in ' + (Date.now() - t0) + ' ms');
  }
  /** and back (after loading): only files that exist; a stale one (other model, other prompt) just doesn't match later */
  async restoreSlots(): Promise<void> {
    if (this.external || !this.keepSlots.length || !this.slotDir) return; const t0 = Date.now(); let n = 0;
    const fs = await import('node:fs'); const path = await import('node:path');
    for (const id of this.keepSlots) {
      if (!fs.existsSync(path.join(this.slotDir, this.file(id)))) continue;
      try { const r = await fetch(this.url('/slots/' + id + '?action=restore'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filename: this.file(id) }), signal: AbortSignal.timeout(15000) }); if (r.ok) n++; } catch { /* next time */ }
    }
    if (n) log(this.name + ': restored ' + n + ' prepared prompts in ' + (Date.now() - t0) + ' ms');
  }
}
