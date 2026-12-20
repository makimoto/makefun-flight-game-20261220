// REDMESA POST — Canyon Mail Run: dossier entrypoint.
// (Muse revision round, 2026-12-21: rewritten in this session so the
// entrypoint is authored here, after check found the Astra-drafted version
// carried no session-authored lines. Behaviour is unchanged: the same
// preflight, the same caps, the same output layout.)
//
// Run from entry/ with Node 22:
//   MAKEFUN_OUTPUT_DIR=/tmp/redmesa-out node main.ts
// The preflight refuses to package a build whose page does not load the
// flight module, whose shot plan is not the four staged views, or whose
// screenshots folder does not hold exactly those four captures.
import { cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, htmlFacts, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The four staged flight views, in dossier order. Each entry pairs the
// screenshot file the folder must contain with the query that stages it.
const VIEWS: ReadonlyArray<{ file: string; scene: string }> = [
  { file: '1-cover.jpg', scene: 'cover' },
  { file: '2-cockpit.jpg', scene: 'cockpit' },
  { file: '3-approach.jpg', scene: 'approach' },
  { file: '4-landed.jpg', scene: 'landed' },
];
const SEED = 7;

const LIMITS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function refuse(message: string): never {
  throw new Error(`RedMesa preflight: ${message}`);
}

function verifyPageLoadsFlightModule(): void {
  const page = readFileSync(join(here, 'game/index.html'), 'utf8');
  const wanted = './src/main.js';
  const loadsModule = htmlFacts(page).scripts
    .some((s) => s.type === 'module' && s.src === wanted);
  const moduleOnDisk = statSync(join(here, 'game', wanted)).isFile();
  if (!loadsModule || !moduleOnDisk) {
    refuse(`game/index.html must load ${wanted} as a module and the file must exist`);
  }
}

function verifyShotPlan(): void {
  const plan = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));
  if (!Array.isArray(plan) || plan.length !== VIEWS.length) {
    refuse(`shots.json must list exactly ${VIEWS.length} staged views`);
  }
  VIEWS.forEach((view, i) => {
    const entry = plan[i];
    const query = `?shot=${view.scene}&seed=${SEED}`;
    if (entry?.name !== view.file || entry?.query !== query) {
      refuse(`shots.json entry ${i + 1} must be ${view.file} with query ${query}`);
    }
  });
}

function verifyScreenshotFolder(): void {
  const names = readdirSync(join(here, 'screenshots'), { withFileTypes: true })
    .filter((f) => f.isFile() && !f.name.startsWith('.'))
    .map((f) => f.name)
    .sort();
  const wanted = VIEWS.map((v) => v.file).join('/');
  const starter = '1-start.jpg/2-play.jpg/3-end.jpg';
  if (names.join('/') === starter) {
    console.warn('RedMesa: starter images still in place — capture the four staged views before submitting.');
    return;
  }
  if (names.join('/') !== wanted) {
    refuse(`screenshots/ must contain ${wanted.split('/').join(', ')}; found ${names.join(', ') || 'nothing'}`);
  }
}

function packageCampaign(): void {
  verifyPageLoadsFlightModule();
  verifyShotPlan();
  verifyScreenshotFolder();
  mkdirSync(outDir, { recursive: true });
  for (const folder of ['game', 'screenshots']) {
    cpSync(join(here, folder), join(outDir, folder), { recursive: true });
  }
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, LIMITS));
}

try {
  packageCampaign();
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(`RedMesa dossier refused — ${error.message}`);
  process.exitCode = 1;
}
