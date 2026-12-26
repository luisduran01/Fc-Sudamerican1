// Depurador visual de trayectoria 3D del balón con Magnus/drag, clima,
// recepción por parte del cuerpo, rebote cilíndrico en poste y entradas calibradas.
// Uso:
//   node tools/trajdebug.mjs
//   node tools/trajdebug.mjs --surface=lluvia --out=traj_report.html

import fs from 'node:fs';
import { BALL, PITCH } from '../src/core/Config.js';
import {
  isNativeCpp,
  surfaceCode,
  stepBallSubsteps,
  computeReceptionArr,
  solveTackleDuelProArr,
} from '../src/match/PhysicsBridge.js';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v === undefined ? true : v];
  })
);

const SPIN_RAD = BALL.SPIN_RAD || 14;
const SURFACES = [
  { name: 'seco', code: surfaceCode('seco'), color: '#22c55e' },
  { name: 'lluvia', code: surfaceCode('lluvia'), color: '#38bdf8' },
  { name: 'nieve', code: surfaceCode('nieve'), color: '#e2e8f0' },
];

const SHOTS = [
  {
    id: 'potente_empeine',
    label: 'Tiro potente (empeine)',
    color: '#ef4444',
    x: 24, y: BALL.R, z: 0,
    vx: 29.5, vy: 5.4, vz: 0.4,
    spinY: 0.12, lift: -0.26,
  },
  {
    id: 'colocado_rosca',
    label: 'Colocado con rosca',
    color: '#f59e0b',
    x: 28, y: BALL.R, z: -8.5,
    vx: 22.8, vy: 6.2, vz: 6.5,
    spinY: 1.45, lift: -0.18,
  },
  {
    id: 'pase_largo_banana',
    label: 'Pase largo banana',
    color: '#10b981',
    x: -10, y: BALL.R, z: -12,
    vx: 21.5, vy: 7.4, vz: 6.2,
    spinY: 0.48, lift: 0.14,
  },
  {
    id: 'centro_banana',
    label: 'Centro banana cerrado',
    color: '#6366f1',
    x: 38, y: BALL.R, z: 24,
    vx: 6.8, vy: 8.6, vz: -21.2,
    spinY: -0.78, lift: 0.04,
  },
  {
    id: 'poste_escuadra',
    label: 'Rebote cilíndrico poste',
    color: '#ec4899',
    x: 42.5, y: BALL.R, z: 0.0,
    vx: 24.0, vy: 5.5, vz: 8.784,
    spinY: 0.0, lift: 0.0,
  },
];

function aeroInstant(vx, vy, vz, spinY, airDensity = 1) {
  const rsp = Math.hypot(vx, vy, vz);
  const reynolds = rsp > 18 ? (0.89 + 0.11 * Math.exp(-(rsp - 18) * 0.14)) : (1 + Math.min(0.10, rsp * 0.002));
  const dragK = BALL.DRAG * airDensity * reynolds * rsp;
  const magnusScale = BALL.MAGNUS * airDensity * (1 + Math.min(0.28, rsp * 0.008));
  const dragMag = dragK * rsp;
  const magnusX = -vz * spinY * magnusScale;
  const magnusZ = vx * spinY * magnusScale;
  const magnusMag = Math.hypot(magnusX, magnusZ);
  return { speed: rsp, dragMag, magnusX, magnusZ, magnusMag };
}

