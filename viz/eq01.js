// Pythagoras — a² + b² = c²
// Fractal Pythagorean tree that grows level by level.
// Warm amber at the trunk, cool indigo at the fractal tips.

const ANGLE = 35 * Math.PI / 180;
const MAX_DEPTH = 10;
const LEVEL_DURATION = 0.55;
const HOLD = 2.0;
const FADE = 1.2;

const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = t => t * t * (3 - 2 * t);

function levelRGB(depth) {
  const t = depth / (MAX_DEPTH - 1);
  return [
    Math.round(lerp(240, 80, t)),
    Math.round(lerp(180, 80, t)),
    Math.round(lerp(60, 220, t)),
  ];
}

export function init(canvas) {
  const cx = canvas.getContext('2d');
  let W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = W;
  canvas.height = H;

  let levels;
  let layerCanvases = [];

  function rebuild() {
    levels = Array.from({ length: MAX_DEPTH }, () => ({ squares: [], triangles: [] }));

    function branch(ax, ay, bx, by, depth) {
      if (depth >= MAX_DEPTH) return;
      const dx = bx - ax, dy = by - ay;
      const len = Math.sqrt(dx * dx + dy * dy);
      const px = dy, py = -dx;

      const Cx = bx + px, Cy = by + py;
      const Dx = ax + px, Dy = ay + py;
      levels[depth].squares.push([ax, ay, bx, by, Cx, Cy, Dx, Dy]);

      const dcx = Cx - Dx, dcy = Cy - Dy;
      const cosA = Math.cos(ANGLE), sinA = Math.sin(ANGLE);
      const Ex = Dx + len * cosA * (cosA * (dcx / len) + sinA * (dcy / len));
      const Ey = Dy + len * cosA * (-sinA * (dcx / len) + cosA * (dcy / len));
      levels[depth].triangles.push([Dx, Dy, Cx, Cy, Ex, Ey]);

      branch(Dx, Dy, Ex, Ey, depth + 1);
      branch(Ex, Ey, Cx, Cy, depth + 1);
    }

    const scale = Math.min(W, H) / 360;
    const baseS = 52 * scale;
    const baseY = H * 0.75;
    branch(W / 2 - baseS / 2, baseY, W / 2 + baseS / 2, baseY, 0);

    // Pre-render each depth level to an offscreen canvas
    layerCanvases = [];
    for (let d = 0; d < MAX_DEPTH; d++) {
      const oc = document.createElement('canvas');
      oc.width = W;
      oc.height = H;
      const octx = oc.getContext('2d');
      const [r, g, b] = levelRGB(d);
      const col = `rgb(${r},${g},${b})`;

      // Squares: fill + stroke
      octx.beginPath();
      for (const sq of levels[d].squares) {
        octx.moveTo(sq[0], sq[1]);
        octx.lineTo(sq[2], sq[3]);
        octx.lineTo(sq[4], sq[5]);
        octx.lineTo(sq[6], sq[7]);
        octx.closePath();
      }
      octx.fillStyle = col;
      octx.fill();
      octx.strokeStyle = col;
      octx.lineWidth = Math.max(0.3, 1.5 - d * 0.12);
      octx.stroke();

      // Triangles: stroke only
      if (levels[d].triangles.length) {
        octx.beginPath();
        for (const tri of levels[d].triangles) {
          octx.moveTo(tri[0], tri[1]);
          octx.lineTo(tri[2], tri[3]);
          octx.lineTo(tri[4], tri[5]);
          octx.closePath();
        }
        octx.strokeStyle = col;
        octx.lineWidth = Math.max(0.2, 1.0 - d * 0.1);
        octx.stroke();
      }

      layerCanvases.push(oc);
    }
  }

  rebuild();

  const startTime = performance.now();
  let raf;

  function draw(ts) {
    raf = requestAnimationFrame(draw);
    const cycle = MAX_DEPTH * LEVEL_DURATION + HOLD + FADE;
    const elapsed = ((ts - startTime) / 1000) % cycle;

    cx.clearRect(0, 0, W, H);

    for (let d = 0; d < MAX_DEPTH; d++) {
      const appearAt = d * LEVEL_DURATION;
      const fadeStart = MAX_DEPTH * LEVEL_DURATION + HOLD;

      let alpha;
      if (elapsed < appearAt) {
        alpha = 0;
      } else if (elapsed < appearAt + LEVEL_DURATION) {
        alpha = smoothstep((elapsed - appearAt) / LEVEL_DURATION);
      } else if (elapsed < fadeStart) {
        alpha = 1;
      } else {
        alpha = 1 - smoothstep((elapsed - fadeStart) / FADE);
      }
      if (alpha <= 0) continue;

      // Composite the pre-rendered layer with controlled opacity
      // This prevents any alpha accumulation between levels
      const dt = d / (MAX_DEPTH - 1);
      cx.globalAlpha = alpha * lerp(0.6, 0.25, dt);
      cx.drawImage(layerCanvases[d], 0, 0);
    }
    cx.globalAlpha = 1;
  }

  raf = requestAnimationFrame(draw);

  const ro = new ResizeObserver(() => {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = W;
    canvas.height = H;
    rebuild();
  });
  ro.observe(canvas);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
  };
}
