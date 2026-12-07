/* Persona management: which persona answers a job, and nothing shared between them but the model.
     assistant  the original Pat (personas/assistant): PatOS's AI assistant. Unchanged in 4.5.
     human      the human persona (personas/human, 4.5): a person with an identity, a life, memories and feelings.
   The persona comes from ctx.persona, which PatOS sets from Settings › Pat Intelligence › Persona and pat-relay.js checks.
   Anything else (no persona, an old PatOS) is the assistant, so 4.4 devices keep the Pat they know. */
import * as assistant from './assistant/answer.ts';
import * as brain from './assistant/brain.ts';
import { HumanPersona } from './human/index.ts';
import { RacerPersona } from './racer/index.ts';
import { llmAnswer } from '../inference/linux-models.ts';
import type { Runtime } from '../inference/runtime.ts';
import type { Ctx, Emit, Job, PersonaId } from './types.ts';

export const PERSONAS: readonly PersonaId[] = ['assistant', 'human'];
export function personaOf(ctx: Ctx | undefined): PersonaId { return ctx && ctx.persona === 'human' ? 'human' : 'assistant'; }

export interface Personas { answer(job: Job, emit: Emit): Promise<void>; human: HumanPersona; /** (Circuit, beta 73) Léo: a third persona, apart from the two that answer people */ racer: RacerPersona }

export function createPersonas(rt: Runtime): Personas {
  // (the human persona can be rebuilt by the language evaluation's own copy of the service: server.ts, PAT_EVAL only)
  const p: Personas = {
    human: new HumanPersona(rt),
    racer: new RacerPersona(rt),
    async answer(job, emit) {
      const human = p.human;
      if (job.race) return p.racer.answer(job, emit); // (Circuit: Léo)
      if (job.forget) return human.forget(job, emit); // (a conversation deleted in PatOS: only the human persona keeps anything)
      if (job.life) return job.life.run ? human.lifeRun(job, emit) : human.lifeView(job, emit); // (4.5: Project LIFE)
      if (job.felix) return human.felixThread(job, emit); // (4.5: the shared conversation)
      if (job.ctx && job.ctx.mode === 'llm') return llmAnswer(rt, job, emit); // (4.4: Linux's AI)
      if (personaOf(job.ctx) === 'human') {
        if (job.warm) return human.warm(job, emit);
        return human.answer(job, emit);
      }
      return assistant.answer(rt, job, emit);
    }
  };
  return p;
}

export { brain };
