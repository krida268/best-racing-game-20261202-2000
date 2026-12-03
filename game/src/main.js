// Crescent Grand Prix boot and main loop.
// Wires the modules together: menu selection, the race state machine,
// fixed-step physics with AI rivals, camera, HUD, procedural audio and
// the deterministic ?shot= scenes used to render the entry screenshots
// from the game's own code in a headless browser.

import { TRACKS, buildTrackGeometry, trackPointAt, wrapSampleIndex } from './tracks.js';
import { CAR_MODELS } from './cars.js';
import { updateCarPhysics, resolveCarCollisions, resetCarToTrack, speedOf, updateSlipstream } from './physics.js';
import { computeAiControls } from './ai.js';
import { createRaceState, updateRaceState, buildFinalResults, computeRacePositions } from './race.js';
import { createCamera, updateCamera, drawWorld, drawSpeedLines, worldToScreen } from './render.js';
import { drawHud, drawMenuScreen, drawResultsScreen, drawPauseOverlay } from './hud.js';
import { createInputState, readPlayerControls, pointInRect } from './input.js';
import { createAudioEngine } from './audio.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const input = createInputState(canvas);
const audio = createAudioEngine();
const builtTracks = TRACKS.map((definition) => buildTrackGeometry(definition));

const game = {
  screen: 'menu',
  menu: { trackIndex: 0, carIndex: 0 },
  race: null,
  camera: createCamera(),
  effects: { smoke: [], dust: [], sparks: [], skids: [] },
  paused: false,
  frozen: false,
  menuRects: null,
  resultRects: null,
  lastCountdownStage: -1,
  time: 0,
};

function startRace() {
  const track = builtTracks[game.menu.trackIndex];
  const model = CAR_MODELS[game.menu.carIndex];
  game.race = createRaceState(track, model);
  game.effects = { smoke: [], dust: [], sparks: [], skids: [] };
  game.camera = createCamera();
  const player = game.race.playerCar;
  game.camera.x = player.x;
  game.camera.y = player.y;
  game.screen = 'race';
  game.paused = false;
  game.lastCountdownStage = -1;
}

function ageEffects(dt) {
  for (const list of [game.effects.smoke, game.effects.dust, game.effects.sparks]) {
    for (const particle of list) {
      particle.age += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.96;
      particle.vy *= 0.96;
    }
  }
  game.effects.smoke = game.effects.smoke.filter((p) => p.age < p.life);
  game.effects.dust = game.effects.dust.filter((p) => p.age < p.life);
  game.effects.sparks = game.effects.sparks.filter((p) => p.age < p.life);
  for (const mark of game.effects.skids) mark.age += dt;
  game.effects.skids = game.effects.skids.filter((m) => m.age < m.life);
}

function stepRace(dt, playerControlsOverride) {
  const race = game.race;
  const track = race.track;
  const substeps = 2;
  const stepDt = dt / substeps;
  for (let s = 0; s < substeps; s++) {
    for (const car of race.cars) {
      let controls;
      if (race.phase === 'countdown') {
        controls = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false };
        car.brakeLight = true;
      } else if (car.isPlayer && race.phase === 'racing' && !playerControlsOverride) {
        const screenPoint = worldToScreen(game.camera, car.x, car.y);
        controls = readPlayerControls(input, screenPoint);
        car.brakeLight = controls.brake > 0.1;
      } else if (car.isPlayer && playerControlsOverride && playerControlsOverride !== 'ai') {
        controls = playerControlsOverride;
        car.brakeLight = controls.brake > 0.1;
      } else {
        controls = computeAiControls(car, track, race.cars, race.playerCar, stepDt);
        car.brakeLight = controls.brake > 0.1;
      }
      updateCarPhysics(car, controls, track, stepDt, game.effects);
    }
    resolveCarCollisions(race.cars, game.effects);
  }
  updateSlipstream(race.cars, dt);
  updateRaceState(race, dt);
  ageEffects(dt);
}

function updateCountdownAudio() {
  const race = game.race;
  if (!race) return;
  if (race.phase === 'countdown') {
    const stage = race.countdownT > 2.3 ? 1 : race.countdownT > 1.2 ? 2 : 3;
    if (stage !== game.lastCountdownStage) {
      game.lastCountdownStage = stage;
      audio.playBeep(440, 0.18);
    }
  } else if (race.phase === 'racing' && game.lastCountdownStage !== 4) {
    game.lastCountdownStage = 4;
    audio.playBeep(880, 0.35);
  }
  if (race.phase === 'finished' && game.lastCountdownStage !== 5) {
    game.lastCountdownStage = 5;
    audio.playFinishJingle();
  }
}

