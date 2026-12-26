// Simulación de tela y mallas deformables en tiempo real mediante XPBD
// (Extended Position Based Dynamics): redes de portería conectadas, banderines
// de córner con turbulencia del viento/balón y faldones de camiseta/pantalón.

import { PITCH, BALL } from '../core/Config.js';
import { clamp, hexToRgb } from '../core/MathUtils.js';

const { HL, HW, GOAL_HW, GOAL_H, GOAL_D } = PITCH;

/** Resuelve restricciones de distancia XPBD sobre un grafo genérico de partículas. */
function stepXPBD(sim, dt, substeps, iters, windX, windY, windZ, gravity, drag, maxVel, collideFn) {
  const { pos, prev, vel, invMass, nVerts, cA, cB, cRest, cComp, nCons } = sim;
  const h = dt / substeps;
  const invH = 1 / h;
  const invH2 = invH * invH;
  const damp = Math.exp(-drag * h);

  for (let s = 0; s < substeps; s++) {
    for (let i = 0; i < nVerts; i++) {
      const im = invMass[i];
      const o = i * 3;
      prev[o] = pos[o];
      prev[o + 1] = pos[o + 1];
      prev[o + 2] = pos[o + 2];
      if (im <= 0) continue;

      const phase = pos[o] * 1.9 + pos[o + 1] * 2.3 + pos[o + 2] * 1.7 + s * 0.4;
      const flutter = 1 + 0.25 * Math.sin(phase);
      vel[o] = (vel[o] + (windX * flutter * im) * h) * damp;
      vel[o + 1] = (vel[o + 1] + (gravity + windY * im) * h) * damp;
      vel[o + 2] = (vel[o + 2] + (windZ * flutter * im) * h) * damp;

      pos[o] += vel[o] * h;
      pos[o + 1] += vel[o + 1] * h;
      pos[o + 2] += vel[o + 2] * h;
    }

    for (let it = 0; it < iters; it++) {
      for (let c = 0; c < nCons; c++) {
        const a = cA[c], b = cB[c];
        const wA = invMass[a], wB = invMass[b];
        const wSum = wA + wB;
        if (wSum <= 0) continue;
        const a3 = a * 3, b3 = b * 3;
        const dx = pos[b3] - pos[a3];
        const dy = pos[b3 + 1] - pos[a3 + 1];
        const dz = pos[b3 + 2] - pos[a3 + 2];
        const d = Math.hypot(dx, dy, dz);
        if (d < 1e-6) continue;
        const diff = d - cRest[c];
        const alpha = cComp[c] * invH2;
        const corr = diff / (wSum + alpha);
        const nx = dx / d, ny = dy / d, nz = dz / d;
        if (wA > 0) {
          pos[a3] += nx * corr * wA;
          pos[a3 + 1] += ny * corr * wA;
          pos[a3 + 2] += nz * corr * wA;
        }
        if (wB > 0) {
          pos[b3] -= nx * corr * wB;
          pos[b3 + 1] -= ny * corr * wB;
          pos[b3 + 2] -= nz * corr * wB;
        }
      }
      if (collideFn) collideFn(pos, invMass, nVerts);
    }

    for (let i = 0; i < nVerts; i++) {
      if (invMass[i] <= 0) continue;
      const o = i * 3;
      let vx = (pos[o] - prev[o]) * invH;
      let vy = (pos[o + 1] - prev[o + 1]) * invH;
      let vz = (pos[o + 2] - prev[o + 2]) * invH;
      const sp = Math.hypot(vx, vy, vz);
      if (sp > maxVel) {
        const k = maxVel / sp;
        vx *= k; vy *= k; vz *= k;
      }
      vel[o] = vx; vel[o + 1] = vy; vel[o + 2] = vz;
    }
  }
}

