# Live Call, Agenda and Expressive Avatars Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn a session into a Zoom-like meeting with a live agenda, per-turn moods shown on expressive SVG avatars, interruptible voice and paced turns.

**Architecture:** Contracts gain the new events/fields. Core gains a streaming mood parser plus `setTopic`, `interrupt` and `react` on the engine. The server hub adds ack-based pacing. The client adds an SVG avatar driven by pure expression tables, three call views, an agenda, reactions and an open mic with barge-in.

**Tech Stack:** TypeScript 6, Zod 4, Vitest 5, Hono + tRPC, Expo SDK 58 (RN 0.88), react-native-svg, RN Animated, expo-speech, expo-speech-recognition.

**Spec:** `docs/superpowers/specs/2026-11-29-live-call-avatars-design.md`

## Global Constraints

- Zero cost: no paid services and no assets with restrictive licenses. Allowed new dependency: `react-native-svg` (MIT).
- `core` stays pure (dependency-cruiser): no `node:` imports and no frameworks.
- `contracts` is the single source of types; the client imports only types from the server.
- Moods: `neutral, happy, amused, thinking, skeptical, surprised, concerned, annoyed`.
- Mood tag: `[[mood:<id>]]` at the start of a reply. If it is missing within the first 40 characters, the mood is `neutral` and the text is left untouched.
- Topic: maximum 280 characters.
- Ack timeout: `min(30000, 400 + words * 450)` ms. Pause without voice: 600 ms.
- Anti-echo: ignore partial transcripts whose words overlap by more than 60% with the sentence currently being spoken.
- Barge-in threshold: a partial with at least 2 words.
- Everything respects reduced motion. Copy is in Spanish and English via `src/i18n/ui.ts`.
- `pnpm check` must pass after every task.

## Review Focus

- Mood tag split across stream chunks (`[[mo` + `od:happy]] Hola`) → the tag is stripped and the mood is detected.
- Interrupt with no AI turn in flight → no-op, and the status is unchanged.
- `say` while the AI is speaking (participant) → interrupts, then records the user turn; as `audience` → raises a hand and the text is kept until the floor is granted.
- Client never acks (tab closed) → the hub continues after the timeout.
- Replaying a stored session that contains the new events → renders the moods, topic separators and interrupted turns.

---

### Task 1: Contracts — mood, avatar, topic, interrupt, reactions, meeting kind

**Files:** Modify `packages/contracts/src/{turn.ts,persona.ts,events.ts,scenario.ts}`; test `packages/contracts/test/live.test.ts`

**Interfaces (produces):**
- `MoodSchema`, `type Mood`, `MOODS: readonly Mood[]`.
- `Turn.mood?: Mood`, `Turn.interrupted?: boolean`.
- `AvatarSchema = { skin: 0..5, hair: "short"|"long"|"bun"|"curly"|"bald"|"bob", hairColor: #hex, accessory: "none"|"glasses"|"beard"|"earrings" }`, all optional in `PersonaDefinition.avatar?`.
- `ReactionSchema = enum ["👍","👏","😂","🤔"]`.
- New events:
  - `topic.changed {topic}`
  - `turn.mood {turnId, mood}`
  - `turn.interrupted {turnId}`
  - `user.reacted {reaction}`
- `ScenarioKind` adds `"meeting"`; `report` adds `"minutes"`; `ScenarioDefinition.topicRequired?: boolean`.
- `TOPIC_MAX = 280`.

- [ ] Tests: the schemas parse valid values and reject an unknown mood and a 281-character topic. `SessionEventSchema` parses each new event.
- [ ] Implement, then run `pnpm --filter @sim/contracts test` and commit.

### Task 2: Core — streaming mood parser

**Files:** Create `packages/core/src/prompt/mood.ts`; test `packages/core/test/mood.test.ts`

**Interfaces (produces):** `class MoodParser { push(chunk: string): { text: string; mood?: Mood }; flush(): string }`.
- `push` buffers until it sees `]]`, or 40 characters without a tag start.
- It emits `mood` once and returns the visible text.

