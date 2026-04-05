const {cos, sin, PI} = Math;
const SIGMA = 10, RHO = 28, BETA = 8 / 3, DT = 0.005;
const N = 26;
const FADE = 0.014;
const SPF = 10;

export function init(canvas) {
  const ctx = canvas.getContext('2d');
  let W, H, ox, oy, sc, raf;
  let rotY = 0;
  const RX = 1.42;

  const trajs = Array.from({length: N}, (_, i) => {
    const a = (i / N) * PI * 2;
    const lobe = i < N / 2 ? 1 : -1;
    return {
      x: lobe * 8.5 + cos(a) * 2.5,
      y: lobe * 8.5 + sin(a) * 2.5,
      z: 27 + (i % 5),
      hue: (i / N) * 360
    };
  });

  function build() {
    W = canvas.width = canvas.clientWidth || 800;
    H = canvas.height = canvas.clientHeight || 600;
    ox = W * 0.50;
    oy = H * 0.54;
    sc = Math.min(W, H) / 58;
  }

  function lorenzStep(t) {
    const dx = SIGMA * (t.y - t.x);
    const dy = t.x * (RHO - t.z) - t.y;
    const dz = t.x * t.y - BETA * t.z;
    t.x += dx * DT;
    t.y += dy * DT;
    t.z += dz * DT;
  }

  function project(x, y, z) {
    const cz = z - 25;
    const x1 = x * cos(rotY) + cz * sin(rotY);
    const z1 = -x * sin(rotY) + cz * cos(rotY);
    const y2 = y * cos(RX) - z1 * sin(RX);
    const z2 = y * sin(RX) + z1 * cos(RX);
    const fov = 8;
    const d = fov + z2 * 0.05;
    return [ox + x1 * sc * fov / d, oy - y2 * sc * fov / d];
  }

  build();

  for (let i = 0; i < 500; i++) trajs.forEach(lorenzStep);

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  function draw() {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(0,0,0,${FADE})`;
    ctx.fillRect(0, 0, W, H);

    ctx.globalCompositeOperation = 'lighter';
    for (const t of trajs) {
      ctx.beginPath();
      const [px0, py0] = project(t.x, t.y, t.z);
      ctx.moveTo(px0, py0);
      for (let s = 0; s < SPF; s++) {
        lorenzStep(t);
        const [px, py] = project(t.x, t.y, t.z);
        ctx.lineTo(px, py);
      }
      ctx.strokeStyle = `hsl(${t.hue},100%,36%)`;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    rotY += 0.003;
    raf = requestAnimationFrame(draw);
  }

  const ro = new ResizeObserver(build);
  ro.observe(canvas);
  raf = requestAnimationFrame(draw);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
