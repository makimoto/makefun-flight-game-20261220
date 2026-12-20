// Separate streams keep the terrain independent of event and animation order.
export function seededRandom(seed) {
  let state = (seed >>> 0) ^ 0x7f4a7c15;
  return function sample(min = 0, max = 1) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return min + (max - min) * (state / 4294967296);
  };
}

export function readSeed(query) {
  const n = Number(query.get('seed') ?? 7);
  return Number.isSafeInteger(n) ? n >>> 0 : 7;
}