function simulate(shot, sc, duration = 2.6, dt = 1 / 60) {
  const buf = new Float64Array(15);
  buf[0] = shot.x; buf[1] = shot.y; buf[2] = shot.z;
  buf[3] = shot.vx; buf[4] = shot.vy; buf[5] = shot.vz;
  buf[6] = shot.spinY; buf[7] = shot.lift;
  buf[12] = 0; buf[13] = shot.spinY * SPIN_RAD; buf[14] = 0;

  const yaw0 = Math.atan2(shot.vz, shot.vx);
  const perpX = -Math.sin(yaw0);
  const perpZ = Math.cos(yaw0);

  const points = [];
  let maxY = 0;
  let maxBend = 0;
  let peakMagnus = 0;
  let peakDrag = 0;
  let postHits = 0;
  let bounces = 0;

  const steps = Math.round(duration / dt);
  for (let i = 0; i <= steps; i++) {
    const t = +(i * dt).toFixed(3);
    const a = aeroInstant(buf[3], buf[4], buf[5], buf[6], 1);
    const bend = (buf[0] - shot.x) * perpX + (buf[2] - shot.z) * perpZ;
    if (buf[1] > maxY) maxY = buf[1];
    if (Math.abs(bend) > Math.abs(maxBend)) maxBend = bend;
    if (a.magnusMag > peakMagnus) peakMagnus = a.magnusMag;
    if (a.dragMag > peakDrag) peakDrag = a.dragMag;

    points.push({
      t,
      x: +buf[0].toFixed(3),
      y: +buf[1].toFixed(3),
      z: +buf[2].toFixed(3),
      vx: +buf[3].toFixed(2),
      vy: +buf[4].toFixed(2),
      vz: +buf[5].toFixed(2),
      spinY: +buf[6].toFixed(3),
      speed: +a.speed.toFixed(2),
      magnusX: +a.magnusX.toFixed(2),
      magnusZ: +a.magnusZ.toFixed(2),
      magnusMag: +a.magnusMag.toFixed(2),
      drag: +a.dragMag.toFixed(2),
      goalEv: buf[10] | 0,
    });

    if (i < steps) {
      stepBallSubsteps(buf, 6, dt, sc, PITCH.HL + 6, PITCH.HW + 6, 0, 0, 1, 1, 1, 1);
      if ((buf[10] | 0) === 1 || (buf[10] | 0) === 2) postHits++;
      if (buf[11] > 0.2) bounces++;
      if (buf[10] === 3 && Math.hypot(buf[3], buf[5]) < 1.5) break;
    }
  }

  return {
    id: shot.id,
    label: shot.label,
    color: shot.color,
    surface: sc,
    points,
    summary: {
      maxY: +maxY.toFixed(2),
      maxBendM: +maxBend.toFixed(2),
      peakMagnus: +peakMagnus.toFixed(2),
      peakDrag: +peakDrag.toFixed(2),
      endSpeed: points[points.length - 1].speed,
      postHits,
      bounces,
    },
  };
}

function renderAscii(points, getU, getV, title, w = 54, h = 12) {
  const us = points.map(getU);
  const vs = points.map(getV);
  const minU = Math.min(...us), maxU = Math.max(...us, minU + 1);
  const minV = Math.min(...vs), maxV = Math.max(...vs, minV + 1);
  const grid = Array.from({ length: h }, () => Array(w).fill(' '));
  for (let i = 0; i < points.length; i++) {
    const col = Math.min(w - 1, Math.max(0, Math.round(((us[i] - minU) / (maxU - minU)) * (w - 1))));
    const row = Math.min(h - 1, Math.max(0, h - 1 - Math.round(((vs[i] - minV) / (maxV - minV)) * (h - 1))));
    grid[row][col] = i === 0 ? 'S' : i === points.length - 1 ? 'E' : points[i].goalEv === 1 || points[i].goalEv === 2 ? 'P' : '•';
  }
  console.log(`  ${title} [U:${minU.toFixed(1)}..${maxU.toFixed(1)}, V:${minV.toFixed(1)}..${maxV.toFixed(1)}]`);
  console.log('  +' + '-'.repeat(w) + '+');
  for (const row of grid) console.log('  |' + row.join('') + '|');
  console.log('  +' + '-'.repeat(w) + '+');
}

