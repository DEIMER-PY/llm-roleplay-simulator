# Instalar y configurar

LLM Roleplay Simulator no cuesta nada: tú eliges un proveedor de modelos con plan gratuito y pegas tu propia clave. La clave se queda en tu equipo.

## 1. Descargar

En la página **Releases** del repositorio, abre la última versión y elige un formato:

| Sistema               | App de escritorio (recomendada)            | Portable (se abre en el navegador)                 |
| --------------------- | ------------------------------------------ | -------------------------------------------------- |
| Windows 10/11         | `…_x64-setup.exe` o `…_x64_en-US.msi`      | `llm-roleplay-simulator-windows-x64.zip`           |
| macOS (Apple Silicon) | `…_aarch64.dmg`                            | `llm-roleplay-simulator-macos-arm64.tar.gz`        |
| macOS (Intel)         | `…_x64.dmg`                                | `llm-roleplay-simulator-macos-x64.tar.gz`          |
| Linux                 | `…_amd64.AppImage`, `.deb` o `.rpm`        | `llm-roleplay-simulator-linux-x64.tar.gz`          |

- **Escritorio**: una ventana propia; el servidor arranca y se cierra con ella.
- **Portable**: no instala nada. Ejecutas el archivo y la app se abre en tu navegador. También sirve para usarla desde el móvil en tu wifi (ver [Opciones](#5-opciones-avanzadas)).

Ambas versiones comparten el historial y la configuración.

## 2. Instalar

Las compilaciones todavía no tienen firma de código (cuesta dinero), así que el sistema avisa la primera vez.

### Windows

1. Ejecuta el instalador `.exe` o `.msi`. Si aparece **"Windows protegió tu PC"** (SmartScreen), pulsa **Más información → Ejecutar de todas formas**.
2. Portable: descomprime el `.zip` y abre `llm-roleplay-simulator.exe`. Si el firewall pregunta, basta con **redes privadas**: la app solo escucha en tu equipo.

### macOS

1. Abre el `.dmg` y arrastra la app a **Aplicaciones**.
2. La primera vez, macOS dirá que no puede verificar al desarrollador. Abre **Ajustes del Sistema → Privacidad y seguridad** y pulsa **Abrir igualmente**. (Alternativa en Terminal: `xattr -dr com.apple.quarantine "/Applications/LLM Roleplay Simulator.app"`.)
3. Portable:
   ```bash
   tar -xzf llm-roleplay-simulator-macos-arm64.tar.gz
   cd llm-roleplay-simulator-macos-arm64
   xattr -d com.apple.quarantine llm-roleplay-simulator   # solo la primera vez
   ./llm-roleplay-simulator
   ```

### Linux

- **AppImage**: `chmod +x LLM*.AppImage && ./LLM*.AppImage`
- **Debian/Ubuntu**: `sudo apt install ./llm-roleplay-simulator_*_amd64.deb`
- **Fedora**: `sudo dnf install ./llm-roleplay-simulator-*.x86_64.rpm`
- **Portable**:
  ```bash
  tar -xzf llm-roleplay-simulator-linux-x64.tar.gz
  ./llm-roleplay-simulator-linux-x64/llm-roleplay-simulator
  ```

## 3. Configurar tu proveedor (una vez)

Sin clave, la app arranca en **modo demo**: respuestas de ejemplo para probar el flujo completo. Para modelos reales:

1. Abre **Configuración** en la barra lateral.
2. Elige un **Proveedor** y pulsa **Conseguir una clave gratis**:

   | Proveedor  | Dónde se crea la clave                 | Notas del plan gratuito                                 |
   | ---------- | -------------------------------------- | ------------------------------------------------------- |
   | OpenRouter | https://openrouter.ai/keys             | Modelos con sufijo `:free`; el más variado.             |
   | Groq       | https://console.groq.com/keys          | Muy rápido; ideal para el director.                     |
   | NVIDIA NIM | https://build.nvidia.com               | Créditos gratuitos al registrarte.                      |
   | Mistral    | https://console.mistral.ai/api-keys    | Plan "Experiment" gratuito.                             |
   | Gemini     | https://aistudio.google.com/apikey     | Plan gratuito de Google AI Studio (con límite diario).  |
   | OmniRoute  | tu panel local (http://localhost:20128)| Une varias claves gratis y reparte la carga (avanzado). |
   | Custom     | —                                      | Cualquier API compatible con OpenAI (p. ej. Ollama).    |

3. Pega la clave en **Clave de API** y pulsa **Probar conexión**. Debe decir *"Conexión correcta: N modelos disponibles"*.
4. En **Modelos**, asigna un modelo real a cada nombre que usan los escenarios. Al escribir, la app sugiere IDs de tu proveedor:
   - **Director (elige quién habla)** → `persona-fast`: un modelo rápido y barato.
   - **Acta final** → `persona-reasoning`: el más capaz que tengas.
   - Los modelos del benchmark (`google/gemma-…`, `openai/gpt-oss-…`, `nvidia/nemotron-…`): déjalos vacíos si tu proveedor ya los llama así (OpenRouter), o elige equivalentes.
5. Pulsa **Guardar**. Se aplica desde la próxima llamada; no hace falta reiniciar.

Ejemplo con Groq: director `llama-3.1-8b-instant`, acta `llama-3.3-70b-versatile`. Con Gemini: director `gemini-2.5-flash-lite`, acta `gemini-2.5-flash`. Los IDs cambian con el tiempo; usa los que sugiera la app tras probar la conexión.

> **¿Sirve mi suscripción de Claude, ChatGPT o Gemini (el plan de la web)?** No. Esos planes son para usar el chat de cada empresa, no dan una clave de API y no se pueden conectar a otras apps. Lo que sí es gratis es crear una clave en los proveedores de la tabla.

## 4. Dónde se guardan tus datos

Historial de llamadas, memoria de los equipos y configuración (incluida la clave) en un archivo SQLite `sim.db`:

| Sistema | Carpeta                                                     |
| ------- | ----------------------------------------------------------- |
| Windows | `%APPDATA%\llm-roleplay-simulator`                          |
| macOS   | `~/Library/Application Support/llm-roleplay-simulator`      |
| Linux   | `$XDG_DATA_HOME/llm-roleplay-simulator` (por defecto `~/.local/share/…`) |

- Copia de seguridad: copia esa carpeta con la app cerrada.
- Empezar de cero: borra la carpeta.
- La clave **nunca** se envía a la interfaz: la pantalla solo muestra sus últimos caracteres. Sí está en texto plano dentro de `sim.db`, así que protege esa carpeta como cualquier otro archivo personal.

## 5. Opciones avanzadas

La versión portable acepta variables de entorno:

| Variable       | Por defecto      | Para qué                                                       |
| -------------- | ---------------- | -------------------------------------------------------------- |
| `PORT`         | `8787`           | Puerto local. Cámbialo si dice que está ocupado.               |
| `HOST`         | `127.0.0.1`      | `0.0.0.0` para abrirla desde el móvil en tu wifi (sin contraseña: solo en redes de confianza). |
| `SIM_DATA_DIR` | carpeta de arriba | Guardar los datos en otro sitio (p. ej. un USB).              |
| `SIM_NO_OPEN`  | —                | `1` para no abrir el navegador al arrancar.                    |

```bash
PORT=9000 ./llm-roleplay-simulator          # macOS / Linux
```
```powershell
$env:PORT=9000; .\llm-roleplay-simulator.exe  # Windows PowerShell
```

## 6. Problemas frecuentes

- **"port 8787 is busy"**: ya hay otra copia abierta. Ciérrala o usa `PORT=<otro>`.
- **"Probar conexión" falla con 401**: la clave es incorrecta o caducó. Pégala de nuevo.
- **Con 404 o "model not found" durante una llamada**: falta asignar ese modelo en **Modelos**.
- **429 / límite de uso**: los planes gratuitos limitan peticiones por minuto. Espera o usa OmniRoute para repartir entre varias claves.
- **Linux sin ventana (escritorio)**: instala `libwebkit2gtk-4.1` o usa la versión portable.

## 7. Compilar desde el código

Requisitos: Node 24, pnpm 12 y (solo para escritorio) Rust estable y los [requisitos de Tauri](https://v2.tauri.app/start/prerequisites/) de tu sistema.

```bash
pnpm install
pnpm build:exe                        # portable → apps/server/dist/release/
pnpm --filter @sim/desktop build      # escritorio → apps/desktop/src-tauri/target/release/bundle/
```

Publicar una versión: crea y sube un tag `vX.Y.Z`. El workflow `.github/workflows/release.yml` compila Windows, macOS (Intel y Apple Silicon) y Linux y deja un *draft* en Releases para revisarlo y publicarlo.
