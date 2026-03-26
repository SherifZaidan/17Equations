// Euler's Polyhedra — V − E + F = 2 — Euler 1751
// 4 Kepler-Poinsot-style star polyhedra morphing into each other

const phi = (1 + Math.sqrt(5)) / 2;
const ip  = 1 / phi;

function norm3([x,y,z]) {
  const l = Math.sqrt(x*x+y*y+z*z); return l>0 ? [x/l,y/l,z/l] : [0,0,1];
}
function normalizeVerts(verts) {
  const maxR = Math.max(...verts.map(([x,y,z]) => Math.sqrt(x*x+y*y+z*z)));
  return verts.map(v => v.map(x => x/maxR));
}
function rotY([x,y,z], a) { const c=Math.cos(a),s=Math.sin(a); return [x*c+z*s,y,-x*s+z*c]; }
function rotX([x,y,z], a) { const c=Math.cos(a),s=Math.sin(a); return [x,y*c-z*s,y*s+z*c]; }
function faceNorm(a, b, c) {
  const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], w=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
  return norm3([u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]]);
}

// ── Base polyhedra ─────────────────────────────────────────────────────────

const ICO_V = normalizeVerts([
  [-1,phi,0],[1,phi,0],[-1,-phi,0],[1,-phi,0],
  [0,-1,phi],[0,1,phi],[0,-1,-phi],[0,1,-phi],
  [phi,0,-1],[phi,0,1],[-phi,0,-1],[-phi,0,1],
]);
const ICO_F = [
  [0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],
  [1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
  [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
  [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1],
];

const DODE_V = normalizeVerts([
  [1,1,1],[1,1,-1],[1,-1,1],[1,-1,-1],[-1,1,1],[-1,1,-1],[-1,-1,1],[-1,-1,-1],
  [0,ip,phi],[0,ip,-phi],[0,-ip,phi],[0,-ip,-phi],
  [ip,phi,0],[-ip,phi,0],[ip,-phi,0],[-ip,-phi,0],
  [phi,0,ip],[phi,0,-ip],[-phi,0,ip],[-phi,0,-ip],
]);
const DODE_F = [
  [0,8,4,13,12],[0,12,1,17,16],[0,16,2,10,8],
  [4,18,19,5,13],[1,9,11,3,17],[5,13,12,1,9],
  [3,14,2,16,17],[14,3,11,7,15],[6,10,8,4,18],
  [6,15,7,19,18],[5,9,11,7,19],[10,2,14,15,6],
];

// ── Shape builders ─────────────────────────────────────────────────────────

// Returns flat array of [va, vb, vc] triangles (spike fan from each face)
function buildSpikes(verts, faces, h) {
  const tris = [];
  for (const face of faces) {
    let cx=0,cy=0,cz=0;
    for (const vi of face) { cx+=verts[vi][0]; cy+=verts[vi][1]; cz+=verts[vi][2]; }
    const n = face.length;
    cx/=n; cy/=n; cz/=n;
    const r = Math.sqrt(cx*cx+cy*cy+cz*cz);
    const tip = [cx/r*(1+h), cy/r*(1+h), cz/r*(1+h)];
    for (let j=0; j<n; j++)
      tris.push([verts[face[j]], verts[face[(j+1)%n]], tip]);
  }
  return tris;
}

// Sort triangles by centroid spherical coordinates for consistent bijection
function sortTris(tris) {
  return tris.map(tri => {
    const cx=(tri[0][0]+tri[1][0]+tri[2][0])/3;
    const cy=(tri[0][1]+tri[1][1]+tri[2][1])/3;
    const cz=(tri[0][2]+tri[1][2]+tri[2][2])/3;
    const r  = Math.sqrt(cx*cx+cy*cy+cz*cz);
    const pv = Math.acos(Math.max(-1,Math.min(1,cz/r)));
    const th = Math.atan2(cy,cx);
    return { tri, key: pv*10000 + th };
  }).sort((a,b)=>a.key-b.key).map(x=>x.tri);
}

// 4 keyframes: great-icosahedron-like, small-stellated-like, great-dodecahedron-like, great-stellated-like
const SHAPES = [
  sortTris(buildSpikes(ICO_V,  ICO_F,  1.05)),
  sortTris(buildSpikes(ICO_V,  ICO_F,  0.32)),
  sortTris(buildSpikes(DODE_V, DODE_F, 0.60)),
  sortTris(buildSpikes(DODE_V, DODE_F, 1.35)),
];

function smoothstep(t) { t=Math.max(0,Math.min(1,t)); return t*t*(3-2*t); }

function morphShapes(a, b, t) {
  const s = smoothstep(t);
  return a.map((triA, i) => {
    const triB = b[i];
    return [0,1,2].map(j => [
      triA[j][0] + (triB[j][0]-triA[j][0])*s,
      triA[j][1] + (triB[j][1]-triA[j][1])*s,
      triA[j][2] + (triB[j][2]-triA[j][2])*s,
    ]);
  });
}

// ── Init ──────────────────────────────────────────────────────────────────

export function init(canvas) {
  const ctx = canvas.getContext('2d');
  let W, H, ox, oy, sc, raf;

  function build() {
    W = canvas.width  = canvas.clientWidth  || 800;
    H = canvas.height = canvas.clientHeight || 600;
    ox = W/2; oy = H/2;
    sc = Math.min(W,H) * 0.22;
  }

  // Warm/cool two-tone palette matching reference image
  const COL_WARM = [255, 165,  90];
  const COL_COOL = [ 75,  85, 235];

  function project([x,y,z]) {
    const fov=7, pz=fov+z;
    if (pz<0.05) return null;
    const f=sc*fov/pz;
    return [ox+x*f, oy-y*f, z];
  }

  function draw(ts) {
    raf = requestAnimationFrame(draw);
    const t = ts / 1000;

    ctx.fillStyle = '#07070f';
    ctx.fillRect(0, 0, W, H);

    // Gentle dual-axis spin
    const ry = t * 0.22;
    const rx = -0.30 + Math.sin(t * 0.07) * 0.08;

    // Morph cycle: 0→1→2→3→2→1→0, 3s per segment = 18s cycle
    const SEG  = 3.0;
    const cyc  = (t % (SEG * 6)) / SEG;
    let idxA, idxB, segT;
    if      (cyc < 1) { idxA=0; idxB=1; segT=cyc;   }
    else if (cyc < 2) { idxA=1; idxB=2; segT=cyc-1; }
    else if (cyc < 3) { idxA=2; idxB=3; segT=cyc-2; }
    else if (cyc < 4) { idxA=3; idxB=2; segT=cyc-3; }
    else if (cyc < 5) { idxA=2; idxB=1; segT=cyc-4; }
    else              { idxA=1; idxB=0; segT=cyc-5; }

    const tris = morphShapes(SHAPES[idxA], SHAPES[idxB], segT);

    const drawList = [];

    for (const tri of tris) {
      const tv = tri.map(v => rotX(rotY(v, ry), rx));
      const n  = faceNorm(tv[0], tv[1], tv[2]);

      const pa = project(tv[0]);
      const pb = project(tv[1]);
      const pc = project(tv[2]);
      if (!pa || !pb || !pc) continue;

      const isFront = n[2] < 0;
      const depth   = (tv[0][2]+tv[1][2]+tv[2][2]) / 3;

      // Diffuse: camera-aligned (how much face points toward viewer = -z)
      // Plus top-light contribution for shape detail
      const diffuse = Math.max(0, -n[2] * 0.65 + n[1] * 0.35);
      const bright  = 0.18 + 0.82 * diffuse;

      // Warm (orange) when normal points up, cool (blue) when pointing down/sideways
      const wt = Math.max(0, Math.min(1, (n[1] + 1) * 0.5));
      const r  = Math.round((COL_WARM[0]*wt + COL_COOL[0]*(1-wt)) * bright);
      const g  = Math.round((COL_WARM[1]*wt + COL_COOL[1]*(1-wt)) * bright);
      const b  = Math.round((COL_WARM[2]*wt + COL_COOL[2]*(1-wt)) * bright);

      const alpha = isFront ? 0.88 : 0.38;
      drawList.push({ pa, pb, pc, depth, r, g, b, alpha });
    }

    drawList.sort((a,b) => b.depth - a.depth);

    for (const { pa, pb, pc, r, g, b, alpha } of drawList) {
      ctx.beginPath();
      ctx.moveTo(pa[0], pa[1]);
      ctx.lineTo(pb[0], pb[1]);
      ctx.lineTo(pc[0], pc[1]);
      ctx.closePath();
      ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(${Math.min(255,r+30)},${Math.min(255,g+30)},${Math.min(255,b+30)},0.5)`;
      ctx.lineWidth = 0.5;
      ctx.stroke();
    }
  }

  build();
  const ro = new ResizeObserver(() => build());
  ro.observe(canvas);
  raf = requestAnimationFrame(draw);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
