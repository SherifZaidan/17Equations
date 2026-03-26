// Navier-Stokes — GPU fluid simulation
// Incompressible 2D Euler fluid: advection → vorticity confinement →
// divergence → pressure (Jacobi) → gradient subtraction → dye advection
import * as THREE from 'three';

const SIM_RES = 128;
const DYE_RES = 512;
const PRESSURE_ITERS = 25;
const CURL_STRENGTH = 28;
const VEL_DISSIPATION = 0.985;
const DYE_DISSIPATION = 0.982;
const SPLAT_RADIUS = 0.003;

// ── Shaders ───────────────────────────────────────────────────────────────

const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const ADVECT = /* glsl */`
precision highp float; precision highp sampler2D;
varying vec2 vUv;
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform float uDt;
uniform float uDissipation;
void main() {
  vec2 vel = texture2D(uVelocity, vUv).xy;
  vec2 pos = vUv - uDt * vel;
  gl_FragColor = uDissipation * texture2D(uSource, pos);
}`;

const DIVERGENCE = /* glsl */`
precision highp float; precision highp sampler2D;
varying vec2 vUv;
uniform sampler2D uVelocity;
uniform vec2 uTexelSize;
void main() {
  float L = texture2D(uVelocity, vUv - vec2(uTexelSize.x, 0.0)).x;
  float R = texture2D(uVelocity, vUv + vec2(uTexelSize.x, 0.0)).x;
  float B = texture2D(uVelocity, vUv - vec2(0.0, uTexelSize.y)).y;
  float T = texture2D(uVelocity, vUv + vec2(0.0, uTexelSize.y)).y;
  gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`;

const PRESSURE = /* glsl */`
precision highp float; precision highp sampler2D;
varying vec2 vUv;
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
uniform vec2 uTexelSize;
void main() {
  float L = texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)).x;
  float R = texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)).x;
  float B = texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)).x;
  float T = texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)).x;
  float d = texture2D(uDivergence, vUv).x;
  gl_FragColor = vec4((L + R + T + B - d) * 0.25, 0.0, 0.0, 1.0);
}`;

const GRADIENT_SUBTRACT = /* glsl */`
precision highp float; precision highp sampler2D;
varying vec2 vUv;
uniform sampler2D uPressure;
uniform sampler2D uVelocity;
uniform vec2 uTexelSize;
void main() {
  float L = texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)).x;
  float R = texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)).x;
  float B = texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)).x;
  float T = texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)).x;
  vec2 vel = texture2D(uVelocity, vUv).xy - 0.5 * vec2(R - L, T - B);
  gl_FragColor = vec4(vel, 0.0, 1.0);
}`;

const CURL = /* glsl */`
precision highp float; precision highp sampler2D;
varying vec2 vUv;
uniform sampler2D uVelocity;
uniform vec2 uTexelSize;
void main() {
  float L = texture2D(uVelocity, vUv - vec2(uTexelSize.x, 0.0)).y;
  float R = texture2D(uVelocity, vUv + vec2(uTexelSize.x, 0.0)).y;
  float B = texture2D(uVelocity, vUv - vec2(0.0, uTexelSize.y)).x;
  float T = texture2D(uVelocity, vUv + vec2(0.0, uTexelSize.y)).x;
  gl_FragColor = vec4(R - L - T + B, 0.0, 0.0, 1.0);
}`;

const VORTICITY = /* glsl */`
precision highp float; precision highp sampler2D;
varying vec2 vUv;
uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform vec2 uTexelSize;
uniform float uStrength;
uniform float uDt;
void main() {
  float L = abs(texture2D(uCurl, vUv - vec2(uTexelSize.x, 0.0)).x);
  float R = abs(texture2D(uCurl, vUv + vec2(uTexelSize.x, 0.0)).x);
  float B = abs(texture2D(uCurl, vUv - vec2(0.0, uTexelSize.y)).x);
  float T = abs(texture2D(uCurl, vUv + vec2(0.0, uTexelSize.y)).x);
  float C = texture2D(uCurl, vUv).x;
  vec2 force = vec2(T - B, R - L);
  force = force / (length(force) + 1e-5) * uStrength * C;
  vec2 vel = texture2D(uVelocity, vUv).xy + force * uDt;
  gl_FragColor = vec4(vel, 0.0, 1.0);
}`;

const SPLAT = /* glsl */`
precision highp float; precision highp sampler2D;
varying vec2 vUv;
uniform sampler2D uTarget;
uniform float uAspect;
uniform vec3 uColor;
uniform vec2 uPoint;
uniform float uRadius;
void main() {
  vec2 p = vUv - uPoint;
  p.x *= uAspect;
  float d = exp(-dot(p, p) / uRadius);
  gl_FragColor = vec4(texture2D(uTarget, vUv).rgb + d * uColor, 1.0);
}`;

