// The screenshot scenes behind ?shot=start|play|lap2|end. Each one plays the
// real race forward from the grid with the same autopilot that steers the
// rivals, so every frame is what a short race really looks like and the same
// seed always gives the same frame.
import { STEP, LAPS } from './config.js';
import { chasePoint, rivalTargetSpeed } from './rivals.js';
import { SCREEN_TITLE, SCREEN_RACE, SCREEN_FINISHED } from './race.js';

const SAMPLE = STEP;
const PLAY_SECONDS = 16;
const LAP2_EXTRA_SECONDS = 12;
const END_LIMIT_SECONDS = 420;

/** Autopilot input for the player car: chase the line, brake for corners. */
function autopilot(race) {
  const s = race.state;
  const target = rivalTargetSpeed({ spec: { base: 560 } }, s.track, s.playerProgress.index, s.playerProgress.lap);
  return chasePoint(s.player, s.track, s.playerProgress.index, 0, target);
}

function driveSeconds(race, seconds) {
  for (let t = 0; t < seconds; t += SAMPLE) {
    if (race.state.screen === SCREEN_FINISHED) break;
    race.step(SAMPLE, autopilot(race));
  }
}

/**
 * Set the race to the named scene and return the screen to draw over it.
 * start: cars on the grid under the title. play: lap 1, mid-pack, flat out.
 * lap2: into lap 2 with the field spread. end: the flag, results up.
 */
export function stageShot(name, race) {
  const s = race.state;
  if (name !== 'play' && name !== 'lap2' && name !== 'end') {
    race.toTitle();
    return { screen: SCREEN_TITLE };
  }
  race.startCountdown();
  // Skip the lights: the scene starts racing.
  s.screen = SCREEN_RACE;
  s.countdown = 0;
  if (name === 'play') {
    driveSeconds(race, PLAY_SECONDS);
    return { screen: SCREEN_RACE };
  }
  // Drive until lap 2, then a little further in.
  let guard = 0;
  while (s.playerProgress.lap < 2 && guard < END_LIMIT_SECONDS / SAMPLE) {
    race.step(SAMPLE, autopilot(race));
    guard += 1;
  }
  if (name === 'lap2') {
    driveSeconds(race, LAP2_EXTRA_SECONDS);
    return { screen: SCREEN_RACE };
  }
  // End: keep driving until the flag (or the guard).
  guard = 0;
  while (s.screen !== SCREEN_FINISHED && guard < END_LIMIT_SECONDS / SAMPLE) {
    race.step(SAMPLE, autopilot(race));
    guard += 1;
  }
  return { screen: s.screen === SCREEN_FINISHED ? SCREEN_FINISHED : SCREEN_RACE };
}

export { LAPS };
