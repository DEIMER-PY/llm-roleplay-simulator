<img src="assets/icon.svg" width="64" height="64" alt="">

# LLM Roleplay Simulator

Simulador multiplataforma (web, Android, iOS) donde varios LLM gratuitos interpretan personajes con personalidad propia —entrevistas, debates, inmersión de idiomas, benchmarks en vivo— coordinados por un director que reparte la palabra sin que se pisen. Español e inglés, por voz o texto, con costo cero.

- Diseño: [`docs/superpowers/specs/2026-11-28-llm-roleplay-simulator-design.md`](docs/superpowers/specs/2026-11-28-llm-roleplay-simulator-design.md)
- Planes: [`docs/superpowers/plans/`](docs/superpowers/plans/)

## Estado

| Pieza                                                                                     | Estado |
| ----------------------------------------------------------------------------------------- | ------ |
| `packages/contracts` — esquemas Zod (escenarios, personas, turnos, eventos, métricas)     | ✅     |
| `packages/core` — reglas de turno, director heurístico + director IA, prompts, informes   | ✅     |
| `packages/llm` — gateway OpenAI-compatible (OmniRoute) + LLM simulado sin conexión        | ✅     |
| `packages/scenarios` — panel técnico, debate Rust vs C, inmersión, benchmark de incidente | ✅     |
| `apps/server` — Hono + tRPC, streaming por SSE con reanudación                            | ✅     |
| `apps/client` — Expo (web, Android, iOS), voz (TTS + dictado), informe final, métricas    | ✅     |
| Persistencia del historial (SQLite)                                                       | Futuro |
| Escritorio (Tauri)                                                                        | Futuro |

## Cómo funciona

1. El **director** decide quién habla (un modelo rápido que responde en JSON; si falla, el heurístico toma el relevo). Las reglas duras (un solo micrófono, equidad, límite de turnos seguidos de IA, mano levantada) se aplican siempre encima.
2. La persona elegida recibe su prompt (escenario → personaje → idioma) y su respuesta se transmite token a token como eventos `turn.*`.
3. El cliente sigue el log de eventos por SSE (tRPC subscriptions) y reanuda desde el último `seq` si se corta.
4. Al terminar (botón **Terminar sesión** o límite de turnos), un modelo más capaz escribe el **informe final**: evaluación del candidato, resumen del debate, glosario de modismos o veredicto del benchmark con la tabla de métricas.

## Arquitectura

```
packages/
  contracts/  Fuente única de tipos (Zod). No depende de nadie.
  core/       Dominio puro (hexagonal): puertos + lógica. Solo depende de contracts.
  llm/        Adaptadores del puerto LlmPort (gateway real y simulado).
  scenarios/  Datos: el catálogo de escenarios y personajes.
apps/
  server/     Composición: SessionHub + router tRPC sobre Hono.
  client/     Expo Router. Solo importa *tipos* del servidor.
```

Las fronteras entre capas las verifica `dependency-cruiser` (`.dependency-cruiser.cjs`) en cada `pnpm check`.

## Ejecutar

Requisitos: Node 24 (`.nvmrc`) y pnpm 12.

```bash
pnpm install
pnpm --filter @sim/server dev     # API en http://localhost:8787
pnpm --filter @sim/client web     # app web en http://localhost:8081
```

Sin claves, el servidor usa un **LLM simulado** (modo demo) para probar todo el flujo sin red.
En Android/iOS: `pnpm --filter @sim/client start` y abrir con Expo Go (el dictado por voz requiere un development build).

### Modelos reales gratis (OmniRoute)

1. `docker compose -f infra/docker-compose.yml up -d` y abrir el panel de OmniRoute (http://localhost:20128).
2. Añadir las claves gratuitas de los proveedores (OpenRouter `:free`, Groq, NVIDIA NIM, Mistral…).
3. Crear los combos `persona-fast` (director) y `persona-reasoning` (informes) y una API key.
4. Copiar `apps/server/.env.example` a `apps/server/.env` y poner `OMNIROUTE_API_KEY`.

## Desarrollo

```bash
pnpm check      # typecheck + lint (Biome) + tests (Vitest) + reglas de capas
pnpm test       # solo tests
pnpm lint:fix   # formatear y corregir
```

`git push` ejecuta `pnpm check` (hook `.githooks/pre-push`). Flujo de ramas: `feature/*` → PR a `develop` (rama por defecto) → `main` cuando el prototipo esté terminado.
