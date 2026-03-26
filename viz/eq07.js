// Normal Distribution — Φ(x) = 1/√2πσ · e^−(x−μ)²/2σ² — Gauss 1810
// 3D Gaussian surface: rotating mesh with height-gradient coloring

const GRID = 54;
const RANGE = 3.0;
const STEP = (2 * RANGE) / GRID;

function gaussian(x, y, sigma) {
  return Math.exp(-(x * x + y * y) / (2 * sigma * sigma));
}

function rotY(v, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]];
}
function rotX(v, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [v[0], c * v[1] - s * v[2], s * v[1] + c * v[2]];
}

function heightColor(t) {
  // dark navy → deep indigo → electric blue → cyan → icy white
  const stops = [
    [4,   4,  18],
    [14,   8,  60],
    [10,  40, 140],
    [ 0, 140, 200],
    [ 0, 220, 240],
    [200, 245, 255],
  ];
  const scaled = t * (stops.length - 1);
  const i = Math.min(Math.floor(scaled), stops.length - 2);
  const f = scaled - i;
  const a = stops[i], b = stops[i + 1];
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
  ];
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
    oy = H * 0.60;
    sc = Math.min(W, H) * 0.36;
  }

  function project([x, y, z]) {
    const fov = 6.0, pz = fov + z;
    if (pz < 0.05) return null;
    return [ox + x * sc * fov / pz, oy - y * sc * fov / pz];
  }

  function draw(ts) {
    const t = ts / 1000 - startTime;

    ctx.fillStyle = '#07070f';
    ctx.fillRect(0, 0, W, H);

    const ry   = t * 0.28;
    const rx   = -0.68 + Math.sin(t * 0.11) * 0.04;
    const sigma = 0.85 + Math.sin(t * 0.38) * 0.28;
    const amp   = 1.6;

    // Build rotated vertex grid
    const verts = [];
    for (let j = 0; j <= GRID; j++) {
      verts[j] = [];
      for (let i = 0; i <= GRID; i++) {
        const wx = -RANGE + i * STEP;
        const wz = -RANGE + j * STEP;
        const wy = gaussian(wx, wz, sigma) * amp - 0.15;
        const rv = rotX(rotY([wx, wy, wz], ry), rx);
        const p  = project(rv);
        const rawH = Math.max(0, wy + 0.15) / amp;
        verts[j][i] = { rv, p, h: rawH };
      }
    }

    // Build quads with depth + normal
    const quads = [];
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const v00 = verts[j][i];
        const v10 = verts[j][i + 1];
        const v11 = verts[j + 1][i + 1];
        const v01 = verts[j + 1][i];

        if (!v00.p || !v10.p || !v11.p || !v01.p) continue;

        const depth = (v00.rv[2] + v10.rv[2] + v11.rv[2] + v01.rv[2]) * 0.25;
        const hAvg  = (v00.h + v10.h + v11.h + v01.h) * 0.25;

        // Face normal via cross product of diagonals
        const dx = [v10.rv[0]-v01.rv[0], v10.rv[1]-v01.rv[1], v10.rv[2]-v01.rv[2]];
        const dy = [v11.rv[0]-v00.rv[0], v11.rv[1]-v00.rv[1], v11.rv[2]-v00.rv[2]];
        const nx = dy[1]*dx[2] - dy[2]*dx[1];
        const ny = dy[2]*dx[0] - dy[0]*dx[2];
        const nz = dy[0]*dx[1] - dy[1]*dx[0];
        const nl = Math.sqrt(nx*nx + ny*ny + nz*nz) || 1;

        const diffuse = Math.max(0, -nz / nl * 0.5 + ny / nl * 0.5);
        const bright  = 0.15 + 0.85 * diffuse;

        quads.push({ v00, v10, v11, v01, depth, hAvg, bright });
      }
    }

    quads.sort((a, b) => b.depth - a.depth);

    for (const { v00, v10, v11, v01, hAvg, bright } of quads) {
      const [r, g, b] = heightColor(hAvg);
      const rf = Math.min(255, Math.round(r * bright));
      const gf = Math.min(255, Math.round(g * bright));
      const bf = Math.min(255, Math.round(b * bright));

      ctx.beginPath();
      ctx.moveTo(v00.p[0], v00.p[1]);
      ctx.lineTo(v10.p[0], v10.p[1]);
      ctx.lineTo(v11.p[0], v11.p[1]);
      ctx.lineTo(v01.p[0], v01.p[1]);
      ctx.closePath();
      ctx.fillStyle = `rgb(${rf},${gf},${bf})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(0,0,0,0.35)`;
      ctx.lineWidth = 0.4;
      ctx.stroke();
    }
  }

  function loop(ts) { draw(ts); raf = requestAnimationFrame(loop); }

  build();
  const ro = new ResizeObserver(() => build());
  ro.observe(canvas);
  draw(performance.now());
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
