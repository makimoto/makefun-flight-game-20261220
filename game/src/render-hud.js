// Instruments and every screen-fixed overlay. The rule that shapes this file
// (design-spec §3, thumbnail gate): no flight information is ever drawn over
// sky or terrain. Instruments live on a solid near-black panel, mission text
// on dark chips, and the ALT / SPD / HDG numerals are 46 px white — legible
// after the contact-sheet downscale to 768 px, identifiable at 384 px.
import { AIRSTRIP, PANEL, RAD, clamp, feet, heading, knots } from './config.js';
import { dropGuidance, landingGuidance, navigationTarget, onFinal, scoreTotal } from './missions.js';

const PANEL_BG = '#0a0e14';
const CREAM = '#fdf6df';
const AMBER = '#ffb52e';
const RED = '#ff3524';
const CYAN = '#37e6ff';

function dialFace(ctx, x, y, r, label) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#131a24'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#3d4a5c'; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r - 4, 0, Math.PI * 2);
  ctx.fillStyle = CREAM; ctx.fill();
  ctx.fillStyle = '#20242c';
  ctx.font = `700 ${Math.round(r * 0.26)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + r * 0.52);
}

function needle(ctx, x, y, r, fraction, color = '#20242c') {
  const a = -Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(a) * r * 0.18, y - Math.sin(a) * r * 0.18);
  ctx.lineTo(x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82);
  ctx.stroke();
  ctx.fillStyle = '#20242c';
  ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
}

function ticks(ctx, x, y, r, count) {
  ctx.strokeStyle = '#20242c';
  for (let i = 0; i <= count; i++) {
    const a = -Math.PI * 0.75 + (i / count) * Math.PI * 1.5;
    const inner = r * (i % 2 ? 0.72 : 0.62);
    ctx.lineWidth = i % 2 ? 1.4 : 2.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    ctx.lineTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86);
    ctx.stroke();
  }
}

function gaugeASI(ctx, x, y, r, p) {
  dialFace(ctx, x, y, r, 'AIRSPEED');
  ticks(ctx, x, y, r, 10);
  ctx.fillStyle = RED;
  ctx.beginPath(); ctx.arc(x, y, r - 4, -Math.PI * 0.75 + 0.28 * Math.PI * 1.5, -Math.PI * 0.75 + 0.34 * Math.PI * 1.5); ctx.lineTo(x, y); ctx.fill();
  needle(ctx, x, y, r, knots(p.speed) / 180);
}

function gaugeALT(ctx, x, y, r, p) {
  dialFace(ctx, x, y, r, 'ALTIMETER');
  ticks(ctx, x, y, r, 10);
  needle(ctx, x, y, r, (feet(p.y) % 1000) / 1000);
  needle(ctx, x, y, r * 0.66, feet(p.y) / 10000, AMBER);
}

function gaugeHorizon(ctx, x, y, r, p) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#131a24'; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.translate(x, y); ctx.rotate(-p.bank);
  const drop = clamp(p.pitch / RAD, -30, 30) * r / 26;
  ctx.fillStyle = '#2f8fe8'; ctx.fillRect(-r, -r + drop, r * 2, r * 2);
  ctx.fillStyle = '#8a5a26'; ctx.fillRect(-r, drop, r * 2, r * 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(-r * 0.7, drop - 1, r * 1.4, 2);
  for (const d of [-20, -10, 10, 20]) {
    ctx.fillRect(-r * 0.22, drop + d * r / 26 - 1, r * 0.44, 2);
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = 3; ctx.strokeStyle = '#3d4a5c'; ctx.stroke();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.18, y); ctx.lineTo(x, y + r * 0.14);
  ctx.lineTo(x + r * 0.18, y); ctx.lineTo(x + r * 0.55, y);
  ctx.stroke();
}

function gaugeCompass(ctx, x, y, r, p) {
  dialFace(ctx, x, y, r, 'HEADING');
  const hdg = heading(p.yaw);
  ctx.fillStyle = '#20242c';
  ctx.font = `700 ${Math.round(r * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [deg, txt] of [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']]) {
    const a = (deg - hdg) * RAD - Math.PI / 2;
    ctx.fillText(txt, x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66);
  }
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.92); ctx.lineTo(x - 5, y - r * 0.68); ctx.lineTo(x + 5, y - r * 0.68);
  ctx.fill();
}

