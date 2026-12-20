// Coordinates in metres. North is +z, east is +x, river level is zero.
export const AIRSTRIP = { x: 444, y: 70, start: 2780, end: 3820, width: 68, number: '36' };
export const STEP = 1 / 120;
export const WIDTH = 1280, HEIGHT = 720, PANEL = 568;
export const RAD = Math.PI / 180;
export const knots = speed => Math.round(speed * 1.94384);
export const feet = height => Math.round(height * 3.28084);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (value, target, rate, dt) => lerp(value, target, 1 - Math.exp(-rate * dt));
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const heading = yaw => (Math.round(yaw / RAD) % 360 + 360) % 360;

export const CONTROLS = [
  ['↑ ↓   /   W S', 'Climb / descend'],
  ['← →   /   A D', 'Bank left / right'],
  ['SHIFT / CTRL', 'Power up / down'],
  ['DRAG / WHEEL', 'Steer / power'],
  ['G    F    B', 'Gear / flaps / hold brake'],
  ['SPACE', 'Release mail'],
  ['V    M    P', 'View / mute / pause'],
  ['R    /    ESC', 'Retry sortie / title'],
];