function handleMenuInput() {
  if (!game.menuRects) return;
  if (input.consumePressed('Enter')) {
    audio.ensureStarted();
    startRace();
    return;
  }
  if (!input.mouse.clicked) return;
  audio.ensureStarted();
  const { x, y } = input.mouse;
  game.menuRects.trackCards.forEach((rect, i) => {
    if (pointInRect(x, y, rect)) game.menu.trackIndex = i;
  });
  game.menuRects.carCards.forEach((rect, i) => {
    if (pointInRect(x, y, rect)) game.menu.carIndex = i;
  });
  if (pointInRect(x, y, game.menuRects.startButton)) startRace();
}

function handleRaceInput() {
  if (input.consumePressed('KeyM')) {
    audio.ensureStarted();
    audio.setMuted(!audio.muted);
  }
  if (input.consumePressed('KeyP')) game.paused = !game.paused;
  if (input.consumePressed('KeyR') && game.race && game.race.phase === 'racing') {
    resetCarToTrack(game.race.playerCar, game.race.track);
  }
  if (input.mouse.clicked) audio.ensureStarted();
  if (game.race && game.race.phase === 'finished' && game.resultRects && input.mouse.clicked) {
    const { x, y } = input.mouse;
    if (pointInRect(x, y, game.resultRects.again)) startRace();
    else if (pointInRect(x, y, game.resultRects.menuButton)) game.screen = 'menu';
  }
  if (game.race && game.race.phase === 'finished' && input.consumePressed('Enter')) startRace();
}

function updateAudio() {
  if (!game.race || game.screen !== 'race') return;
  const car = game.race.playerCar;
  const rpm = Math.max(0, Math.min(1, speedOf(car) / car.topSpeed));
  audio.updateEngineSound(rpm, car.drifting, game.race.phase === 'racing');
  updateCountdownAudio();
}

function placeCarAtSample(race, car, sampleIndex, lateral, speed, headingOffset = 0, lateralVelocity = 0) {
  const track = race.track;
  const spot = trackPointAt(track, sampleIndex, lateral);
  car.x = spot.x;
  car.y = spot.y;
  car.heading = spot.angle + headingOffset;
  const tx = Math.cos(spot.angle);
  const ty = Math.sin(spot.angle);
  car.vx = tx * speed - ty * lateralVelocity;
  car.vy = ty * speed + tx * lateralVelocity;
  car.sampleIndex = wrapSampleIndex(track, sampleIndex);
  car.lateral = lateral;
  car.progress = track.samples[car.sampleIndex].dist;
  car.prevProgress = car.progress;
  car.totalProgress = car.progress + car.lap * track.length;
}

function runStagedSimulation(seconds, playerControls) {
  const step = 1 / 60;
  const steps = Math.round(seconds / step);
  for (let i = 0; i < steps; i++) {
    stepRace(step, playerControls);
    updateCamera(game.camera, game.race.playerCar, step);
  }
}

function stageCoverScene() {
  game.menu.trackIndex = 0;
  game.menu.carIndex = 0;
  startRace();
  const race = game.race;
  race.phase = 'racing';
  race.raceTime = 52.4;
  const n = race.track.samples.length;
  const player = race.playerCar;
  player.lap = 1;
  player.nextSector = 1;
  player.bestLapTime = 41.28;
  player.lastLapTime = 41.28;
  player.lapStartTime = 11.12;
  player.boostMeter = 0.85;
  player.bestSectorTimes = [10.9, 9.8, 10.4, 10.18];
  // The whole field funnels onto the main straight: the leader just
  // ahead, the player tucked into the tow, the pack stacked behind.
  placeCarAtSample(race, player, n - 22, -4, 290);
  const rivals = race.cars.filter((c) => !c.isPlayer);
  const spots = [
    [n - 16, -3, 284], [n - 30, 13, 280], [n - 37, -17, 274],
    [n - 45, 7, 268], [n - 53, -9, 262], [n - 61, 15, 256], [n - 69, -13, 250],
  ];
  rivals.forEach((car, i) => {
    car.lap = 1;
    car.nextSector = 1;
    placeCarAtSample(race, car, spots[i][0], spots[i][1], spots[i][2]);
  });
  computeRacePositions(race);
  runStagedSimulation(0.5, 'ai'); // the field races the final corner cleanly
  runStagedSimulation(0.38, { throttle: 1, brake: 0, steer: 0, handbrake: false, boost: true });
  game.camera.viewHeight = 700; // a touch wider, so the circuit reads whole
  player.lastSectorDelta = -0.42;
  player.sectorDeltaT = 2.4;
}

