import { Platform } from "react-native";

/**
 * Slim overlay-style scrollbars on the web, instead of the browser's chunky native ones:
 * a faint pill on a transparent track that firms up on hover. Neutral grey, so it suits
 * light and dark themes alike. Chromium ignores the ::-webkit rules once the standard
 * properties are set (and then draws arrow buttons), so those apply only elsewhere. Native platforms already draw their own thin indicators.
 */
const CSS = `
@supports not selector(::-webkit-scrollbar) {
  * { scrollbar-width: thin; scrollbar-color: rgba(127, 127, 140, 0.28) transparent; }
  *:hover { scrollbar-color: rgba(127, 127, 140, 0.5) transparent; }
}
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background: transparent; }
::-webkit-scrollbar-button { display: none; width: 0; height: 0; }
::-webkit-scrollbar-thumb {
  background: rgba(127, 127, 140, 0.28);
  border-radius: 999px;
  border: 2px solid transparent;
  background-clip: padding-box;
}
::-webkit-scrollbar-thumb:hover { background-color: rgba(127, 127, 140, 0.55); }
`;

export function installScrollbars(): void {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  if (document.getElementById("sim-scrollbars")) return;
  const style = document.createElement("style");
  style.id = "sim-scrollbars";
  style.textContent = CSS;
  document.head.appendChild(style);
}
