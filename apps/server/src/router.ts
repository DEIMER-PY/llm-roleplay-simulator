import {
  LanguageSchema,
  LlmSettingsPatchSchema,
  MemoryNoteInputSchema,
  ReactionSchema,
  SpeechSettingsPatchSchema,
  TopicSchema,
} from "@sim/contracts";
import { scenarios } from "@sim/scenarios";
import { initTRPC, TRPCError, tracked } from "@trpc/server";
import { z } from "zod";
import { HubError, type SessionHub } from "./hub.ts";
import type { LlmRuntime } from "./llm-runtime.ts";
import type { SpeechRuntime } from "./speech-runtime.ts";

const t = initTRPC.context<object>().create();

const SessionInput = z.object({ sessionId: z.string().min(1) });
const ScenarioInput = z.object({ scenarioId: z.string().min(1) });

function guard<T>(fn: () => T): T {
  try {
    return fn();
  } catch (err) {
    if (err instanceof HubError) throw new TRPCError({ code: err.code, message: err.message });
    throw err;
  }
}

/** Provider calls fail with the provider's own message; report it as a bad request. */
async function upstream<T>(fn: () => T | Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

export function createAppRouter(hub: SessionHub, runtime: LlmRuntime, speech: SpeechRuntime) {
  return t.router({
    scenarios: t.router({
      list: t.procedure.query(() => scenarios),
    }),
    session: t.router({
      create: t.procedure
        .input(
          z.object({
            scenarioId: z.string().min(1),
            language: LanguageSchema,
            topic: TopicSchema.optional(),
            voice: z.boolean().optional(),
          }),
        )
        .mutation(({ input }) =>
          guard(() =>
            hub.create(input.scenarioId, input.language, {
              topic: input.topic,
              voice: input.voice,
            }),
          ),
        ),
      state: t.procedure
        .input(SessionInput)
        .query(({ input }) => guard(() => hub.state(input.sessionId))),
      say: t.procedure
        .input(SessionInput.extend({ text: z.string().trim().min(1).max(4000) }))
        .mutation(({ input }) => {
          guard(() => hub.say(input.sessionId, input.text));
          return { ok: true as const };
        }),
      end: t.procedure.input(SessionInput).mutation(async ({ input }) => {
        await guard(() => hub.end(input.sessionId));
        return { ok: true as const };
      }),
      raiseHand: t.procedure
        .input(SessionInput)
        .mutation(({ input }) => ({ accepted: guard(() => hub.raiseHand(input.sessionId)) })),
      setTopic: t.procedure
        .input(SessionInput.extend({ topic: TopicSchema }))
        .mutation(({ input }) => {
          guard(() => hub.setTopic(input.sessionId, input.topic));
          return { ok: true as const };
        }),
      interrupt: t.procedure
        .input(SessionInput)
        .mutation(({ input }) => ({ interrupted: guard(() => hub.interrupt(input.sessionId)) })),
      react: t.procedure
        .input(SessionInput.extend({ reaction: ReactionSchema }))
        .mutation(({ input }) => {
          guard(() => hub.react(input.sessionId, input.reaction));
          return { ok: true as const };
        }),
      ack: t.procedure
        .input(SessionInput.extend({ turnId: z.string().min(1) }))
        .mutation(({ input }) => {
          guard(() => hub.ack(input.sessionId, input.turnId));
          return { ok: true as const };
        }),
      round: t.procedure
        .input(SessionInput.extend({ round: z.literal("intro") }))
        .mutation(({ input }) => {
          guard(() => hub.startRound(input.sessionId, input.round));
          return { ok: true as const };
        }),
      setPacing: t.procedure
        .input(SessionInput.extend({ voice: z.boolean() }))
        .mutation(({ input }) => {
          guard(() => hub.setPacing(input.sessionId, input.voice));
          return { ok: true as const };
        }),
      events: t.procedure
        .input(SessionInput.extend({ lastEventId: z.string().nullish() }))
        .subscription(async function* ({ input, signal }) {
          const after = input.lastEventId ? Number(input.lastEventId) : 0;
          guard(() => hub.state(input.sessionId));
          for await (const event of hub.events(input.sessionId, after, signal)) {
            yield tracked(String(event.seq), event);
          }
        }),
    }),
    /** Team memory per scenario: what the next calls of that scenario start from. */
    memory: t.router({
      list: t.procedure
        .input(ScenarioInput)
        .query(({ input }) => guard(() => hub.memory(input.scenarioId))),
      add: t.procedure
        .input(ScenarioInput.extend(MemoryNoteInputSchema.shape))
        .mutation(({ input }) => {
          const { scenarioId, ...note } = input;
          return { note: guard(() => hub.addMemory(scenarioId, note)) ?? null };
        }),
      remove: t.procedure.input(z.object({ id: z.string().min(1) })).mutation(({ input }) => {
        guard(() => hub.removeMemory(input.id));
        return { ok: true as const };
      }),
      clear: t.procedure
        .input(ScenarioInput)
        .mutation(({ input }) => ({ removed: guard(() => hub.clearMemory(input.scenarioId)) })),
    }),
    history: t.router({
      list: t.procedure.query(() => hub.history()),
      remove: t.procedure.input(SessionInput).mutation(({ input }) => {
        guard(() => hub.remove(input.sessionId));
        return { ok: true as const };
      }),
    }),
    settings: t.router({
      get: t.procedure.query(() => runtime.view()),
      update: t.procedure
        .input(LlmSettingsPatchSchema)
        .mutation(({ input }) => upstream(() => runtime.update(input))),
      /** Lists the provider's models; with input, tests a config before saving it. */
      models: t.procedure
        .input(LlmSettingsPatchSchema.optional())
        .mutation(({ input }) => upstream(() => runtime.models(input))),
    }),
    /** Gemini voices on or off; the audio itself is served by POST /tts. */
    speech: t.router({
      get: t.procedure.query(() => speech.view()),
      update: t.procedure
        .input(SpeechSettingsPatchSchema)
        .mutation(({ input }) => speech.update(input)),
    }),
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;