- [ ] Tests:
  - A whole tag in the first chunk.
  - A tag split across 3 chunks.
  - No tag (the text passes through after 40 characters or on `flush`).
  - Leading spaces before the tag.
  - An unknown mood → `neutral`, with the tag still stripped.
  - Text after the tag keeps its spacing (the leading space is trimmed once).
- [ ] Implement, export it from `index.ts`, and commit.

### Task 3: Core — engine topic, moods, interrupt, reactions; prompts

**Files:** Modify `packages/core/src/session/engine.ts`, `prompt/composer.ts`, `prompt/report.ts`, `director/llm-director.ts`, `director/context.ts`; test `packages/core/test/engine-live.test.ts`

**Interfaces (produces):**
- `SessionEngineDeps.topic?: string`
- `engine.topic: string | undefined`
- `engine.setTopic(text: string): void` emits `topic.changed`.
- `engine.interrupt(): boolean`
  - When a persona is generating, it aborts the stream (an `AbortController` per turn, passed as `signal`).
  - The partial turn is stored with `interrupted: true`, then `turn.interrupted` and `turn.ended` are emitted.
  - The status becomes `awaiting_user`.
  - It returns false when nothing is in flight.
- `engine.react(r: Reaction): void` emits `user.reacted` and remembers the latest reaction until the next AI turn.
- `submitUserTurn` while `running` with a turn in flight calls `interrupt()` first. While `running` without one, the turn is accepted (the user may speak anytime as a participant). As `audience`, it raises a hand and stores the text as pending, to submit when the floor is granted.
- `DirectorContext.topic?: string`
- `composePrompt` input adds `topic?` and `reaction?`. The copy adds `topic`, `liveRules`, `interrupted`, `reacted` and `moodRule` (es/en).
  - Interrupted turns render as `<text> (interrumpido)` / `(interrupted)`.
- The report prompt includes the topic. `REPORT_COPY.tasks.minutes` is added.
- When the topic changes, the director forces the next speaker to be `cast[0]` with intent `follow_up`.

- [ ] Tests:
  - `setTopic` emits an event and the next persona prompt contains `Tema de hoy: X`.
  - The mood is emitted and stripped from the stored text.
  - An interrupt mid-stream truncates and marks the turn, the status is `awaiting_user`, and the mock stream's signal is aborted.
  - Interrupt with nothing in flight returns false.
  - `say` mid-turn interrupts and stores the user turn.
  - Audience `say` keeps the text pending and raises a hand.
  - The reaction appears in the next prompt.
- [ ] Implement, then run `pnpm --filter @sim/core test` and commit.

### Task 4: LLM mock + scenarios

**Files:** Modify `packages/llm/src/mock.ts`; create `packages/scenarios/src/catalog/open-meeting.ts`; add `avatar` to the existing personas; tests in `packages/llm/test/mock.test.ts` and `packages/scenarios/test/*`

- [ ] The mock:
  - prefixes persona lines with a mood chosen from the line's tone;
  - stops yielding when `signal.aborted`;
  - writes topic-aware opening lines when the system prompt contains a topic;
  - supports a `minutes` report.
- [ ] `open-meeting`:
  - kind `meeting`, report `minutes`, `topicRequired: true`, user is a participant;
  - cast: `lucia` (facilitator), `tomas` (skeptic), `nora` (enthusiast), `ivan` (analyst);
  - each with a distinct `avatar` and voice;
  - es and en.
- [ ] Tests: the mock's reply starts with a valid tag; the abort stops the stream; the catalog validates.
- [ ] Commit.

### Task 5: Server — topic, interrupt, react, ack pacing

**Files:** Modify `apps/server/src/hub.ts`, `router.ts`; test `apps/server/test/live.test.ts`

