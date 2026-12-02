// EMBER CIRCUIT — hand-in script for the make.fun best-racing-game bounty.
//
// The game itself lives in game/ beside this file: a top-down stock-car
// racer, three laps of the Cinder Loop against three rival drivers, as
// plain static files a desktop browser loads offline (index.html plus its
// ES modules, no library, no network requests). screenshots/ holds four
// JPEG stills from a headless playtest; the first by name is the cover.
//
// All this script does is stage the hand-in. It copies game/ and
// screenshots/ into the output directory — MAKEFUN_OUTPUT_DIR outside the
// grader, /output inside it — and writes dossier.json there with the
// vendored make.fun library, the summary the judge reads. Run locally:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  writeFileSync,
  type Dirent,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

/** The directory this file sits in: game/ and screenshots/ live beside it. */
const SOURCE_ROOT = fileURLToPath(new URL('.', import.meta.url));

/** Where the hand-in goes: the env var outside the grader, /output inside it. */
function outputDir(): string {
  return process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
}

/**
 * The scorer's caps for this bounty (its gate.json): the text cap shapes
 * the dossier's bytes, the rest only refuse an entry the scorer would
 * refuse — more than 4 screenshots or one over 256 KiB, more than 993
 * entries or 48 MiB under game/, or a game path over 1000 bytes.
 */
function capsForThisBounty(): DossierCaps {
  return {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
}

/** Stage the entry: copy game/ whole, then screenshots/ beside it. */
function stageTrees(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(join(from, 'game'), join(to, 'game'), { recursive: true });
  const shotsOut = join(to, 'screenshots');
  mkdirSync(shotsOut, { recursive: true });
  const shotsIn = join(from, 'screenshots');
  if (existsSync(shotsIn)) cpSync(shotsIn, shotsOut, { recursive: true });
}

/** Build the dossier from the staged trees and write it out. */
function writeDossier(to: string, caps: DossierCaps): Uint8Array {
  const bytes = buildDossier(to, caps);
  writeFileSync(join(to, 'dossier.json'), bytes);
  return bytes;
}

// ---- refusal diagnostics: what went wrong, when buildDossier says no ----

/** A count or byte total with thousands separators, for readable reports. */
function formatCount(n: number): string {
  return n.toLocaleString('en-US');
}

/** True when path exists and is a directory; false for anything else. */
function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** A directory's entries, or an empty list with the failure recorded. */
function readEntries(path: string, label: string, problems: string[]): Dirent[] {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    problems.push(`${label}: cannot be read`);
    return [];
  }
}

interface WalkedFile {
  rel: string;
  bytes: number;
}

/**
 * Walk a staged game/ tree the way buildDossier walks it, collecting every
 * reason it would refuse: a missing index.html (or one over 1 MiB), a path
 * over the cap, too many entries, too many bytes in total, or an entry
 * that is neither a plain file nor a directory.
 */
function checkGameTree(gameDir: string, caps: DossierCaps, problems: string[]): void {
  const maxEntries = caps.game_max_files ?? Infinity;
  const maxBytes = caps.game_max_bytes ?? Infinity;
  const maxPath = caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;
  const files: WalkedFile[] = [];
  let entries = 0;
  let totalBytes = 0;

  const visit = (rel: string): void => {
    const abs = rel === '' ? gameDir : join(gameDir, rel);
    const label = rel === '' ? 'game/' : `game/${rel}/`;
    for (const item of readEntries(abs, label, problems)) {
      const relPath = rel === '' ? item.name : `${rel}/${item.name}`;
      const pathBytes = Buffer.byteLength(relPath);
      if (pathBytes > maxPath) {
        problems.push(`game/${relPath}: path is ${formatCount(pathBytes)} bytes, over the ${formatCount(maxPath)} allowed`);
      }
      entries++;
      const st = lstatSync(join(gameDir, relPath));
      if (st.isDirectory()) visit(relPath);
      else if (st.isFile()) {
        files.push({ rel: relPath, bytes: st.size });
        totalBytes += st.size;
      } else {
        problems.push(`game/${relPath}: not a plain file or directory (game/ holds plain files and directories only)`);
      }
    }
  };

  visit('');
  if (entries > maxEntries) {
    problems.push(`game/: ${formatCount(entries)} files and directories, over the ${formatCount(maxEntries)} allowed`);
  }
  if (totalBytes > maxBytes) {
    problems.push(`game/: files come to ${formatCount(totalBytes)} bytes, over the ${formatCount(maxBytes)} allowed`);
  }
  const index = files.find((f) => f.rel === 'index.html');
  if (index === undefined) {
    problems.push('game/index.html: missing — the page a browser opens, at game/\'s root');
  } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    problems.push(`game/index.html: ${formatCount(index.bytes)} bytes, over the ${formatCount(INDEX_HTML_MAX_BYTES)} allowed`);
  }
}

