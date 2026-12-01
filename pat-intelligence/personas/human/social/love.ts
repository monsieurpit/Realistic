/* How a relationship is made, moment by moment (PatOS 4.6.0 beta 25; docs/FELIX-LOVE.md). Not a script of romance: the
   small behaviours that relationship research finds decide whether couples grow closer, each done by Félix or Noémie from
   their own state, with their consequences.

     bids          small reaches for attention or connection ("look at this", a joke, her hand on his arm). The other
                   turns toward, away (misses it: phone, distracted, tired) or against (irritated). Couples still together
                   six years later turned toward about 86% of bids; those who divorced, about 33% (Gottman & Driver;
                   Gottman 1999). Turning toward builds trust and satisfaction a little each time; missing bids erodes
                   them slowly
     good news     when one shares good news, the other's response matters: active-constructive ("that's amazing, tell me
                   everything") builds the relationship; passive or deflecting doesn't (capitalization: Gable, Reis,
                   Impett & Asher 2004)
     depth         closeness grows with mutual self-disclosure that deepens gradually (Altman & Taylor 1973; Aron et al.
                   1997's fast-friends procedure): each time together, what they talk about can go one step deeper,
                   when trust allows and when the other matched the last step
     affection     holding hands, a hug, a kiss: what's comfortable grows with the relationship's stage and both people's
                   comfort, never ahead of the other's; nothing explicit, ever
     upkeep        between dates: a good-morning or goodnight text, checking in, remembering what matters to her (her
                   show, her EP), a small gift now and then. Relationship maintenance (Stafford & Canary 1991:
                   positivity, assurances, openness) predicts satisfaction and commitment
     skill         dating gets easier with practice: less nervous, better at listening and at reading her (his
                   "romance skill" grows with dates, and lowers the anxiety a date carries)
     early love    people newly in love think about their partner a great deal (Fisher 2004); that intensity eases over
                   the first year or two as love becomes more companionate (Hatfield & Walster 1978)
   Deterministic. Rates are this model's, the directions the evidence's. Model behaviour, not a claim about feelings. */
import { dice } from '../cognition/core/dice.ts';

export interface Moment { at: string; by: 'him' | 'her'; kind: 'bid' | 'news' | 'depth' | 'affection' | 'upkeep' | 'gift' | 'turn'; text: string; response: 'toward' | 'away' | 'against' | 'active' | 'passive' | null; delta: number; /** (beta 30) their own words, when the model voiced them */ says?: string }
export interface LoveState { v: 1; skill: number; depth: number; affection: number; bids: { toward: number; away: number; against: number }; moments: Moment[]; lastUpkeep: string | null; lastGift: string | null; /** (beta 28) things he made or planned for her, given the next time they're together */ gestures?: Array<{ at: string; kind: string; what: string; given?: string }>; /** (beta 28) a date idea he's saving to surprise her with */ surprise?: string | null; /** (beta 30) tonight's thread: what each of them did and said (social/date-minds.ts) */ lines?: Array<{ at: string; by: 'him' | 'her'; does: string; says?: string; kind?: string }>; /** (beta 30) a move still waiting for the other's answer */ awaiting?: { by: 'him' | 'her'; at: string; does: string; says?: string } | null; /** (beta 30) the evening in progress */ run?: { from: string; with: string } | null; /** (beta 33) what's been brought up tonight */ topics?: string[] }
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
const cl = (n: number): number => Math.max(0, Math.min(1, n));
export const DEPTH = ['what music they love and hate', 'their families, the funny parts', 'what they want to do after school', 'what they\'re afraid of, a little', 'something they\'ve never told anyone', 'what they want in a relationship'];
export const AFFECTION = ['holding hands', 'her head on his shoulder', 'a long hug', 'a kiss', 'falling asleep next to each other'];

