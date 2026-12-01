// Ashen Vale — the entry program (Node 22, standard library only). It hands
// the game in: it copies this repository's game/ and screenshots/ to /output
// and writes /output/dossier.json with the vendored make.fun library, so the
// judge can read the game from its screenshots and its source outline.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps for this competition: the dossier text is capped at
// 160 KiB, at most 4 screenshots of 256 KiB each, game/ at most 993 entries
// and 48 MiB, and no path under game/ over 1,000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('main.ts: wrote dossier.json');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const problem of findProblems(out, caps)) console.error(`  ${problem}`);
  process.exitCode = 1;
}

/**
 * Every problem buildDossier would refuse, one line each — the same caps it
 * enforces, checked here so a local run names all of them at once instead
 * of stopping at the first.
 */
function findProblems(dir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  const walk = (path: string, rel: string) => {
    let listing;
    try {
      listing = readdirSync(path, { withFileTypes: true });
    } catch {
      problems.push(`dossier: ${rel || 'game/'} cannot be read`);
      return;
    }
    for (const entry of listing) {
      const childRel = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries += 1;
      if (Buffer.byteLength(childRel) > GAME_PATH_MAX_BYTES) {
        problems.push(`dossier cap: game/${childRel} is over ${GAME_PATH_MAX_BYTES} bytes as a path`);
      }
      const child = join(path, entry.name);
      const st = lstatSync(child);
      if (st.isDirectory()) walk(child, childRel);
      else if (st.isFile()) bytes += st.size;
      else problems.push(`dossier: game/${childRel} is not a plain file (no symlinks or special files)`);
    }
  };
  if (!existsSync(gameDir)) {
    problems.push('dossier: game/ is missing (the playable game, its index.html at its root)');
  } else {
    walk(gameDir, '');
    if (entries > (caps.game_max_files ?? Infinity)) problems.push(`dossier cap: game/ has ${entries} files and directories (max ${caps.game_max_files})`);
    if (bytes > (caps.game_max_bytes ?? Infinity)) problems.push(`dossier cap: game/'s files come to ${bytes} bytes (max ${caps.game_max_bytes})`);
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) problems.push('dossier: game/index.html is missing (the page a browser opens)');
    else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) problems.push(`dossier cap: game/index.html is over ${INDEX_HTML_MAX_BYTES} bytes`);
  }
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsDir)) {
    problems.push('dossier: screenshots/ is missing (3 or 4 renders of the game)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) problems.push(`dossier cap: screenshots/ has ${shots.length} files (max ${maxShots})`);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const shotPath = join(shotsDir, name);
      if (lstatSync(shotPath).size > maxShotBytes) problems.push(`dossier cap: screenshots/${name} is over ${maxShotBytes} bytes`);
      const head = readFileSync(shotPath).subarray(0, 8);
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return problems;
}
