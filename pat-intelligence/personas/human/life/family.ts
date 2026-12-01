/* Family life (roadmap §42; PatOS 4.6.0 beta 15; docs/FELIX-PART3.md §6). The Bergeron-Walshes: his dad Martin (an
   electrician, wants him in a "real trade"), his mom Sarah (a nurse, watches his sleep), Chloé (16, Secondaire 5), Biscuit,
   grand-maman Lise in Jonquière, Nana in the West Island, Uncle Steve in Halifax.

     traditions    the year's family moments, each on its real day: the réveillon on Christmas Eve and Christmas at
                   Nana's, New Year's Day, the sugar shack in late March, Mother's and Father's Day, the Fête nationale
                   (June 24), Thanksgiving, Chloé's volleyball final. Each is planned (a commitment: a family plan he can
                   keep or break), and going or not is his decision against everything else that day
     tension       with each of them, from what passes between them: his dad bringing up the DEP when Félix is stressed
                   or sure of his own path, his mom about his sleep or his room, Chloé borrowing his charger. Tension
                   fades with ordinary good time together, and spikes in an argument
     arguments     when a topic comes up and the tension is already high, or he's stressed and tired: a real argument
                   (raised voices at supper), and then it lingers. Families repair: a gesture (his dad offering a ride,
                   his mom making pâté chinois), time, or him apologizing (repair after conflict is the norm, not the
                   exception, in close relationships: Gottman & Levenson 1992 on repair attempts)
   Deterministic. The dates are the real ones for Québec; the details are authored from his profile. */
import { dice } from '../cognition/core/dice.ts';

