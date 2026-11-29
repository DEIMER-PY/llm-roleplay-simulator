import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { loadConfig } from "./config.ts";
import { openCommand, userDataDir } from "./paths.ts";
import { closeOnSignals, startServer } from "./server.ts";

/**
 * Entry of the packaged builds (single executable and desktop sidecar). Same server as in
 * development, with defaults for an installed app: data in the user's folder, the web app
 * from the "web" folder next to the executable, and the browser opened on start.
 *
 * Environment overrides: PORT, HOST, SIM_DATA_DIR, WEB_DIR, SIM_NO_OPEN=1 (desktop shell).
 */
const env = process.env;
const dataDir = env.SIM_DATA_DIR || userDataDir(process.platform, env, homedir());
const besideExe = join(dirname(process.execPath), "web");

const config = loadConfig({
  ...env,
  DATABASE_PATH: env.DATABASE_PATH || join(dataDir, "sim.db"),
  WEB_DIR: env.WEB_DIR || (existsSync(besideExe) ? besideExe : undefined),
});

// No top-level await: this file is bundled to CommonJS for Node's single-executable format.
startServer(config).then(
  (server) => {
    closeOnSignals(server);
    if (env.SIM_NO_OPEN !== "1" && config.webDir) {
      const [cmd, args] = openCommand(process.platform, server.url);
      spawn(cmd, args, { stdio: "ignore", detached: true }).unref();
    }
  },
  (err: unknown) => {
    const code = (err as NodeJS.ErrnoException).code;
    console.error(
      code === "EADDRINUSE"
        ? `[server] port ${config.port} is busy. Close the other copy or start with PORT=<free port>.`
        : `[server] could not start: ${String(err)}`,
    );
    process.exit(1);
  },
);
