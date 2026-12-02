// Boot and the one loop: input is read every frame, the race advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The race moves between five screens: title, countdown,
// racing, paused and finished.
//
// ?seed=N fixes the rival jitter. ?shot=start|play|lap2|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createRace, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_PAUSED, SCREEN_FINISHED } from './race.js';
import { sampleAt } from './track.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(createRandom(seed));
const renderer = createRenderer(canvas);
renderer.resize();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race.state, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let bestMs = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  // What the playtest (and any driver) reads: the live race, in plain numbers.
  function expose() {
    const s = race.state;
    window.__ember = {
      screen: s.screen,
      lap: s.playerProgress.lap,
      lapTime: s.currentLapTime,
      bestLap: s.bestLap,
      totalTime: s.totalTime,
      position: s.position,
      speedKmh: Math.round(Math.abs(s.player.speed) * 0.32),
      speed: Math.round(s.player.speed),
      offTrack: s.player.offTrack,
      wrongWay: s.wrongWay,
      paused: s.screen === SCREEN_PAUSED,
      finished: s.screen === SCREEN_FINISHED,
      player: { x: Math.round(s.player.x), y: Math.round(s.player.y), angle: +s.player.angle.toFixed(3) },
      target: (() => { const t = sampleAt(s.track, s.playerProgress.index, 26); return { x: Math.round(t.x), y: Math.round(t.y) }; })(),
      progress: s.playerProgress.index,
      checkpoints: [...s.playerProgress.checkpointsHit],
      rivals: s.rivals.map((r) => ({ name: r.spec.name, lap: r.progress.lap, progress: r.progress.index, finished: r.finished })),
    };
  }

  function handleActions() {
    const actions = input.takeActions();
    const screen = race.state.screen;
    if (actions & ACTION_RESTART && (screen === SCREEN_RACE || screen === SCREEN_PAUSED || screen === SCREEN_FINISHED)) {
      race.startCountdown();
      announce('Restart. Lights out soon.');
    } else if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) {
      race.startCountdown();
      announce('Lights out. Go!');
    } else if (actions & ACTION_CONFIRM && screen === SCREEN_FINISHED) {
      race.toTitle();
      announce('Ember Circuit. Press Enter to race.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_RACE) {
      race.pause();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      race.resume();
      announce('Racing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    const screen = race.state.screen;
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE) {
      while (accumulator >= STEP && (race.state.screen === SCREEN_COUNTDOWN || race.state.screen === SCREEN_RACE)) {
        race.step(STEP, input.drive());
        accumulator -= STEP;
      }
      if (race.state.screen === SCREEN_FINISHED && race.state.totalTime !== null) {
        const totalMs = Math.round(race.state.totalTime * 1000);
        if (bestMs === 0 || totalMs < bestMs) {
          bestMs = totalMs;
          saveBest(bestMs);
        }
        announce(`Race complete. Position ${race.state.position}. Total ${race.state.totalTime.toFixed(3)} seconds.`);
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(race.state, race.state.screen, bestMs);
    expose();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && race.state.screen === SCREEN_RACE) {
      race.pause();
      announce('Paused.');
    }
  });

  announce('Ember Circuit. Press Enter to race.');
  expose();
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
