// Second Law of Thermodynamics — dS ≥ 0 — Boltzmann 1874
// Two particle clouds mix irreversibly. Time marker reaches the right end
// when fully mixed, then reverses — showing what dS < 0 would require.

const lerp       = (a, b, t) => a + (b - a) * t;
const smoothstep = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const clamp      = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
const bq         = (u, p0, p1, p2) => { const v = 1 - u; return v*v*p0 + 2*v*u*p1 + u*u*p2; };

function mkRng(seed) {
  let s = seed | 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; };
}

const N     = 110;  // particles per cloud
const T_MIX   = 4.2;
const T_HOLD  = 5.2;
const T_UNMIX = 9.4;
const CYCLE   = 10.0;

export function init(canvas) {
  const cx = canvas.getContext('2d');
  let W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = W; canvas.height = H;

  // Build particle layout (deterministic)
  const rng = mkRng(42);
  const csx = [], csy = [], mxx = [], mxy = [], cpx = [], cpy = [], delay = [], sz = [];

  function buildParticles() {
    csx.length = csy.length = mxx.length = mxy.length = 0;
    cpx.length = cpy.length = delay.length = sz.length = 0;
    const fieldH = Math.round(H * 0.68);
    const rng2 = mkRng(42);

    for (let i = 0; i < N * 2; i++) {
      const isRed = i < N;
      const angle = rng2() * Math.PI * 2;
      const r = Math.sqrt(rng2()) * W * 0.088;
      csx.push((isRed ? W * 0.22 : W * 0.78) + Math.cos(angle) * r * 0.9);
      csy.push(fieldH * 0.46 + Math.sin(angle) * r * 0.82);

      mxx.push(W * 0.12 + rng2() * W * 0.76);
      mxy.push(fieldH * 0.08 + rng2() * fieldH * 0.88);

      const midX = (csx[i] + mxx[i]) / 2;
      const midY = (csy[i] + mxy[i]) / 2;
      const dx = mxx[i] - csx[i], dy = mxy[i] - csy[i];
      const len = Math.sqrt(dx*dx + dy*dy) || 1;
      const perp = (rng2() - 0.5) * W * 0.17;
      cpx.push(midX + (-dy / len) * perp);
      cpy.push(midY + ( dx / len) * perp);

      delay.push(rng2() * 0.35);
      sz.push(W * 0.005 + rng2() * W * 0.0027);
    }
  }
  buildParticles();

  let animStart = null;
  let raf;

  function draw(ts) {
    raf = requestAnimationFrame(draw);
    if (!animStart) animStart = ts;
    const t = ((ts - animStart) / 1000) % CYCLE;

    const fieldH = Math.round(H * 0.68);
    const isReversing = t > T_HOLD && t <= T_UNMIX;

    cx.fillStyle = '#07070f';
    cx.fillRect(0, 0, W, H);

    // Subtle reddish vignette during reversal
    if (isReversing) {
      const pulse = 0.07 + 0.03 * Math.sin(ts * 0.004);
      const vg = cx.createRadialGradient(W/2, fieldH/2, fieldH*0.15, W/2, fieldH/2, fieldH*0.85);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(150,15,15,${pulse})`);
      cx.fillStyle = vg;
      cx.fillRect(0, 0, W, fieldH);
    }

    // Particles
    for (let i = 0; i < N * 2; i++) {
      const isRed = i < N;
      const tStart  = delay[i] * 0.5;
      const tStartR = T_HOLD + delay[i] * 0.5;
      let px, py;

      if (t <= T_MIX) {
        const u = smoothstep(clamp((t - tStart) / (T_MIX - tStart), 0, 1));
        px = bq(u, csx[i], cpx[i], mxx[i]);
        py = bq(u, csy[i], cpy[i], mxy[i]);
      } else if (t <= T_HOLD) {
        px = mxx[i]; py = mxy[i];
      } else if (t <= T_UNMIX) {
        const u = 1 - smoothstep(clamp((t - tStartR) / (T_UNMIX - tStartR), 0, 1));
        px = bq(u, csx[i], cpx[i], mxx[i]);
        py = bq(u, csy[i], cpy[i], mxy[i]);
      } else {
        px = csx[i]; py = csy[i];
      }

      // Gentle oscillation always present
      const jt = ts * 0.00075 + i * 0.44;
      px += Math.sin(jt * 1.05 + i) * 1.8;
      py += Math.cos(jt * 1.48 + i * 0.6) * 1.8;

      cx.beginPath();
      cx.arc(px, py, sz[i], 0, Math.PI * 2);
      if (isRed) {
        cx.fillStyle = isReversing ? 'rgba(255,65,45,0.82)' : 'rgba(255,105,70,0.82)';
      } else {
        cx.fillStyle = isReversing ? 'rgba(50,100,255,0.82)' : 'rgba(70,150,255,0.82)';
      }
      cx.fill();
    }

    // ── Time axis ─────────────────────────────────────────────────────────
    const axY   = Math.round(H * 0.76);
    const axL   = W * 0.08;
    const axR   = W * 0.92;
    const axLen = axR - axL;

    cx.strokeStyle = 'rgba(255,255,255,0.1)';
    cx.lineWidth = 1;
    cx.beginPath(); cx.moveTo(axL, axY); cx.lineTo(axR, axY); cx.stroke();

    for (let k = 0; k <= 10; k++) {
      const tx = axL + (k / 10) * axLen;
      cx.strokeStyle = 'rgba(255,255,255,0.07)';
      cx.beginPath(); cx.moveTo(tx, axY - 4); cx.lineTo(tx, axY + 4); cx.stroke();
    }

    // Marker: 0→1 during mix, holds at 1, 1→0 during unmix
    let mFrac;
    if (t <= T_MIX) {
      mFrac = smoothstep(t / T_MIX);
    } else if (t <= T_HOLD) {
      mFrac = 1.0;
    } else if (t <= T_UNMIX) {
      mFrac = 1 - smoothstep((t - T_HOLD) / (T_UNMIX - T_HOLD));
    } else {
      mFrac = 0;
    }

    const mX = axL + mFrac * axLen;
    const arrowDir = isReversing ? -1 : 1;
    const mColor = isReversing ? 'rgba(255,75,75,0.95)' : 'rgba(255,255,255,0.9)';

    cx.strokeStyle = mColor; cx.lineWidth = 2.5;
    cx.beginPath(); cx.moveTo(mX, axY - 13); cx.lineTo(mX, axY + 13); cx.stroke();

    cx.fillStyle = mColor;
    cx.beginPath();
    cx.moveTo(mX + arrowDir * 15, axY);
    cx.lineTo(mX + arrowDir *  5, axY - 6);
    cx.lineTo(mX + arrowDir *  5, axY + 6);
    cx.closePath();
    cx.fill();

    cx.font = `${Math.round(W * 0.0126)}px monospace`;
    cx.fillStyle = 'rgba(255,255,255,0.25)';
    cx.textAlign = 'left';  cx.fillText('t = 0', axL, axY + 16);
    cx.textAlign = 'right'; cx.fillText('t →',   axR, axY + 16);

    cx.textAlign = 'center';
    cx.font = `${Math.round(W * 0.0126)}px monospace`;
    if (isReversing) {
      const pulse = 0.5 + 0.28 * Math.sin(ts * 0.005);
      cx.fillStyle = `rgba(255,75,75,${pulse})`;
      cx.fillText('← time reversed · dS < 0 · physically impossible', W / 2, axY - 14);
    } else if (t > 0.1 && t <= T_HOLD) {
      cx.fillStyle = 'rgba(130,235,130,0.48)';
      cx.fillText('entropy increasing · dS > 0', W / 2, axY - 14);
    }
    cx.textAlign = 'left';
  }

  raf = requestAnimationFrame(draw);

  const ro = new ResizeObserver(() => {
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W; canvas.height = H;
    buildParticles();
  });
  ro.observe(canvas);

  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