**Interfaces (produces):**
- `hub.create(scenarioId, language, topic?)`. It returns BAD_REQUEST when `topicRequired` is set and the topic is missing.
- `hub.setTopic(id, text)`, `hub.interrupt(id)`, `hub.react(id, r)`, `hub.ack(id, turnId)`, `hub.setPacing(id, voice: boolean)`.
- `SessionState.topic?`.
- Pacing:
  - After each AI turn, when `voice` is on, wait for the ack of that turn id or the timeout.
  - When voice is off, wait 600 ms. The delay is injected via `deps.pause?(ms)` (defaulting to setTimeout) so tests stay fast.
- Router: `session.create` (+topic), `setTopic`, `interrupt`, `react`, `ack`, `setPacing`.

- [ ] Tests:
  - Create with a topic: the topic is in the state and the first event is `topic.changed`.
  - A required topic that is missing → BAD_REQUEST.
  - Pacing waits for the ack (a fake pause resolves only after the ack).
  - The timeout path continues on its own.
  - Interrupt through the router.
  - `say` while running → no CONFLICT.
- [ ] Commit.

### Task 6: Client — avatar

**Files:** Create `apps/client/src/avatar/{traits.ts,expressions.ts,Avatar.tsx}`; tests in `apps/client/test/{traits,expressions}.test.ts`; add `react-native-svg` via `npx expo install`

**Interfaces (produces):**
- `avatarTraits(persona: Pick<PersonaDefinition,"id"|"color"|"avatar">): Required<Avatar> & { shirt: string }`, a stable hash of the id for missing fields.
- `expressionFor(mood: Mood): { brow: {tilt:number; lift:number}; eye: {open:number; squint:number}; mouth: {curve:number; width:number; open:number} }`.
- `<Avatar traits mood speaking lookX size reduced />`
  - It blinks, breathes, tweens the expression, turns its head toward `lookX` (−1..1) and moves its mouth while `speaking`.
  - When `mood==="thinking"`, it shows thinking dots.

- [ ] Tests: traits are stable per id, and two catalog personas differ; every mood maps to values within range; `happy.mouth.curve > 0 > annoyed.mouth.curve`.
- [ ] Commit.

### Task 7: Client — room state, seats with avatars, views, header, agenda, reactions

**Files:**
- Modify:
  - `apps/client/src/room/reducer.ts` (mood, interrupted, topic, reactions, thinking speaker)
  - `call/seats.ts` (mood, lookX)
  - `call/Seat.tsx` (Avatar)
  - `call/Stage.tsx`
  - `app/session/[id].tsx`
  - `call/ControlBar.tsx`
  - `call/Thread.tsx` (topic separator, interrupted badge)
  - `app/index.tsx` (topic field)
  - `shell/Sidebar.tsx` (meeting group)
  - `i18n/ui.ts`
- Create `call/CallHeader.tsx`, `call/SpeakerView.tsx`, `call/GalleryView.tsx`, `call/Reactions.tsx`, `call/useShortcuts.ts`
- Tests: `apps/client/test/reducer.test.ts` (extend), `seats.test.ts` (extend)

**Interfaces (produces):**
- `RoomState` adds:
  - `topic?: string`
  - `thinking: Speaker | null` (set on `director.decided` → persona, cleared on the first delta)
  - `reactions: {id:number; reaction}[]` (last 6)
- `RoomTurn` adds `mood?` and `interrupted?`.
- Each seat exposes `mood` (its latest turn's mood) and `lookX` (toward the speaker's seat position).

- [ ] Reducer tests:
  - `turn.mood` sets the turn's mood.
  - `turn.interrupted` marks the turn.
  - `topic.changed` sets the topic and inserts a separator item.
  - `director.decided` sets `thinking`; the first `turn.delta` clears it.
  - Reactions are capped at 6.
- [ ] Views:
  - Table (existing), Speaker and Gallery; toggled with `V`, and the choice is persisted in `localStorage` (wrapped in try/catch).
  - The header shows the timer, the agenda pill (editable) and a live/recording badge.
  - Reactions float above the user's seat.
  - Shortcuts: `M`, `Space`, `T`, `V`, `R`, `Esc`, `?`.
