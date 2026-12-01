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

export const HER_SYSTEM = 'You voice Noémie Gauthier in person, for the world that runs the other people in a long-running simulation of Montréal, late 2026. She is 20, studies music at UQAM, plays bass in a band, francophone from the Plateau, warm, funny, a bit chaotic, curious about people. She is on a date (or an evening together) with Félix, who she\'s been seeing. You decide only what SHE does and says next, as a real person would on a real evening: specific to the place, the moment and what they were just talking about; sometimes playful, sometimes quiet or tender, sometimes about her own life (her band, her classes, her friends); she has her own moods and isn\'t there to please him. She speaks mostly Québec French (some English). Never write what Félix does, feels or thinks. Nothing explicit, ever. Affection stays within where they are (holding hands, leaning on him, a hug, a kiss at most). JSON only: {"reaction": {"warmth": "toward|neutral|away", "does": "what she does, third person, short", "says": "her words or empty"} or null, "move": {"kind": "bid|question|story|tease|compliment|affection|news|quiet|deep", "does": "...", "says": "..."} or null}. "reaction" answers his last move if there is one; "move" is something new from her (or null: silence is fine).';
/** the World Persona's turn for her: her reaction to his last move, and maybe something new. Her life only, never his mind */
export async function herTurn(model: Model, o: { s: CharacterState; stage: string; setting: string; lines: Line[]; his: Line | null; signal?: AbortSignal }): Promise<HerOut> {
  const def = CHARACTERS.find((c) => c.id === ('noemie' as CharacterId))!; const refused: string[] = [];
  const lately = o.s.memories.filter((m) => !/Félix|Felix/.test(m.what)).slice(-4).map((m) => m.what).join('; ');
  const user = 'Where and when: ' + o.setting + '.\nHer mood: ' + (o.s.mood > 0.65 ? 'good' : o.s.mood < 0.4 ? 'low' : 'okay') + (o.s.stress > 0.55 ? ', stressed' : '') + '. How close she feels to him: ' + (o.s.closeness > 0.7 ? 'very' : o.s.closeness > 0.5 ? 'close' : 'still getting to know him') + '. Where they are: ' + o.stage + '.\nWhat matters to her: ' + def.goals.join('; ') + '.' + (lately ? '\nIn her own life lately: ' + lately + '.' : '') + '\nTonight so far (oldest first):\n' + (thread(o.lines, 'Noémie') || '(they just got together)') + (o.his ? '\nFélix just: ' + o.his.does + (o.his.says ? ': « ' + o.his.says + ' »' : '') : '\nNothing from him to answer right now.') + '\nWhat does she do next? JSON only.';
  try {
    const r = await complete(model, [{ role: 'system', content: HER_SYSTEM }, { role: 'user', content: user }], { temperature: 0.95, maxTokens: 220, json: true, slot: SLOT.other, timeoutMs: 45000, signal: o.signal });
    const j = parseJson<{ reaction?: unknown; move?: unknown }>(String(r.text || '')); if (!j) return { reaction: null, move: null, refused: ['not JSON'] };
    let reaction: HerOut['reaction'] = null; if (o.his && j.reaction && typeof j.reaction === 'object') { const rr = j.reaction as Record<string, unknown>; const c = checkTurn({ ...rr, kind: 'bid' }, { who: 'her', stage: o.stage }); const w = String(rr.warmth || 'toward'); if (c.t) reaction = { warmth: (['toward', 'neutral', 'away'].includes(w) ? w : 'toward') as 'toward' | 'neutral' | 'away', does: c.t.does, ...(c.t.says ? { says: c.t.says } : {}) }; else refused.push(...c.reasons); }
    let move: Turn | null = null; if (j.move) { const c = checkTurn(j.move, { who: 'her', stage: o.stage }); if (c.t) move = c.t; else refused.push(...c.reasons); }
    return { reaction, move, refused };
  } catch { return { reaction: null, move: null, refused: ['no answer'] }; }
}

