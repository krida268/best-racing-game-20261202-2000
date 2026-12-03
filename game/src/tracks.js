// Circuit definitions and track geometry for Crescent Grand Prix.
// A circuit is a closed loop of control points. This module turns those
// points into evenly spaced samples along a Catmull-Rom spline and derives
// everything the rest of the game needs from them: tangents, curvature,
// per-sample corner speed limits, a smoothed racing line, sector gates,
// boost pad spots and brake-marker board spots.

export const TRACKS = [
  {
    id: 'crescent-key',
    name: 'Crescent Key Circuit',
    tagline: 'Technical: hairpin, chicane, long main straight',
    halfWidth: 52,
    theme: { grass: '#2f7a38', stripe: 'rgba(255,255,255,0.055)', banner: 'CRESCENT GP' },
    points: [
      [700, 1240], [1100, 1240], [1500, 1230], [1800, 1160], [2020, 980],
      [2060, 760], [1960, 560], [1760, 430], [1560, 380], [1400, 400],
      [1330, 500], [1380, 610], [1240, 660], [1060, 600], [900, 650],
      [760, 560], [640, 430], [430, 430], [280, 560], [220, 800],
      [260, 1030], [420, 1190],
    ],
    boostFractions: [0.055, 0.52],
  },
  {
    id: 'sweeper-bay',
    name: 'Sweeper Bay Circuit',
    tagline: 'Fast and flowing: long sweepers, late braking',
    halfWidth: 58,
    theme: { grass: '#2b7a5e', stripe: 'rgba(255,255,255,0.05)', banner: 'SWEEPER BAY' },
    points: [
      [650, 1220], [1050, 1250], [1450, 1220], [1800, 1080], [2000, 860],
      [1980, 600], [1780, 400], [1450, 300], [1220, 348], [980, 282],
      [760, 350], [480, 500], [300, 740], [300, 990], [430, 1150],
    ],
    boostFractions: [0.07, 0.47, 0.8],
  },
  {
    id: 'harbour-hairpins',
    name: 'Harbour Hairpins',
    tagline: 'Tight and twisty: two hairpins, no room to relax',
    halfWidth: 44,
    theme: { grass: '#4a7a35', stripe: 'rgba(255,255,255,0.05)', banner: 'HARBOUR GP' },
    points: [
      [400, 1000], [800, 1030], [1200, 1000], [1450, 900], [1520, 720],
      [1420, 560], [1250, 520], [1120, 600], [1000, 520], [880, 400],
      [760, 300], [580, 280], [430, 360], [360, 540], [380, 760], [340, 900],
    ],
    boostFractions: [0.06, 0.55],
  },
];

const SAMPLES_PER_SEGMENT = 14;
const MAX_LATERAL_ACCEL = 265;
const BRAKE_DECEL = 195;
const MIN_CORNER_SPEED = 88;
const TOP_SPEED_REFERENCE = 335;

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleSplinePoints(points) {
  const samples = [];
  const count = points.length;
  for (let i = 0; i < count; i++) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      const [x, y] = catmullRomPoint(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT);
      samples.push({ x, y });
    }
  }
  return samples;
}

function angleDifference(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function measureTangentsAndCurvature(samples) {
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const prev = samples[(i - 1 + n) % n];
    const next = samples[(i + 1) % n];
    const here = samples[i];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    here.tx = dx / len;
    here.ty = dy / len;
    here.angle = Math.atan2(dy, dx);
    const segLen = Math.hypot(next.x - here.x, next.y - here.y) || 1;
    here.segLen = segLen;
  }
  for (let i = 0; i < n; i++) {
    const here = samples[i];
    const next = samples[(i + 1) % n];
    const turn = angleDifference(next.angle, here.angle);
    here.signedCurvature = turn / Math.max(here.segLen, 1);
    here.curvature = Math.abs(here.signedCurvature);
  }
  // Smooth curvature over a small window so one kink does not spike.
  const raw = samples.map((s) => s.curvature);
  const rawSigned = samples.map((s) => s.signedCurvature);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let signed = 0;
    for (let k = -3; k <= 3; k++) {
      sum += raw[(i + k + n) % n];
      signed += rawSigned[(i + k + n) % n];
    }
    samples[i].curvature = sum / 7;
    samples[i].signedCurvature = signed / 7;
  }
}

function computeCornerSpeedLimits(samples) {
  const n = samples.length;
  for (const s of samples) {
    const cornerSpeed = Math.sqrt(MAX_LATERAL_ACCEL / Math.max(s.curvature, 0.0004));
    s.speedLimit = Math.min(TOP_SPEED_REFERENCE, Math.max(MIN_CORNER_SPEED, cornerSpeed));
  }
  // Walk backwards so every approach speed already respects the braking
  // distance into the next slower corner: early braking is rewarded.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = n - 1; i >= 0; i--) {
      const here = samples[i];
      const next = samples[(i + 1) % n];
      const reachable = Math.sqrt(next.speedLimit * next.speedLimit + 2 * BRAKE_DECEL * here.segLen);
      if (here.speedLimit > reachable) here.speedLimit = reachable;
    }
  }
}

