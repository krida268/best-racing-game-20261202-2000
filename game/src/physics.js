// Arcade car physics for Crescent Grand Prix.
// Velocity is split into forward and lateral parts every step: the engine
// pushes the forward part, tyres kill the lateral part at a rate set by
// grip, and the handbrake loosens that grip so the car slides. Drifting
// lays skid marks, throws smoke and charges the boost meter; running wide
// onto grass or sand drags hard and kicks up dust.

import { nearestTrackSample, trackPointAt } from './tracks.js';

export const CAR_RADIUS = 15;
const REVERSE_TOP_SPEED = 62;
const BOOST_ACCEL = 205;
const BOOST_TOP_SPEED_BONUS = 1.16;
const DRIFT_LATERAL_THRESHOLD = 52;
// Slipstream: tuck in behind a rival on a straight and the tow builds up,
// pulling you faster until you swing out to pass. It rewards patience
// through the corner before the straight, not just raw top speed.
const SLIPSTREAM_RANGE = 95;
const SLIPSTREAM_LATERAL = 17;
const SLIPSTREAM_ACCEL = 68;
const SLIPSTREAM_BUILD_RATE = 1.5;
const SLIPSTREAM_DECAY_RATE = 2.2;

export function forwardSpeedOf(car) {
  return car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
}

export function lateralSpeedOf(car) {
  return -car.vx * Math.sin(car.heading) + car.vy * Math.cos(car.heading);
}

export function speedOf(car) {
  return Math.hypot(car.vx, car.vy);
}

function applySteering(car, controls, dt) {
  const forward = forwardSpeedOf(car);
  const speedRatio = Math.min(Math.abs(forward) / car.topSpeed, 1);
  const bite = Math.min(Math.abs(forward) / 55, 1) * (1 - speedRatio * 0.32);
  const handbrakeBonus = controls.handbrake ? 1.45 : 1;
  const direction = forward < -1 ? -1 : 1;
  car.heading += controls.steer * car.turnRate * bite * handbrakeBonus * direction * dt;
  car.steerVisual += (controls.steer - car.steerVisual) * Math.min(1, dt * 14);
}

function applyEngineAndBrakes(car, controls, dt) {
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const forward = forwardSpeedOf(car);
  const topSpeed = car.boostActive ? car.topSpeed * BOOST_TOP_SPEED_BONUS : car.topSpeed;
  if (controls.throttle > 0) {
    const headroom = Math.max(0, 1 - forward / topSpeed);
    const push = car.accel * headroom * controls.throttle * dt;
    car.vx += fx * push;
    car.vy += fy * push;
  }
  if (car.boostActive) {
    const headroom = Math.max(0, 1 - forward / topSpeed);
    car.vx += fx * BOOST_ACCEL * headroom * dt;
    car.vy += fy * BOOST_ACCEL * headroom * dt;
  }
  if (controls.brake > 0) {
    if (forward > 4) {
      const slow = Math.min(forward, car.brakePower * controls.brake * dt);
      car.vx -= fx * slow;
      car.vy -= fy * slow;
    } else if (forward > -REVERSE_TOP_SPEED) {
      const push = car.accel * 0.55 * controls.brake * dt;
      car.vx -= fx * push;
      car.vy -= fy * push;
    }
  }
}

function applyTyreGrip(car, controls, dt) {
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const forward = car.vx * fx + car.vy * fy;
  let lateral = -car.vx * fy + car.vy * fx;
  const gripRate = controls.handbrake ? car.grip * 0.16 : car.grip;
  lateral *= Math.exp(-gripRate * dt);
  car.vx = fx * forward - fy * lateral;
  car.vy = fy * forward + fx * lateral;
  return lateral;
}