function gaugeVSI(ctx, x, y, r, p) {
  dialFace(ctx, x, y, r, 'VERT SPD');
  ticks(ctx, x, y, r, 8);
  needle(ctx, x, y, r, 0.5 + clamp(p.vertical * 196.85 / 2000, -0.5, 0.5));
}

function gaugeRPM(ctx, x, y, r, p) {
  dialFace(ctx, x, y, r, 'RPM ×100');
  ticks(ctx, x, y, r, 10);
  needle(ctx, x, y, r, (6 + p.throttle * 21) / 30);
}

function readout(ctx, x, y, label, value, unit) {
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#8fa6bd';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(label, x, y - 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 46px ui-monospace, Menlo, monospace';
  ctx.fillText(value, x, y + 14);
  const w = ctx.measureText(value).width;
  ctx.fillStyle = '#8fa6bd';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(unit, x + w + 8, y + 22);
}

function barMeter(ctx, x, y, w, label, fraction, color) {
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#8fa6bd';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(label, x, y - 9);
  ctx.fillStyle = '#232d3b'; ctx.fillRect(x, y + 2, w, 10);
  ctx.fillStyle = color; ctx.fillRect(x, y + 2, w * clamp(fraction, 0, 1), 10);
}

function lamp(ctx, x, y, text, on, color) {
  ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fillStyle = on ? color : '#232d3b'; ctx.fill();
  ctx.fillStyle = on ? '#ffffff' : '#5c6d82';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 12, y);
}

export function drawPanel(ctx, game) {
  const p = game.plane;
  ctx.fillStyle = PANEL_BG;
  ctx.fillRect(0, PANEL, 1280, 720 - PANEL);
  ctx.fillStyle = '#1d2836';
  ctx.fillRect(0, PANEL, 1280, 3);
  const cy = PANEL + 78, r = 56;
  gaugeASI(ctx, 74, cy, r, p);
  gaugeHorizon(ctx, 196, cy, r, p);
  gaugeALT(ctx, 318, cy, r, p);
  readout(ctx, 404, cy, 'ALT', String(feet(p.y)).padStart(4, '0'), 'FT');
  readout(ctx, 598, cy, 'SPD', String(knots(p.speed)).padStart(3, '0'), 'KT');
  readout(ctx, 756, cy, 'HDG', String(heading(p.yaw)).padStart(3, '0'), '°');
  barMeter(ctx, 928, PANEL + 34, 150, 'FUEL', p.fuel / 100, p.fuel < 20 ? RED : '#57d977');
  barMeter(ctx, 928, PANEL + 76, 150, 'DAMAGE', p.damage / 100, p.damage > 60 ? RED : AMBER);
  lamp(ctx, 928, PANEL + 122, 'GEAR', p.gear, '#57d977');
  lamp(ctx, 1012, PANEL + 122, 'FLAPS', p.flaps, CYAN);
  lamp(ctx, 1104, PANEL + 122, 'BRAKE', false, AMBER);
  if (p.stall) {
    ctx.fillStyle = RED;
    ctx.fillRect(1104, PANEL + 18, 148, 40);
    ctx.fillStyle = '#fff';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('STALL', 1178, PANEL + 39);
  } else if (onFinal(game) && !p.gear) {
    ctx.fillStyle = AMBER;
    ctx.fillRect(1104, PANEL + 18, 148, 40);
    ctx.fillStyle = '#191104';
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('GEAR UP', 1178, PANEL + 39);
  }
  ctx.fillStyle = '#8fa6bd';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`SCORE ${game.carriedScore + scoreTotal(game)}`, 1264, PANEL + 140);
}

function chip(ctx, x, y, w, h, fill = 'rgba(8,12,20,0.88)') {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
}

