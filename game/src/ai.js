// Rival driver behaviour for Crescent Grand Prix.
// Each AI aims at a point on the racing line ahead of its nose, brakes for
// the corner speed limit it can see coming, drifts its line sideways to
// pass slower cars, and gets a whisper of rubber-banding so the field
// stays in touch for the whole race without ever feeling scripted.

import { speedLimitAhead, trackPointAt, wrapSampleIndex } from './tracks.js';
import { forwardSpeedOf, speedOf } from './physics.js';

function angleDifference(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

export function rubberBandFactor(car, playerCar) {
  if (!playerCar || car.isPlayer) return 1;
  const gap = playerCar.totalProgress - car.totalProgress;
  return clamp(1 + gap * 0.000045, 0.935, 1.075);
}

function findCarAhead(car, cars) {
  let nearest = null;
  let nearestGap = Infinity;
  for (const other of cars) {
    if (other === car) continue;
    const gap = other.totalProgress - car.totalProgress;
    if (gap > 0 && gap < 70 && gap < nearestGap) {
      nearestGap = gap;
      nearest = other;
    }
  }
  return nearest;
}

function updatePassingOffset(car, track, cars, dt) {
  car.aiOffsetTimer -= dt;
  const ahead = findCarAhead(car, cars);
  if (ahead && Math.abs(ahead.lateral - car.lateral) < 20) {
    const side = car.lateral >= ahead.lateral ? 1 : -1;
    car.aiOffsetTarget = side * track.halfWidth * (0.42 + car.aggression * 0.2);
    car.aiOffsetTimer = 1.2;
  } else if (car.aiOffsetTimer <= 0) {
    car.aiOffsetTarget = (Math.random() - 0.5) * track.halfWidth * 0.35;
    car.aiOffsetTimer = 2.5 + Math.random() * 3;
  }
  const step = dt * 14;
  const diff = car.aiOffsetTarget - car.aiOffset;
  car.aiOffset += clamp(diff, -step, step);
}

export function computeAiControls(car, track, cars, playerCar, dt) {
  const controls = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false };
  const speed = speedOf(car);
  const forward = forwardSpeedOf(car);
  const segLen = track.length / track.samples.length;

  updatePassingOffset(car, track, cars, dt);

  const lookaheadDist = 55 + speed * 0.5;
  const lookaheadSamples = Math.max(4, Math.round(lookaheadDist / segLen));
  const targetIndex = wrapSampleIndex(track, car.sampleIndex + lookaheadSamples);
  const racingOffset = track.samples[targetIndex].racingOffset;
  const lateralGoal = clamp(racingOffset + car.aiOffset, -track.halfWidth * 0.8, track.halfWidth * 0.8);
  const target = trackPointAt(track, targetIndex, lateralGoal);

  const toTarget = Math.atan2(target.y - car.y, target.x - car.x);
  const headingError = angleDifference(toTarget, car.heading);
  controls.steer = clamp(headingError * 2.3, -1, 1);

  const band = rubberBandFactor(car, playerCar);
  const visibleLimit = speedLimitAhead(track, car.sampleIndex, lookaheadSamples + 8);
  const targetSpeed = Math.min(car.topSpeed, visibleLimit * car.skill * band + 6);

  if (car.wrongWay && speed > 25) {
    controls.brake = 0.8;
    controls.steer = clamp(headingError * 3, -1, 1);
    return controls;
  }
  if (speed < 18 && Math.abs(headingError) > 1.9) {
    controls.brake = 0.7;
    controls.steer = -Math.sign(headingError);
    return controls;
  }

  if (forward > targetSpeed + 7) {
    controls.brake = clamp((forward - targetSpeed) / 55, 0.25, 1);
  } else if (forward > targetSpeed - 4) {
    controls.throttle = 0.45;
  } else {
    controls.throttle = 1;
  }

  if (Math.abs(headingError) > 0.85 && forward > 150 && car.aggression > 0.62) {
    controls.handbrake = true;
    controls.throttle = 0.6;
  }

  const straightAhead = visibleLimit > car.topSpeed * 0.92;
  if (straightAhead && car.boostMeter > 0.55 && Math.abs(headingError) < 0.25) {
    controls.boost = true;
  }
  // A full tow is a passing invitation: burn a little boost to convert
  // the draft into an overtake before the braking zone arrives.
  if (car.slipstream > 0.75 && car.boostMeter > 0.3 && Math.abs(headingError) < 0.35) {
    controls.boost = true;
  }
  return controls;
}