function applyDrag(car, dt) {
  const baseDrag = car.offTrack ? 1.15 : 0.1;
  const keep = Math.exp(-baseDrag * dt);
  car.vx *= keep;
  car.vy *= keep;
  if (car.offTrack) {
    const speed = speedOf(car);
    const grassCap = 120;
    if (speed > grassCap) {
      const scale = Math.max(grassCap / speed, 1 - dt * 1.6);
      car.vx *= scale;
      car.vy *= scale;
    }
  }
}

function rearWheelPoints(car) {
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const nx = -fy;
  const ny = fx;
  const backX = car.x - fx * 11;
  const backY = car.y - fy * 11;
  return [
    { x: backX + nx * 8, y: backY + ny * 8 },
    { x: backX - nx * 8, y: backY - ny * 8 },
  ];
}

function emitDriftEffects(car, lateral, dt, effects) {
  const speed = speedOf(car);
  car.drifting = Math.abs(lateral) > DRIFT_LATERAL_THRESHOLD && speed > 110;
  if (!car.drifting) return;
  car.driftScore += Math.abs(lateral) * dt * 0.12;
  if (!car.offTrack) {
    car.boostMeter = Math.min(1, car.boostMeter + dt * 0.14);
  }
  car.smokeTimer -= dt;
  if (car.smokeTimer <= 0) {
    car.smokeTimer = 0.016;
    for (const wheel of rearWheelPoints(car)) {
      effects.smoke.push({
        x: wheel.x,
        y: wheel.y,
        vx: -car.vx * 0.12 + (Math.random() - 0.5) * 14,
        vy: -car.vy * 0.12 + (Math.random() - 0.5) * 14,
        life: 0.75,
        age: 0,
        size: 5 + Math.random() * 5,
      });
    }
  }
  car.skidTimer -= dt;
  if (car.skidTimer <= 0) {
    car.skidTimer = 0.014;
    const wheels = rearWheelPoints(car);
    for (const wheel of wheels) {
      effects.skids.push({ x: wheel.x, y: wheel.y, life: 14, age: 0 });
    }
    if (effects.skids.length > 2600) effects.skids.splice(0, effects.skids.length - 2600);
  }
}

function emitOffTrackDust(car, dt, effects) {
  if (!car.offTrack || speedOf(car) < 40) return;
  car.sparkTimer -= dt;
  if (car.sparkTimer > 0) return;
  car.sparkTimer = 0.03;
  effects.dust.push({
    x: car.x - Math.cos(car.heading) * 10,
    y: car.y - Math.sin(car.heading) * 10,
    vx: -car.vx * 0.2 + (Math.random() - 0.5) * 30,
    vy: -car.vy * 0.2 + (Math.random() - 0.5) * 30,
    life: 0.6,
    age: 0,
    size: 4 + Math.random() * 5,
  });
}

function checkBoostPads(car, track, dt) {
  car.padCooldown = Math.max(0, car.padCooldown - dt);
  if (car.padCooldown > 0 || car.offTrack) return;
  const n = track.samples.length;
  for (const padIndex of track.boostPads) {
    let gap = Math.abs(car.sampleIndex - padIndex);
    gap = Math.min(gap, n - gap);
    if (gap <= 3 && Math.abs(car.lateral) < track.halfWidth * 0.75) {
      car.boostMeter = Math.min(1, car.boostMeter + 0.55);
      car.padCooldown = 4;
      const fx = Math.cos(car.heading);
      const fy = Math.sin(car.heading);
      car.vx += fx * 46;
      car.vy += fy * 46;
      return;
    }
  }
}

