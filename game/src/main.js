// main.js — game loop and wiring for NEON MIDNIGHT CIRCUIT.
// Owns the canvas, the six racers, the camera, the HUD and the state machine
// (title -> countdown -> racing -> finished). Every screen has a way out:
// Enter/click starts, R restarts from anywhere, Esc returns to the title,
// and the results screen always offers a restart button. No state traps
// anyone: there is no menu that cannot be left.

import { DRIVERS, driveAi, makeAiDriver } from './ai.js';
import { attractDisengage, attractDrive, attractIdle, makeAttract } from './attract.js';
import {
  beepCount, beepFinish, beepGo, beepLap, boostWhoosh, engineSound,
  ensureAudio, scrapeBuzz,
} from './audio.js';
import { attachInput, endFrame, makeInput, pollInput, wasPressed } from './input.js';
import { makeCar, stepCar, TOP_SPEED } from './physics.js';
import {
  advanceRacer, buildResults, formatTime, makeRace, makeRacer,
  positionOf, rankField, scoreStep, startCountdown, TOTAL_LAPS,
} from './race.js';
import { addSkid, addSparks, CAM_SCALE, makeParticles, render } from './render.js';
import { nearestOnTrack, pointAtDistance, trackLength, WORLD } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const hud = {
  lap: document.getElementById('hud-lap'),
  speed: document.getElementById('hud-speed'),
  pos: document.getElementById('hud-pos'),
  time: document.getElementById('hud-time'),
  best: document.getElementById('hud-best'),
  points: document.getElementById('hud-points'),
  combo: document.getElementById('hud-combo'),
  lastLap: document.getElementById('hud-lastlap'),
  center: document.getElementById('msg-center'),
  title: document.getElementById('overlay-title'),
  results: document.getElementById('overlay-results'),
  resultsBody: document.getElementById('results-body'),
};

const input = makeInput();
attachInput(input, canvas);
const race = makeRace();
const attract = makeAttract();
const particles = makeParticles();

let racers = [];
let player = null;
let camera = { x: 0, y: 0 };
let lastLapDelta = null;
let lastLapTime = null;
let lastBeep = 0;
let scrapeSoundAt = 0;
let boostSoundAt = 0;

function buildGrid() {
  racers = [];
  const laneOffsets = [26, -26, 26, -26, 26, -26];
  const rows = [0, 0, 1, 1, 2, 2]; // two cars per row, player at the back
  const order = [...DRIVERS];
  // Player starts last (6th) so the race is an overtake story.
  for (let i = 0; i < 5; i++) {
    const spec = order[i];
    const back = 40 + rows[i] * 52;
    const p = gridSpot(back, laneOffsets[i]);
    const r = makeRacer(spec.name, spec.color, false);
    r.car = makeCar(p.x, p.y, p.angle);
    r.driver = makeAiDriver(spec, 100 + i * 17);
    r.lastDist = trackLength() - back;
    racers.push(r);
  }
  const p = gridSpot(40 + rows[5] * 52, laneOffsets[5]);
  player = makeRacer('YOU', '#ffd23e', true);
  player.car = makeCar(p.x, p.y, p.angle);
  player.lastDist = trackLength() - (40 + rows[5] * 52);
  racers.push(player);
  camera.x = player.car.x;
  camera.y = player.car.y;
}

// A grid slot `back` px behind the start line, offset sideways by `lane`.
function gridSpot(back, lane) {
  const pt = pointAtDistance(-back);
  const nx = -Math.sin(pt.angle);
  const ny = Math.cos(pt.angle);
  return { x: pt.x + nx * lane, y: pt.y + ny * lane, angle: pt.angle };
}

function resetRace() {
  buildGrid();
  startCountdown(race);
  lastLapDelta = null;
  lastLapTime = null;
  hud.results.classList.add('hidden');
  hud.title.classList.add('hidden');
  hud.center.textContent = '';
}

function showTitle() {
  race.state = 'title';
  hud.title.classList.remove('hidden');
  hud.results.classList.add('hidden');
  hud.center.textContent = '';
  buildGrid();
}

