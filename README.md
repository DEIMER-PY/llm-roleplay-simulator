<img src="assets/icon.svg" width="64" height="64" alt="">

# LLM Roleplay Simulator

Simulador multiplataforma (web, escritorio, Android, iOS) donde varios LLM gratuitos interpretan personajes con personalidad propia —reuniones de equipo, entrevistas, debates, inmersión de idiomas, benchmarks en vivo— en una videollamada con avatares animados, coordinados por un director que reparte la palabra sin que se pisen. Español e inglés, por voz o texto, con costo cero.

**¿Solo quieres usarlo?** Descarga la versión para tu sistema en _Releases_ y sigue [`docs/INSTALL.md`](docs/INSTALL.md) (instalación y configuración de tu clave gratuita paso a paso).

- Diseño: [`docs/superpowers/specs/2026-11-28-llm-roleplay-simulator-design.md`](docs/superpowers/specs/2026-11-28-llm-roleplay-simulator-design.md)
- Distribución, configuración y librerías de UI: [`docs/superpowers/specs/2026-11-28-distribution-and-config.md`](docs/superpowers/specs/2026-11-28-distribution-and-config.md)
- Planes: [`docs/superpowers/plans/`](docs/superpowers/plans/)

## Estado

| Pieza                                                                                                                        | Estado |
| ---------------------------------------------------------------------------------------------------------------------------- | ------ |
| `packages/contracts` — esquemas Zod (escenarios, personas, turnos, eventos, métricas)                                        | ✅     |
| `packages/core` — reglas de turno, director heurístico + director IA, prompts, informes                                      | ✅     |
| `packages/llm` — gateway OpenAI-compatible (OmniRoute) + LLM simulado sin conexión                                           | ✅     |
| `packages/scenarios` — reunión libre, equipo de proyecto, panel técnico, debate Rust vs C, inmersión, benchmark de incidente | ✅     |
| `apps/server` — Hono + tRPC, SSE con reanudación, historial, ajustes y memoria en SQLite                                     | ✅     |
| `apps/client` — Expo: videollamada con avatares, tres vistas, voz, grabaciones, memoria                                      | ✅     |
| Ejecutable portable (Node SEA) para Windows, macOS y Linux                                                                   | ✅     |
| `apps/desktop` — Tauri v2 con el servidor como sidecar                                                                       | ✅     |
| Releases automáticos (`.github/workflows/release.yml`)                                                                       | ✅     |

## Cómo funciona

1. El **director** decide quién habla (un modelo rápido que responde en JSON; si falla, el heurístico toma el relevo). Las reglas duras (un solo micrófono, equidad, límite de turnos seguidos de IA, mano levantada) se aplican siempre encima.
2. La persona elegida recibe su prompt (escenario → personaje → idioma) y su respuesta se transmite token a token como eventos `turn.*`.
3. El cliente sigue el log de eventos por SSE (tRPC subscriptions) y reanuda desde el último `seq` si se corta.
4. Al terminar (botón **Terminar sesión** o límite de turnos), un modelo más capaz escribe el **informe final**: evaluación del candidato, resumen del debate, glosario de modismos o veredicto del benchmark con la tabla de métricas.

## La llamada

- **Avatares SVG propios** con estado de ánimo (`[[mood:…]]` en cada turno): parpadean, respiran, mueven la boca al hablar y miran a quien se dirigen.
- **Tres vistas** (mesa, orador, galería; tecla `V`) y diseño compacto para el móvil.
- **Voz frase a frase** con subtítulos; el siguiente turno espera a que termine la lectura. **Micrófono abierto** con corte por voz (al decir dos palabras interrumpes a quien habla) o pulsa y habla con `Espacio`.
- **Tema en vivo** (`T`): cámbialo en mitad de la llamada y el equipo lo retoma. **Reacciones** (`R`), **interrumpir** y **mano levantada** en los escenarios de público.
- **Presentaciones**: el botón _Presentaciones_ (o pedir "preséntense") hace que cada personaje diga su nombre, el modelo con el que funciona y el rol que quiere.
- **Memoria del equipo** por escenario de reunión: al terminar, el modelo del acta anota quién es quién, quién se encarga de qué y lo decidido; la próxima reunión empieza sabiéndolo. Se puede revisar, añadir, borrar o vaciar desde la pantalla del escenario.
- Atajos: `?` muestra todos.

## Arquitectura

```
packages/
  contracts/  Fuente única de tipos (Zod). No depende de nadie.
  core/       Dominio puro (hexagonal): puertos + lógica. Solo depende de contracts.
  llm/        Adaptadores del puerto LlmPort (gateway real y simulado).
  scenarios/  Datos: el catálogo de escenarios y personajes.
apps/
  server/     Composición: SessionHub + router tRPC sobre Hono + SQLite (node:sqlite).
  client/     Expo Router. Solo importa *tipos* del servidor.
  desktop/    Tauri v2: ventana nativa que lanza el ejecutable del servidor.
```

Las fronteras entre capas las verifica `dependency-cruiser` (`.dependency-cruiser.cjs`) en cada `pnpm check`.

## Ejecutar

Requisitos: Node 24 (`.nvmrc`) y pnpm 12.

```bash
pnpm install
pnpm --filter @sim/server dev     # API en http://localhost:8787
pnpm --filter @sim/client web     # app web en http://localhost:8081
```

Sin claves, el servidor usa un **LLM simulado** (modo demo) para probar todo el flujo sin red. El proveedor y la clave se configuran desde **Configuración** en la app (OpenRouter, Groq, NVIDIA NIM, Mistral, Google Gemini, OmniRoute o cualquier API compatible con OpenAI); se guardan en `apps/server/data/sim.db`.
En Android/iOS: `pnpm --filter @sim/client start` y abrir con Expo Go (el micrófono abierto requiere un development build).

### Empaquetar

```bash
pnpm build:exe                      # ejecutable portable → apps/server/dist/release/
pnpm --filter @sim/desktop build    # app de escritorio (requiere Rust) → apps/desktop/src-tauri/target/release/bundle/
```

Un tag `vX.Y.Z` lanza el workflow de release para los tres sistemas.

### Modelos reales gratis con OmniRoute (opcional)

1. `docker compose -f infra/docker-compose.yml up -d` y abrir el panel de OmniRoute (http://localhost:20128).
2. Añadir las claves gratuitas de los proveedores (OpenRouter `:free`, Groq, NVIDIA NIM, Mistral…).
3. Crear los combos `persona-fast` (director) y `persona-reasoning` (informes) y una API key.
4. Elegir **OmniRoute** en Configuración y pegar la API key (o ponerla en `apps/server/.env` como `OMNIROUTE_API_KEY`).

## Desarrollo

```bash
pnpm check      # typecheck + lint (Biome) + tests (Vitest) + reglas de capas
pnpm test       # solo tests
pnpm lint:fix   # formatear y corregir
```

`git push` ejecuta `pnpm check` (hook `.githooks/pre-push`). Flujo de ramas: `feature/*` → PR a `develop` (rama por defecto) → `main` cuando el prototipo esté terminado.