function testReceptions() {
  const parts = ['empeine', 'interior', 'pecho', 'cabeza'];
  const heights = [0.18, 0.45, 1.22, 1.72];
  const inBuf = new Float64Array(16);
  const outBuf = new Float64Array(10);
  console.log('\n=== Recepción por parte del cuerpo (seco vs lluvia vs nieve) ===');
  for (const surf of SURFACES) {
    const row = [];
    for (let i = 0; i < 4; i++) {
      inBuf.fill(0);
      inBuf[1] = heights[i];
      inBuf[3] = 14; inBuf[4] = -1.6; inBuf[5] = 0;
      inBuf[6] = 0.6;
      inBuf[7] = 1.5; inBuf[8] = 0;
      inBuf[9] = 76;
      inBuf[10] = 0;
      inBuf[11] = 0.45;
      inBuf[12] = 0;
      inBuf[13] = 0;
      inBuf[14] = surf.code;
      inBuf[15] = i;
      computeReceptionArr(inBuf, outBuf);
      row.push(`${parts[outBuf[8] | 0]}(e=${outBuf[9].toFixed(2)}, d=${outBuf[7].toFixed(2)}m, vy=${outBuf[1].toFixed(2)})`);
    }
    console.log(`  ${surf.name.padEnd(6)}: ${row.join(' | ')}`);
  }
}

function testTackles() {
  const out = new Float64Array(4);
  const cases = [
    { name: 'De pie frontal limpio', slide: false, behind: false, ballFirst: true, gap: -0.25, rel: 2.8 },
    { name: 'De pie tardía', slide: false, behind: false, ballFirst: false, gap: 0.55, rel: 4.2 },
    { name: 'Barrida frontal limpia', slide: true, behind: false, ballFirst: true, gap: -0.28, rel: 3.4 },
    { name: 'Barrida tardía', slide: true, behind: false, ballFirst: false, gap: 0.58, rel: 4.6 },
    { name: 'Barrida por detrás rápida', slide: true, behind: true, ballFirst: false, gap: 0.72, rel: 5.5 },
  ];
  console.log('\n=== Calibración de entradas (reach / win / foul / card) ===');
  for (const surf of SURFACES) {
    console.log(`  [${surf.name.toUpperCase()}]`);
    for (const c of cases) {
      solveTackleDuelProArr(78, 76, 76, 72, 74, 0.85, c.slide, false, false, c.behind, c.ballFirst, c.gap, c.rel, false, false, true, 6.2, 1, 1, out, surf.code);
      const card = out[3] >= 3 ? 'ROJA' : out[3] >= 2 ? 'AMAR' : 'FALTA';
      console.log(`    ${c.name.padEnd(26)} reach=${out[0].toFixed(2)}m win=${(out[1] * 100).toFixed(1)}% foul=${(out[2] * 100).toFixed(1)}% max=${card}`);
    }
  }
}

