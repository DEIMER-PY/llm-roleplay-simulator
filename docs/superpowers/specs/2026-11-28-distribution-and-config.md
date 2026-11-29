# Distribución, configuración y capa gráfica

Fecha: 2026-11-28 · Estado: implementado (salvo lo marcado como *futuro*)

Complementa a [`2026-11-28-llm-roleplay-simulator-design.md`](2026-11-28-llm-roleplay-simulator-design.md). La guía de usuario está en [`docs/INSTALL.md`](../../INSTALL.md).

## 1. Objetivos y restricciones

- **Costo cero** para quien publica y para quien usa: nada de servidores alojados, firmas pagadas ni servicios con cuota.
- **Cada persona trae su clave**: la app no incluye credenciales; se configuran desde la interfaz.
- **Un solo servidor**: el mismo código corre en desarrollo, como ejecutable portable y dentro de la app de escritorio. Sin duplicar lógica.
- **Windows, macOS y Linux** desde una sola pipeline.

## 2. Arquitectura de distribución

```
apps/server/src/
  server.ts      startServer(config) — raíz de composición (store + runtime + hub + HTTP)
  main.ts        entrada de desarrollo: lee .env y llama a startServer
  standalone.ts  entrada empaquetada: datos por usuario, web junto al ejecutable, abre navegador
  paths.ts       userDataDir / openCommand por sistema (puro, con tests)
apps/server/scripts/build-exe.mjs   esbuild → blob SEA → postject → carpeta + zip/tar.gz
apps/desktop/                       Tauri v2: ventana nativa + el ejecutable como sidecar
.github/workflows/release.yml       matriz de 4 runners → draft de GitHub Release
```

### 2.1 Ejecutable portable (Node SEA)