export function drawBanner(ctx, game) {
  ctx.font = '800 25px system-ui, sans-serif';
  const target = game.free ? 'FREE FLIGHT' : `RING ${Math.min(game.next + 1, game.rings.length)}/${game.rings.length}`;
  const text = `SORTIE ${game.index + 1} — ${game.route.name} · ${target}`;
  chip(ctx, 16, 14, ctx.measureText(text).width + 30, 52);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 30, 41);
  if (game.noticeTime > 0 && game.notice) {
    const w = Math.max(300, game.notice.length * 13.5 + 36);
    chip(ctx, 640 - w / 2, 76, w, 44, 'rgba(8,20,28,0.92)');
    ctx.fillStyle = CYAN;
    ctx.font = '800 23px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(game.notice, 640, 99);
  }
  const guide = dropGuidance(game);
  if (guide && game.phase === 'flying') {
    chip(ctx, 640 - 235, 128, 470, 42, guide.ready ? 'rgba(120,20,8,0.92)' : 'rgba(8,12,20,0.85)');
    ctx.fillStyle = guide.ready ? '#ffffff' : AMBER;
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(guide.armed ? `MAIL DROP — ${guide.field.name} · ERR ${Math.round(guide.error)} M` : `MAIL DROP AFTER RING ${guide.field.after}`, 640, 150);
  }
  if (game.phase === 'flying' && onFinal(game)) {
    const lg = landingGuidance(game.plane);
    if (game.plane.z > AIRSTRIP.start - 1500) {
      chip(ctx, 640 - 170, 128, 340, 42);
      ctx.fillStyle = lg.flare ? '#57d977' : '#fff';
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lg.flare ? 'FLARE — HOLD IT OFF' : `FINAL · RWY 36 · PAPI ${lg.reds} RED`, 640, 150);
    }
  }
}

export function drawRouteMap(ctx, game) {
  const x0 = 1064, y0 = 14, w = 200, h = 132;
  chip(ctx, x0, y0, w, h);
  const sx = (x) => x0 + 14 + (x + 620) / 2200 * (w - 28);
  const sz = (z) => y0 + h - 12 - (z + 950) / 5000 * (h - 24);
  ctx.strokeStyle = '#19b8b0'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let z = -900; z <= 4050; z += 150) {
    const cx = [60, 8, -37, -129, -169, -115, -9, 60, 88, 54, -125, -181, -82, 126][Math.max(0, Math.min(13, Math.floor((z + 900) / 380)))];
    const px = sx(cx), py = sz(z);
    if (z === -900) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  game.rings.forEach((ring, i) => {
    ctx.beginPath(); ctx.arc(sx(ring.x), sz(ring.z), i === game.next ? 5.5 : 3.6, 0, Math.PI * 2);
    ctx.fillStyle = i < game.next ? CYAN : i === game.next ? '#ffffff' : '#5c7d94';
    ctx.fill();
  });
  ctx.fillStyle = '#ffd21f';
  ctx.fillRect(sx(AIRSTRIP.x) - 2, sz(AIRSTRIP.start), 4, sz(AIRSTRIP.end) - sz(AIRSTRIP.start));
  const nav = navigationTarget(game);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(sx(nav.x), sz(nav.z), 8, 0, Math.PI * 2); ctx.stroke();
  const p = game.plane;
  ctx.save();
  ctx.translate(sx(p.x), sz(p.z)); ctx.rotate(p.yaw);
  ctx.fillStyle = '#ffd21f';
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#cfe3f2';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`TGT ${Math.round(nav.distance)} M`, x0 + 12, y0 + 13);
}

export function drawCockpit(ctx, game) {
  const p = game.plane;
  // Panel first (the first version painted it over the yoke), then the
  // windscreen frame, then gauges, then the yoke on top of everything.
  ctx.fillStyle = PANEL_BG;
  ctx.fillRect(0, PANEL - 64, 1280, 64 + (720 - PANEL));
  ctx.strokeStyle = '#0b0e13';
  ctx.lineWidth = 22;
  ctx.strokeRect(4, 4, 1272, PANEL - 66);
  ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(238, PANEL - 64); ctx.lineTo(392, 24); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1042, PANEL - 64); ctx.lineTo(888, 24); ctx.stroke();
  const cy = PANEL + 40, r = 44;
  gaugeASI(ctx, 90, cy + 38, r, p);
  gaugeHorizon(ctx, 196, cy + 38, r, p);
  gaugeALT(ctx, 302, cy + 38, r, p);
  gaugeCompass(ctx, 408, cy + 38, r, p);
  gaugeVSI(ctx, 514, cy + 38, r, p);
  gaugeRPM(ctx, 620, cy + 38, r, p);
  readout(ctx, 716, cy + 38, 'ALT', String(feet(p.y)).padStart(4, '0'), 'FT');
  readout(ctx, 908, cy + 38, 'SPD', String(knots(p.speed)).padStart(3, '0'), 'KT');
  readout(ctx, 1064, cy + 38, 'HDG', String(heading(p.yaw)).padStart(3, '0'), '°');
  // Yoke last, on top of the panel: column plus a two-grip wheel that follows
  // bank (x) and pitch (y) so the control state reads in the cockpit shot.
  ctx.strokeStyle = '#1a212c'; ctx.lineWidth = 14; ctx.lineCap = 'round';
  const yokeX = 640 + p.bank / RAD * 1.15, yokeY = PANEL + 66 + clamp(p.pitch / RAD, -20, 20) * 0.8;
  ctx.beginPath(); ctx.moveTo(640, 720); ctx.lineTo(yokeX, yokeY + 20); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(yokeX - 58, yokeY - 8); ctx.quadraticCurveTo(yokeX - 62, yokeY + 26, yokeX - 26, yokeY + 24);
  ctx.moveTo(yokeX + 58, yokeY - 8); ctx.quadraticCurveTo(yokeX + 62, yokeY + 26, yokeX + 26, yokeY + 24);
  ctx.stroke();
  ctx.fillStyle = '#0d1117';
  ctx.beginPath(); ctx.arc(yokeX, yokeY + 8, 13, 0, Math.PI * 2); ctx.fill();
}

