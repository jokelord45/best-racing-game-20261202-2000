// One car: arcade physics with braking that matters — corners reward lifting
// early, grass punishes cutting, and a hard steer at speed scrubs the tyres.
import { nearestSample } from './track.js';
import { TRACK_WIDTH } from './config.js';

const GRASS_MAX_SPEED = 215;
const GRASS_DRAG = 1.15;
const ROAD_DRAG = 0.12;
const SKID_SPEED = 330;

/** A car placed at (x, y) facing `angle`, from a spec in config.js. */
export function createCar(spec, x, y, angle) {
  return {
    name: spec.name,
    color: spec.color,
    accent: spec.accent,
    accel: spec.accel,
    brake: spec.brake,
    reverseMax: spec.reverseMax,
    maxSpeed: spec.maxSpeed,
    steerRate: spec.steerRate,
    radius: spec.radius ?? 17,
    x,
    y,
    angle,
    speed: 0,
    offTrack: false,
    skidding: false,
    hint: 0,
  };
}

/**
 * Advance one car a fixed step. `drive` is { throttle, brake, steer }.
 * Returns { offTrack, skidding } for effects and the HUD.
 */
export function updateCar(car, drive, dt, track) {
  const onGrass = (() => {
    const found = nearestSample(track, car.x, car.y, car.hint);
    car.hint = found.index;
    return found.dist > track.halfWidth - 12;
  })();
  car.offTrack = onGrass;

  if (drive.throttle) {
    car.speed += car.accel * dt;
  } else if (drive.brake) {
    if (car.speed > 8) car.speed -= car.brake * dt;
    else car.speed -= car.accel * 0.55 * dt; // reverse
  } else {
    car.speed -= car.speed * 0.35 * dt; // coast
  }
  const cap = onGrass ? Math.min(car.maxSpeed, GRASS_MAX_SPEED) : car.maxSpeed;
  if (car.speed > cap) car.speed -= (car.speed - cap) * Math.min(1, (onGrass ? GRASS_DRAG : ROAD_DRAG) * 4 * dt) + (onGrass ? GRASS_DRAG * 60 * dt : 0);
  if (car.speed < -car.reverseMax) car.speed = -car.reverseMax;
  if (car.speed > car.maxSpeed) car.speed = car.maxSpeed;
  if (Math.abs(car.speed) < 4 && !drive.throttle && !drive.brake) car.speed = 0;

  // Steering bites harder at low speed, fades at the top end; reversing flips it.
  // At full speed the car understeers: a corner taken flat-out runs wide onto
  // the grass, so braking early is what wins time.
  const grip = Math.min(1, Math.abs(car.speed) / 230);
  const highSpeedFade = 1 - Math.min(0.72, Math.abs(car.speed) / car.maxSpeed) * 0.75;
  car.angle += drive.steer * car.steerRate * grip * highSpeedFade * (car.speed >= 0 ? 1 : -1) * dt;
  while (car.angle > Math.PI) car.angle -= Math.PI * 2;
  while (car.angle < -Math.PI) car.angle += Math.PI * 2;

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  car.skidding = Math.abs(drive.steer) > 0.6 && Math.abs(car.speed) > SKID_SPEED && !onGrass;
  if (car.skidding) car.speed -= car.speed * 0.22 * dt; // scrubbed speed
  return { offTrack: onGrass, skidding: car.skidding };
}

/** Push two overlapping cars apart and scrub both speeds a little. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = a.radius + b.radius - 2;
  if (dist >= min || dist === 0 || !Number.isFinite(dist)) return false;
  const push = (min - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  // Rubbing paint costs a little speed; the positional push does the rest,
  // so a trailing car is not ground to a halt by repeated taps.
  a.speed *= 0.99;
  b.speed *= 0.99;
  return true;
}
