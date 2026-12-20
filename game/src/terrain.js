import { AIRSTRIP, lerp, clamp } from './config.js';
import { seededRandom } from './random.js';

// Cross sections define both the visible geology and the collision surface.
// Each row gives northing, channel centre, half-width and the two cliff toes.
const sections = [
  [-4000, -240, 75, -580, 200], [-1900, -60, 66, -320, 350],
  [-900, -28, 68, -275, 270], [-430, 8, 70, -216, 249],
  [0, 60, 65, -228, 288], [340, 96, 62, -156, 354],
  [530, 97, 65, -140, 382], [730, 67, 63, -210, 318],
  [930, -37, 75, -262, 249], [1100, -129, 72, -324, 209],
  [1240, -169, 61, -370, 211], [1380, -172, 68, -410, 306],
  [1520, -115, 65, -378, 389], [1690, -9, 64, -274, 524],
  [1890, 60, 70, -270, 726], [2150, 88, 69, -421, 820],
  [2400, 54, 78, -493, 945], [2760, -125, 65, -550, 956],
  [3220, -181, 72, -584, 1080], [3650, -82, 71, -539, 998],
  [4050, 126, 68, -330, 926], [4600, 287, 72, -275, 817],
  [5100, 390, 74, -190, 920], [7000, 60, 74, -390, 820],
];

export function canyonSection(z) {
  const i = sections.findIndex(row => row[0] >= z);
  if (i < 0) return sections.at(-1).slice(1);
  if (i === 0) return sections[0].slice(1);
  const a = sections[i - 1], b = sections[i];
  return a.slice(1).map((x, k) => lerp(x, b[k + 1], (z - a[0]) / (b[0] - a[0])));
}

export const MAIL_FIELDS = [
  { name: 'SUNSPUR RANCH', x: 218, z: 480, radius: 44 },
  { name: 'JUNCTION', x: 154, z: 1740, radius: 48 },
];

// Each bench is a fraction of total height and a fraction of the footprint.
// Wide scree, stepped sandstone, narrow ledges and a light cap rock.
export const STRATA = [
  [0, 1], [.19, .81], [.22, .80], [.235, .745], [.44, .71],
  [.48, .695], [.515, .625], [.80, .59], [.855, .585],
  [.864, .55], [.965, .54], [.981, .557], [1, .553],
];

function carveButte(rng, x, z, w, d, height, style, fixedTop = false) {
  // Interrupted corners preserve the iconic vertical front faces.
  const outline = [
    [-.66, -1], [-.26, -.97], [.32, -1], [.7, -.95], [.96, -.71],
    [1, -.28], [.97, .17], [1, .65], [.67, .95], [.25, 1],
    [-.25, .96], [-.76, 1], [-1, .57], [-.95, .08], [-1, -.42], [-.9, -.75],
  ].map(([u, v]) => [u * w * rng(.89, 1.06), v * d * rng(.91, 1.05)]);
  const layers = STRATA.map(([h, r]) => outline.map(([u, v]) => {
    // The plateau's cut-back ends leave room for a long, level landing deck.
    const a = fixedTop ? .61 + .39 * r : r;
    const b = fixedTop ? .89 + .11 * r : r;
    return [x + u * a, height * h, z + v * b];
  }));
  return { x, z, w, d, height, layers, style, fixedTop };
}

export function createCanyon(seed) {
  const rng = seededRandom(seed);
  const buttes = [];
  const add = (x, z, w, d, h) => {
    buttes.push(carveButte(rng, x, z, w, d, h, Math.floor(rng(0, 3))));
  };
  // Towers on the canyon rim and isolated monuments out on the plain.
  for (const side of [-1, 1]) {
    for (let z = -1900; z < 5100; z += rng(245, 380)) {
      const toe = canyonSection(z)[side < 0 ? 2 : 3];
      const w = rng(285, 390);
      add(toe + side * w, z, w, rng(330, 510), rng(154, 241));
    }
    for (let i = 0; i < 25; i++) {
      add(side * rng(1480, 3900), rng(-2600, 5700), rng(165, 600), rng(210, 560), rng(125, 476));
    }
  }
  for (const rock of [
    [-419, 1090, 169, 238, 270], [-501, 1410, 150, 224, 305],
    [-423, 1560, 78, 148, 246], [-335, 1830, 90, 131, 277],
    [-286, 1870, 58, 86, 238], [-495, 2070, 204, 188, 228],
    [375, 1180, 167, 256, 258], [350, 1425, 126, 181, 272], [480, 1600, 136, 168, 298],
    [672, 1580, 130, 218, 242], [817, 1740, 176, 193, 306],
    [892, 2300, 136, 180, 243], [959, 2510, 75, 120, 305],
    [-561, 3250, 248, 256, 279], [102, 3930, 119, 175, 244],
    [115, 3960, 62, 102, 324], [788, 4120, 221, 285, 285],
    [677, 4240, 72, 120, 358], [302, 4690, 130, 154, 183],
    [1160, 4460, 282, 316, 429], [-260, 4140, 276, 168, 352],
  ]) add(...rock);
  const deck = carveButte(rng, AIRSTRIP.x, 3300, 165, 735, AIRSTRIP.y, 1, true);
  buttes.push(deck);
  const buildings = [];
  const build = (type, x, z, w, d, h, paint) => buildings.push({ type, x, z, w, d, h, paint });
  const paint = ['#fcbb6f', '#ffdeb0', '#ec7841', '#e6b470', '#ffe8bf'];
  for (const x of [210, 248, 305, 343]) {
    for (let z = 1710; z < 1920; z += 38) {
      if ((z < 1786 && x < 300) || rng() < .18) continue;
      build('store', x + rng(-4, 4), z, rng(20, 30), rng(17, 28), rng(10, 19), paint[Math.floor(rng(0, 5))]);
    }
  }
  build('church', 229, 1748, 29, 49, 23, '#fff4dc');
  build('water', 310, 1662, 20, 20, 42, '#cc5429');
  build('barn', 292, 515, 34, 45, 18, '#d14d2d');
  build('water', 318, 466, 14, 14, 32, '#deb07b');
  build('store', 262, 542, 24, 18, 12, '#ffecca');
  return { seed, buttes, deck, buildings };
}

function insideRim(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, , az] = ring[i], [bx, , bz] = ring[j];
    if ((az > z) !== (bz > z) && x < ax + (z - az) * (bx - ax) / (bz - az)) inside = !inside;
  }
  return inside;
}

export function surfaceAt(world, x, z) {
  let y = 0;
  for (const rock of world.buttes) {
    if (Math.abs(x - rock.x) > rock.w * 1.07 || Math.abs(z - rock.z) > rock.d * 1.07 || rock.height <= y) continue;
    for (let i = rock.layers.length - 1; i >= 0; i--) {
      if (insideRim(x, z, rock.layers[i])) {
        const f = STRATA[i][0];
        y = Math.max(y, rock.height * f);
        break;
      }
    }
  }
  for (const b of world.buildings) {
    if (Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2) {
      y = Math.max(y, b.type === 'church' ? b.h + 23 : b.h);
    }
  }
  return y;
}

export function aboveRunway(x, z) {
  return Math.abs(x - AIRSTRIP.x) <= AIRSTRIP.width / 2 && z >= AIRSTRIP.start && z <= AIRSTRIP.end;
}

export function glidePathError(plane) {
  const toAim = clamp(AIRSTRIP.start + 112 - plane.z, 0, 1800);
  return plane.y - AIRSTRIP.y - 1.3 - toAim * Math.tan(.0524);
}
