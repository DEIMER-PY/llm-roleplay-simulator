# Plan 1 — Base del monorepo y núcleo del dominio

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Monorepo TypeScript con calidad automatizada y un motor de sesión (`packages/core`) que ejecuta turnos sin choques entre personajes, probado con fakes y sin red.

**Architecture:** pnpm workspaces + Turborepo. `packages/contracts` = esquemas Zod (fuente única de tipos). `packages/core` = dominio puro hexagonal: puertos (`LlmPort`, `DirectorPolicy`, `EventPublisher`, `Clock`) + lógica (reglas de turno, directores, composer de prompts, `SessionEngine`). Sin adaptadores reales en este plan.

**Tech Stack:** Node 24, pnpm 12, TypeScript 6.0.3 (no 7.x: dependency-cruiser necesita la API JS de TS), Turborepo 2.11, Biome 2.6, Vitest 5.1, Zod 4.6, dependency-cruiser 18.9.

**Spec:** `docs/superpowers/specs/2026-11-28-llm-roleplay-simulator-design.md`

**Planes siguientes (fuera de este):** 2 = adaptador `llm` + server Hono/tRPC + OmniRoute en `infra/`; 3 = cliente Expo (web + móvil); 4 = director LLM, escenarios de ejemplo e i18n; 5 = benchmark y persistencia.

## Global Constraints

- Costo cero: ninguna dependencia ni servicio de pago.
- `core` no importa nada fuera de `contracts` y la librería estándar (sin `node:` IO, sin frameworks). Verificado por dependency-cruiser.
- Tipos de dominio solo en `contracts` (inferidos con `z.infer`); `core` no redeclara formas que ya existan allí.
- Idiomas: exactamente `"es"` y `"en"`.
- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`, ESM (`"type": "module"`).
- Conventional Commits; rama de trabajo `feature/*` → PR a `develop`.
- Commit con la línea `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. El director (futuro LLM) devuelve un `nextSpeaker` que no está en el elenco → el motor debe sustituirlo por la elección heurística, nunca lanzar. (Test en Task 3.)
2. El usuario levanta la mano mientras un personaje está generando → el turno en curso termina normal y el siguiente es del usuario; no arranca otro turno de IA. (Test en Task 6.)
3. El stream del LLM falla a mitad de turno → se emite `turn.ended` con `error`, la palabra se libera y la sesión puede continuar. (Test en Task 6.)
4. Elenco de solo 2 personajes con regla "nadie habla dos veces seguidas" → no hay bloqueo: alternan. (Test en Task 4.)
5. El usuario envía texto cuando no es su turno (escenario `observer` o la palabra la tiene la IA) → error `NotUsersTurnError`, sin modificar la transcripción. (Test en Task 6.)

---

## Estructura de archivos

```
package.json  pnpm-workspace.yaml  turbo.json  biome.json  .dependency-cruiser.cjs
tsconfig.base.json  vitest.workspace.ts  .gitignore  .editorconfig  .nvmrc
.github/workflows/ci.yml
packages/contracts/
  package.json tsconfig.json
  src/index.ts            re-exporta todo
  src/language.ts         Language
  src/persona.ts          PersonaDefinition, ModelRef
  src/scenario.ts         ScenarioDefinition
  src/turn.ts             Speaker, TurnIntent, DirectorDecision, Turn
  src/events.ts           SessionEvent (unión discriminada)
  test/*.test.ts
packages/core/
  package.json tsconfig.json
  src/index.ts
  src/ports.ts            LlmPort, DirectorPolicy, EventPublisher, Clock, ChatMessage, CallMetrics
  src/errors.ts           FloorBusyError, NotUsersTurnError, SessionEndedError
  src/director/context.ts      DirectorContext + buildDirectorContext
  src/director/turn-rules.ts   enforceTurnRules
  src/director/heuristic.ts    HeuristicDirector
  src/director/resilient.ts    ResilientDirector
  src/prompt/composer.ts       composePrompt
  src/session/floor.ts         Floor
  src/session/engine.ts        SessionEngine
  test/fakes.ts                FakeLlm, FakeClock, collectEvents, sampleScenario()
  test/**/*.test.ts