/**
 * Check a staged screenshots/ tree: it must hold 1 to 4 images, each a PNG
 * or JPEG under the byte cap, with a plain file name. Returns the image
 * names in order (the first is the cover).
 */
function checkScreenshots(outDir: string, caps: DossierCaps, problems: string[]): string[] {
  const shotsDir = join(outDir, 'screenshots');
  if (!isDir(shotsDir)) {
    problems.push('screenshots/: missing or not a directory — it holds the cover and race stills');
    return [];
  }
  const files = readEntries(shotsDir, 'screenshots/', problems)
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  const maxCount = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (files.length === 0) problems.push('screenshots/: holds no image (the first by name is the cover)');
  if (files.length > maxCount) {
    problems.push(`screenshots/: ${files.length} files, over the ${maxCount} allowed: ${files.join(', ')}`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of files) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const size = lstatSync(path).size;
    if (size > maxBytes) {
      problems.push(`screenshots/${name}: ${formatCount(size)} bytes, over the ${formatCount(maxBytes)} allowed`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      problems.push(`screenshots/${name}: neither a PNG nor a JPEG`);
    }
  }
  return files;
}

/**
 * The full refusal report for stderr: every problem the staged trees have,
 * then buildDossier's own words (it stops at the first problem it meets).
 * buildDossier's message alone is kept when the trees check out clean here
 * but still fail there — e.g. a file that vanished mid-run.
 */
function describeRefusal(outDir: string, caps: DossierCaps, err: Error): string {
  const problems: string[] = [];
  try {
    if (!isDir(join(outDir, 'game'))) {
      problems.push('game/: missing or not a directory — a game is a directory of static files, its index.html at its root');
    } else {
      checkGameTree(join(outDir, 'game'), caps, problems);
    }
    checkScreenshots(outDir, caps, problems);
  } catch {
    // A file that went away mid-check: buildDossier's own words below still name what it refused.
  }
  if (problems.length === 0) return `ember-circuit: dossier.json not written — ${err.message}`;
  return [
    `ember-circuit: dossier.json not written — buildDossier refuses this entry (${problems.length} ${problems.length === 1 ? 'reason' : 'reasons'}):`,
    ...problems.map((p) => `  - ${p}`),
    `  (buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

// ---- summary ----

/** How many plain files a directory tree holds, at any depth. */
function countFiles(dir: string): number {
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) n += countFiles(join(dir, e.name));
    else if (e.isFile()) n++;
  }
  return n;
}

/** One short summary of what was handed in, for the run log. */
function printSummary(outDir: string, dossierBytes: number): void {
  const gameFiles = countFiles(join(outDir, 'game'));
  const shots = readdirSync(join(outDir, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
  console.log(`EMBER CIRCUIT handed in to ${outDir}:`);
  console.log(`  game/ — ${gameFiles} files`);
  console.log(`  screenshots/ — ${shots.length} images (${shots[0] ?? 'none'} is the cover)`);
  console.log(`  dossier.json — ${formatCount(dossierBytes)} bytes`);
}

// ---- hand-in ----

const outDir = outputDir();
const caps = capsForThisBounty();
stageTrees(SOURCE_ROOT, outDir);
try {
  const dossier = writeDossier(outDir, caps);
  printSummary(outDir, dossier.length);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, and exit 1.
  // The grader keeps a run's output from you, so a local run (above) is
  // where you read this before you submit.
  console.error(describeRefusal(outDir, caps, err));
  process.exitCode = 1;
}
