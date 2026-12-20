import { AIRSTRIP, RAD, clamp, ease, wrap } from './config.js';
import { aboveRunway, canyonSection, surfaceAt } from './terrain.js';

export function launchMesaHawk(route) {
  const [x, y, z, yaw] = route.departure;
  return {
    x, y, z, yaw, pitch: 0, bank: 0, speed: 52, vertical: 0,
    throttle: .625, fuel: route.fuel, damage: 0, gear: false, gearView: 0, flaps: false,
    stall: false, wind: 0, ground: 0, rolling: false, prop: 0, scrape: 0,
    camera: { yaw, pitch: 0, roll: 0 },
  };
}

export function sampleCrosswind(route, elapsed, seed) {
  if (!route.gusts) return route.wind;
  const phase = elapsed + (seed % 809) * .31;
  return route.wind + Math.sin(phase * .72) * 3.4 + Math.sin(phase * 1.7) * 1.6;
}

export function advanceFlight(p, control, wind, world, dt, free) {
  p.wind = wind;
  p.throttle = clamp(p.throttle + control.power * dt * .42, 0, 1);
  if (!free) p.fuel = Math.max(0, p.fuel - p.throttle * dt * .67);
  if (!p.fuel) p.throttle = 0;
  p.prop = (p.prop + (11 + p.throttle * 88) * dt) % (Math.PI * 2);
  p.gearView = ease(p.gearView, Number(p.gear), 3.5, dt);
  p.scrape = Math.max(0, p.scrape - dt);

  // Stable hands-off trim with progressively less lift as the wings load up.
  const groundEffect = clamp(1 - (p.y - p.ground) / 12, 0, 1);
  const agility = clamp(p.speed / 40, .58, 1.12) * (1 - p.damage * .003);
  p.bank = ease(p.bank, control.bank * 57 * RAD, 3.75 * agility, dt);
  const load = 1 / Math.cos(p.bank);
  const stallSpeed = (p.flaps ? 21 : 26) * Math.sqrt(load) * (1 + p.damage * .001 - groundEffect * .06);
  p.stall = p.speed < stallSpeed + (p.stall ? 3 : 0);
  const pitchDemand = control.pitch * (control.pitch > 0 ? .355 : .32);
  p.pitch = ease(p.pitch, p.stall ? -.34 : pitchDemand, 3.8 * agility, dt);
  p.yaw = wrap(p.yaw + dt * 11.8 * Math.tan(p.bank) / Math.max(25, p.speed));
  const thrust = 9.8 * p.throttle * (1 - .004 * p.damage);
  const drag = .92 + .00187 * p.speed ** 2 + 1.9 * (load - 1)
    + (p.gear ? .58 : 0) + (p.flaps ? .98 : 0) - groundEffect * .18;
  p.speed = clamp(p.speed + dt * (thrust - drag - 9.81 * Math.sin(p.pitch)), 14, 93);
  const lift = clamp((p.speed - stallSpeed) / 10, -1, 1);
  const excessPower = (thrust - drag) * .34 + (p.throttle - .625) * 3.8;
  const sink = Math.max(0, .78 - lift) * 5 + (load - 1) * 2;
  const climb = Math.sin(p.pitch) * p.speed + excessPower - sink + groundEffect * .8;
  p.vertical = ease(p.vertical, climb, 5, dt);
  const forward = p.speed * Math.cos(p.pitch);
  p.x += dt * (Math.sin(p.yaw) * forward + wind);
  p.z += dt * Math.cos(p.yaw) * forward;
  p.y = Math.min(p.y + dt * p.vertical, 1250);
  p.ground = surfaceAt(world, p.x, p.z);
  updateChaseCamera(p, dt);
  if (p.y <= p.ground + 1.3) return resolveContact(p, world);

  // A clipping wing can be saved. A centre-line impact goes through resolveContact.
  if (!p.scrape && p.y < 480) {
    for (const side of [-1, 1]) {
      const tip = side * 6.6;
      const surface = surfaceAt(world, p.x + tip * Math.cos(p.yaw), p.z - tip * Math.sin(p.yaw));
      if (p.y - tip * Math.sin(p.bank) <= surface + .25) {
        p.damage += 24;
        p.bank *= -.32;
        p.speed *= .89;
        p.scrape = 1;
        return { kind: 'strike', reason: 'WING STRIKE' };
      }
    }
  }
  return null;
}

function updateChaseCamera(p, dt) {
  const aim = p.yaw + p.bank * .046;
  p.camera.yaw = wrap(p.camera.yaw + wrap(aim - p.camera.yaw) * (1 - Math.exp(-5.2 * dt)));
  p.camera.pitch = ease(p.camera.pitch, p.pitch, 4.7, dt);
  p.camera.roll = ease(p.camera.roll, p.bank * .16, 4.3, dt);
}

export function rateTouchdown(p) {
  const descent = Math.abs(p.vertical), roll = Math.abs(p.bank / RAD);
  const angle = Math.abs(wrap(p.yaw) / RAD);
  if (!p.gear) return { kind: 'crash', reason: 'GEAR UP' };
  if (descent > 7.5) return { kind: 'crash', reason: 'EXCESSIVE SINK RATE' };
  if (roll > 21 || angle > 27) return { kind: 'crash', reason: 'SIDEWAYS TOUCHDOWN' };
  if (p.speed > 53) return { kind: 'crash', reason: 'RUNWAY OVERSPEED' };
  if (p.z > AIRSTRIP.end - 115) return { kind: 'crash', reason: 'RUNWAY OVERRUN' };
  const centered = Math.abs(p.x - AIRSTRIP.x) < 13;
  if (descent < 2.2 && roll < 8 && angle < 10 && centered && p.speed < 39 && p.flaps) {
    return { kind: 'landing', rating: 'SMOOTH', damage: 0 };
  }
  if (descent < 4.6 && roll < 15 && angle < 18 && p.speed < 46) {
    return { kind: 'landing', rating: 'FIRM', damage: 5 };
  }
  return { kind: 'landing', rating: 'HARD', damage: 31 };
}

function resolveContact(p, world) {
  if (aboveRunway(p.x, p.z)) return rateTouchdown(p);
  const [channel, width] = canyonSection(p.z);
  if (p.ground === 0 && Math.abs(p.x - channel) < width) return { kind: 'crash', reason: 'DITCHED IN RIVER' };
  if (p.ground > 0 && p.y > p.ground - 1.5 && p.vertical > -3.5 && !p.scrape) {
    p.damage += 35;
    p.speed *= .84;
    p.y = p.ground + 3;
    p.vertical = 3;
    p.scrape = 1.2;
    return { kind: 'strike', reason: 'BELLY STRIKE' };
  }
  const nearDeck = Math.abs(p.x - world.deck.x) < 180 && p.z > 2500 && p.z < 4070;
  return { kind: 'crash', reason: nearDeck ? 'MISSED THE PAVEMENT' : 'TERRAIN IMPACT' };
}

export function rollOut(p, braking, dt) {
  p.speed = Math.max(0, p.speed - (braking ? 9.5 : 3.1) * dt);
  p.z = Math.min(AIRSTRIP.end - 3, p.z + p.speed * dt);
  if (p.z === AIRSTRIP.end - 3) p.speed = 0;
  p.bank = ease(p.bank, 0, 5, dt);
  p.yaw = ease(p.yaw, 0, 4, dt);
  p.pitch = ease(p.pitch, .075, 3, dt);
  p.prop += dt * 16;
  updateChaseCamera(p, dt);
}
