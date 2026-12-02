// The Cinder Loop: a closed Catmull-Rom centreline sampled into a dense
// polyline, plus the queries the cars and the race need — nearest sample,
// points ahead, corner sharpness — and lap progress tracking.
import { CONTROL_POINTS, TRACK_WIDTH } from './config.js';

const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline. Each sample carries x, y and the heading. */
export function buildTrack() {
  const points = CONTROL_POINTS;
  const n = points.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT);
      samples.push({ x, y, angle: 0 });
    }
  }
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  // World bounds, for the camera clamp.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x);
    maxY = Math.max(maxY, s.y);
  }
  const half = TRACK_WIDTH / 2;
  return {
    samples,
    count: samples.length,
    halfWidth: half,
    bounds: { minX: minX - half - 80, minY: minY - half - 80, maxX: maxX + half + 80, maxY: maxY + half + 80 },
  };
}

const wrap = (track, i) => ((i % track.count) + track.count) % track.count;

/** Sample `index` steps ahead of `from`, wrapped around the loop. */
export function sampleAt(track, from, ahead) {
  return track.samples[wrap(track, from + ahead)];
}

/**
 * Nearest centreline sample to (x, y), searching a window around `hint` so a
 * car that moves a little each frame never scans the whole loop.
 */
export function nearestSample(track, x, y, hint) {
  const window = 70;
  let best = hint;
  let bestDist = Infinity;
  for (let d = -window; d <= window; d += 1) {
    const i = wrap(track, hint + d);
    const s = track.samples[i];
    const dx = s.x - x;
    const dy = s.y - y;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestDist), point: track.samples[best] };
}

/**
 * How sharply the track turns `ahead` samples past `index`: the heading change
 * over the next stretch, in radians. Rivals brake on it; the autopilot too.
 */
export function cornerAhead(track, index, ahead) {
  const a = track.samples[wrap(track, index, 0)].angle;
  const b = track.samples[wrap(track, index + ahead)].angle;
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff);
}

/** Lap progress for one car: nearest sample, checkpoints, lap crossings. */
export function createProgress(track, startIndex) {
  const n = track.count;
  const checkpoints = [Math.floor(n * 0.25), Math.floor(n * 0.5), Math.floor(n * 0.75)];
  return {
    index: startIndex,
    lap: 1,
    checkpointsHit: [false, false, false],
    checkpoints,
    /** Move the car to (x, y); returns 'checkpoint' | 'lap' | null. */
    update(x, y) {
      const prev = this.index;
      const found = nearestSample(track, x, y, prev);
      this.index = found.index;
      let event = null;
      // Forward movement only: did we pass a checkpoint between prev and now?
      const forward = (from, to) => {
        let d = (to - from + n) % n;
        return d > 0 && d < n / 2 ? d : 0;
      };
      const moved = forward(prev, this.index);
      if (moved > 0) {
        for (let c = 0; c < 3; c += 1) {
          if (!this.checkpointsHit[c]) {
            const toCheckpoint = forward(prev, this.checkpoints[c]);
            if (toCheckpoint > 0 && toCheckpoint <= moved) {
              this.checkpointsHit[c] = true;
              event = 'checkpoint';
            }
          }
        }
        // Crossed the start line (index wrapped past 0) with every checkpoint?
        if (prev > n * 0.8 && this.index < n * 0.2) {
          if (this.checkpointsHit.every(Boolean)) {
            this.lap += 1;
            this.checkpointsHit = [false, false, false];
            event = 'lap';
          } else {
            // Cut the course: checkpoints reset, the lap does not count.
            this.checkpointsHit = [false, false, false];
          }
        }
      }
      return event;
    },
    /** Fraction of the current lap completed, 0..1. */
    fraction() {
      return this.index / track.count;
    },
  };
}
