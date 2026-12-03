// attract.js — attract-mode autopilot (the title-screen demo).
// When nobody has touched a key for a few seconds on the title screen, the
// game starts a race on its own and drives the player car with the same AI
// racing-line driver the rivals use, writing into the same input object the
// keyboard writes. A demo race is a real race: same physics, same laps,
// same scoring. Any drive key instantly hands control back to the human.

import { driveAi, makeAiDriver } from './ai.js';

const IDLE_SECONDS = 2.5;

export function makeAttract() {
  return {
    active: false,
    idle: 0,
    driver: makeAiDriver(
      { name: 'YOU', color: '#ffd23e', topSpeed: 335, cornerNerve: 0.96, mistake: 0.12 },
      1337,
    ),
  };
}

// Call every frame on the title screen. Returns true when the demo should
// start the race by itself.
export function attractIdle(attract, userActive, dt) {
  if (userActive) {
    attract.idle = 0;
    attract.active = false;
    return false;
  }
  attract.idle += dt;
  if (attract.idle >= IDLE_SECONDS) {
    attract.active = true;
    return true;
  }
  return false;
}

// Drive the player car for one step while the demo is on. `gapToLeader` is
// positive when the demo car trails the race leader.
export function attractDrive(attract, car, progress, gapToLeader, dt) {
  return driveAi(attract.driver, car, progress, gapToLeader, dt);
}

// Any human drive input ends the demo immediately.
export function attractDisengage(attract) {
  attract.active = false;
  attract.idle = 0;
}
