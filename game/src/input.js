// Keyboard and pointer input. W/S work the throttle, arrow keys and A/D bank
// and pitch, the mouse steers by where it sits (left and right to bank, up and
// down to climb and descend), Space is the air brake, and one-shot presses
// (start, next leg, pause, mute) are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice.
import { PLANE } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const BANK_LEFT = new Set(['ArrowLeft', 'KeyA']);
const BANK_RIGHT = new Set(['ArrowRight', 'KeyD']);
const PITCH_UP = new Set(['ArrowUp']);
const PITCH_DOWN = new Set(['ArrowDown']);
const THROTTLE_UP = new Set(['KeyW']);
const THROTTLE_DOWN = new Set(['KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const BRAKE = new Set(['Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

function deadzone(value, zone) {
  if (Math.abs(value) < zone) return 0;
  return Math.max(-1, Math.min(1, (value - Math.sign(value) * zone) / (1 - zone)));
}

export function createInput(target) {
  const keys = new Set();
  let actions = 0;
  let pointerX = 0.5;
  let pointerY = 0.5;
  let pointerSeen = false;
  let throttle = 0.6;

  window.addEventListener('keydown', (event) => {
    if (
      BANK_LEFT.has(event.code) ||
      BANK_RIGHT.has(event.code) ||
      PITCH_UP.has(event.code) ||
      PITCH_DOWN.has(event.code) ||
      CONFIRM.has(event.code) ||
      PAUSE.has(event.code) ||
      MUTE.has(event.code)
    ) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(event.code);
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (MUTE.has(event.code)) actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of all.
  window.addEventListener('blur', () => {
    keys.clear();
  });
  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    pointerX = (event.clientX - rect.left) / Math.max(1, rect.width);
    pointerY = (event.clientY - rect.top) / Math.max(1, rect.height);
    pointerSeen = true;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    pointerX = (event.clientX - rect.left) / Math.max(1, rect.width);
    pointerY = (event.clientY - rect.top) / Math.max(1, rect.height);
    pointerSeen = true;
    actions |= ACTION_CONFIRM;
  });

  function hasAny(set) {
    for (const code of set) if (keys.has(code)) return true;
    return false;
  }

  return {
    /** -1 for left, 1 for right: keys win over the mouse when held. */
    bank() {
      const keyBank = (hasAny(BANK_RIGHT) ? 1 : 0) - (hasAny(BANK_LEFT) ? 1 : 0);
      if (keyBank !== 0) return keyBank;
      if (!pointerSeen) return 0;
      return deadzone((pointerX - 0.5) * 2, 0.08);
    },
    /** -1 to dive, 1 to climb: keys win over the mouse when held. */
    pitch() {
      const keyPitch = (hasAny(PITCH_UP) ? 1 : 0) - (hasAny(PITCH_DOWN) ? 1 : 0);
      if (keyPitch !== 0) return keyPitch;
      if (!pointerSeen) return 0;
      return deadzone(-(pointerY - 0.5) * 2, 0.08);
    },
    brake() {
      return hasAny(BRAKE);
    },
    /** W/S nudge the throttle; returns the current throttle, 0..1. */
    throttle(dt) {
      if (hasAny(THROTTLE_UP)) throttle = Math.min(1, throttle + PLANE.throttleRate * dt);
      if (hasAny(THROTTLE_DOWN)) throttle = Math.max(0, throttle - PLANE.throttleRate * dt);
      return throttle;
    },
    setThrottle(value) {
      throttle = Math.max(0, Math.min(1, value));
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
