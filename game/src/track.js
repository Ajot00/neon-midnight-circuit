// track.js — Neon Midnight Circuit: the track itself.
// One closed loop defined by control points, smoothed with a Catmull-Rom spline
// into a sampled centerline. Also owns the road geometry (width, barriers),
// the checkpoints, the 8 boost pads, the checkered start/finish line and every
// trackside decoration (grandstands, tire stacks, floodlights, billboards).
// Nothing here knows about cars or racing; it only answers geometry questions.

export const ROAD_HALF = 62; // half the drivable road width, in world pixels
export const BARRIER_HALF = ROAD_HALF + 14; // barrier line: past this you scrape
export const LAP_CHECKPOINTS = [0.25, 0.5, 0.75]; // fractions of a lap

// Control points of the loop (world coords, y down). The shape: a long start
// straight along the bottom, a fast right-hand sweeper top-right, a tight
// hairpin top-left, and an S-curve complex down the left side.
const CONTROL_POINTS = [
  [300, 1400], [900, 1450], [1700, 1420], [2200, 1350],
  [2400, 1100], [2350, 700], [2100, 450], [1600, 300],
  [1100, 280], [700, 350], [450, 600], [500, 900],
  [350, 1150],
];

const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed spline into a dense centerline with cumulative lengths.
function sampleCenterline() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT);
      samples.push({ x, y });
    }
  }
  let total = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const seg = Math.hypot(dx, dy);
    a.dist = total;
    a.angle = Math.atan2(dy, dx);
    total += seg;
  }
  return { samples, total };
}

const { samples: CENTERLINE, total: TRACK_LENGTH } = sampleCenterline();

// World bounds, for the camera clamp and the minimap.
export const WORLD = { minX: 180, minY: 130, maxX: 2560, maxY: 1600 };

// 8 boost pads placed on the racing line, one per sector of the lap.
export const BOOST_PADS = [0.12, 0.24, 0.36, 0.48, 0.60, 0.72, 0.84, 0.94]
  .map((f) => {
    const p = pointAtDistance(f * TRACK_LENGTH);
    return { x: p.x, y: p.y, angle: p.angle, radius: 46, cooldown: 0 };
  });

// Trackside dressing. Grandstands sit outside corners, tire stacks guard the
// hairpin and chicane, floodlights throw light pools onto the asphalt,
// billboards carry the circuit's own invented brand names.
export const GRANDSTANDS = [
  { x: 1050, y: 1560, w: 420, h: 46, angle: 0.02, label: 'MAIN STAND' },
  { x: 2280, y: 560, w: 300, h: 42, angle: 1.35, label: 'SWEEPER STAND' },
  { x: 620, y: 180, w: 340, h: 42, angle: -0.05, label: 'HAIRPIN STAND' },
];
export const TIRE_STACKS = [
  { x: 420, y: 470 }, { x: 480, y: 520 }, { x: 380, y: 560 },
  { x: 2360, y: 980 }, { x: 2400, y: 1040 }, { x: 2320, y: 1100 },
  { x: 260, y: 1240 }, { x: 320, y: 1290 }, { x: 2100, y: 560 },
  { x: 1560, y: 420 }, { x: 1120, y: 420 },
];
export const FLOODLIGHTS = [
  { x: 700, y: 1320 }, { x: 1500, y: 1300 }, { x: 2250, y: 900 },
  { x: 1900, y: 380 }, { x: 900, y: 380 }, { x: 420, y: 800 },
  { x: 420, y: 1250 }, { x: 1400, y: 560 },
  // Infield pools so the middle of the frame never reads as empty dark grass.
  { x: 1100, y: 900 }, { x: 1750, y: 950 },
];
export const BILLBOARDS = [
  { x: 1700, y: 1300, text: 'NEON', color: '#22e6ff' },
  { x: 2450, y: 800, text: 'MIDNIGHT', color: '#ff2ea6' },
  { x: 900, y: 160, text: 'APEX', color: '#ffd23e' },
  { x: 240, y: 1050, text: 'TURBO', color: '#7dff5e' },
];

export function trackLength() {
  return TRACK_LENGTH;
}

export function centerlineSamples() {
  return CENTERLINE;
}

// Point on the centerline at a distance along the lap (wraps past the line).
export function pointAtDistance(d) {
  const wrapped = ((d % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  let lo = 0;
  let hi = CENTERLINE.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (CENTERLINE[mid].dist <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const a = CENTERLINE[lo];
  const b = CENTERLINE[(lo + 1) % CENTERLINE.length];
  const segLen = (b.dist - a.dist + TRACK_LENGTH) % TRACK_LENGTH || 1;
  const t = (wrapped - a.dist) / segLen;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: a.angle,
    index: lo,
  };
}

// Nearest centerline sample to a world point. A full scan is cheap: ~624
// samples, 6 cars, 60 frames a second is ~225k distance checks a second.
export function nearestOnTrack(x, y) {
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < CENTERLINE.length; i++) {
    const dx = CENTERLINE[i].x - x;
    const dy = CENTERLINE[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const s = CENTERLINE[best];
  return {
    index: best,
    dist: s.dist,
    lateral: Math.sqrt(bestD2),
    angle: s.angle,
    // Signed lateral offset: positive = left of the driving direction.
    side: Math.sign((x - s.x) * -Math.sin(s.angle) + (y - s.y) * Math.cos(s.angle)) || 1,
  };
}

// Start/finish line pose: on the bottom straight, facing +x.
export function startPose(laneOffset) {
  const p = pointAtDistance(0);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  return { x: p.x + nx * laneOffset, y: p.y + ny * laneOffset, angle: p.angle };
}