[Single Executable Applications](https://nodejs.org/api/single-executable-applications.html) es la vía oficial de Node para un único binario:

1. **esbuild** empaqueta `standalone.ts` y sus dependencias en un CommonJS (SEA exige CJS, por eso la entrada no usa `await` de nivel superior).
2. `node --experimental-sea-config` genera el blob.
3. **postject** lo inyecta en una copia del binario de Node (`--macho-segment-name NODE_SEA` y firma ad-hoc en macOS).

`node:sqlite` viene dentro de Node 24, así que no hay módulos nativos que empaquetar. Resultado: ~35 MB comprimidos por plataforma.

Tras `expo export`, `apps/client/scripts/flatten-assets.mjs` mueve los assets de `assets/__node_modules/.pnpm/…` (rutas de ~225 caracteres) a `assets/m/<nombre>.<hash>.<ext>` y reescribe sus URLs. Sin esto WiX/NSIS fallan por el límite de 260 caracteres de Windows y descomprimir en carpetas profundas también. La web exportada (`expo export -p web`) va en `web/` al lado y la sirve el mismo servidor; el cliente usa `window.location.origin` en producción, así que no hay CORS ni URLs configurables.

Se descartaron `pkg` (abandonado) y `bun build --compile` (otro runtime, sin `node:sqlite`).

### 2.2 Escritorio (Tauri v2)

Tauri usa el webview del sistema (instaladores de pocos MB frente a ~100 MB de Electron) y genera `.msi`/NSIS, `.dmg`/`.app`, `.deb`/`.rpm`/AppImage. El shell en Rust (`src-tauri/src/main.rs`):

1. reserva un puerto libre en `127.0.0.1`;
2. lanza el **mismo ejecutable SEA** como [sidecar](https://v2.tauri.app/develop/sidecar/) (`binaries/sim-server-<target-triple>`), con `WEB_DIR` apuntando a los recursos empaquetados y `SIM_NO_OPEN=1`;
3. muestra una pantalla de carga hasta que el puerto responde y entonces navega a él;
4. mata el proceso al salir.

El sidecar se lanza con `std::process::Command` (sin `tauri-plugin-shell` ni permisos IPC): la ventana no expone ninguna API nativa al contenido web.

### 2.3 Datos y configuración

- Un único `sim.db` (SQLite, WAL) por usuario en la carpeta estándar del sistema (`paths.ts`). Portable y escritorio comparten historial y ajustes.
- Tablas: `sessions` (resumen + transcripción + acta), `events` (log reproducible por `seq`), `settings` (clave/valor validado con Zod).
- Al arrancar, las llamadas que quedaron abiertas se cierran como *interrumpidas*.
- `LlmRuntime` cambia de proveedor en caliente: los ajustes guardados reemplazan al adaptador sin reiniciar.

### 2.4 Proveedores y alias

Todos los proveedores hablan la API compatible con OpenAI; los *presets* solo rellenan la URL y el enlace para pedir clave (`packages/contracts/src/providers.ts`). Los escenarios piden modelos por nombre lógico (`persona-fast`, `persona-reasoning`) o ID concreto; `withAliases` traduce al ID del proveedor elegido. **Probar conexión** llama a `GET /models` y alimenta las sugerencias.

### 2.5 Seguridad

- La clave solo vive en el servidor local: la API devuelve `hasKey` y `keyHint` (últimos 4 caracteres), nunca el valor.
- El servidor escucha en `127.0.0.1` por defecto. `HOST=0.0.0.0` es opcional y está documentado como "solo redes de confianza".
- Las URLs base se validan como `http(s)`; los errores del proveedor se devuelven como `BAD_REQUEST` sin filtrar cabeceras.
- La clave está en texto plano dentro de `sim.db` (ver §5).

### 2.6 Releases

`release.yml` se dispara con un tag `v*`: `pnpm check` → web → SEA + sidecar → `tauri-action` (instaladores) → `gh release upload` (portables). Todo queda en un **draft** que se publica a mano.

> GitHub Actions es gratis e ilimitado en repositorios **públicos**. En un repo privado consume minutos de la cuenta (macOS cuenta ×10). Si los minutos se agotan, `pnpm build:exe` y `pnpm --filter @sim/desktop build` funcionan en local en cada sistema.

## 3. Capa gráfica: investigación de librerías

Contexto: Expo SDK 58 (React Native 0.88, React 19.3, nueva arquitectura obligatoria), una base de código para web, Android e iOS, y la web empaquetada en escritorio.

| Necesidad                     | Opción                                                                                  | Veredicto |
| ----------------------------- | --------------------------------------------------------------------------------------- | --------- |
| Estilos                       | `StyleSheet` + tokens propios (`src/ui/theme.ts`)                                       | **Actual.** Cero dependencias, tipado, tema claro/oscuro. |
|                               | [NativeWind](https://www.nativewind.dev) v4/5 · [Uniwind](https://uniwind.dev)           | Buena opción si el equipo prefiere clases Tailwind. Migrable por pantalla. |
|                               | [Tamagui](https://tamagui.dev)                                                          | Potente pero añade compilador y configuración pesada: no compensa aquí. |
| Componentes                   | [React Native Reusables](https://reactnativereusables.com) (estilo shadcn, sobre NativeWind) · [gluestack-ui](https://gluestack.io) | Útiles para formularios y diálogos; se copian al repo, no se atan a una versión. Candidatos si crece la pantalla de Configuración. |
| Animación                     | RN `Animated` (actual) · [Reanimated 4](https://docs.swmansion.com/react-native-reanimated/) | Reanimated 4.x es la pareja de SDK 58 y aporta animaciones CSS-like en el hilo de UI. Recomendado para la siguiente iteración del escenario (respiración de asientos, rayo del benchmark). |
| Gráficos 2D / efectos         | [`@shopify/react-native-skia`](https://shopify.github.io/react-native-skia/)            | Para el "escenario" (luz, partículas, ondas de voz) cuando haga falta más que vistas. Funciona en web vía CanvasKit (+~3 MB). |
| Vectores e iconos             | `react-native-svg` (incluido en Expo) · `@expo/vector-icons` (Ionicons, actual)          | Suficiente. |
| Desenfoque / degradados       | `expo-blur` · `expo-linear-gradient`                                                    | Baratos y nativos; útiles para paneles flotantes sobre el escenario. |
| Microinteracciones            | [Lottie](https://github.com/lottie-react-native/lottie-react-native) · [Moti](https://moti.fyi) | Lottie para ilustraciones animadas puntuales; Moti es una capa sobre Reanimated: con Reanimated 4 (animaciones tipo CSS) ya no aporta tanto. |
| Tipografía                    | `@expo-google-fonts` (Bricolage Grotesque + Atkinson Hyperlegible, actual)               | Atkinson prioriza legibilidad, clave en subtítulos en vivo. |

**Decisión.** Mantener `StyleSheet` + tokens + `Animated` en este prototipo (ya cubre la sala de llamada, el escenario con asientos, subtítulos y el marcador) y sumar, por orden de impacto:

1. **Reanimated 4** para animaciones del escenario en el hilo de UI (*futuro*).
2. **Skia** solo para el escenario si se quieren efectos de luz y ondas de audio reales (*futuro*).
3. **NativeWind + Reusables** si la app crece en formularios (*opcional*).

Cada paso es aislado: los componentes de `src/call/` consumen tokens de `theme.ts`, así que cambiar el motor de estilos o animación no toca la lógica (`seats.ts`, `reducer.ts`).

## 4. Validación realizada

- `pnpm check` (tipos, Biome, Vitest, reglas de capas) en verde.
- Ejecutable Windows x64 generado y probado: `/health`, la web en `/`, enlaces profundos (`/settings`) y tRPC desde el mismo origen; `sim.db` creado en la carpeta indicada.
- App de escritorio Windows compilada con Tauri: instaladores `.msi` (36,5 MB) y NSIS `-setup.exe` (24,7 MB). Probado el binario: lanza el sidecar en un puerto libre, sirve web y API, y al cerrar la ventana el sidecar también termina.
- Web empaquetada verificada en navegador: fuentes, iconos y sala cargan desde `assets/m/` sin errores de consola.
- Interfaz verificada con Playwright: sala, escenario, subtítulos, marcador, grabaciones desde SQLite, y prueba de conexión real con OpenRouter.
- **Sin verificar en máquina real**: binarios de macOS y Linux (los genera la matriz de CI) y el workflow de release completo.

## 5. Mejoras futuras

- **Llavero del sistema** para la clave (Windows Credential Manager / Keychain / Secret Service) en lugar de `sim.db`.
- **Firma de código**: SignPath (gratis para open source) en Windows; notarización de Apple requiere cuenta de pago.
- **Auto-actualización** con `tauri-plugin-updater` y los artefactos del release.
- **Móvil**: builds de Android/iOS con EAS (plan gratuito con cola) apuntando a un servidor en la red local.
- **Exportar/importar** grabaciones (JSON) y el acta en Markdown/PDF.
- **Límite de uso por proveedor** visible en el marcador (cabeceras `x-ratelimit-*`).
