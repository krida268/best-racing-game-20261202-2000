// Car models and driver roster for Crescent Grand Prix.
// The player picks one of three machines that genuinely drive differently:
// a grippy all-rounder, a top-speed arrow and a launch-happy drifter.
// Seven rivals fill the grid, each with its own paint, silhouette and skill.

export const CAR_MODELS = [
  {
    id: 'falcon-gt',
    name: 'Falcon GT',
    blurb: 'Balanced grip and pace.',
    topSpeed: 318,
    accel: 128,
    grip: 8.6,
    turnRate: 2.55,
    brake: 265,
    bodyColor: '#e63946',
    accentColor: '#ffffff',
    silhouette: 'wing',
  },
  {
    id: 'spear-v12',
    name: 'Spear V12',
    blurb: 'Fastest on the straight.',
    topSpeed: 344,
    accel: 118,
    grip: 7.3,
    turnRate: 2.35,
    brake: 250,
    bodyColor: '#f4b41a',
    accentColor: '#1d2733',
    silhouette: 'arrow',
  },
  {
    id: 'moth-drift',
    name: 'Moth Drift',
    blurb: 'Launches hard, slides happily.',
    topSpeed: 300,
    accel: 146,
    grip: 7.9,
    turnRate: 2.85,
    brake: 278,
    bodyColor: '#2ec4b6',
    accentColor: '#10222b',
    silhouette: 'fins',
  },
];

export const RIVAL_DRIVERS = [
  { name: 'Vera Kade', number: 7, color: '#4361ee', accent: '#ffffff', silhouette: 'wing', skill: 0.985, aggression: 0.7 },
  { name: 'Tomas Rill', number: 12, color: '#7209b7', accent: '#ffd60a', silhouette: 'arrow', skill: 0.972, aggression: 0.55 },
  { name: 'Mina Sorel', number: 23, color: '#06d6a0', accent: '#073b2e', silhouette: 'fins', skill: 0.965, aggression: 0.8 },
  { name: 'Dario Fen', number: 31, color: '#fb8500', accent: '#ffffff', silhouette: 'wing', skill: 0.958, aggression: 0.45 },
  { name: 'Petra Lind', number: 44, color: '#ef476f', accent: '#ffffff', silhouette: 'arrow', skill: 0.95, aggression: 0.65 },
  { name: 'Owen Marsh', number: 58, color: '#118ab2', accent: '#ffd60a', silhouette: 'fins', skill: 0.942, aggression: 0.5 },
  { name: 'Suki Arata', number: 66, color: '#8ecae6', accent: '#023047', silhouette: 'wing', skill: 0.935, aggression: 0.6 },
];

const MODEL_BY_SILHOUETTE = {
  wing: { topSpeed: 320, accel: 126, grip: 8.4, turnRate: 2.5, brake: 262 },
  arrow: { topSpeed: 338, accel: 119, grip: 7.5, turnRate: 2.38, brake: 252 },
  fins: { topSpeed: 306, accel: 140, grip: 7.8, turnRate: 2.78, brake: 272 },
};

export function createCarState(driver, model, isPlayer) {
  return {
    driverName: driver.name,
    number: driver.number,
    color: driver.color,
    accent: driver.accent,
    silhouette: driver.silhouette,
    isPlayer: Boolean(isPlayer),
    skill: driver.skill || 1,
    aggression: driver.aggression || 0.5,
    topSpeed: model.topSpeed,
    accel: model.accel,
    grip: model.grip,
    turnRate: model.turnRate,
    brakePower: model.brake,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    heading: 0,
    steerVisual: 0,
    sampleIndex: 0,
    lateral: 0,
    progress: 0,
    totalProgress: 0,
    lap: 0,
    nextSector: 1,
    lapStartTime: 0,
    sectorStartTime: 0,
    sectorTimes: [0, 0, 0, 0],
    bestSectorTimes: [0, 0, 0, 0],
    lastSectorDelta: 0,
    sectorDeltaT: 0,
    lastLapTime: 0,
    bestLapTime: 0,
    finished: false,
    finishTime: 0,
    position: 8,
    offTrack: false,
    onKerb: false,
    drifting: false,
    driftScore: 0,
    boostMeter: 0.35,
    boostActive: false,
    slipstream: 0,
    slipstreamTarget: null,
    padCooldown: 0,
    wrongWay: false,
    aiOffset: 0,
    aiOffsetTarget: 0,
    aiOffsetTimer: 0,
    smokeTimer: 0,
    skidTimer: 0,
    sparkTimer: 0,
    wheelSpin: 0,
  };
}

export function buildGridCars(playerModel) {
  const player = createCarState(
    { name: 'YOU', number: 1, color: playerModel.bodyColor, accent: playerModel.accentColor, silhouette: playerModel.silhouette, skill: 1, aggression: 0.6 },
    playerModel,
    true,
  );
  const rivals = RIVAL_DRIVERS.map((driver) =>
    createCarState(driver, MODEL_BY_SILHOUETTE[driver.silhouette], false),
  );
  return [player, ...rivals];
}