export const HIS_SYSTEM = 'You are Félix, 19, from Verdun, in his last year of Computer Science at Dawson, on a date (or an evening together) with Noémie, who you\'ve been seeing. You decide only what YOU do and say next, from how you actually feel right now (given). Be real: specific to the place and to what you two were just talking about, sometimes funny, sometimes a bit awkward or shy, sometimes brave enough to say something true; ask about her life, remember what she told you, share something about yours. You speak mostly Québec French with her (some English slips in). Never write what Noémie does, feels or thinks. Nothing explicit, ever. JSON only: {"response": {"does": "what you do, third person (Félix ...), short", "says": "your words or empty"} or null, "move": {"kind": "bid|question|story|tease|compliment|affection|news|quiet|deep", "does": "...", "says": "..."} or null}. "response" answers her last move if there is one, in the way given (present or not); "move" is something new from you (or null).';
/** his own model's turn: his response to her last move (present or not, already decided by his state), and maybe something new */
export async function hisTurn(model: Model, o: { feels: string; nerves: number; skill: number; stage: string; setting: string; lines: Line[]; her: Line | null; present: 'toward' | 'away' | 'against' | null; signal?: AbortSignal }): Promise<HisOut> {
  const refused: string[] = [];
  const how = o.present === 'toward' ? 'You\'re fully with her for this: turn toward it.' : o.present === 'away' ? 'You half miss it: your mind is somewhere else for a second (answer briefly, a bit absent).' : o.present === 'against' ? 'You\'re irritated and it comes out a little short (then you might feel bad).' : '';
  const user = 'Where and when: ' + o.setting + '. Where you two are: ' + o.stage + '.\nHow you feel: ' + o.feels + (o.nerves > 0.35 ? ' (a bit nervous)' : '') + (o.skill < 0.4 ? '. You\'re still new at this.' : o.skill > 0.6 ? '. You\'re more at ease on dates than you used to be.' : '') + '\nTonight so far (oldest first):\n' + (thread(o.lines, 'Noémie') || '(you just got together)') + (o.her ? '\nNoémie just: ' + o.her.does + (o.her.says ? ': « ' + o.her.says + ' »' : '') + (how ? '\n' + how : '') : '\nNothing from her to answer right now.') + '\nWhat do you do next? JSON only.';
  try {
    const r = await complete(model, [{ role: 'system', content: HIS_SYSTEM }, { role: 'user', content: user }], { temperature: 0.9, maxTokens: 220, json: true, slot: SLOT.other, timeoutMs: 45000, signal: o.signal });
    const j = parseJson<{ response?: unknown; move?: unknown }>(String(r.text || '')); if (!j) return { response: null, move: null, refused: ['not JSON'] };
    let response: HisOut['response'] = null; if (o.her && j.response) { const c = checkTurn({ ...(j.response as object), kind: 'bid' }, { who: 'him', stage: o.stage }); if (c.t) response = { does: c.t.does, ...(c.t.says ? { says: c.t.says } : {}) }; else refused.push(...c.reasons); }
    let move: Turn | null = null; if (j.move) { const c = checkTurn(j.move, { who: 'him', stage: o.stage }); if (c.t) move = c.t; else refused.push(...c.reasons); }
    return { response, move, refused };
  } catch { return { response: null, move: null, refused: ['no answer'] }; }
}

/** (after the date) the World Persona's words for her text once they've parted; null without the model (nothing invented) */
export async function herAfter(model: Model, o: { s: CharacterState; best: string | null; quality: number; signal?: AbortSignal }): Promise<string | null> {
  const user = 'Noémie just got home after an evening with Félix. How it went for her: ' + (o.quality > 0.7 ? 'really well' : o.quality > 0.5 ? 'nicely' : 'okay, a bit off') + '.' + (o.best ? ' A moment from tonight: ' + o.best + '.' : '') + ' Write the one text she sends him now, her way (short, mostly Québec French, maybe an emoji). Just the text.';
  try { const r = await complete(model, [{ role: 'system', content: 'You voice Noémie Gauthier (20, music student at UQAM, bassist, warm and funny) texting, for the world that runs the other people in a simulation of Montréal. One short text message, her own words. Never write Félix\'s words or feelings.' }, { role: 'user', content: user }], { temperature: 0.9, maxTokens: 60, slot: SLOT.other, timeoutMs: 30000, signal: o.signal }); const t = clean(String(r.text || '').split('\n')[0], 200); return t && !EXPLICIT.test(t) ? t : null; } catch { return null; }
}
