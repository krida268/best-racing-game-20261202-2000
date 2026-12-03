// Race state and rules for Crescent Grand Prix.
// Owns the grid, the countdown, sector gates that make a lap count,
// lap timing, live positions and the final classification. Progress is
// accumulated from each car's nearest track sample, so cutting across
// the infield never gains distance: the sector gates must be visited
// in order before the finish line will count another lap.

import { buildGridCars } from './cars.js';
import { trackPointAt, wrapSampleIndex } from './tracks.js';

export const TOTAL_LAPS = 3;
export const COUNTDOWN_SECONDS = 3.4;
const GATE_WINDOW_SAMPLES = 5;

export function createRaceState(track, playerModel) {
  const cars = buildGridCars(playerModel);
  const race = {
    track,
    cars,
    playerCar: cars[0],
    phase: 'countdown',
    countdownT: COUNTDOWN_SECONDS,
    raceTime: 0,
    totalLaps: TOTAL_LAPS,
    message: '',
    messageT: 0,
    goFlashT: 0,
    posFlashText: '',
    posFlashGood: true,
    posFlashT: 0,
    results: [],
    playerFinishDelay: 0,
  };
  placeCarsOnGrid(race);
  return race;
}

export function placeCarsOnGrid(race) {
  const { track, cars } = race;
  const playerSlot = 4;
  const rivalsBySkill = cars.filter((c) => !c.isPlayer).sort((a, b) => b.skill - a.skill);
  const gridOrder = [];
  let rivalCursor = 0;
  for (let slot = 0; slot < cars.length; slot++) {
    if (slot === playerSlot) gridOrder.push(race.playerCar);
    else gridOrder.push(rivalsBySkill[rivalCursor++]);
  }
  gridOrder.forEach((car, slot) => {
    const row = Math.floor(slot / 2);
    const column = slot % 2;
    const sampleIndex = wrapSampleIndex(track, -7 - row * 8);
    const lateral = (column === 0 ? -1 : 1) * track.halfWidth * 0.36;
    const spot = trackPointAt(track, sampleIndex, lateral);
    car.x = spot.x;
    car.y = spot.y;
    car.heading = spot.angle;
    car.vx = 0;
    car.vy = 0;
    car.sampleIndex = sampleIndex;
    car.lateral = lateral;
    car.progress = track.samples[sampleIndex].dist;
    car.prevProgress = car.progress;
    car.totalProgress = car.progress - track.length;
    car.lap = 0;
    car.nextSector = 1;
    car.lapStartTime = 0;
    car.sectorStartTime = 0;
    car.sectorTimes = [0, 0, 0, 0];
    car.bestSectorTimes = [0, 0, 0, 0];
    car.lastSectorDelta = 0;
    car.sectorDeltaT = 0;
    car.lastLapTime = 0;
    car.bestLapTime = 0;
    car.finished = false;
    car.finishTime = 0;
    car.position = slot + 1;
    car.boostMeter = 0.35;
    car.driftScore = 0;
  });
}

function circularSampleGap(track, a, b) {
  const n = track.samples.length;
  const diff = Math.abs(a - b) % n;
  return Math.min(diff, n - diff);
}

function accumulateProgress(car, track) {
  let delta = car.progress - car.prevProgress;
  if (delta < -track.length / 2) delta += track.length;
  if (delta > track.length / 2) delta -= track.length;
  if (delta > -30 && delta < 30) {
    car.totalProgress += delta;
  }
  car.prevProgress = car.progress;
}

function checkSectorGates(race, car) {
  const { track } = race;
  const gateIndex = track.sectorIndices[car.nextSector];
  const nearGate = circularSampleGap(track, car.sampleIndex, gateIndex) <= GATE_WINDOW_SAMPLES;
  const onRoad = Math.abs(car.lateral) < track.halfWidth * 1.9;
  if (!nearGate || !onRoad) return;
  recordSectorTime(race, car);
  if (car.nextSector === 0) {
    completeLap(race, car);
  }
  car.nextSector = (car.nextSector + 1) % track.sectorIndices.length;
}

