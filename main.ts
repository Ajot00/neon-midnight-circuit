// main.ts — Neon Midnight Circuit entry program (Node 22, standard library only).
// Hands the game in: copies game/ and screenshots/ from beside this file into
// /output (or MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with the vendored make.fun library.
//
// Safety rule learned the hard way: NEVER delete /output itself. The grader
// mounts /output writable but /bot read-only; removing /output fails there.
// This program only ever writes into /output, never removes it.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const SLUG = 'best-racing-game-20261202-2000';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function isDir(path: string): boolean {
  try { return lstatSync(path).isDirectory(); } catch { return false; }
}

// List every refusal the caps imply, so a local run prints all of them at
// once instead of stopping at the first one buildDossier meets.
function listRefusals(): string[] {
  const bad: string[] = [];
  const gameDir = join(out, 'game');
  if (!isDir(gameDir)) {
    bad.push('game/ is missing (the static game files, index.html at its root)');
  } else {
    let entries = 0;
    let bytes = 0;
    const stack: string[] = [''];
    let indexOk = false;
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const dir = rel === '' ? gameDir : join(gameDir, rel);
      let listing: ReturnType<typeof readdirSync>;
      try {
        listing = readdirSync(dir, { withFileTypes: true });
      } catch {
        bad.push(`game/${rel} cannot be read`);
        continue;
      }
      for (const e of listing) {
        const p = rel === '' ? e.name : `${rel}/${e.name}`;
        entries++;
        if (Buffer.byteLength(p) > caps.game_path_max_bytes) bad.push(`game/${p}: path over 1000 bytes`);
        const st = lstatSync(join(gameDir, p));
        if (st.isDirectory()) stack.push(p);
        else if (st.isFile()) {
          bytes += st.size;
          if (p === 'index.html') {
            indexOk = true;
            if (st.size > 1048576) bad.push('game/index.html is over 1 MiB');
          }
        } else bad.push(`game/${p} is not a plain file`);
      }
    }
    if (entries > caps.game_max_files) bad.push(`game/ has ${entries} entries (max ${caps.game_max_files})`);
    if (bytes > caps.game_max_bytes) bad.push(`game/ is ${bytes} bytes (max ${caps.game_max_bytes})`);
    if (!indexOk) bad.push('game/index.html is missing');
  }
  const shotsDir = join(out, 'screenshots');
  if (!isDir(shotsDir)) {
    bad.push('screenshots/ is missing (3 or 4 PNG/JPEG screenshots, first by name is the cover)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length < 3 || shots.length > 4) bad.push(`screenshots/ has ${shots.length} images (need 3 or 4)`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const p = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) bad.push(`screenshots/${name}: bad name`);
      if (lstatSync(p).size > 262144) bad.push(`screenshots/${name} is over 256 KiB`);
      const head = readFileSync(p).subarray(0, 8);
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        bad.push(`screenshots/${name} is neither PNG nor JPEG`);
      }
    }
  }
  return bad;
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`main.ts: wrote ${SLUG} dossier to ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const found = listRefusals();
  console.error(`main.ts: no dossier.json written (${err.message})`);
  for (const line of found) console.error(`  ${line}`);
  process.exitCode = 1;
}
