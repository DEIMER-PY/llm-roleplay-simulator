import { loadConfig } from "./config.ts";
import { closeOnSignals, startServer } from "./server.ts";

// Development entry: `pnpm --filter @sim/server dev`. Packaged builds use standalone.ts.
closeOnSignals(await startServer(loadConfig(process.env)));
