#!/usr/bin/env node
// Builds the single-file executable for the current OS/arch with Node's official
// Single Executable Applications (SEA) support:
//   1. esbuild bundles src/standalone.ts (server + all dependencies) into one CommonJS file
//   2. node --experimental-sea-config turns it into a preparation blob
//   3. postject injects the blob into a copy of this Node binary
// and assembles a release folder with the exported web app and a short README.
//
// Usage: node scripts/build-exe.mjs [--sidecar]   (run `pnpm build:web` first)
//   --sidecar  also copies the binary to apps/desktop/src-tauri/binaries/ with the
//              target-triple name Tauri expects.
import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));
const serverDir = resolve(here, "..");
const repo = resolve(serverDir, "../..");
const webSrc = join(repo, "apps/client/dist");
const out = join(serverDir, "dist");
const win = process.platform === "win32";
const mac = process.platform === "darwin";
const osName = win ? "windows" : mac ? "macos" : "linux";
const name = `llm-roleplay-simulator-${osName}-${process.arch}`;
const releaseDir = join(out, "release", name);
const exe = join(releaseDir, `llm-roleplay-simulator${win ? ".exe" : ""}`);

const run = (cmd, args) => execFileSync(cmd, args, { stdio: "inherit", cwd: serverDir });

if (!existsSync(join(webSrc, "index.html"))) {
  console.error("Web app not exported. Run `pnpm build:web` first.");
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(releaseDir, { recursive: true });

// 1. Bundle
const bundle = join(out, "sea", "sim-server.cjs");
await build({
  entryPoints: [join(serverDir, "src/standalone.ts")],
  outfile: bundle,
  bundle: true,
  platform: "node",
  target: "node24",
  format: "cjs",
  legalComments: "none",
  logLevel: "warning",
});

// 2. SEA blob
const blob = join(out, "sea", "sim-server.blob");
const seaConfig = join(out, "sea", "sea-config.json");
writeFileSync(
  seaConfig,
  JSON.stringify({ main: bundle, output: blob, disableExperimentalSEAWarning: true }),
);
run(process.execPath, ["--experimental-sea-config", seaConfig]);

// 3. Inject into a copy of node
copyFileSync(process.execPath, exe);
if (mac) run("codesign", ["--remove-signature", exe]);
const postject = join(serverDir, "node_modules", "postject", "dist", "cli.js");
run(process.execPath, [
  postject,
  exe,
  "NODE_SEA_BLOB",
  blob,
  "--sentinel-fuse",
  "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2",
  ...(mac ? ["--macho-segment-name", "NODE_SEA"] : []),
]);
if (mac) run("codesign", ["--sign", "-", exe]); // ad-hoc signature so macOS will run it

// 4. Release folder: executable + web app + quick start
cpSync(webSrc, join(releaseDir, "web"), { recursive: true });
writeFileSync(
  join(releaseDir, "README.txt"),
  [
    "LLM Roleplay Simulator",
    "",
    `Run ${win ? "llm-roleplay-simulator.exe" : "./llm-roleplay-simulator"}: your browser opens the app.`,
    "Configure your model provider in Settings (free keys: OpenRouter, Groq, NVIDIA NIM, Mistral).",
    "Without a key it runs in demo mode.",
    "",
    "Options (environment variables): PORT=8787  HOST=127.0.0.1  SIM_DATA_DIR=<folder>  SIM_NO_OPEN=1",
    "Full guide: docs/INSTALL.md in the repository.",
    "",
  ].join("\n"),
);

// 5. Archive (zip on Windows via the system bsdtar, tar.gz elsewhere)
const archive = join(out, "release", `${name}${win ? ".zip" : ".tar.gz"}`);
const tar = win ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";
run(
  tar,
  win
    ? ["-a", "-cf", archive, "-C", join(out, "release"), name]
    : ["-czf", archive, "-C", join(out, "release"), name],
);

// 6. Optional Tauri sidecar copy
if (process.argv.includes("--sidecar")) {
  const triple = execFileSync("rustc", ["-vV"], { encoding: "utf8" })
    .split("\n")
    .find((l) => l.startsWith("host:"))
    ?.slice(5)
    .trim();
  if (!triple) throw new Error("could not read the Rust target triple (is rustc installed?)");
  const binDir = join(repo, "apps/desktop/src-tauri/binaries");
  mkdirSync(binDir, { recursive: true });
  copyFileSync(exe, join(binDir, `sim-server-${triple}${win ? ".exe" : ""}`));
  console.log(`sidecar → ${binDir}`);
}

console.log(`\nexecutable → ${exe}\narchive    → ${archive}`);
