/* A llama-server (llama.cpp, on the Mac's GPU) that is started when needed and stopped when idle.
   Nothing is loaded until someone talks to Pat; after idleSeconds without a message the process is stopped, so the model uses
   no memory the rest of the time. idleSeconds 0, or "keepLoaded": true in config.json, keep it for the maximum: 15 minutes. */
import { spawn, type ChildProcess } from 'node:child_process';
import { log, wait, type Config } from '../config.ts';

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
  private cfg: () => Config;

  constructor(name: string, args: string[], port: number, cfg: () => Config) { this.name = name; this.args = args; this.port = port; this.cfg = cfg; }
  url(p: string): string { return 'http://127.0.0.1:' + this.port + p; }
  async healthy(): Promise<boolean> { try { const r = await fetch(this.url('/health'), { signal: AbortSignal.timeout(1500) }); return r.ok; } catch { return false; } }
  async ensure(): Promise<void> {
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
      this.loadedAt = Date.now(); log(this.name, 'ready in', ((Date.now() - t0) / 1000).toFixed(1) + 's');
    })().finally(() => { this.starting = null; });
    return this.starting;
  }
  hold(): void { this.busy++; if (this.timer) clearTimeout(this.timer); this.lastUse = Date.now(); }
  release(): void { this.busy = Math.max(0, this.busy - 1); this.idle(); }
  /** when it was last used for a real answer (the keep-hot heartbeat only runs for 15 minutes after that) */
  lastUse = 0;
  idle(): void {
    if (this.timer) clearTimeout(this.timer); if (this.busy) return;
    const s = idleSecondsOf(this.cfg());
    this.timer = setTimeout(() => { if (!this.busy) { log('unloading', this.name, '(idle ' + s + 's)'); this.stop(); } }, s * 1000);
  }
  stop(): void { if (this.timer) clearTimeout(this.timer); const p = this.proc; this.proc = null; if (p) { p.kill('SIGTERM'); setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* already gone */ } }, 5000); } }
  get loaded(): boolean { return !!this.proc && !this.starting; }
}