```

---

### Task 1: Esqueleto del monorepo y calidad automatizada

**Files:**
- Create: archivos raíz listados arriba, `packages/contracts/{package.json,tsconfig.json,src/index.ts}`, `packages/contracts/test/smoke.test.ts`, `packages/core/{package.json,tsconfig.json,src/index.ts}`
- Modify: `README.md` (sección "Desarrollo": requisitos y comandos)

**Interfaces:**
- Produces: scripts raíz `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm depcruise`, `pnpm check` (los cuatro). Paquetes `@sim/contracts`, `@sim/core` (`"exports": {".": "./src/index.ts"}`, consumo por fuente, sin build en este plan).

- [ ] **Step 1:** Crear raíz: `package.json` (`"private": true`, `"packageManager": "pnpm@12.11.2"`, `"engines": {"node": ">=24 <27"}`, devDeps con versiones exactas del Tech Stack), `pnpm-workspace.yaml` (`packages/*`, `apps/*`), `turbo.json` (tareas `typecheck`, `test`), `tsconfig.base.json` (constraints globales, `moduleResolution: "bundler"`, `verbatimModuleSyntax: true`), `biome.json` (formatter 2 espacios, comillas dobles, `noExplicitAny: error`), `.gitignore` (node_modules, .turbo, coverage, .env, *.sqlite), `.nvmrc` = `24`.
- [ ] **Step 2:** `.dependency-cruiser.cjs` con reglas `forbidden`:
  - `core-is-pure`: desde `^packages/core/src` a cualquier cosa que no sea `^packages/(core|contracts)/` → error (incluye módulos `node:`).
  - `contracts-is-leaf`: desde `^packages/contracts/src` a `^packages/(?!contracts)` → error.
  - `no-apps-imports`: desde `^packages/` a `^apps/` → error.
  - `no-circular` → error.
- [ ] **Step 3:** Paquetes `contracts` y `core` mínimos (`src/index.ts` exporta `{}`), y `packages/contracts/test/smoke.test.ts` con `expect(true).toBe(true)`.
- [ ] **Step 4:** `pnpm install && pnpm check` → Expected: typecheck, lint, test (1 passed) y depcruise ("no dependency violations found") en verde.
- [ ] **Step 5:** Verificar que la regla funciona: añadir temporalmente `import "node:fs"` en `packages/core/src/index.ts`, `pnpm depcruise` → Expected: violación `core-is-pure`. Revertir.
- [ ] **Step 6:** `.github/workflows/ci.yml`: on `pull_request` a `develop`/`main` y `push` a `develop`; `pnpm/action-setup`, `actions/setup-node` (node 24, cache pnpm), `pnpm install --frozen-lockfile`, `pnpm check`.
- [ ] **Step 7:** Commit `chore: scaffold monorepo with quality tooling`.

---

### Task 2: Contratos (`@sim/contracts`)

**Files:**
- Create: `packages/contracts/src/{language,persona,scenario,turn,events}.ts`, `test/{persona,scenario,events}.test.ts`
- Modify: `packages/contracts/src/index.ts`; borrar `test/smoke.test.ts`

**Interfaces — Produces (esquema Zod `XSchema` + tipo `X = z.infer<typeof XSchema>` para cada uno):**
- `Language = "es" | "en"`; `LocalizedText = { es: string; en: string }`
- `ModelRef = { kind: "combo" | "model"; id: string }`
- `PersonaDefinition = { id: string /* slug ^[a-z0-9-]+$ */; name: string; role: LocalizedText; traits: { tone: string; verbosity: "brief" | "normal" | "expansive"; assertiveness: 1|2|3|4|5; register?: string; stance?: string; quirks?: string[] }; model: ModelRef; color: string /* #rrggbb */ }`
- `ScenarioKind = "panel" | "debate" | "immersion" | "benchmark"`
- `ScenarioDefinition = { id; kind: ScenarioKind; title: LocalizedText; premise: LocalizedText; languages: Language[] /* min 1 */; userRole: "participant" | "observer"; cast: PersonaDefinition[] /* 2..6, ids únicos */; rules: { maxTurns: number /* default 40 */; maxConsecutiveAiTurns: number /* default 3 */; fairnessWindow: number /* default 6 */ }; report: "evaluation" | "debate_summary" | "glossary" | "benchmark" }`
- `Speaker = string` (id de persona) `| "user"`; `TurnIntent = "ask" | "rebut" | "interrupt" | "follow_up" | "yield_to_user" | "close"`
- `DirectorDecision = { nextSpeaker: Speaker; addressing?: Speaker; intent: TurnIntent; reason: string }`
- `Turn = { id: string; speaker: Speaker; addressing?: Speaker; intent: TurnIntent; text: string; startedAt: number; endedAt: number; error?: string }`
- `CallMetrics = { model: string; ttftMs: number; durationMs: number; outputTokens?: number }`
- `SessionEvent` = unión discriminada por `type`, todos con `seq: number`:
  `turn.started {turnId, speaker, addressing?, intent}` · `turn.delta {turnId, text}` · `turn.ended {turnId, metrics?, error?}` · `director.decided {decision, source: "llm" | "heuristic"}` · `hand.raised {}` · `user.spoke {turnId, text}` · `session.ended {reason: "max_turns" | "closed" | "aborted"}`

- [ ] **Step 1: Tests que fallan**
  - `persona.test.ts`: acepta una persona válida; rechaza `id` "Tech Lead" (no slug); rechaza `assertiveness: 6`; rechaza `color: "red"`.
  - `scenario.test.ts`: aplica defaults `rules` → `{maxTurns: 40, maxConsecutiveAiTurns: 3, fairnessWindow: 6}`; rechaza `cast` de 1 y de 7; rechaza ids de persona duplicados (mensaje contiene `"duplicate persona id"`); rechaza `languages: []`.
  - `events.test.ts`: parsea un `turn.delta`; rechaza `{type: "turn.delta"}` sin `turnId`; rechaza `type` desconocido.
- [ ] **Step 2:** `pnpm --filter @sim/contracts test` → FAIL (módulos inexistentes).
- [ ] **Step 3:** Implementar esquemas (ids duplicados con `.superRefine` en `cast`).
- [ ] **Step 4:** Tests → PASS; `pnpm check` verde.
- [ ] **Step 5:** Commit `feat(contracts): add scenario, persona, turn and event schemas`.

---

### Task 3: Contexto del director y reglas de turno

**Files:**
- Create: `packages/core/src/director/{context,turn-rules}.ts`, `packages/core/src/ports.ts` (solo `DirectorPolicy` por ahora), `test/fakes.ts` (`sampleScenario(overrides?)`: panel, participant, 3 personas `lead`, `pm`, `hr`), `test/director/turn-rules.test.ts`

**Interfaces:**
- Consumes: tipos de Task 2.
- Produces:
  - `DirectorContext = { scenario: ScenarioDefinition; language: Language; transcript: readonly Turn[]; handRaised: boolean }`
  - `interface DirectorPolicy { decide(ctx: DirectorContext): Promise<DirectorDecision> }`
  - `aiTurnsSinceUser(transcript): number`
  - `enforceTurnRules(proposed: DirectorDecision, ctx: DirectorContext, fallback: (ctx) => DirectorDecision): DirectorDecision` — pura.

Orden de reglas en `enforceTurnRules` (la primera que aplica gana):
1. `transcript.length >= rules.maxTurns` → `{nextSpeaker: lastSpeaker ?? cast[0].id, intent: "close", reason: "max_turns"}`.
2. `handRaised` y `userRole === "participant"` → `{nextSpeaker: "user", intent: "yield_to_user", reason: "hand_raised"}`.
3. `userRole === "participant"` y `aiTurnsSinceUser >= maxConsecutiveAiTurns` → `yield_to_user`, reason `"user_turn_due"`.
4. `nextSpeaker === "user"` y `userRole === "observer"` → `fallback(ctx)`.
5. `nextSpeaker` no está en `cast` ni es `"user"` → `fallback(ctx)`.
6. `nextSpeaker === lastSpeaker` y el último turno no se dirigió a él (`last.addressing !== nextSpeaker`) → `fallback(ctx)`.
7. Equidad: si `nextSpeaker` ocupa más de `ceil(fairnessWindow / cast.length)` de los últimos `fairnessWindow` turnos de IA → `fallback(ctx)`.
8. Si no, `proposed` tal cual.

- [ ] **Step 1: Tests que fallan** (un `it` por regla 1–7 + el caso que pasa intacto). Ejemplos de aserciones:
  - regla 5: propuesta `nextSpeaker: "ghost"` → resultado igual a `fallback(ctx)` (usar un fallback espía que devuelve `{nextSpeaker: "pm", intent: "ask", reason: "fallback"}`).
  - regla 3: transcript `[lead, pm, hr]` sin turnos de usuario, `maxConsecutiveAiTurns: 3` → `nextSpeaker: "user"`, `reason: "user_turn_due"`.
  - regla 6 bloquea: transcript `[pm→user, lead→pm]`, propuesta `lead` → `fallback(ctx)`.
  - regla 6 permite: transcript `[lead→pm, pm→lead]`, propuesta `lead` (último hablante es `pm`, así que no aplica) → intacta; y transcript `[pm, lead→lead]` no ocurre en la práctica, no se prueba.
- [ ] **Step 2:** `pnpm --filter @sim/core test` → FAIL.
- [ ] **Step 3:** Implementar `context.ts` y `turn-rules.ts`.
- [ ] **Step 4:** Tests → PASS.
- [ ] **Step 5:** Commit `feat(core): add director context and hard turn rules`.

---

### Task 4: Director heurístico y director resiliente

**Files:**
- Create: `packages/core/src/director/{heuristic,resilient}.ts`, `test/director/{heuristic,resilient}.test.ts`

**Interfaces:**
- Consumes: `DirectorPolicy`, `DirectorContext`, `enforceTurnRules` (Task 3).
- Produces:
  - `class HeuristicDirector implements DirectorPolicy` + `pickHeuristic(ctx): DirectorDecision` (síncrona, usada como `fallback`).
  - `class ResilientDirector { constructor(primary: DirectorPolicy, fallback: HeuristicDirector); decide(ctx): Promise<{ decision: DirectorDecision; source: "llm" | "heuristic" }> }` — llama a `primary`; si lanza o rechaza, usa heurístico con `source: "heuristic"`; siempre pasa el resultado por `enforceTurnRules(…, pickHeuristic)`.

`pickHeuristic`: si aplica regla 2 o 3 de Task 3 → usuario. Si no, entre las personas distintas del último hablante elige la que habló hace más tiempo (nunca habló = máxima prioridad; empate → orden del `cast`). `addressing`: el último hablante si existe. `intent`: `"follow_up"` si el último turno fue del usuario, si no `"rebut"`.

- [ ] **Step 1: Tests que fallan**
  - heurístico, transcript vacío → `lead` (primero del cast).
  - heurístico, `[lead, pm]` → `hr`; `[lead, pm, hr, user]` → `lead`, intent `follow_up`.
  - **Review Focus 4:** cast de 2 (`a`, `b`), observer, 10 pasos aplicando la decisión → secuencia `a,b,a,b,…` sin repetir.
  - resiliente: primary resuelve `{nextSpeaker: "pm", …}` válido → `source: "llm"`, decisión de pm.
  - resiliente: primary lanza `new Error("429")` → `source: "heuristic"`, no lanza.
  - resiliente: primary devuelve `nextSpeaker: "ghost"` → decisión heurística (vía reglas), `source: "llm"`.
- [ ] **Step 2:** Tests → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Tests → PASS.
- [ ] **Step 5:** Commit `feat(core): add heuristic and resilient directors`.

---

### Task 5: Composer de prompts

**Files:**
- Create: `packages/core/src/prompt/composer.ts`, `test/prompt/composer.test.ts`
- Modify: `packages/core/src/ports.ts` (añadir `ChatMessage = { role: "system" | "user" | "assistant"; content: string }`)

**Interfaces:**
- Produces: `composePrompt(input: { scenario: ScenarioDefinition; persona: PersonaDefinition; language: Language; decision: DirectorDecision; transcript: readonly Turn[]; maxTranscriptTurns?: number /* default 20 */ }): ChatMessage[]`

Forma de salida: **un** mensaje `system` con las capas en este orden, separadas por línea en blanco: (1) reglas globales — habla solo como tu personaje, una intervención, sin prefijar tu nombre, no narres acciones de otros; (2) marco del escenario (`title`, `premise` en el idioma); (3) ficha de la persona (nombre, rol, tono, verbosidad, asertividad, registro, postura, muletillas); (4) idioma: "Responde exclusivamente en español." / "Respond exclusively in English."; (5) instrucción del turno según `intent` y `addressing` (nombre de la persona destinataria o "el usuario"/"the user"). Luego la transcripción recortada a los últimos `maxTranscriptTurns`: turnos propios → `assistant`; ajenos → `user` con contenido `"<Nombre>: <texto>"` (usuario como `"Usuario"`/`"User"`).
Las frases fijas viven en un único objeto `COPY: Record<Language, {...}>` dentro de `composer.ts` (sin duplicar por escenario).

- [ ] **Step 1: Tests que fallan**
  - primer mensaje es `system` y contiene, en orden, el nombre de la persona, la premisa en `es`, y `"Responde exclusivamente en español."`.
  - con `language: "en"` contiene `"Respond exclusively in English."` y la premisa en inglés.
  - transcript `[lead:"Hola", pm:"Buenas"]` compuesto para `lead` → `[system, {assistant,"Hola"}, {user,"PM Name: Buenas"}]`.
  - 30 turnos, `maxTranscriptTurns: 20` → 21 mensajes.
  - `intent: "interrupt"` con `addressing: "pm"` → el system contiene el nombre de pm y la palabra clave de interrupción de `COPY.es`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(core): add layered prompt composer`.