export function drawDebrief(ctx, game) {
  chip(ctx, 340, 120, 600, 330, 'rgba(8,12,20,0.94)');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#57d977';
  ctx.font = '800 37px system-ui, sans-serif';
  ctx.fillText(`TOUCHDOWN — ${game.touchdown?.rating ?? '—'}`, 640, 168);
  ctx.fillStyle = '#fff';
  ctx.font = '800 27px system-ui, sans-serif';
  ctx.fillText(`SORTIE ${game.index + 1} COMPLETE`, 640, 208);
  const rows = [
    ['RINGS', game.points.rings], ['MAIL DROPS', game.points.drops],
    ['LANDING', game.points.landing], ['FUEL SAVED', game.points.fuel],
    ['DAMAGE / RETRIES', game.points.damage],
  ];
  ctx.font = '700 23px system-ui, sans-serif';
  rows.forEach(([label, value], i) => {
    ctx.fillStyle = '#8fa6bd'; ctx.textAlign = 'left';
    ctx.fillText(label, 400, 258 + i * 34);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'right';
    ctx.fillText(String(value), 880, 258 + i * 34);
  });
  ctx.fillStyle = CYAN;
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`TOTAL ${game.carriedScore + scoreTotal(game)}  ·  ENTER — NEXT SORTIE`, 640, 428);
}

export function drawEndOverlay(ctx, game) {
  chip(ctx, 390, 190, 500, 190, 'rgba(20,8,8,0.93)');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = RED;
  ctx.font = '800 36px system-ui, sans-serif';
  ctx.fillText(game.phase === 'crash' ? 'CRASHED' : 'SORTIE FAILED', 640, 240);
  ctx.fillStyle = '#fff';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText(game.reason ?? '', 640, 286);
  ctx.fillStyle = '#8fa6bd';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('R — RETRY LEG (−75)   ·   ENTER — RETRY', 640, 336);
}

export function drawTitleOverlay(ctx, game, controls) {
  chip(ctx, 300, 54, 680, 470, 'rgba(8,12,20,0.92)');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd21f';
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillText('REDMESA POST', 640, 108);
  ctx.fillStyle = CYAN;
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('— CANYON MAIL RUN —', 640, 146);
  ctx.fillStyle = '#fff';
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText(game.route.briefing, 640, 184);
  ctx.font = '600 17px system-ui, sans-serif';
  controls.forEach(([keys, what], i) => {
    ctx.fillStyle = '#ffd21f'; ctx.textAlign = 'right';
    ctx.fillText(keys, 616, 224 + i * 27);
    ctx.fillStyle = '#dfe9f2'; ctx.textAlign = 'left';
    ctx.fillText(what, 664, 224 + i * 27);
  });
  ctx.fillStyle = '#57d977';
  ctx.font = '800 25px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ENTER — FLY SORTIE 1', 640, 486);
}

export function drawPauseOverlay(ctx) {
  chip(ctx, 440, 210, 400, 130, 'rgba(8,12,20,0.92)');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillText('PAUSED', 640, 256);
  ctx.fillStyle = '#8fa6bd';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText('P — RESUME', 640, 302);
}
