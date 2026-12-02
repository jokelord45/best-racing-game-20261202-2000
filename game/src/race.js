// Race state: title, countdown lights, racing, paused, finished. Owns the
// cars, the lap clock, positions and the results — the renderer only paints it.
import { buildTrack, createProgress } from './track.js';
import { createCar, updateCar, collideCars } from './car.js';
import { createRivals, updateRivals } from './rivals.js';
import { COUNTDOWN_SECONDS, LAPS, PLAYER, RIVALS, STEP } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

export function createRace(random) {
  const track = buildTrack();
  const state = {
    track,
    random,
    screen: SCREEN_TITLE,
    player: null,
    playerProgress: null,
    rivals: [],
    raceTime: 0,
    countdown: 0,
    lapStart: 0,
    lapTimes: [],
    currentLapTime: 0,
    bestLap: null,
    totalTime: null,
    position: 4,
    message: null,
    messageUntil: 0,
    wrongWay: false,
    skidMarks: [],
    dust: [],
    finishedOrder: [],
  };

  function gridCar(spec, back, offset) {
    const n = track.count;
    const startIndex = (n - back + n) % n;
    const point = track.samples[startIndex];
    const nx = Math.cos(point.angle);
    const ny = Math.sin(point.angle);
    const car = createCar(spec, point.x + -ny * offset, point.y + nx * offset, point.angle);
    car.hint = startIndex;
    return { car, startIndex };
  }

  function reset() {
    const playerSlot = gridCar(PLAYER, 36, 0);
    state.player = playerSlot.car;
    state.playerProgress = createProgress(track, playerSlot.startIndex);
    state.rivals = createRivals(track, RIVALS);
    state.raceTime = 0;
    state.countdown = COUNTDOWN_SECONDS;
    state.lapStart = 0;
    state.lapTimes = [];
    state.currentLapTime = 0;
    state.bestLap = null;
    state.totalTime = null;
    state.position = 4;
    state.message = null;
    state.wrongWay = false;
    state.skidMarks = [];
    state.dust = [];
    state.finishedOrder = [];
  }

  function showMessage(text, seconds = 2.2) {
    state.message = text;
    state.messageUntil = state.raceTime + seconds;
  }

  function rank() {
    const entries = [{ name: PLAYER.name, lap: state.playerProgress.lap, index: state.playerProgress.index, finished: state.totalTime !== null, time: state.totalTime }];
    for (const rival of state.rivals) {
      entries.push({ name: rival.spec.name, lap: rival.progress.lap, index: rival.progress.index, finished: rival.finished, time: rival.finishTime });
    }
    entries.sort((a, b) => {
      if (a.finished && b.finished) return (a.time ?? Infinity) - (b.time ?? Infinity);
      if (a.finished) return -1;
      if (b.finished) return 1;
      if (a.lap !== b.lap) return b.lap - a.lap;
      return b.index - a.index;
    });
    return entries;
  }

  function updatePosition() {
    const order = rank();
    state.position = order.findIndex((e) => e.name === PLAYER.name) + 1;
    return order;
  }

  function recordEffects(dt) {
    const car = state.player;
    if (car.skidding) {
      const bx = car.x - Math.cos(car.angle) * 14;
      const by = car.y - Math.sin(car.angle) * 14;
      const px = -Math.sin(car.angle);
      const py = Math.cos(car.angle);
      state.skidMarks.push({ x1: bx + px * 8, y1: by + py * 8, x2: bx + px * 8 - Math.cos(car.angle) * car.speed * dt, y2: by + py * 8 - Math.sin(car.angle) * car.speed * dt, life: 1 });
      state.skidMarks.push({ x1: bx - px * 8, y1: by - py * 8, x2: bx - px * 8 - Math.cos(car.angle) * car.speed * dt, y2: by - py * 8 - Math.sin(car.angle) * car.speed * dt, life: 1 });
      if (state.skidMarks.length > 500) state.skidMarks.splice(0, state.skidMarks.length - 500);
    }
    if (car.offTrack && Math.abs(car.speed) > 140) {
      state.dust.push({ x: car.x - Math.cos(car.angle) * 14 + state.random.range(-10, 10), y: car.y - Math.sin(car.angle) * 14 + state.random.range(-10, 10), life: 1, size: state.random.range(6, 14) });
      if (state.dust.length > 140) state.dust.shift();
    }
    for (const mark of state.skidMarks) mark.life -= dt * 0.25;
    state.skidMarks = state.skidMarks.filter((m) => m.life > 0);
    for (const puff of state.dust) puff.life -= dt * 1.4;
    state.dust = state.dust.filter((p) => p.life > 0);
  }

  function stepRace(dt, drive) {
    state.raceTime += dt;
    state.currentLapTime = state.raceTime - state.lapStart;
    updateCar(state.player, drive, dt, track);
    updateRivals(state.rivals, dt, track, state.raceTime, state.player);
    // Bumping: the player and rivals trade paint.
    for (const rival of state.rivals) collideCars(state.player, rival.car);
    for (let i = 0; i < state.rivals.length; i += 1) {
      for (let j = i + 1; j < state.rivals.length; j += 1) collideCars(state.rivals[i].car, state.rivals[j].car);
    }
    const event = state.playerProgress.update(state.player.x, state.player.y);
    if (event === 'checkpoint') {
      // A quiet tick of progress; the HUD's sector dots show it.
    } else if (event === 'lap') {
      const lapTime = state.raceTime - state.lapStart;
      state.lapTimes.push(lapTime);
      if (state.bestLap === null || lapTime < state.bestLap) state.bestLap = lapTime;
      if (state.playerProgress.lap > LAPS) {
        state.totalTime = state.raceTime;
        state.screen = SCREEN_FINISHED;
        state.finishedOrder = rank();
        showMessage('', 0);
      } else {
        state.lapStart = state.raceTime;
        state.currentLapTime = 0;
        showMessage(state.playerProgress.lap === LAPS ? 'FINAL LAP — bring it home' : `LAP ${state.playerProgress.lap} — ${state.playerProgress.lap === 2 ? 'settling in' : 'push now'}`, 2.4);
      }
    }
    // Wrong way: the player is driving back down the lap.
    const heading = state.player.angle;
    const trackAngle = track.samples[state.playerProgress.index].angle;
    let diff = heading - trackAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    state.wrongWay = Math.abs(state.player.speed) > 60 && Math.abs(diff) > Math.PI * 0.72;
    updatePosition();
    if (state.message && state.raceTime > state.messageUntil) state.message = null;
    recordEffects(dt);
  }

  reset();

  return {
    state,
    reset,
    /** Start the countdown from the title screen. */
    startCountdown() {
      reset();
      state.screen = SCREEN_COUNTDOWN;
    },
    /** One fixed step; `drive` is the player's { throttle, brake, steer }. */
    step(dt, drive) {
      if (state.screen === SCREEN_COUNTDOWN) {
        state.countdown -= dt;
        if (state.countdown <= 0) {
          state.screen = SCREEN_RACE;
          state.raceTime = 0;
          state.lapStart = 0;
          showMessage('GO!', 1.2);
        }
      } else if (state.screen === SCREEN_RACE) {
        stepRace(dt, drive);
      }
    },
    pause() {
      if (state.screen === SCREEN_RACE) state.screen = SCREEN_PAUSED;
    },
    resume() {
      if (state.screen === SCREEN_PAUSED) state.screen = SCREEN_RACE;
    },
    toTitle() {
      reset();
      state.screen = SCREEN_TITLE;
    },
    /** Live position order, best first. */
    rank,
  };
}

// Re-exported for main.js / shots.js convenience.
export { STEP };
