// Full flight input (Muse revision of the kit starter's two-key reader).
// Held keys give the continuous control {bank, pitch, power, brake} that
// flight.js consumes; one-shot presses (gear, flaps, drop, view, pause, mute,
// retry, confirm) are queued as flags and taken exactly once by the loop, so
// a press between frames is never lost and never double-counted. The mouse
// also flies: drag steers (horizontal = bank, vertical = pitch) and the
// wheel trims power, per the in-game controls table.
export const ACT_CONFIRM = 1;
export const ACT_PAUSE = 2;
export const ACT_GEAR = 4;
export const ACT_FLAPS = 8;
export const ACT_DROP = 16;
export const ACT_VIEW = 32;
export const ACT_MUTE = 64;
export const ACT_RETRY = 128;

const HELD = new Map();
function bind(code, name) { HELD.set(code, name); }
bind('ArrowLeft', 'left'); bind('KeyA', 'left');
bind('ArrowRight', 'right'); bind('KeyD', 'right');
bind('ArrowUp', 'up'); bind('KeyW', 'up');
bind('ArrowDown', 'down'); bind('KeyS', 'down');
bind('ShiftLeft', 'powerUp'); bind('ShiftRight', 'powerUp');
bind('ControlLeft', 'powerDown'); bind('ControlRight', 'powerDown');
bind('KeyB', 'brake');

const ONE_SHOT = new Map([
  ['Enter', ACT_CONFIRM], ['KeyP', ACT_PAUSE], ['Escape', ACT_PAUSE],
  ['KeyG', ACT_GEAR], ['KeyF', ACT_FLAPS], ['Space', ACT_DROP],
  ['KeyV', ACT_VIEW], ['KeyM', ACT_MUTE], ['KeyR', ACT_RETRY],
]);

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let dragX = 0, dragY = 0, wheel = 0, dragging = false, lastX = 0, lastY = 0;

  window.addEventListener('keydown', (event) => {
    const name = HELD.get(event.code);
    if (name) { held.add(name); event.preventDefault(); return; }
    const flag = ONE_SHOT.get(event.code);
    if (flag) {
      if (!event.repeat) actions |= flag;
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    const name = HELD.get(event.code);
    if (name) { held.delete(name); event.preventDefault(); }
  });
  window.addEventListener('blur', () => { held.clear(); dragging = false; });
  target.addEventListener('pointerdown', (event) => {
    dragging = true; lastX = event.clientX; lastY = event.clientY;
    actions |= ACT_CONFIRM;
  });
  window.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    dragX += (event.clientX - lastX) / 90;
    dragY += (lastY - event.clientY) / 90;
    lastX = event.clientX; lastY = event.clientY;
  });
  window.addEventListener('pointerup', () => { dragging = false; });
  target.addEventListener('wheel', (event) => {
    wheel += event.deltaY < 0 ? 0.55 : -0.55;
    event.preventDefault();
  }, { passive: false });

  const axis = (neg, pos) => (held.has(pos) ? 1 : 0) - (held.has(neg) ? 1 : 0);
  return {
    /** Continuous control for advanceSortie: bank/pitch/power in -1..1, brake held. */
    control() {
      const bank = Math.max(-1, Math.min(1, axis('left', 'right') + dragX));
      const pitch = Math.max(-1, Math.min(1, axis('down', 'up') + dragY));
      const power = Math.max(-1, Math.min(1, axis('powerDown', 'powerUp') + wheel));
      dragX *= 0.82; dragY *= 0.82; wheel *= 0.6;
      return { bank, pitch, power, brake: held.has('brake') };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
