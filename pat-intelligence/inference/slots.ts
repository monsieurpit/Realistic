/* Which llama-server slot a prompt goes to (4.5). The chat model runs 4 slots sharing one KV pool (runtime.ts, -np 4 -kvu).
   Left to itself, llama.cpp may hand a request the slot holding another prompt that starts the same way (the human persona's
   roast and chat prompts share his identity), which throws the chat prompt out of the cache: ~1,500 tokens to read again,
   7-8 s on the M4. So each family of prompt gets its own slot, always:
     0  the human persona's chat prompt (most messages)        1  the tone read (shot / nice / other)
     2  the greeting read                                     3  the small checks (router, sense, loyalty), reflection
     4  his other jobs (roast, search, question, PC…: they start with his identity too)
     5  the original assistant (Pat, PatCode): llm.ts uses it when no slot is given
     6  (§27, only when adapters are loaded: -np 7) Pat's messages that use a subject adapter */
export const SLOT = { chat: 0, tone: 1, greet: 2, other: 3, jobs: 4, assistant: 5, adapter: 6 } as const;

export function slotFor(system: string): number {
  const s = String(system || '');
  if (s.includes('YOUR JOB RIGHT NOW: chat.')) return SLOT.chat;
  if (s.startsWith('You read a text message sent to You')) return SLOT.tone;
  if (s.startsWith('You read a short text conversation. Decide what the LAST')) return SLOT.greet;
  if (s.startsWith('You are Félix')) return SLOT.jobs;
  return SLOT.other;
}