function finishRace() {
  race.state = 'finished';
  buildResults(race, racers);
  beepFinish();
  const rows = race.results.map((r) => {
    const cls = r.isPlayer ? ' class="me"' : '';
    const best = r.bestLap === null ? '--:--.---' : formatTime(r.bestLap);
    return `<tr${cls}><td>${r.position}</td><td style="color:${r.color}">&#9679; ${r.name}</td><td>${formatTime(r.totalTime)}</td><td>${best}</td></tr>`;
  }).join('');
  hud.resultsBody.innerHTML = `<table>
    <tr><th>POS</th><th>DRIVER</th><th>TOTAL</th><th>BEST LAP</th></tr>${rows}</table>
    <p class="sub">POINTS ${race.points} &nbsp;·&nbsp; BOOSTS ${race.boosts} &nbsp;·&nbsp; NEAR-MISS ${race.nearMisses} &nbsp;·&nbsp; BEST COMBO x${Math.max(1, race.comboBest)}</p>
    <p class="sub">Press R or click RESTART to race again — the grid is waiting.</p>
    <button id="btn-restart">RESTART RACE</button>`;
  hud.results.classList.remove('hidden');
  document.getElementById('btn-restart').addEventListener('click', () => {
    ensureAudio();
    resetRace();
  });
}

function totalProgress(r) {
  return (r.finished ? TOTAL_LAPS : r.lap - 1) * trackLength() + r.progress;
}

function step(dt) {
  pollInput(input);
  const now = performance.now() / 1000;

  // --- global keys: R restarts anywhere, Esc goes home, M mutes ---
  if (wasPressed(input, 'KeyR') && race.state !== 'title') {
    ensureAudio();
    resetRace();
    endFrame(input);
    return;
  }
  if (wasPressed(input, 'Escape') && race.state !== 'title') {
    showTitle();
    endFrame(input);
    return;
  }
  if (wasPressed(input, 'Enter') || wasPressed(input, 'Space')) {
    if (race.state === 'title' || race.state === 'finished') {
      ensureAudio();
      resetRace();
      endFrame(input);
      return;
    }
  }

  if (race.state === 'title') {
    // Title screen: the demo race starts itself after a few idle seconds.
    const userActive = input.throttle !== 0 || input.steer !== 0;
    if (attractIdle(attract, userActive, dt)) {
      ensureAudio();
      resetRace();
      attract.active = true;
    }
    // Keep the grid parked and the camera on the start line.
    endFrame(input);
    return;
  }

  if (race.state === 'countdown') {
    race.countdown -= dt;
    const shown = Math.ceil(race.countdown);
    if (shown !== lastBeep && shown >= 1 && shown <= 3) {
      lastBeep = shown;
      beepCount();
    }
    hud.center.textContent = shown >= 1 ? String(shown) : 'GO!';
    if (race.countdown <= 0) {
      race.state = 'racing';
      race.raceTime = 0;
      for (const r of racers) r.lapStart = 0;
      beepGo();
      if (input.throttle > 0 || attract.active) {
        player.car.boosting = 0.6; // rocket start for holding gas on GO
        player.car.speed = Math.min(player.car.speed + 140, 460);
      }
      setTimeout(() => { if (race.state === 'racing') hud.center.textContent = ''; }, 1200);
    }
    endFrame(input);
    return;
  }

  if (race.state !== 'racing') {
    endFrame(input);
    return;
  }

  race.raceTime += dt;

  // --- player drive: human keys, or the attract demo when it is on ---
  let drive = { throttle: input.throttle, steer: input.steer };
  if (input.throttle !== 0 || input.steer !== 0) attractDisengage(attract);
  if (attract.active) {
    const leader = rankField(racers)[0].racer;
    drive = attractDrive(attract, player.car, player.progress, totalProgress(leader) - totalProgress(player), dt);
  }
  stepCar(player.car, drive, dt);

  // --- rivals ---
  for (const r of racers) {
    if (r.isPlayer) continue;
    const gap = totalProgress(player) - totalProgress(r);
    const d = driveAi(r.driver, r.car, r.progress, gap, dt);
    stepCar(r.car, d, dt);
  }

  // --- laps, scoring, particles ---
  for (const r of racers) {
    const ev = advanceRacer(r, race, dt);
    if (ev === 'lap' && r.isPlayer) {
      const lapTime = r.lapTimes[r.lapTimes.length - 1];
      const earlier = r.lapTimes.slice(0, -1);
      const prevBest = earlier.length === 0 ? null : Math.min(...earlier);
      lastLapTime = lapTime;
      lastLapDelta = prevBest === null ? null : lapTime - prevBest;
      beepLap();
    }
    if (ev === 'finish' && r.isPlayer) {
      finishRace();
      endFrame(input);
      return;
    }
  }
  const comboBefore = race.combo;
  scoreStep(race, player, racers.filter((r) => !r.isPlayer), dt);
  if (race.combo > comboBefore && now - boostSoundAt > 0.25) {
    boostSoundAt = now;
    boostWhoosh();
  }
  for (const r of racers) {
    if (r.car.skid > 0.5) {
      const back = 26;
      addSkid(particles, r.car.x - Math.cos(r.car.angle) * back, r.car.y - Math.sin(r.car.angle) * back, r.car.angle);
    }
    if (r.car.scraping) {
      addSparks(particles, r.car.x, r.car.y, 3);
      if (now - scrapeSoundAt > 0.3) {
        scrapeSoundAt = now;
        scrapeBuzz();
      }
    }
  }
  for (const s of particles.skids) s.life -= dt * 0.12;
  particles.skids = particles.skids.filter((s) => s.life > 0);
  for (const s of particles.sparks) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt * 2.2;
  }
  particles.sparks = particles.sparks.filter((s) => s.life > 0);

  // --- camera follows the player, clamped so the view never leaves the world ---
  const halfW = 640 / CAM_SCALE;
  const halfH = 360 / CAM_SCALE;
  const tx = Math.max(WORLD.minX + halfW, Math.min(WORLD.maxX - halfW, player.car.x));
  const ty = Math.max(WORLD.minY + halfH, Math.min(WORLD.maxY - halfH, player.car.y));
  camera.x += (tx - camera.x) * Math.min(1, dt * 5);
  camera.y += (ty - camera.y) * Math.min(1, dt * 5);

  // --- wrong-way warning ---
  const info = nearestOnTrack(player.car.x, player.car.y);
  let ad = player.car.angle - info.angle;
  while (ad > Math.PI) ad -= Math.PI * 2;
  while (ad < -Math.PI) ad += Math.PI * 2;
  if (Math.abs(ad) > 2.2 && Math.abs(player.car.speed) > 60) {
    hud.center.textContent = 'WRONG WAY!';
  } else if (hud.center.textContent === 'WRONG WAY!') {
    hud.center.textContent = '';
  }

  // --- engine hum follows speed ---
  engineSound(Math.min(1, Math.abs(player.car.speed) / TOP_SPEED), player.car.boosting > 0);
  endFrame(input);
}

