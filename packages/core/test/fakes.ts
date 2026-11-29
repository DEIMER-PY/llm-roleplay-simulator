import {
  type ModelRef,
  type PersonaDefinition,
  type ScenarioDefinition,
  ScenarioDefinitionSchema,
  type SessionEvent,
  type Speaker,
  type Turn,
} from "@sim/contracts";
import type {
  AbortSignalLike,
  ChatMessage,
  Clock,
  EventPublisher,
  IdFactory,
  LlmPort,
  LlmStream,
} from "../src/ports.ts";

/** Test persona whose model id equals its persona id, so FakeLlm can tell speakers apart. */
export function persona(id: string, name = id.toUpperCase()): PersonaDefinition {
  return {
    id,
    name,
    role: { es: `rol ${id}`, en: `role ${id}` },
    traits: { tone: "directo", verbosity: "normal", assertiveness: 3 },
    model: { kind: "model", id },
    color: "#112233",
  };
}

export function sampleScenario(
  overrides: Partial<Omit<ScenarioDefinition, "rules">> & {
    rules?: Partial<ScenarioDefinition["rules"]>;
  } = {},
): ScenarioDefinition {
  const { rules, ...rest } = overrides;
  return ScenarioDefinitionSchema.parse({
    id: "panel-demo",
    kind: "panel",
    title: { es: "Panel técnico", en: "Technical panel" },
    premise: { es: "Entrevista para backend senior", en: "Senior backend interview" },
    languages: ["es", "en"],
    userRole: "participant",
    cast: [persona("lead"), persona("pm"), persona("hr")],
    report: "evaluation",
    rules: rules ?? {},
    ...rest,
  });
}

let n = 0;
export function turn(speaker: Speaker, addressing?: Speaker, text = "..."): Turn {
  n += 1;
  return { id: `t${n}`, speaker, addressing, intent: "ask", text, startedAt: n, endedAt: n };
}

export interface FakeLlmOptions {
  failAfter?: { personaId: string; chunks: number };
  gate?: { personaId: string; afterChunks: number; until: Promise<void> };
  /** Rejects the metrics promise, as a real SDK may do when the stream fails. */
  metricsRejectFor?: string;
}

/** Scripted LlmPort: each call for a model id streams that id's next scripted line. */
export class FakeLlm implements LlmPort {
  private readonly cursor = new Map<string, number>();
  readonly calls: { model: ModelRef; messages: ChatMessage[]; signal?: AbortSignalLike }[] = [];

  constructor(
    private readonly scripts: Record<string, string[][]>,
    private readonly opts: FakeLlmOptions = {},
  ) {}

  streamText(req: {
    model: ModelRef;
    messages: ChatMessage[];
    signal?: AbortSignalLike;
  }): LlmStream {
    this.calls.push(req);
    const id = req.model.id;
    const i = this.cursor.get(id) ?? 0;
    this.cursor.set(id, i + 1);
    const chunks = this.scripts[id]?.[i] ?? [`${id}-${i}`];
    const { failAfter, gate } = this.opts;
    async function* gen() {
      for (const [k, chunk] of chunks.entries()) {
        if (gate?.personaId === id && k === gate.afterChunks) await gate.until;
        if (failAfter?.personaId === id && k === failAfter.chunks) throw new Error("upstream 503");
        yield chunk;
      }
    }
    const metrics =
      this.opts.metricsRejectFor === id
        ? Promise.reject(new Error("no usage"))
        : Promise.resolve({ model: id, ttftMs: 1, durationMs: 2 });
    return { textStream: gen(), metrics };
  }
}

export function deferred() {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve: () => resolve() };
}

/** Collects events; `failOnce` makes the first publish of that event type throw. */
export function collectEvents(
  failOnce?: SessionEvent["type"],
): EventPublisher & { events: SessionEvent[] } {
  const events: SessionEvent[] = [];
  let armed = failOnce !== undefined;
  return {
    events,
    publish: (e) => {
      if (armed && e.type === failOnce) {
        armed = false;
        throw new Error(`subscriber failed on ${e.type}`);
      }
      events.push(e);
    },
  };
}

export function counterClock(): Clock {
  let t = 0;
  return { now: () => ++t };
}

export function counterIds(): IdFactory {
  let i = 0;
  return () => `turn-${++i}`;
}
