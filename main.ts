// STARFALL NET entry program (Node 22, standard library only).
//
// The playable game lives in game/ as plain static files a desktop browser
// loads offline: one index.html, no library, no network request. This
// program hands the entry in: it copies game/ and screenshots/ beside this
// file into the output directory and writes dossier.json there with the
// vendored make.fun library, which is the summary the judge reads.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:    open game/index.html in desktop Chrome (arrows/mouse steer).

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildDossier, DossierError } from "./vendor/makefun-game.ts";
import type { DossierCaps } from "./vendor/makefun-game.ts";

const root = new URL(".", import.meta.url).pathname;
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The scorer's caps: at most 4 screenshots of 256 KiB, dossier text budget,
// and game/ size limits. Mirroring them here means a local run refuses
// exactly what the grader would refuse, before anything is submitted.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const from = join(root, name);
  if (!existsSync(from)) throw new Error("missing entry folder: " + name);
  cpSync(from, join(outDir, name), { recursive: true });
}

mkdirSync(outDir, { recursive: true });
copyTree("game");
copyTree("screenshots");

// Read-back verification: the copied tree must really hold the playable page
// and at least three screenshots before the dossier is built, so a silent
// copy failure can never hand the judge an empty game.
import { readdirSync, readFileSync, statSync } from "node:fs";
const indexPath = join(outDir, "game", "index.html");
const indexHtml = readFileSync(indexPath, "utf8");
if (!indexHtml.includes("STARFALL NET") || indexHtml.trim().length < 10000) {
  throw new Error("game/index.html copied but looks truncated or wrong");
}
const shots = readdirSync(join(outDir, "screenshots"))
  .filter((name) => /\.(png|jpe?g)$/i.test(name));
if (shots.length < 3 || shots.length > 4) {
  throw new Error("expected 3 or 4 screenshots, found " + shots.length);
}
for (const name of shots) {
  const size = statSync(join(outDir, "screenshots", name)).size;
  if (size === 0 || size > 262144) {
    throw new Error("screenshot " + name + " is " + size + " bytes, outside the cap");
  }
}
console.log("verified copy: index.html " + indexHtml.length + " chars, " +
  shots.length + " screenshots within cap");

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, "dossier.json"), dossier);
  console.log("STARFALL NET dossier written: " + dossier.length + " bytes");
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error("dossier refused: " + err.message);
  process.exitCode = 1;
}
