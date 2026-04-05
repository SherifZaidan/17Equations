// Newton's Law of Gravitation — F = G·M₁M₂/r²
// Warped spacetime mesh: gravitational wells + outward wave ripples, perspective camera

const GRID  = 44;
const RANGE = 2.6;
const STEP  = RANGE * 2 / (GRID - 1);
const m1 = 5.0, m2 = 1.0;
const T   = 10;
const OMG = 2 * Math.PI / T;
const WELL    = 0.32;
const WAVE_A  = 0.11;
const WAVE_K  = 2.0;

const lerp = (a, b, t) => a + (b - a) * t;

// Color: z=0 (surface) → visible indigo; deep wells → hot white/amber
function zColor(z) {
  // t=1 at surface (z=0), t=0 at deep well (z=-2.5)
  const t = Math.max(0, Math.min(1, 1 - (-z) / 2.5));
  let r, g, b;
  if (t > 0.88) {
    // Surface: dark indigo (visible against #06060e background)
    const u = (t - 0.88) / 0.12;
    r = Math.round(lerp(18, 28, u)); g = Math.round(lerp(12, 18, u)); b = Math.round(lerp(60, 90, u));
  } else if (t > 0.65) {
    const u = (t - 0.65) / 0.23;
    r = Math.round(lerp(40, 18, u)); g = Math.round(lerp(15, 12, u)); b = Math.round(lerp(160, 60, u));
  } else if (t > 0.40) {
    const u = (t - 0.40) / 0.25;
    r = Math.round(lerp(120, 40, u)); g = Math.round(lerp(30, 15, u)); b = Math.round(lerp(200, 160, u));
  } else if (t > 0.18) {
    const u = (t - 0.18) / 0.22;
    r = Math.round(lerp(240, 120, u)); g = Math.round(lerp(100, 30, u)); b = Math.round(lerp(180, 200, u));
  } else {
    // Very deep: hot white core
    const u = t / 0.18;
    r = 255; g = Math.round(lerp(255, 240, u)); b = Math.round(lerp(255, 180, u));
  }
  return [r, g, b];
}

