import { AIRSTRIP, clamp, lerp, wrap } from './config.js';
import { canyonSection, MAIL_FIELDS, surfaceAt } from './terrain.js';
import { landingGuidance, nextMailField } from './missions.js';
import { seededRandom } from './random.js';

export function renderCanyon(ctx, game) {
  const view = makeFlightCamera(ctx, game);
  ctx.save();
  ctx.translate(640, view.horizon);
  ctx.rotate(-view.roll);
  ctx.translate(-640, -view.horizon);
  drawDesertSky(ctx, view, game);
  const scenery = sceneryFor(game.world);
  paintRiverAndRailway(view, scenery);
  paintLongShadows(view, game);
  const visible = [];
  for (const rock of game.world.buttes) {
    const d = view.depth(rock.x, rock.z), size = Math.max(rock.w, rock.d);
    if (!view.visible(rock.x, rock.z, size * 1.32) || d > 4900) continue;
    visible.push([d - .28 * size, 'rock', rock]);
  }
  for (const building of game.world.buildings) {
    if (view.visible(building.x, building.z, 46)) {
      visible.push([view.depth(building.x, building.z), 'building', building]);
    }
  }
  for (const item of scenery.plants) {
    const d = view.depth(item.x, item.z);
    if (d > 0 && d < 1400 && view.visible(item.x, item.z, 9)) visible.push([d, 'plant', item]);
  }
  if (game.index === 1) {
    for (const field of MAIL_FIELDS) visible.push([view.depth(field.x, field.z), 'mail', field]);
  }
  for (const ring of game.rings.slice(game.next, game.next + 3)) {
    visible.push([view.depth(ring.x, ring.z), 'ring', ring]);
  }
  visible.sort((a, b) => b[0] - a[0]);
  for (const [d, type, item] of visible) {
    if (type === 'rock') {
      drawSandstone(view, item, d, game.index);
      if (item.fixedTop && view.y > item.height) drawPlateauRunway(view, game);
    } else if (type === 'building') drawFrontierBuilding(view, item);
    else if (type === 'plant') drawDesertPlant(view, item);
    else if (type === 'ring') drawRouteRing(view, item, game);
    else drawMailField(view, item, game);
  }
  drawGroundShadow(view, game.plane);
  ctx.restore();
  return view;
}

