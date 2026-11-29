# Llamada en vivo, agenda dinámica y avatares expresivos

Fecha: 2026-11-29 · Estado: propuesta para aprobación

## 1. Intención

Que una sesión se sienta como una **reunión real tipo Zoom** y no como un chat por turnos:

- poder abrir o redirigir la reunión con un tema propio ("muchachos, hoy hablaremos de…");
- hablar de forma fluida, interrumpir y que te interrumpan;
- ver a cada personaje como un **avatar con expresiones** que reacciona a lo que pasa;
- una interfaz de primer nivel.

Todo **sin costo**: nada de servicios de pago, avatares con licencia comercial ni APIs de voz de pago.

### Por qué

El usuario quiere realismo: practicar entrevistas, debates e idiomas en un ambiente que se parezca a una llamada de verdad, con personajes que se expresan según su personalidad.

### No-objetivos

- Video real o deepfakes.
- Avatares 3D o tipo VTuber: se descartaron por peso y rendimiento en móvil.
- Voz neuronal de pago o clonada.
- Llamadas multiusuario entre humanos.

### Anti-objetivos (sería un fracaso aunque "funcione")

- La IA se interrumpe a sí misma porque el micrófono capta su propia voz.
- Las voces se solapan o la voz va minutos por detrás del texto.
- Los avatares parecen clip-art genérico o se mueven todos igual.
- Cambiar de tema reinicia la llamada o pierde el historial.

## 2. Estado actual (lo que cambia)

| Pieza | Hoy | Problema |
|---|---|---|
| Turnos | El director cede la palabra; el usuario solo habla en `awaiting_user` | No se puede interrumpir |
| Voz | `useVoiceOut` lee cada turno al terminar; el servidor sigue generando | La voz se desfasa del texto |
| Micrófono | Dictado de una frase, botón manual | No hay micro abierto |
| Tema | `scenario.premise` fijo | No hay agenda |
| Personajes | Rasgos de tono, postura y muletillas | Sin emoción; nada que mostrar en un avatar |
| Asientos | Inicial en un círculo de color | Poco representativo |

## 3. Enfoques considerados

**Avatares**

- **A. SVG propio con expresiones** — **elegido** por el usuario ("lo más representativo y dinámico, sin costo").
- B. DiceBear: expresiones limitadas y algunos estilos con atribución.
- C. 3D/VTuber: varios MB de peso y mal rendimiento en móvil.

**Fluidez de la llamada**

- **A. Ritmo marcado por el cliente** — **elegido**. El servidor espera el *ack* "terminé de decirlo" del cliente (con un tiempo máximo) antes del siguiente turno. La interrupción cancela la generación en curso.
- B. Estimar en el servidor cuánto dura cada frase: se desincroniza.
- C. Audio full-duplex por WebRTC con STT/TTS en el servidor: requiere modelos o servicios de voz y rompe el costo cero.

## 4. Diseño

### 4.1 Agenda en vivo

- **Contrato.**
  - Nuevo evento `topic.changed { topic, by: "user" }`.
  - `SessionState` añade `topic?: string`.
  - Al crear, `session.create` acepta un `topic` opcional.
- **Motor.**
  - `engine.setTopic(text)` guarda el tema y emite el evento.
  - Si una IA está hablando, el cambio se aplica desde el siguiente turno; no se corta a nadie.
- **Prompts.**
  - Tanto `composePrompt` como el prompt del director incluyen `Tema de hoy: …` justo después de la premisa.
  - Regla nueva para los personajes: si el usuario propone o redirige el tema, adóptalo con naturalidad.
  - El director da la palabra primero al personaje que hace de anfitrión (el primero del elenco) para que "abra" el nuevo tema.
- **Router.** `session.setTopic({ sessionId, topic })`, con un máximo de 280 caracteres.
- **UI.**
  - Pastilla **Agenda** fija arriba del escenario, editable. También se cambia con la tecla `T`.
  - En el lobby, un campo "¿De qué hablamos hoy?" (opcional).
  - En el hilo aparece como un separador: "Nuevo tema: …".
- **Sala libre.**
  - Escenario nuevo `open-meeting` (kind `meeting`, informe `minutes` = acta con acuerdos y pendientes).
  - Cuatro personajes de perfiles opuestos: facilitadora, escéptico, entusiasta y analista.
  - El tema lo pone el usuario y es obligatorio en esta sala.
  - La barra lateral muestra un grupo **Reuniones**.

