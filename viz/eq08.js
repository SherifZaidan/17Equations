// Wave Equation — ∂²u/∂t² = c² ∂²u/∂x²
// Two traveling wave trains share an axis, building harmonic by harmonic.
// The upper (warm) travels right; the lower (cool) travels left.
// d'Alembert's solution: any wave is a sum of left- and right-movers.

const NUM_MODES = 6;
const MODE_DUR  = 1.2;
const HOLD      = 3.0;
const FADE      = 1.5;
const CYCLE     = NUM_MODES * MODE_DUR + HOLD + FADE;

const COLORS_UP = [
  [255, 100,  40],
  [255, 170,  40],
  [255, 230,  50],
  [140, 230,  60],
  [ 50, 220, 130],
  [ 40, 200, 200],
];
const COLORS_DOWN = [
  [ 50, 160, 255],
  [ 90, 100, 255],
  [160,  60, 255],
  [220,  50, 255],
  [255,  50, 180],
  [255,  80,  90],
];

const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = t => t * t * (3 - 2 * t);

function modeAlpha(elapsed, m) {
  const appearAt  = m * MODE_DUR;
  const fadeStart = NUM_MODES * MODE_DUR + HOLD;
  if (elapsed < appearAt) return 0;
  if (elapsed < appearAt + MODE_DUR) return smoothstep((elapsed - appearAt) / MODE_DUR);
  if (elapsed < fadeStart) return 1;
  return 1 - smoothstep((elapsed - fadeStart) / FADE);
}

export function init(canvas) {
  const cx = canvas.getContext('2d');
  let W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = W;
  canvas.height = H;

  const startTime = performance.now();
  let raf;

  function buildComposite(t, elapsed, dir, amp, margin) {
    const len = W - margin * 2;
    const out = new Float32Array(W);
    for (let m = 0; m < NUM_MODES; m++) {
      const alpha = modeAlpha(elapsed, m);
      if (alpha <= 0) continue;
      const n = m + 1;
      const modeAmp = amp / n * 0.8;
      for (let i = 0; i < W; i++) {
        const x = (i - margin) / len;
        out[i] += Math.sin(n * Math.PI * x - dir * n * 0.8 * t) * modeAmp * alpha;
      }
    }
    return out;
  }

  function drawWave(t, elapsed, composite, colors, dir, sign, amp, margin, cy) {
    const len = W - margin * 2;

    // Faint individual modes
    for (let m = 0; m < NUM_MODES; m++) {
      const alpha = modeAlpha(elapsed, m);
      if (alpha <= 0) continue;
      const n = m + 1;
      const modeAmp = amp / n * 0.8;
      const [r, g, b] = colors[m];
      cx.strokeStyle = `rgba(${r},${g},${b},${alpha * 0.15})`;
      cx.lineWidth = 1;
      cx.beginPath();
      for (let i = 0; i <= len; i++) {
        const x = i / len;
        const y = sign * Math.sin(n * Math.PI * x - dir * n * 0.8 * t) * modeAmp * alpha;
        if (i === 0) cx.moveTo(margin + i, cy - y);
        else         cx.lineTo(margin + i, cy - y);
      }
      cx.stroke();
    }

    // Composite — gradient along x
    const grad = cx.createLinearGradient(margin, 0, W - margin, 0);
    colors.forEach(([r, g, b], i) => {
      grad.addColorStop(i / (NUM_MODES - 1), `rgba(${r},${g},${b},0.92)`);
    });

    cx.strokeStyle = grad;
    cx.lineWidth = Math.max(1.5, W * 0.003);
    cx.shadowBlur = 14;
    cx.shadowColor = sign > 0 ? 'rgba(255,200,80,0.3)' : 'rgba(100,120,255,0.3)';
    cx.beginPath();
    for (let i = margin; i <= W - margin; i++) {
      const py = cy - composite[i];
      if (i === margin) cx.moveTo(i, py); else cx.lineTo(i, py);
    }
    cx.stroke();
    cx.shadowBlur = 0;
  }

  function draw(ts) {
    raf = requestAnimationFrame(draw);
    const elapsed = ((ts - startTime) / 1000) % CYCLE;
    const t = (ts - startTime) / 1000;

    cx.clearRect(0, 0, W, H);

    const margin = Math.round(W * 0.07);
    const cy = H / 2;
    const amp = Math.min(W, H) * 0.18;

    // Axis
    cx.strokeStyle = 'rgba(255,255,255,0.07)';
    cx.lineWidth = 1;
    cx.beginPath(); cx.moveTo(margin, cy); cx.lineTo(W - margin, cy); cx.stroke();

    // Anchor dots
    cx.fillStyle = '#444';
    cx.beginPath(); cx.arc(margin, cy, 3, 0, Math.PI * 2); cx.fill();
    cx.beginPath(); cx.arc(W - margin, cy, 3, 0, Math.PI * 2); cx.fill();

    const compUp   = buildComposite(t, elapsed, +1, amp, margin);
    const compDown = buildComposite(t, elapsed, -1, amp, margin);

    drawWave(t, elapsed, compUp,   COLORS_UP,   +1, +1, amp, margin, cy);
    drawWave(t, elapsed, compDown, COLORS_DOWN, -1, -1, amp, margin, cy);

    // Mode labels — above for up wave, below for down wave
    const len = W - margin * 2;
    for (let m = 0; m < NUM_MODES; m++) {
      const alpha = modeAlpha(elapsed, m);
      if (alpha <= 0) continue;
      const x = margin + (m + 0.5) * (len / NUM_MODES);
      const [ru, gu, bu] = COLORS_UP[m];
      const [rd, gd, bd] = COLORS_DOWN[m];
      cx.font = `${Math.round(W * 0.012)}px monospace`;
      cx.textAlign = 'center';
      cx.fillStyle = `rgba(${ru},${gu},${bu},${alpha * 0.6})`;
      cx.fillText(`n=${m + 1}`, x, cy - amp * 1.18);
      cx.fillStyle = `rgba(${rd},${gd},${bd},${alpha * 0.6})`;
      cx.fillText(`n=${m + 1}`, x, cy + amp * 1.22);
    }
  }

  raf = requestAnimationFrame(draw);

  const ro = new ResizeObserver(() => {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = W;
    canvas.height = H;
  });
  ro.observe(canvas);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
  };
}
