# Plan 2 — Adaptador LLM, escenarios iniciales y servidor tRPC

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Un servidor Hono que crea sesiones, las ejecuta con el motor de `@sim/core` y transmite sus eventos en vivo por tRPC v11 (suscripciones SSE), contra OmniRoute o contra un LLM simulado sin red.

**Architecture:** `packages/llm` implementa `LlmPort` dos veces: `createGatewayLlm` (Vercel AI SDK + `@ai-sdk/openai-compatible` → OmniRoute) y `createMockLlm` (offline, determinista, para desarrollo sin claves y para E2E). `packages/scenarios` guarda las definiciones (datos). `apps/server` compone dependencias (`config.ts` elige el adaptador), mantiene un `SessionHub` (motor + registro de eventos + suscriptores con reanudación por `seq`) y expone el router tRPC.

**Tech Stack:** ai 7.0.184, @ai-sdk/openai-compatible 3.0.96, hono 4.13.23, @hono/node-server 2.1.11, @hono/trpc-server 0.4.2, @trpc/server 11.32.2, tsx 4.23.15, OmniRoute 3.8.54 (Docker).

**Spec:** `docs/superpowers/specs/2026-11-28-llm-roleplay-simulator-design.md` (§6.2–6.5, §6.9)

## Global Constraints

- Costo cero; sin claves el servidor arranca en modo `mock`.
- Las claves solo en `apps/server/.env` (git-ignored); `.env.example` versionado.
- `core` sigue puro; `llm` puede depender de `core` y `contracts`; `scenarios` solo de `contracts`; nada de `packages/*` importa `apps/*`.
- Tipos de API: entradas validadas con Zod de `contracts` o esquemas locales del router; nada de tipos duplicados.

## Review Focus

1. Un cliente se reconecta con `lastEventId` → recibe solo los eventos con `seq` mayor, sin duplicados ni huecos. (Task 3)
2. `say` cuando no es el turno del usuario → error tRPC `CONFLICT`, sin romper la sesión. (Task 3)
3. Id de sesión o escenario inexistente → `NOT_FOUND`. (Task 3)
4. OmniRoute caído o 429 → el turno termina con `error` y la sesión sigue (lo garantiza el motor; el adaptador debe propagar el error del stream). (Task 1)
5. Idioma no soportado por el escenario → `BAD_REQUEST`. (Task 3)

---

### Task 1: `@sim/llm` — adaptadores gateway y mock

**Files:** `packages/llm/{package.json,tsconfig.json,src/index.ts,src/gateway.ts,src/mock.ts}`, `test/{gateway,mock}.test.ts`; regla depcruise `llm-boundaries` (llm → solo core/contracts/node_modules).

**Produces:**
- `createGatewayLlm(opts: { baseURL: string; apiKey: string; now?: () => number }): LlmPort` — `streamText` del AI SDK con el modelo `provider.chatModel(model.id)`; `textStream` = stream de texto; `metrics` = `{ model, ttftMs (primer chunk), durationMs, outputTokens (usage) }`. Errores del stream se propagan por `textStream`.
- `createMockLlm(opts?: { delayMs?: number; random?: () => number }): LlmPort` — respuesta en el idioma detectado del system prompt, citando el nombre del personaje y la última intervención, partida en palabras.

- [ ] Tests: gateway contra un `fetch` falso que devuelve SSE OpenAI (`data: {choices:[{delta:{content:"Ho"}}]}`…`[DONE]`) → chunks `["Ho","la"]`, métricas con `model`; respuesta HTTP 429 → `textStream` lanza. Mock: emite ≥2 chunks, texto en español si el system contiene "Responde exclusivamente en español.", métricas resueltas.
- [ ] Implementar; `pnpm check` verde; commit `feat(llm): add OpenAI-compatible gateway and offline mock adapters`.

### Task 2: `@sim/scenarios` — definiciones iniciales

**Files:** `packages/scenarios/{package.json,tsconfig.json,src/index.ts,src/catalog/*.ts}`, `test/catalog.test.ts`.

**Produces:** `scenarios: readonly ScenarioDefinition[]` (parseadas con `ScenarioDefinitionSchema` al cargar) y `findScenario(id): ScenarioDefinition | undefined`. Un escenario por tipo: `tech-panel` (panel, participant, 3 entrevistadores), `rust-vs-c-debate` (debate, audience, moderador + 2 expertos), `office-chaos` (immersion, participant, 3 personajes con registros regionales), `incident-benchmark` (benchmark, observer, 3 modelos distintos). Personas con `voice` y combos `persona-fast` / `persona-reasoning`; en benchmark, ids de modelo concretos.

- [ ] Tests: todas parsean, ids únicos, hay uno de cada `kind`, cada escenario soporta `es` y `en`.
- [ ] Implementar; commit `feat(scenarios): add initial scenario catalog`.

### Task 3: `apps/server` — hub de sesiones y router tRPC

**Files:** `apps/server/{package.json,tsconfig.json,.env.example}`, `src/{config.ts,hub.ts,router.ts,app.ts,main.ts}`, `test/{hub,router,http}.test.ts`; `infra/docker-compose.yml`; depcruise vuelve a incluir `apps`.

**Produces:**
- `loadConfig(env): Config` — `{ port: 8787, llmMode: "gateway" | "mock", gateway: { baseURL: "http://localhost:20128/v1", apiKey }, corsOrigins: string[] }`; `llmMode` = `mock` si falta `OMNIROUTE_API_KEY` o `LLM_MODE=mock`.
- `class SessionHub { constructor(deps: { llm: LlmPort; director: DirectorPolicy; clock; newId }); create(scenarioId, language): { sessionId }; get(id); say(id, text); raiseHand(id): boolean; events(id, afterSeq, signal): AsyncIterable<SessionEvent> }` — guarda todos los eventos por sesión; `events` reproduce los `seq > afterSeq` y luego espera nuevos; tras `create`/`say`/`raiseHand` relanza `runUntilUser()` sin bloquear.
- `appRouter` (`AppRouter` exportado como tipo): `scenarios.list` (query: id, kind, title, premise, languages, userRole, cast resumido), `session.create` (mutation), `session.state` (query: status, transcript), `session.say`, `session.raiseHand` (mutations), `session.events` (subscription con `tracked(String(seq), event)` y `lastEventId`).
- `createApp(config, hub)`: Hono con CORS, `GET /health` → `{ ok: true, llmMode }`, `/trpc/*`.
- `main.ts`: `serve` de `@hono/node-server`. Scripts `dev` (`tsx watch`) y `start`.

- [ ] Tests (modo mock, `delayMs: 0`): hub crea sesión y llega a `awaiting_user` en `tech-panel`; `events(id, 3)` empieza en `seq` 4; router: `NOT_FOUND`, `BAD_REQUEST`, `CONFLICT` (Review Focus 2,3,5); HTTP: `GET /health`, y `GET /trpc/session.events?input=…` devuelve `text/event-stream` con un evento `turn.started`.
- [ ] Implementar; `pnpm check` verde; arrancar `pnpm --filter @sim/server dev` y comprobar `/health` con curl; commit `feat(server): add session hub and tRPC streaming API`.
