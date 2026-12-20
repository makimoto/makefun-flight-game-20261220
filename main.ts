// REDMESA POST — Canyon Mail Run
// Package the Mesa Hawk campaign and its flight views with the kit's dossier writer.
// From entry/, run MAKEFUN_OUTPUT_DIR=/tmp/redmesa-out node main.ts with Node 22.
import { cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, htmlFacts, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function checkFlightViews() {
  const html = readFileSync(join(root, 'game/index.html'), 'utf8');
  const modulePath = './src/main.js';
  if (!htmlFacts(html).scripts.some(s => s.type === 'module' && s.src === modulePath)
      || !statSync(join(root, 'game', modulePath)).isFile()) {
    throw new Error('RedMesa requires game/index.html to load ./src/main.js as a module');
  }

  const plan = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
  const scenes = ['cover', 'cockpit', 'approach', 'landed'];
  if (!Array.isArray(plan) || plan.length !== scenes.length) {
    throw new Error('RedMesa needs four ordered flight views in shots.json');
  }
  const expected = scenes.map((scene, index) => {
    const name = `${index + 1}-${scene}.jpg`;
    if (plan[index]?.name !== name || plan[index]?.query !== `?shot=${scene}&seed=7`) {
      throw new Error(`Missing or invalid RedMesa shot entry for ${name}`);
    }
    return name;
  });
  const images = readdirSync(join(root, 'screenshots'), { withFileTypes: true })
    .filter(f => f.isFile() && !f.name.startsWith('.')).map(f => f.name).sort();
  if (images.join('/') === '1-start.jpg/2-play.jpg/3-end.jpg') {
    console.warn('RedMesa development build with starter images. Replace all three with the four shots.json captures before submission.');
  } else if (images.join('/') !== expected.join('/')) {
    throw new Error(`Expected screenshots/ to contain ${expected.join(', ')}. Found ${images.join(', ') || 'no files'}`);
  }
}

function buildRedMesaDossier() {
  checkFlightViews();
  mkdirSync(output, { recursive: true });
  for (const folder of ['game', 'screenshots']) {
    cpSync(join(root, folder), join(output, folder), { recursive: true });
  }
  const dossier = buildDossier(output, caps);
  writeFileSync(join(output, 'dossier.json'), dossier);
}

try {
  buildRedMesaDossier();
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(`RedMesa dossier refused — ${error.message}`);
  process.exitCode = 1;
}
