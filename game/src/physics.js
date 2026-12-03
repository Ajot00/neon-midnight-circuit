// physics.js — arcade car physics for one car.
// A car has a position, a heading and a forward speed. Steering bites harder
// the faster you go up to a point, then washes out; hard steering at speed
// slides the tail out and lays skid marks. Off the road the car bogs down;
// past the barrier line it scrapes the wall with sparks and loses speed.
// Boost pads shove the car forward and feed the combo meter.

import { BARRIER_HALF, ROAD_HALF, nearestOnTrack } from './track.js';

export const TOP_SPEED = 340; // px/s, flat out on the road
export const BOOST_SPEED = 520; // px/s, while a boost pad is burning
export const ACCEL = 300; // px/s^2
export const BRAKE = 600; // px/s^2
export const REVERSE_TOP = 120; // px/s

export function makeCar(x, y, angle) {
  return {
    x, y, angle, speed: 0,
    offTrack: false, scraping: false, boosting: 0, boostCooldown: 0,
    skid: 0, // 0..1, how hard the tail is sliding this frame
    sparks: 0, // 0..1, wall-scrape intensity this frame (render reads it)
  };
}

// One fixed step. `drive` is { throttle: -1..1, steer: -1..1 } where throttle
// +1 is gas, -1 is brake/reverse, and steer +1 is right.
export function stepCar(car, drive, dt) {
  const onRoadInfo = nearestOnTrack(car.x, car.y);
  car.offTrack = onRoadInfo.lateral > ROAD_HALF;

  // --- longitudinal ---
  const top = car.boosting > 0 ? BOOST_SPEED : TOP_SPEED;
  if (drive.throttle > 0) {
    car.speed += ACCEL * drive.throttle * dt * (car.offTrack ? 0.45 : 1);
  } else if (drive.throttle < 0) {
    if (car.speed > 12) car.speed -= BRAKE * dt; // braking
    else car.speed -= ACCEL * 0.55 * dt; // reversing
  }
  // Drag + rolling resistance, heavier off the road.
  const drag = car.offTrack ? 150 : 42;
  car.speed -= Math.sign(car.speed) * drag * dt * Math.min(1, Math.abs(car.speed) / 200);
  if (car.offTrack && car.speed > 150) car.speed -= (car.speed - 150) * 2.4 * dt;
  if (car.boosting > 0) car.boosting -= dt;
  else if (car.speed > top) car.speed -= (car.speed - top) * 3.0 * dt;
  if (car.speed < -REVERSE_TOP) car.speed = -REVERSE_TOP;
  if (Math.abs(car.speed) < 4 && drive.throttle === 0) car.speed = 0;

  // --- steering: bite grows with speed, then washes out at the top end ---
  const speedFactor = Math.min(1, Math.abs(car.speed) / 170);
  const washout = 1 / (1 + Math.max(0, car.speed - 320) / 620);
  const turnRate = 2.9 * speedFactor * washout;
  const steerDir = car.speed >= 0 ? 1 : -1;
  car.angle += drive.steer * turnRate * steerDir * dt;

  // --- drift: hard steering at speed slides the tail, lays rubber ---
  const slide = Math.abs(drive.steer) > 0.72 && Math.abs(car.speed) > 300;
  car.skid = slide ? Math.min(1, car.skid + dt * 6) : Math.max(0, car.skid - dt * 4);

  // --- integrate ---
  const slideAngle = car.angle + (slide ? drive.steer * 0.16 : 0);
  car.x += Math.cos(slideAngle) * car.speed * dt;
  car.y += Math.sin(slideAngle) * car.speed * dt;

  // --- barriers: clamp to the wall, bleed speed, throw sparks ---
  const after = nearestOnTrack(car.x, car.y);
  car.scraping = false;
  if (after.lateral > BARRIER_HALF) {
    const s = after;
    const over = after.lateral - BARRIER_HALF;
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    car.x -= nx * s.side * over;
    car.y -= ny * s.side * over;
    if (Math.abs(car.speed) > 120) {
      car.speed *= 0.62;
      car.scraping = true;
      car.sparks = 1;
    }
  }
  car.sparks = Math.max(0, car.sparks - dt * 3);
  if (car.boostCooldown > 0) car.boostCooldown -= dt;
  return onRoadInfo;
}

// A boost pad hit: shove the car forward, start the boost timer, arm the
// combo. Returns true when the pad actually fired (respects its cooldown).
export function hitBoostPad(car, pad) {
  if (car.boostCooldown > 0 || pad.cooldown > 0) return false;
  const dx = car.x - pad.x;
  const dy = car.y - pad.y;
  if (dx * dx + dy * dy > pad.radius * pad.radius) return false;
  car.speed = Math.min(BOOST_SPEED, car.speed + 170);
  car.boosting = 0.9;
  car.boostCooldown = 1.1;
  pad.cooldown = 1.1;
  return true;
}
