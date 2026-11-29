# LLM Roleplay Simulator — Documento de diseño

- **Fecha:** 2026-11-28
- **Autor:** DEIMER-PY (con Claude)
- **Estado:** borrador para aprobación
- **Repo:** `DEIMER-PY/llm-roleplay-simulator` (rama por defecto `develop`, features en `feature/*`)

## 1. Intención y porqué

Una app multiplataforma donde **varios LLM gratuitos** (NVIDIA Nemotron, DeepSeek, Qwen, GLM, Mistral, Kimi…) interpretan **personajes con personalidad propia** dentro de un **escenario** (entrevista, debate, inmersión de idiomas, incidente de producción). Un **director/orquestador** decide quién habla, de modo que la conversación sea dinámica y natural **sin que dos modelos se pisen**.

Para qué sirve:
1. **Practicar** entrevistas y conversación en **español o inglés** frente a un comité realista.
2. **Observar y comparar** modelos gratuitos en vivo (pieza de portafolio técnico / video).
3. **Probar T3 Code** como entorno de desarrollo remoto con un proyecto real y bien estructurado.

Requisito transversal del dueño: **buena arquitectura, cero código espagueti, cero redundancia entre módulos.**

## 2. Escenarios (todos son *datos*, no código)

Un único motor ejecuta todos los escenarios. Cada escenario es un archivo de definición validado con Zod; añadir uno nuevo **no requiere código**.

| # | Escenario | Rol del usuario | Elenco | Final |
|---|---|---|---|---|
| 1 | **Sala de consejo / panel de evaluación** (entrevista técnica o de negocio) | Candidato: responde | 3–4 entrevistadores con roles marcados (p. ej. Tech Lead exigente, Gerente de producto, RR. HH. empático, CFO escéptico) | Informe de evaluación por entrevistador + global |
| 2 | **Debate académico / conferencia interactiva** | Elige el tema (polémico o técnico, p. ej. *"¿Rust reemplazará a C en sistemas críticos?"*, *"Impacto de la regulación de la IA"*); observa o **levanta la mano** para intervenir | Moderador + 2–4 expertos con posturas opuestas | Resumen de posturas y conclusiones |
| 3 | **Inmersión de idiomas caótica** (situación social o laboral) | Participa o escucha; debe seguir el hilo | Varios personajes con registros, modismos y ritmos distintos (p. ej. colombiano coloquial, británico formal, mexicano rápido) | Glosario de modismos aparecidos + preguntas de comprensión |
| 4 | **LLM Benchmark en vivo / observatorio** (p. ej. resolver un incidente de producción en equipo) | Observador (puede inyectar "eventos" del incidente) | Cada personaje = un **modelo distinto** a comparar | Métricas por modelo + veredicto de un juez |

Idiomas soportados: **es** y **en** (UI y contenido). El idioma se elige por sesión; los personajes del escenario 3 pueden usar variantes regionales.

## 3. Objetivos, no-objetivos y anti-objetivos

**Objetivos (v1 / prototipo)**
- Los 4 escenarios jugables de punta a punta, con 1–2 definiciones de ejemplo cada uno.
- Respuestas en **streaming en tiempo real** (token a token) en web, Android e iOS.
- Turnos sin choques, con personalidades distinguibles.
- Funcionar **solo con planes gratuitos**.
- **Voz y texto** (petición del dueño, 2026-11-28): el usuario puede hablar o escribir; cada personaje puede oírse con su propia voz (ver §6.8).
- Modo benchmark con métricas: latencia, tiempo al primer token, tokens/s, tokens usados, errores/fallbacks, puntuación del juez.

**No-objetivos (v1)**
- Cuentas de usuario, multiusuario, pagos.
- App de escritorio empaquetada (ver §6.6: se deja preparado, no se publica en v1).
- Editor visual de escenarios (en v1 se editan como archivos).

