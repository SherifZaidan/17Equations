// Maxwell's Equations — ∇·B = 0, ∇×E = −∂B/∂t — Maxwell 1865
// Magnetic dipole field lines flowing around a bar magnet

const POLE_X = 1.15;

function bField(x, y) {
  const dxP = x - POLE_X, dyP = y;
  const dxN = x + POLE_X, dyN = y;
  const rP3 = Math.pow(dxP * dxP + dyP * dyP, 1.5) + 1e-9;
  const rN3 = Math.pow(dxN * dxN + dyN * dyN, 1.5) + 1e-9;
  return [dxP / rP3 - dxN / rN3, dyP / rP3 - dyN / rN3];
}

function rkStep(x, y, dt) {
  const [ax, ay] = bField(x, y);
  const an = Math.sqrt(ax * ax + ay * ay) + 1e-10;
  const mx = x + (ax / an) * dt * 0.5;
  const my = y + (ay / an) * dt * 0.5;
  const [bx, by] = bField(mx, my);
  const bn = Math.sqrt(bx * bx + by * by) + 1e-10;
  return [x + (bx / bn) * dt, y + (by / bn) * dt];
}

function traceLine(sx, sy, steps, dt) {
  const pts = [[sx, sy]];
  let x = sx, y = sy;
  for (let i = 0; i < steps; i++) {
    [x, y] = rkStep(x, y, dt);
    pts.push([x, y]);
    if (x * x + y * y > 28) break;
    if ((x + POLE_X) ** 2 + y * y < (dt * 2) ** 2) break;
    if ((x - POLE_X) ** 2 + y * y < (dt * 2) ** 2) break;
  }
  return pts;
}

function fieldStrength(x, y) {
  const [bx, by] = bField(x, y);
  return Math.sqrt(bx * bx + by * by);
}

function lineColor(x, y, alpha) {
  const b = Math.min(1, fieldStrength(x, y) * 0.55);
  let r, g;
  if (b > 0.55) {
    const s = (b - 0.55) / 0.45;
    r = Math.round(170 + 85 * s);
    g = Math.round(160 + 60 * s);
  } else if (b > 0.2) {
    const s = (b - 0.2) / 0.35;
    r = Math.round(60 + 110 * s);
    g = Math.round(110 + 50 * s);
  } else {
    const s = b / 0.2;
    r = Math.round(15 + 45 * s);
    g = Math.round(50 + 60 * s);
  }
  return `rgba(${r},${g},12,${alpha})`;
}

// Pre-compute 48 field lines from the positive pole
const N_LINES = 48;
const START_R = 0.10;
const fieldLines = [];
for (let i = 0; i < N_LINES; i++) {
  const a = (i / N_LINES) * Math.PI * 2;
  fieldLines.push(traceLine(
    POLE_X + START_R * Math.cos(a),
    START_R * Math.sin(a),
    5000, 0.022
  ));
}

