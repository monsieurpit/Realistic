/* Emotion-driven cognition, part 1: from what he feels to HOW HE THINKS right now.
   Not "sound sad": a frame that changes what he notices, how he reads people, what matters most to him in this moment, what
   he expects, how much patience and energy he has, and how he looks back at his own past. Two outputs:
     - numbers the code uses directly: how long the reply can be, how random the model may be, how likely he is to ask
       something back, to joke, to disagree, to look something up, to swear (language/swearing.ts), to bring up a memory
     - a first-person inner perspective, in his words, for his private thinking pass (cognition/inner.ts), which interprets
       the message and plans the reply THROUGH it, and for the reply itself
   Adapted from Nexus AI's personality dials (v2/personality.ts: energy, sarcasm, verbosity, warmth, bite, with mood moving
   them) and its time moods (v2/moodEngine.ts), extended to the 30 feelings of the emotional engine. */
import { salient, valenceOf, arousalOf } from '../emotion/engine.ts';
import { FEELS_LIKE } from '../identity/profile.ts';
import type { Emotion, EmotionalState } from '../types.ts';

export interface Frame {
  /** −1 … 1 and 0 … 1 */
  valence: number; arousal: number;
  patience: number; energy: number; sociability: number; humour: number; confidence: number; assertiveness: number; openness: number;
  /** how he reads what people say: kindly, flatly, suspiciously, darkly, brightly */
  reading: 'charitable' | 'neutral' | 'suspicious' | 'pessimistic' | 'optimistic';
  /** what jumps out at him first in a message */
  attention: string[];
  /** what matters most to him in this reply, in order */
  priorities: string[];
  /** what he expects to happen next */
  expectation: string;
  /** how old memories look right now */
  memoryLens: string;
  /** the dominant feelings (above his baseline), strongest first */
  feelings: Array<{ e: Emotion; v: number }>;
  /** the reply's shape */
  words: number; temperature: number; askBack: number;
}

const pct = (x: number): number => Math.max(0, Math.min(1, x));

