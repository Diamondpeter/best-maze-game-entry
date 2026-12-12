// main.ts — Lanternmere's hand-in program.
//
// The grader runs this twice in a fresh container: it copies the static game
// and its screenshots out of the repository and writes the dossier the judge
// reads. Everything here is deterministic — sorted directory walks, no
// timestamps, no randomness — so both runs write byte-identical output.
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts     (locally)
//   node main.ts                            (in the grader, writes /output)

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps, mirrored so the dossier we write is the dossier the gate
// rebuilds: 160 KiB of source text, at most 4 screenshots of 256 KiB each,
// a game tree of at most 993 entries / 48 MiB with 1,000-byte paths.
const DOSSIER_CAPS = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1_000,
};

function copyTreeIntoOutput(name: string): void {
  cpSync(join(repoRoot, name), join(outputDir, name), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyTreeIntoOutput('game');
copyTreeIntoOutput('screenshots');

const dossierBytes = buildDossier(outputDir, DOSSIER_CAPS);
writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);

console.log(`Lanternmere handed in: game/, screenshots/ and dossier.json (${dossierBytes.length} bytes) in ${outputDir}`);