// Display: Reinhard tonemap + gamma + slight blue-shift in shadows
const DISPLAY = /* glsl */`
precision highp float; precision highp sampler2D;
varying vec2 vUv;
uniform sampler2D uTexture;
void main() {
  vec3 c = texture2D(uTexture, vUv).rgb;
  c = c / (c + 0.25);
  c = pow(max(c, 0.0), vec3(0.7));
  // cool shadow tint
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(c * vec3(0.6, 0.7, 1.0), c, smoothstep(0.0, 0.4, lum));
  gl_FragColor = vec4(c, 1.0);
}`;

// ── FBO helpers ───────────────────────────────────────────────────────────

function makeFBO(w, h) {
  return new THREE.WebGLRenderTarget(w, h, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
  });
}

class PingPong {
  constructor(w, h) {
    this.r = makeFBO(w, h);
    this.w = makeFBO(w, h);
  }
  swap() { [this.r, this.w] = [this.w, this.r]; }
}

// ── Init ──────────────────────────────────────────────────────────────────

export function init(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(1);

  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  scene.add(quad);

  const velocity   = new PingPong(SIM_RES, SIM_RES);
  const pressure   = new PingPong(SIM_RES, SIM_RES);
  const dye        = new PingPong(DYE_RES, DYE_RES);
  const divFBO     = makeFBO(SIM_RES, SIM_RES);
  const curlFBO    = makeFBO(SIM_RES, SIM_RES);

  const simUV = new THREE.Vector2(1 / SIM_RES, 1 / SIM_RES);

  const mAdvectVel = mat(ADVECT, {
    uVelocity: null, uSource: null,
    uDt: 0.016, uDissipation: VEL_DISSIPATION,
  });
  const mAdvectDye = mat(ADVECT, {
    uVelocity: null, uSource: null,
    uDt: 0.016, uDissipation: DYE_DISSIPATION,
  });
  const mDivergence = mat(DIVERGENCE, { uVelocity: null, uTexelSize: simUV });
  const mCurl       = mat(CURL,       { uVelocity: null, uTexelSize: simUV });
  const mVorticity  = mat(VORTICITY,  {
    uVelocity: null, uCurl: null, uTexelSize: simUV,
    uStrength: CURL_STRENGTH, uDt: 0.016,
  });
  const mPressure   = mat(PRESSURE, {
    uPressure: null, uDivergence: null, uTexelSize: simUV,
  });
  const mGradient   = mat(GRADIENT_SUBTRACT, {
    uPressure: null, uVelocity: null, uTexelSize: simUV,
  });
  const mSplat      = mat(SPLAT, {
    uTarget: null, uAspect: 1,
    uColor: new THREE.Vector3(), uPoint: new THREE.Vector2(),
    uRadius: SPLAT_RADIUS,
  });
  const mDisplay    = mat(DISPLAY, { uTexture: null });

  function mat(frag, uniforms) {
    const u = {};
    for (const [k, v] of Object.entries(uniforms)) u[k] = { value: v };
    return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: u });
  }

  function pass(m, target) {
    quad.material = m;
    renderer.setRenderTarget(target ?? null);
    renderer.render(scene, cam);
  }

  function splat(x, y, dx, dy, color) {
    const aspect = canvas.clientWidth / canvas.clientHeight;

    mSplat.uniforms.uTarget.value  = velocity.r.texture;
    mSplat.uniforms.uAspect.value  = aspect;
    mSplat.uniforms.uPoint.value.set(x, y);
    mSplat.uniforms.uColor.value.set(dx, dy, 0);
    mSplat.uniforms.uRadius.value  = SPLAT_RADIUS;
    pass(mSplat, velocity.w); velocity.swap();

    mSplat.uniforms.uTarget.value  = dye.r.texture;
    mSplat.uniforms.uColor.value.set(...color);
    mSplat.uniforms.uRadius.value  = SPLAT_RADIUS * 8;
    pass(mSplat, dye.w); dye.swap();
  }

  const palette = [
    [0.15, 0.55, 1.0],  // cobalt
    [0.75, 0.15, 1.0],  // violet
    [0.0,  0.85, 0.9],  // cyan
    [1.0,  0.25, 0.5],  // magenta
    [0.1,  0.95, 0.4],  // lime
    [1.0,  0.55, 0.1],  // amber
  ];
  let ci = 0;

  // Ghost cursors — Lissajous paths, drive the fluid automatically
  // Each has independent frequencies so they never perfectly repeat
  // ci picks complementary hues: cobalt / magenta / amber — diverse enough not to mix to white
  const ghosts = [
    { fx: 0.17, fy: 0.13, phx: 0.00, phy: 1.05, ax: 0.30, ay: 0.28, ci: 0 },
    { fx: 0.11, fy: 0.19, phx: 2.10, phy: 0.50, ax: 0.25, ay: 0.32, ci: 3 },
    { fx: 0.23, fy: 0.09, phx: 4.20, phy: 3.00, ax: 0.28, ay: 0.22, ci: 5 },
  ];

  // Gradually ramp up over RAMP_SECS so the scene fades in instead of exploding
  const RAMP_SECS = 5.0;

  function ghostSplat(elapsed) {
    const ramp = Math.min(elapsed / RAMP_SECS, 1.0);
    const ease = ramp * ramp * (3 - 2 * ramp);  // smoothstep
    const aspect = canvas.clientWidth / canvas.clientHeight;

    for (const g of ghosts) {
      const TAU = Math.PI * 2;
      const x  =  0.5 + g.ax * Math.sin(TAU * g.fx * elapsed + g.phx);
      const y  =  0.5 + g.ay * Math.sin(TAU * g.fy * elapsed + g.phy);
      // Analytical derivative → velocity direction
      const vx = g.ax * TAU * g.fx * Math.cos(TAU * g.fx * elapsed + g.phx);
      const vy = g.ay * TAU * g.fy * Math.cos(TAU * g.fy * elapsed + g.phy);

      mSplat.uniforms.uTarget.value = velocity.r.texture;
      mSplat.uniforms.uAspect.value = aspect;
      mSplat.uniforms.uPoint.value.set(x, y);
      mSplat.uniforms.uColor.value.set(vx * 0.3 * ease, vy * 0.3 * ease, 0);
      mSplat.uniforms.uRadius.value = SPLAT_RADIUS;
      pass(mSplat, velocity.w); velocity.swap();

      const col = palette[g.ci % palette.length];
      const strength = ease * 0.007;  // per-frame dye; steady-state ≈ 0.4 after decay
      mSplat.uniforms.uTarget.value = dye.r.texture;
      mSplat.uniforms.uColor.value.set(col[0] * strength, col[1] * strength, col[2] * strength);
      mSplat.uniforms.uRadius.value = SPLAT_RADIUS * (2 + 6 * ease);
      pass(mSplat, dye.w); dye.swap();
    }
  }

  // Mouse — suppresses ghosts while active, resumes after idle
  let mouseOver = false;
  let mouseIdleTimer = null;
  let prev = null;

  function onMove(e) {
    mouseOver = true;
    clearTimeout(mouseIdleTimer);
    mouseIdleTimer = setTimeout(() => { mouseOver = false; }, 2000);

    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = 1 - (e.clientY - r.top) / r.height;
    if (prev) {
      splat(x, y, (x - prev.x) * 10, (y - prev.y) * 10, palette[ci++ % palette.length]);
    }
    prev = { x, y };
  }
  const onLeave = () => { prev = null; mouseOver = false; clearTimeout(mouseIdleTimer); };
  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('mouseleave', onLeave);

  // Resize
  function resize() {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  function step(dt) {
    // Advect velocity
    mAdvectVel.uniforms.uVelocity.value = velocity.r.texture;
    mAdvectVel.uniforms.uSource.value   = velocity.r.texture;
    mAdvectVel.uniforms.uDt.value       = dt;
    pass(mAdvectVel, velocity.w); velocity.swap();

    // Vorticity confinement
    mCurl.uniforms.uVelocity.value = velocity.r.texture;
    pass(mCurl, curlFBO);

    mVorticity.uniforms.uVelocity.value = velocity.r.texture;
    mVorticity.uniforms.uCurl.value     = curlFBO.texture;
    mVorticity.uniforms.uDt.value       = dt;
    pass(mVorticity, velocity.w); velocity.swap();

    // Divergence
    mDivergence.uniforms.uVelocity.value = velocity.r.texture;
    pass(mDivergence, divFBO);

    // Pressure Jacobi
    for (let i = 0; i < PRESSURE_ITERS; i++) {
      mPressure.uniforms.uPressure.value   = pressure.r.texture;
      mPressure.uniforms.uDivergence.value = divFBO.texture;
      pass(mPressure, pressure.w); pressure.swap();
    }

    // Gradient subtract → divergence-free velocity
    mGradient.uniforms.uPressure.value = pressure.r.texture;
    mGradient.uniforms.uVelocity.value = velocity.r.texture;
    pass(mGradient, velocity.w); velocity.swap();

    // Advect dye
    mAdvectDye.uniforms.uVelocity.value = velocity.r.texture;
    mAdvectDye.uniforms.uSource.value   = dye.r.texture;
    mAdvectDye.uniforms.uDt.value       = dt;
    pass(mAdvectDye, dye.w); dye.swap();
  }

  let last = 0, elapsed = 0, raf;
  function animate(t) {
    raf = requestAnimationFrame(animate);
    const dt = Math.min((t - last) / 1000, 0.033);
    last = t;
    elapsed += dt;

    if (!mouseOver) ghostSplat(elapsed);

    step(dt);

    mDisplay.uniforms.uTexture.value = dye.r.texture;
    pass(mDisplay, null);
  }
  raf = requestAnimationFrame(animate);

  return () => {
    cancelAnimationFrame(raf);
    canvas.removeEventListener('mousemove', onMove);
    canvas.removeEventListener('mouseleave', onLeave);
    ro.disconnect();
    renderer.dispose();
  };
}
