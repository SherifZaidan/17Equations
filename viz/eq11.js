// Maxwell's Equations — magnetic dipole field — futuristic 3D

const D = 0.88;

function bField2D(x, y) {
  const dxP = x - D, dxN = x + D;
  const rP = Math.sqrt(dxP*dxP + y*y) + 1e-9;
  const rN = Math.sqrt(dxN*dxN + y*y) + 1e-9;
  return [dxP/(rP*rP*rP) - dxN/(rN*rN*rN), y/(rP*rP*rP) - y/(rN*rN*rN)];
}

function traceLine2D(sx, sy) {
  const pts = [[sx, sy]];
  let x = sx, y = sy;
  for (let i = 0; i < 220; i++) {
    let [bx, by] = bField2D(x, y);
    const bn = Math.sqrt(bx*bx + by*by) + 1e-9;
    x += bx/bn * 0.03; y += by/bn * 0.03;
    if (Math.sqrt((x+D)*(x+D)+y*y) < 0.08) break;
    if (Math.sqrt(x*x+y*y) > 8) break;
    pts.push([x, y]);
  }
  return pts;
}

const N_SHELLS = 14;
const LINES = [];
for (let k = 0; k < N_SHELLS; k++) {
  LINES.push(traceLine2D(D, 0.09 + k * 0.042));
}

// Arc-length parameterization for particles
const ARC = LINES.map(line => {
  const a = [0];
  for (let i = 1; i < line.length; i++) {
    const dx = line[i][0]-line[i-1][0], dy = line[i][1]-line[i-1][1];
    a.push(a[a.length-1] + Math.sqrt(dx*dx+dy*dy));
  }
  return a;
});

function getPoint(li, t) {
  const line = LINES[li], arc = ARC[li];
  const tgt = t * arc[arc.length-1];
  let lo = 0, hi = line.length - 1;
  while (hi - lo > 1) { const m = (lo+hi)>>1; arc[m] < tgt ? lo=m : hi=m; }
  const f = (tgt - arc[lo]) / (arc[hi] - arc[lo] + 1e-9);
  return [line[lo][0]*(1-f)+line[hi][0]*f, line[lo][1]*(1-f)+line[hi][1]*f];
}

// t=0 = red pole (right), t=1 = blue pole (left)
function fieldColor(t, alpha) {
  let r, g, b;
  if (t < 0.28) {
    r = 255; g = Math.round(30 + 60*(t/0.28)); b = Math.round(20 + 180*(t/0.28));
  } else if (t < 0.50) {
    const u = (t-0.28)/0.22;
    r = Math.round(255 - 120*u); g = Math.round(90 + 80*u); b = 255;
  } else if (t < 0.72) {
    const u = (t-0.50)/0.22;
    r = Math.round(135 - 135*u); g = Math.round(170 + 50*u); b = 255;
  } else {
    const u = (t-0.72)/0.28;
    r = 0; g = Math.round(220 - 130*u); b = 255;
  }
  return `rgba(${r},${g},${b},${alpha})`;
}