function updateHud() {
  const speedKmh = Math.round(Math.abs(player.car.speed) * 0.62);
  hud.lap.textContent = `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`;
  hud.speed.textContent = `${speedKmh}`;
  hud.pos.textContent = `${positionOf(racers, player)}${ordinal(positionOf(racers, player))}`;
  hud.time.textContent = formatTime(race.raceTime);
  hud.best.textContent = player.bestLap === null ? '--:--.---' : formatTime(player.bestLap);
  hud.points.textContent = `${race.points} PTS`;
  if (race.combo >= 2) {
    hud.combo.classList.remove('hidden');
    hud.combo.textContent = `BOOST COMBO x${race.combo}`;
  } else {
    hud.combo.classList.add('hidden');
  }
  if (lastLapTime === null) {
    hud.lastLap.textContent = '';
  } else {
    // Show the lap time itself; the delta only when it is big enough to read.
    let text = `LAST LAP ${formatTime(lastLapTime)}`;
    if (lastLapDelta !== null && Math.abs(lastLapDelta) >= 0.05) {
      const sign = lastLapDelta <= 0 ? '-' : '+';
      text += ` (${sign}${Math.abs(lastLapDelta).toFixed(2)}s)`;
    }
    hud.lastLap.textContent = text;
    hud.lastLap.style.color = lastLapDelta !== null && lastLapDelta > 0 ? '#ff6b6b' : '#7dff5e';
  }
}

function ordinal(n) {
  if (n === 1) return 'st';
  if (n === 2) return 'nd';
  if (n === 3) return 'rd';
  return 'th';
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  step(dt);
  render(ctx, { racers, player, race, camera }, particles, dt);
  updateHud();
  if (!window.__gameReady) window.__gameReady = true;
  requestAnimationFrame(loop);
}

// Read-only state for the screenshot driver (never a scene selector).
window.__raceState = () => ({
  state: race.state,
  lap: player ? player.lap : 1,
  position: player ? positionOf(racers, player) : 6,
  speedKmh: player ? Math.round(Math.abs(player.car.speed) * 0.62) : 0,
  raceTime: race.raceTime,
  points: race.points,
  combo: race.combo,
  px: player ? player.car.x : 0,
  attract: attract.active,
  results: race.results ? race.results.length : 0,
});

buildGrid();
showTitle();
requestAnimationFrame(loop);
