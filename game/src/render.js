// render.js — the canvas renderer.
// Draws the night circuit in one pass: dark grass, neon-edged asphalt, the
// checkered start line, glowing boost pads, grandstands with crowd dots, tire
// stacks, floodlight pools, billboards, skid marks, sparks, the six cars with
// headlight cones, and a live minimap. The camera follows the player. The HUD
// itself is DOM (index.html), so its text stays crisp at any zoom.

import {
  BILLBOARDS, BOOST_PADS, FLOODLIGHTS, GRANDSTANDS, ROAD_HALF,
  TIRE_STACKS, WORLD, centerlineSamples, pointAtDistance,
} from './track.js';

const VIEW_W = 1280;
const VIEW_H = 720;
export const CAM_SCALE = 1.0; // world px -> screen px: close enough that cars
// and the road fill the frame (a zoomed-out view left a sparse empty field).

// Deterministic ground speckle: dark grass tufts scattered across the world
// so the infield never reads as a flat black void.
const SPECKLE = (() => {
  const pts = [];
  let s = 1234567;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 900; i++) {
    pts.push({
      x: WORLD.minX - 200 + rnd() * (WORLD.maxX - WORLD.minX + 400),
      y: WORLD.minY - 200 + rnd() * (WORLD.maxY - WORLD.minY + 400),
      r: 2 + rnd() * 5,
      c: rnd(),
    });
  }
  return pts;
})();

// Deterministic crowd dots per grandstand (seeded by stand + seat index).
function crowdDot(standIndex, seat) {
  const s = (standIndex * 7919 + seat * 104729) % 1000 / 1000;
  const s2 = (standIndex * 104729 + seat * 7919) % 1000 / 1000;
  return [s, s2];
}

const CROWD_COLORS = ['#ffd23e', '#22e6ff', '#ff2ea6', '#ffffff', '#7dff5e'];

export function makeParticles() {
  return { skids: [], sparks: [] };
}

export function addSkid(particles, x, y, angle) {
  if (particles.skids.length > 420) particles.skids.shift();
  particles.skids.push({ x, y, angle, life: 1 });
}

export function addSparks(particles, x, y, n) {
  for (let i = 0; i < n; i++) {
    if (particles.sparks.length > 160) particles.sparks.shift();
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 180;
    particles.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1 });
  }
}