### 4.2 Personalidad y emociones

- **Estado de ánimo por turno.**
  - El personaje empieza su respuesta con una etiqueta `[[mood:<id>]]`.
  - `<id>` es uno de: `neutral`, `happy`, `amused`, `thinking`, `skeptical`, `surprised`, `concerned`, `annoyed`.
  - Un parser de streaming en `core` retira la etiqueta del texto y emite `turn.mood { turnId, mood }`.
  - Si no llega etiqueta en los primeros 40 caracteres, se asume `neutral` y el texto sigue intacto.
- **`Turn` añade `mood?`**, que se guarda en SQLite junto con el resto del turno.
- **Prompt más vivo.**
  - Nombra a quien te dirijas.
  - Reacciona a la idea concreta que dijo esa persona.
  - No repitas lo que ya se dijo.
  - Usa tus muletillas con moderación.
  - Máximo unas 3 frases salvo que tu verbosidad diga otra cosa.
- **Persona añade `avatar?` opcional.**
  - Campos: `skin`, `hair` (estilo), `hairColor`, `accessory` (gafas, barba, aretes, ninguno), `shirt` (por defecto, el color del personaje).
  - Sin ese campo, los rasgos se derivan de forma estable del `id` con un hash, para que dos personajes no se parezcan.
- **El LLM simulado** también emite etiquetas de ánimo, para que el modo demo muestre las expresiones.

### 4.3 Avatar expresivo (cliente)

- **Dependencia:** `react-native-svg` (MIT, incluida en el SDK de Expo, sin costo).
- **Animación:** RN `Animated`, que ya se usa. Reanimated queda para después, según la spec anterior.
- **`Avatar.tsx`**
  - Es una función pura de `(rasgos, mood, speaking, listening)` que devuelve un SVG por capas: hombros/camisa, cuello, cara, pelo trasero, orejas, ojos, cejas, nariz, boca, pelo delantero y accesorio.
  - Las tablas de expresión (`expressions.ts`, puro y con tests) mapean cada mood a ángulo y altura de cejas, apertura de ojos y forma de boca.
- **Animaciones** (todas respetan "reducir movimiento"):
  - parpadeo aleatorio cada 2–6 s;
  - respiración (escala de hombros de ±1,5 %);
  - transición de expresión de 220 ms;
  - inclinación de cabeza hacia quien habla (los oyentes "miran" al orador según su posición en la mesa);
  - boca: mientras suena su voz (o, sin voz, mientras llega su texto) alterna aperturas con un ritmo pseudoaleatorio. No es lip-sync fonético: expo-speech no da visemas.
  - *pensando*: entre la decisión del director y el primer token, el elegido pone mood `thinking` y aparecen tres puntos sobre su cabeza.
- **Seat** reemplaza la inicial por el Avatar y conserva el anillo "al aire", el halo, la mano levantada y la placa con su nombre.

### 4.4 Llamada fluida

1. **La voz sigue al texto.**
   - `useVoiceOut` lee por frases a medida que llegan (divide por `.?!…` y salto de línea), así la voz arranca con la primera frase y no al terminar el turno.
   - Al acabar la última frase de un turno, el cliente envía `session.ack({ turnId })`.
2. **Ritmo.**
   - Con la voz activa, el hub espera el `ack` del último turno antes de pedir al director el siguiente.
   - Espera como máximo `min(30 s, 400 ms + palabras × 450 ms)`, para no colgarse si el cliente se cierra.
   - Sin voz, solo hay una pausa natural de 600 ms.
   - El cliente avisa si la voz está activa con `session.setPacing({ voice })`.
3. **Micro abierto.** Interruptor 🎙️ en la barra.
   - Mantiene el reconocimiento continuo (Web Speech en Chrome/Edge; en móvil, un development build). Cada frase final se envía como turno.
   - En navegadores sin reconocimiento, el interruptor no aparece y queda el texto.