**Anti-objetivos (fracaso aunque "funcione")**
- Una clase/SDK por proveedor de IA, o lógica de proveedores dentro del dominio.
- Claves de API dentro de la app cliente.
- Escenarios cableados en código (`if scenario === 'debate'`).
- Dos personajes generando a la vez en la misma sala, o el mismo personaje monopolizando la palabra.
- Gastar el cupo gratuito en llamadas que el usuario no ve.

## 4. Restricciones

- **Cupos gratuitos limitados** (aprox.: OpenRouter `:free` 20 RPM / 50 RPD; Groq 30 RPM / 1.000 RPD; NVIDIA NIM por modelo; GLM 1 petición concurrente). El diseño cuenta llamadas por turno (§5.3).
- **Máquina anfitriona actual:** Windows 11, Node 24.18 (compatible con OmniRoute: `>=24 <27`), pnpm 12, Docker instalado (el demonio debe estar arrancado para el gateway).
- **Ecosistema de OmniRoute muy activo** (lanzamientos casi diarios) → se fija versión exacta.
- **Costo cero (requisito del dueño).** Nada que requiera pago, ni servidores ni suscripciones:

| Pieza | Opción sin costo | Nota |
|---|---|---|
| Modelos | Planes gratuitos (OpenRouter `:free`, Groq, NVIDIA NIM, Mistral, Z AI) | Sin tarjeta, salvo que el proveedor la pida |
| Gateway | OmniRoute autoalojado en la máquina propia (Docker Desktop o `npm i -g omniroute`) | MIT, gratis |
| Server + BD | Node + SQLite en la máquina propia | Sin hosting |
| Acceso desde el móvil | Misma red local; fuera de casa, Tailscale (plan personal gratis) o Cloudflare Tunnel (gratis) | Sin abrir puertos |
| Web | Expo web local; publicación opcional en Cloudflare Pages / GitHub Pages (gratis) | Solo el frontend estático |
| Móvil | Expo Go / development build local | Publicar en tiendas (Apple 99 USD/año, Google 25 USD) queda **fuera** |
| Escritorio (fase 2) | Tauri, compilado localmente | Gratis |
| CI | GitHub Actions (minutos gratis del plan) | Jobs cortos |

Consecuencia: en v1 el "servidor" es el propio PC del dueño. El diseño se mantiene portable (Hono + SQLite → Postgres) por si más adelante aparece un hosting gratuito con contenedores.

## 5. Diseño del dominio

### 5.1 Conceptos

- **ScenarioDefinition** — tipo de escenario, objetivo, idioma(s), rol del usuario, elenco (lista de `PersonaDefinition`), reglas de turno, condición de fin, tipo de informe final.
- **PersonaDefinition** — nombre, rol, *rasgos* (tono, verbosidad, agresividad, registro/modismos, postura en el debate), *estilo de habla* (longitud objetivo, muletillas), **modelo o combo** asignado, color/avatar.
- **Session** — instancia en ejecución: escenario + idioma + transcripción + estado de la palabra (*floor*) + cola de manos levantadas + métricas.
- **Turn** — quién habla, a quién se dirige, intención (`pregunta`, `réplica`, `interrupción`, `cierre`…), texto, métricas de la llamada.

### 5.2 Control de turnos: "Director + Floor" (sin choques)

Problema: si cada modelo decide por su cuenta si habla, se pisan y se gasta cupo. Solución en dos capas:

1. **Floor (la palabra) — regla dura, determinista.** Por sesión existe un único "micrófono". Solo el portador genera; el motor serializa los turnos (cola por sesión). Imposible que dos personajes hablen a la vez.
2. **Director — decide el siguiente turno.** Tras cada turno, el director recibe la transcripción reciente + fichas resumidas del elenco y devuelve una **decisión estructurada** (JSON validado con Zod):
   ```ts
   { nextSpeaker: PersonaId | "user", addressing?: PersonaId | "user",
     intent: "ask" | "rebut" | "interrupt" | "follow_up" | "yield_to_user" | "close",
     reason: string }
   ```
   Restricciones que el motor **aplica por encima** del director (no se confía solo en el LLM):
   - Nadie habla dos veces seguidas salvo que se le haya preguntado directamente.
   - Límite de turnos sin intervención del usuario cuando el usuario es protagonista (escenario 1).
   - **Mano levantada** del usuario = prioridad: el turno en curso termina y el siguiente es del usuario (o el moderador le da la palabra).
   - "Interrupción" = el siguiente personaje recibe como contexto que interrumpe; el turno anterior **ya terminó** (la interrupción se simula en el texto, no cortando streams).
   - Equidad: penalización por exceso de turnos recientes de un mismo personaje.