---

### Task 6: Floor y SessionEngine

**Files:**
- Create: `packages/core/src/{errors.ts,session/floor.ts,session/engine.ts}`, `test/session/{floor,engine}.test.ts`
- Modify: `packages/core/src/ports.ts`, `test/fakes.ts`, `packages/core/src/index.ts` (API pública: tipos de puertos, errores, directores, `composePrompt`, `SessionEngine`)

**Interfaces:**
- Consumes: Tasks 2–5.
- Produces (en `ports.ts`):
  - `interface LlmPort { streamText(req: { model: ModelRef; messages: ChatMessage[]; signal?: AbortSignal }): LlmStream }`
  - `interface LlmStream { textStream: AsyncIterable<string>; metrics: Promise<CallMetrics> }`
  - `interface EventPublisher { publish(event: SessionEvent): void }`
  - `interface Clock { now(): number }` · `type IdFactory = () => string`
- Produces (`floor.ts`): `class Floor { get holder(): Speaker | null; take(s: Speaker): void /* FloorBusyError si ocupado */; release(s: Speaker): void /* no-op si no es el holder */ }`
- Produces (`engine.ts`):
  ```ts
  class SessionEngine {
    constructor(deps: { scenario: ScenarioDefinition; language: Language; director: ResilientDirector;
                        llm: LlmPort; publisher: EventPublisher; clock: Clock; newId: IdFactory })
    get transcript(): readonly Turn[]
    get status(): "running" | "awaiting_user" | "ended"
    get floorHolder(): Speaker | null
    raiseHand(): void                 // marca handRaised, publica hand.raised
    submitUserTurn(text: string): Turn // NotUsersTurnError si status !== "awaiting_user"; limpia handRaised; publica user.spoke; status → running
    step(): Promise<void>             // un ciclo: decide → si user: status awaiting_user; si close: session.ended; si persona: take floor → stream → turn.* → release
    runUntilUser(): Promise<void>     // step() mientras status === "running"
  }
  ```
  Eventos con `seq` estrictamente creciente desde 1. El `step` concurrente se serializa con una promesa encadenada interna (dos `step()` simultáneos producen dos turnos consecutivos, nunca intercalados). Error del stream → texto parcial conservado, `turn.ended {error}`, floor liberado, status `running`.

