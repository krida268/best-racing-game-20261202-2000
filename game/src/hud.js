// Heads-up display and screens for Crescent Grand Prix.
// Everything the judge needs to read at a glance lives here: lap counter,
// race position, a big speed readout, the full-circuit minimap, countdown
// lights, the track-and-car menu, and the final classification panel.
// Panels hug the edges so the road stays clear in the middle.

import { displayLapOf, formatRaceTime } from './race.js';
import { forwardSpeedOf, speedOf } from './physics.js';
import { VIEW_HEIGHT, VIEW_WIDTH } from './render.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,16,24,0.72)';
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, value, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

export function drawMinimap(ctx, race, x, y, w, h) {
  const track = race.track;
  panel(ctx, x, y, w, h);
  text(ctx, track.name.toUpperCase(), x + w / 2, y + 14, 'bold 11px Arial, sans-serif', '#ffd60a', 'center');
  const b = track.bounds;
  const pad = 16;
  const scale = Math.min((w - pad * 2) / (b.maxX - b.minX), (h - 34) / (b.maxY - b.minY));
  const ox = x + w / 2 - ((b.minX + b.maxX) / 2) * scale;
  const oy = y + h / 2 + 8 - ((b.minY + b.maxY) / 2) * scale;
  const toMap = (wx, wy) => ({ x: wx * scale + ox, y: wy * scale + oy });
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    const p = toMap(s.x, s.y);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.strokeStyle = '#22262b';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.strokeStyle = '#aeb8c4';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  const finish = track.samples[0];
  const fp = toMap(finish.x, finish.y);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(fp.x - 5, fp.y - 2, 10, 4);
  ctx.fillStyle = '#111111';
  ctx.fillRect(fp.x - 5, fp.y - 2, 5, 2);
  ctx.fillRect(fp.x, fp.y, 5, 2);
  for (const car of race.cars) {
    const p = toMap(car.x, car.y);
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, car.isPlayer ? 5 : 3.6, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

function drawStandingsList(ctx, race) {
  const x = 14;
  const y = VIEW_HEIGHT - 168;
  panel(ctx, x, y, 186, 154);
  text(ctx, 'STANDINGS', x + 12, y + 16, 'bold 12px Arial, sans-serif', '#ffd60a');
  const ranked = [...race.cars].sort((a, b) => a.position - b.position);
  ranked.forEach((car, i) => {
    const rowY = y + 36 + i * 15;
    if (car.isPlayer) {
      ctx.fillStyle = 'rgba(255,214,10,0.22)';
      ctx.fillRect(x + 6, rowY - 7, 174, 14);
    }
    text(ctx, `${car.position}.`, x + 12, rowY, 'bold 11px Arial, sans-serif', '#ffffff');
    ctx.fillStyle = car.color;
    ctx.fillRect(x + 32, rowY - 4, 10, 8);
    text(ctx, car.driverName, x + 48, rowY, '11px Arial, sans-serif', car.isPlayer ? '#ffd60a' : '#dbe4ee');
  });
}

function gearOf(car) {
  const forward = forwardSpeedOf(car);
  if (forward < -2) return 'R';
  if (Math.abs(forward) < 4) return 'N';
  const ratio = Math.min(1, forward / (car.topSpeed * 1.16));
  return String(1 + Math.min(5, Math.floor(ratio * 6)));
}

function drawSpeedCluster(ctx, race) {
  const car = race.playerCar;
  const x = VIEW_WIDTH - 236;
  const y = VIEW_HEIGHT - 168;
  panel(ctx, x, y, 222, 154);
  const kmh = Math.round(Math.abs(forwardSpeedOf(car)) * 0.86);
  text(ctx, String(kmh), x + 128, y + 52, 'bold 58px Arial, sans-serif', '#ffffff', 'right');
  text(ctx, 'km/h', x + 136, y + 66, 'bold 15px Arial, sans-serif', '#9fb3c8');
  text(ctx, gearOf(car), x + 200, y + 52, 'bold 34px Arial, sans-serif', '#ffd60a', 'center');
  text(ctx, 'GEAR', x + 200, y + 76, 'bold 9px Arial, sans-serif', '#9fb3c8', 'center');
  const rpm = Math.max(0, Math.min(1, speedOf(car) / (car.topSpeed * 1.16)));
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(x + 16, y + 88, 190, 10);
  ctx.fillStyle = rpm > 0.85 ? '#ff5964' : '#ffd60a';
  ctx.fillRect(x + 16, y + 88, 190 * rpm, 10);
  text(ctx, 'RPM', x + 16, y + 82, 'bold 10px Arial, sans-serif', '#9fb3c8');
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(x + 16, y + 118, 190, 10);
  ctx.fillStyle = car.boostActive ? '#7df9ff' : '#00b4d8';
  ctx.fillRect(x + 16, y + 118, 190 * car.boostMeter, 10);
  text(ctx, 'BOOST  [SHIFT]', x + 16, y + 112, 'bold 10px Arial, sans-serif', '#9fb3c8');
  if (car.drifting) {
    text(ctx, `DRIFT +${Math.round(car.driftScore)}`, x + 206, y + 112, 'bold 12px Arial, sans-serif', '#7df9ff', 'right');
  } else if (car.slipstream > 0.15) {
    text(ctx, 'SLIPSTREAM', x + 206, y + 112, 'bold 12px Arial, sans-serif', '#a5f3fc', 'right');
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(x + 16, y + 134, 190, 6);
    ctx.fillStyle = '#a5f3fc';
    ctx.fillRect(x + 16, y + 134, 190 * car.slipstream, 6);
  }
}

function drawLapAndPosition(ctx, race) {
  const car = race.playerCar;
  panel(ctx, 14, 14, 232, 104);
  text(ctx, `LAP ${displayLapOf(race, car)}/${race.totalLaps}`, 28, 44, 'bold 34px Arial, sans-serif', '#ffffff');
  text(ctx, `POS ${car.position}/8`, 28, 82, 'bold 24px Arial, sans-serif', '#ffd60a');
  text(ctx, `TIME ${formatRaceTime(race.raceTime)}`, 140, 82, 'bold 13px Arial, sans-serif', '#dbe4ee');
  text(ctx, `BEST ${formatRaceTime(car.bestLapTime)}`, 140, 100, '12px Arial, sans-serif', '#9fb3c8');
  if (car.lastLapTime > 0) {
    text(ctx, `LAST ${formatRaceTime(car.lastLapTime)}`, 140, 64, '12px Arial, sans-serif', '#9fb3c8');
  }
  // Live sector delta against the best lap: the number that tells a
  // driver whether this lap is a hero lap or a lost cause.
  if (car.sectorDeltaT > 0 && race.phase === 'racing') {
    const delta = car.lastSectorDelta;
    const label = `${delta <= 0 ? '-' : '+'}${Math.abs(delta).toFixed(2)}`;
    panel(ctx, 14, 126, 150, 34);
    text(ctx, 'SECTOR', 26, 143, 'bold 11px Arial, sans-serif', '#9fb3c8');
    text(ctx, label, 152, 143, 'bold 17px Arial, sans-serif', delta <= 0 ? '#2ee66b' : '#ff5964', 'right');
  }
  if (race.posFlashT > 0) {
    const grow = 1 + Math.max(0, race.posFlashT - 1.2) * 0.6;
    ctx.save();
    ctx.translate(120, 210);
    ctx.scale(grow, grow);
    text(ctx, race.posFlashText, 0, 0, 'bold 40px Arial, sans-serif', race.posFlashGood ? '#2ee66b' : '#ff5964', 'center');
    ctx.restore();
  }
}

export function drawCountdownLights(ctx, race) {
  const showGreen = race.goFlashT > 0;
  if (race.phase !== 'countdown' && !showGreen) return;
  let reds = 0;
  if (race.phase === 'countdown') {
    reds = race.countdownT > 2.3 ? 1 : race.countdownT > 1.2 ? 2 : 3;
  }
  const cx = VIEW_WIDTH / 2;
  const cy = 96;
  panel(ctx, cx - 110, cy - 34, 220, 68);
  for (let i = 0; i < 3; i++) {
    const lx = cx - 56 + i * 56;
    ctx.beginPath();
    ctx.arc(lx, cy, 21, 0, Math.PI * 2);
    if (showGreen) ctx.fillStyle = '#2ee66b';
    else ctx.fillStyle = i < reds ? '#ff2e2e' : '#3a3f47';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

export function drawCenterMessage(ctx, race, time) {
  const car = race.playerCar;
  if (car.wrongWay && race.phase === 'racing') {
    const flash = Math.sin(time * 10) > -0.2;
    if (flash) {
      text(ctx, 'WRONG WAY', VIEW_WIDTH / 2, 190, 'bold 44px Arial, sans-serif', '#ff5964', 'center');
      text(ctx, 'Press R to reset to the track', VIEW_WIDTH / 2, 224, 'bold 16px Arial, sans-serif', '#ffffff', 'center');
    }
    return;
  }
  if (race.messageT > 0 && race.message) {
    const pop = 1 + Math.max(0, race.messageT - 1.7) * 0.5;
    ctx.save();
    ctx.translate(VIEW_WIDTH / 2, 185);
    ctx.scale(pop, pop);
    text(ctx, race.message, 0, 0, 'bold 52px Arial, sans-serif', '#ffd60a', 'center');
    ctx.restore();
  }
}

export function drawHud(ctx, race, time) {
  drawLapAndPosition(ctx, race);
  drawMinimap(ctx, race, VIEW_WIDTH - 216, 14, 202, 158);
  drawStandingsList(ctx, race);
  drawSpeedCluster(ctx, race);
  drawCountdownLights(ctx, race);
  drawCenterMessage(ctx, race, time);
}

function drawTrackOutline(ctx, track, x, y, w, h) {
  const b = track.bounds;
  const scale = Math.min(w / (b.maxX - b.minX), h / (b.maxY - b.minY));
  const ox = x + w / 2 - ((b.minX + b.maxX) / 2) * scale;
  const oy = y + h / 2 - ((b.minY + b.maxY) / 2) * scale;
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    const px = s.x * scale + ox;
    const py = s.y * scale + oy;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = '#22262b';
  ctx.lineWidth = 11;
  ctx.stroke();
  ctx.strokeStyle = '#aeb8c4';
  ctx.lineWidth = 6;
  ctx.stroke();
  const f = track.samples[0];
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath();
  ctx.arc(f.x * scale + ox, f.y * scale + oy, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawMenuCar(ctx, model, cx, cy, scale) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 22, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14161a';
  ctx.fillRect(7, -13, 9, 5);
  ctx.fillRect(7, 8, 9, 5);
  ctx.fillRect(-16, -13, 9, 5);
  ctx.fillRect(-16, 8, 9, 5);
  ctx.fillStyle = model.bodyColor;
  if (model.silhouette === 'arrow') {
    ctx.fillStyle = model.accentColor;
    ctx.fillRect(19, -14, 4, 28);
    ctx.fillStyle = model.bodyColor;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(13, -3.6);
    ctx.lineTo(2, -7);
    ctx.lineTo(-14, -8.5);
    ctx.lineTo(-17, 0);
    ctx.lineTo(-14, 8.5);
    ctx.lineTo(2, 7);
    ctx.lineTo(13, 3.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-21, -13.5, 5, 27);
    ctx.fillStyle = model.accentColor;
    ctx.fillRect(-2, -1.5, 15, 3);
    ctx.fillRect(-9.5, -2.8, 5.5, 5.6);
    ctx.fillStyle = '#16202b';
    ctx.beginPath();
    ctx.roundRect(-3, -4.5, 9.5, 9, 3.5);
    ctx.fill();
  } else if (model.silhouette === 'fins') {
    ctx.beginPath();
    ctx.roundRect(-18, -11, 38, 22, 3.5);
    ctx.fill();
    ctx.fillRect(-20.5, -12, 5.5, 4.5);
    ctx.fillRect(-20.5, 7.5, 5.5, 4.5);
    ctx.fillStyle = model.accentColor;
    ctx.fillRect(6, -2.5, 13, 5);
    ctx.fillRect(-4.5, -3.2, 6.5, 6.4);
    ctx.fillStyle = '#16202b';
    ctx.beginPath();
    ctx.roundRect(-8.5, -6.4, 12.5, 12.8, 3);
    ctx.fill();
    ctx.fillStyle = '#fff3b0';
    for (const ly of [-6.5, -2.2, 2.2, 6.5]) {
      ctx.beginPath();
      ctx.arc(20.5, ly, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.roundRect(-18, -10, 39, 20, 8);
    ctx.fill();
    ctx.fillStyle = '#14161a';
    ctx.fillRect(17, -10, 4, 20);
    ctx.fillRect(-20, -8.5, 3, 3.6);
    ctx.fillRect(-20, 4.9, 3, 3.6);
    ctx.fillStyle = model.accentColor;
    ctx.fillRect(-22, -14.5, 5.5, 29);
    ctx.fillRect(3, -2.3, 15, 4.6);
    ctx.fillStyle = '#16202b';
    ctx.beginPath();
    ctx.roundRect(-7.5, -6.6, 15, 13.2, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(160,220,255,0.5)';
    ctx.fillRect(4, -5.4, 3.2, 10.8);
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-11, 0, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#16202b';
  ctx.font = 'bold 6.5px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('1', -11, 0.5);
  ctx.restore();
}

function statBar(ctx, label, ratio, x, y, w) {
  text(ctx, label, x, y, 'bold 10px Arial, sans-serif', '#9fb3c8');
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(x + 52, y - 4, w, 8);
  ctx.fillStyle = '#ffd60a';
  ctx.fillRect(x + 52, y - 4, w * Math.max(0, Math.min(1, ratio)), 8);
}

export function drawMenuScreen(ctx, menu, builtTracks, carModels, time) {
  ctx.fillStyle = '#16232f';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.fillStyle = '#1d5c2a';
  ctx.fillRect(0, VIEW_HEIGHT - 90, VIEW_WIDTH, 90);
  text(ctx, 'CRESCENT GRAND PRIX', VIEW_WIDTH / 2, 52, 'bold 44px Arial, sans-serif', '#ffffff', 'center');
  text(ctx, '3 laps  ·  8 cars  ·  drift to charge boost  ·  draft the slipstream  ·  brake early for hairpins', VIEW_WIDTH / 2, 86, '15px Arial, sans-serif', '#ffd60a', 'center');

  const rects = { trackCards: [], carCards: [], startButton: null };
  builtTracks.forEach((track, i) => {
    const x = 32 + i * 325;
    const y = 112;
    const w = 309;
    const h = 196;
    rects.trackCards.push({ x, y, w, h });
    panel(ctx, x, y, w, h);
    if (menu.trackIndex === i) {
      ctx.strokeStyle = '#ffd60a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.stroke();
    }
    drawTrackOutline(ctx, track, x + 18, y + 14, w - 36, 104);
    text(ctx, track.name, x + w / 2, y + 144, 'bold 17px Arial, sans-serif', '#ffffff', 'center');
    text(ctx, track.tagline, x + w / 2, y + 168, '11px Arial, sans-serif', '#9fb3c8', 'center');
  });

  carModels.forEach((model, i) => {
    const x = 52 + i * 313;
    const y = 326;
    const w = 296;
    const h = 168;
    rects.carCards.push({ x, y, w, h });
    panel(ctx, x, y, w, h);
    if (menu.carIndex === i) {
      ctx.strokeStyle = '#ffd60a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.stroke();
    }
    drawMenuCar(ctx, model, x + 62, y + 52, 1.7);
    text(ctx, model.name, x + 128, y + 34, 'bold 19px Arial, sans-serif', '#ffffff');
    text(ctx, model.blurb, x + 128, y + 58, '11px Arial, sans-serif', '#9fb3c8');
    statBar(ctx, 'SPEED', (model.topSpeed - 280) / 80, x + 18, y + 104, 190);
    statBar(ctx, 'ACCEL', (model.accel - 100) / 60, x + 18, y + 126, 190);
    statBar(ctx, 'GRIP', (model.grip - 6.5) / 3, x + 18, y + 148, 190);
  });

  const start = { x: VIEW_WIDTH / 2 - 150, y: 512, w: 300, h: 52 };
  rects.startButton = start;
  const pulse = 0.5 + Math.sin(time * 4) * 0.5;
  ctx.fillStyle = pulse > 0.5 ? '#ffd60a' : '#f4b41a';
  ctx.beginPath();
  ctx.roundRect(start.x, start.y, start.w, start.h, 12);
  ctx.fill();
  text(ctx, 'START RACE', VIEW_WIDTH / 2, start.y + 27, 'bold 24px Arial, sans-serif', '#16202b', 'center');
  text(ctx, 'WASD / arrows drive · SPACE drift · SHIFT boost · R reset · P pause · M mute · or hold mouse and point', VIEW_WIDTH / 2, 592, '13px Arial, sans-serif', '#cfe3d2', 'center');
  text(ctx, 'Click a circuit and a car, then START RACE (or press Enter)', VIEW_WIDTH / 2, 614, '12px Arial, sans-serif', '#8fa8bc', 'center');
  return rects;
}

export function drawResultsScreen(ctx, race) {
  ctx.fillStyle = 'rgba(8,12,18,0.62)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const x = 212;
  const y = 92;
  const w = 600;
  const h = 420;
  panel(ctx, x, y, w, h);
  // A checkered band crowns the classification: the finish line,
  // carried onto the results sheet.
  const bandCells = 29;
  const cellW = (w - 20) / bandCells;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < bandCells; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
      ctx.fillRect(x + 10 + c * cellW, y + 6 + r * 9, cellW, 9);
    }
  }
  const playerResult = race.results.find((r) => r.isPlayer);
  const headline = playerResult && playerResult.position === 1 ? 'YOU WIN THE GRAND PRIX' : 'RACE RESULTS';
  text(ctx, headline, VIEW_WIDTH / 2, y + 38, 'bold 30px Arial, sans-serif', '#ffd60a', 'center');
  text(ctx, `${race.track.name} · ${race.totalLaps} laps`, VIEW_WIDTH / 2, y + 66, '14px Arial, sans-serif', '#9fb3c8', 'center');
  text(ctx, 'POS', x + 34, y + 96, 'bold 12px Arial, sans-serif', '#9fb3c8');
  text(ctx, 'DRIVER', x + 120, y + 96, 'bold 12px Arial, sans-serif', '#9fb3c8');
  text(ctx, 'TIME / GAP', x + 330, y + 96, 'bold 12px Arial, sans-serif', '#9fb3c8');
  text(ctx, 'BEST LAP', x + 470, y + 96, 'bold 12px Arial, sans-serif', '#9fb3c8');
  race.results.forEach((result, i) => {
    const rowY = y + 124 + i * 30;
    if (result.isPlayer) {
      ctx.fillStyle = 'rgba(255,214,10,0.2)';
      ctx.fillRect(x + 16, rowY - 13, w - 32, 26);
    }
    text(ctx, String(result.position), x + 40, rowY, 'bold 17px Arial, sans-serif', '#ffffff', 'center');
    ctx.fillStyle = result.color;
    ctx.fillRect(x + 66, rowY - 7, 16, 14);
    text(ctx, result.driverName, x + 94, rowY, 'bold 15px Arial, sans-serif', result.isPlayer ? '#ffd60a' : '#e8eef5');
    text(ctx, result.gapText, x + 330, rowY, '15px Arial, sans-serif', '#e8eef5');
    text(ctx, formatRaceTime(result.bestLapTime), x + 470, rowY, '15px Arial, sans-serif', '#9fb3c8');
  });
  if (playerResult) {
    text(ctx, `Your drift score: ${playerResult.driftScore}`, VIEW_WIDTH / 2, y + 384, 'bold 15px Arial, sans-serif', '#7df9ff', 'center');
  }
  const again = { x: VIEW_WIDTH / 2 - 310, y: y + h + 18, w: 290, h: 48 };
  const menuButton = { x: VIEW_WIDTH / 2 + 20, y: y + h + 18, w: 290, h: 48 };
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath();
  ctx.roundRect(again.x, again.y, again.w, again.h, 10);
  ctx.fill();
  text(ctx, 'RACE AGAIN', again.x + again.w / 2, again.y + 25, 'bold 19px Arial, sans-serif', '#16202b', 'center');
  ctx.fillStyle = '#33415c';
  ctx.beginPath();
  ctx.roundRect(menuButton.x, menuButton.y, menuButton.w, menuButton.h, 10);
  ctx.fill();
  text(ctx, 'CHANGE TRACK / CAR', menuButton.x + menuButton.w / 2, menuButton.y + 25, 'bold 17px Arial, sans-serif', '#ffffff', 'center');
  return { again, menuButton };
}

export function drawPauseOverlay(ctx) {
  ctx.fillStyle = 'rgba(8,12,18,0.55)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  text(ctx, 'PAUSED', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 16, 'bold 44px Arial, sans-serif', '#ffffff', 'center');
  text(ctx, 'Press P to resume', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 24, '16px Arial, sans-serif', '#9fb3c8', 'center');
}