/** Calcula normales suavizadas por vértice y vuelca pos/nrm en Float32Array intercalado. */
function writeMeshVertices(vertices, vToP, pos, indices, accumNrm) {
  const vCount = vToP.length;
  for (let i = 0; i < vCount; i++) {
    const p = vToP[i] * 3, vo = i * 12;
    vertices[vo] = pos[p];
    vertices[vo + 1] = pos[p + 1];
    vertices[vo + 2] = pos[p + 2];
  }
  accumNrm.fill(0);
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i] * 12, ib = indices[i + 1] * 12, ic = indices[i + 2] * 12;
    const ax = vertices[ia], ay = vertices[ia + 1], az = vertices[ia + 2];
    const ux = vertices[ib] - ax, uy = vertices[ib + 1] - ay, uz = vertices[ib + 2] - az;
    const vx = vertices[ic] - ax, vy = vertices[ic + 1] - ay, vz = vertices[ic + 2] - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const i0 = indices[i] * 3, i1 = indices[i + 1] * 3, i2 = indices[i + 2] * 3;
    accumNrm[i0] += nx; accumNrm[i0 + 1] += ny; accumNrm[i0 + 2] += nz;
    accumNrm[i1] += nx; accumNrm[i1 + 1] += ny; accumNrm[i1 + 2] += nz;
    accumNrm[i2] += nx; accumNrm[i2 + 1] += ny; accumNrm[i2 + 2] += nz;
  }
  for (let i = 0; i < vCount; i++) {
    const o3 = i * 3, vo = i * 12;
    const nx = accumNrm[o3], ny = accumNrm[o3 + 1], nz = accumNrm[o3 + 2];
    const l = Math.hypot(nx, ny, nz) || 1;
    vertices[vo + 3] = nx / l;
    vertices[vo + 4] = ny / l;
    vertices[vo + 5] = nz / l;
  }
}

// ---------------------------------------------------------------------------
// 1. Red de portería XPBD deformable (paño trasero, techo y laterales cosidos)
// ---------------------------------------------------------------------------

