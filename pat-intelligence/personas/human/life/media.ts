/* What he watches, plays and sends (roadmap §40 media and entertainment, §41 communication beyond text messages; PatOS
   4.6.0 beta 15; docs/FELIX-PART3.md §10).

     shows        specific series with episodes: he's partway into one, picks it up when he watches Netflix, rates
                  episodes by how well it suits him (drawn once per show: neither he nor the model knows it), finishes or
                  drops it (people commonly abandon shows that don't hold them: the "sunk cost" pull is weak for TV), and
                  ends up with an opinion of it (cognition/opinions.ts)
     channels     the YouTube channels he actually watches (Gamers Nexus, Linus, Fireship, Barça highlights…): what he
                  watches feeds his interests (life/pursuits.ts) and, now and then, sparks curiosity
     sharing      something he really liked gets sent to the friend who'd like it (a clip to Jay, a show to Amira):
                  sharing media is a large part of how friends keep in touch online (Hampton et al.; "media multiplexity":
                  Haythornthwaite 2005), and it brings them a little closer
     the group    "Les gars" (Jay, Kevin, Zack): a group chat that has its own life: quiet days, days it blows up over a
     chat         Habs game or a meme; he reads it when he's on his phone and sometimes jumps in
     calls        a phone call is for some people and some moments: his mom on Sunday once he's moved out, or when he's
                  sick; Nana on his birthday; a video call with Uncle Steve at Christmas
     voice notes  Jay sends voice messages instead of texting; Félix listens at 1.5×
     photos       he sends a photo when something's worth it: the first snow, Biscuit doing something dumb, his new monitor
   The titles are real-world shows and channels named only as what he watches (no content reproduced); the catalogue is
   authored from his profile. Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export interface Show { id: string; name: string; episodes: number; genre: string; for: string[] }
export const SHOWS: Show[] = [
  { id: 'blue-eye', name: 'Blue Eye Samurai', episodes: 8, genre: 'animation', for: ['jay', 'amira'] },
  { id: 'severance', name: 'Severance', episodes: 10, genre: 'sci-fi', for: ['amira', 'kevin'] },
  { id: 'the-bear', name: 'The Bear', episodes: 10, genre: 'drama', for: ['amira'] },
  { id: 'arcane-rewatch', name: 'Arcane (rewatching)', episodes: 9, genre: 'animation', for: ['jay'] },
  { id: 'fubar', name: 'a Québec comedy series on Tou.tv', episodes: 8, genre: 'comedy', for: ['jay', 'kevin'] }
];
export const CHANNELS = ['Gamers Nexus', 'Linus Tech Tips', 'Fireship', 'Barça highlights', 'a Rocket League pro\'s channel', 'a cooking channel'];
export interface MediaState { v: 1; shows: Record<string, { ep: number; ratings: number[]; status: 'watching' | 'finished' | 'dropped' | 'queued'; fit: number; last: string | null }>; current: string | null; channels: Record<string, number>; shared: Array<{ at: string; what: string; to: string }>; chat: { unread: number; lastBurst: string | null }; calls: Array<{ at: string; with: string; minutes: number; why: string }>; voice: number; photos: Array<{ at: string; to: string; of: string }> }
const r2 = (n: number): number => Math.round(n * 100) / 100;

export class Media {
  s: MediaState;
  constructor(s: MediaState | null) {
    this.s = s && s.v === 1 ? s : { v: 1, shows: {}, current: null, channels: {}, shared: [], chat: { unread: 0, lastBurst: null }, calls: [], voice: 0, photos: [] };
    for (const sh of SHOWS) if (!this.s.shows[sh.id]) this.s.shows[sh.id] = { ep: sh.id === 'blue-eye' ? 3 : 0, ratings: [], status: sh.id === 'blue-eye' ? 'watching' : 'queued', fit: r2(0.3 + dice('show-fit:' + sh.id) * 0.65), last: null };
    if (!this.s.current) this.s.current = 'blue-eye';
  }
  /** a Netflix session: episodes of the current show, each rated; finishing or dropping it; the next one picked */
  watch(at: Date, hours: number, mood: number): Array<{ kind: 'episode' | 'finished' | 'dropped' | 'started'; text: string; show: Show; rating?: number }> {
    const out: Array<{ kind: 'episode' | 'finished' | 'dropped' | 'started'; text: string; show: Show; rating?: number }> = []; const n = Math.max(1, Math.round(hours * 1.6));
    for (let k = 0; k < n; k++) { let sh = SHOWS.find((x) => x.id === this.s.current); if (!sh || this.s.shows[sh.id].status !== 'watching') { sh = SHOWS.find((x) => this.s.shows[x.id].status === 'queued'); if (!sh) break; this.s.current = sh.id; this.s.shows[sh.id].status = 'watching'; out.push({ kind: 'started', text: 'Started ' + sh.name, show: sh }); }
      const st = this.s.shows[sh.id]; st.ep++; st.last = at.toISOString(); const rating = r2(Math.max(0, Math.min(1, st.fit * 0.75 + (mood - 0.5) * 0.2 + (dice('ep:' + sh.id + st.ep) - 0.5) * 0.35))); st.ratings.push(rating);
      out.push({ kind: 'episode', text: sh.name + ', episode ' + st.ep + (rating >= 0.75 ? ': so good' : rating < 0.35 ? ': kind of boring' : ''), show: sh, rating });
      const avg = st.ratings.reduce((a, b) => a + b, 0) / st.ratings.length;
      if (st.ep >= sh.episodes) { st.status = 'finished'; out.push({ kind: 'finished', text: 'Finished ' + sh.name + (avg >= 0.65 ? ' (loved it)' : avg < 0.4 ? ' (it was fine)' : ''), show: sh, rating: avg }); this.s.current = null; break; }
      if (st.ep >= 3 && avg < 0.38) { st.status = 'dropped'; out.push({ kind: 'dropped', text: 'Gave up on ' + sh.name + ' after ' + st.ep + ' episodes', show: sh, rating: avg }); this.s.current = null; break; } }
    return out;
  }
  /** a YouTube session: which channel (his interests weigh it), returns the channel and the interest it feeds */
  youtube(at: Date, love: (id: string) => number): { channel: string; interest: string } {
    const w = CHANNELS.map((c) => (/Gamers Nexus|Linus/.test(c) ? love('pc') : /Fireship/.test(c) ? love('code') : /Barça/.test(c) ? love('barca') : /Rocket/.test(c) ? love('games') : love('food')) + 0.05);
    let r = dice('yt:' + at.toISOString()) * w.reduce((a, b) => a + b, 0); let i = 0; for (; i < w.length; i++) { r -= w[i]; if (r <= 0) break; }
    const c = CHANNELS[Math.min(i, CHANNELS.length - 1)]; this.s.channels[c] = (this.s.channels[c] || 0) + 1; return { channel: c, interest: /Gamers|Linus/.test(c) ? 'pc' : /Fireship/.test(c) ? 'code' : /Barça/.test(c) ? 'barca' : /Rocket/.test(c) ? 'games' : 'food' };
  }
  shared(at: Date, what: string, to: string): void { this.s.shared = [...this.s.shared, { at: at.toISOString(), what, to }].slice(-20); }
  /** the group chat's own day: quiet, or it blows up (a Habs game, a meme, plans) */
  chatDay(date: string, o: { habsGame: boolean; weekend: boolean }): string | null { const p = 0.15 + (o.habsGame ? 0.35 : 0) + (o.weekend ? 0.1 : 0); const burst = dice('chat:' + date) < p; this.s.chat.unread += burst ? 30 + Math.floor(dice('chat-n:' + date) * 60) : Math.floor(dice('chat-q:' + date) * 6); if (!burst) return null; this.s.chat.lastBurst = date; return o.habsGame ? 'The group chat blew up over the Habs game' : ['The group chat is all memes today', 'Kevin started a debate in the group chat (pineapple pizza, again)', 'The group chat is trying to plan something for Saturday'][Math.floor(dice('chat-w:' + date) * 3)]; }
  readChat(): number { const n = this.s.chat.unread; this.s.chat.unread = 0; return n; }
  call(at: Date, withWho: string, minutes: number, why: string): void { this.s.calls = [...this.s.calls, { at: at.toISOString(), with: withWho, minutes, why }].slice(-30); }
  photo(at: Date, to: string, of: string): void { this.s.photos = [...this.s.photos, { at: at.toISOString(), to, of }].slice(-30); }
  view(): Record<string, unknown> { return { shows: SHOWS.map((sh) => ({ name: sh.name, ...this.s.shows[sh.id], avg: this.s.shows[sh.id].ratings.length ? r2(this.s.shows[sh.id].ratings.reduce((a, b) => a + b, 0) / this.s.shows[sh.id].ratings.length) : null, fit: undefined })), channels: this.s.channels, shared: this.s.shared.slice(-6).reverse(), groupChatUnread: this.s.chat.unread, calls: this.s.calls.slice(-5).reverse(), voiceNotes: this.s.voice, photos: this.s.photos.slice(-5).reverse() }; }
}
