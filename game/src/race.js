// race.js — the race itself: countdown, laps, positions, timing, scoring.
// State machine: 'title' -> 'countdown' -> 'racing' -> 'finished'. There is
// no other screen and no dead end: from 'finished' the player restarts with R
// or a click, from anywhere R restarts the race, and the title starts on
// Enter or a click. A lap only counts when every checkpoint was passed in
// order and the car crosses the checkered line — cutting the track never
// banks a lap. The BOOST COMBO grows on boost pads and near-miss overtakes
// and pays points; it is the risk-pays math the HUD shows live.

import { BOOST_PADS, LAP_CHECKPOINTS, nearestOnTrack, trackLength } from './track.js';
import { hitBoostPad } from './physics.js';

export const TOTAL_LAPS = 3;

export function makeRace() {
  return {
    state: 'title', // title | countdown | racing | finished
    countdown: 0,
    countdownShown: 3,
    raceTime: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    points: 0,
    combo: 0,
    comboTimer: 0,
    comboBest: 0,
    nearMisses: 0,
    boosts: 0,
    results: null, // filled at the finish: rows of {name, color, laps, totalTime, bestLap, isPlayer}
  };
}

export function startCountdown(race) {
  race.state = 'countdown';
  race.countdown = 3.0;
  race.countdownShown = 3;
  race.raceTime = 0;
  race.lapStart = 0;
  race.lapTimes = [];
  race.bestLap = null;
  race.points = 0;
  race.combo = 0;
  race.comboTimer = 0;
  race.comboBest = 0;
  race.nearMisses = 0;
  race.boosts = 0;
  race.results = null;
}

// One entry in the field. `progress` is distance along the current lap.
export function makeRacer(name, color, isPlayer) {
  return {
    name, color, isPlayer,
    lap: 1,
    progress: 0,
    lastDist: 0,
    checkpointsHit: [false, false, false],
    finished: false,
    finishTime: null,
    lapTimes: [],
    lapStart: 0,
    bestLap: null,
    car: null, // attached by main.js
  };
}

// Crossed the line with all checkpoints? Then the lap counts.
function lapComplete(racer) {
  return racer.checkpointsHit.every(Boolean);
}

function checkpointIndex(progress) {
  const f = progress / trackLength();
  for (let i = 0; i < LAP_CHECKPOINTS.length; i++) {
    if (f >= LAP_CHECKPOINTS[i] && f < LAP_CHECKPOINTS[i] + 0.08) return i;
  }
  return -1;
}

// Advance one racer's lap bookkeeping for a step. Returns 'lap' when a lap
// was just banked, 'finish' when the race is done for this racer.
export function advanceRacer(racer, race, dt) {
  if (racer.finished) return null;
  const info = nearestOnTrack(racer.car.x, racer.car.y);
  const prev = racer.lastDist;
  racer.lastDist = info.dist;
  racer.progress = info.dist;

  const cp = checkpointIndex(info.dist);
  if (cp >= 0) racer.checkpointsHit[cp] = true;

  // Crossed the start/finish line forward (dist wrapped from ~max to ~0).
  if (prev > trackLength() * 0.85 && info.dist < trackLength() * 0.15) {
    if (lapComplete(racer)) {
      const lapTime = race.raceTime - racer.lapStart;
      racer.lapTimes.push(lapTime);
      if (racer.bestLap === null || lapTime < racer.bestLap) racer.bestLap = lapTime;
      racer.lapStart = race.raceTime;
      racer.checkpointsHit = [false, false, false];
      if (racer.lap >= TOTAL_LAPS) {
        racer.finished = true;
        racer.finishTime = race.raceTime;
        return 'finish';
      }
      racer.lap += 1;
      return 'lap';
    }
  }
  return null;
}

// Boost pads + near-miss scoring for the player. Call every step while racing.
export function scoreStep(race, player, rivals, dt) {
  for (const pad of BOOST_PADS) {
    if (pad.cooldown > 0) pad.cooldown -= dt;
    if (hitBoostPad(player.car, pad)) {
      race.boosts += 1;
      race.combo += 1;
      race.comboTimer = 4;
      race.points += 25 * race.combo;
      if (race.combo > race.comboBest) race.comboBest = race.combo;
    }
  }
  if (race.comboTimer > 0) {
    race.comboTimer -= dt;
    if (race.comboTimer <= 0) race.combo = 0;
  }
  // Near-miss: slip past a rival within a car length while going faster.
  for (const r of rivals) {
    if (r.finished || r.passed) continue;
    const dx = r.car.x - player.car.x;
    const dy = r.car.y - player.car.y;
    const gap = Math.hypot(dx, dy);
    const closing = player.car.speed - r.car.speed;
    if (gap < 64 && gap > 26 && closing > 40) {
      r.passed = true;
      race.nearMisses += 1;
      race.combo += 1;
      race.comboTimer = 4;
      race.points += 50 * race.combo;
      if (race.combo > race.comboBest) race.comboBest = race.combo;
    }
    if (gap > 200) r.passed = false;
  }
}

// Rank the field by total distance raced: lap first, then progress.
export function rankField(racers) {
  const scored = racers.map((r) => ({
    racer: r,
    total: (r.finished ? TOTAL_LAPS : r.lap - 1) * trackLength() + r.progress,
  }));
  scored.sort((a, b) => b.total - a.total);
  return scored.map((s, i) => ({ ...s, position: i + 1 }));
}

export function positionOf(racers, racer) {
  return rankField(racers).find((s) => s.racer === racer).position;
}

// Freeze the results table the moment the player finishes. Unfinished rivals
// get a projected total from their remaining distance at their own average
// speed, so the table shows distinct, plausible times in finishing order.
export function buildResults(race, racers) {
  const ranked = rankField(racers);
  race.results = ranked.map((s) => {
    const r = s.racer;
    let totalTime;
    if (r.finished) {
      totalTime = r.finishTime;
    } else {
      const raced = (r.lap - 1) * trackLength() + r.progress;
      const remaining = TOTAL_LAPS * trackLength() - raced;
      const avgSpeed = r.bestLap ? trackLength() / r.bestLap : trackLength() / 15;
      totalTime = race.raceTime + remaining / avgSpeed;
    }
    return {
      position: s.position,
      name: r.name,
      color: r.color,
      isPlayer: r.isPlayer,
      totalTime,
      bestLap: r.bestLap,
      laps: r.finished ? TOTAL_LAPS : r.lap,
    };
  });
  return race.results;
}

export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t % 1) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}
