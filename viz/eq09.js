const {sin, cos, PI, min, max} = Math;

const N = 8;
const FREQS  = [1, 2, 3, 4, 5, 6, 7, 8];
const AMPS   = [1.10, 1.42, 1.18, 1.34, 1.06, 0.90, 0.78, 0.66];
const SPEEDS = [0.28, 0.40, 0.35, 0.48, 0.38, 0.55, 0.43, 0.30];

const RY  = 0.28;
const RX  = -0.24;
const FOV = 7.0;
const Z_GAP    = 0.62;
const X_RANGE  = 10.4;
const Z_CENTER = (N - 1) * Z_GAP * 0.5;
const cosRY = cos(RY), sinRY = sin(RY);
const cosRX = cos(RX), sinRX = sin(RX);

export function init(canvas) {
  const ctx = canvas.getContext('2d');
  let W, H, sc, ox, oy, raf;
  const t0 = performance.now() / 1000;

  function build() {
    W = canvas.width = canvas.clientWidth || 800;
    H = canvas.height = canvas.clientHeight || 600;
    ox = W * 0.50;
    oy = H * 0.52;
    sc = min(W, H) * 0.88;
  }

  function project(wx, wy, wz) {
    const cx = wx, cy = wy, cz = wz - Z_CENTER;
    const x1 = cx * cosRY + cz * sinRY;
    const z1 = -cx * sinRY + cz * cosRY;
    const y2 = cy * cosRX - z1 * sinRX;
    const z2 = cy * sinRX + z1 * cosRX;
    const d  = FOV + z2;
    return [ox + x1 * sc / d, oy - y2 * sc / d];
  }

  function drawWave(k, t) {
    const freq  = FREQS[k];
    const amp   = AMPS[k];
    const phase = t * SPEEDS[k] * PI * 2;
    const hue   = (k / N) * 360;
    const wz    = k * Z_GAP;
    const STEPS = 220;

    const wpts = [];
    const bpts = [];
    for (let i = 0; i <= STEPS; i++) {
      const frac = i / STEPS;
      const wx = (frac - 0.5) * X_RANGE;
      const wy = amp * sin(frac * freq * PI * 2 - phase);
      wpts.push(project(wx, wy, wz));
      bpts.push(project(wx, 0, wz));
    }

    const midX  = bpts[Math.floor(STEPS / 2)][0];
    const peakY = wpts.reduce((m, [, y]) => min(m, y), Infinity);
    const baseY = bpts.reduce((m, [, y]) => max(m, y), -Infinity);

    // Translucent fill with additive blending
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.moveTo(bpts[0][0], bpts[0][1]);
    wpts.forEach(([x, y]) => ctx.lineTo(x, y));
    for (let i = STEPS; i >= 0; i--) ctx.lineTo(bpts[i][0], bpts[i][1]);
    ctx.closePath();

    const grad = ctx.createLinearGradient(midX, peakY, midX, baseY);
    grad.addColorStop(0,    `hsla(${hue},100%,55%,0.28)`);
    grad.addColorStop(0.4,  `hsla(${hue},100%,40%,0.08)`);
    grad.addColorStop(0.6,  `hsla(${hue},100%,40%,0.08)`);
    grad.addColorStop(1,    `hsla(${hue},100%,55%,0.22)`);
    ctx.fillStyle = grad;
    ctx.fill();

    // Glow edge — wide soft halo then sharp bright line
    ctx.beginPath();
    wpts.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
    ctx.strokeStyle = `hsla(${hue},100%,65%,0.18)`;
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.strokeStyle = `hsla(${hue},100%,90%,0.85)`;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.globalCompositeOperation = 'source-over';

    // Baseline separator
    ctx.beginPath();
    bpts.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
    ctx.strokeStyle = `hsla(${hue},80%,55%,0.14)`;
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Floor stems (thin glowing ticks along baseline)
    const STEMS = 44;
    for (let i = 0; i <= STEMS; i++) {
      const frac = i / STEMS;
      const wx = (frac - 0.5) * X_RANGE;
      const wy = amp * sin(frac * freq * PI * 2 - phase);
      const stemH = max(0, wy) * 0.28;
      if (stemH < 0.005) continue;
      const [bx, by] = project(wx, 0, wz);
      const [tx, ty] = project(wx, stemH, wz);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(tx, ty);
      ctx.strokeStyle = `hsla(${hue},100%,70%,0.22)`;
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }

    // Dots at peaks / troughs
    for (let i = 2; i < STEPS - 2; i++) {
      const [wx2, wy2] = wpts[i];
      const [bx2, by2] = bpts[i];
      const isPeak = wy2 < wpts[i-1][1] && wy2 < wpts[i+1][1];
      const isTrough = wy2 > wpts[i-1][1] && wy2 > wpts[i+1][1];
      if ((isPeak || isTrough) && Math.abs(by2 - wy2) > H * 0.04) {
        ctx.beginPath();
        ctx.arc(wx2, wy2, 1.8, 0, PI * 2);
        ctx.fillStyle = `hsla(${hue},100%,96%,0.88)`;
        ctx.fill();
      }
    }
  }

  function draw(ts) {
    const t = ts / 1000 - t0;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);

    for (let k = N - 1; k >= 0; k--) drawWave(k, t);

    raf = requestAnimationFrame(draw);
  }

  build();
  const ro = new ResizeObserver(build);
  ro.observe(canvas);
  raf = requestAnimationFrame(draw);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
