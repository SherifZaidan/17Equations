// Calculus — df/dt = lim[f(t+h)−f(t)]/h — Newton 1668
// Undulating surface with 30+ local extrema, continuously morphing

function surf(x, z, t) {
  return (
    0.56 * Math.sin(3.0*x + t*0.27) * Math.sin(2.8*z + t*0.21) +
    0.34 * Math.cos(2.3*x - t*0.19) * Math.cos(3.4*z + t*0.25) +
    0.27 * Math.sin(4.0*x + t*0.33) * Math.cos(2.6*z - t*0.22) +
    0.18 * Math.cos(3.7*x - t*0.24) * Math.sin(4.2*z + t*0.18)
  );
}

const GRID = 62;
const RANGE = 3.0;
const DX = RANGE * 2 / GRID;

function hColor(v) {
  const t = (v + 1) * 0.5;
  let r, g, b;
  if (t < 0.18) {
    const u = t / 0.18;
    r = 8; g = Math.round(8 + 72*u); b = Math.round(80 + 140*u);
  } else if (t < 0.38) {
    const u = (t-0.18)/0.20;
    r = 0; g = Math.round(80 + 120*u); b = 220;
  } else if (t < 0.50) {
    const u = (t-0.38)/0.12;
    r = Math.round(180*u); g = Math.round(200 + 40*u); b = Math.round(220 + 35*u);
  } else if (t < 0.62) {
    const u = (t-0.50)/0.12;
    r = Math.round(180 + 75*u); g = Math.round(240 - 20*u); b = Math.round(255 - 155*u);
  } else if (t < 0.82) {
    const u = (t-0.62)/0.20;
    r = 255; g = Math.round(220 - 80*u); b = Math.round(100 - 100*u);
  } else {
    const u = (t-0.82)/0.18;
    r = 255; g = Math.round(140 - 100*u); b = 0;
  }
  return [r, g, b];
}

export function init(canvas) {
  const ctx = canvas.getContext('2d');
  let W, H, ox, oy, sc, raf;
  const startTime = performance.now() / 1000;

  function build() {
    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 600;
    if (w === W && h === H) return;
    W = canvas.width = w; H = canvas.height = h;
    ox = W / 2; oy = H * 0.74; sc = Math.min(W, H) * 0.165;
  }

  function project(x, y, z, ry, rx) {
    const x1 = x*Math.cos(ry) + z*Math.sin(ry);
    const z1 = -x*Math.sin(ry) + z*Math.cos(ry);
    const y2 = y*Math.cos(rx) - z1*Math.sin(rx);
    const z2 = y*Math.sin(rx) + z1*Math.cos(rx);
    const fov = 5.5;
    const s = fov / (fov + z2 + 0.01);
    return [ox - x1*sc*s, oy + y2*sc*s, z2];
  }

  function draw(ts) {
    const t = ts / 1000 - startTime;
    const ry = t * 0.19 + 0.5;
    const rx = -0.22 + Math.sin(t * 0.11) * 0.04;

    ctx.fillStyle = '#07070f';
    ctx.fillRect(0, 0, W, H);

    const NV = GRID + 1;
    const verts = [];
    for (let j = 0; j < NV; j++) {
      const row = [];
      for (let i = 0; i < NV; i++) {
        const wx = -RANGE + i * DX;
        const wz = -RANGE + j * DX;
        const wy = surf(wx, wz, t);
        const [px, py, pz] = project(wx, wy, wz, ry, rx);
        row.push({px, py, pz, wy});
      }
      verts.push(row);
    }

    const quads = [];
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const v00 = verts[j][i], v10 = verts[j][i+1];
        const v01 = verts[j+1][i], v11 = verts[j+1][i+1];
        const depth = (v00.pz + v10.pz + v11.pz + v01.pz) * 0.25;
        const yAvg = (v00.wy + v10.wy + v11.wy + v01.wy) * 0.25;
        quads.push({v00, v10, v11, v01, depth, yAvg,
          dhdx: v10.wy - v00.wy, dhdz: v01.wy - v00.wy});
      }
    }

    quads.sort((a, b) => b.depth - a.depth);

    // Light from upper-right-front (world space)
    const lx = 0.35, ly = 1.0, lz = 0.25;
    const ll = 1 / Math.sqrt(lx*lx + ly*ly + lz*lz);

    for (const q of quads) {
      const {v00, v10, v11, v01} = q;

      // Height-field normal: N = (-dh/dx, DX, -dh/dz)
      const nx = -q.dhdx, ny = DX, nz = -q.dhdz;
      const nLen = 1 / Math.sqrt(nx*nx + ny*ny + nz*nz);
      const diffuse = (nx*lx + ny*ly + nz*lz) * nLen * ll;
      const light = 0.40 + 0.60 * Math.max(0, diffuse);

      const yNorm = Math.max(-1, Math.min(1, q.yAvg / 1.30));
      const [r, g, b] = hColor(yNorm);

      ctx.beginPath();
      ctx.moveTo(v00.px, v00.py);
      ctx.lineTo(v10.px, v10.py);
      ctx.lineTo(v11.px, v11.py);
      ctx.lineTo(v01.px, v01.py);
      ctx.closePath();
      ctx.fillStyle = `rgb(${Math.round(r*light)},${Math.round(g*light)},${Math.round(b*light)})`;
      ctx.fill();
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
