// Question engine (2026-10-18, roadmap step 8): what exactly do they want answered? A message with several questions
// ("who won the 2022 world cup and who scored in the final?", "what's dna? also how does it copy itself") gets every
// part listed for the specialist, so none is skipped; a short question is flagged to stay short. Deterministic.

const Q_START = /^(?:who|what|whats|what's|when|where|which|why|how|is|are|was|were|does|do|did|can|could|should|will|would|explain|tell\s+me)\b/i;

/** The separate questions in a message (2+ only), in order. */
export function questionParts(text: string): string[] {
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  if (t.length > 1200) return [];
  // split on "?" and on "and / also / plus" that start a new question
  const pieces = t
    .split(/\?+\s*|\s*(?:,|;)?\s+(?:and\s+also|also|plus|and\s+then|and)\s+(?=(?:who|what|whats|when|where|which|why|how|is|are|was|were|does|do|did|can|could|should|will|would)\b)/i)
    .map((p) => p.trim().replace(/^(?:and|also|plus|so)\s+/i, ''))
    .filter((p) => p.split(/\s+/).length >= 2);
  const qs = pieces.filter((p) => Q_START.test(p) || /\?$/.test(p));
  return qs.length >= 2 ? qs.slice(0, 6) : [];
}

export function questionNote(text: string): string {
  const parts = questionParts(text);
  if (parts.length >= 2) return `THEY ASKED ${parts.length} THINGS — answer EVERY one, in order, a short line each: ${parts.map((p, i) => `(${i + 1}) ${p}`).join(' ')}`;
  const words = (text || '').split(/\s+/).length;
  if (words <= 8 && /\?\s*$/.test(text)) return 'A short question: a short, direct answer (1-3 sentences), no essay.';
  return '';
}
