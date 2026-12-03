// ai.js — the 5 rival drivers.
// Each AI follows the racing line: it steers toward a lookahead point on the
// centerline and brakes for corners by reading the curvature ahead. Every
// driver has its own personality — top speed, corner nerve, mistake rate — so
// the pack feels alive instead of cloned. Mild rubber-banding keeps the field
// close for a whole race: a driver behind its target pace runs a touch faster,
// one ahead lifts a touch. Mistakes are a wandering lateral offset that
// changes every few seconds, so a rival occasionally runs wide.

import { pointAtDistance, trackLength } from './track.js';

export const DRIVERS = [
  { name: 'VEX', color: '#ff3b5b', topSpeed: 340, cornerNerve: 0.94, mistake: 0.10 },
  { name: 'NOVA', color: '#ffb02e', topSpeed: 332, cornerNerve: 0.90, mistake: 0.16 },
  { name: 'ORION', color: '#2ee6c8', topSpeed: 326, cornerNerve: 0.88, mistake: 0.20 },
  { name: 'LYRA', color: '#b46bff', topSpeed: 318, cornerNerve: 0.84, mistake: 0.26 },
  { name: 'JUNO', color: '#7dff5e', topSpeed: 308, cornerNerve: 0.80, mistake: 0.32 },
];

// Small deterministic PRNG so a race replays the same mistakes every run.
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function makeAiDriver(spec, seed) {
  return {
    ...spec,
    lateralOffset: 0,
    offsetTimer: 0,
    rng: makeRng(seed),
    targetSpeed: spec.topSpeed,
  };
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Drive one AI car for a step. `progress` is the car's distance along the lap,
// `gapToPlayer` is positive when the AI trails the player (px along the lap).
// Returns { throttle, steer } in the same shape the keyboard produces.
export function driveAi(driver, car, progress, gapToPlayer, dt) {
  // Wander: a fresh lateral offset every 2–4 seconds, scaled by mistake rate.
  driver.offsetTimer -= dt;
  if (driver.offsetTimer <= 0) {
    driver.offsetTimer = 2 + driver.rng() * 2;
    driver.lateralOffset = (driver.rng() * 2 - 1) * 44 * driver.mistake * 3;
  }

  // Look ahead further the faster we go, and aim at the line plus the offset.
  const lookahead = 90 + Math.abs(car.speed) * 0.42;
  const ahead = pointAtDistance(progress + lookahead);
  const nx = -Math.sin(ahead.angle);
  const ny = Math.cos(ahead.angle);
  const tx = ahead.x + nx * driver.lateralOffset;
  const ty = ahead.y + ny * driver.lateralOffset;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const steerError = angleDiff(wantAngle, car.angle);
  const steer = Math.max(-1, Math.min(1, steerError * 2.4));

  // Corner nerve: read the curvature 220px ahead; lift off when it tightens.
  const far = pointAtDistance(progress + 230);
  const bend = Math.abs(angleDiff(far.angle, ahead.angle));
  let target = driver.topSpeed * (1 - Math.min(0.55, bend * 1.15) * (1 - driver.cornerNerve * 0.55));

  // Rubber-band: trail the player and we push a little; lead and we lift.
  target += Math.max(-26, Math.min(34, gapToPlayer * 0.045));

  // Never crawl: even the most cautious driver keeps racing speed.
  target = Math.max(200, target);
  driver.targetSpeed = target;

  const throttle = car.speed < target ? 1 : (Math.abs(steerError) > 0.85 ? -0.7 : 0.15);
  return { throttle, steer };
}