export function init(canvas) {
  const ctx = canvas.getContext('2d');
  let W, H, ox, oy, sc, raf;
  const t0 = performance.now() / 1000;

  function build() {
    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 600;
    if (w === W && h === H) return;
    W = canvas.width  = w;
    H = canvas.height = h;
    ox = W * 0.50;
    oy = H * 0.52;
    sc = Math.min(W, H) * 0.44;
  }

  // Fixed elevation, slow azimuth drift
  const RX = 0.52;

  function project(x, y, z, ry) {
    const x1 =  x * Math.cos(ry) + z * Math.sin(ry);
    const z1 = -x * Math.sin(ry) + z * Math.cos(ry);
    const y2 =  y * Math.cos(RX) - z1 * Math.sin(RX);
    const z2 =  y * Math.sin(RX) + z1 * Math.cos(RX);
    const fov = 5.8;
    const d = fov + z2;
    return { px: ox + x1 * sc / d, py: oy - y2 * sc / d, depth: z2 };
  }

  function draw(ts) {
    const t  = ts / 1000 - t0;
    const ag = t * OMG;
    const ry = Math.PI * 0.22 + t * 0.07;

    const SEP = RANGE * 0.46;
    const r1w = SEP * m2 / (m1 + m2);
    const r2w = SEP * m1 / (m1 + m2);
    const bx1 =  r1w * Math.cos(ag), by1 =  r1w * Math.sin(ag);
    const bx2 = -r2w * Math.cos(ag), by2 = -r2w * Math.sin(ag);

    ctx.fillStyle = '#06060e';
    ctx.fillRect(0, 0, W, H);

    // ── Build vertex grid ────────────────────────────────────────────────
    const verts = new Array(GRID * GRID);
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const wx = -RANGE + i * STEP;
        const wy = -RANGE + j * STEP;

        const d1 = Math.sqrt((wx - bx1) ** 2 + (wy - by1) ** 2);
        const d2 = Math.sqrt((wx - bx2) ** 2 + (wy - by2) ** 2);
        const wz = -(m1 / (d1 + 0.20) + m2 / (d2 + 0.12)) * WELL;

        // GW ripple from CoM: propagates at 2ω
        const rCom = Math.sqrt(wx * wx + wy * wy) + 0.001;
        const wave  = WAVE_A * Math.sin(rCom * WAVE_K - 2 * ag) / (rCom * 0.7 + 0.6);

        const totalZ = wz + wave;
        const p = project(wx, wy, totalZ, ry);
        verts[j * GRID + i] = { px: p.px, py: p.py, depth: p.depth, z: totalZ };
      }
    }

    // ── Depth-sorted filled quads ────────────────────────────────────────
    const quads = [];
    for (let j = 0; j < GRID - 1; j++) {
      for (let i = 0; i < GRID - 1; i++) {
        const a = verts[ j      * GRID + i    ];
        const b = verts[ j      * GRID + i + 1];
        const c = verts[(j + 1) * GRID + i + 1];
        const d = verts[(j + 1) * GRID + i    ];
        quads.push({
          a, b, c, d,
          z:     (a.z     + b.z     + c.z     + d.z    ) * 0.25,
          depth: (a.depth + b.depth + c.depth + d.depth) * 0.25,
        });
      }
    }
    quads.sort((a, b) => b.depth - a.depth);

    for (const q of quads) {
      const [r, g, b] = zColor(q.z);
      ctx.beginPath();
      ctx.moveTo(q.a.px, q.a.py);
      ctx.lineTo(q.b.px, q.b.py);
      ctx.lineTo(q.c.px, q.c.py);
      ctx.lineTo(q.d.px, q.d.py);
      ctx.closePath();
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fill();
    }

    // ── Glowing mesh lines (additive) ────────────────────────────────────
    ctx.globalCompositeOperation = 'lighter';

    // Horizontal
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID - 1; i++) {
        const v0 = verts[j * GRID + i];
        const v1 = verts[j * GRID + i + 1];
        const z  = (v0.z + v1.z) * 0.5;
        const br = Math.max(0, Math.min(1, (-z + 0.15) / 2.5));
        if (br < 0.04) continue;
        ctx.beginPath(); ctx.moveTo(v0.px, v0.py); ctx.lineTo(v1.px, v1.py);
        ctx.strokeStyle = `rgba(${Math.round(lerp(15,140,br))},${Math.round(lerp(20,100,br))},${Math.round(lerp(60,255,br))},${lerp(0.05,0.50,br)})`;
        ctx.lineWidth = lerp(0.25, 1.6, br);
        ctx.stroke();
      }
    }
    // Vertical
    for (let i = 0; i < GRID; i++) {
      for (let j = 0; j < GRID - 1; j++) {
        const v0 = verts[ j      * GRID + i];
        const v1 = verts[(j + 1) * GRID + i];
        const z  = (v0.z + v1.z) * 0.5;
        const br = Math.max(0, Math.min(1, (-z + 0.15) / 2.5));
        if (br < 0.04) continue;
        ctx.beginPath(); ctx.moveTo(v0.px, v0.py); ctx.lineTo(v1.px, v1.py);
        ctx.strokeStyle = `rgba(${Math.round(lerp(15,140,br))},${Math.round(lerp(20,100,br))},${Math.round(lerp(60,255,br))},${lerp(0.05,0.50,br)})`;
        ctx.lineWidth = lerp(0.25, 1.6, br);
        ctx.stroke();
      }
    }

    ctx.globalCompositeOperation = 'source-over';

    // ── Bodies: hover above their wells ──────────────────────────────────
    const hoverZ = 0.18;
    const pb1 = project(bx1, by1, hoverZ, ry);
    const pb2 = project(bx2, by2, hoverZ, ry);

    for (const [pb, rad, gr, gg, gb] of [
      [pb1, 11, 255, 140, 20],
      [pb2,  5,  50, 130, 255],
    ]) {
      for (const [size, alpha] of [[rad * 6, 0.12], [rad * 3, 0.28]]) {
        const g = ctx.createRadialGradient(pb.px, pb.py, 0, pb.px, pb.py, size);
        g.addColorStop(0, `rgba(${gr},${gg},${gb},${alpha})`);
        g.addColorStop(1, `rgba(${gr},${gg},${gb},0)`);
        ctx.beginPath(); ctx.arc(pb.px, pb.py, size, 0, Math.PI * 2);
        ctx.fillStyle = g; ctx.fill();
      }
      ctx.beginPath(); ctx.arc(pb.px, pb.py, rad, 0, Math.PI * 2);
      ctx.fillStyle = `rgb(${gr},${gg},${gb})`; ctx.fill();
    }
  }

  function loop(ts) { draw(ts); raf = requestAnimationFrame(loop); }

  const ro = new ResizeObserver(() => build());
  ro.observe(canvas);
  build();
  draw(performance.now());
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