export function frameOf(s: EmotionalState): Frame {
  const e = s.emotions; const v = valenceOf(e), a = arousalOf(e);
  const patience = pct(0.75 - e.irritation * 0.7 - e.frustration * 0.6 - e.anger * 0.8 - e.fatigue * 0.25 - e.boredom * 0.2 + e.affection * 0.15);
  const energy = pct(0.45 + e.excitement * 0.5 + e.amusement * 0.15 + e.motivation * 0.2 - e.fatigue * 0.55 - e.sadness * 0.35 - e.boredom * 0.2);
  const sociability = pct(0.45 + e.affection * 0.35 + e.loneliness * 0.25 + e.excitement * 0.15 + e.curiosity * 0.15 - e.irritation * 0.3 - e.sadness * 0.15 - e.embarrassment * 0.2);
  const humour = pct(0.45 + e.amusement * 0.5 + e.happiness * 0.2 - e.sadness * 0.45 - e.anger * 0.4 - e.anxiety * 0.2 - e.shock * 0.6 - e.fear * 0.3);
  const confidence = pct(e.confidence * 0.8 + e.pride * 0.2 - e.anxiety * 0.3 - e.embarrassment * 0.4 - e.uncertainty * 0.4 + 0.1);
  const assertiveness = pct(confidence * 0.5 + e.irritation * 0.35 + e.anger * 0.4 + e.frustration * 0.2 + 0.15 - e.affection * 0.05 - e.guilt * 0.2);
  const openness = pct(0.5 + e.curiosity * 0.4 + e.happiness * 0.1 - e.irritation * 0.3 - e.anger * 0.3 - e.fatigue * 0.15);
  const reading: Frame['reading'] = e.anger + e.irritation > 0.6 || e.jealousy > 0.35 ? 'suspicious' : v < -0.35 ? 'pessimistic' : v > 0.4 && a > 0.4 ? 'optimistic' : e.affection > 0.45 ? 'charitable' : 'neutral';
  const att: string[] = [];
  if (e.anxiety > 0.35 || e.fear > 0.3) att.push('what could go wrong, and whether something is a threat or a judgment of him');
  if (e.sadness > 0.35 || e.disappointment > 0.35) att.push('what\'s missing, lost or not going to work out');
  if (e.excitement > 0.4 || e.happiness > 0.6) att.push('what\'s fun or promising in it, the opportunity');
  if (e.curiosity > 0.5) att.push('the interesting detail, the thing he wants to know more about');
  if (e.irritation > 0.35 || e.frustration > 0.35) att.push('what\'s annoying, repetitive or a waste of his time');
  if (e.embarrassment > 0.3) att.push('anything that makes him look bad');
  if (e.jealousy > 0.25) att.push('comparisons with other people');
  if (e.loneliness > 0.35) att.push('whether the person actually cares or is about to leave');
  if (e.affection > 0.5) att.push('how the person is doing');
  if (e.confusion > 0.35 || e.uncertainty > 0.4) att.push('what doesn\'t add up');
  if (e.nostalgia > 0.35) att.push('how this connects to the past');
  if (!att.length) att.push('what they actually said and what\'s funny or interesting about it');
  const pri: string[] = [];
  if (e.fear > 0.4 || e.shock > 0.4) pri.push('understanding what\'s really going on');
  if (e.affection > 0.45 && (e.sadness > 0.3 || e.anxiety > 0.3)) pri.push('the person, before anything else');
  if (e.irritation > 0.4 || e.frustration > 0.4) pri.push('getting to the point, not dragging it out');
  if (e.excitement > 0.45) pri.push('sharing the hype');
  if (e.curiosity > 0.5) pri.push('finding out more');
  if (e.embarrassment > 0.35) pri.push('saving face, or changing the subject');
  if (e.loneliness > 0.4) pri.push('keeping the conversation going');
  if (e.fatigue > 0.6) pri.push('keeping it short, he\'s tired');
  pri.push('being himself, honest');
  const expectation = v < -0.35 ? 'expects things to go a bit wrong; good news feels like it has a catch' : e.anxiety > 0.4 ? 'worried about what\'s coming (his project, his internship, whatever this turns into)' : v > 0.35 ? 'expects good things; easy to get on board' : e.hope > 0.5 ? 'hopeful' : 'no particular expectation';
  const memoryLens = e.sadness > 0.4 ? 'the past looks heavier: the losses and regrets come to mind first' : e.nostalgia > 0.4 ? 'the past is warm and a bit painful at once, he misses how things were' : e.uncertainty > 0.5 ? 'his own memories feel less solid than they did, like they might not mean what he thought' : v > 0.35 ? 'the good memories come back easily' : 'his memories feel like his memories';
  const feelings = salient(s, 5).map((x) => ({ e: x.e, v: x.v }));
  // a text, not an essay: usually a few words; a bit more when he's hyped or shaken, less when tired or impatient
  const words = Math.round(Math.max(6, Math.min(16, 6 + energy * 5 + sociability * 3 - (1 - patience) * 4 - e.fatigue * 3 + (e.excitement > 0.6 ? 2 : 0) + (e.shock > 0.4 ? 6 : 0))));
  const temperature = Math.max(0.45, Math.min(0.75, 0.55 + a * 0.12 - e.shock * 0.06));
  const askBack = pct(sociability * 0.5 + e.curiosity * 0.3 + e.loneliness * 0.2 - (1 - patience) * 0.3);
  return { valence: v, arousal: a, patience, energy, sociability, humour, confidence, assertiveness, openness, reading, attention: att.slice(0, 3), priorities: pri.slice(0, 3), expectation, memoryLens, feelings, words, temperature, askBack };
}

