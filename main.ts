// EMBERWING v2 — entrypoint (main.ts)
// Hands the game in: copies game/ and screenshots/ into the output
// directory and writes /output/dossier.json with buildDossier from
// vendor/makefun-game.ts. Node 22, standard library only; two runs
// write identical bytes.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const OUT = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)));

function copyTree(src: string, dst: string): void {
  if (!existsSync(src)) throw new Error("missing input directory: " + src);
  mkdirSync(dst, { recursive: true });
  cpSync(src, dst, { recursive: true, dereference: false });
}

function main(): void {
  mkdirSync(OUT, { recursive: true });
  copyTree(join(ROOT, "game"), join(OUT, "game"));
  copyTree(join(ROOT, "screenshots"), join(OUT, "screenshots"));

  // Pre-flight: the gate refuses fewer than 3 screenshots, so fail
  // loudly here instead of shipping an invalid output.
  const shotsDir = join(OUT, "screenshots");
  const shots = readdirSync(shotsDir).filter((f) => !f.startsWith("."));
  if (shots.length < 3 || shots.length > 4) {
    throw new Error("expected 3-4 screenshots, found " + shots.length);
  }
  for (const f of shots) {
    const size = statSync(join(shotsDir, f)).size;
    if (size > 262144) throw new Error("screenshot over the 256 KiB cap: " + f);
  }

  // The gate caps game/index.html at 1 MiB and game/ at 993 entries.
  // Count entries now so a bloated tree fails here, with a readable
  // message, instead of silently shipping an invalid dossier.
  const indexSize = statSync(join(OUT, "game", "index.html")).size;
  if (indexSize > 1048576) throw new Error("game/index.html over the 1 MiB cap: " + indexSize);
  let gameEntries = 0;
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      gameEntries++;
      if (e.isDirectory()) walk(join(dir, e.name));
    }
  };
  walk(join(OUT, "game"));
  if (gameEntries > 993) throw new Error("game/ over the 993-entry cap: " + gameEntries);

  const opts = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
  const result: unknown = buildDossier(OUT, opts);
  const dossierPath = join(OUT, "dossier.json");
  if (typeof result === "string") {
    writeFileSync(dossierPath, result, "utf8");
  } else if (result instanceof Uint8Array) {
    // buildDossier returns the dossier bytes themselves. Writing them
    // raw keeps the file small; JSON-stringifying the byte array would
    // inflate it to one number per byte and blow the 1.5 MiB cap.
    writeFileSync(dossierPath, result);
  } else if (result !== undefined && result !== null && typeof result === "object") {
    writeFileSync(dossierPath, JSON.stringify(result, null, 2) + "\n", "utf8");
  }
  if (!existsSync(dossierPath)) {
    throw new Error("buildDossier did not write dossier.json");
  }
  const dossier = readFileSync(dossierPath);
  if (dossier.length > 1572864) throw new Error("dossier.json over the 1.5 MiB cap");
  console.log("wrote " + OUT + " (dossier.json " + dossier.length + " bytes)");
}

main();