4. **Interrumpir (barge-in).**
   - Si el usuario empieza a hablar (resultado parcial con al menos 2 palabras) o escribe y envía mientras una IA habla:
     - el cliente detiene la voz y llama a `session.interrupt`;
     - el motor aborta la generación en curso con `AbortController` y la señal del LLM;
     - guarda el turno truncado con `interrupted: true`, emite `turn.interrupted` y pasa a `awaiting_user`.
   - `submitUserTurn` deja de exigir `awaiting_user`: si hay un turno de IA en curso, interrumpe primero.
   - Los personajes ven en su historial "(interrumpido)" y pueden reaccionar ("déjame terminar…").
5. **Anti-eco.**
   - Mientras suena la voz de la IA, los parciales que coinciden en más del 60 % con las palabras de la frase que se está leyendo se ignoran.
   - Además hay **pulsar para hablar** (mantener `Espacio`) como modo fiable.
   - Se recomiendan auriculares la primera vez que se abre el micro.

### 4.5 Interfaz (nivel experto)

- **Vistas.** Se alterna con `V` y se recuerda por dispositivo.
  - **Mesa**: la vista actual, ahora con avatares.
  - **Orador**: el orador en grande con sus subtítulos y el resto en una fila de miniaturas, como el "speaker view" de Zoom.
  - **Galería**: una cuadrícula de mosaicos iguales.
- **Cabecera de llamada.**
  - Cronómetro en vivo, pastilla de agenda, indicador "en directo" o "grabación", y el modo de micro.
- **Reacciones.**
  - Botones 👍 👏 😂 🤔 que flotan sobre tu asiento.
  - Se envían como evento `user.reacted`. El siguiente orador las ve en su contexto ("el usuario reaccionó 👏").
- **Pensando y escribiendo.** Puntos sobre el avatar y estado en la placa.
- **Atajos:** `M` micro, `Espacio` pulsar para hablar, `T` tema, `V` vista, `R` reacciones y `Esc` cerrar paneles. También hay una ayuda con `?`.
- **Sonidos sutiles** (opcionales, desactivados por defecto): al entrar y al pedir palabra. Se generan con WebAudio, así que no hay archivos con licencia.
- **Accesibilidad.**
  - Etiquetas en cada avatar ("Valeria, escéptica, hablando").
  - Foco visible y contraste AA.
  - Los subtítulos siempre están disponibles.

### 4.6 Fuera de alcance (posible después)

- Lip-sync por visemas con voz neuronal local (Piper/Kokoro vía WASM).
- Reanimated 4 o Skia para efectos de luz.
- Avatares personalizables por el usuario desde un editor.

## 5. Cambios por paquete

| Paquete | Cambios |
|---|---|
| `contracts` | Mood, `avatar` en Persona, eventos `topic.changed` / `turn.mood` / `turn.interrupted` / `user.reacted`, `Turn.mood` / `interrupted`, kind `meeting`, report `minutes` |
| `core` | `MoodParser` (stream), `setTopic` / `interrupt` / `react` en el motor, `abort` en `pump`, prompts (tema, reglas de expresión, interrumpido) |
| `llm` | El mock emite moods y respeta el abort |
| `scenarios` | `open-meeting` (4 personajes con `avatar`), `avatar` explícito para los personajes actuales |
| `server` | Hub: ritmo con ack y timeout. Router: `setTopic`, `interrupt`, `ack`, `setPacing`, `react`. Store: sin cambios de esquema (los eventos y el JSON ya lo cubren) |
| `client` | `Avatar` + `expressions`, vistas Mesa/Orador/Galería, cabecera, agenda, reacciones, micro abierto + barge-in + anti-eco, voz por frases + ack, atajos |

## 6. Pruebas

- **Unitarias:**
  - `MoodParser` con la etiqueta partida entre chunks, sin etiqueta y con etiqueta tardía.
  - En el motor: `setTopic` dentro del prompt, `interrupt` (aborta y trunca), `submitUserTurn` durante un turno.
  - Ritmo del hub: espera el ack, aplica el timeout y no espera con la voz apagada.
  - `expressions` y el hash de rasgos.
  - Partición en frases y filtro anti-eco.
- **E2E (Playwright, modo demo):**
  - Cambiar el tema y ver el separador y el prompt.
  - Interrumpir escribiendo.
  - Ver expresiones distintas en los avatares.
  - Las tres vistas.
  - Reacciones.
  - Tamaño compacto.

## 7. Entregas (cada una se puede usar sola)