export class GoalNetXPBD {
  constructor(sign = 1) {
    this.sign = sign;
    this.baseX = sign * HL;
    this.wake = 0.4;

    const verts = [];
    const inds = [];
    const gridRef = [];
    const cell = 0.22;
    const dx = sign * GOAL_D;
    const nx = 8, ny = 6, nz = 10;
    const ru = (GOAL_HW * 2) / cell, rv = GOAL_H / cell, rd = GOAL_D / cell;

    const addPanel = (cols, rows, fn) => {
      const idx = [];
      for (let j = 0; j <= rows; j++) {
        const v = j / rows;
        const row = [];
        for (let i = 0; i <= cols; i++) {
          const u = i / cols;
          const p = fn(u, v);
          const vi = verts.length / 12;
          verts.push(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], 1, 1, 1, 1);
          row.push(vi);
        }
        idx.push(row);
      }
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const a = idx[j][i], b0 = idx[j][i + 1], c = idx[j + 1][i + 1], d = idx[j + 1][i];
          inds.push(a, b0, c, a, c, d);
        }
      }
      gridRef.push({ cols, rows, idx });
    };

    // Paño trasero
    addPanel(nz, ny, (u, v) => {
      const z = -GOAL_HW + u * GOAL_HW * 2;
      const y = v * GOAL_H;
      const sag = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.14;
      const topPinch = v * 0.02;
      return [dx + sign * (sag + topPinch), y, z, -sign, 0, 0, u * ru, v * rv];
    });
    // Techo
    addPanel(nz, nx, (u, v) => {
      const z = -GOAL_HW + u * GOAL_HW * 2;
      const x = v * dx;
      const drop = Math.sin(v * Math.PI) * (0.04 + 0.045 * Math.sin(u * Math.PI));
      return [x, GOAL_H - drop, z, 0, 1, 0, u * ru, v * rd];
    });
    // Laterales
    for (const k of [-1, 1]) {
      addPanel(nx, ny, (u, v) => {
        const x = u * dx;
        const y = v * GOAL_H;
        const bulge = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.07;
        return [x, y, k * (GOAL_HW + bulge), 0, 0, k, u * rd, v * rv];
      });
    }

    this.vertices = new Float32Array(verts);
    this.indices = new Uint32Array(inds);
    const vCount = this.vertices.length / 12;
    this.accumNrm = new Float32Array(vCount * 3);

    // Suelda costuras espaciales compartidas entre paneles para transmisión continua
    const vToP = new Int32Array(vCount);
    const pList = [];
    for (let i = 0; i < vCount; i++) {
      const vo = i * 12;
      const px = verts[vo], py = verts[vo + 1], pz = verts[vo + 2];
      let found = -1;
      for (let k = 0; k < pList.length; k++) {
        const q = pList[k];
        if (Math.abs(q[0] - px) < 0.055 && Math.abs(q[1] - py) < 0.055 && Math.abs(q[2] - pz) < 0.055) {
          found = k;
          break;
        }
      }
      if (found < 0) {
        found = pList.length;
        pList.push([px, py, pz]);
      }
      vToP[i] = found;
    }

    const nP = pList.length;
    const pos = new Float32Array(nP * 3);
    const prev = new Float32Array(nP * 3);
    const vel = new Float32Array(nP * 3);
    const rest = new Float32Array(nP * 3);
    const invMass = new Float32Array(nP);

    for (let i = 0; i < nP; i++) {
      const [px, py, pz] = pList[i];
      const o = i * 3;
      pos[o] = prev[o] = rest[o] = px;
      pos[o + 1] = prev[o + 1] = rest[o + 1] = py;
      pos[o + 2] = prev[o + 2] = rest[o + 2] = pz;

      const atMouth = Math.abs(px) < 0.06;
      const atTopFront = atMouth && Math.abs(py - GOAL_H) < 0.08;
      const atPosts = atMouth && Math.abs(Math.abs(pz) - GOAL_HW) < 0.08;
      const atRearCorners = Math.abs(px - dx) < 0.12 && Math.abs(py - GOAL_H) < 0.12 && Math.abs(Math.abs(pz) - GOAL_HW) < 0.12;
      const atRearTop = Math.abs(px - dx) < 0.12 && Math.abs(py - GOAL_H) < 0.12;
      const atGround = py <= 0.04;

      if (atTopFront || atPosts || atRearCorners) invMass[i] = 0;
      else if (atRearTop) invMass[i] = 0.12;
      else if (atGround) invMass[i] = 0.22;
      else invMass[i] = 1.0;
    }

    // Restricciones estructurales + diagonales (cizalladura) + anclajes suaves de retorno
    const pairSet = new Set();
    const cAList = [], cBList = [], cRList = [], cCList = [];
    const addCon = (va, vb, comp) => {
      const a = vToP[va], b = vToP[vb];
      if (a === b || (invMass[a] === 0 && invMass[b] === 0)) return;
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      if (pairSet.has(key)) return;
      pairSet.add(key);
      const a3 = a * 3, b3 = b * 3;
      const d = Math.hypot(pos[b3] - pos[a3], pos[b3 + 1] - pos[a3 + 1], pos[b3 + 2] - pos[a3 + 2]);
      if (d < 1e-4) return;
      cAList.push(a); cBList.push(b); cRList.push(d); cCList.push(comp);
    };

    for (const g of gridRef) {
      const { cols, rows, idx } = g;
      for (let j = 0; j <= rows; j++) {
        for (let i = 0; i <= cols; i++) {
          if (i < cols) addCon(idx[j][i], idx[j][i + 1], 0.00018);
          if (j < rows) addCon(idx[j][i], idx[j + 1][i], 0.00018);
          if (i < cols && j < rows) {
            addCon(idx[j][i], idx[j + 1][i + 1], 0.00085);
            addCon(idx[j][i + 1], idx[j + 1][i], 0.00085);
          }
        }
      }
    }

    this.vToP = vToP;
    this.rest = rest;
    this.sim = {
      pos, prev, vel, invMass, nVerts: nP,
      cA: new Int32Array(cAList),
      cB: new Int32Array(cBList),
      cRest: new Float32Array(cRList),
      cComp: new Float32Array(cCList),
      nCons: cAList.length,
    };
  }

  get geoData() {
    return { vertices: this.vertices, indices: this.indices };
  }

  /** Impulso localizado al impactar el balón en un punto concreto de la red. */
  applyBallImpact(wx, wy, wz, vx, vy, vz, radius = BALL.R) {
    const lx = wx - this.baseX;
    const ly = wy;
    const lz = wz;
    const { pos, vel, invMass, nVerts } = this.sim;
    const sp = Math.hypot(vx, vy, vz);
    if (sp < 0.8) return;
    const reach = 1.05 + radius;
    const scale = clamp(sp / 24, 0.25, 1.35);

    for (let i = 0; i < nVerts; i++) {
      const im = invMass[i];
      if (im <= 0) continue;
      const o = i * 3;
      const d = Math.hypot(pos[o] - lx, pos[o + 1] - ly, pos[o + 2] - lz);
      if (d > reach) continue;
      const w = (1 - d / reach);
      const ww = w * w * scale * im;
      vel[o] += vx * 0.68 * ww;
      vel[o + 1] += vy * 0.52 * ww;
      vel[o + 2] += vz * 0.68 * ww;
    }
    this.wave = {
      lx,
      ly,
      lz,
      t: 0,
      amp: clamp(sp / 14, 0.45, 2.1),
      dir: Math.sign(vx || this.sign) || this.sign,
    };
    this.wake = Math.max(this.wake, clamp(1.1 + sp * 0.08, 1.2, 2.8));
  }

  /** Vibración al golpear poste o larguero. */
  applyPostVibration(speed = 14) {
    const { vel, invMass, nVerts } = this.sim;
    const amp = clamp(speed / 18, 0.2, 1.1);
    for (let i = 0; i < nVerts; i++) {
      if (invMass[i] <= 0) continue;
      const o = i * 3;
      vel[o] += this.sign * amp * (0.4 + 0.6 * Math.sin(i * 1.3));
      vel[o + 1] += (Math.cos(i * 0.9) - 0.3) * amp * 0.45;
    }
    this.wake = Math.max(this.wake, 1.35);
  }

  /** Avanza la simulación XPBD y actualiza el VBO si hubo cambio sensible. */
  step(dt, windX, windZ, bx, by, bz) {
    if (!dt || dt <= 0) return false;
    const { pos, vel, invMass, nVerts } = this.sim;
    const rest = this.rest;
    const lx = bx - this.baseX;
    const nearGoal = this.sign * lx > -0.4 && this.sign * lx < GOAL_D + 0.8 && Math.abs(bz) < GOAL_HW + 0.7 && by < GOAL_H + 0.7;
    if (nearGoal) this.wake = Math.max(this.wake, 0.55);
    if (this.wake <= 0) return false;

    this.wake = Math.max(0, this.wake - dt);
    const stepDt = Math.min(dt, 0.033);
    const rPush = BALL.R + 0.06;

    // Onda radial amortiguada (bamboleo visual de la red tras el impacto del gol)
    const wv = this.wave;
    if (wv) {
      wv.t += stepDt;
      if (wv.t > 1.85) this.wave = null;
    }
    // Suave fuerza elástica hacia forma de reposo (simula peso del cordaje y postes tensores)
    for (let i = 0; i < nVerts; i++) {
      const im = invMass[i];
      if (im <= 0) continue;
      const o = i * 3;
      vel[o] += (rest[o] - pos[o]) * 8.5 * stepDt;
      vel[o + 1] += (rest[o + 1] - pos[o + 1]) * 7.2 * stepDt;
      vel[o + 2] += (rest[o + 2] - pos[o + 2]) * 8.5 * stepDt;
      if (wv) {
        const d = Math.hypot(rest[o] - wv.lx, rest[o + 1] - wv.ly, rest[o + 2] - wv.lz);
        const env = Math.exp(-wv.t * 2.3 - d * 0.35);
        const osc = Math.sin(d * 3.1 - wv.t * 14.5) * wv.amp * env * 9.5 * stepDt * im;
        vel[o] += wv.dir * osc;
        vel[o + 1] += osc * 0.25;
      }
    }

    stepXPBD(this.sim, stepDt, 2, 2, windX * 0.35, 0, windZ * 0.35, -3.2, 4.4, 18, (p, im, n) => {
      for (let i = 0; i < n; i++) {
        if (im[i] <= 0) continue;
        const o = i * 3;
        if (p[o + 1] < 0.02) p[o + 1] = 0.02;
        if (nearGoal) {
          const dx = p[o] - lx, dy = p[o + 1] - by, dz = p[o + 2] - bz;
          const d = Math.hypot(dx, dy, dz);
          if (d < rPush && d > 1e-5) {
            const k = (rPush - d) / d;
            p[o] += dx * k * 0.65;
            p[o + 1] += dy * k * 0.65;
            p[o + 2] += dz * k * 0.65;
          }
        }
      }
    });

    writeMeshVertices(this.vertices, this.vToP, pos, this.indices, this.accumNrm);
    return true;
  }
}

