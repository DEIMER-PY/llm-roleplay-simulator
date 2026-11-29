import { join } from "node:path";

export const APP_DIR_NAME = "llm-roleplay-simulator";

/**
 * Per-user data folder following each OS's convention, so the history and the saved API
 * key live with the user, not next to the executable:
 *   Windows  %APPDATA%\llm-roleplay-simulator
 *   macOS    ~/Library/Application Support/llm-roleplay-simulator
 *   Linux    $XDG_DATA_HOME/llm-roleplay-simulator (default ~/.local/share/…)
 */
export function userDataDir(
  platform: NodeJS.Platform,
  env: Record<string, string | undefined>,
  home: string,
): string {
  if (platform === "win32")
    return join(env.APPDATA ?? join(home, "AppData", "Roaming"), APP_DIR_NAME);
  if (platform === "darwin") return join(home, "Library", "Application Support", APP_DIR_NAME);
  return join(env.XDG_DATA_HOME || join(home, ".local", "share"), APP_DIR_NAME);
}

/** Command that opens a URL in the default browser on each OS. */
export function openCommand(platform: NodeJS.Platform, url: string): [string, string[]] {
  if (platform === "win32") return ["cmd", ["/c", "start", "", url]];
  if (platform === "darwin") return ["open", [url]];
  return ["xdg-open", [url]];
}
