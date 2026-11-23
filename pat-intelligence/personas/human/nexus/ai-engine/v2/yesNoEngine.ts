// Yes / no questions (2026-10-20, Patrick: "I asked if I should go to school, he said 'fuck nah' and 'he should go' — so yes
// or no 😭, and he should ALWAYS say no for these things"):
//   1. "should I go to school / class / work / do my homework / study / wake up early" → ALWAYS no (don't go, skip it, do it
//      later), one short line with a funny reason, never a lecture; "should I skip / bunk / sleep in" → yes (same advice);
//   2. whatever the question, a yes/no answer must be ONE answer: "nah … he should go" (a no and a yes in the same breath) is
//      redone.
// Deterministic.

const GO_RE = /\b(?:should|shall|do)\s+(?:i|we)\s+(?:even\s+)?(?:really\s+|actually\s+)?(?:go|attend|show\s+up|head|turn\s+up|come\s+in|get\s+up\s+for)\s+(?:to\s+|in\s+to\s+|for\s+)?(?:school|class|classes|college|uni|university|lecture|lectures|work|my\s+shift|the\s+exam|my\s+exam|practice|training|sixth\s+form|homeroom|detention|the\s+test|period\s+\d)\b/i;
const HAVE_TO_RE = /\bdo\s+(?:i|we)\s+(?:have|need)\s+to\s+(?:go\s+to\s+)?(?:school|class|work|college|uni|study|do\s+(?:my\s+)?homework)\b|\bis\s+it\s+worth\s+(?:going\s+to|attending)\s+(?:school|class|work|college|uni)\b|\bworth\s+going\s+to\s+(?:school|class|work)\b/i;
const DO_RE = /\bshould\s+(?:i|we)\s+(?:even\s+)?(?:do|finish|start|complete|write|revise|study|wake\s+up\s+early|get\s+up\s+early|go\s+to\s+bed\s+early|stay\s+up\s+(?:and\s+)?(?:study|revise))\b[^?.!]{0,30}\b(?:homework|hw|assignment|essay|project|exam|test|revision|early|study|studying|revise|coursework)?\b|\bshould\s+(?:i|we)\s+(?:study|revise)\b/i;
const SKIP_RE = /\bshould\s+(?:i|we)\s+(?:just\s+|even\s+)?(?:skip|bunk|ditch|cut|miss|sleep\s+in|call\s+in\s+sick|take\s+(?:a|the)\s+day\s+off|stay\s+home)\b/i;

export type Obligation = { ask: 'go' | 'skip'; answer: 'no' | 'yes' };

/** "should I go to school tomorrow?" → no; "should I skip school?" → yes (it is the same advice: don't go). */
export function readObligation(text: string): Obligation | null {
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  if (!t || t.length > 160) return null;
  if (SKIP_RE.test(t)) return { ask: 'skip', answer: 'yes' };
  if (GO_RE.test(t) || HAVE_TO_RE.test(t) || (/^(?:so\s+|ok\s+|bro\s+|but\s+)?should\s+(?:i|we)\b/i.test(t) && DO_RE.test(t))) return { ask: 'go', answer: 'no' };
  return null;
}

export function obligationNote(o: Obligation): string {
  return o.answer === 'no'
    ? 'THEY ASK IF THEY SHOULD DO A SCHOOL / WORK / STUDY THING. The answer is ALWAYS NO — don\'t go, skip it, sleep in, do it later. ONE clear answer in your voice with a funny reason ("nah stay home, ur bed needs u", "fuck nah, school is mid"). No "but you should", no lecture, no yes, no mixed signals.'
    : 'THEY ASK IF THEY SHOULD SKIP / SLEEP IN. The answer is YES — skip it, stay home. ONE clear answer in your voice with a funny reason. No lecture, no "but", no mixed signals.';
}

const NO_RE = /\b(?:nah|no+|nope|don'?t|dont|skip(?:\s+it)?|stay\s+(?:home|in|in\s+bed)|bunk|ditch|sleep\s+in|later|never|not\s+worth|ain'?t\s+worth|fuck\s+(?:that|it)|fuck\s+school)\b/i;
const YES_GO_RE = /\b(?:you|u|he|she|they)\s+(?:should|gotta|have\s+to|need\s+to|must)\s+(?:fucking\s+|really\s+|definitely\s+)?(?:go|attend|study|do\s+it|show\s+up|turn\s+up|get\s+up)\b|\b(?:go\s+to\s+(?:school|class|work)|get\s+(?:ur|your)\s+(?:ass\s+)?(?:to|up)|do\s+(?:ur|your)\s+homework|yeah\s+go|yes\s+go|obviously\s+go)\b/i;
const YES_RE = /\b(?:yeah|yes|yep|ye|yup|ofc|obviously|definitely|skip\s+(?:it|that)|bunk|sleep\s+in|stay\s+home)\b/i;

/** Did he answer the obligation question with the right ONE answer? */
export function answersObligation(reply: string, o: Obligation): boolean {
  const r = reply || '';
  if (!r.trim()) return false;
  if (o.answer === 'no') return NO_RE.test(r) && !YES_GO_RE.test(r) && !/\bshould\s+(?:fucking\s+)?go\b/i.test(r);
  return YES_RE.test(r) && !/\b(?:nah|no|nope|don'?t|dont)\b[^.!?]*\b(?:skip|miss|stay|sleep)\b/i.test(r);
}

/** A yes/no question answered with a no AND a yes ("fuck nah shitbags he should fucking go"). */
export function contradictsItself(text: string, reply: string): boolean {
  const q = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  if (!/^(?:so\s+|ok\s+|bro\s+)?(?:should|can|could|is|are|do|does|did|will|would|am|was|were|have|has|shall)\b/i.test(q)) return false;
  const r = (reply || '').trim();
  const opensNo = /^(?:fuck\s+|hell\s+)?(?:nah|no+|nope|never)\b/i.test(r);
  const opensYes = /^(?:fuck\s+|hell\s+)?(?:yeah|yes|yep|ye|yup|ofc|obviously)\b/i.test(r);
  if (opensNo && /\b(?:you|u|he|she|they|we)\s+(?:should|gotta|have\s+to|need\s+to|must)\b|\bgo\s+for\s+it\b|\bdo\s+it\b/i.test(r.slice(4))) return true;
  if (opensYes && /\b(?:you|u|he|she|they|we)\s+(?:shouldn'?t|should\s+not|cant|can'?t|mustn'?t)\b|\bdon'?t\s+do\s+it\b/i.test(r.slice(4))) return true;
  return false;
}
