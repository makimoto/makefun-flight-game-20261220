import { STEP, clamp } from './config.js';
import { startSortie, advanceSortie, releaseMail, logRingPass } from './missions.js';
import { sampleCrosswind } from './flight.js';

export const FLIGHT_VIEWS = ['cover', 'cockpit', 'approach', 'landed'];

// Reconstruct route checkpoints in simulation units. There are no alternate
// drawing paths for the four views. The title also uses the canyon checkpoint.
function restoreFlightLog(game, count) {
  const p = game.plane;
  const times = game.index === 0 ? [8.4,20.5,39.1,46.8,54.7,63.4] : [8.6,17,23.1,35,44,50.6,65.3];
  for (let i = 0; i < count; i++) {
    const gate = game.rings[i];
    game.elapsed = times[i];
    Object.assign(p, { x: gate.x, y: gate.y, z: gate.z });
    logRingPass(game, 10 + i*2);
    if (game.route.drops.includes(game.next)) {
      const first = game.deliveries === 0;
      Object.assign(p, {
        x: first ? 196 : 87, z: first ? 387 : 1664, y: 62,
        yaw: first ? .185 : .674, speed: 49, wind: game.route.wind,
      });
      releaseMail(game);
    }
  }
  game.parcel = null;
  game.flash = game.noticeTime = 0;
  game.events.length = 0;
}

export function stageFlightView(world, name) {
  const riverRoute = name === 'cockpit' || name === 'landed';
  const game = startSortie(world, riverRoute ? 1 : 0);
  const p = game.plane;
  restoreFlightLog(game, name === 'cover' ? 2 : name === 'cockpit' ? 5 : game.rings.length);
  if (name === 'cover') {
    game.elapsed = 32.2;
    Object.assign(p, { x: 20, y: 165, z: 778, yaw: -.20, bank: -.21, speed: 54.7, throttle: .69, fuel: 86 });
  } else if (name === 'cockpit') {
    game.elapsed = 44.7;
    game.cockpit = true;
    Object.assign(p, { x: -133, y: 84, z: 1230, yaw: .33, bank: .052, pitch: -.024, speed: 48.6, fuel: 61 });
  } else {
    game.elapsed = riverRoute ? 85.2 : 81.6;
    Object.assign(p, { x: 443, y: 79.4, z: 2754, yaw: 0, pitch: -.026, vertical: -1.65,
      speed: 32.8, gear: true, gearView: 1, flaps: true, throttle: .42, fuel: riverRoute ? 46 : 69, ground: 70 });
  }
  p.wind = sampleCrosswind(game.route, game.elapsed, world.seed);
  p.camera = { yaw: p.yaw, pitch: p.pitch, roll: p.bank * .16 };
  p.prop = 1.17;
  if (name === 'landed') flyFlareAndRollout(game);
  return game;
}

function flyFlareAndRollout(game) {
  const p = game.plane;
  for (let i = 0; i < 12 / STEP && game.rollout < .72; i++) {
    const bank = clamp((-p.wind / p.speed - p.yaw - p.bank * .09) * 3, -1, 1);
    const sink = p.y > 73 ? -1.76 : -1.05;
    const pitch = clamp(p.pitch / .35 + (sink - p.vertical) * .054, -1, 1);
    advanceSortie(game, { bank, pitch, power: 0, brake: false }, STEP);
  }
  game.events.length = 0;
}
