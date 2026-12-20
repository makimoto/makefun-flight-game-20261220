import { AIRSTRIP, clamp, lerp, wrap } from './config.js';
import { advanceFlight, launchMesaHawk, rollOut, sampleCrosswind } from './flight.js';
import { MAIL_FIELDS, glidePathError } from './terrain.js';

export const SORTIES = [
  {
    name: 'CANYON RUN', fuel: 100, wind: 0, departure: [-6, 132, -850, .034],
    briefing: 'Follow six gates through the canyon. Land on runway 36.',
    gates: [[8,132,-425], [95,144,200], [-135,144,1100], [-110,129,1460], [58,120,1810], [278,110,2170]],
    radius: 50, drops: [],
  },
  {
    name: 'RIVER MAIL', fuel: 78, wind: 3.2, departure: [-20, 102, -880, -.02],
    briefing: 'Crosswind east. Deliver after gates 3 and 6. Low drops earn more.',
    gates: [[0,100,-450], [55,79,-35], [157,67,250], [67,76,805], [-126,86,1175], [-44,68,1490], [302,104,2120]],
    radius: 46, drops: [3, 6],
  },
  {
    name: 'MESA RETURN', fuel: 42, wind: -2.2, gusts: true, departure: [-531, 301, -890, -.09],
    briefing: 'Save fuel in the gusts. Touchdown points count triple.',
    gates: [[-570,303,-455], [-667,324,-40], [-505,322,356], [-232,302,794], [8,233,1230], [173,175,1650], [386,124,2055]],
    radius: 46, drops: [],
  },
  {
    name: 'FREE FLIGHT', fuel: 100, wind: 0, departure: [-6, 140, -850, .034],
    briefing: 'Explore the canyon with unlimited fuel. Land or press R to fly again.',
    gates: [], radius: 0, drops: [],
  },
];

export function startSortie(world, index = 0, carriedScore = 0) {
  const route = SORTIES[index];
  const game = {
    world, route, index, free: index === 3, carriedScore,
    plane: launchMesaHawk(route), phase: 'flying', cockpit: false,
    rings: route.gates.map(([x,y,z]) => ({ x, y, z, r: route.radius })),
    next: 0, deliveries: 0, elapsed: 0, lastRing: 0, rollout: 0,
    points: { rings: 0, drops: 0, landing: 0, fuel: 0, damage: 0 },
    events: [], notice: '', noticeTime: 0, parcel: null, flash: 0, retryCost: 0,
  };
  saveCheckpoint(game);
  return game;
}

export function scoreTotal(game) {
  return Object.values(game.points).reduce((a, b) => a + b, 0);
}

function saveCheckpoint(game) {
  game.checkpoint = {
    plane: structuredClone(game.plane), points: { ...game.points },
    next: game.next, deliveries: game.deliveries,
    elapsed: game.elapsed, lastRing: game.lastRing,
  };
}

export function retryLeg(game) {
  const cost = game.retryCost + 75;
  Object.assign(game, structuredClone(game.checkpoint), {
    phase: 'flying', retryCost: cost, parcel: null, reason: '', flash: 0, events: [],
  });
  game.points.damage = -Math.round(game.plane.damage * 12) - cost;
  tellPilot(game, 'LEG RETRY  −75');
}

function tellPilot(game, text) {
  game.notice = text;
  game.noticeTime = 1.65;
}

function fail(game, reason, phase = 'crash') {
  game.phase = phase;
  game.reason = reason;
  game.events.push(phase === 'crash' ? 'impact' : 'miss');
}

export function nextMailField(game) {
  const after = game.route.drops[game.deliveries];
  return after == null ? null : { ...MAIL_FIELDS[game.deliveries], after };
}

export function predictMailDrop(p) {
  // The mail bag opens a ribbon chute and loses most of its forward speed.
  const time = Math.sqrt(2 * Math.max(0, p.y - 1) / 9.81);
  const carry = p.speed * 2.35 * (1 - Math.exp(-time / 2.35));
  return { x: p.x + Math.sin(p.yaw) * carry + p.wind * time, z: p.z + Math.cos(p.yaw) * carry, time };
}

export function dropGuidance(game) {
  const field = nextMailField(game);
  if (!field) return null;
  const p = game.plane, impact = predictMailDrop(p);
  const error = Math.hypot(field.x - impact.x, field.z - impact.z);
  const armed = game.next >= field.after;
  return { field, impact, error, armed, ready: armed && error <= field.radius, distance: field.z - p.z };
}

export function releaseMail(game) {
  const delivery = dropGuidance(game);
  if (!delivery || !delivery.armed) {
    tellPilot(game, delivery ? 'CLEAR RING ' + delivery.field.after + ' FIRST' : 'NO MAIL ON BOARD');
    return;
  }
  const { impact, error, field } = delivery;
  const { x, y, z } = game.plane;
  game.parcel = { x, y, z, impact, age: 0 };
  if (error > field.radius) return fail(game, 'MAIL OFF TARGET', 'missed');
  const accuracy = 1 - error / field.radius;
  const bonus = Math.round(350 * clamp((112 - y) / 65, 0, 1));
  const credit = 300 + Math.round(550 * accuracy) + bonus;
  game.points.drops += credit;
  game.deliveries++;
  game.events.push('mail');
  tellPilot(game, field.name + '  +' + credit + '   ·   LOW +' + bonus);
  saveCheckpoint(game);
}