// Project in camera space before banking the drawing surface. Clip each face
// at the near plane so the runway and cliffs continue under the camera.
export function makeFlightCamera(ctx, game) {
  const p = game.plane;
  const cockpit = game.cockpit;
  const yaw = cockpit ? p.yaw : p.camera.yaw;
  const pitch = cockpit ? p.pitch : p.camera.pitch;
  const roll = cockpit ? p.bank * .86 : p.camera.roll;
  const landing = cockpit ? 0 : p.gearView;
  const back = cockpit ? 0 : 24 + landing * 8;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const x = p.x - sin * back, z = p.z - cos * back;
  const y = p.y + (cockpit ? .75 : 6.2 + landing * 7.4 - pitch * 11);
  const horizon = (cockpit ? 194 : 207 - landing * 10) + pitch * (cockpit ? 520 : 335);
  const focal = cockpit ? 724 : 764;
  const near = 1.8;
  function depth(px, pz) { return (pz - z) * cos + (px - x) * sin; }
  function side(px, pz) { return (px - x) * cos - (pz - z) * sin; }
  function visible(px, pz, r) {
    const d = depth(px, pz);
    return d > -r && Math.abs(side(px, pz)) < d * (cockpit ? 1.22 : .98) + 1.65 * r;
  }
  function point(px, py, pz) {
    const d = depth(px, pz);
    if (d < near) return null;
    const scale = focal / d;
    return { x: 640 + side(px, pz) * scale, y: horizon + (y - py) * scale, scale };
  }

  // Reuse projection buffers for the thousands of small rock and rail faces.
  const xs = new Float64Array(128), ys = new Float64Array(128);
  function poly(color, vertices, seam = false) {
    let prev = vertices[vertices.length - 1], last = depth(prev[0], prev[2]);
    let n = 0, reject = 15;
    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[i], d = depth(a[0], a[2]);
      if ((d >= near) !== (last >= near)) {
        const t = (near - last) / (d - last);
        xs[n] = 640 + side(lerp(prev[0], a[0], t), lerp(prev[2], a[2], t)) * focal / near;
        ys[n++] = horizon + (y - lerp(prev[1], a[1], t)) * focal / near;
        reject = 0;
      }
      if (d >= near) {
        const sx = 640 + side(a[0], a[2]) * focal / d;
        const sy = horizon + (y - a[1]) * focal / d;
        xs[n] = sx;
        ys[n++] = sy;
        reject &= (sx < -270 ? 1 : sx > 1550 ? 2 : 0) | (sy < -580 ? 4 : sy > 1100 ? 8 : 0);
      }
      last = d;
      prev = a;
    }
    if (n < 3 || reject) return;
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0]);
    for (let i = 1; i < n; i++) ctx.lineTo(xs[i], ys[i]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (seam) {
      ctx.strokeStyle = color;
      ctx.lineWidth = .76;
      ctx.stroke();
    }
  }
  function rect(color, left, right, h, start, end) {
    poly(color, [[left,h,start], [right,h,start], [right,h,end], [left,h,end]]);
  }
  function line(color, width, a, b) {
    const u = point(...a), v = point(...b);
    if (!u || !v) return;
    ctx.beginPath();
    ctx.moveTo(u.x, u.y);
    ctx.lineTo(v.x, v.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  return { ctx, x, y, z, yaw, horizon, roll, focal, point, depth, visible, poly, rect, line };
}

function drawDesertSky(ctx, v, game) {
  const late = game.index === 2;
  const sky = ctx.createLinearGradient(0, v.horizon - 286, 0, v.horizon);
  sky.addColorStop(0, late ? '#113b98' : '#0446ac');
  sky.addColorStop(.54, late ? '#066cd3' : '#037feb');
  sky.addColorStop(1, late ? '#25a6ef' : '#22b7ff');
  ctx.fillStyle = sky;
  ctx.fillRect(-800, -1150, 3000, 2450);
  // Small banks of sharply lit cumulus, anchored to the horizon.
  for (let i = 0; i < 14; i++) {
    const a = wrap(i * .45 - .10 - v.yaw);
    if (Math.abs(a) > 1.38) continue;
    ctx.save();
    ctx.translate(640 + Math.tan(a) * v.focal, v.horizon - 56 - (i * 53 % 116));
    const size = .49 + ((i * 13 + 6) % 8) * .092;
    ctx.scale(size, size);
    ctx.beginPath();
    ctx.moveTo(-116, 0);
    ctx.bezierCurveTo(-94,-9,-84,-5,-77,-14);
    ctx.quadraticCurveTo(-59,-30,-40,-23);
    ctx.bezierCurveTo(-34,-65,27,-81,38,-33);
    ctx.quadraticCurveTo(71,-42,82,-17);
    ctx.lineTo(125,-4);
    ctx.lineTo(66,1);
    ctx.lineTo(31,5);
    ctx.closePath();
    ctx.fillStyle = late ? '#ffdb9b' : '#fffdf1';
    ctx.fill();
    ctx.fillStyle = late ? '#ffb171' : '#a2defa';
    ctx.beginPath();
    ctx.moveTo(-116,0);
    ctx.lineTo(-48,-9);
    ctx.lineTo(-15,-6);
    ctx.lineTo(33,-16);
    ctx.lineTo(86,-6);
    ctx.lineTo(125,-4);
    ctx.lineTo(31,5);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = late ? '#e97730' : '#f99a44';
  ctx.fillRect(-800, v.horizon - 1, 3000, 1400);
  const shift = ((v.yaw * 764) % 1880 + 1880) % 1880;
  for (let i = -1; i <= 2; i++) {
    const x = i * 1880 - shift;
    ctx.beginPath();
    ctx.moveTo(x, v.horizon);
    for (const [u,h] of [[0,9],[130,15],[181,39],[190,78],[268,78],[281,42],[357,18],
      [461,14],[500,35],[527,37],[538,67],[575,67],[579,43],[610,31],[654,30],[711,11],
      [837,5],[905,22],[916,51],[980,51],[993,28],[1090,17],[1281,18],[1312,37],
      [1325,86],[1373,86],[1384,45],[1410,40],[1425,55],[1490,55],[1502,26],[1660,13],[1880,9]]) {
      ctx.lineTo(x + u, v.horizon - h);
    }
    ctx.lineTo(x + 1880, v.horizon + 2);
    ctx.fillStyle = late ? '#992f30' : '#b94635';
    ctx.fill();
  }
}

// Facing the sun exposes ochre ledges. North faces stay red-violet.
const rockTones = [
  ['#c35432','#a33223','#ea6c2b','#b03b28','#d64e27','#ed802d','#a03425','#d35b2b','#f27b2c','#b53724','#85272a','#e67738'],
  ['#f18739','#dc5324','#ffa543','#ed6120','#ff8d30','#ffac48','#ed591e','#ff7624','#ffad50','#fd7223','#c74323','#ffa942'],
  ['#963536','#712737','#b94532','#852335','#9f3331','#c2502e','#772538','#973039','#be5036','#942636','#682037','#ae3b31'],
];

function drawSandstone(v, rock, distance, index) {
  const layers = rock.layers, n = layers[0].length;
  const far = distance > 1850 && !rock.fixedTop;
  const bands = far ? [0, 2, 5, 7, 10, 12] : [0,1,2,3,4,5,6,7,8,9,10,11,12];
  // Face normals and the rising shelves both matter when viewing from above.
  const faces = [];
  for (let i = 0; i < n; i++) {
    const a = layers[0][i], b = layers[0][(i + 1) % n];
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const light = (-dz * .88 + dx * .48) / Math.hypot(dx, dz);
    const tone = light > .5 ? 1 : light < -.14 ? 2 : 0;
    faces.push({ i, tone, d: v.depth(a[0] + dx / 2, a[2] + dz / 2) });
  }
  faces.sort((a,b) => b.d - a.d);
  const cap = index === 2 ? '#ff9137' : ['#ffac55','#ffb950','#ff9b3c'][rock.style];
  for (const face of faces) {
    const i = face.i, j = (i + 1) % n;
    const stripes = rockTones[face.tone];
    for (let k = 0; k < bands.length - 1; k++) {
      const level = bands[k], next = bands[k + 1];
      const a = layers[level][i], b = layers[level][j], c = layers[next][j], d = layers[next][i];
      const dx = b[0] - a[0], dz = b[2] - a[2], dy = d[1] - a[1];
      const front = (dz * (v.x - a[0]) - dx * (v.z - a[2])) * dy
        + (dx * (d[2] - a[2]) - dz * (d[0] - a[0])) * (v.y - a[1]);
      if (front <= 0) continue;
      const color = next === 12 && face.tone === 1 ? cap : stripes[level];
      v.poly(color, [a,b,c,d], true);
      if (!far && level === 6 && (i + rock.style) % 3 !== 1) {
        const lip = (t, u) => a.map((_, m) => lerp(lerp(a[m], b[m], t), lerp(d[m], c[m], t), u));
        v.poly('#6e192948', [lip(.05,1), lip(.19,1), lip(.22,.45), lip(.16,.56), lip(.12,.08)]);
        v.poly('#ffbc692b', [lip(.7,.01), lip(.8,.01), lip(.82,1), lip(.77,1)]);
      }
    }
  }
  if (v.y >= rock.height) {
    const rim = layers.at(-1);
    v.poly(cap, rim, true);
    if (!far) {
      v.poly(index === 2 ? '#e7612c' : '#f38739',
        rim.map(([x,y,z]) => [lerp(x, rock.x, .13), y, lerp(z, rock.z, .1)]));
    }
  }
}

function paintLongShadows(v, game) {
  const scale = game.index === 2 ? 1.15 : game.index === 1 ? .64 : .32;
  for (const b of game.world.buttes) {
    if (!v.visible(b.x, b.z, Math.max(b.w,b.d) + b.height) || v.depth(b.x,b.z) > 2000) continue;
    const rim = b.layers.at(-1);
    v.poly('#922d403e', rim.map(([x,y,z]) => [x + y * scale, 0, z + y * scale * .54]));
  }
}

const sceneryCache = new WeakMap();

function sceneryFor(world) {
  if (sceneryCache.has(world)) return sceneryCache.get(world);
  const rng = seededRandom(world.seed + 131), plants = [], strips = [];
  // A railroad hugs the west bank, crosses a trestle and runs past town.
  function station(z) {
    const [river, half] = canyonSection(z);
    const track = z < 1300 ? river - half - 43 : z < 1640 ? lerp(-271, 104, (z - 1300) / 340)
      : z < 2000 ? lerp(104, 192, (z - 1640) / 360) : river + half + 37;
    return { z, river, half, track };
  }
  for (let z = -3000; z < 6100; z += 40) {
    const a = station(z), b = station(z + 40);
    const glints = Array.from({length: 4}, () => [rng(-.9,.85), rng(1,39), rng(2,12)]);
    strips.push({ a, b, glints });
    for (let n = 0; n < 7; n++) {
      const side = rng() < .5 ? -1 : 1;
      const x = a.river + side * (a.half + rng(12, 325));
      if (Math.abs(a.track - x) < 13 || (z > 1620 && z < 1950 && x > 80) ||
          (z > 380 && z < 560 && x > 135) || (z > 2500 && z < 4200 && x > 240)) continue;
      const height = rng(2, 9);
      plants.push({ x, z: z + rng(0,40), height, type: rng() });
    }
  }
  const result = { strips, plants };
  sceneryCache.set(world, result);
  return result;
}

function paintRiverAndRailway(v, { strips }) {
  for (const {a, b, glints} of strips) {
    const d = v.depth(a.river, a.z);
    if (d < -240 || d > 3900 || !v.visible(a.river, a.z, 310)) continue;
    const band = (color, w, h = 0) => v.poly(color, [
      [a.river-a.half*w,h,a.z], [a.river+a.half*w,h,a.z],
      [b.river+b.half*w,h,b.z], [b.river-b.half*w,h,b.z],
    ], true);
    band('#e67136', 1.43);
    band('#ab6737', 1.16);
    band('#ffca68', 1.10);
    band('#94f2d1', 1.01);
    band('#00cfca', .97);
    band('#009fae', .74);
    band('#00babb', .59);
    if (d > 1500) continue;
    for (const [u, offset, len] of glints) {
      const x = lerp(a.river, b.river, offset / 40) + a.half * u;
      v.rect('#acfff0', x - len, x + len, .1, a.z + offset, a.z + offset + .84);
    }
  }
  v.rect('#d56132', 191, 361, .1, 1696, 1945);
  v.rect('#ffc16b', 262, 290, .2, 1610, 2000);
  v.rect('#ffbf60', 137, 377, .2, 1778, 1798);
  for (const { a,b } of strips) {
    const d = v.depth(a.track, a.z);
    if (d < -60 || d > 2400 || !v.visible(a.track, a.z, 66)) continue;
    const bridge = a.z >= 1360 && a.z < 1600;
    const y = bridge ? 5 : 1;
    const trackBand = (color, l, r, h) => v.poly(color, [
      [a.track+l,h,a.z], [a.track+r,h,a.z], [b.track+r,h,b.z], [b.track+l,h,b.z],
    ], true);
    if (bridge) {
      trackBand('#046880', -1, 18, .25);
      v.poly('#583233', [[a.track-8,5,a.z],[b.track-8,5,b.z],[b.track-8,1,b.z],[a.track-8,1,a.z]]);
    }
    trackBand(bridge ? '#342638' : '#894836', -8, 8, y);
    if (d < 940) {
      for (let n = 0; n < 40; n += 5) {
        const x = lerp(a.track,b.track,n/40);
        v.rect('#c28254', x - 6, x + 6, y + .2, a.z + n, a.z + n + 2);
      }
    }
    for (const side of [-3,3]) trackBand('#f8d79c', side - .65, side + .65, y + .3);
  }
}

function drawDesertPlant(v, plant) {
  const { x,z,height:h,type } = plant;
  const q = v.point(x, 0, z);
  if (!q || q.y > 900 || q.y < -200) return;
  const s = q.scale * h, ctx = v.ctx;
  if (s < 1.35) return;
  v.poly('#a73727', [[x-h*.3,0,z], [x+h,0,z+h*.45], [x+h*.44,0,z-h*.37]]);
  if (type < .42) {
    v.poly('#ba4525', [[x-h,0,z],[x-.4*h,h*.58,z],[x+h*.33,h*.48,z],[x+h,0,z]]);
    v.poly('#e86623', [[x-h,0,z],[x-.4*h,h*.58,z],[x+.2*h,h*.48,z],[x,0,z]]);
  } else if (type < .7) {
    ctx.fillStyle = '#496337';
    ctx.beginPath();
    ctx.ellipse(q.x,q.y-.33*s,s*.8,s*.44,0,0,Math.PI*2);
    ctx.fill();
    ctx.fillStyle = '#93a43b';
    ctx.beginPath();
    ctx.ellipse(q.x-.18*s,q.y-.49*s,s*.51,s*.33,0,0,Math.PI*2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#255340';
    ctx.lineWidth = Math.max(.9, s*.16);
    ctx.beginPath();
    ctx.moveTo(q.x,q.y);
    ctx.lineTo(q.x,q.y-s);
    ctx.moveTo(q.x-s*.29,q.y-s*.77);
    ctx.lineTo(q.x-s*.29,q.y-s*.45);
    ctx.lineTo(q.x+s*.26,q.y-s*.45);
    ctx.lineTo(q.x+s*.26,q.y-s*.88);
    ctx.stroke();
  }
}

function drawBox(v, x, y, z, width, depth, height, front, side, roof) {
  const l = x - width/2, r = x + width/2, a = z - depth/2, b = z + depth/2, h = y + height;
  const s = v.x < x ? l : r, e = v.z < z ? a : b;
  v.poly(side, [[s,y,a],[s,y,b],[s,h,b],[s,h,a]], true);
  v.poly(front, [[l,y,e],[r,y,e],[r,h,e],[l,h,e]], true);
  if (v.y > h) v.rect(roof, l,r,h,a,b);
}

function drawFrontierBuilding(v, b) {
  const { x,z,w,d,h,paint,type } = b;
  const start = z - d/2;
  v.poly('#923837b5', [[x-w/2,0,start], [x+w/2,0,start], [x+w/2+h*.7,0,z+d/2+h*.4],[x-w/2+h*.7,0,z+d/2+h*.4]]);
  if (type === 'water') {
    for (const dx of [-.32,.32]) {
      v.line('#482422', 3, [x+dx*w,0,z],[x+dx*w*.77,h*.66,z]);
      v.line('#733029', 2, [x+dx*w,2,z],[x-dx*w*.77,h*.61,z]);
    }
    drawBox(v,x,h*.56,z,w,w,h*.44,paint,'#852e22','#ffc07b');
    for (const y of [.62,.91]) drawBox(v,x,h*y,z,w+1,w+1,1.8,'#412735','#392137','#392137');
    v.poly('#383541', [[x-w*.65,h,z],[x,h+8,z],[x+w*.65,h,z]]);
    return;
  }
  drawBox(v,x,0,z,w,d,h,paint,type === 'church' ? '#ffdfad' : '#aa4526','#ffe09d');
  if (type !== 'store') {
    const ridge = h + 10;
    v.poly(paint, [[x-w/2,h,start],[x,ridge,start],[x+w/2,h,start]]);
    for (const side of [-1, 1]) {
      const e = x+side*(w/2+2);
      v.poly(side < 0 ? '#495575' : '#27223a', [[e,h,start-2],[x,ridge+1,start-2],[x,ridge+1,z+d/2],[e,h,z+d/2]]);
    }
  }
  if (type === 'church') {
    drawBox(v,x,0,start,11,11,h+14,'#fffceb','#ffe1ae','#fff');
    drawBox(v,x,h+2,start-6,4,1,8,'#3c2840','#792324','#3a2340');
    v.poly('#242237', [[x-8,h+14,start-5],[x,h+33,start-4],[x+8,h+14,start-5]]);
    v.line('#fffdf5',2.4,[x,h+31,start],[x,h+40,start]);
    v.line('#fffdf5',2.4,[x-3,h+37,start],[x+3,h+37,start]);
  } else if (type === 'store') {
    drawBox(v,x,h-1,start,w+1,2,5,paint,'#aa4526','#ffeab2');
    v.rect('#923526', x-w/2, x+w/2, h*.63, start-5,start);
  }
  for (const dx of [-.31, .31]) {
    const l = x + dx*w;
    v.poly('#29202a', [[l-2,3,start],[l+2,3,start],[l+2,h*.58,start],[l-2,h*.58,start]]);
  }
}

function drawWindsock(v, x, y, z, wind, time) {
  const h = y + 14;
  v.line('#40202b', 3.4, [x,y,z],[x,h,z]);
  v.line('#fff5d4', 1.5, [x,y,z],[x,h,z]);
  const direction = wind < 0 ? -1 : 1;
  const ring = (i, side) => [x+direction*i*2.55, h+side*(1.8-i*.19)-i*.42+.46*Math.sin(i+time*6),z];
  for (let i = 0; i < 6; i++) {
    v.poly(i%2 ? '#fffcec' : '#fa3518', [ring(i,1),ring(i+1,1),ring(i+1,-1),ring(i,-1)], true);
  }
}

function drawMailField(v, field, game) {
  const {x,z,radius} = field;
  if (!v.visible(x,z,60)) return;
  const active = nextMailField(game)?.name === field.name;
  const disc = (size, color) => v.poly(color, Array.from({length: 40}, (_,i) => {
    const t = Math.PI*i/20;
    return [x + size * Math.cos(t), .5, z + size * Math.sin(t)];
  }));
  disc(radius + 3, '#723427');
  disc(radius, '#fff5d4');
  disc(radius*.83, active ? '#ff3915' : '#2d9b77');
  disc(radius*.56, '#fff5d4');
  disc(radius*.31, active ? '#ff3915' : '#168368');
  drawWindsock(v, x + radius + 3, 0, z-14, game.plane.wind, game.elapsed);
  if (active) {
    const q = v.point(x, 13, z);
    if (!q) return;
    const ctx = v.ctx;
    ctx.save();
    ctx.translate(q.x, q.y - 8);
    const size = clamp(q.scale, .7, 1.65);
    ctx.scale(size,size);
    ctx.fillStyle = '#261423';
    ctx.beginPath();
    ctx.moveTo(-16,-23); ctx.lineTo(16,-23); ctx.lineTo(16,-5); ctx.lineTo(6,-5);
    ctx.lineTo(0,2); ctx.lineTo(-6,-5); ctx.lineTo(-16,-5); ctx.fill();
    ctx.fillStyle = '#ffdc2c';
    ctx.fillRect(-12,-21,24,14);
    ctx.beginPath();
    ctx.moveTo(-12,-21); ctx.lineTo(0,-13); ctx.lineTo(12,-21);
    ctx.strokeStyle = '#643110'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
}

function drawPlateauRunway(v, game) {
  const { x,y,width,start,end } = AIRSTRIP;
  const half = width/2;
  const lane = (color, left, right, from, to) => v.rect(color, x+left, x+right, y+.05, start+from, start+to);
  const paper = '#fffdec', length = end - start;
  lane('#ffb753',-54,54,-18,length+14);
  lane('#833731',-37,37,-4,length+5);
  lane('#30303a',-half,half,0,length);
  lane('#40424a',-32,32,0,length);
  for (let i = 0; i < length; i += 32) {
    lane('#ffffff10',-32,32,i,i+.55);
    lane('#15132335', -32,32,i+.55,i+1.25);
  }
  for (const side of [-1,1]) {
    const edge = side*32;
    lane(paper,edge-1,edge+1,0,length);
    lane('#292935',side*3,side*6,108,460);
    lane('#35343c',side*7,side*8,110,502);
    for (let n = 0; n < 4; n++) {
      const offset = 5 + n*6.8;
      lane(paper,side*offset,side*(offset+4.6),6,41);
      lane(paper,side*offset,side*(offset+4.6),length-41,length-6);
    }
    for (const n of [142,206,270]) lane(paper,side*11,side*24,n,n+25);
    for (let n = 0; n <= length; n += 42) {
      const z = start + n, sx = x + side*37;
      drawBox(v,sx,y,z,2.5,2.5,1.15,'#ad2922','#672433','#ffc849');
      const q = v.point(sx,y+1.27,z);
      if (q) {
        const r = clamp(q.scale * 1.12, 1.1, 8);
        v.ctx.fillStyle = n === 0 ? '#4bff84' : '#fffdaf';
        v.ctx.fillRect(q.x-r,q.y-r*.65,2*r,1.3*r);
      }
    }
  }
  lane(paper,-32,32,0,2.5);
  lane(paper,-32,32,length-2.5,length);
  for (let i = 116; i < length - 70; i += 58) lane(paper,-1.45,1.45,i,i+32);
  // Bold runway numerals painted in the ground plane, readable down the glide path.
  for (const [left, rows] of [
    [-19, ['11111','00011','00011','01111','00011','00011','11111']],
    [2,   ['11111','11000','11000','11111','11011','11011','11111']],
  ]) {
    rows.forEach((row, i) => {
      const z = 50 + (6-i)*7.6;
      for (let j = 0; j < 5; j++) if (row[j] === '1') lane(paper,left+j*3.4,left+j*3.4+3.48,z,z+7.74);
    });
  }

  for (const [offset, dist] of [[81,408],[80,493],[-85,813]]) {
    drawBox(v,x+offset,y,start+dist,39,67,18,'#ffc372','#b64a30','#fff2cd');
    drawBox(v,x+offset,y,start+dist-34,30,1,14,'#38313f','#44363d','#ffdc94');
  }
  drawWindsock(v, x + 53, y, start + 82, game.plane.wind, game.elapsed);
  const { reds } = landingGuidance(game.plane);
  const ctx = v.ctx;
  for (let i = 0; i < 4; i++) {
    const sx = x - 70 + i*7.5, z = start + 103;
    drawBox(v,sx,y,z,6.2,3,2.7,'#211b28','#352337','#e69f58');
    const light = v.point(sx,y+1.36,z);
    if (!light) continue;
    const r = clamp(1.28*light.scale,1.1,10);
    ctx.save();
    ctx.beginPath();
    ctx.arc(light.x,light.y,r,0,Math.PI*2);
    ctx.fillStyle = ctx.shadowColor = i >= 4-reds ? '#ff2216' : '#ffffff';
    ctx.shadowBlur = r * 1.4;
    ctx.fill();
    ctx.restore();
  }
}

function drawRouteRing(v, gate, game) {
  const { x,y,z,r } = gate;
  const c = v.point(x,y,z);
  if (!c || !v.visible(x,z,r+12)) return;
  const ctx = v.ctx, radius = r * c.scale;
  const primary = game.rings[game.next] === gate;
  if (radius > 2700) return;
  for (const side of [-1, 1]) {
    const sx = x + side*r*.82, ground = surfaceAt(game.world,sx,z), tip = y-r*.57;
    if (tip <= ground) continue;
    const base = [sx,ground,z], top = [sx,tip,z];
    v.line('#492238', clamp(2.9*c.scale, 1.2, 24), base, top);
    v.line('#ffc855', clamp(1.05*c.scale, .55, 10), base, top);
    v.line('#ffd158', clamp(4*c.scale, 2, 20), [sx,tip-5,z], top);
  }
  ctx.save();
  ctx.translate(c.x,c.y);
  const weight = clamp(radius * .108, 5.4, 28);
  const arc = (size, thickness, color, start = 0, end = Math.PI * 2) => {
    ctx.beginPath();
    ctx.arc(0,0,size,start,end);
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.stroke();
  };
  ctx.globalAlpha = clamp((z-game.plane.z)/15,.18,1);
  arc(radius, weight*2.1, '#00faff44');
  arc(radius, weight*1.34, '#00647e');
  ctx.shadowColor = '#00faff';
  ctx.shadowBlur = primary ? 15 : 7;
  arc(radius,weight,'#00ffff');
  ctx.shadowBlur = 0;
  arc(radius-.07*weight,weight*.31,'#e9ffff');
  if (primary && radius > 42) {
    for (let i = 0; i < 8; i++) {
      const t = i * Math.PI/4;
      arc(radius, weight*1.4, '#06334c', t-.034, t+.034);
      arc(radius, weight*.84, i%2 ? '#fcffff' : '#ffda26', t-.029, t+.029);
      arc(radius+weight*1.1, 2.2, '#7bffff', t+.06, t+.45);
    }
  }
  ctx.restore();
}

function drawGroundShadow(v, p) {
  const gap = p.y - p.ground;
  if (gap > 70) return;
  const ctx = v.ctx;
  const x = p.x + gap*.32, z = p.z + gap*.2;
  const shadow = v.point(x,p.ground+.04,z);
  if (!shadow) return;
  ctx.save();
  ctx.translate(shadow.x,shadow.y);
  ctx.globalAlpha = clamp(.63-gap*.011,0,.63);
  ctx.fillStyle = '#170e28';
  ctx.beginPath();
  ctx.ellipse(0,0,6.55*shadow.scale,.72*shadow.scale,0,0,Math.PI*2);
  ctx.ellipse(0,.3*shadow.scale,1.3*shadow.scale,2.12*shadow.scale,0,0,Math.PI*2);
  ctx.fill();
  ctx.restore();
}
