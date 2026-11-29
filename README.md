<img src="assets/icon.svg" width="64" height="64" alt="">

# LLM Roleplay Simulator

Simulador multiplataforma (web, Android, iOS) donde varios LLM gratuitos interpretan personajes con personalidad propia —entrevistas, debates, inmersión de idiomas, benchmarks en vivo— coordinados por un director que reparte la palabra sin que se pisen. Español e inglés, por voz o texto, con costo cero.

- Diseño: [`docs/superpowers/specs/2026-11-28-llm-roleplay-simulator-design.md`](docs/superpowers/specs/2026-11-28-llm-roleplay-simulator-design.md)
- Plan 1 (base + núcleo): [`docs/superpowers/plans/2026-11-28-plan-1-foundation-and-core.md`](docs/superpowers/plans/2026-11-28-plan-1-foundation-and-core.md)

## Estado

| Pieza                                                                               | Estado |
| ----------------------------------------------------------------------------------- | ------ |
| `packages/contracts` — esquemas Zod (escenarios, personas, turnos, eventos)         | ✅     |
| `packages/core` — reglas de turno, directores, composer de prompts, motor de sesión | ✅     |
| `packages/llm` + `apps/server` (Hono + tRPC + OmniRoute)                            | Plan 2 |
| `apps/client` (Expo: web, Android, iOS) + voz                                       | Plan 3 |
| Director LLM, escenarios de ejemplo, i18n                                           | Plan 4 |
| Benchmark y persistencia                                                            | Plan 5 |

## Arquitectura

```
packages/
  contracts/  Fuente única de tipos (Zod). No depende de nadie.
  core/       Dominio puro (hexagonal): puertos + lógica. Solo depende de contracts.
apps/         (próximos planes) client y server: adaptadores y composición.
```

Las fronteras entre capas las verifica `dependency-cruiser` en cada PR (`.dependency-cruiser.cjs`).

## Desarrollo

Requisitos: Node 24 (`.nvmrc`) y pnpm 12.

```bash
pnpm install
pnpm check      # typecheck + lint (Biome) + tests (Vitest) + reglas de capas
pnpm test       # solo tests
pnpm lint:fix   # formatear y corregir
```

Flujo de ramas: `feature/*` → PR a `develop` (rama por defecto) → `main` cuando el prototipo esté terminado.
