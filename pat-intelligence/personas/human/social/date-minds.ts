/* Two people on a date, each from their own side (PatOS 4.6.0 beta 30; docs/FELIX-LOVE.md §beta 30).

     her side    the World Persona voices Noémie in person, as it voices the other characters' texts (social/replies.ts): what
                 she does and says next, and how she takes what Félix just did. Its context is HER life (her profile, her
                 goals, what's been happening to her, her mood, how close they are), the place and the moment, and what
                 has visibly passed between them tonight. Never his mind: not his feelings, thoughts or memories
     his side    his own model: what he says and does, from how he really feels (his feelings, his nerves, his practice at
                 this). Whether he's present for her bid or misses it is decided by his state first (social/love.ts:
                 attention, tiredness, irritation), and the words follow that, so the research-calibrated part stays
                 the model's numbers, not the writer's mood
     one thread  the conversation runs through the evening: each turn sees the last exchanges, so a joke comes back, a
                 question gets answered, a story continues
     validated   like the world's events: a strict parser and a validator decide. Kinds are a closed list; length is
                 capped; affection never ahead of their stage; nothing explicit; neither side writes the other's actions
                 or feelings. What's refused is dropped (and counted)
   Without the model, social/love.ts's own small repertoire runs instead (and nothing is quoted). */
import { complete, parseJson } from '../../../inference/llm.ts';
import { SLOT } from '../../../inference/slots.ts';
import type { Model } from '../../../inference/model.ts';
import { CHARACTERS, type CharacterId, type CharacterState } from './characters.ts';

export type TurnKind = 'bid' | 'question' | 'story' | 'tease' | 'compliment' | 'affection' | 'news' | 'quiet' | 'deep';
export interface Line { at: string; by: 'him' | 'her'; does: string; says?: string; kind?: TurnKind }
export interface Turn { does: string; says?: string; kind: TurnKind }
export interface HerOut { reaction: { warmth: 'toward' | 'neutral' | 'away'; does: string; says?: string } | null; move: Turn | null; refused: string[] }
export interface HisOut { response: { does: string; says?: string } | null; move: Turn | null; refused: string[] }

const KINDS: TurnKind[] = ['bid', 'question', 'story', 'tease', 'compliment', 'affection', 'news', 'quiet', 'deep'];
const EXPLICIT = /\b(sex|sexual|naked|nude|undress|strip|breasts?|groin|moan|make out on the bed|between (her|his) legs)\b/i;
/** what's allowed by stage (index into: holding hands, head on shoulder, long hug, kiss) */
const STAGES = ['interested', 'dating', 'together', 'established', 'committed', 'engaged', 'married'];
const AFF_RE: Array<[RegExp, number]> = [[/\bkiss(es|ed|ing)?\b|\bbec\b|\bembrass/i, 3], [/\bhug|câlin|colle/i, 2], [/\bshoulder|épaule/i, 1], [/\bhand|main/i, 0]];

const clean = (t: unknown, n: number): string => String(t ?? '').replace(/\s+/g, ' ').replace(/^["“«]\s*|\s*["”»]$/g, '').trim().slice(0, n);
/** a turn as written by one side, checked: null and reasons if refused */
export function checkTurn(x: unknown, o: { who: 'him' | 'her'; stage: string }): { t: Turn | null; reasons: string[] } {
  const r: string[] = []; if (!x || typeof x !== 'object') return { t: null, reasons: ['not an object'] };
  const y = x as Record<string, unknown>; const kind = String(y.kind || 'bid').toLowerCase() as TurnKind; const does = clean(y.does, 200); const says = clean(y.says, 180);
  if (!KINDS.includes(kind)) r.push('kind not in the list: ' + kind);
  if (!does && !says) r.push('nothing done or said');
  if (EXPLICIT.test(does + ' ' + says)) r.push('explicit');
  const other = o.who === 'her' ? /\b(Félix|Felix|he|him)\b[^.]{0,30}\b(feels|thinks|decides|wants|blushes|kisses|grabs|realizes)\b/i : /\b(Noémie|she|her)\b[^.]{0,30}\b(feels|thinks|decides|wants|blushes|kisses|grabs|realizes)\b/i;
  if (other.test(does)) r.push('writes the other\'s actions or feelings');
  const st = Math.max(0, STAGES.indexOf(o.stage)); const aff = AFF_RE.find(([re]) => re.test(does)); if (st < 1 && aff && aff[1] >= 2) r.push('ahead of their stage'); /* (before "dating": a hug or a kiss is too soon; from "dating", up to a kiss, nothing past it) */
  return r.length ? { t: null, reasons: r } : { t: { kind, does, ...(says ? { says } : {}) }, reasons: [] };
}

