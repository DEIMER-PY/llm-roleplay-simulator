import { LanguageSchema, LlmSettingsPatchSchema } from "@sim/contracts";
import { scenarios } from "@sim/scenarios";
import { initTRPC, TRPCError, tracked } from "@trpc/server";
import { z } from "zod";
import { HubError, type SessionHub } from "./hub.ts";
import type { LlmRuntime } from "./llm-runtime.ts";

const t = initTRPC.context<object>().create();

const SessionInput = z.object({ sessionId: z.string().min(1) });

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

export function createAppRouter(hub: SessionHub, runtime: LlmRuntime) {
  return t.router({
    scenarios: t.router({
      list: t.procedure.query(() => scenarios),
    }),
    session: t.router({
      create: t.procedure
        .input(z.object({ scenarioId: z.string().min(1), language: LanguageSchema }))
        .mutation(({ input }) => guard(() => hub.create(input.scenarioId, input.language))),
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
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;