export function updateCarPhysics(car, controls, track, dt, effects) {
  const near = nearestTrackSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.lateral = near.lateral;
  car.progress = near.progress;
  car.offTrack = Math.abs(near.lateral) > track.halfWidth;

  car.boostActive = Boolean(controls.boost) && car.boostMeter > 0.01 && !car.offTrack;
  if (car.boostActive) {
    car.boostMeter = Math.max(0, car.boostMeter - dt * 0.42);
  }

  applySteering(car, controls, dt);
  applyEngineAndBrakes(car, controls, dt);
  const lateral = applyTyreGrip(car, controls, dt);
  applyDrag(car, dt);

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.wheelSpin += forwardSpeedOf(car) * dt * 0.06;

  emitDriftEffects(car, lateral, dt, effects);
  emitOffTrackDust(car, dt, effects);
  checkBoostPads(car, track, dt);

  const after = nearestTrackSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = after.index;
  car.lateral = after.lateral;
  car.progress = after.progress;
  car.offTrack = Math.abs(after.lateral) > track.halfWidth;
  // Riding the red-white kerb at a corner's edge: legal, quick, and it
  // rattles the car — the renderer shakes it and throws the odd spark.
  const lateralAbs = Math.abs(after.lateral);
  car.onKerb = lateralAbs > track.halfWidth - 7 && lateralAbs <= track.halfWidth + 6
    && after.index >= 0 && track.samples[after.index].curvature > 0.0028;
  const tangentSample = track.samples[after.index];
  const travelAlongTrack = car.vx * tangentSample.tx + car.vy * tangentSample.ty;
  car.wrongWay = travelAlongTrack < -22 && speedOf(car) > 30;
}

// Find the car whose wake this car is sitting in: ahead, close, roughly
// in line, and travelling the same way. Returns null when the air is clean.
function findSlipstreamTarget(car, cars) {
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  let best = null;
  let bestGap = Infinity;
  for (const other of cars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const ahead = dx * fx + dy * fy;
    if (ahead < 24 || ahead > SLIPSTREAM_RANGE) continue;
    const sideways = Math.abs(-dx * fy + dy * fx);
    if (sideways > SLIPSTREAM_LATERAL) continue;
    const otherForward = forwardSpeedOf(other);
    if (otherForward < 90) continue;
    if (ahead < bestGap) {
      bestGap = ahead;
      best = other;
    }
  }
  return best;
}

// Runs once per step after every car's own physics: builds each car's
// tow, applies the pull along its nose, and feeds a little boost meter
// while the tow is strong so a patient draft sets up the pass.
export function updateSlipstream(cars, dt) {
  for (const car of cars) {
    const target = car.offTrack ? null : findSlipstreamTarget(car, cars);
    car.slipstreamTarget = target;
    if (target) {
      car.slipstream = Math.min(1, car.slipstream + SLIPSTREAM_BUILD_RATE * dt);
    } else {
      car.slipstream = Math.max(0, car.slipstream - SLIPSTREAM_DECAY_RATE * dt);
    }
    if (car.slipstream > 0.05 && target) {
      const fx = Math.cos(car.heading);
      const fy = Math.sin(car.heading);
      const pull = SLIPSTREAM_ACCEL * car.slipstream * dt;
      car.vx += fx * pull;
      car.vy += fy * pull;
      if (car.slipstream > 0.7) {
        car.boostMeter = Math.min(1, car.boostMeter + dt * 0.05);
      }
    }
  }
}

export function resolveCarCollisions(cars, effects) {  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = CAR_RADIUS * 2;
      if (dist === 0 || dist >= minDist) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (closing < 0) {
        const impulse = -closing * 0.55;
        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        b.vx += nx * impulse;
        b.vy += ny * impulse;
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        for (let k = 0; k < 5; k++) {
          effects.sparks.push({
            x: midX,
            y: midY,
            vx: (Math.random() - 0.5) * 160,
            vy: (Math.random() - 0.5) * 160,
            life: 0.3,
            age: 0,
            size: 2,
          });
        }
      }
    }
  }
}

export function resetCarToTrack(car, track) {
  const near = nearestTrackSample(track, car.x, car.y, car.sampleIndex);
  const spot = trackPointAt(track, near.index, 0);
  car.x = spot.x;
  car.y = spot.y;
  car.heading = spot.angle;
  car.vx = Math.cos(spot.angle) * 45;
  car.vy = Math.sin(spot.angle) * 45;
  car.sampleIndex = near.index;
}