function writeHtmlReport(filePath, runs) {
  const payload = JSON.stringify(runs);
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Depurador 3D de Trayectorias</title>
<style>
  body { margin:0; background:#0b1120; color:#e2e8f0; font-family:system-ui,sans-serif; display:flex; height:100vh; overflow:hidden; }
  aside { width:300px; padding:16px; background:#111827; border-right:1px solid #1e293b; overflow:auto; }
  canvas { flex:1; cursor:grab; }
  h1 { font-size:15px; margin:0 0 8px; }
  .card { padding:10px; border:1px solid #1e293b; border-radius:8px; margin-bottom:10px; font-size:12px; }
  .dot { display:inline-block; width:10px; height:10px; border-radius:50%; margin-right:6px; }
  small { color:#94a3b8; }
</style></head><body>
<aside>
  <h1>Trayectorias 3D · Magnus &amp; Drag</h1>
  <small>Arrastra para rotar · Rueda para zoom</small>
  <div id="legend" style="margin-top:12px"></div>
</aside>
<canvas id="c"></canvas>
<script>
const RUNS = ${payload};
const c = document.getElementById('c'), ctx = c.getContext('2d');
let yaw = -0.65, pitch = 0.42, zoom = 11.5, drag = false, lx = 0, ly = 0;
function resize() { c.width = c.clientWidth * devicePixelRatio; c.height = c.clientHeight * devicePixelRatio; draw(); }
window.addEventListener('resize', resize);
c.onpointerdown = e => { drag = true; lx = e.clientX; ly = e.clientY; };
window.onpointerup = () => drag = false;
window.onpointermove = e => { if (!drag) return; yaw += (e.clientX - lx) * 0.006; pitch = Math.max(0.08, Math.min(1.4, pitch + (e.clientY - ly) * 0.006)); lx = e.clientX; ly = e.clientY; draw(); };
c.onwheel = e => { zoom = Math.max(4, Math.min(28, zoom - e.deltaY * 0.01)); draw(); };
function proj(x, y, z) {
  const cx = Math.cos(yaw), sx = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const rx = (x - 20) * cx - z * sx;
  const rz = (x - 20) * sx + z * cx;
  const ry = y * cp - rz * sp;
  const dz = y * sp + rz * cp + 85;
  const s = (zoom * 65 * devicePixelRatio) / dz;
  return [c.width * 0.5 + rx * s, c.height * 0.58 - ry * s];
}
function drawLine(a, b, col, lw = 1) {
  const p1 = proj(...a), p2 = proj(...b);
  ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(...p1); ctx.lineTo(...p2); ctx.stroke();
}
function draw() {
  ctx.clearRect(0, 0, c.width, c.height);
  for (let x = -20; x <= 55; x += 5) drawLine([x, 0, -28], [x, 0, 28], '#1e293b', 1);
  for (let z = -25; z <= 25; z += 5) drawLine([-20, 0, z], [55, 0, z], '#1e293b', 1);
  const gx = ${PITCH.HL}, hw = ${PITCH.GOAL_HW}, gh = ${PITCH.GOAL_H};
  drawLine([gx, 0, -hw], [gx, gh, -hw], '#f8fafc', 2.5);
  drawLine([gx, 0, hw], [gx, gh, hw], '#f8fafc', 2.5);
  drawLine([gx, gh, -hw], [gx, gh, hw], '#f8fafc', 2.5);
  for (const r of RUNS) {
    ctx.strokeStyle = r.color; ctx.lineWidth = 2.6 * devicePixelRatio; ctx.beginPath();
    r.points.forEach((p, i) => { const [sx, sy] = proj(p.x, p.y, p.z); if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy); });
    ctx.stroke();
    for (let i = 0; i < r.points.length; i += 8) {
      const p = r.points[i];
      if (p.magnusMag > 0.8) drawLine([p.x, p.y, p.z], [p.x + p.magnusX * 0.45, p.y, p.z + p.magnusZ * 0.45], '#facc15', 1.4);
    }
  }
}
document.getElementById('legend').innerHTML = RUNS.map(r =>
  '<div class="card"><span class="dot" style="background:' + r.color + '"></span><b>' + r.label +
  '</b><br><small>hMax=' + r.summary.maxY + 'm · curva=' + r.summary.maxBendM + 'm<br>Magnus pico=' + r.summary.peakMagnus +
  ' m/s² · Drag pico=' + r.summary.peakDrag + ' m/s²' + (r.summary.postHits ? ' · POSTE×' + r.summary.postHits : '') + '</small></div>'
).join('');
resize();
</script></body></html>`;
  fs.writeFileSync(filePath, html, 'utf8');
  console.log(`\nReporte interactivo 3D guardado en: ${filePath}`);
}

const activeSurfName = typeof args.surface === 'string' ? args.surface : 'seco';
const activeSc = surfaceCode(activeSurfName);
console.log(`Motor físico: ${isNativeCpp() ? 'C++20 nativo (physics_native.node)' : 'JS fallback'}`);
console.log(`Superficie de trayectorias: ${activeSurfName} (surfaceCode=${activeSc})`);

const runs = SHOTS.map((s) => simulate(s, activeSc));
for (const r of runs) {
  const sm = r.summary;
  console.log(
    `\n=== ${r.label} ===\n  hMax=${sm.maxY}m | curvaLat=${sm.maxBendM}m | MagnusPico=${sm.peakMagnus} m/s² | DragPico=${sm.peakDrag} m/s² | vFin=${sm.endSpeed} m/s | poste=${sm.postHits} | botes=${sm.bounces}`
  );
  if (r.id === 'centro_banana' || r.id === 'pase_largo_banana' || r.id === 'poste_escuadra') {
    renderAscii(r.points, (p) => p.x, (p) => p.z, 'Planta X-Z (curva lateral)');
    renderAscii(r.points, (p) => p.x, (p) => p.y, 'Alzado X-Y (altura)');
  }
}

testReceptions();
testTackles();

if (typeof args.out === 'string') {
  writeHtmlReport(args.out, runs);
}
