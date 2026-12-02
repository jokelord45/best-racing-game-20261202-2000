// Everything the eye sees: the Cinder Loop from above, the cars on it, and a
// HUD that stays off the road. Camera follows the player, north-up.
import { VIEW, TRACK_WIDTH, TRACK_NAME, LAPS, COUNTDOWN_SECONDS } from './config.js';
import { formatTime, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_PAUSED, SCREEN_FINISHED } from './race.js';

const ASPHALT = '#3b4048';
const ASPHALT_INNER = '#33373e';
const EDGE = 'rgba(255,255,255,0.85)';
const CENTRE = 'rgba(255,214,90,0.45)';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let frame = 0;
  let grassPattern = null;
  let trackPath = null;
  let curbLeft = null;
  let curbRight = null;
  let edgeLeft = null;
  let edgeRight = null;
  let mini = null;

  function makeGrass() {
    const tile = document.createElement('canvas');
    tile.width = 256;
    tile.height = 256;
    const t = tile.getContext('2d');
    t.fillStyle = '#2c5a2e';
    t.fillRect(0, 0, 256, 256);
    let seed = 1234567;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 900; i += 1) {
      const g = 70 + Math.floor(rnd() * 50);
      t.fillStyle = `rgba(${30 + Math.floor(rnd() * 20)},${g},${28 + Math.floor(rnd() * 18)},0.5)`;
      t.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 3, 2 + rnd() * 3);
    }
    // A few darker mown patches for texture.
    for (let i = 0; i < 14; i += 1) {
      t.fillStyle = 'rgba(20,60,22,0.25)';
      t.beginPath();
      t.ellipse(rnd() * 256, rnd() * 256, 18 + rnd() * 40, 12 + rnd() * 26, rnd() * 3, 0, Math.PI * 2);
      t.fill();
    }
    grassPattern = ctx.createPattern(tile, 'repeat');
  }

  function offsetPath(track, offset) {
    const path = new Path2D();
    const n = track.count;
    for (let i = 0; i <= n; i += 1) {
      const s = track.samples[i % n];
      const nx = -Math.sin(s.angle);
      const ny = Math.cos(s.angle);
      const x = s.x + nx * offset;
      const y = s.y + ny * offset;
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    path.closePath();
    return path;
  }

  function buildTrackPaths(track) {
    const path = new Path2D();
    const n = track.count;
    for (let i = 0; i <= n; i += 1) {
      const s = track.samples[i % n];
      if (i === 0) path.moveTo(s.x, s.y);
      else path.lineTo(s.x, s.y);
    }
    path.closePath();
    trackPath = path;
    const half = track.halfWidth;
    curbLeft = offsetPath(track, -(half + 7));
    curbRight = offsetPath(track, half + 7);
    edgeLeft = offsetPath(track, -(half - 7));
    edgeRight = offsetPath(track, half - 7);
    // Minimap: track bounds in a 200x128 box.
    const b = track.bounds;
    const scale = Math.min(200 / (b.maxX - b.minX), 128 / (b.maxY - b.minY));
    mini = { scale, ox: 10 + (200 - (b.maxX - b.minX) * scale) / 2 - b.minX * scale, oy: 10 + (128 - (b.maxY - b.minY) * scale) / 2 - b.minY * scale };
  }

  function camera(state) {
    const b = state.track.bounds;
    const px = state.player.x;
    const py = state.player.y;
    const spanX = b.maxX - b.minX;
    const spanY = b.maxY - b.minY;
    let cx = spanX <= VIEW.width ? (b.minX + b.maxX - VIEW.width) / 2 : Math.max(b.minX, Math.min(b.maxX - VIEW.width, px - VIEW.width / 2));
    let cy = spanY <= VIEW.height ? (b.minY + b.maxY - VIEW.height) / 2 : Math.max(b.minY, Math.min(b.maxY - VIEW.height, py - VIEW.height / 2));
    return { x: cx, y: cy };
  }

  function drawStartLine(track) {
    const s = track.samples[0];
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const half = track.halfWidth;
    const cols = 10;
    const rows = 2;
    const cellW = (half * 2) / cols;
    const cellH = 12;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const along = (r - 0.5) * cellH;
        const across = -half + c * cellW;
        const cx = s.x + Math.cos(s.angle) * along + nx * across;
        const cy = s.y + Math.sin(s.angle) * along + ny * across;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f5f5' : '#111111';
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(s.angle);
        ctx.fillRect(0, 0, cellH + 1, cellW + 1);
        ctx.restore();
      }
    }
  }

  function drawCar(car, isPlayer, label) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(2, -11, 46, 24, 7);
    ctx.fill();
    // Body.
    ctx.fillStyle = car.color;
    roundRect(0, -12, 46, 24, 7);
    ctx.fill();
    // Nose + stripe.
    ctx.fillStyle = car.accent;
    roundRect(30, -12, 16, 24, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(8, -2, 26, 4);
    // Cockpit.
    ctx.fillStyle = '#101418';
    roundRect(14, -8, 12, 16, 4);
    ctx.fill();
    // Rear wing.
    ctx.fillStyle = car.accent;
    ctx.fillRect(-3, -14, 5, 28);
    ctx.restore();
    if (label) {
      ctx.save();
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillText(label, car.x + 1, car.y - 21);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, car.x, car.y - 22);
      ctx.restore();
    }
    if (isPlayer) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,159,28,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(car.x, car.y, 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawWorld(state) {
    const cam = camera(state);
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    // Grass.
    ctx.fillStyle = grassPattern;
    ctx.fillRect(cam.x, cam.y, VIEW.width, VIEW.height);
    // Track body.
    ctx.strokeStyle = ASPHALT;
    ctx.lineWidth = TRACK_WIDTH;
    ctx.lineJoin = 'round';
    ctx.stroke(trackPath);
    ctx.strokeStyle = ASPHALT_INNER;
    ctx.lineWidth = TRACK_WIDTH - 30;
    ctx.stroke(trackPath);
    // Curbs: alternating red / white blocks on both edges.
    for (const [path, dash] of [[curbLeft, 0], [curbRight, 0]]) {
      ctx.lineWidth = 11;
      ctx.setLineDash([28, 28]);
      ctx.lineDashOffset = dash;
      ctx.strokeStyle = '#d23b2e';
      ctx.stroke(path);
      ctx.lineDashOffset = 28;
      ctx.strokeStyle = '#f2f2f2';
      ctx.stroke(path);
    }
    ctx.setLineDash([]);
    // Edge lines + centre dashes.
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 3;
    ctx.stroke(edgeLeft);
    ctx.stroke(edgeRight);
    ctx.strokeStyle = CENTRE;
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    ctx.stroke(trackPath);
    ctx.setLineDash([]);
    drawStartLine(state.track);
    // Skid marks.
    ctx.strokeStyle = 'rgba(12,12,14,0.55)';
    ctx.lineWidth = 3;
    for (const m of state.skidMarks) {
      ctx.globalAlpha = Math.max(0, m.life) * 0.8;
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Dust puffs.
    for (const p of state.dust) {
      ctx.globalAlpha = Math.max(0, p.life) * 0.5;
      ctx.fillStyle = '#cbb98a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - p.life * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Rivals first, player on top.
    for (const rival of state.rivals) drawCar(rival.car, false, rival.spec.name);
    drawCar(state.player, true, null);
    ctx.restore();
    return cam;
  }

  function drawSpeedLines(state) {
    const speed = Math.abs(state.player.speed);
    if (speed < 470) return;
    const strength = Math.min(0.5, (speed - 470) / 400);
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${strength})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i += 1) {
      const seed = Math.sin(frame * 0.7 + i * 12.9898) * 43758.5453;
      const frac = seed - Math.floor(seed);
      const y = frac * VIEW.height;
      const len = 40 + frac * 90;
      const edge = i % 2 === 0;
      const x = edge ? 0 : VIEW.width - len;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (edge ? len : -len), y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(10,14,18,0.72)';
    roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  function drawHud(state) {
    const s = state;
    const lapShown = Math.min(s.playerProgress.lap, LAPS);
    // Top strip.
    ctx.fillStyle = 'rgba(8,12,16,0.66)';
    ctx.fillRect(0, 0, VIEW.width, 62);
    // Lap + position.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${lapShown}/${LAPS}`, 18, 40);
    ctx.fillStyle = s.position === 1 ? '#ffd65a' : '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`P${s.position}/4`, 150, 39);
    // Lap time, centre.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px ui-monospace, monospace';
    ctx.fillText(formatTime(s.currentLapTime), VIEW.width / 2, 38);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#b8c4cc';
    ctx.fillText(`BEST ${formatTime(s.bestLap)}`, VIEW.width / 2, 56);
    // Speed, right.
    ctx.textAlign = 'right';
    const kmh = Math.round(Math.abs(s.player.speed) * 0.32);
    ctx.fillStyle = '#ff9f1c';
    ctx.font = 'bold 30px ui-monospace, monospace';
    ctx.fillText(String(kmh), VIEW.width - 78, 40);
    ctx.fillStyle = '#b8c4cc';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('km/h', VIEW.width - 18, 38);
    // Speed bar.
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(VIEW.width - 218, 48, 200, 6);
    ctx.fillStyle = s.player.offTrack ? '#d23b2e' : '#ff9f1c';
    ctx.fillRect(VIEW.width - 218, 48, 200 * Math.min(1, Math.abs(s.player.speed) / 645), 6);
    // Sector dots under the lap counter: checkpoints hit this lap.
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = s.playerProgress.checkpointsHit[i] ? '#2ec4b6' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(26 + i * 20, 54, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Minimap, bottom right.
    const mw = 220;
    const mh = 148;
    const mx = VIEW.width - mw - 14;
    const my = VIEW.height - mh - 14;
    panel(mx - 8, my - 8, mw + 16, mh + 16);
    ctx.strokeStyle = '#8a97a3';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const pts = s.track.samples;
    for (let i = 0; i <= pts.length; i += 6) {
      const p = pts[i % pts.length];
      const x = mx + mini.ox + p.x * mini.scale;
      const y = my + mini.oy + p.y * mini.scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    const dot = (x, y, color, r) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(mx + mini.ox + x * mini.scale, my + mini.oy + y * mini.scale, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const rival of s.rivals) dot(rival.car.x, rival.car.y, rival.spec.color, 4);
    dot(s.player.x, s.player.y, '#ff9f1c', 5.5);
    ctx.strokeStyle = '#ff9f1c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(mx + mini.ox + s.player.x * mini.scale, my + mini.oy + s.player.y * mini.scale, 8, 0, Math.PI * 2);
    ctx.stroke();
    // Hints, bottom left.
    ctx.textAlign = 'left';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillText('↑ accelerate · ↓ brake · ← → steer · P pause · R restart', 16, VIEW.height - 16);
    // Warnings.
    if (s.wrongWay) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillStyle = frame % 30 < 15 ? '#ff5340' : '#ffffff';
      ctx.fillText('⚠ WRONG WAY', VIEW.width / 2, 116);
    } else if (s.player.offTrack && Math.abs(s.player.speed) > 60) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillStyle = '#ffcf5c';
      ctx.fillText('OFF TRACK — the grass is slow', VIEW.width / 2, 110);
    }
    // Message banner.
    if (s.message) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(s.message, VIEW.width / 2, 168);
    }
  }

  function drawCountdown(state) {
    const t = COUNTDOWN_SECONDS - state.countdown;
    const lit = t < 1 ? 0 : t < 2 ? 1 : t < 3 ? 2 : 3;
    ctx.save();
    ctx.translate(VIEW.width / 2, 220);
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < lit ? '#ff3b30' : 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(-90 + i * 90, 0, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(lit < 3 ? `LIGHTS… ${3 - lit}` : 'GO!', VIEW.width / 2, 300);
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(6,10,14,0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(title, VIEW.width / 2, 210);
    ctx.fillStyle = '#ffffff';
    ctx.font = '22px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 268 + i * 34));
  }

  function drawTitle(state, bestMs) {
    overlay('EMBER CIRCUIT', [
      `${TRACK_NAME}  ·  ${LAPS} LAPS  ·  4 DRIVERS`,
      'Out-brake the field. Mind the grass. Three laps, one winner.',
      '',
      '↑ / W accelerate    ↓ / S brake    ← → / A D steer    P pause    R restart',
      bestMs ? `Best race on this machine: ${formatTime(bestMs / 1000)}` : 'No race yet — set the first time.',
      '',
      'PRESS ENTER TO RACE',
    ], '#ff9f1c');
  }

  function drawFinished(state) {
    const s = state;
    const order = s.finishedOrder.length ? s.finishedOrder : [];
    overlay(`RACE COMPLETE — P${s.position}`, [
      `Total time  ${formatTime(s.totalTime)}`,
      `Best lap  ${formatTime(s.bestLap)}`,
      ...s.lapTimes.map((t, i) => `Lap ${i + 1}   ${formatTime(t)}`),
      '',
      ...order.map((e, i) => `${i + 1}.  ${e.name}   ${e.finished ? formatTime(e.time) : `LAP ${Math.min(e.lap, LAPS)}`}`),
      '',
      'R — race again      ENTER — back to title',
    ], s.position === 1 ? '#ffd65a' : '#ff9f1c');
  }

  return {
    resize() {
      canvas.width = VIEW.width;
      canvas.height = VIEW.height;
    },
    draw(state, screen, bestMs) {
      frame += 1;
      if (!grassPattern) makeGrass();
      if (!trackPath) buildTrackPaths(state.track);
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      drawWorld(state);
      drawSpeedLines(state);
      if (screen === SCREEN_TITLE) drawTitle(state, bestMs);
      else if (screen === SCREEN_COUNTDOWN) { drawHud(state); drawCountdown(state); }
      else if (screen === SCREEN_RACE) drawHud(state);
      else if (screen === SCREEN_PAUSED) {
        drawHud(state);
        overlay('PAUSED', ['P — resume', 'R — restart from the grid'], '#ffffff');
      } else if (screen === SCREEN_FINISHED) {
        drawHud(state);
        drawFinished(state);
      }
    },
  };
}
