// Coding engine (2026-10-18, roadmap step 10): which coding job is it? Write new code, explain code, debug code, or
// find a site / repo / docs page. Mentioning "code" never means "write Python" by itself (Patrick: "I don't need code, I
// need a website URL"). Deterministic; the sandbox rules are untouched.

export type CodeIntent = 'generate' | 'explain' | 'debug' | 'locate';

export function codeIntent(text: string): CodeIntent {
  const t = text || '';
  if (/\b(?:link|url|website|repo|repository|github|docs|documentation|download\s+page|where\s+(?:can|do)\s+i\s+(?:find|get|download))\b/i.test(t) && !/\b(?:write|make|build|create|code\s+me|generate)\b/i.test(t)) return 'locate';
  if (/\b(?:error|exception|traceback|stack\s*trace|bug|broken|doesn'?t\s+work|does\s+not\s+work|not\s+working|isn'?t\s+working|fails?|failing|crash\w*|undefined\s+is\s+not|cannot\s+read|syntaxerror|typeerror|nameerror|fix\s+(?:my|this|the))\b/i.test(t)) return 'debug';
  if (/\b(?:explain|what\s+does\s+(?:this|it|that|the)\b|how\s+does\s+(?:this|it|that)\s+(?:code|work)|walk\s+me\s+through|what\s+is\s+(?:this|that)\s+(?:code|doing))\b/i.test(t)) return 'explain';
  return 'generate';
}

export const CODE_INTENT_NOTE: Record<CodeIntent, string> = {
  generate: '',
  explain: 'THEY WANT AN EXPLANATION of code: say what it does in plain words, step by step, then point out anything wrong — do NOT write a new program unless they ask.',
  debug: 'THEY WANT A FIX: name the exact cause of the error first (one line), then the corrected code (only what changes, or the whole thing if short), then how to check it works.',
  locate: "THEY WANT A LINK / A PLACE, not code: give the official site / repo / docs URL you're sure of (no made-up links), one line on what's there. No code block.",
};
