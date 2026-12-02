// Rival drivers and the autopilot: both steer at a lookahead point on the
// centreline and brake for the corner ahead, so every car drives the same
// racing line the player must learn.
import { createCar, updateCar } from './car.js';
import { createProgress, cornerAhead, sampleAt } from './track.js';
import { LAPS } from './config.js';

const LOOKAHEAD = 26;

/** Steering + pedals to chase a point `ahead` samples down the line. */
export function chasePoint(car, track, progressIndex, lateralOffset, targetSpeed) {
  const point = sampleAt(track, progressIndex, LOOKAHEAD);
  const nx = Math.cos(point.angle);
  const ny = Math.sin(point.angle);
  const tx = point.x + -ny * lateralOffset;
  const ty = point.y + nx * lateralOffset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 25 ? 1 : 0;
  return { throttle, brake, steer };
}

/** Speed a rival aims for: base pace, cut for the corner ahead, quicker each lap. */
export function rivalTargetSpeed(rival, track, progressIndex, lap) {
  const corner = cornerAhead(track, progressIndex, 60);
  const cornerCut = Math.max(0.62, 1 - corner * 0.5);
  const lapBoost = 1 + (Math.min(lap, LAPS) - 1) * 0.06;
  return rival.spec.base * cornerCut * lapBoost;
}

/** The three rivals, gridded behind the start line on their own lines. */
export function createRivals(track, specs) {
  const n = track.count;
  const slots = [
    { back: 74, offset: -38 },
    { back: 74, offset: 38 },
    { back: 112, offset: 0 },
  ];
  // Rivals share the player's chassis tuning (the config specs carry only
  // pace and racing line); each gets a slightly different launch.
  const chassis = [
    { accel: 470, brake: 760, reverseMax: 180, maxSpeed: 640, steerRate: 2.9, radius: 17 },
    { accel: 480, brake: 760, reverseMax: 180, maxSpeed: 648, steerRate: 2.9, radius: 17 },
    { accel: 490, brake: 760, reverseMax: 180, maxSpeed: 655, steerRate: 2.9, radius: 17 },
  ];
  return specs.map((spec, i) => {
    const startIndex = (n - slots[i].back + n) % n;
    const point = track.samples[startIndex];
    const nx = Math.cos(point.angle);
    const ny = Math.sin(point.angle);
    const car = createCar({ ...spec, ...chassis[i] }, point.x + -ny * slots[i].offset, point.y + nx * slots[i].offset, point.angle);
    car.hint = startIndex;
    return {
      spec,
      car,
      progress: createProgress(track, startIndex),
      finished: false,
      finishTime: null,
      lap: 1,
    };
  });
}

/** One step for every rival: drive the line, count laps, stop after the flag. */
export function updateRivals(rivals, dt, track, raceTime, playerCar) {
  const allCars = [playerCar, ...rivals.map((r) => r.car)];
  for (const rival of rivals) {
    if (rival.finished) {
      rival.car.speed *= Math.max(0, 1 - 2.2 * dt);
      rival.car.x += Math.cos(rival.car.angle) * rival.car.speed * dt;
      rival.car.y += Math.sin(rival.car.angle) * rival.car.speed * dt;
      continue;
    }
    // Overtaking: if a car sits right ahead on our line, step aside to pass
    // instead of ramming it every step.
    let avoid = 0;
    for (const other of allCars) {
      if (other === rival.car) continue;
      const dx = other.x - rival.car.x;
      const dy = other.y - rival.car.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= 120) continue;
      const ahead = dx * Math.cos(rival.car.angle) + dy * Math.sin(rival.car.angle);
      if (ahead <= 0) continue;
      const side = dx * -Math.sin(rival.car.angle) + dy * Math.cos(rival.car.angle);
      avoid = side >= 0 ? -58 : 58;
      break;
    }
    const target = rivalTargetSpeed(rival, track, rival.progress.index, rival.progress.lap);
    const drive = chasePoint(rival.car, track, rival.progress.index, rival.spec.offset + avoid, target);
    updateCar(rival.car, drive, dt, track);
    const event = rival.progress.update(rival.car.x, rival.car.y);
    rival.lap = rival.progress.lap;
    if (event === 'lap' && rival.progress.lap > LAPS) {
      rival.finished = true;
      rival.finishTime = raceTime;
    }
  }
}
