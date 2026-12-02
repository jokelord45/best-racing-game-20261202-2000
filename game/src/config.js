// Track, car and race constants for EMBER CIRCUIT — a top-down stock-car
// racer on the Cinder Loop. All numbers are world units (pixels at zoom 1)
// unless noted; speeds are units per second.
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const LAPS = 3;
export const TRACK_WIDTH = 176;
export const BEST_KEY = 'ember-circuit-best-ms';
export const TRACK_NAME = 'Cinder Loop';

// Closed loop, clockwise, y grows downward. The shape is the track's identity:
// a long start straight, a tight right hairpin, an S through the infield, a
// fast sweeper, then a chicane back onto the straight.
export const CONTROL_POINTS = [
  [430, 1440], [1250, 1460], [2050, 1410], [2500, 1180],
  [2560, 760], [2260, 540], [1840, 640], [1600, 960],
  [1180, 900], [920, 560], [540, 600], [340, 980],
];

export const PLAYER = {
  name: 'EMBER 7',
  color: '#ff9f1c',
  accent: '#e4572e',
  accel: 470,
  brake: 780,
  reverseMax: 200,
  maxSpeed: 645,
  steerRate: 2.95,
  radius: 17,
};

// The rival field: three cars, three racing lines, three base paces. Each lap
// they get a little quicker, so the field stays close for the whole race.
export const RIVALS = [
  { name: 'MIRA', color: '#2ec4b6', accent: '#0f7a70', base: 600, offset: -38 },
  { name: 'KODA', color: '#7b5cff', accent: '#4a2fd6', base: 620, offset: 34 },
  { name: 'VEX', color: '#e63946', accent: '#8f1d27', base: 640, offset: 0 },
];

export const COUNTDOWN_SECONDS = 3.2;