export interface Tradition { id: string; what: string; whatFr: string; where: string; minute: number; durationMin: number; date: (y: number) => string }
const nth = (y: number, m: number, wd: number, n: number): string => { const d = new Date(Date.UTC(y, m - 1, 1, 12)); while (d.getUTCDay() !== wd) d.setUTCDate(d.getUTCDate() + 1); d.setUTCDate(d.getUTCDate() + (n - 1) * 7); return d.toISOString().slice(0, 10); };
export const TRADITIONS: Tradition[] = [
  { id: 'reveillon', what: 'the réveillon at home (tourtière, the whole family, gifts at midnight)', whatFr: 'le réveillon à la maison', where: 'home', minute: 19 * 60, durationMin: 300, date: (y) => y + '-12-24' },
  { id: 'christmas', what: 'Christmas lunch at Nana\'s in the West Island', whatFr: 'le dîner de Noël chez Nana', where: 'home', minute: 12 * 60, durationMin: 240, date: (y) => y + '-12-25' },
  { id: 'new-year', what: 'New Year\'s Day supper (his dad\'s cipaille)', whatFr: 'le souper du Jour de l\'An', where: 'home', minute: 17 * 60, durationMin: 180, date: (y) => y + '-01-01' },
  { id: 'sugar-shack', what: 'the sugar shack with the family (tire sur la neige, too many pancakes)', whatFr: 'la cabane à sucre en famille', where: 'home', minute: 11 * 60, durationMin: 300, date: (y) => nth(y, 3, 6, 4) },
  { id: 'mothers-day', what: 'Mother\'s Day brunch at Chez Lili', whatFr: 'le brunch de la fête des Mères', where: 'brunch', minute: 10 * 60 + 30, durationMin: 120, date: (y) => nth(y, 5, 0, 2) },
  { id: 'fete-nationale', what: 'the Fête nationale: the family BBQ and the fireworks in the park', whatFr: 'la Saint-Jean : le BBQ pis les feux d\'artifice', where: 'park', minute: 18 * 60, durationMin: 240, date: (y) => y + '-06-24' },
  { id: 'fathers-day', what: 'Father\'s Day: watching the game with his dad', whatFr: 'la fête des Pères : regarder la game avec son père', where: 'home', minute: 15 * 60, durationMin: 180, date: (y) => nth(y, 6, 0, 3) },
  { id: 'thanksgiving', what: 'Thanksgiving supper', whatFr: 'le souper de l\'Action de grâce', where: 'home', minute: 17 * 60, durationMin: 180, date: (y) => nth(y, 10, 1, 2) },
  { id: 'chloe-final', what: 'Chloé\'s volleyball final', whatFr: 'la finale de volleyball de Chloé', where: 'community', minute: 18 * 60 + 30, durationMin: 120, date: (y) => nth(y, 4, 6, 3) }
];
export interface FamilyState { v: 1; tension: Record<string, number>; fights: Array<{ who: string; about: string; at: string; repaired?: string; how?: string }>; done: Record<string, string>; lastDay: string | null }
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export class Family {
  s: FamilyState;
  constructor(s: FamilyState | null) { this.s = s && s.v === 1 ? s : { v: 1, tension: { dad: 0.25, mom: 0.15, chloe: 0.15 }, fights: [], done: {}, lastDay: null }; }
  /** the traditions coming up within `days` (for the plans: commitments the family made) */
  upcoming(date: string, days: number): Array<{ t: Tradition; date: string }> {
    const out: Array<{ t: Tradition; date: string }> = []; const y = Number(date.slice(0, 4)); const until = new Date(Date.parse(date + 'T12:00:00Z') + days * 864e5).toISOString().slice(0, 10);
    for (const t of TRADITIONS) for (const yy of [y, y + 1]) { const d = t.date(yy); if (d >= date && d <= until) out.push({ t, date: d }); } return out;
  }
  /** an argument or a calm talk that happened (social/talk.ts › talkOrFight decides which): it raises the tension, and a fight lingers until it's repaired */
  record(who: string, about: string, fight: boolean, at: Date): void { const t = this.s.tension[who] ?? 0.2; this.s.tension[who] = r3(clamp(t + (fight ? 0.25 : 0.03))); if (fight) this.s.fights = [...this.s.fights, { who, about, at: at.toISOString() }].slice(-30); }
  /** a topic one of them brings up: does it turn into an argument? (tension, his stress and fatigue, how sure he is on it) */
  topic(who: string, about: string, o: { stress: number; fatigue: number; conviction: number; key: string; at: Date }): { fight: boolean; text: string } {
    const t = this.s.tension[who] ?? 0.2; const p = clamp(0.05 + t * 0.6 + o.stress * 0.25 + o.fatigue * 0.15 + (/DEP|trade|métier/i.test(about) ? o.conviction * 0.25 : 0) - 0.15);
    const fight = dice('famfight:' + o.key) < p; this.s.tension[who] = r3(clamp(t + (fight ? 0.25 : 0.04)));
    if (fight) this.s.fights = [...this.s.fights, { who, about, at: o.at.toISOString() }].slice(-30);
    return { fight, text: fight ? ({ dad: 'He and his dad got into it about ' + about + '; voices went up at the table', mom: 'He snapped at his mom about ' + about + ', and she went quiet', chloe: 'He and Chloé fought about ' + about } as Record<string, string>)[who] || 'An argument about ' + about : 'Talked about ' + about + ' with ' + who + '; it stayed calm' };
  }
  /** a day: tension fades with ordinary good time; an open fight gets repaired (a gesture, time, or an apology he makes) */
  day(date: string, o: { together: string[]; apologized: string[] }): Array<{ who: string; text: string }> {
    if (this.s.lastDay === date) return []; this.s.lastDay = date; const out: Array<{ who: string; text: string }> = [];
    for (const who of Object.keys(this.s.tension)) { this.s.tension[who] = r3(clamp(this.s.tension[who] - (o.together.includes(who) ? 0.04 : 0.015)));
      const f = this.s.fights.filter((x) => x.who === who && !x.repaired).pop(); if (!f) continue; const age = (Date.parse(date) - Date.parse(f.at)) / 864e5;
      const how = o.apologized.includes(who) ? 'he apologized' : dice('famrepair:' + who + date) < 0.15 + age * 0.05 ? (({ dad: 'his dad offered him a ride, like nothing happened', mom: 'his mom made pâté chinois', chloe: 'Chloé sent him a dumb meme' } as Record<string, string>)[who] || 'it blew over') : null;
      if (how) { f.repaired = date; f.how = how; this.s.tension[who] = r3(clamp(this.s.tension[who] - 0.15)); out.push({ who, text: 'Made up with ' + (who === 'dad' ? 'his dad' : who === 'mom' ? 'his mom' : 'Chloé') + ': ' + how }); } }
    return out;
  }
  openFight(who: string): boolean { return this.s.fights.some((x) => x.who === who && !x.repaired); }
  view(): Record<string, unknown> { return { tension: this.s.tension, fights: this.s.fights.slice(-6).reverse(), traditions: Object.entries(this.s.done).slice(-8).map(([k, v]) => ({ what: k, how: v })) }; }
}