3. **Director de respaldo sin LLM.** Si el director falla o se agota su cupo, una política determinista (round-robin con pesos + reglas anteriores) elige al siguiente. Mismo puerto, otra implementación.

### 5.3 Presupuesto de llamadas

Por turno: **1 llamada del director (pequeña, modelo rápido p. ej. Groq) + 1 del personaje (streaming)**. Las fichas de personalidad van en el *system prompt* de cada personaje; la memoria es la transcripción recortada (ventana + resumen periódico cuando crece). Límite configurable de turnos por sesión.

### 5.4 Personalidad

Un **PromptComposer** único construye los mensajes a partir de capas, sin duplicar plantillas por escenario:
`reglas globales del simulador` → `marco del escenario` → `ficha de la persona` → `idioma y registro` → `instrucción del turno (intención + a quién se dirige)` → `transcripción`.
La diversidad viene de los rasgos **y** de usar modelos distintos por personaje.

### 5.5 Modo benchmark

Mismo motor; diferencia solo de configuración: cada persona apunta a un **modelo concreto** (no a un combo con fallback, para que la comparación sea limpia) y se habilitan **métricas** y un **juez** (otra llamada LLM al final con rúbrica). Los resultados se guardan para comparar ejecuciones.

## 6. Arquitectura técnica

### 6.1 Enfoques considerados

| Enfoque | A favor | En contra | Decisión |
|---|---|---|---|
| **A. Monorepo TypeScript** (Expo + Hono + tRPC + OmniRoute) | Un lenguaje; tipos y validación compartidos de punta a punta; OmniRoute (TS) cubre el gateway | Ecosistema de agentes TS menor que el de Python | **Elegido** |
| B. Backend Python (FastAPI + LiteLLM + LangGraph) + app Expo/Flutter | LiteLLM/LangGraph maduros | Dos lenguajes → contratos duplicados o generados; OmniRoute ya cubre lo de LiteLLM | Descartado |
| C. Solo cliente llamando directo a los proveedores | Simple | Claves expuestas en la app | Descartado |

El dueño aprobó A con OmniRoute como gateway (conversación 2026-11-28).

### 6.2 Vista general

```
┌──────────────── apps/client (Expo) ────────────────┐
│ iOS · Android · Web  (escritorio: Tauri, fase 2)   │
└──────────────┬─────────────────────────────────────┘
               │ tRPC v11: queries/mutations HTTP
               │ + subscriptions sobre SSE (streaming)
┌──────────────▼──────────── apps/server (Hono) ─────┐
│ adaptadores de entrada: router tRPC                │
│ casos de uso ← packages/core (dominio puro)        │
│ adaptadores de salida: LLM (OpenAI-compatible),    │
│   repositorio (Drizzle + SQLite), reloj, event bus │
└──────────────┬─────────────────────────────────────┘
               │ HTTP OpenAI-compatible (1 clave)
┌──────────────▼──── OmniRoute (Docker, versión fija)┐
│ combos + fallback + cuotas: OpenRouter · Groq ·    │
│ NVIDIA NIM · Mistral · Z AI (GLM) …                │
└────────────────────────────────────────────────────┘
```

### 6.3 Estructura del monorepo (pnpm workspaces + Turborepo)

