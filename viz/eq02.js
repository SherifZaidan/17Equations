// Logarithms — log xy = log x + log y — Napier 1610
// Galaxy spiral: r = e^(b·θ) — the same equation that shapes nautilus shells,
// hurricanes, and spiral galaxies. Equal angles always produce equal ratios.

const lerp = (a, b, t) => a + (b - a) * t;

function mkRng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 4294967296; };
}

const N_SPIRAL = 3800;
const N_BULGE  = 560;
const N        = N_SPIRAL + N_BULGE;
const b        = 0.235;       // spiral tightness (Milky Way ≈ 0.21)
const THETA_MIN = 0.25;
const THETA_MAX = 5.0 * Math.PI;
const OMEGA    = 0.042;       // rad/s rotation
const Y_SCALE  = 0.28;        // very flat: shallow viewing angle

function colorAt(tNorm) {
  if (tNorm < 0.10) return [255, 245, 215];  // warm cream — bulge
  if (tNorm < 0.28) return [205, 215, 255];  // cool white
  if (tNorm < 0.52) return [110, 175, 255];  // cornflower blue
  if (tNorm < 0.76) return [55,  200, 238];  // cyan
  return                      [165,  95, 255]; // violet outer
}

export function init(canvas) {
  const ctx = canvas.getContext('2d');
  let W, H, ox, oy, rMax, rScale, raf;

  const armArr   = new Uint8Array(N);
  const th0Arr   = new Float32Array(N);
  const r0Arr    = new Float32Array(N);
  const dthArr   = new Float32Array(N);
  const drArr    = new Float32Array(N);
  const szArr    = new Float32Array(N);
  const szBloom  = new Float32Array(N);
  const coreClr  = new Array(N);
  const bloomClr = new Array(N);

  function build() {
    W = canvas.width  = canvas.clientWidth  || 800;
    H = canvas.height = canvas.clientHeight || 600;
    ox = W / 2;
    oy = H / 2;
    rMax   = W * 0.78;
    rScale = rMax / Math.exp(b * THETA_MAX);

    const rng   = mkRng(42);
    const tRange = THETA_MAX - THETA_MIN;

    for (let i = 0; i < N_SPIRAL; i++) {
      const arm = i % 2;
      armArr[i] = arm;

      th0Arr[i] = THETA_MIN + Math.pow(rng(), 0.62) * tRange;

      const tNorm  = (th0Arr[i] - THETA_MIN) / tRange;
      const rLocal = rScale * Math.exp(b * th0Arr[i]);

      dthArr[i] = (rng() - 0.5) * (0.22 + tNorm * 0.38);
      drArr[i]  = (rng() - 0.5) * rLocal * (0.055 + tNorm * 0.13);

      const sz       = lerp(2.6, 0.85, tNorm) * (0.45 + rng() * 1.0);
      szArr[i]       = sz;
      szBloom[i]     = sz * 2.8;

      const alpha    = lerp(0.42, 0.22, tNorm) * (0.45 + rng() * 0.55);
      const [r, g, bv] = colorAt(tNorm);
      coreClr[i]  = `rgba(${r},${g},${bv},${alpha.toFixed(3)})`;
      bloomClr[i] = `rgba(${r},${g},${bv},${(alpha * 0.16).toFixed(3)})`;
    }

    for (let i = N_SPIRAL; i < N; i++) {
      armArr[i] = 2;
      const angle  = rng() * Math.PI * 2;
      const radius = Math.pow(rng(), 0.45) * rMax * 0.13;
      th0Arr[i] = angle;
      r0Arr[i]  = radius;

      const sz   = 0.8 + rng() * 2.4;
      szArr[i]   = sz;
      szBloom[i] = sz * 2.2;

      const alpha = 0.18 + rng() * 0.34;
      const tNorm = Math.min(radius / (rMax * 0.13), 1) * 0.18;
      const [r, g, bv] = colorAt(tNorm);
      coreClr[i]  = `rgba(${r},${g},${bv},${alpha.toFixed(3)})`;
      bloomClr[i] = `rgba(${r},${g},${bv},${(alpha * 0.20).toFixed(3)})`;
    }
  }

  function draw(ts) {
    raf = requestAnimationFrame(draw);
    const phi = (ts / 1000) * OMEGA;

    ctx.fillStyle = '#07070f';
    ctx.fillRect(0, 0, W, H);

    // central bulge glow — radial gradient, elliptical
    const br = rMax * 0.20;
    const bg = ctx.createRadialGradient(ox, oy, 0, ox, oy, br);
    bg.addColorStop(0,    'rgba(255, 240, 195, 0.55)');
    bg.addColorStop(0.25, 'rgba(230, 200, 255, 0.22)');
    bg.addColorStop(0.60, 'rgba(100, 140, 255, 0.07)');
    bg.addColorStop(1,    'rgba(0,0,0,0)');
    ctx.save();
    ctx.scale(1, Y_SCALE);
    ctx.translate(0, oy / Y_SCALE - oy);
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(ox, oy, br, 0, 6.2832); ctx.fill();
    ctx.restore();

    // additive blending — overlapping particles naturally bloom
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < N; i++) {
      let px, py;

      if (armArr[i] < 2) {
        const angle = th0Arr[i] + dthArr[i] + armArr[i] * Math.PI + phi;
        const r     = rScale * Math.exp(b * th0Arr[i]) + drArr[i];
        px = ox + Math.cos(angle) * r;
        py = oy + Math.sin(angle) * r * Y_SCALE;
      } else {
        const angle = th0Arr[i] + phi * 0.35;
        px = ox + Math.cos(angle) * r0Arr[i];
        py = oy + Math.sin(angle) * r0Arr[i] * Y_SCALE;
      }

      if (px < -8 || px > W + 8 || py < -8 || py > H + 8) continue;

      // bloom halo
      ctx.beginPath(); ctx.arc(px, py, szBloom[i], 0, 6.2832);
      ctx.fillStyle = bloomClr[i]; ctx.fill();

      // sharp star core
      ctx.beginPath(); ctx.arc(px, py, szArr[i], 0, 6.2832);
      ctx.fillStyle = coreClr[i]; ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';
  }

  build();
  const ro = new ResizeObserver(() => build());
  ro.observe(canvas);
  raf = requestAnimationFrame(draw);

  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
