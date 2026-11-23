// What the human persona uses from the Nexus AI engine (bundled by bridge.ts): its v2 pipeline and the helpers Nexus's
// own caller (reasoningEngine.ts) gave it. Nexus's v1 engine itself is not loaded (it carries Nexus's own persona).
export { runV2, langOf } from './ai-engine/v2/pipeline';
export { rememberReply, recentRepliesFor, forgetReplies } from './ai-engine/rules/messageMode';
export { threadFactsNote } from './ai-engine/rules/threadFacts';
export { shouldTriggerLiveWebSearch, buildWebSearchQuery } from './ai-engine/webSearchEngine';
import { findRelevantKnowledge } from './ai-engine/knowledgeBase';
import { toUsd } from './ai-engine/fx';

/** PC facts from the corpus for the PC specialist (as reasoningEngine.ts built them) */
export function pcFacts(text: string, wantsBuild: boolean): string {
  return findRelevantKnowledge(`${text} pc build parts compatibility`, 8)
    .filter((f: { category?: string }) => f.category === 'pc-building')
    .slice(0, 5)
    .map((f: { title: string; content: string }) => `- ${f.title}: ${f.content.slice(0, wantsBuild ? 1100 : 900)}`)
    .join('\n');
}

/** a PC budget in the message → how to plan for it (ported from reasoningEngine.ts parseBudgetUsd / budgetGuidance) */
export function budgetNote(text: string): string {
  const t = text.toLowerCase().replace(/,/g, '');
  const m = t.match(/\$\s?(\d+(?:\.\d+)?)\s?(k)?\b/) || t.match(/\b(\d+(?:\.\d+)?)\s?(k)?\s?(?:\$|usd|dollars?|bucks|cad)\b/) || t.match(/\b(\d+(?:\.\d+)?)\s?(k)\b/);
  if (!m) return '';
  const raw = Math.round(parseFloat(m[1]) * (m[2] ? 1000 : 1)); if (!(raw >= 200 && raw <= 200000)) return '';
  // (in Canada a budget is in CAD unless they say USD)
  const usdSaid = /\b(?:usd|us\s*\$|american)\b/i.test(text); const budget = usdSaid ? raw : toUsd(raw);
  const label = usdSaid ? `$${raw.toLocaleString('en-US')} USD` : `$${raw.toLocaleString('en-US')} CAD (= about $${budget.toLocaleString('en-US')} USD today)`;
  const tier = budget >= 4500 ? 'a very high-end build (RTX 5090 or 5080, Ryzen 9 / 9800X3D, X870E, 32-64GB DDR5-6000+, 1000-1200W PSU)'
    : budget >= 2800 ? 'a high-end build (RTX 5080 or 5070 Ti, Ryzen 7 9800X3D, B850/X870E, 32GB DDR5-6000 CL30, 1000W PSU)'
    : budget >= 1800 ? 'a mid-high build (RX 9070 XT or RTX 5070 Ti, Ryzen 7 7800X3D/9800X3D, B850, 32GB DDR5-6000, 850W PSU)'
    : budget >= 1100 ? 'a mid build (RX 9070 or RTX 5070, Ryzen 5 7600/9600X, B650/B850, 32GB DDR5, 750W PSU)'
    : 'a budget build (RX 9060 XT 16GB or RTX 5060 Ti 16GB, Ryzen 5 7600, B650, 16-32GB DDR5, 650W PSU)';
  return `THEIR BUDGET IS ${label}: plan for it — ${tier}. The total must stay under it.`;
}

/** the system prompts read on (almost) every message — the chat specialist and the quick reads (router, greeting, tone) —
 *  read once when Pat opens, so the first message only reads its own notes (llama.cpp keeps each in its own slot) */
import { SPECIALISTS } from './ai-engine/v2/specialists';
import { GREET_SYSTEM, TONE_SYSTEM } from './ai-engine/v2/judge';
import { MODEL_ROUTER_SYSTEM } from './ai-engine/v2/router';
export { warmRouterNow as warmRouter } from './ai-engine/v2/router';
export const WARM_SYSTEMS: string[] = [SPECIALISTS.chat.system, MODEL_ROUTER_SYSTEM, GREET_SYSTEM, TONE_SYSTEM];
/** every system prompt Félix can be given (test/unit/pat-felix.test.js reads them: no bot, no creator, no Nexus) */
export const ALL_SYSTEMS: string[] = [...Object.values(SPECIALISTS).map((x: { system: string }) => x.system), MODEL_ROUTER_SYSTEM, GREET_SYSTEM, TONE_SYSTEM];
