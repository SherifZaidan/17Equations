import * as THREE from 'three';
import { init as eq01 } from './viz/eq01.js';
import { init as eq08 } from './viz/eq08.js';
import { init as eq10 } from './viz/eq10.js';
import { init as eq06 } from './viz/eq06.js?v=4';
import { init as eq07 } from './viz/eq07.js';
import { init as eq11 } from './viz/eq11.js';
import { init as eq02 } from './viz/eq02.js';
import { init as eq03 } from './viz/eq03.js';
import { init as eq04 } from './viz/eq04.js';
import { init as eq09 } from './viz/eq09.js';
import { init as eq16 } from './viz/eq16.js';
import { init as eq12 } from './viz/eq12.js';

// ── Placeholder visualization ─────────────────────────────────────────────
// Replaces with a unique one per equation as we build them out.

function placeholderViz(canvas, index) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.z = 4;

  // Unique hue per equation
  const hue = (index / 17) * 360;
  const color = new THREE.Color(`hsl(${hue}, 70%, 55%)`);

  // Point cloud sphere
  const count = 2000;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const r = 1.2 + (Math.random() - 0.5) * 0.8;
    positions[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({ color, size: 0.02, sizeAttenuation: true });
  const points = new THREE.Points(geo, mat);
  scene.add(points);

  // Wireframe ring
  const torusGeo = new THREE.TorusGeometry(1.6, 0.004, 8, 120);
  const torusMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3 });
  const torus = new THREE.Mesh(torusGeo, torusMat);
  torus.rotation.x = Math.PI / 4;
  scene.add(torus);

  let raf;
  function render(t) {
    raf = requestAnimationFrame(render);
    points.rotation.y = t * 0.0002;
    points.rotation.x = t * 0.0001;
    torus.rotation.z = t * 0.0003;
    renderer.render(scene, camera);
  }

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (renderer.domElement.width !== w || renderer.domElement.height !== h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  raf = requestAnimationFrame(render);

  return () => { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); };
}

// ── Equation registry ─────────────────────────────────────────────────────
// Map eq index (1-based) → init function. Swap out placeholders one by one.

const vizRegistry = {
  1:  eq01,
  2:  eq02,
  3:  eq03,
  4:  eq04,
  6:  eq06,
  7:  eq07,
  8:  eq08,
  11: eq11,
  10: eq10,
  9:  eq09,
  12: eq12,
  16: eq16,
};

function getViz(index) {
  return vizRegistry[index] ?? ((canvas) => placeholderViz(canvas, index));
}

// ── Boot ──────────────────────────────────────────────────────────────────

const sections = document.querySelectorAll('.eq-section');
const dotNav = document.getElementById('dot-nav');
const hero = document.getElementById('hero');

// Build dot navigation (hero + 17 equations)
const allSnaps = [hero, ...sections];
allSnaps.forEach((el, i) => {
  const btn = document.createElement('button');
  btn.className = 'dot';
  btn.setAttribute('aria-label', i === 0 ? 'Hero' : `Equation ${i}`);
  btn.addEventListener('click', () => el.scrollIntoView({ behavior: 'smooth' }));
  dotNav.appendChild(btn);
});

const dots = dotNav.querySelectorAll('.dot');

// Intersection observer for active dot
const observer = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      const i = allSnaps.indexOf(entry.target);
      dots.forEach((d, j) => d.classList.toggle('active', j === i));
    }
  });
}, { threshold: 0.5 });

allSnaps.forEach(el => observer.observe(el));

// Initialize each canvas when its section enters the viewport.
// scroll-snap-type on <html> breaks IntersectionObserver (root:null), so we
// use a scroll listener + getBoundingClientRect instead.
function initVisible() {
  sections.forEach(s => {
    const canvas = s.querySelector('.eq-canvas');
    if (canvas._vizInit) return;
    const rect = s.getBoundingClientRect();
    if (rect.top < window.innerHeight + 300 && rect.bottom > -300) {
      canvas._vizInit = true;
      getViz(parseInt(s.dataset.eq))(canvas);
    }
  });
}

window.addEventListener('scroll', initVisible, { passive: true });
initVisible(); // run once on load for initially-visible sections