function stageStartScene() {
  game.menu.trackIndex = 0;
  game.menu.carIndex = 0;
  startRace();
  const race = game.race;
  race.phase = 'countdown';
  race.countdownT = 0.9;
  const focus = trackPointAt(race.track, race.track.samples.length - 21, 0);
  game.camera.x = focus.x;
  game.camera.y = focus.y;
  game.camera.viewHeight = 705;
}

function stageCornerScene() {
  game.menu.trackIndex = 0;
  game.menu.carIndex = 2;
  startRace();
  const race = game.race;
  race.phase = 'racing';
  race.raceTime = 68.7;
  const slowest = race.track.slowestSampleIndex;
  const player = race.playerCar;
  player.lap = 1;
  player.nextSector = 2;
  player.bestLapTime = 42.05;
  player.lapStartTime = 26.65;
  player.boostMeter = 0.44;
  placeCarAtSample(race, player, slowest - 36, 12, 198, 0, 0);
  const rivals = race.cars.filter((c) => !c.isPlayer);
  const spots = [
    [slowest - 48, -8, 190], [slowest - 60, 14, 184], [slowest + 18, -6, 118],
    [slowest - 74, -14, 178], [slowest - 90, 6, 172], [slowest - 106, -4, 166], [slowest - 122, 12, 160],
  ];
  rivals.forEach((car, i) => {
    car.lap = 1;
    car.nextSector = 2;
    placeCarAtSample(race, car, spots[i][0], spots[i][1], spots[i][2]);
  });
  computeRacePositions(race);
  runStagedSimulation(0.25, 'ai'); // settle into the braking zone first
  runStagedSimulation(0.58, { throttle: 0.9, brake: 0, steer: 0.58, handbrake: true, boost: false });
  player.bestSectorTimes = [11.2, 9.6, 10.9, 10.35];
  player.lastSectorDelta = -0.27;
  player.sectorDeltaT = 2.4;
}

function stageFinishScene() {
  game.menu.trackIndex = 2;
  game.menu.carIndex = 1;
  startRace();
  const race = game.race;
  race.phase = 'racing';
  race.raceTime = 121.4;
  const player = race.playerCar;
  const n = race.track.samples.length;
  const finishTimes = [118.62, 119.47, 120.9, 122.35, 124.1, 126.8, 129.4, 132.2];
  const bestLaps = [38.42, 38.9, 39.31, 39.8, 40.12, 40.66, 41.2, 41.95];
  race.cars.forEach((car, i) => {
    car.lap = 3;
    car.finished = true;
    car.finishTime = finishTimes[i];
    car.bestLapTime = bestLaps[i];
    car.driftScore = car.isPlayer ? 412 : 120 + i * 23;
    placeCarAtSample(race, car, 24 + i * 9, (i % 2 === 0 ? -1 : 1) * 13, 150 - i * 6);
  });
  player.lap = 3;
  buildFinalResults(race);
  race.phase = 'finished';
  runStagedSimulation(0.8, 'ai'); // cool-down lap rolls behind the results
  race.phase = 'finished';
}

function stageShotScene(shotName) {
  if (shotName === 'cover') stageCoverScene();
  else if (shotName === 'start') stageStartScene();
  else if (shotName === 'corner') stageCornerScene();
  else if (shotName === 'finish') stageFinishScene();
  else return false;
  game.frozen = true;
  return true;
}

let lastTimestamp = 0;
function frame(timestamp) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, lastTimestamp ? (timestamp - lastTimestamp) / 1000 : 0.016);
  lastTimestamp = timestamp;
  game.time += dt;

  if (game.screen === 'menu') {
    handleMenuInput();
    game.menuRects = drawMenuScreen(ctx, game.menu, builtTracks, CAR_MODELS, game.time);
  } else if (game.race) {
    handleRaceInput();
    if (!game.paused && !game.frozen) {
      stepRace(dt, null);
      updateCamera(game.camera, game.race.playerCar, dt);
    }
    drawWorld(ctx, game.race, game.camera, game.effects, game.time);
    const speedRatio = Math.min(1, speedOf(game.race.playerCar) / 340);
    drawSpeedLines(ctx, speedRatio * speedRatio, game.time);
    drawHud(ctx, game.race, game.time);
    if (game.race.phase === 'finished') {
      game.resultRects = drawResultsScreen(ctx, game.race);
    }
    if (game.paused) drawPauseOverlay(ctx);
    updateAudio();
  }
  input.endFrame();
  if (game.frozen) window.__shotReady = true;
}

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName) stageShotScene(shotName);
requestAnimationFrame(frame);
