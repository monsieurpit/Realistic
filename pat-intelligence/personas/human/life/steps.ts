/* What happens inside an activity (roadmap §16.2; PatOS 4.6.0 beta 10; docs/FELIX-LIFE-EVENTS.md §12). A stretch of
   studying isn't one block: it's focus blocks whose length depends on how alert he is and his self-control, breaks
   between them, a snack when hunger nags, the phone when his control is low, and sometimes the point where he stops
   absorbing anything. Each step has a quality, and the work it gets done is the sum of the good minutes, not the clock.

     focus        a block of real work; longer when he's alert and in control (about 20–50 min) [sustained attention
                  declines with time on task and with sleepiness: the model's numbers, shaped to that direction]
     break        a short pause between blocks (a few minutes), more of them when he's tired
     snack        hunger interrupts (he gets up for something), then back
     phone        a check that turns into ten minutes, likelier with low self-control and boredom
     fade         the end of useful work: past a point, more time at the desk does little

   For study, the project and code. Deterministic (the world's dice). It doesn't choose the activity: it says what the
   time he gave it was made of. */
import { dice } from '../cognition/core/dice.ts';

export interface Step { kind: 'focus' | 'break' | 'snack' | 'phone' | 'fade'; minutes: number; quality: number }
export interface Session { steps: Step[]; goodMinutes: number; summary: string; summaryFr: string }
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);

/** how a stretch of `minutes` of study/project/code was spent, from his state at the start */
export function session(key: string, minutes: number, o: { alertness: number; control: number; hunger: number; boredom: number }): Session {
  const steps: Step[] = []; let left = Math.max(5, Math.round(minutes)); let i = 0; let fatigue = 1 - o.alertness;
  while (left > 0 && i < 20) {
    const d = (k: string): number => dice('step:' + key + ':' + i + ':' + k);
    if (fatigue > 0.75 && steps.some((s) => s.kind === 'focus')) { steps.push({ kind: 'fade', minutes: left, quality: 0.1 }); break; }
    const block = Math.max(10, Math.round(20 + 30 * o.alertness * (0.5 + o.control * 0.5) - fatigue * 10 + (d('len') - 0.5) * 10));
    const m = Math.min(left, block); steps.push({ kind: 'focus', minutes: m, quality: clamp(0.4 + o.alertness * 0.4 + o.control * 0.2 - fatigue * 0.2) }); left -= m; fatigue += m / 240;
    if (left <= 0) break;
    if (o.hunger > 0.6 && !steps.some((s) => s.kind === 'snack') && d('snack') < o.hunger) { const s = Math.min(left, 8); steps.push({ kind: 'snack', minutes: s, quality: 0 }); left -= s; continue; }
    if (d('phone') < clamp(0.15 + o.boredom * 0.3 - o.control * 0.25)) { const s = Math.min(left, 10 + Math.round(d('pl') * 15)); steps.push({ kind: 'phone', minutes: s, quality: 0 }); left -= s; i++; continue; }
    const b = Math.min(left, 3 + Math.round(fatigue * 8)); steps.push({ kind: 'break', minutes: b, quality: 0 }); left -= b; i++;
  }
  const good = Math.round(steps.filter((s) => s.kind === 'focus').reduce((n, s) => n + s.minutes * s.quality, 0));
  const blocks = steps.filter((s) => s.kind === 'focus').length, phones = steps.filter((s) => s.kind === 'phone').length, faded = steps.some((s) => s.kind === 'fade'), snack = steps.some((s) => s.kind === 'snack');
  const parts: string[] = [blocks + ' focused block' + (blocks > 1 ? 's' : '')]; const partsFr: string[] = [blocks + ' bloc' + (blocks > 1 ? 's' : '') + ' concentré' + (blocks > 1 ? 's' : '')];
  if (snack) { parts.push('a snack break'); partsFr.push('une pause collation'); } if (phones) { parts.push(phones === 1 ? 'one phone detour' : phones + ' phone detours'); partsFr.push(phones === 1 ? 'un détour sur son cell' : phones + ' détours sur son cell'); }
  if (faded) { parts.push('then nothing was going in anymore'); partsFr.push('pis après, plus rien rentrait'); }
  return { steps, goodMinutes: good, summary: parts.join(', '), summaryFr: partsFr.join(', ') };
}
