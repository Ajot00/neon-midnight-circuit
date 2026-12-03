// input.js — keyboard + mouse input, one shared object.
// The game reads `input.throttle` (-1..1) and `input.steer` (-1..1) every
// frame. The keyboard writes them, the mouse writes the button actions, and
// the attract autopilot writes them too — same path, same rules, so a demo
// race is a real race. Keys: arrows or WASD to drive, Enter/Space to start,
// R to restart at any time, M to mute, Esc to the title screen.

export function makeInput() {
  return {
    keys: new Set(),
    throttle: 0,
    steer: 0,
    pressed: new Set(), // keys pressed since last frame (edge-triggered)
    muted: false,
    // Mouse / touch taps on buttons, consumed by main.js each frame.
    taps: [],
  };
}

const DRIVE_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];

export function attachInput(input, canvas) {
  window.addEventListener('keydown', (e) => {
    if (DRIVE_KEYS.includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      input.keys.add(e.code);
      input.pressed.add(e.code);
    }
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.taps.push({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  });
  // Keep the page from scrolling on Space.
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') e.preventDefault();
  });
}

// Recompute the analog drive values from the held keys. Called each frame.
export function pollInput(input) {
  const k = input.keys;
  const up = k.has('ArrowUp') || k.has('KeyW');
  const down = k.has('ArrowDown') || k.has('KeyS');
  const left = k.has('ArrowLeft') || k.has('KeyA');
  const right = k.has('ArrowRight') || k.has('KeyD');
  input.throttle = (up ? 1 : 0) + (down ? -1 : 0);
  input.steer = (right ? 1 : 0) + (left ? -1 : 0);
  if (input.pressed.has('KeyM')) {
    input.muted = !input.muted;
    input.pressed.delete('KeyM');
  }
}

// True once when the key was pressed since the last poll.
export function wasPressed(input, code) {
  if (input.pressed.has(code)) {
    input.pressed.delete(code);
    return true;
  }
  return false;
}

export function endFrame(input) {
  input.pressed.clear();
  input.taps.length = 0;
}