// ---------------------------------------------------------------------------
// 2. Banderines de córner XPBD (4 esquinas con viento y estela de jugadores)
// ---------------------------------------------------------------------------

export class CornerFlagCloth {
  constructor(x, z, dirX, homeColor = '#cc2233') {
    this.anchorX = x;
    this.anchorZ = z;
    this.dirX = dirX; // -Math.sign(x) hacia el interior del campo
    const cols = 5, rows = 3;
    const width = 0.44, height = 0.30;
    const yTop = 1.54;
    const homeRgb = hexToRgb(homeColor);

    const nP = (cols + 1) * (rows + 1);
    const pos = new Float32Array(nP * 3);
    const prev = new Float32Array(nP * 3);
    const vel = new Float32Array(nP * 3);
    const invMass = new Float32Array(nP);
    const vertices = new Float32Array(nP * 12);
    const vToP = new Int32Array(nP);
    const inds = [];

    let k = 0;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      for (let i = 0; i <= cols; i++) {
        const u = i / cols;
        const px = x + dirX * u * width;
        const py = yTop - v * height * (1 - 0.18 * u);
        const pz = z + Math.sin(u * Math.PI) * 0.02;
        const o3 = k * 3, vo = k * 12;
        pos[o3] = prev[o3] = px;
        pos[o3 + 1] = prev[o3 + 1] = py;
        pos[o3 + 2] = prev[o3 + 2] = pz;
        invMass[k] = i === 0 ? 0 : 1.0;
        vToP[k] = k;

        const isStripe = (j === 1 || u > 0.55);
        const cr = isStripe ? homeRgb[0] : 1.0;
        const cg = isStripe ? homeRgb[1] : 0.82;
        const cb = isStripe ? homeRgb[2] : 0.24;
        vertices[vo] = px; vertices[vo + 1] = py; vertices[vo + 2] = pz;
        vertices[vo + 3] = 0; vertices[vo + 4] = 0; vertices[vo + 5] = 1;
        vertices[vo + 6] = u; vertices[vo + 7] = v;
        vertices[vo + 8] = cr; vertices[vo + 9] = cg; vertices[vo + 10] = cb; vertices[vo + 11] = 1;
        k++;
      }
    }

