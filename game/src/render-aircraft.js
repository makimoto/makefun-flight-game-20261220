// The Mesa Hawk MH-1 in chase view (Muse revision round, 2026-12-21).
// The first version projected every part through the terrain camera and the
// fuselage quads folded inside-out at chase distance — the aeroplane read as
// a black slab. This version anchors on the projected centre (view.point) and
// draws a proper rear-three-quarter aircraft in screen space: nose away from
// the camera, tail toward it, wingspan scaled from the camera's own scale so
// the staged cover frame keeps the design contract (~35% of frame width).
// Bank rolls the whole aircraft; pitch stretches it slightly; the gear,
// canopy, cowl, prop disc and nav lights are separate parts so the machine
// reads as built, not stamped.
import { clamp } from './config.js';

const YELLOW = '#ffd21f';
const YELLOW_DEEP = '#f0a90a';
const DARK = '#191922';
const COWL = '#2b2b33';
const CANOPY = '#bfe9ff';

export function drawChasePlane(ctx, view, game) {
  const p = game.plane;
  const centre = view.point(p.x, p.y, p.z);
  if (!centre) return;
  const wingspan = clamp(13.2 * centre.scale * 1.42, 250, 540);
  const length = wingspan * 0.60;
  ctx.save();
  ctx.translate(centre.x, centre.y);
  ctx.rotate(-p.bank * 0.55);
  ctx.scale(1, 1 - Math.sin(p.pitch) * 0.22);
  const W = wingspan, L = length;

  // Tailplane (closest to the camera, lowest on screen) and fin.
  ctx.fillStyle = YELLOW_DEEP;
  ctx.beginPath();
  ctx.roundRect(-W * 0.185, L * 0.36, W * 0.37, L * 0.085, 6);
  ctx.fill();
  ctx.fillStyle = DARK;
  ctx.beginPath();
  ctx.moveTo(0, L * 0.16);
  ctx.lineTo(-W * 0.028, L * 0.44);
  ctx.lineTo(W * 0.028, L * 0.44);
  ctx.closePath();
  ctx.fill();

  // Main wing: one long low wing with a shaded trailing edge and tip tanks
  // of light. Drawn before the fuselage so the body sits on top of it.
  ctx.fillStyle = YELLOW;
  ctx.beginPath();
  ctx.roundRect(-W / 2, -L * 0.05, W, L * 0.17, 10);
  ctx.fill();
  ctx.fillStyle = YELLOW_DEEP;
  ctx.beginPath();
  ctx.roundRect(-W / 2, L * 0.055, W, L * 0.065, 8);
  ctx.fill();
  // Wing walk / panel lines.
  ctx.strokeStyle = 'rgba(120,70,0,0.35)';
  ctx.lineWidth = 2;
  for (const fx of [-0.32, -0.16, 0.16, 0.32]) {
    ctx.beginPath();
    ctx.moveTo(W * fx, -L * 0.045);
    ctx.lineTo(W * fx, L * 0.115);
    ctx.stroke();
  }

  // Fuselage: tapered from the cowl (far, top) to the tail post (near,
  // bottom). Yellow with the black cheatline running its full length.
  const body = ctx.createLinearGradient(0, -L * 0.52, 0, L * 0.46);
  body.addColorStop(0, '#ffdf4d');
  body.addColorStop(0.55, YELLOW);
  body.addColorStop(1, YELLOW_DEEP);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-W * 0.035, -L * 0.52);
  ctx.lineTo(W * 0.035, -L * 0.52);
  ctx.lineTo(W * 0.062, L * 0.30);
  ctx.lineTo(W * 0.030, L * 0.46);
  ctx.lineTo(-W * 0.030, L * 0.46);
  ctx.lineTo(-W * 0.062, L * 0.30);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = DARK;
  ctx.fillRect(-W * 0.058, -L * 0.10, W * 0.020, L * 0.52);
  ctx.fillRect(W * 0.038, -L * 0.10, W * 0.020, L * 0.52);

  // Canopy bubble, framed, just ahead of the wing.
  ctx.fillStyle = CANOPY;
  ctx.beginPath();
  ctx.ellipse(0, -L * 0.17, W * 0.037, L * 0.115, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = DARK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-W * 0.037, -L * 0.17);
  ctx.lineTo(W * 0.037, -L * 0.17);
  ctx.stroke();

  // Radial cowl band and the propeller disc, edge-on at the nose.
  ctx.fillStyle = COWL;
  ctx.beginPath();
  ctx.roundRect(-W * 0.040, -L * 0.545, W * 0.080, L * 0.075, 5);
  ctx.fill();
  ctx.save();
  ctx.translate(0, -L * 0.545);
  ctx.fillStyle = `rgba(235,242,248,${0.16 + p.throttle * 0.16})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, W * 0.105, L * 0.035, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15,15,20,0.6)';
  ctx.lineWidth = 3;
  const a = p.prop;
  ctx.beginPath();
  ctx.moveTo(Math.cos(a) * -W * 0.10, Math.sin(a) * -L * 0.03);
  ctx.lineTo(Math.cos(a) * W * 0.10, Math.sin(a) * L * 0.03);
  ctx.stroke();
  ctx.fillStyle = '#0e0e13';
  ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Taildragger gear: spatted mains under the wing, tiny tail wheel.
  if (p.gearView > 0.25) {
    ctx.save();
    ctx.globalAlpha = clamp((p.gearView - 0.25) / 0.75, 0, 1);
    for (const side of [-1, 1]) {
      const gx = side * W * 0.115;
      ctx.strokeStyle = DARK;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(gx * 0.6, L * 0.10); ctx.lineTo(gx, L * 0.235); ctx.stroke();
      ctx.fillStyle = YELLOW;
      ctx.beginPath(); ctx.ellipse(gx, L * 0.225, W * 0.020, L * 0.052, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0c0c10';
      ctx.beginPath(); ctx.arc(gx, L * 0.265, W * 0.016, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#0c0c10';
    ctx.beginPath(); ctx.arc(0, L * 0.475, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Navigation lights at the wingtips.
  for (const [fx, color] of [[-0.5, '#ff2d20'], [0.5, '#2dff5a']]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(W * fx, L * 0.03, 4.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Ring-pass flash ring around the aircraft (screen space, unrotated).
  if (game.flash > 0.25) {
    ctx.save();
    ctx.globalAlpha = (game.flash - 0.25) * 1.5;
    ctx.strokeStyle = '#aefcff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, wingspan * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