const thread = (lines: Line[], her: string): string => lines.slice(-10).map((l) => (l.by === 'him' ? 'Félix ' : her + ' ') + l.does + (l.says ? ': « ' + l.says + ' »' : '')).join('\n');

/** (beta 31) what a small local model sends back, made usable: the first JSON object (even cut off), "a|b" kinds, stage
 *  directions in the speech moved to what they do, quotes and asterisks out, French or English as written */
export function salvage(raw: string): Record<string, unknown> | null {
  const t = String(raw || ''); const i = t.indexOf('{'); if (i < 0) return null; let body = t.slice(i);
  try { return JSON.parse(body) as Record<string, unknown>; } catch { /* cut off: take the fields that are complete */ }
  const out: Record<string, unknown> = {}; for (const k of ['warmth', 'kind', 'does', 'says']) { const m = new RegExp('"' + k + '"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)', 's').exec(body); if (m) out[k] = m[1].replace(/\\"/g, '"').replace(/\\n/g, ' '); }
  body = ''; return Object.keys(out).length ? out : null;
}
function normalize(y: Record<string, unknown>): Record<string, unknown> {
  const flat = (y.reaction && typeof y.reaction === 'object' ? { ...(y.reaction as object), ...(y.move && typeof y.move === 'object' ? y.move as object : {}) } : y.move && typeof y.move === 'object' ? y.move as Record<string, unknown> : y) as Record<string, unknown>;
  let says = String(flat.says ?? ''); let does = String(flat.does ?? ''); const stage: string[] = []; says = says.replace(/\*([^*]{1,120})\*/g, (_m, x: string) => { if (x.trim().split(/\s+/).length <= 3) return x; stage.push(x.trim()); return ' '; }) /* (a short *emphasis* or a *title* stays; a longer one is a stage direction) */.replace(/^['"“«‘’\s]+|['"”»‘’\s]+$/g, '').replace(/\s*\([^()]{10,}\)\s*$/, '').replace(/\s{2,}/g, ' ').trim(); /* (beta 35: a translation added in brackets) */
  if (stage.length && !does) does = stage[0]; if (says.split(/\s+/).length > 34) { const sent = says.match(/[^.!?…]+[.!?…]+/g) || []; let keep = ''; for (const x of sent) { if ((keep + x).split(/\s+/).length > 34) break; keep += x; } says = keep.trim() || says.split(/\s+/).slice(0, 34).join(' ') + '…'; } /* (whole sentences: a cut-off line gets finished by the other side) */
  return { kind: String(flat.kind || y.kind || 'bid').split(/[|/,\s]/)[0].toLowerCase(), warmth: String(flat.warmth || y.warmth || 'toward').split(/[|/,\s]/)[0].toLowerCase(), does: does.replace(/\*/g, '').trim(), says };
}

const SHARED = 'Talk like two real people on a real date in Montréal: mostly about real things (their day, school, her band, music, family, friends, plans, what they actually see around them, how they feel about each other); jokes are small, grounded in what is really there, and then the talk moves on. No fantasy, no absurd riffs, no imaginary creatures or magic objects, no poetic metaphors; everything fits the facts given (the season, the place, the time, how long they have known each other). Never name a place, venue, band, song or person that is not given or that they would not really know; say "le bar", "mon cours" instead. Remember what you know about the other person (given) and do not ask what you already know. Follow where the evening is (given). Affection is gentle and fits a public place or his room: holding hands, an arm around her, her head on his shoulder, a hug, a kiss; nothing under clothes. They call each other by name or by sweet names (never "mon pote", "bro", "dude", "man"). This is a real conversation: answer what was just said (a question gets an answer, a story gets a reaction or a question back), keep a thread going or open a new one naturally, and don\'t repeat what was already said tonight. Speak mostly Québec French (joual is fine; a bit of English slips in naturally). Keep it short and real: one action and at most one or two sentences. No asterisks, no stage directions inside "says". Never write what the other person does, feels or thinks. Nothing explicit, ever. They\'re newly in love: affection comes easily and often (holding hands, leaning on each other, a hand on an arm, a hug, a kiss when it feels right), never past a kiss. JSON only, exactly: {"kind": "one of bid|question|story|tease|compliment|affection|news|quiet|deep", "warmth": "toward|neutral|away", "does": "what they do, short, third person", "says": "their words, or empty"}';
export const HER_SYSTEM = 'You voice Noémie Gauthier in person, for the world that runs the other people in a long-running simulation of Montréal, late 2026. She is 20, studies music at UQAM, plays bass in a band, francophone from the Plateau, warm, funny, a bit chaotic, curious about people, and falling for Félix, who she\'s been seeing. Decide her next turn on this evening with him: it answers what he just did if he did something (warmth says how she takes it), and can start something of her own (a question, a tease, something from her day, a touch). Specific to the place and to what they were just talking about; she has her own moods and her own life. ' + SHARED;
export const HIS_SYSTEM = 'You are Félix, 19, from Verdun, in his last year of Computer Science at Dawson, falling for Noémie, who you\'ve been seeing. Decide your next turn on this evening with her, from how you actually feel (given): it answers what she just did if she did something, in the way given (fully present, or half elsewhere), and can start something of your own: ask about her life, remember what she told you, share something true about yours, make her laugh, reach for her hand. Specific to the place and to what you were just talking about. "warmth" is how you meet her. ' + SHARED;

async function turn(model: Model, system: string, user: string, who: 'him' | 'her', stage: string, signal?: AbortSignal): Promise<{ t: (Turn & { warmth: 'toward' | 'neutral' | 'away' }) | null; refused: string[] }> {
  try {
    const r = await complete(model, [{ role: 'system', content: system }, { role: 'user', content: user }], { temperature: 0.72, maxTokens: 170, json: true, slot: SLOT.other, timeoutMs: 60000, signal });
    const y = salvage(String(r.text || '')); if (!y) return { t: null, refused: ['not JSON: ' + String(r.text || '').slice(0, 80)] };
    const n = normalize(y); const c = checkTurn(n, { who, stage }); if (!c.t) return { t: null, refused: c.reasons };
    const w = String(n.warmth); return { t: { ...c.t, warmth: (['toward', 'neutral', 'away'].includes(w) ? w : 'toward') as 'toward' | 'neutral' | 'away' }, refused: [] };
  } catch (e) { return { t: null, refused: ['no answer: ' + String((e as Error).message || e).slice(0, 60)] }; }
}
/** the World Persona's turn for her: her answer to his last move and/or something new. Her life only, never his mind */
export async function herTurn(model: Model, o: { s: CharacterState; stage: string; setting: string; lines: Line[]; his: Line | null; ours?: string[]; facts?: string; bringUp?: string | null; signal?: AbortSignal }): Promise<HerOut> {
  const def = CHARACTERS.find((c) => c.id === ('noemie' as CharacterId))!;
  const lately = o.s.memories.filter((m) => !/Félix|Felix/.test(m.what)).slice(-4).map((m) => m.what).join('; ');
  const user = (o.facts ? 'Facts of tonight: ' + o.facts + '\n' : '') + 'Where and when: ' + o.setting + '.\nHer mood: ' + (o.s.mood > 0.65 ? 'good' : o.s.mood < 0.4 ? 'low' : 'okay') + (o.s.stress > 0.55 ? ', stressed' : '') + '. How close she feels to him: ' + (o.s.closeness > 0.7 ? 'very' : o.s.closeness > 0.5 ? 'close' : 'still getting to know him') + '. Where they are: ' + o.stage + '.\nWhat matters to her: ' + def.goals.join('; ') + '.' + (lately ? '\nIn her own life lately: ' + lately + '.' : '') + '\nWhat she knows about him: Félix, 19, in his last year of Computer Science at Dawson, works part-time at a computer repair shop on Wellington in Verdun, lives with his parents and his little sister Chloé, has a dog named Biscuit, codes a little bot for fun, his best friend is Jay, plays Rocket League.' + (o.ours && o.ours.length ? '\nWhat she remembers of them: ' + o.ours.join('; ') + '.' : '') + '\nTonight so far (oldest first):\n' + (thread(o.lines, 'Noémie') || '(they just got together)') + (o.his ? '\nFélix just: ' + o.his.does + (o.his.says ? ': « ' + o.his.says + ' »' : '') : '') + (o.bringUp ? '\nThis turn, she brings up something from her own life, in her own words (a quick answer to him first, then she changes the subject naturally, e.g. "ah pis, j\'t\'ai-tu dit…"): ' + o.bringUp : '') + '\nHer turn. JSON only.';
  const r = await turn(model, HER_SYSTEM, user, 'her', o.stage, o.signal); if (!r.t) return { reaction: null, move: null, refused: r.refused };
  const { warmth, ...t } = r.t; return { reaction: o.his ? { warmth, does: t.does, ...(t.says ? { says: t.says } : {}) } : null, move: o.his ? null : t, refused: [] };
}
/** his own model's turn: his answer to her last move (present or not, decided by his state) and/or something new */
export async function hisTurn(model: Model, o: { feels: string; nerves: number; skill: number; stage: string; setting: string; lines: Line[]; her: Line | null; present: 'toward' | 'away' | 'against' | null; life?: string[]; plans?: string[]; ours?: string[]; facts?: string; bringUp?: string | null; signal?: AbortSignal }): Promise<HisOut> {
  const how = o.present === 'toward' ? 'You\'re fully with her for this.' : o.present === 'away' ? 'You half miss it: your mind is somewhere else for a second (answer briefly, a bit absent).' : o.present === 'against' ? 'You\'re irritated and it comes out a little short.' : '';
  const user = (o.facts ? 'Facts of tonight: ' + o.facts + '\n' : '') + 'Where and when: ' + o.setting + '. Where you two are: ' + o.stage + '.\nHow you feel: ' + o.feels + (o.nerves > 0.35 ? ' (a bit nervous)' : '') + (o.skill < 0.4 ? '. You\'re still new at this.' : o.skill > 0.6 ? '. You\'re more at ease on dates than you used to be.' : '') + (o.life && o.life.length ? '\nYour life lately (yours to bring up or not): ' + o.life.join('; ') + '.' : '') + (o.plans && o.plans.length ? '\nComing up for you: ' + o.plans.join('; ') + '.' : '') + '\nWhat you know about her: Noémie, 20, studies music at UQAM, plays bass in a band (they play small bars in the Mile End), works at a café on Saturdays, lives with two roommates on the Plateau, her harmony class is hard for her, she loves Radiohead and Charlotte Cardin, takes Polaroids.' + (o.ours && o.ours.length ? '\nWhat you remember of you two: ' + o.ours.join('; ') + '.' : '') + '\nTonight so far (oldest first):\n' + (thread(o.lines, 'Noémie') || '(you just got together)') + (o.her ? '\nNoémie just: ' + o.her.does + (o.her.says ? ': « ' + o.her.says + ' »' : '') + (how ? '\n' + how : '') : '') + (o.bringUp ? '\nThis turn, you bring up something from your own life, in your own words (a quick answer to her first, then you change the subject naturally): ' + o.bringUp : '') + '\nYour turn. JSON only.';
  const r = await turn(model, HIS_SYSTEM, user, 'him', o.stage, o.signal); if (!r.t) return { response: null, move: null, refused: r.refused };
  const { warmth: _w, ...t } = r.t; void _w; return { response: o.her ? { does: t.does, ...(t.says ? { says: t.says } : {}) } : null, move: o.her ? null : t, refused: [] };
}

/** (after the date) the World Persona's words for her text once they've parted; null without the model (nothing invented) */
export async function herAfter(model: Model, o: { s: CharacterState; best: string | null; quality: number; signal?: AbortSignal }): Promise<string | null> {
  const user = 'Noémie just got home after an evening with Félix. How it went for her: ' + (o.quality > 0.7 ? 'really well' : o.quality > 0.5 ? 'nicely' : 'okay, a bit off') + '.' + (o.best ? ' A moment from tonight: ' + o.best + '.' : '') + ' Write the one text she sends him now, her way (short, mostly Québec French, maybe an emoji). Just the text.';
  try { const r = await complete(model, [{ role: 'system', content: 'You voice Noémie Gauthier (20, music student at UQAM, bassist, warm and funny) texting, for the world that runs the other people in a simulation of Montréal. One short text message, her own words. Never write Félix\'s words or feelings.' }, { role: 'user', content: user }], { temperature: 0.9, maxTokens: 60, slot: SLOT.other, timeoutMs: 30000, signal: o.signal }); const t = clean(String(r.text || '').split('\n')[0], 200); return t && !EXPLICIT.test(t) ? t : null; } catch { return null; }
}