export function logRingPass(game, radialError) {
  const bonus = Math.max(0, Math.round(220 - 10 * (game.elapsed - game.lastRing)));
  const credit = 300 + bonus + (radialError < game.route.radius * .38 ? 80 : 0);
  game.points.rings += credit;
  game.lastRing = game.elapsed;
  game.next++;
  game.events.push('ring');
  game.flash = .5;
  tellPilot(game, 'RING ' + game.next + '  +' + credit + '   ·   TIME +' + bonus);
  saveCheckpoint(game);
}

function crossRingPlane(game, prev) {
  const gate = game.rings[game.next], p = game.plane;
  if (!gate || prev.z >= gate.z || p.z < gate.z) return;
  const fraction = (gate.z - prev.z) / (p.z - prev.z);
  const dx = lerp(prev.x, p.x, fraction) - gate.x;
  const dy = lerp(prev.y, p.y, fraction) - gate.y;
  const miss = Math.hypot(dx, dy);
  const pylon = Math.abs(Math.abs(dx) - gate.r * .82) < 5 && dy < -gate.r * .57;
  if (Math.abs(miss - gate.r) < 5 || pylon) {
    p.damage += 16;
    p.speed *= .86;
    p.scrape = .7;
    game.events.push('strike');
    if (p.damage >= 100) return fail(game, 'AIRFRAME FAILURE');
  }
  if (miss > gate.r + 3) return fail(game, 'MISSED RING ' + (game.next + 1), 'missed');
  logRingPass(game, miss);
  if (p.scrape) tellPilot(game, 'RING STRIKE  ·  DAMAGE ' + Math.round(p.damage) + '%');
}

export function onFinal(game) {
  return game.next === game.rings.length && game.deliveries === game.route.drops.length;
}

export function landingGuidance(p) {
  const error = glidePathError(p);
  const reds = error < -6 ? 4 : error < -2.8 ? 3 : error < 2.8 ? 2 : error < 6 ? 1 : 0;
  const flare = p.z >= AIRSTRIP.start - 95 && p.y - AIRSTRIP.y < 12 && p.y > AIRSTRIP.y;
  return { reds, flare, error };
}

function completeLanding(game, contact) {
  if (!onFinal(game)) return fail(game, 'ROUTE INCOMPLETE', 'missed');
  const p = game.plane;
  p.damage += contact.damage;
  if (p.damage >= 100) return fail(game, 'AIRFRAME FAILURE');
  game.touchdown = { rating: contact.rating, sink: Math.abs(p.vertical), speed: p.speed };
  Object.assign(p, { rolling: true, throttle: 0, vertical: 0, y: AIRSTRIP.y + 1.3, stall: false });
  game.phase = 'landed';
  game.points.landing = { SMOOTH: 1200, FIRM: 720, HARD: 240 }[contact.rating] * (game.index === 2 ? 3 : 1);
  game.points.fuel = game.free ? 0 : Math.round(p.fuel * 6);
  game.events.push('landing');
}

export function advanceSortie(game, control, dt) {
  const p = game.plane;
  if (game.phase === 'landed') {
    rollOut(p, control.brake, dt);
    game.rollout += dt;
    return;
  }
  if (game.phase !== 'flying') return;
  game.elapsed += dt;
  game.noticeTime -= dt;
  game.flash = Math.max(0, game.flash - dt);
  if (game.parcel) {
    game.parcel.age += dt;
    if (game.parcel.age > game.parcel.impact.time) game.parcel = null;
  }
  const prev = { x: p.x, y: p.y, z: p.z };
  const wind = sampleCrosswind(game.route, game.elapsed, game.world.seed);
  const contact = advanceFlight(p, control, wind, game.world, dt, game.free);
  if (contact?.kind === 'strike') {
    tellPilot(game, contact.reason + '  ·  DAMAGE ' + Math.round(p.damage) + '%');
    game.events.push('strike');
  }
  if (p.damage >= 100) fail(game, 'AIRFRAME FAILURE');
  else if (contact?.kind === 'crash') fail(game, contact.reason);
  else if (contact?.kind === 'landing') completeLanding(game, contact);
  else {
    crossRingPlane(game, prev);
    const drop = nextMailField(game);
    if (drop && p.z > drop.z + drop.radius) fail(game, 'MISSED ' + drop.name, 'missed');
    if (p.z > AIRSTRIP.end && !game.free) fail(game, 'PASSED RUNWAY 36', 'missed');
  }
  game.points.damage = -Math.round(p.damage * 12) - game.retryCost;
}

export function navigationTarget(game) {
  const p = game.plane, field = nextMailField(game);
  const gate = game.rings[game.next];
  const target = field && game.next >= field.after ? { ...field, y: 61 }
    : gate ?? { x: AIRSTRIP.x, z: AIRSTRIP.start + 112, y: AIRSTRIP.y + 1.3 };
  const dx = target.x - p.x, dz = target.z - p.z;
  return { ...target, bearing: wrap(Math.atan2(dx, dz) - p.yaw), distance: Math.hypot(dx, dz) };
}