export function init(canvas) {
  const ctx = canvas.getContext('2d');
  let W, H, ox, oy, sc, raf;
  const startTime = performance.now() / 1000;

  function build() {
    const w = canvas.clientWidth  || 800;
    const h = canvas.clientHeight || 600;
    if (w === W && h === H) return;
    W = canvas.width  = w;
    H = canvas.height = h;
    ox = W / 2;
    oy = H / 2;
    sc = Math.min(W, H) * 0.19;
  }

  function toScreen(x, y) {
    return [ox + x * sc, oy - y * sc];
  }

  function drawArrow(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-9) return;
    const [sx, sy] = toScreen(x0, y0);
    const ux = (dx / len) * sc;
    const uy = -(dy / len) * sc;
    const aw = 5.5;
    ctx.beginPath();
    ctx.moveTo(sx - ux * aw * 0.6 - uy * aw * 0.38, sy - uy * aw * 0.6 + ux * aw * 0.38);
    ctx.lineTo(sx + ux * aw * 0.4, sy + uy * aw * 0.4);
    ctx.lineTo(sx - ux * aw * 0.6 + uy * aw * 0.38, sy - uy * aw * 0.6 - ux * aw * 0.38);
    ctx.strokeStyle = lineColor(x0, y0, 0.95);
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }

  function drawMagnet() {
    const mw = POLE_X * sc;
    const mh = 0.26 * sc;
    const dep = 0.13 * sc;

    // Top face — left (negative, blue)
    ctx.fillStyle = '#1a3aaa';
    ctx.beginPath();
    ctx.moveTo(ox - mw, oy - mh);
    ctx.lineTo(ox,       oy - mh);
    ctx.lineTo(ox - dep, oy - mh - dep);
    ctx.lineTo(ox - mw - dep, oy - mh - dep);
    ctx.closePath();
    ctx.fill();

    // Top face — right (positive, red)
    ctx.fillStyle = '#aa1a1a';
    ctx.beginPath();
    ctx.moveTo(ox,       oy - mh);
    ctx.lineTo(ox + mw,  oy - mh);
    ctx.lineTo(ox + mw - dep, oy - mh - dep);
    ctx.lineTo(ox - dep, oy - mh - dep);
    ctx.closePath();
    ctx.fill();

    // Right end cap
    ctx.fillStyle = '#cc3333';
    ctx.beginPath();
    ctx.moveTo(ox + mw,       oy - mh);
    ctx.lineTo(ox + mw,       oy + mh);
    ctx.lineTo(ox + mw - dep, oy + mh - dep);
    ctx.lineTo(ox + mw - dep, oy - mh - dep);
    ctx.closePath();
    ctx.fill();

    // Front face — left (negative, blue)
    ctx.fillStyle = '#2255dd';
    ctx.fillRect(ox - mw, oy - mh, mw, mh * 2);

    // Front face — right (positive, red)
    ctx.fillStyle = '#dd2222';
    ctx.fillRect(ox, oy - mh, mw, mh * 2);

    // Center seam
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ox, oy - mh);
    ctx.lineTo(ox, oy + mh);
    ctx.stroke();

    // Outline
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(ox - mw, oy - mh, mw * 2, mh * 2);
  }

  function draw(ts) {
    const elapsed = ts / 1000 - startTime;

    ctx.fillStyle = '#07070f';
    ctx.fillRect(0, 0, W, H);

    // Draw field lines
    for (const line of fieldLines) {
      if (line.length < 3) continue;

      ctx.lineWidth = 1.0;
      for (let i = 1; i < line.length; i++) {
        const [x0, y0] = line[i - 1];
        const [x1, y1] = line[i];
        const [sx0, sy0] = toScreen(x0, y0);
        const [sx1, sy1] = toScreen(x1, y1);
        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx1, sy1);
        ctx.strokeStyle = lineColor((x0 + x1) * 0.5, (y0 + y1) * 0.5, 0.65);
        ctx.stroke();
      }

      // Arrow ticks
      const step = Math.max(1, Math.floor(line.length / 5));
      for (let i = step; i < line.length - 1; i += step) {
        drawArrow(line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]);
      }
    }

    // Flowing particles
    const SPEED = 0.07;
    for (let li = 0; li < fieldLines.length; li++) {
      const line = fieldLines[li];
      if (line.length < 8) continue;
      const N_P = 5;
      for (let p = 0; p < N_P; p++) {
        const phase = ((elapsed * SPEED + li / fieldLines.length * 0.7 + p / N_P)) % 1;
        const idx = Math.floor(phase * (line.length - 1));
        const [x, y] = line[idx];
        const [sx, sy] = toScreen(x, y);
        const b = Math.min(1, fieldStrength(x, y) * 0.55);
        const bright = 0.5 + 0.5 * b;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = lineColor(x, y, bright);
        ctx.fill();
      }
    }

    drawMagnet();
  }

  function loop(ts) {
    draw(ts);
    raf = requestAnimationFrame(loop);
  }

  build();
  const ro = new ResizeObserver(() => build());
  ro.observe(canvas);
  draw(performance.now());
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