export function init(canvas) {
  const ctx = canvas.getContext('2d');
  let W, H, ox, oy, sc, raf;
  const startTime = performance.now() / 1000;
  const N_AZI = 36;
  const SEG = 8;

  // Particles
  const N_PART = 280;
  const parts = Array.from({length: N_PART}, (_, i) => ({
    shell: i % N_SHELLS,
    phi: (i / N_PART) * Math.PI * 2,
    t: (i / N_PART),
    spd: 0.0014 + Math.random() * 0.0014
  }));

  function build() {
    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 600;
    if (w === W && h === H) return;
    W = canvas.width = w; H = canvas.height = h;
    ox = W / 2; oy = H / 2; sc = Math.min(W, H) * 0.32;
  }

  function proj(x, y, z, ry, rx) {
    const x1 = x*Math.cos(ry) + z*Math.sin(ry);
    const z1 = -x*Math.sin(ry) + z*Math.cos(ry);
    const y2 = y*Math.cos(rx) - z1*Math.sin(rx);
    const z2 = y*Math.sin(rx) + z1*Math.cos(rx);
    const s = 6 / Math.max(1.2, 6 + z2);
    return [ox + x1*sc*s, oy + y2*sc*s, z2];
  }

  function drawGrid(ry, rx) {
    ctx.globalCompositeOperation = 'source-over';
    const cols = ['rgba(0,80,255,0.06)', 'rgba(255,0,60,0.06)'];
    for (let gi = -6; gi <= 6; gi++) {
      const wx = gi * 0.35;
      const col = wx < 0 ? cols[0] : wx > 0 ? cols[1] : 'rgba(160,160,255,0.05)';
      ctx.strokeStyle = col;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      for (let k = 0; k <= 20; k++) {
        const wz = -3.5 + k * 0.35;
        const wy = -1.1;
        const [px, py] = proj(wx, wy, wz, ry, rx);
        k === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    for (let gi = -10; gi <= 10; gi++) {
      const wz = gi * 0.35;
      ctx.strokeStyle = 'rgba(80,80,180,0.04)';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      for (let k = 0; k <= 12; k++) {
        const wx = -2.1 + k * 0.35;
        const wy = -1.1;
        const [px, py] = proj(wx, wy, wz, ry, rx);
        k === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  function drawField(ry, rx) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 0.7;
    for (let ai = 0; ai < N_AZI; ai++) {
      const phi = (ai / N_AZI) * Math.PI * 2;
      const cp = Math.cos(phi), sp = Math.sin(phi);
      for (const line of LINES) {
        const N = line.length;
        if (N < 4) continue;
        for (let si = 0; si < SEG; si++) {
          const i0 = Math.floor((si/SEG)*(N-1));
          const i1 = Math.ceil(((si+1)/SEG)*(N-1));
          ctx.beginPath();
          ctx.strokeStyle = fieldColor((si+0.5)/SEG, 0.028);
          for (let j = i0; j <= i1; j++) {
            const [lx, ly] = line[j];
            const [px, py] = proj(lx, ly*cp, ly*sp, ry, rx);
            j === i0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }
    }
  }

  function drawParticles(t, ry, rx) {
    ctx.globalCompositeOperation = 'lighter';
    for (const p of parts) {
      p.t += p.spd;
      if (p.t >= 1) { p.t -= 1; }
      const [lx, ly] = getPoint(p.shell, p.t);
      const cp = Math.cos(p.phi), sp = Math.sin(p.phi);
      const [px, py] = proj(lx, ly*cp, ly*sp, ry, rx);
      const col = fieldColor(p.t, 0.9);
      ctx.beginPath();
      ctx.fillStyle = col;
      ctx.arc(px, py, 1.8, 0, Math.PI*2);
      ctx.fill();
    }
  }

  function drawMagnet(ry, rx, t) {
    const hw = D, hh = 0.18, hd = 0.15;
    // 8 corners of the box
    const corners = [
      [-hw, -hh, -hd], [ hw, -hh, -hd],
      [ hw,  hh, -hd], [-hw,  hh, -hd],
      [-hw, -hh,  hd], [ hw, -hh,  hd],
      [ hw,  hh,  hd], [-hw,  hh,  hd],
    ];
    const P = corners.map(([x,y,z]) => proj(x,y,z,ry,rx));

    const pulse = 0.7 + 0.3 * Math.sin(t * 2.8);

    // Face drawing helper
    function face(idx, fill, stroke) {
      ctx.beginPath();
      ctx.moveTo(P[idx[0]][0], P[idx[0]][1]);
      for (let i = 1; i < idx.length; i++) ctx.lineTo(P[idx[i]][0], P[idx[i]][1]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 0.8; ctx.stroke(); }
    }

    ctx.globalCompositeOperation = 'source-over';

    // Top face (y = +hh): indices 3,2,6,7
    face([3,2,6,7], 'rgba(30,30,60,0.92)', 'rgba(100,120,255,0.3)');
    // Draw top face as two halves
    ctx.beginPath();
    ctx.moveTo(P[3][0], P[3][1]);
    ctx.lineTo(
      (P[3][0]+P[2][0])/2, (P[3][1]+P[2][1])/2 // midpoint top-front
    );
    // left half top — blue
    // right half top — red
    // simpler: overdraw halves
    // Left half top: 3, midpoint(3,2), midpoint(7,6), 7
    const midTop = [(P[3][0]+P[2][0])/2, (P[3][1]+P[2][1])/2];
    const midTopB = [(P[7][0]+P[6][0])/2, (P[7][1]+P[6][1])/2];
    ctx.beginPath();
    ctx.moveTo(P[3][0],P[3][1]); ctx.lineTo(midTop[0],midTop[1]);
    ctx.lineTo(midTopB[0],midTopB[1]); ctx.lineTo(P[7][0],P[7][1]);
    ctx.closePath(); ctx.fillStyle='rgba(0,30,120,0.9)'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(midTop[0],midTop[1]); ctx.lineTo(P[2][0],P[2][1]);
    ctx.lineTo(P[6][0],P[6][1]); ctx.lineTo(midTopB[0],midTopB[1]);
    ctx.closePath(); ctx.fillStyle='rgba(120,0,20,0.9)'; ctx.fill();

    // Front face (z = +hd): 4,5,6,7
    const midF = [(P[4][0]+P[5][0])/2, (P[4][1]+P[5][1])/2];
    const midFT = [(P[7][0]+P[6][0])/2, (P[7][1]+P[6][1])/2];
    ctx.beginPath();
    ctx.moveTo(P[4][0],P[4][1]); ctx.lineTo(midF[0],midF[1]);
    ctx.lineTo(midFT[0],midFT[1]); ctx.lineTo(P[7][0],P[7][1]);
    ctx.closePath(); ctx.fillStyle='#0a1e7a'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(midF[0],midF[1]); ctx.lineTo(P[5][0],P[5][1]);
    ctx.lineTo(P[6][0],P[6][1]); ctx.lineTo(midFT[0],midFT[1]);
    ctx.closePath(); ctx.fillStyle='#7a0a14'; ctx.fill();

    // Back face (z = -hd): 0,1,2,3
    const midBk = [(P[0][0]+P[1][0])/2, (P[0][1]+P[1][1])/2];
    const midBkT = [(P[3][0]+P[2][0])/2, (P[3][1]+P[2][1])/2];
    ctx.beginPath();
    ctx.moveTo(P[0][0],P[0][1]); ctx.lineTo(midBk[0],midBk[1]);
    ctx.lineTo(midBkT[0],midBkT[1]); ctx.lineTo(P[3][0],P[3][1]);
    ctx.closePath(); ctx.fillStyle='#060e4a'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(midBk[0],midBk[1]); ctx.lineTo(P[1][0],P[1][1]);
    ctx.lineTo(P[2][0],P[2][1]); ctx.lineTo(midBkT[0],midBkT[1]);
    ctx.closePath(); ctx.fillStyle='#4a060a'; ctx.fill();

    // Red end cap (x = +hw): 1,5,6,2
    face([1,5,6,2], '#8a0f18', null);
    // Blue end cap (x = -hw): 0,4,7,3
    face([0,4,7,3], '#0f1888', null);

    // Center seam
    ctx.strokeStyle = 'rgba(200,200,255,0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(midF[0],midF[1]); ctx.lineTo(midFT[0],midFT[1]);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(midBk[0],midBk[1]); ctx.lineTo(midBkT[0],midBkT[1]);
    ctx.stroke();

    // Outline glow
    ctx.strokeStyle = 'rgba(120,140,255,0.18)';
    ctx.lineWidth = 0.6;
    for (const [a,b] of [[4,5],[5,6],[6,7],[7,4],[0,1],[1,2],[2,3],[3,0],[4,0],[5,1],[6,2],[7,3]]) {
      ctx.beginPath(); ctx.moveTo(P[a][0],P[a][1]); ctx.lineTo(P[b][0],P[b][1]); ctx.stroke();
    }

    // Pole glows (additive)
    ctx.globalCompositeOperation = 'lighter';
    const [rpx, rpy] = proj(hw, 0, 0, ry, rx);
    const [bpx, bpy] = proj(-hw, 0, 0, ry, rx);
    const rg = ctx.createRadialGradient(rpx, rpy, 0, rpx, rpy, sc*0.22*pulse);
    rg.addColorStop(0, 'rgba(255,60,60,0.55)');
    rg.addColorStop(0.4, 'rgba(255,20,20,0.15)');
    rg.addColorStop(1, 'rgba(255,0,0,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(rpx, rpy, sc*0.22*pulse, 0, Math.PI*2); ctx.fill();

    const bg = ctx.createRadialGradient(bpx, bpy, 0, bpx, bpy, sc*0.22*pulse);
    bg.addColorStop(0, 'rgba(60,120,255,0.55)');
    bg.addColorStop(0.4, 'rgba(20,60,255,0.15)');
    bg.addColorStop(1, 'rgba(0,40,255,0)');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bpx, bpy, sc*0.22*pulse, 0, Math.PI*2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  function draw(ts) {
    const t = ts / 1000 - startTime;
    const ry = t * 0.26;
    const rx = -0.36 + Math.sin(t * 0.13) * 0.08;

    ctx.fillStyle = '#030308';
    ctx.fillRect(0, 0, W, H);

    drawGrid(ry, rx);
    drawField(ry, rx);
    drawParticles(t, ry, rx);
    ctx.globalCompositeOperation = 'source-over';
    drawMagnet(ry, rx, t);
  }

  function loop(ts) { draw(ts); raf = requestAnimationFrame(loop); }

  const ro = new ResizeObserver(() => build());
  ro.observe(canvas);
  build();
  draw(performance.now());
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