```
apps/
  client/          Expo (Expo Router). Solo UI + estado de vista. Sin lógica de dominio.
  server/          Hono + tRPC. Composición (inyección de dependencias) y adaptadores.
packages/
  core/            Dominio puro: entidades, Director, Floor, PromptComposer, casos de uso,
                   PUERTOS (interfaces). Cero dependencias de frameworks/IO.
  contracts/       Esquemas Zod compartidos (ScenarioDefinition, eventos de sesión, DTOs).
                   Fuente única de verdad de tipos para server y client.
  llm/             UN adaptador OpenAI-compatible (Vercel AI SDK) que implementa LlmPort:
                   stream de texto, salida estructurada, métricas por llamada.
  scenarios/       Definiciones de escenarios y personas (archivos validados con contracts).
  i18n/            Recursos es/en (i18next) compartidos por client y prompts.
  config/          tsconfig, Biome y presets compartidos.
infra/
  docker-compose.yml   OmniRoute (imagen fijada) + volumen de datos.
```

**Regla de dependencias** (verificada en CI con `dependency-cruiser`):
`client → contracts, i18n` · `server → core, llm, contracts, scenarios, i18n` · `core → contracts` · `llm → core (puertos), contracts`.
`core` nunca importa `llm`, `server` ni `client`. Nada importa de `apps/*`.

### 6.4 Arquitectura hexagonal (puertos y adaptadores)

Puertos en `core`: `LlmPort` (streamText, generateObject), `SessionRepository`, `BenchmarkRepository`, `EventPublisher`, `Clock`, `DirectorPolicy` (implementaciones: `LlmDirector`, `HeuristicDirector`).
Adaptadores en `llm` y `server`. Los tests de `core` usan *fakes* de los puertos → sin red, deterministas.

### 6.5 Streaming en tiempo real

- **tRPC v11 subscriptions sobre SSE** (`httpSubscriptionLink`), servidas por Hono. Un solo contrato tipado para todo; no hace falta un canal WebSocket aparte.
- La sesión emite **eventos de dominio** tipados (en `contracts`): `turn.started`, `turn.delta` (tokens), `turn.ended` (+ métricas), `director.decided`, `hand.raised`, `session.ended`, `report.ready`.
- El cliente reconstruye el estado de la sala a partir de los eventos (reducer puro) → web y móvil comparten la misma lógica de vista.
- **React Native no trae `EventSource`** → se añade un polyfill en el cliente móvil (p. ej. `event-source-polyfill` o `react-native-sse`), probado en Android/iOS.
- Reconexión: los eventos llevan secuencia; al reconectar el cliente pide desde la última recibida (`tracked()` de tRPC).

### 6.6 Plataformas

| Plataforma | v1 (prototipo) | Después |
|---|---|---|
| Web | Expo web (export estático) | Despliegue en hosting estático + server en VPS/contenedor |
| Android / iOS | Expo (Expo Go / development build) | EAS Build para tiendas |
| Escritorio | — | **Tauri v2** envolviendo el export web (ligero; mismo código) |

### 6.7 Stack y herramientas (validado)

| Área | Elección | Motivo |
|---|---|---|
| Lenguaje | TypeScript estricto | Un lenguaje de punta a punta |
| Monorepo | pnpm workspaces + Turborepo | Caché de builds, tareas por paquete |
| Cliente | Expo SDK actual + Expo Router + NativeWind | iOS/Android/Web con un código; estilos tipo Tailwind |
| Estado cliente | TanStack Query (vía tRPC) + Zustand mínimo | Servidor = fuente de verdad; poco estado local |
| Servidor | Hono (Node 24) + `@hono/trpc-server` | Ligero, rápido, portable (Node/Bun/edge) |
| API tipada | tRPC v11 + Zod | Contratos compartidos sin generación de código |
| LLM | Vercel AI SDK (`@ai-sdk/openai-compatible`) → OmniRoute | Streaming y salida estructurada con un solo adaptador |
| Gateway | OmniRoute (Docker, versión fija) | Muchos proveedores gratis, combos, fallback, cuotas |
| Persistencia | SQLite + Drizzle ORM | Cero infraestructura en prototipo; migrable a Postgres |
| i18n | i18next / react-i18next | UI y textos de prompts en es/en |
| Calidad | Biome (lint+format), Vitest, dependency-cruiser, Husky + lint-staged | Estilo único, tests, fronteras entre capas |
| CI | GitHub Actions: typecheck, lint, test, depcruise | Cada PR a `develop` |