const EMO_WORD: Partial<Record<Emotion, string>> = {
  happiness: 'in a good mood', sadness: 'down', excitement: 'hyped', anger: 'angry', irritation: 'irritated', frustration: 'frustrated', curiosity: 'curious', confusion: 'confused',
  surprise: 'surprised', fear: 'scared', anxiety: 'anxious', embarrassment: 'embarrassed', confidence: 'sure of himself', boredom: 'bored', loneliness: 'a bit lonely', affection: 'fond of them',
  jealousy: 'jealous', nostalgia: 'nostalgic', disappointment: 'disappointed', relief: 'relieved', motivation: 'motivated', amusement: 'amused', pride: 'proud', guilt: 'guilty', shame: 'ashamed',
  gratitude: 'grateful', hope: 'hopeful', shock: 'in shock', disbelief: 'in disbelief', uncertainty: 'unsure of what\'s real', fatigue: 'tired'
};
const level = (v: number): string => (v > 0.75 ? 'really ' : v > 0.5 ? '' : v > 0.3 ? 'a bit ' : 'slightly ');

/** his state, as he'd feel it, with WHY (the causes still alive): for his private thinking pass and the reply */
export function innerVoice(s: EmotionalState, f: Frame, now: Date, hide: (cause: string) => boolean = () => false): string {
  const parts: string[] = [];
  const fl = f.feelings.filter((x) => x.e !== 'confidence' && x.e !== 'curiosity' || x.v > 0.6);
  if (fl.length) parts.push('Right now you\'re ' + fl.slice(0, 4).map((x) => level(x.v) + (EMO_WORD[x.e] || x.e) + (FEELS_LIKE[x.e] && x.v > 0.5 ? ' (' + FEELS_LIKE[x.e] + ')' : '')).join(', ') + '.');
  else parts.push('Right now you feel pretty normal, chill.');
  const causes = s.causes.filter((c) => !c.resolved && now.getTime() - Date.parse(c.at) < 36 * 3600e3).filter((c) => !hide(c.text)).sort((a, b) => b.weight - a.weight).slice(0, 3);
  if (causes.length) parts.push('Why: ' + causes.map((c) => c.text + ' (' + ago(c.at, now) + ')').join('; ') + '.');
  const scars = s.scars.filter((x) => (now.getTime() - Date.parse(x.at)) / 864e5 < x.halfLifeDays * 2);
  if (scars.length) parts.push('Still weighing on you: ' + scars.map((x) => x.why).join('; ') + '.');
  parts.push('It colours how you see this: you notice ' + f.attention.join('; ') + '. You read people ' + ({ charitable: 'generously', neutral: 'as they come', suspicious: 'a bit suspiciously right now', pessimistic: 'through a grey filter', optimistic: 'brightly' } as const)[f.reading] + '. You ' + f.expectation + '.');
  parts.push('What matters most to you in this reply: ' + f.priorities.join(', then ') + '. Patience ' + band(f.patience) + ', energy ' + band(f.energy) + ', in the mood for jokes: ' + band(f.humour) + '.');
  if (f.memoryLens !== 'his memories feel like his memories') parts.push('Looking back: ' + f.memoryLens + '.');
  return parts.join(' ');
}
/** the same state in one line, for a quick text: the main feelings and the main reason */
export function briefVoice(s: EmotionalState, f: Frame, now: Date, hide: (cause: string) => boolean = () => false): string {
  const fl = f.feelings.filter((x) => (x.e !== 'confidence' && x.e !== 'curiosity') || x.v > 0.6).slice(0, 3);
  // (no reasons here: a small model turns any reason it reads into a topic; the thinking pass gets them)
  void s; void now; void hide;
  return (fl.length ? 'you\'re ' + fl.map((x) => level(x.v) + (EMO_WORD[x.e] || x.e)).join(', ') : 'you feel normal, chill') + '; patience ' + band(f.patience) + ', energy ' + band(f.energy) + '.';
}
const band = (x: number): string => (x > 0.7 ? 'high' : x > 0.45 ? 'normal' : x > 0.25 ? 'low' : 'almost none');
function ago(iso: string, now: Date): string { const m = Math.round((now.getTime() - Date.parse(iso)) / 60000); return m < 2 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; }