    const idx = (i, j) => j * (cols + 1) + i;
    const cAList = [], cBList = [], cRList = [], cCList = [];
    const addCon = (a, b, comp) => {
      if (invMass[a] === 0 && invMass[b] === 0) return;
      const a3 = a * 3, b3 = b * 3;
      const d = Math.hypot(pos[b3] - pos[a3], pos[b3 + 1] - pos[a3 + 1], pos[b3 + 2] - pos[a3 + 2]);
      cAList.push(a); cBList.push(b); cRList.push(d); cCList.push(comp);
    };
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        if (i < cols) addCon(idx(i, j), idx(i + 1, j), 0.00008);
        if (j < rows) addCon(idx(i, j), idx(i, j + 1), 0.00008);
        if (i < cols && j < rows) {
          addCon(idx(i, j), idx(i + 1, j + 1), 0.0004);
          addCon(idx(i + 1, j), idx(i, j + 1), 0.0004);
        }
        if (i + 2 <= cols) addCon(idx(i, j), idx(i + 2, j), 0.004);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = idx(i, j), b0 = idx(i + 1, j), c = idx(i + 1, j + 1), d = idx(i, j + 1);
        inds.push(a, b0, c, a, c, d);
      }
    }

    this.vertices = vertices;
    this.indices = new Uint32Array(inds);
    this.vToP = vToP;
    this.accumNrm = new Float32Array(nP * 3);
    this.sim = {
      pos, prev, vel, invMass, nVerts: nP,
      cA: new Int32Array(cAList),
      cB: new Int32Array(cBList),
      cRest: new Float32Array(cRList),
      cComp: new Float32Array(cCList),
      nCons: cAList.length,
    };
  }

  get geoData() {
    return { vertices: this.vertices, indices: this.indices };
  }

  step(dt, windX, windZ, bx, by, bz) {
    if (!dt || dt <= 0) return;
    let wx = windX, wz = windZ;
    const db = Math.hypot(bx - this.anchorX, bz - this.anchorZ);
    if (db < 2.2 && by < 2.2) {
      const kick = (1 - db / 2.2) * 14;
      wx += (this.anchorX - bx) * kick * 0.4;
      wz += (this.anchorZ - bz) * kick * 0.4;
    }
    stepXPBD(this.sim, Math.min(dt, 0.033), 2, 2, wx, 0.35, wz, -6.5, 2.2, 9, null);
    writeMeshVertices(this.vertices, this.vToP, this.sim.pos, this.indices, this.accumNrm);
  }
}