### 6.8 Voz (costo cero)

- **Voz → texto:** reconocimiento del propio dispositivo/navegador (`expo-speech-recognition` en iOS/Android; Web Speech API en web). Gratis, sin servidor. Lo reconocido entra por el mismo `submitUserTurn(text)`: el núcleo no sabe si fue voz o teclado.
- **Texto → voz:** `expo-speech` (voces del sistema operativo; en web, `speechSynthesis`). Cada `PersonaDefinition` tiene un campo opcional `voice` (idioma/variante, tono, velocidad) para que cada personaje suene distinto.
- **Sin choques al hablar:** la reproducción es una **cola en el cliente** que sigue el orden de los eventos `turn.ended` (la palabra ya está serializada en el servidor). Levantar la mano o empezar a hablar corta la reproducción en curso.
- Es un adaptador del cliente (`apps/client/src/voice/`), detrás de una interfaz `SpeechIn` / `SpeechOut`; si más adelante se quiere una voz más natural (proveedor TTS gratuito), se cambia la implementación sin tocar el resto.
- Disponibilidad: el reconocimiento en el navegador depende del navegador (Chrome/Edge sí; Firefox no). En esos casos queda el texto.

### 6.9 Proveedores y claves

- El usuario crea cuentas y conecta en el **panel de OmniRoute**: **OpenRouter, Groq, NVIDIA NIM, Mistral**, opcional **Z AI (GLM)**.
- El server solo conoce `OMNIROUTE_BASE_URL` y `OMNIROUTE_API_KEY` (`.env`, nunca en git; `.env.example` sí).
- Las personas referencian **combos** de OmniRoute (p. ej. `persona-fast`, `persona-reasoning`) o, en benchmark, **IDs de modelo concretos**.

## 7. Calidad y forma de trabajo

- Ramas `feature/*` desde `develop`; PR a `develop`; `main` solo con el prototipo terminado.
- Conventional Commits.
- TDD en `core` (Director, Floor, PromptComposer, reducer de eventos).
- Sin duplicación: tipos solo en `contracts`; un adaptador LLM; un motor de escenarios; un composer de prompts.

## 8. Decisiones tomadas por Claude (revisables)

1. El usuario puede **participar u observar** según el escenario (tabla §2).
2. Director con salida estructurada + reglas deterministas + director heurístico de respaldo.
3. Interrupciones simuladas en el contenido, nunca cortando streams en paralelo.
4. tRPC v11 sobre SSE en vez de WebSockets.
5. SQLite + Drizzle para el prototipo.
6. Escritorio con Tauri en fase 2, no en v1.
7. Biome en lugar de ESLint + Prettier.
8. Escenario 3 entrega glosario de modismos y preguntas de comprensión; escenario 1 entrega informe de evaluación.

## 9. Lo que queda al constructor

- Elección concreta de modelos/combos por persona de ejemplo (según disponibilidad gratuita del día).
- Diseño visual detallado de la "sala" (disposición de avatares, indicador de quién tiene la palabra, botón de levantar la mano).
- Rúbricas exactas del juez y del informe de evaluación.
- Estrategia de resumen de transcripción (umbral de tokens).

## 10. Orden de construcción sugerido

1. Esqueleto del monorepo + calidad (Biome, Vitest, depcruise, CI) + `infra/docker-compose` de OmniRoute.
2. `contracts` + `core` (Floor, Director heurístico, PromptComposer) con tests.
3. Adaptador `llm` + server tRPC con una sesión mínima en streaming.
4. Cliente Expo: sala que reproduce eventos (web primero, luego móvil con polyfill SSE).
4b. Voz: entrada por voz y voces por personaje con cola de reproducción.
5. Director LLM + mano levantada + escenario 1.
6. Escenarios 2 y 3 (solo definiciones + informes).
7. Modo benchmark (métricas, juez, persistencia, vista comparativa).