function drawTrackPath(ctx) {
  const pts = centerlineSamples();
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function drawCheckeredLine(ctx) {
  const p = pointAtDistance(0);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  const tx = Math.cos(p.angle);
  const ty = Math.sin(p.angle);
  const cell = 11;
  for (let row = -2; row < 2; row++) {
    for (let col = 0; col < Math.ceil((ROAD_HALF * 2) / cell); col++) {
      const cx = p.x + tx * row * cell + nx * (-ROAD_HALF + col * cell);
      const cy = p.y + ty * row * cell + ny * (-ROAD_HALF + col * cell);
      ctx.fillStyle = (row + col) % 2 === 0 ? '#ffffff' : '#111111';
      ctx.fillRect(cx - cell / 2, cy - cell / 2, cell, cell);
    }
  }
}

function drawCar(ctx, car, color, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Headlight cone: two soft beams ahead of the car.
  const beam = ctx.createLinearGradient(24, 0, 190, 0);
  beam.addColorStop(0, 'rgba(255, 244, 180, 0.34)');
  beam.addColorStop(1, 'rgba(255, 244, 180, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(20, -8);
  ctx.lineTo(190, -46);
  ctx.lineTo(190, 46);
  ctx.lineTo(20, 8);
  ctx.closePath();
  ctx.fill();
  // Body: a long silhouette with a neon outline so every car reads at a glance.
  ctx.shadowColor = color;
  ctx.shadowBlur = isPlayer ? 22 : 12;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-28, -14, 56, 28, 7);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(8, 10, 18, 0.92)';
  ctx.beginPath();
  ctx.roundRect(-8, -11, 22, 22, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(24, -11, 4, 5);
  ctx.fillRect(24, 6, 4, 5);
  ctx.fillStyle = '#ff3b30';
  ctx.fillRect(-28, -11, 3, 5);
  ctx.fillRect(-28, 6, 3, 5);
  if (car.boosting > 0) {
    ctx.fillStyle = '#7df9ff';
    ctx.beginPath();
    ctx.moveTo(-28, -8);
    ctx.lineTo(-44 - Math.random() * 22, 0);
    ctx.lineTo(-28, 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function render(ctx, view, particles, dt) {
  const { racers, player, race, camera } = view;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(VIEW_W / 2 - camera.x * CAM_SCALE, VIEW_H / 2 - camera.y * CAM_SCALE);
  ctx.scale(CAM_SCALE, CAM_SCALE);

  // --- ground: near-black night grass, speckled so it never reads as void ---
  ctx.fillStyle = '#0a1410';
  ctx.fillRect(WORLD.minX - 400, WORLD.minY - 400, WORLD.maxX - WORLD.minX + 800, WORLD.maxY - WORLD.minY + 800);
  for (const sp of SPECKLE) {
    ctx.fillStyle = sp.c < 0.5 ? 'rgba(26, 52, 34, 0.55)' : 'rgba(16, 34, 24, 0.6)';
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- asphalt: one wide stroke along the centerline ---
  drawTrackPath(ctx);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#23262e';
  ctx.lineWidth = ROAD_HALF * 2 + 26;
  ctx.stroke();
  ctx.strokeStyle = '#2e323d';
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();

  // --- neon edges: cyan outside, magenta inside ---
  drawTrackPath(ctx);
  ctx.strokeStyle = '#22e6ff';
  ctx.lineWidth = 5;
  ctx.setLineDash([]);
  ctx.shadowColor = '#22e6ff';
  ctx.shadowBlur = 16;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // --- centre dashes ---
  drawTrackPath(ctx);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);

  drawCheckeredLine(ctx);

  // --- boost pads: glowing chevrons on the racing line ---
  const pulse = 0.65 + Math.sin(performance.now() / 240) * 0.35;
  for (const pad of BOOST_PADS) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.fillStyle = `rgba(125, 249, 255, ${0.5 * pulse})`;
    ctx.shadowColor = '#7df9ff';
    ctx.shadowBlur = 18;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-14 + i * 18, -30);
      ctx.lineTo(6 + i * 18, 0);
      ctx.lineTo(-14 + i * 18, 30);
      ctx.lineTo(-2 + i * 18, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // --- tire stacks ---
  for (const t of TIRE_STACKS) {
    ctx.fillStyle = '#15181f';
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(t.x, t.y, 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // --- grandstands with crowd dots ---
  GRANDSTANDS.forEach((g, gi) => {
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle);
    ctx.fillStyle = '#1a1d26';
    ctx.fillRect(-g.w / 2, -g.h / 2, g.w, g.h);
    ctx.strokeStyle = '#22e6ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(-g.w / 2, -g.h / 2, g.w, g.h);
    const seats = Math.floor(g.w / 14);
    for (let s = 0; s < seats; s++) {
      const [u, v] = crowdDot(gi, s);
      ctx.fillStyle = CROWD_COLORS[s % CROWD_COLORS.length];
      ctx.fillRect(-g.w / 2 + 8 + s * 14, -g.h / 2 + 8 + v * (g.h - 20), 5, 5);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(g.label, 0, -g.h / 2 - 10);
    ctx.restore();
  });

  // --- billboards ---
  for (const b of BILLBOARDS) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = '#10131a';
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 3;
    ctx.shadowColor = b.color;
    ctx.shadowBlur = 14;
    ctx.fillRect(-70, -24, 140, 48);
    ctx.strokeRect(-70, -24, 140, 48);
    ctx.shadowBlur = 0;
    ctx.fillStyle = b.color;
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.text, 0, 1);
    ctx.restore();
  }

  // --- floodlight pools ---
  ctx.globalCompositeOperation = 'lighter';
  for (const f of FLOODLIGHTS) {
    const g = ctx.createRadialGradient(f.x, f.y, 8, f.x, f.y, 210);
    g.addColorStop(0, 'rgba(255, 240, 170, 0.28)');
    g.addColorStop(1, 'rgba(255, 240, 170, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 210, 0, Math.PI * 2);
    ctx.fill();
    // Lamp head seen from above: a small hot core. The old side-view pole
    // rect (6x26) floated on the grass as a stray white bar in screenshots.
    ctx.fillStyle = 'rgba(255, 246, 200, 0.95)';
    ctx.beginPath();
    ctx.arc(f.x, f.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  // --- skid marks (fade with life) ---
  for (const s of particles.skids) {
    ctx.strokeStyle = `rgba(10, 10, 12, ${0.55 * s.life})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(s.x - Math.cos(s.angle) * 12, s.y - Math.sin(s.angle) * 12);
    ctx.lineTo(s.x + Math.cos(s.angle) * 12, s.y + Math.sin(s.angle) * 12);
    ctx.stroke();
  }

  // --- cars, player last so it sits on top ---
  const sorted = [...racers].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const r of sorted) drawCar(ctx, r.car, r.color, r.isPlayer);

  // --- sparks ---
  for (const s of particles.sparks) {
    ctx.fillStyle = `rgba(255, 210, 62, ${Math.max(0, s.life)})`;
    ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
  }

  ctx.restore();

  // --- minimap: whole circuit, all six dots, finish tick ---
  const mapW = 218;
  const mapH = 148;
  const mapX = VIEW_W - mapW - 18;
  const mapY = VIEW_H - mapH - 18;
  ctx.fillStyle = 'rgba(8, 10, 16, 0.82)';
  ctx.fillRect(mapX - 8, mapY - 8, mapW + 16, mapH + 16);
  ctx.strokeStyle = '#22e6ff';
  ctx.lineWidth = 1;
  ctx.strokeRect(mapX - 8, mapY - 8, mapW + 16, mapH + 16);
  const sx = mapW / (WORLD.maxX - WORLD.minX);
  const sy = mapH / (WORLD.maxY - WORLD.minY);
  const mx = (x) => mapX + (x - WORLD.minX) * sx;
  const my = (y) => mapY + (y - WORLD.minY) * sy;
  // The minimap path must be built in minimap coords (the old code stroked
  // the world-space path, which landed almost entirely off the box).
  const pts = centerlineSamples();
  ctx.strokeStyle = '#5a6272';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(mx(pts[0].x), my(pts[0].y));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(mx(pts[i].x), my(pts[i].y));
  ctx.closePath();
  ctx.stroke();
  const fp = pointAtDistance(0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mx(fp.x) - 3, my(fp.y) - 3, 6, 6);
  for (const r of racers) {
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(mx(r.car.x), my(r.car.y), r.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (r.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('NEON MIDNIGHT CIRCUIT', mapX - 8, mapY - 14);
}