`FakeLlm` (en `test/fakes.ts`): constructor recibe guiones `Record<personaId, string[]>` de trozos; opción `failAfter?: {personaId, chunks}` para lanzar a mitad; opción `gate` (promesa) para pausar a mitad del stream.

- [ ] **Step 1: Tests que fallan** (`engine.test.ts`; director con primary = `HeuristicDirector`)
  - observer, 2 personas, `runUntilUser` con `maxTurns: 4` → 4 turnos alternos y último evento `session.ended {reason: "max_turns"}`… (nota: la regla 1 devuelve `close` cuando `transcript.length >= 4`).
  - deltas: guion `lead: ["Ho","la"]` → eventos `turn.started`, `turn.delta "Ho"`, `turn.delta "la"`, `turn.ended`; turno guardado con `text: "Hola"`.
  - `seq` = 1..n sin huecos.
  - participant, `maxConsecutiveAiTurns: 3` → tras 3 turnos IA `status === "awaiting_user"`.
  - **Review Focus 2:** con `gate` pausando el turno de `lead`, llamar `raiseHand()`, liberar `gate` y `runUntilUser()` → el turno de lead termina completo, el siguiente estado es `awaiting_user`, no hay `turn.started` de otra persona después de `hand.raised`.
  - **Review Focus 3:** `failAfter {lead, 1}` → `turn.ended` con `error`, `engine.floorHolder === null`, siguiente `step()` produce turno de otra persona.
  - **Review Focus 5:** observer → `submitUserTurn("x")` lanza `NotUsersTurnError` y `transcript.length` no cambia; participant con status `running` → mismo error.
  - dos `step()` sin `await` intermedio → dos turnos completos, eventos de uno no intercalados con el otro.
  - `floor.test.ts`: `take` doble lanza `FloorBusyError`; `release` de no-holder no cambia `holder`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** `pnpm check` → todo verde (typecheck, lint, tests, depcruise).
- [ ] **Step 5:** Commit `feat(core): add floor and session engine`.

---

### Task 7: Cierre de la fase

- [ ] **Step 1:** Actualizar `README.md`: qué hay (contracts + core), comandos, mapa de paquetes y enlace al spec y a este plan.
- [ ] **Step 2:** `pnpm check` verde. Commit `docs: describe monorepo layout`.
- [ ] **Step 3:** Push de la rama y PR a `develop` (CI debe pasar).