// ---------------------------------------------------------------------------
// 3. Tela XPBD por jugador (faldón de camiseta + vuelo de pantalón corto)
// ---------------------------------------------------------------------------

/**
 * Simulador XPBD ligero (8 partículas acopladas alrededor de la cadera/pantalón)
 * con colisión esférica contra la pelvis para que la camiseta y pantalón ondeen
 * con el viento, sprints, giros y caídas sin sobrecargar CPU.
 */
export class PlayerClothSim {
  constructor() {
    // 4 partículas para faldón de camiseta (front, back, left, right) + 2 para mangas/pantalón
    this.offX = new Float32Array(4);
    this.offZ = new Float32Array(4);
    this.offY = new Float32Array(4);
    this.vx = new Float32Array(4);
    this.vy = new Float32Array(4);
    this.vz = new Float32Array(4);
    this.prevVx = 0;
    this.prevVz = 0;
  }

  reset() {
    this.offX.fill(0); this.offY.fill(0); this.offZ.fill(0);
    this.vx.fill(0); this.vy.fill(0); this.vz.fill(0);
    this.prevVx = 0; this.prevVz = 0;
  }

  /**
   * step en espacio local del jugador (eje Z+ adelante, X+ izquierda).
   * fwdSp / latSp: velocidad local; windX / windZ proyectados al jugador.
   */
  step(dt, fwdSp, latSp, windLocX, windLocZ, airState, lean) {
    if (!dt || dt <= 0) return;
    const h = Math.min(dt, 0.033);
    const dvx = (latSp - this.prevVx) / h;
    const dvz = (fwdSp - this.prevVz) / h;
    this.prevVx = latSp;
    this.prevVz = fwdSp;

    // 0: frente (+Z), 1: espalda (-Z), 2: izq (+X), 3: der (-X)
    const restX = [0, 0, 0.145, -0.145];
    const restZ = [0.11, -0.11, 0, 0];
    const airLift = airState ? 0.055 : 0;

    const fx = -latSp * 0.42 + windLocX * 0.25 - clamp(dvx * 0.04, -2.5, 2.5);
    const fz = -fwdSp * 0.48 + windLocZ * 0.25 - clamp(dvz * 0.04, -2.5, 2.5) - lean * 0.35;

    const damp = Math.exp(-8.5 * h);
    for (let i = 0; i < 4; i++) {
      const flutter = Math.sin(fwdSp * 2.1 + i * 1.7 + this.offX[i] * 9) * (0.04 + Math.abs(fwdSp) * 0.025);
      // Fuerza elástica XPBD hacia posición de reposo + corriente de aire
      const kx = (restX[i] - this.offX[i]) * 68;
      const kz = (restZ[i] - this.offZ[i]) * 68;
      const ky = (airLift - this.offY[i]) * 56;

      this.vx[i] = (this.vx[i] + (kx + fx + (i >= 2 ? flutter : 0)) * h) * damp;
      this.vz[i] = (this.vz[i] + (kz + fz + (i < 2 ? flutter : 0)) * h) * damp;
      this.vy[i] = (this.vy[i] + ky * h) * damp;

      this.offX[i] += this.vx[i] * h;
      this.offY[i] += this.vy[i] * h;
      this.offZ[i] += this.vz[i] * h;

      // Colisión contra el cilindro/cápsula interior de cadera (evita que atraviese el torso/piernas)
      const rad = Math.hypot(this.offX[i], this.offZ[i]);
      const minR = (i < 2) ? 0.095 : 0.125;
      if (rad < minR && rad > 1e-5) {
        this.offX[i] = (this.offX[i] / rad) * minR;
        this.offZ[i] = (this.offZ[i] / rad) * minR;
      }
      const maxR = 0.235;
      if (rad > maxR) {
        this.offX[i] = (this.offX[i] / rad) * maxR;
        this.offZ[i] = (this.offZ[i] / rad) * maxR;
      }
    }
  }
}