function computeRacingLineOffsets(samples, halfWidth) {
  const n = samples.length;
  const reach = halfWidth * 0.55;
  for (let i = 0; i < n; i++) {
    // Aim for the inside of the corner a little ahead, like a real line.
    let pull = 0;
    for (let k = 0; k < 14; k++) {
      pull += samples[(i + k) % n].signedCurvature;
    }
    const offset = -pull * 900;
    samples[i].racingOffset = Math.max(-reach, Math.min(reach, offset));
  }
  const raw = samples.map((s) => s.racingOffset);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -4; k <= 4; k++) sum += raw[(i + k + n) % n];
    samples[i].racingOffset = sum / 9;
  }
}

function measureBounds(samples) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    if (s.x < minX) minX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.x > maxX) maxX = s.x;
    if (s.y > maxY) maxY = s.y;
  }
  return { minX, minY, maxX, maxY };
}

function findSlowestSampleIndex(samples) {
  let best = 0;
  for (let i = 1; i < samples.length; i++) {
    if (samples[i].speedLimit < samples[best].speedLimit) best = i;
  }
  return best;
}

// The second-hardest corner, far enough around the lap from the slowest
// that its brake boards never crowd the first set.
function findSecondSlowestSampleIndex(samples, slowest) {
  const n = samples.length;
  let best = -1;
  for (let i = 0; i < n; i++) {
    const gap = Math.min(Math.abs(i - slowest), n - Math.abs(i - slowest));
    if (gap < n * 0.22) continue;
    if (best === -1 || samples[i].speedLimit < samples[best].speedLimit) best = i;
  }
  return best;
}

function brakeBoardsForCorner(n, cornerIndex) {
  return [
    { sampleIndex: (cornerIndex - 34 + n) % n, label: '150' },
    { sampleIndex: (cornerIndex - 22 + n) % n, label: '100' },
    { sampleIndex: (cornerIndex - 11 + n) % n, label: '50' },
  ];
}

export function buildTrackGeometry(definition) {
  const samples = sampleSplinePoints(definition.points);
  measureTangentsAndCurvature(samples);
  computeCornerSpeedLimits(samples);
  computeRacingLineOffsets(samples, definition.halfWidth);
  let length = 0;
  for (const s of samples) {
    s.dist = length;
    length += s.segLen;
  }
  const n = samples.length;
  const slowest = findSlowestSampleIndex(samples);
  const secondSlowest = findSecondSlowestSampleIndex(samples, slowest);
  const brakeBoards = brakeBoardsForCorner(n, slowest);
  if (secondSlowest >= 0) brakeBoards.push(...brakeBoardsForCorner(n, secondSlowest));
  return {
    id: definition.id,
    name: definition.name,
    tagline: definition.tagline,
    theme: definition.theme,
    halfWidth: definition.halfWidth,
    samples,
    length,
    bounds: measureBounds(samples),
    sectorIndices: [0, Math.floor(n * 0.25), Math.floor(n * 0.5), Math.floor(n * 0.75)],
    boostPads: definition.boostFractions.map((f) => Math.floor(f * n) % n),
    brakeBoards,
    slowestSampleIndex: slowest,
  };
}

export function wrapSampleIndex(track, index) {
  const n = track.samples.length;
  return ((index % n) + n) % n;
}

export function trackPointAt(track, sampleIndex, lateralOffset) {
  const s = track.samples[wrapSampleIndex(track, sampleIndex)];
  // Left-hand normal of the direction of travel.
  const nx = -s.ty;
  const ny = s.tx;
  return { x: s.x + nx * lateralOffset, y: s.y + ny * lateralOffset, angle: s.angle };
}

export function nearestTrackSample(track, x, y, hintIndex) {
  const samples = track.samples;
  const n = samples.length;
  let bestIndex = wrapSampleIndex(track, hintIndex || 0);
  let bestDist = Infinity;
  const consider = (i) => {
    const s = samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestDist) {
      bestDist = d;
      bestIndex = i;
    }
  };
  if (hintIndex === undefined || hintIndex === null) {
    for (let i = 0; i < n; i += 6) consider(i);
    const coarse = bestIndex;
    for (let k = -8; k <= 8; k++) consider(wrapSampleIndex(track, coarse + k));
  } else {
    for (let k = -46; k <= 46; k++) consider(wrapSampleIndex(track, hintIndex + k));
  }
  const s = samples[bestIndex];
  const nx = -s.ty;
  const ny = s.tx;
  const lateral = (x - s.x) * nx + (y - s.y) * ny;
  const along = (x - s.x) * s.tx + (y - s.y) * s.ty;
  return {
    index: bestIndex,
    lateral,
    along,
    distance: Math.sqrt(bestDist),
    progress: s.dist + along,
  };
}

export function speedLimitAhead(track, sampleIndex, lookaheadSamples) {
  let limit = Infinity;
  for (let k = 0; k <= lookaheadSamples; k++) {
    const s = track.samples[wrapSampleIndex(track, sampleIndex + k)];
    if (s.speedLimit < limit) limit = s.speedLimit;
  }
  return limit;
}
