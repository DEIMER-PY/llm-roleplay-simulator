#!/usr/bin/env node
// Runs after `expo export -p web`. Metro names web assets after their source path, so files
// from pnpm's store end up ~230 characters deep (assets/__node_modules/.pnpm/<pkg>@<hash>/...).
// That breaks Windows installers (MAX_PATH = 260) and unzipping into deep folders. This moves
// each one to assets/m/<name>.<hash>.<ext> (the content hash keeps names unique) and rewrites
// the URLs in the exported bundles.
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const dist = resolve(dirname(fileURLToPath(import.meta.url)), "../dist");
const deep = join(dist, "assets", "__node_modules");
const flat = join(dist, "assets", "m");

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
const url = (file) => `/${relative(dist, file).split(sep).join("/")}`;

let files;
try {
  files = walk(deep);
} catch {
  console.log("flatten-assets: nothing to do");
  process.exit(0);
}

mkdirSync(flat, { recursive: true });
const moves = new Map();
for (const file of files) {
  const target = join(flat, basename(file));
  if ([...moves.values()].includes(url(target)))
    throw new Error(`flatten-assets: two assets share the name ${basename(file)}`);
  moves.set(url(file), url(target));
  renameSync(file, target);
}
rmSync(deep, { recursive: true, force: true });

let rewritten = 0;
for (const file of walk(dist).filter((f) => /\.(js|html|css|json)$/.test(f))) {
  const before = readFileSync(file, "utf8");
  let after = before;
  for (const [from, to] of moves) after = after.split(from).join(to);
  if (after !== before) {
    writeFileSync(file, after);
    rewritten++;
  }
}
console.log(`flatten-assets: moved ${moves.size} assets, rewrote ${rewritten} files`);
