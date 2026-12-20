// REDMESA POST — Canyon Mail Run: boot, the fixed-step loop, and screen flow.
// (Muse integration round, 2026-12-21: this file replaces the kit starter's
// Block Dodger main, which knew nothing of sorties. The simulation lives in
// flight.js + missions.js, the canyon in terrain.js + render-terrain.js, the
// aeroplane in render-aircraft.js, the instruments in render-hud.js, sound in
// audio.js and the controls in input.js — this file only wires them together.)
//
// Screens: title -> play (sorties 1-3, then free flight) with pause and
// debrief overlays. ?shot=cover|cockpit|approach|landed (with &seed=N) stages
// one deterministic frame from shots.js, paints it twice and sets
// window.__shotReady — the screenshots in the dossier are real renders.
import { CONTROLS, STEP } from './config.js';
import { readSeed } from './random.js';
import { createCanyon } from './terrain.js';
import { advanceSortie, releaseMail, retryLeg, scoreTotal, startSortie } from './missions.js';
import { renderCanyon } from './render-terrain.js';
import { drawChasePlane } from './render-aircraft.js';
import {
  drawBanner, drawCockpit, drawDebrief, drawEndOverlay, drawPanel,
  drawPauseOverlay, drawRouteMap, drawTitleOverlay,
} from './render-hud.js';
import { stageFlightView } from './shots.js';
import {
  ACT_CONFIRM, ACT_DROP, ACT_FLAPS, ACT_GEAR, ACT_MUTE, ACT_PAUSE,
  ACT_RETRY, ACT_VIEW, createInput,
} from './input.js';
import { createAudio } from './audio.js';

const params = new URLSearchParams(window.location.search);
const seed = readSeed(params);
const shot = params.get('shot');
const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
const world = createCanyon(seed);
world.seed = seed;
const audio = createAudio();

function announce(message) { status.textContent = message; }

function drawParcel(view, game) {
  const parcel = game.parcel;
  if (!parcel) return;
  const t = Math.min(1, parcel.age / Math.max(0.01, parcel.impact.time));
  const x = parcel.x + (parcel.impact.x - parcel.x) * t;
  const z = parcel.z + (parcel.impact.z - parcel.z) * t;
  const y = parcel.y * (1 - t * t);
  const q = view.point(x, Math.max(1.2, y), z);
  if (!q) return;
  const s = Math.max(2.2, q.scale * 1.5);
  ctx.fillStyle = '#ffdc2c';
  ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s);
  ctx.strokeStyle = '#643110';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(q.x - s / 2, q.y - s / 2, s, s);
}

function drawScene(game, settled = false) {
  const view = renderCanyon(ctx, game);
  drawParcel(view, game);
  if (!game.cockpit) drawChasePlane(ctx, view, game);
  if (game.cockpit) drawCockpit(ctx, game);
  else drawPanel(ctx, game);
  drawBanner(ctx, game);
  if (!game.cockpit) drawRouteMap(ctx, game);
  if (game.phase === 'landed' && (settled || game.rollout > 2.2 || game.plane.speed <= 0.01)) {
    drawDebrief(ctx, game);
  }
  if (game.phase === 'crash' || game.phase === 'missed') drawEndOverlay(ctx, game);
}

function drainEvents(game) {
  for (const event of game.events) {
    if (event === 'ring') audio.ring();
    else if (event === 'mail') audio.mail();
    else if (event === 'strike') audio.strike();
    else if (event === 'landing') audio.touchdown();
    else if (event === 'impact' || event === 'miss') audio.fail();
  }
  game.events.length = 0;
}

function runShot(name) {
  const game = stageFlightView(world, name);
  window.__game = game;
  let painted = 0;
  function paint() {
    drawScene(game, true);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = 'title';
  let game = stageFlightView(world, 'cover');
  let accumulator = 0;
  let last = performance.now();

  function startCampaign() {
    game = startSortie(world, 0, 0);
    window.__game = game;
    screen = 'play';
    announce('Sortie 1, Canyon Run. Fly the rings, then land on runway 36.');
  }

  function nextSortie() {
    const carried = game.carriedScore + scoreTotal(game);
    const index = Math.min(game.index + 1, 3);
    game = startSortie(world, index, carried);
    window.__game = game;
    announce(`Sortie ${index + 1}, ${game.route.name}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (!actions) return;
    audio.init();
    if (actions & ACT_MUTE) audio.toggleMute();
    if (screen === 'title') {
      if (actions & ACT_CONFIRM) startCampaign();
      return;
    }
    if (actions & ACT_PAUSE) {
      screen = screen === 'pause' ? 'play' : 'pause';
      announce(screen === 'pause' ? 'Paused.' : 'Flying.');
      return;
    }
    if (screen !== 'play') return;
    const p = game.plane;
    if (actions & ACT_GEAR) p.gear = !p.gear;
    if (actions & ACT_FLAPS) p.flaps = !p.flaps;
    if (actions & ACT_VIEW) game.cockpit = !game.cockpit;
    if (actions & ACT_DROP && game.phase === 'flying') releaseMail(game);
    if ((actions & (ACT_RETRY | ACT_CONFIRM)) && (game.phase === 'crash' || game.phase === 'missed')) {
      retryLeg(game);
      announce('Leg retry. Back at the last ring checkpoint.');
    } else if ((actions & ACT_CONFIRM) && game.phase === 'landed'
        && (game.rollout > 2.2 || p.speed <= 0.01)) {
      nextSortie();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, 0.25);
    last = now;
    handleActions();
    if (screen === 'play') {
      while (accumulator >= STEP) {
        advanceSortie(game, input.control(), STEP);
        accumulator -= STEP;
      }
      drainEvents(game);
      audio.update(game.plane, 0);
    } else {
      accumulator = 0;
    }
    drawScene(game);
    if (screen === 'title') drawTitleOverlay(ctx, game, CONTROLS);
    if (screen === 'pause') drawPauseOverlay(ctx);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play' && game.phase === 'flying') screen = 'pause';
  });
  announce('RedMesa Post. Press Enter to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
