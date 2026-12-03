// World rendering for Crescent Grand Prix.
// Draws the grass, asphalt ribbon, red-white kerbs, checkered finish line
// and gantry, brake-marker boards, boost pads, skid marks, particles and
// the eight cars, all from a camera that follows the player and widens a
// little at speed so velocity reads in a still frame.

import { speedOf } from './physics.js';

export const VIEW_WIDTH = 1024;
export const VIEW_HEIGHT = 640;

export function createCamera() {
  return { x: 0, y: 0, viewHeight: 560 };
}

export function cameraScale(camera) {
  return VIEW_HEIGHT / camera.viewHeight;
}

export function worldToScreen(camera, x, y) {
  const scale = cameraScale(camera);
  return {
    x: (x - camera.x) * scale + VIEW_WIDTH / 2,
    y: (y - camera.y) * scale + VIEW_HEIGHT / 2,
  };
}

export function updateCamera(camera, car, dt) {
  const speed = speedOf(car);
  // The view widens with speed, and boost kicks it a touch wider still,
  // so the world visibly rushes when the meter burns.
  const boostKick = car.boostActive ? 46 : 0;
  const targetHeight = 540 + Math.min(speed / 340, 1) * 130 + boostKick;
  camera.viewHeight += (targetHeight - camera.viewHeight) * Math.min(1, dt * 2.2);
  const lookX = car.x + car.vx * 0.32;
  const lookY = car.y + car.vy * 0.32;
  const ease = Math.min(1, dt * 5.5);
  camera.x += (lookX - camera.x) * ease;
  camera.y += (lookY - camera.y) * ease;
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function minDistanceToTrack(track, x, y) {
  let best = Infinity;
  for (let i = 0; i < track.samples.length; i += 3) {
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

export function buildTrackDecorations(track) {
  if (track.decorations) return track.decorations;
  const rand = seededRandom(track.id.length * 7919 + track.samples.length);
  const trees = [];
  const n = track.samples.length;
  for (let i = 0; i < n; i += 7) {
    const s = track.samples[i];
    const side = rand() > 0.5 ? 1 : -1;
    const offset = track.halfWidth + 42 + rand() * 110;
    const x = s.x - s.ty * offset * side;
    const y = s.y + s.tx * offset * side;
    if (minDistanceToTrack(track, x, y) > track.halfWidth + 24) {
      trees.push({ x, y, r: 12 + rand() * 14, tone: rand(), lean: rand() * Math.PI * 2 });
    }
  }
  // Tire stacks guard the outside of every real corner, the way a
  // marshal post would: white-red-white rings a driver can aim past.
  const tireStacks = [];
  for (let i = 0; i < n; i += 5) {
    const s = track.samples[i];
    if (s.curvature < 0.005) continue;
    const outside = s.signedCurvature >= 0 ? -1 : 1;
    const offset = outside * (track.halfWidth + 15);
    const x = s.x - s.ty * offset;
    const y = s.y + s.tx * offset;
    if (minDistanceToTrack(track, x, y) > track.halfWidth + 8) {
      tireStacks.push({ x, y, r: 6.5 + rand() * 2 });
    }
  }
  // Sponsor boards line the main straight so the run to the line feels
  // like an event, not a road through a field.
  const banners = [];
  const bannerWords = [track.theme.banner, 'DRIFT', 'BOOST', 'APEX', track.theme.banner, 'SLIPSTREAM'];
  for (let k = 0; k < 6; k++) {
    const idx = ((k * 9 - 22) % n + n) % n;
    const s = track.samples[idx];
    const side = k % 2 === 0 ? 1 : -1;
    const offset = side * (track.halfWidth + 24);
    const x = s.x - s.ty * offset;
    const y = s.y + s.tx * offset;
    if (minDistanceToTrack(track, x, y) > track.halfWidth + 12) {
      banners.push({ x, y, angle: s.angle, word: bannerWords[k], flip: side < 0 });
    }
  }
  // A gravel trap waits outside the slowest corner for anyone who
  // brakes a car-length too late.
  const slow = track.samples[track.slowestSampleIndex];
  const slowOutside = slow.signedCurvature >= 0 ? -1 : 1;
  const runoff = {
    x: slow.x - slow.ty * slowOutside * (track.halfWidth + 34),
    y: slow.y + slow.tx * slowOutside * (track.halfWidth + 34),
    angle: slow.angle,
    rx: 66,
    ry: 30,
  };
  const ponds = [];
  const b = track.bounds;
  const candidates = [
    [0.5, 0.52], [0.34, 0.38], [0.66, 0.62], [0.5, 0.3], [0.42, 0.66],
  ];
  for (const [fx, fy] of candidates) {
    const x = b.minX + (b.maxX - b.minX) * fx;
    const y = b.minY + (b.maxY - b.minY) * fy;
    if (minDistanceToTrack(track, x, y) > track.halfWidth + 85) {
      ponds.push({ x, y, rx: 70 + rand() * 50, ry: 40 + rand() * 26 });
    }
    if (ponds.length >= 2) break;
  }
  const startSample = track.samples[14 % n];
  let grandstand = null;
  for (const side of [1, -1]) {
    const offset = track.halfWidth + 62;
    const x = startSample.x - startSample.ty * offset * side;
    const y = startSample.y + startSample.tx * offset * side;
    if (minDistanceToTrack(track, x, y) > track.halfWidth + 34) {
      grandstand = { x, y, angle: startSample.angle, side };
      break;
    }
  }
  track.decorations = { trees, ponds, grandstand, tireStacks, banners, runoff };
  return track.decorations;
}

function viewBounds(camera) {
  const scale = cameraScale(camera);
  const halfW = VIEW_WIDTH / 2 / scale;
  const halfH = VIEW_HEIGHT / 2 / scale;
  return {
    minX: camera.x - halfW - 80,
    maxX: camera.x + halfW + 80,
    minY: camera.y - halfH - 80,
    maxY: camera.y + halfH + 80,
  };
}

function cellHash(gx, gy) {
  let h = (gx * 374761393 + gy * 668265263) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = (h * 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

// Mow stripes run across the whole circuit like a groundskeeper's
// passes, and seeded speckles break the flatness so speed has texture
// to flow against. Both are pure functions of world position, so the
// ground never shimmers or repeats obviously.
function drawGrass(ctx, camera, theme) {
  const bounds = viewBounds(camera);
  const scale = cameraScale(camera);
  ctx.fillStyle = theme.grass;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const band = 150;
  const startBand = Math.floor(bounds.minY / band) * band;
  for (let gy = startBand; gy < bounds.maxY; gy += band) {
    if (Math.abs(Math.round(gy / band)) % 2 === 0) continue;
    const p = worldToScreen(camera, bounds.minX, gy);
    ctx.fillStyle = theme.stripe;
    ctx.fillRect(0, p.y, VIEW_WIDTH, band * scale + 1);
  }
  const cell = 64;
  const startX = Math.floor(bounds.minX / cell) * cell;
  const startY = Math.floor(bounds.minY / cell) * cell;
  for (let gx = startX; gx < bounds.maxX; gx += cell) {
    for (let gy = startY; gy < bounds.maxY; gy += cell) {
      const h = cellHash(Math.round(gx / cell), Math.round(gy / cell));
      if (h < 0.45) continue;
      const p = worldToScreen(camera, gx + h * 40, gy + (h * 97 % 1) * 40);
      ctx.fillStyle = h > 0.85 ? 'rgba(255,255,220,0.10)' : 'rgba(0,0,0,0.07)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, (5 + h * 9) * scale, (3 + h * 5) * scale, h * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPondsAndTrees(ctx, track, camera) {
  const deco = buildTrackDecorations(track);
  const scale = cameraScale(camera);
  for (const pond of deco.ponds) {
    const p = worldToScreen(camera, pond.x, pond.y);
    ctx.fillStyle = '#2b6cb0';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, pond.rx * scale, pond.ry * scale, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(p.x - pond.rx * scale * 0.25, p.y - pond.ry * scale * 0.25, pond.rx * scale * 0.45, pond.ry * scale * 0.4, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const tree of deco.trees) {
    const p = worldToScreen(camera, tree.x, tree.y);
    if (p.x < -60 || p.x > VIEW_WIDTH + 60 || p.y < -60 || p.y > VIEW_HEIGHT + 60) continue;
    const r = tree.r * scale;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(p.x + r * 0.3, p.y + r * 0.35, r, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Three overlapping canopy blobs read as foliage, not a billiard ball.
    const tones = tree.tone > 0.5 ? ['#1e5c28', '#256b31', '#2e7d3a'] : ['#256b31', '#1e5c28', '#357f42'];
    for (let k = 0; k < 3; k++) {
      const a = tree.lean + k * 2.1;
      const ox = Math.cos(a) * r * 0.32;
      const oy = Math.sin(a) * r * 0.32;
      ctx.fillStyle = tones[k];
      ctx.beginPath();
      ctx.arc(p.x + ox, p.y + oy, r * (k === 0 ? 0.85 : 0.62), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath();
    ctx.arc(p.x - r * 0.3, p.y - r * 0.3, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTireStacks(ctx, track, camera) {
  const deco = buildTrackDecorations(track);
  const scale = cameraScale(camera);
  for (const stack of deco.tireStacks) {
    const p = worldToScreen(camera, stack.x, stack.y);
    if (p.x < -40 || p.x > VIEW_WIDTH + 40 || p.y < -40 || p.y > VIEW_HEIGHT + 40) continue;
    const r = stack.r * scale;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x + r * 0.25, p.y + r * 0.3, r, r * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#23262b';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d62828';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5f5f5';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBanners(ctx, track, camera) {
  const deco = buildTrackDecorations(track);
  const scale = cameraScale(camera);
  for (const banner of deco.banners) {
    const p = worldToScreen(camera, banner.x, banner.y);
    if (p.x < -140 || p.x > VIEW_WIDTH + 140 || p.y < -140 || p.y > VIEW_HEIGHT + 140) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    let a = banner.angle;
    if (banner.flip) a += Math.PI;
    while (a > Math.PI / 2) a -= Math.PI;
    while (a < -Math.PI / 2) a += Math.PI;
    ctx.rotate(a);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#16202b';
    ctx.fillRect(-46, -11, 92, 22);
    ctx.fillStyle = '#ffd60a';
    ctx.fillRect(-46, -11, 92, 4);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(banner.word, 0, 2);
    ctx.restore();
  }
}

function drawRunoff(ctx, track, camera) {
  const deco = buildTrackDecorations(track);
  const scale = cameraScale(camera);
  const p = worldToScreen(camera, deco.runoff.x, deco.runoff.y);
  if (p.x < -160 || p.x > VIEW_WIDTH + 160 || p.y < -160 || p.y > VIEW_HEIGHT + 160) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(deco.runoff.angle);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath();
  ctx.ellipse(0, 0, deco.runoff.rx, deco.runoff.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(120,90,40,0.35)';
  for (let k = 0; k < 14; k++) {
    const a = k * 2.4;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 40, Math.sin(a) * 16, 7, 3.5, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function traceTrackPath(ctx, track, camera, lateralOffset) {
  const samples = track.samples;
  ctx.beginPath();
  for (let i = 0; i <= samples.length; i++) {
    const s = samples[i % samples.length];
    const p = worldToScreen(camera, s.x - s.ty * lateralOffset, s.y + s.tx * lateralOffset);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function drawKerbs(ctx, track, camera) {
  const scale = cameraScale(camera);
  const samples = track.samples;
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    if (s.curvature < 0.0028) continue;
    const next = samples[(i + 1) % n];
    for (const side of [-1, 1]) {
      const off = side * (track.halfWidth + 3.5);
      const a = worldToScreen(camera, s.x - s.ty * off, s.y + s.tx * off);
      const b = worldToScreen(camera, next.x - next.ty * off, next.y + next.tx * off);
      ctx.strokeStyle = Math.floor(i / 2) % 2 === 0 ? '#d62828' : '#f5f5f5';
      ctx.lineWidth = 7 * scale;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
}

function drawBoostPads(ctx, track, camera, time) {
  const scale = cameraScale(camera);
  for (const padIndex of track.boostPads) {
    const s = track.samples[padIndex];
    const p = worldToScreen(camera, s.x, s.y);
    if (p.x < -120 || p.x > VIEW_WIDTH + 120 || p.y < -120 || p.y > VIEW_HEIGHT + 120) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(s.angle);
    ctx.scale(scale, scale);
    const glow = 0.65 + Math.sin(time * 6) * 0.25;
    ctx.fillStyle = `rgba(0,229,255,${glow})`;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 16 - 8, -26);
      ctx.lineTo(k * 16 + 6, 0);
      ctx.lineTo(k * 16 - 8, 26);
      ctx.lineTo(k * 16 - 2, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawFinishLineAndGantry(ctx, track, camera) {
  const scale = cameraScale(camera);
  const s = track.samples[0];
  const p = worldToScreen(camera, s.x, s.y);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(s.angle);
  ctx.scale(scale, scale);
  const half = track.halfWidth;
  const cols = 10;
  const rows = 3;
  const cellW = (half * 2) / cols;
  const cellH = 8;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
      ctx.fillRect(-cellH * 1.5 + r * cellH, -half + c * cellW, cellH, cellW);
    }
  }
  // Gantry posts and banner, set just before the line so the checkers show.
  ctx.fillStyle = '#1d2733';
  ctx.fillRect(-24, -half - 16, 10, 12);
  ctx.fillRect(-24, half + 4, 10, 12);
  ctx.fillRect(-26, -half - 8, 14, half * 2 + 16);
  ctx.fillStyle = '#ffd60a';
  ctx.fillRect(-26, -half - 8, 14, 6);
  ctx.fillRect(-26, half + 2, 14, 6);
  ctx.save();
  ctx.translate(-19, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(track.theme.banner, 0, 0);
  ctx.restore();
  ctx.restore();
}

function drawBrakeBoards(ctx, track, camera) {
  const scale = cameraScale(camera);
  for (const board of track.brakeBoards) {
    const s = track.samples[board.sampleIndex];
    const outside = s.signedCurvature >= 0 ? -1 : 1;
    const off = outside * (track.halfWidth + 20);
    const p = worldToScreen(camera, s.x - s.ty * off, s.y + s.tx * off);
    if (p.x < -80 || p.x > VIEW_WIDTH + 80 || p.y < -80 || p.y > VIEW_HEIGHT + 80) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    let boardAngle = s.angle + Math.PI / 2;
    while (boardAngle > Math.PI / 2) boardAngle -= Math.PI;
    while (boardAngle < -Math.PI / 2) boardAngle += Math.PI;
    ctx.rotate(boardAngle);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#c1121f';
    ctx.lineWidth = 3;
    ctx.fillRect(-17, -13, 34, 26);
    ctx.strokeRect(-17, -13, 34, 26);
    ctx.fillStyle = '#c1121f';
    ctx.font = 'bold 17px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(board.label, 0, 1);
    ctx.restore();
  }
}

function drawGridSlots(ctx, track, camera) {
  const scale = cameraScale(camera);
  const n = track.samples.length;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2 * scale;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2);
    const column = slot % 2;
    const idx = ((0 - 7 - row * 8) % n + n) % n;
    const s = track.samples[idx];
    const lateral = (column === 0 ? -1 : 1) * track.halfWidth * 0.36;
    const p = worldToScreen(camera, s.x - s.ty * lateral, s.y + s.tx * lateral);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(s.angle);
    ctx.scale(scale, scale);
    ctx.strokeRect(-19, -11, 38, 22);
    ctx.restore();
  }
}

function drawGrandstand(ctx, track, camera) {
  const deco = buildTrackDecorations(track);
  if (!deco.grandstand) return;
  const scale = cameraScale(camera);
  const g = deco.grandstand;
  const p = worldToScreen(camera, g.x, g.y);
  if (p.x < -220 || p.x > VIEW_WIDTH + 220 || p.y < -220 || p.y > VIEW_HEIGHT + 220) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(g.angle);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#33415c';
  ctx.fillRect(-95, -26, 190, 52);
  ctx.fillStyle = '#e63946';
  ctx.fillRect(-100, -32, 200, 10);
  const crowdColors = ['#ffd60a', '#ffffff', '#8ecae6', '#f4a261', '#e9c46a'];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 22; col++) {
      ctx.fillStyle = crowdColors[(row * 7 + col * 3) % crowdColors.length];
      ctx.fillRect(-88 + col * 8, -16 + row * 10, 5, 6);
    }
  }
  ctx.restore();
}

function drawSkidMarks(ctx, effects, camera) {
  const scale = cameraScale(camera);
  for (const mark of effects.skids) {
    const p = worldToScreen(camera, mark.x, mark.y);
    if (p.x < -20 || p.x > VIEW_WIDTH + 20 || p.y < -20 || p.y > VIEW_HEIGHT + 20) continue;
    const fade = Math.max(0, 1 - mark.age / mark.life);
    ctx.fillStyle = `rgba(16,16,18,${0.75 * fade})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.2 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

function roundedRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function drawWheel(ctx, x, y, steerAngle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(steerAngle);
  ctx.fillStyle = '#14161a';
  ctx.fillRect(-4.5, -2.6, 9, 5.2);
  ctx.fillStyle = '#3c434c';
  ctx.fillRect(-1.5, -2.6, 3, 5.2);
  ctx.restore();
}

export function drawCarBody(ctx, car, camera, time) {
  const scale = cameraScale(camera);
  const p = worldToScreen(camera, car.x, car.y);
  if (p.x < -90 || p.x > VIEW_WIDTH + 90 || p.y < -90 || p.y > VIEW_HEIGHT + 90) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  // Riding a kerb rattles the whole car a pixel or two: the scrape
  // reads in a still frame even with the sound off.
  if (car.onKerb && speedOf(car) > 120) {
    ctx.translate(Math.sin(time * 71 + car.number) * 0.9, Math.cos(time * 83 + car.number) * 0.9);
  }
  ctx.rotate(car.heading);
  ctx.scale(scale, scale);

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 20, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  if (car.boostActive) {
    const flicker = 8 + Math.sin(time * 40 + car.number) * 3;
    ctx.fillStyle = '#ff8500';
    ctx.beginPath();
    ctx.moveTo(-17, -3);
    ctx.lineTo(-17 - flicker - 8, 0);
    ctx.lineTo(-17, 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.moveTo(-17, -1.6);
    ctx.lineTo(-17 - flicker, 0);
    ctx.lineTo(-17, 1.6);
    ctx.closePath();
    ctx.fill();
  }

  const steer = car.steerVisual * 0.42;
  // Each silhouette is a different machine at a glance: an open-wheel
  // arrow with exposed tyres, a GT coupe with a roof and wing, and a
  // boxy rally hatch with a light pod and mud flaps.
  if (car.silhouette === 'arrow') {
    drawWheel(ctx, 13, -11.5, steer);
    drawWheel(ctx, 13, 11.5, steer);
    drawWheel(ctx, -12, -11.5, 0);
    drawWheel(ctx, -12, 11.5, 0);
    ctx.fillStyle = car.accent;
    ctx.fillRect(18, -13, 4, 26); // front wing
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.moveTo(23, 0);
    ctx.lineTo(12, -3.4);
    ctx.lineTo(2, -6.5);
    ctx.lineTo(-13, -8);
    ctx.lineTo(-16, 0);
    ctx.lineTo(-13, 8);
    ctx.lineTo(2, 6.5);
    ctx.lineTo(12, 3.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-20, -12.5, 4.5, 25); // rear wing
    ctx.fillStyle = car.accent;
    ctx.fillRect(-2, -1.4, 14, 2.8); // spine stripe
    ctx.fillRect(-9, -2.6, 5, 5.2); // airbox fin
    ctx.fillStyle = '#16202b';
    roundedRectPath(ctx, -3, -4.2, 9, 8.4, 3.5);
    ctx.fill();
  } else if (car.silhouette === 'fins') {
    drawWheel(ctx, 11, -10.5, steer);
    drawWheel(ctx, 11, 10.5, steer);
    drawWheel(ctx, -11, -10.5, 0);
    drawWheel(ctx, -11, 10.5, 0);
    ctx.fillStyle = '#14161a';
    ctx.fillRect(-17, -12.5, 3.5, 4.5); // mud flaps
    ctx.fillRect(-17, 8, 3.5, 4.5);
    ctx.fillStyle = car.color;
    roundedRectPath(ctx, -17, -10.5, 36, 21, 3.5);
    ctx.fill();
    ctx.fillRect(-19.5, -11, 5, 4); // tail fins
    ctx.fillRect(-19.5, 7, 5, 4);
    ctx.fillStyle = car.accent;
    ctx.fillRect(6, -2.4, 12, 4.8);
    ctx.fillRect(-4, -3, 6, 6); // roof scoop
    ctx.fillStyle = '#16202b';
    roundedRectPath(ctx, -8, -6, 12, 12, 3);
    ctx.fill();
    ctx.fillStyle = '#fff3b0';
    for (const ly of [-6, -2, 2, 6]) { // rally light pod
      ctx.beginPath();
      ctx.arc(19.5, ly, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    drawWheel(ctx, 11, -9.5, steer);
    drawWheel(ctx, 11, 9.5, steer);
    drawWheel(ctx, -11, -9.5, 0);
    drawWheel(ctx, -11, 9.5, 0);
    ctx.fillStyle = car.color;
    roundedRectPath(ctx, -17, -9.5, 37, 19, 8);
    ctx.fill();
    ctx.fillStyle = '#14161a';
    ctx.fillRect(16, -9.5, 4, 19); // front splitter
    ctx.fillRect(-19, -8, 3, 3.4); // wing struts
    ctx.fillRect(-19, 4.6, 3, 3.4);
    ctx.fillStyle = car.accent;
    ctx.fillRect(-21, -13.5, 5, 27); // GT rear wing
    ctx.fillRect(3, -2.2, 14, 4.4);
    ctx.fillStyle = '#16202b';
    roundedRectPath(ctx, -7, -6.2, 14, 12.4, 5); // coupe roof
    ctx.fill();
    ctx.fillStyle = 'rgba(160,220,255,0.5)';
    ctx.fillRect(3.5, -5, 3, 10); // windscreen glint
  }

  ctx.fillStyle = car.accent;
  ctx.beginPath();
  ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-11, 0, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#16202b';
  ctx.font = 'bold 6.5px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -11, 0.5);

  if (car.silhouette !== 'fins') {
    ctx.fillStyle = '#fff8c9';
    ctx.beginPath();
    ctx.arc(17, -5, 1.8, 0, Math.PI * 2);
    ctx.arc(17, 5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (car.brakeLight) {
    ctx.fillStyle = '#ff2e2e';
    ctx.beginPath();
    ctx.arc(-17.5, -5, 2.4, 0, Math.PI * 2);
    ctx.arc(-17.5, 5, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (car.isPlayer) {
    const pulse = 0.65 + Math.sin(time * 5) * 0.2;
    ctx.strokeStyle = `rgba(255,255,255,${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 27 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOU', p.x, p.y - 34 * scale);
  }
}

// Wind streaks stream from the lead car's tail to the follower's nose
// while a tow is building, so the draft is visible, not just felt.
function drawSlipstreamStreaks(ctx, race, camera, time) {
  const scale = cameraScale(camera);
  for (const car of race.cars) {
    if (!car.slipstreamTarget || car.slipstream < 0.15) continue;
    const target = car.slipstreamTarget;
    const a = worldToScreen(camera, car.x, car.y);
    const b = worldToScreen(camera, target.x, target.y);
    if (a.x < -120 || a.x > VIEW_WIDTH + 120 || a.y < -120 || a.y > VIEW_HEIGHT + 120) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    ctx.strokeStyle = `rgba(190,240,255,${0.25 + car.slipstream * 0.5})`;
    ctx.lineWidth = 2;
    for (let k = -1; k <= 1; k++) {
      const off = k * 9 * scale;
      const phase = (time * 2.2 + k * 0.37) % 1;
      const t0 = 0.15 + phase * 0.55;
      const t1 = t0 + 0.22;
      ctx.beginPath();
      ctx.moveTo(a.x + dx * t0 + nx * off, a.y + dy * t0 + ny * off);
      ctx.lineTo(a.x + dx * t1 + nx * off, a.y + dy * t1 + ny * off);
      ctx.stroke();
    }
  }
}

function drawParticles(ctx, effects, camera) {
  const scale = cameraScale(camera);
  for (const puff of effects.smoke) {
    const p = worldToScreen(camera, puff.x, puff.y);
    const t = puff.age / puff.life;
    ctx.fillStyle = `rgba(225,228,232,${0.5 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, (puff.size + t * 14) * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const puff of effects.dust) {
    const p = worldToScreen(camera, puff.x, puff.y);
    const t = puff.age / puff.life;
    ctx.fillStyle = `rgba(196,164,110,${0.55 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, (puff.size + t * 10) * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const spark of effects.sparks) {
    const p = worldToScreen(camera, spark.x, spark.y);
    const t = spark.age / spark.life;
    ctx.fillStyle = `rgba(255,214,64,${1 - t})`;
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
}

function drawDirectionArrow(ctx, race, camera) {
  const car = race.playerCar;
  const targetIndex = (car.sampleIndex + 22) % race.track.samples.length;
  const target = race.track.samples[targetIndex];
  const p = worldToScreen(camera, car.x, car.y);
  const angle = Math.atan2(target.y - car.y, target.x - car.x);
  const ax = p.x + Math.cos(angle) * 52;
  const ay = p.y + Math.sin(angle) * 52;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(255,214,10,0.9)';
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-7, -7);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawSpeedLines(ctx, intensity, time) {
  if (intensity <= 0.05) return;
  // A soft vignette closes in with speed, then streaks rake past the
  // edges: velocity you can read in a single frozen frame.
  const gradient = ctx.createRadialGradient(
    VIEW_WIDTH / 2, VIEW_HEIGHT / 2, VIEW_HEIGHT * 0.42,
    VIEW_WIDTH / 2, VIEW_HEIGHT / 2, VIEW_HEIGHT * 0.95,
  );
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, `rgba(0,0,0,${0.3 * intensity})`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.strokeStyle = `rgba(255,255,255,${0.42 * intensity})`;
  ctx.lineWidth = 2.4;
  const cx = VIEW_WIDTH / 2;
  const cy = VIEW_HEIGHT / 2;
  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2 + Math.sin(time * 3 + i) * 0.08;
    const inner = 280 + ((i * 53 + Math.floor(time * 760)) % 110);
    const outer = inner + 60 + intensity * 110;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner * 0.72);
    ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer * 0.72);
    ctx.stroke();
  }
}

export function drawWorld(ctx, race, camera, effects, time) {
  const track = race.track;
  const scale = cameraScale(camera);
  drawGrass(ctx, camera, track.theme);
  drawRunoff(ctx, track, camera);
  drawPondsAndTrees(ctx, track, camera);
  drawGrandstand(ctx, track, camera);

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceTrackPath(ctx, track, camera, 0);
  ctx.strokeStyle = '#22262b';
  ctx.lineWidth = (track.halfWidth * 2 + 12) * scale;
  ctx.stroke();
  traceTrackPath(ctx, track, camera, 0);
  ctx.strokeStyle = '#3d434c';
  ctx.lineWidth = track.halfWidth * 2 * scale;
  ctx.stroke();
  traceTrackPath(ctx, track, camera, 0);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = track.halfWidth * 1.1 * scale;
  ctx.stroke();

  drawKerbs(ctx, track, camera);

  for (const side of [-1, 1]) {
    traceTrackPath(ctx, track, camera, side * (track.halfWidth - 2));
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2.4 * scale;
    ctx.stroke();
  }

  drawBoostPads(ctx, track, camera, time);
  drawGridSlots(ctx, track, camera);
  drawFinishLineAndGantry(ctx, track, camera);
  drawBrakeBoards(ctx, track, camera);
  drawTireStacks(ctx, track, camera);
  drawBanners(ctx, track, camera);
  drawSkidMarks(ctx, effects, camera);

  const sorted = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of sorted) drawCarBody(ctx, car, camera, time);
  drawSlipstreamStreaks(ctx, race, camera, time);
  drawParticles(ctx, effects, camera);
  if (race.phase === 'racing') drawDirectionArrow(ctx, race, camera);
}