export class Love {
  s: LoveState;
  constructor(s: LoveState | null) { this.s = s && s.v === 1 ? s : { v: 1, skill: 0.35, depth: 0.15, affection: 0.25, bids: { toward: 0, away: 0, against: 0 }, moments: [], lastUpkeep: null, lastGift: null }; }
  /** how much of a date's nerves practice takes off (0–0.6) */
  ease(): number { return r3(this.s.skill * 0.6); }
  /** a few minutes together: someone makes a bid, the other responds; sometimes they go a step deeper, or closer */
  together(o: { voiced?: boolean; at?: string; setting?: 'walk' | 'metro' | 'eating' | 'home' | 'morning' | 'skating' | 'screen' | 'shop'; name: string; key: string; distracted: number; tired: number; irritated: number; trust: number; herWarmth: number; stage: string; herNews: string | null; outside: boolean }): Moment[] {
    const out: Moment[] = []; const d = (k: string): number => dice('love:' + k + ':' + o.key); const at = o.at || new Date().toISOString(); const nm = o.name; const recent = this.s.moments.slice(-24).filter((m) => Math.abs(Date.parse(at) - Date.parse(m.at)) < 100 * 60000).map((m) => m.text); /* (not the same moment within the hour and a half) */
    { const g = (this.s.gestures || []).find((x) => !x.given && Date.parse(x.at) < Date.parse(at)); if (g && d('give') < 0.5) { g.given = at; const warm = d('gr') < cl(0.7 + o.herWarmth * 0.3 - o.distracted * 0.2); out.push({ at, by: 'him', kind: 'gift', text: 'He ' + g.what + (warm ? '; she was really touched' : '; she smiled, a bit distracted'), response: warm ? 'toward' : 'away', delta: warm ? 0.025 : 0.004 }); this.s.moments = [...this.s.moments, ...out].slice(-80); return out; } } /* (what he made for her, given in person: small gestures of thoughtfulness are among the clearest signs of care: Stafford & Canary 1991) */
    if (o.voiced) { const out2: Moment[] = []; const allowed2 = ['dating', 'together', 'established', 'committed', 'engaged', 'married'].indexOf(o.stage); void allowed2; if (o.trust >= 0.45 + this.s.depth * 0.3 && d('deep') < 0.08 && Math.floor((this.s.depth + 0.04) * DEPTH.length) > Math.floor(this.s.depth * DEPTH.length) && this.s.depth < 0.97) { const i = Math.min(DEPTH.length - 1, Math.floor((this.s.depth + 0.04) * DEPTH.length)); this.s.depth = r3(cl(this.s.depth + 0.04)); out2.push({ at, by: d('dwho') < 0.5 ? 'him' : 'her', kind: 'depth', text: 'They talked about ' + DEPTH[i] + ', further than they ever had', response: null, delta: 0.015 }); } this.s.moments = [...this.s.moments, ...out2].slice(-80); return out2; } /* (beta 30: when the two of them are voiced by the models, what they do comes from there; only the slow deepening stays here) */
    if (d('any') > 0.3) { this.s.moments = [...this.s.moments, ...out].slice(-80); return out; } /* (not every few minutes: most of the time is just being together) */
    const herBid = d('who') < 0.5 + (o.herWarmth - 0.6) * 0.5; const set = o.setting || (o.outside ? 'walk' : 'home');
    const HER: Record<string, string[]> = { walk: ['pointed out the lights on the water', 'leaned into him when the wind picked up', 'took a Polaroid of them by the river', 'asked what he was thinking about', 'told him a dumb joke from her band\'s group chat', 'stopped to watch the ice along the shore'], metro: ['shared one of her earbuds with him', 'leaned her head on his shoulder', 'laughed at a terrible ad above the seats', 'showed him a song she can\'t stop listening to'], eating: ['stole a bite of his food', 'told him about her band\'s first gig', 'asked what his favourite thing to eat is', 'laughed at the way he eats phở'], home: ['put on a song she loves and hummed along', 'stole his hoodie', 'asked about the posters on his wall', 'scrolled through her Polaroids with him on his bed', 'met Biscuit, and Biscuit approved', 'asked what he was thinking about'], skating: ['grabbed his arm when she wobbled, laughing', 'raced him to the end of the rink', 'tried a spin and almost made it', 'warmed her hands in his pockets'], screen: ['stole the popcorn', 'whispered a terrible theory about the ending', 'fell asleep on his shoulder for five minutes', 'squeezed his hand at the scary part'], shop: ['held up the ugliest sweater in the store for him', 'found him a jacket that actually suits him', 'made him try on a ridiculous hat', 'found a record she\'s been looking for forever'], morning: ['laughed at his bedhead', 'stole his hoodie for breakfast', 'made the coffee way too strong', 'kissed his cheek before he was fully awake'] };
    const HIM: Record<string, string[]> = { walk: ['pulled her a bit closer when she shivered', 'told her he was glad she came', 'asked about her EP', 'pointed out a dog in a ridiculous coat'], metro: ['told her about something funny from class', 'held her hand between stations'], eating: ['asked about her EP', 'gave her the last spring roll'], home: ['made them hot chocolate', 'showed her the Biscuit Bot he\'s coding', 'told her he was glad she came', 'put a blanket over her when she said she was cold'], skating: ['caught her before she fell (barely)', 'skated backwards to show off and paid for it', 'bought them two hot chocolates after'], screen: ['let her pick the movie', 'put his arm around her halfway through'], shop: ['bought her the dumb keychain she laughed at', 'told her the vintage jacket looked amazing on her'], morning: ['made her toast the way she likes', 'told her she looks cute sleepy'] };
    const BIDS_HER = HER[set] || HER.home; const BIDS_HIM = HIM[set] || HIM.home;
    const pick = (xs: string[], k: string): string | null => { const i0 = Math.floor(d(k) * xs.length); for (let j = 0; j < xs.length; j++) { const x = xs[(i0 + j) % xs.length]; if (!recent.some((r) => r.includes(x))) return x; } return null; }; /* (no moment twice in one evening: when they've all happened, nothing new is made up) */
    const hb = herBid ? pick(BIDS_HER, 'hb') : null; const mb = herBid ? null : pick(BIDS_HIM, 'mb');
    if (hb) { const pToward = cl(0.72 + this.s.skill * 0.25 - o.distracted * 0.35 - o.tired * 0.15); const r: Moment['response'] = d('resp') < pToward ? 'toward' : d('resp2') < 0.04 + o.irritated * 0.5 ? 'against' : 'away'; /* (a good evening: most bids met; Gottman's stable couples ~86%) */
      this.s.bids[r === 'toward' ? 'toward' : r === 'against' ? 'against' : 'away']++; out.push({ at, by: 'her', kind: 'bid', text: nm + ' ' + hb + (r === 'toward' ? '; he turned to her, all in' : r === 'away' ? '; he missed it, half elsewhere' : '; he snapped a little, and felt bad after'), response: r, delta: r === 'toward' ? 0.012 : r === 'away' ? -0.006 : -0.02 }); }
    else if (mb) { const pHer = cl(0.68 + o.herWarmth * 0.3 - 0.1); const r: Moment['response'] = d('hresp') < pHer ? 'toward' : 'away'; out.push({ at, by: 'him', kind: 'bid', text: 'He ' + mb + (r === 'toward' ? '; she lit up' : '; she was somewhere else for a second'), response: r, delta: r === 'toward' ? 0.01 : -0.003 }); }
    if (o.herNews && d('news') < 0.5 && !recent.some((r) => r.includes(o.herNews!))) { const active = d('cap') < cl(0.45 + this.s.skill * 0.4 - o.distracted * 0.3); out.push({ at, by: 'her', kind: 'news', text: nm + ' told him ' + o.herNews + (active ? '; he lit up and asked her everything about it' : '; he said "nice" and moved on'), response: active ? 'active' : 'passive', delta: active ? 0.02 : -0.004 }); }
    if (o.trust >= 0.45 + this.s.depth * 0.3 && d('deep') < 0.18 && set !== 'metro' && set !== 'morning' && Math.floor((this.s.depth + 0.04) * DEPTH.length) > Math.floor(this.s.depth * DEPTH.length) && this.s.depth < 0.97) { const i = Math.min(DEPTH.length - 1, Math.floor((this.s.depth + 0.04) * DEPTH.length)); this.s.depth = r3(cl(this.s.depth + 0.04)); /* (each step once: a new level, then it's theirs) */ out.push({ at, by: d('dwho') < 0.5 ? 'him' : 'her', kind: 'depth', text: 'They talked about ' + DEPTH[i] + ', further than they ever had', response: null, delta: 0.015 }); }
    const allowed = ['dating', 'together', 'established', 'committed', 'engaged', 'married'].indexOf(o.stage); const maxIdx = Math.min(AFFECTION.length - 2, Math.max(0, allowed) + 1);
    if (d('aff') < 0.18 && !recent.slice(-6).some((r) => /^(Holding hands|Her head|A long hug|A kiss)/.test(r))) { const idx = Math.min(maxIdx, Math.floor(this.s.affection * (maxIdx + 1))); this.s.affection = r3(cl(this.s.affection + 0.02)); out.push({ at, by: d('awho') < 0.5 ? 'him' : 'her', kind: 'affection', text: AFFECTION[idx] === 'a kiss' ? 'A kiss, ' + (o.outside ? 'in the cold, noses freezing' : 'quick and a bit shy') : AFFECTION[idx].charAt(0).toUpperCase() + AFFECTION[idx].slice(1) + (o.outside ? ', in the cold' : ''), response: null, delta: 0.008 }); }
    this.s.moments = [...this.s.moments, ...out].slice(-80); return out;
  }
  /** (beta 28) he made or planned something for her, alone; she gets it the next time they're together */
  made(kind: string, what: string, at: Date): void { const g = this.s.gestures || (this.s.gestures = []); g.push({ at: at.toISOString(), kind, what }); this.s.gestures = g.slice(-12); }
  /** (beta 28) what's waiting to be given */
  pending(): Array<{ at: string; kind: string; what: string }> { return (this.s.gestures || []).filter((g) => !g.given); }
  /** (beta 28) when he last made her something of this kind (days), or null */
  sinceMade(kind: string, at: Date): number | null { const g = (this.s.gestures || []).filter((x) => x.kind === kind).slice(-1)[0]; return g ? (at.getTime() - Date.parse(g.at)) / 864e5 : null; }
  /** a date ended: practice */
  practised(quality: number): void { this.s.skill = r3(cl(this.s.skill + 0.015 + Math.max(0, quality - 0.5) * 0.02)); }
  /** once a day, apart: upkeep he might do (a good-morning text, checking in, remembering something of hers, a small gift) */
  upkeep(date: string, o: { name: string; conscientiousness: number; satisfaction: number; herEvent: string | null; money: number }): { why: string; gift: string | null } | null {
    if (this.s.lastUpkeep === date) return null; const d = (k: string): number => dice('upkeep:' + k + ':' + date); this.s.lastUpkeep = date;
    if (d('do') > 0.25 + o.conscientiousness * 0.3 + (o.satisfaction - 0.5) * 0.4) return null;
    let gift: string | null = null; if ((!this.s.lastGift || (Date.parse(date) - Date.parse(this.s.lastGift)) / 864e5 > 25) && o.money > 40 && d('gift') < 0.08) { gift = ['a used Charlotte Cardin vinyl he found at the friperie', 'a pack of Polaroid film', 'a little cactus for her desk', 'her favourite pastry from the bakery'][Math.floor(d('gw') * 4)]; this.s.lastGift = date; }
    const why = gift ? 'you got her ' + gift + ': tell her, simply' : o.herEvent ? 'you remembered ' + o.herEvent + ': ask her about it, warmly' : d('kind') < 0.5 ? 'just to say good morning and that you\'re thinking about her' : 'to ask how her day went, and tell her something small about yours';
    this.s.moments = [...this.s.moments, { at: new Date(date + 'T12:00:00Z').toISOString(), by: 'him' as const, kind: gift ? 'gift' as const : 'upkeep' as const, text: gift ? 'Got ' + o.name + ' ' + gift : 'Texted ' + o.name + ' ' + (o.herEvent ? 'about ' + o.herEvent : 'just to check in'), response: null, delta: gift ? 0.02 : 0.006 }].slice(-80);
    return { why, gift };
  }
  /** how much she's on his mind (early love: a lot; easing over the first year or two) */
  onMind(monthsTogether: number): number { return r3(Math.max(0.35, 0.85 - monthsTogether * 0.025)); }
  turnRate(): number | null { const b = this.s.bids; const n = b.toward + b.away + b.against; return n ? r3(b.toward / n) : null; }
  view(): Record<string, unknown> { return { skill: this.s.skill, depth: this.s.depth, affection: this.s.affection, turnTowardRate: this.turnRate(), bids: this.s.bids, moments: this.s.moments.slice(-10).reverse() }; }
}