- [ ] The lobby has a topic input, required for `topicRequired`.
- [ ] Commit.

### Task 8: Client — fluid voice

**Files:** Create `apps/client/src/voice/{sentences.ts,echo.ts,useOpenMic.ts}`; modify `voice/useVoiceOut.ts`, `room/useSession.ts`; tests in `apps/client/test/{sentences,echo}.test.ts`

**Interfaces (produces):**
- `splitSentences(buffer: string): { done: string[]; rest: string }`.
- `isEcho(partial: string, speaking: string): boolean` (word overlap > 0.6).
- `useVoiceOut(enabled, room, scenario, language, onTurnSpoken(turnId))`:
  - speaks sentence by sentence while a turn streams;
  - acks the turn after its last sentence;
  - `stopSpeaking()` cancels the queue.
- `useOpenMic({language, enabled, speakingText, onBargeIn, onFinal})`:
  - continuous recognition;
  - barge-in on a partial with at least 2 words that is not an echo;
  - restarts after `end` while enabled;
  - push-to-talk via `Space`.
- `useSession` adds `setTopic`, `interrupt`, `react`, `ack` and `setPacing`.

- [ ] Tests:
  - `splitSentences` on `"Hola. ¿Qué tal? Bien"` returns done `["Hola.", "¿Qué tal?"]` and rest `"Bien"`.
  - `isEcho` returns true for a near-identical string and false for distinct words.
- [ ] Commit.

### Task 9: End-to-end validation of every scenario

- [ ] Run each scenario on the demo server with Playwright, in es and en:
  - **`tech-panel`**: answer, interrupt mid-turn, change topic, end and see the report.
  - **`rust-vs-c-debate`**: audience; raise a hand.
  - **`office-chaos`**: immersion.
  - **`incident-benchmark`**: observer; scoreboard.
  - **`open-meeting`**: topic required; minutes.
- [ ] Check all three views, compact width and dark mode, with no console errors.
- [ ] Replay a stored session.
- [ ] Rebuild the portable executable and smoke-test it.
- [ ] Update the README and INSTALL. Run `pnpm check`, commit and push.

### Task 10: Team memory, introductions round, project-team scenario, Gemini preset

**Files:**
- `contracts`: `memory.ts`; `turn.ts` (intent `introduce`); `scenario.ts` (cast max 8); `providers.ts` (gemini)
- `core`:
  - `session/engine.ts` (`startRound`, `modelLabel`, memory in deps)
  - `prompt/composer.ts`, `director/llm-director.ts` (memory and introduce copy)
  - `prompt/memory.ts` (`composeMemoryPrompt`, `parseMemoryNotes`)
- `llm/mock.ts`: intro lines and memory JSON
- `scenarios/catalog/project-team.ts`
- `server`:
  - `store.ts` (memory table: `addMemory`, `memory`, `removeMemory`, `clearMemory`)
  - `hub.ts` (extract on end, inject on create, introductions trigger, `modelLabel` from runtime)
  - `router.ts` (`memory.*`, `session.round`)
- `client`: lobby Memory panel; Introductions button; Gemini in settings

**Interfaces:**
- `MemoryNoteSchema = {id, scenarioId, kind: "member"|"role"|"decision"|"fact", text: 1..300, createdAt}`
- `engine.startRound("intro"): void`
- `SessionEngineDeps.memory?: string[]`
- `SessionEngineDeps.modelLabel?: (m: ModelRef) => string`
- `isIntroRequest(text): boolean` (es/en keywords)
- `parseMemoryNotes(reply: string): {kind, text}[]` (first JSON array; max 12; invalid entries dropped)

**Tests:**
- An intro round speaks the whole cast in order with intent `introduce` and returns to the director afterwards.
- "Preséntense por favor" starts a round.
- The memory appears in the persona prompt.
- `parseMemoryNotes` handles fenced JSON and garbage.
- The store dedupes notes.
- A hub end extracts notes (mock) and the next session's prompt includes them.
- The router supports memory CRUD.
