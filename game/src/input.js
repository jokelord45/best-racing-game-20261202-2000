// Keyboard (and click) input: held keys for driving, edge-triggered actions.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  const keyMap = {
    Enter: ACTION_CONFIRM,
    Space: ACTION_CONFIRM,
    KeyP: ACTION_PAUSE,
    Escape: ACTION_PAUSE,
    KeyR: ACTION_RESTART,
  };
  const onKeyDown = (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) {
      const action = keyMap[event.code];
      if (action) queued |= action;
    }
    held.add(event.code);
  };
  const onKeyUp = (event) => held.delete(event.code);
  const onClick = () => { queued |= ACTION_CONFIRM; };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onClick);
  return {
    /** Driving input this frame: throttle 0/1, brake 0/1, steer -1..1. */
    drive() {
      const throttle = held.has('ArrowUp') || held.has('KeyW') ? 1 : 0;
      const brake = held.has('ArrowDown') || held.has('KeyS') ? 1 : 0;
      const steer = (held.has('ArrowLeft') || held.has('KeyA') ? -1 : 0)
        + (held.has('ArrowRight') || held.has('KeyD') ? 1 : 0);
      return { throttle, brake, steer };
    },
    /** Actions pressed since the last call (edge-triggered, consumed). */
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onClick);
    },
  };
}
