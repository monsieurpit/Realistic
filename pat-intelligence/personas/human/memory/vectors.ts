/* bge-m3 vectors of his memories (<persona dir>/memory-vectors.json), so recall finds memories by meaning too ("did you
   ever lose someone?" finds Grand-papa Réal without sharing a word). Filled in lazily, a few at a time, after a reply (never
   while he's answering); recall works without them (words, people, time), just less well. Stored as int8 with a scale,
   like the knowledge library (about 1.4 KB per memory). */
import path from 'node:path';
import { readJson, writeJson } from '../persistence.ts';
import type { Memory } from '../types.ts';

export type Vec = { v: Int8Array; s: number };

export class VectorIndex {
  private file: string;
  map = new Map<string, Vec>();
  private dirty = false;
  constructor(dir: string) {
    this.file = path.join(dir, 'memory-vectors.json');
    const raw = readJson<Record<string, [number, string]>>(this.file, {});
    for (const [id, [s, b64]] of Object.entries(raw)) this.map.set(id, { s, v: new Int8Array(Buffer.from(b64, 'base64').buffer.slice(0)) });
  }
  static pack(vec: number[]): Vec {
    let n = 0; for (const x of vec) n += x * x; n = Math.sqrt(n) || 1; const u = vec.map((x) => x / n);
    const m = Math.max(...u.map(Math.abs)) || 1; const s = m / 127; return { s, v: Int8Array.from(u.map((x) => Math.round(x / s))) };
  }
  missing(mems: Memory[]): Memory[] { return mems.filter((m) => !this.map.has(m.id)); }
  /** embeds up to `max` memories that don't have a vector yet; returns how many were added */
  async fill(mems: Memory[], embed: (t: string) => Promise<number[]>, max = 12): Promise<number> {
    let n = 0;
    for (const m of this.missing(mems).slice(0, max)) {
      try { this.map.set(m.id, VectorIndex.pack(await embed(m.summary + (m.detail ? ' — ' + m.detail : '')))); n++; this.dirty = true; } catch { break; }
    }
    if (n) this.save(); return n;
  }
  save(): void {
    if (!this.dirty) return; const out: Record<string, [number, string]> = {};
    for (const [id, x] of this.map) out[id] = [x.s, Buffer.from(x.v.buffer, x.v.byteOffset, x.v.byteLength).toString('base64')];
    writeJson(this.file, out); this.dirty = false;
  }
}