// Passing a gate closes the sector that ends there. The delta against
// the same sector of the car's best lap is what the HUD flashes: green
// when the lap is coming together, red when time is leaking away.
function recordSectorTime(race, car) {
  const sectorIndex = (car.nextSector + 3) % 4;
  const sectorTime = race.raceTime - car.sectorStartTime;
  car.sectorStartTime = race.raceTime;
  if (sectorTime <= 0) return;
  car.sectorTimes[sectorIndex] = sectorTime;
  const best = car.bestSectorTimes[sectorIndex];
  if (best > 0) {
    car.lastSectorDelta = sectorTime - best;
    car.sectorDeltaT = 2.8;
  }
}

function completeLap(race, car) {
  car.lap += 1;
  const lapTime = race.raceTime - car.lapStartTime;
  car.lastLapTime = lapTime;
  if (car.bestLapTime === 0 || lapTime < car.bestLapTime) {
    car.bestLapTime = lapTime;
    car.bestSectorTimes = [...car.sectorTimes];
  }
  car.lapStartTime = race.raceTime;
  car.sectorTimes = [0, 0, 0, 0];
  if (car.lap >= race.totalLaps && !car.finished) {
    car.finished = true;
    car.finishTime = race.raceTime;
    if (car.isPlayer) {
      race.message = 'FINISH!';
      race.messageT = 2.4;
      race.playerFinishDelay = 1.6;
    }
  } else if (car.isPlayer) {
    race.message = car.lap === race.totalLaps - 1 ? 'FINAL LAP' : `LAP ${car.lap + 1}`;
    race.messageT = 2.0;
  }
}

export function computeRacePositions(race) {
  const playerBefore = race.playerCar.position;
  const ranked = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  ranked.forEach((car, i) => {
    car.position = i + 1;
  });
  // Flash the player's new position the moment a pass sticks, so an
  // overtake reads even while the eyes are on the road.
  if (race.phase === 'racing' && race.raceTime > 3 && race.playerCar.position !== playerBefore) {
    race.posFlashText = `P${race.playerCar.position}`;
    race.posFlashGood = race.playerCar.position < playerBefore;
    race.posFlashT = 1.6;
  }
  return ranked;
}

export function buildFinalResults(race) {
  const ranked = computeRacePositions(race);
  const winnerTime = ranked[0].finished ? ranked[0].finishTime : race.raceTime;
  race.results = ranked.map((car, i) => ({
    position: i + 1,
    driverName: car.driverName,
    number: car.number,
    color: car.color,
    isPlayer: car.isPlayer,
    finishTime: car.finished ? car.finishTime : 0,
    gapText: car.finished
      ? i === 0
        ? formatRaceTime(car.finishTime)
        : `+${(car.finishTime - winnerTime).toFixed(2)}`
      : 'racing',
    bestLapTime: car.bestLapTime,
    driftScore: Math.round(car.driftScore),
  }));
  return race.results;
}

export function updateRaceState(race, dt) {
  if (race.messageT > 0) race.messageT -= dt;
  if (race.goFlashT > 0) race.goFlashT -= dt;
  if (race.posFlashT > 0) race.posFlashT -= dt;
  if (race.playerCar.sectorDeltaT > 0) race.playerCar.sectorDeltaT -= dt;

  if (race.phase === 'countdown') {
    race.countdownT -= dt;
    if (race.countdownT <= 0) {
      race.phase = 'racing';
      race.raceTime = 0;
      race.goFlashT = 0.9;
      race.message = 'GO!';
      race.messageT = 0.9;
      for (const car of race.cars) {
        car.lapStartTime = 0;
        car.sectorStartTime = 0;
      }
    }
    return;
  }
  if (race.phase !== 'racing' && race.phase !== 'finished') return;

  race.raceTime += dt;
  for (const car of race.cars) {
    accumulateProgress(car, race.track);
    if (!car.finished) checkSectorGates(race, car);
  }
  computeRacePositions(race);

  if (race.phase === 'racing' && race.playerCar.finished) {
    race.playerFinishDelay -= dt;
    if (race.playerFinishDelay <= 0) {
      race.phase = 'finished';
      buildFinalResults(race);
    }
  }
}

export function formatRaceTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.--';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const hundredths = Math.floor((rest - whole) * 100);
  const pad = (v) => String(v).padStart(2, '0');
  return `${minutes}:${pad(whole)}.${pad(hundredths)}`;
}

export function displayLapOf(race, car) {
  return Math.min(car.lap + 1, race.totalLaps);
}