1. **Agenda + sala libre + emociones en el contrato y el motor** (el modo demo ya muestra moods en texto).
2. **Avatares expresivos + vistas + cabecera + reacciones.**
3. **Llamada fluida**: voz por frases, ack y ritmo, micro abierto, interrupción y anti-eco.

## 8. Decisiones tomadas por mí (revisables)

- Ocho estados de ánimo: los suficientes para leerse a simple vista sin volverse confusos.
- La etiqueta de mood va en el texto del modelo y no en una llamada JSON aparte, para no duplicar llamadas a modelos gratuitos con límite.
- RN `Animated` y no Reanimated: no hay que tocar la configuración de babel y es suficiente para SVG a 60 fps en web.
- El anfitrión de la sala libre es el primer personaje del elenco.
- Los sonidos van desactivados por defecto.
- Según el rol del usuario:
  - En escenarios donde el usuario es **público** (`audience`), hablar mientras una IA habla equivale a levantar la mano: no corta.
  - Como **observador**, el micro no aparece.
  - Solo el rol **participante** interrumpe de verdad.
- El tema activo también entra en el prompt del **acta final**, y cada cambio de tema aparece en ella como un hito.
- El *ack* lo acepta el hub desde cualquier cliente conectado a esa sesión (el primero que llegue). En las grabaciones el ritmo no aplica.

## 9. Ampliación (2026-11-29): equipo de proyecto, presentaciones y memoria

Pedido del usuario: abrir la reunión ("muy buenos días, cada uno se va a presentar y vamos a definir roles"), que cada modelo diga su nombre y **qué modelo usa**, que eso **quede en memoria** para las siguientes reuniones de ese escenario, y un escenario de trabajo donde el usuario orquesta y los modelos toman roles (backend, frontend, base de datos, QA, validador, DevOps, IA que valida rúbricas y viabilidad) según sus fuertes o su preferencia.

- **Escenario `project-team`**
  - Kind `meeting`, acta `minutes`, `topicRequired` (el proyecto) y el usuario como participante (orquestador).
  - Siete personajes: Bruno (backend), Fernanda (frontend), Diego (datos), Valentina (QA), Renata (revisora de calidad), Omar (DevOps) y Ada (IA/rúbricas).
  - Cada uno trae fuertes y un rol *preferido*, pero puede proponer otro.
  - El elenco máximo sube de 6 a 8.
- **Ronda de presentaciones**
  - `engine.startRound("intro")` encola a todo el elenco en orden, con el nuevo intent `introduce`: "Preséntate: tu nombre, el modelo con el que funcionas, tus fortalezas y el rol que te gustaría asumir."
  - Se dispara con un botón **Presentaciones** o si el usuario escribe o dice "preséntense / preséntate / introduce yourselves".
  - Mientras la ronda dura, el director no interviene; se puede interrumpir como cualquier turno.
- **Modelo real en el prompt**
  - El motor recibe `modelLabel(ref) → string`. El hub lo resuelve con los alias de Configuración, así el personaje puede decir "funciono con llama-3.3-70b".
  - Solo se muestra en la ronda de presentaciones y en el escenario benchmark.
- **Memoria del equipo** (por escenario)
  - Nueva tabla `memory (id, scenario_id, kind, text, created_at)` con `kind` = `member | role | decision | fact`.
  - Al terminar una sesión con turnos, el modelo del acta extrae hasta 12 notas en JSON (`[{kind,text}]`), que se guardan sin duplicados.
  - El modo demo extrae notas deterministas de las presentaciones.
  - Las notas (máximo 30, las más recientes) entran en el prompt de los personajes y del director como "Memoria del equipo (reuniones anteriores)".
  - Router: `memory.list({scenarioId})`, `memory.add`, `memory.remove`, `memory.clear`.
  - UI: panel **Memoria** en el lobby del escenario, para ver, añadir, borrar y vaciar notas.
- **Proveedor Google Gemini** (AI Studio, plan gratuito)
  - Preset con la URL compatible con OpenAI `https://generativelanguage.googleapis.com/v1beta/openai`.
  - Las claves se obtienen en `https://aistudio.google.com/apikey`.

Decisiones mías:
- La memoria es por escenario, no por "proyecto con nombre". Si hace falta, se añade después como una etiqueta.
- La extracción usa el modelo del acta para no añadir otra configuración.
- Una nota duplicada (mismo texto normalizado) no se guarda dos veces.
