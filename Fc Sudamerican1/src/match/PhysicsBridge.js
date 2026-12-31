// Puente de física C++20 / JS:
// - En Node.js (servidor multijugador autoritativo y herramientas CLI) carga el addon nativo C++20 (physics_native.node).
// - En navegador usa el núcleo determinista equivalente 1:1 sin asignaciones sobre TypedArrays.

import { BALL, PITCH } from '../core/Config.js';
import { angDiff } from '../core/MathUtils.js';

const R = BALL.R;
const MASS = BALL.MASS;
const INERTIA = BALL.INERTIA;
const SPIN_RAD = 14.0;
const HL = PITCH.HL;
const HW = PITCH.HW;
const GOAL_HW = PITCH.GOAL_HW;
const GOAL_H = PITCH.GOAL_H;
const GOAL_D = PITCH.GOAL_D;
const POST_R = PITCH.POST_R;
const BOX_D = PITCH.BOX_D;
const PEN_SPOT = PITCH.PEN_SPOT;

let native = null;
try {
  if (typeof process !== 'undefined' && process.versions && process.versions.node && typeof process.getBuiltinModule === 'function') {
    const mod = process.getBuiltinModule('node:module');
    const path = process.getBuiltinModule('node:path');
    const fs = process.getBuiltinModule('node:fs');
    if (mod && path && fs) {
      const req = mod.createRequire(path.join(process.cwd(), 'package.json'));
      const candidates = [
        path.join(process.cwd(), 'Fc Sudamerican1', 'cpp', 'build', 'physics_native.node'),
        path.join(process.cwd(), 'cpp', 'build', 'physics_native.node'),
      ];
      for (const p of candidates) {
        if (fs.existsSync(p)) {
          native = req(p);
          break;
        }
      }
    }
  }
} catch {
  native = null;
}

export function isNativeCpp() {
  return !!native;
}

export function surfaceCode(surface) {
  return surface === 'lluvia' ? 1 : surface === 'nieve' ? 2 : 0;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  const k = clamp(t, 0, 1);
  return a + (b - a) * k;
}

const XT_GRID = [
  [0.005, 0.006, 0.007, 0.008, 0.008, 0.007, 0.006, 0.005],
  [0.007, 0.009, 0.010, 0.011, 0.011, 0.010, 0.009, 0.007],
  [0.010, 0.012, 0.014, 0.015, 0.015, 0.014, 0.012, 0.010],
  [0.013, 0.016, 0.019, 0.021, 0.021, 0.019, 0.016, 0.013],
  [0.017, 0.022, 0.026, 0.029, 0.029, 0.026, 0.022, 0.017],
  [0.023, 0.030, 0.036, 0.041, 0.041, 0.036, 0.030, 0.023],
  [0.031, 0.041, 0.050, 0.058, 0.058, 0.050, 0.041, 0.031],
  [0.042, 0.056, 0.072, 0.086, 0.086, 0.072, 0.056, 0.042],
  [0.054, 0.075, 0.104, 0.128, 0.128, 0.104, 0.075, 0.054],
  [0.068, 0.098, 0.148, 0.188, 0.188, 0.148, 0.098, 0.068],
  [0.076, 0.118, 0.215, 0.295, 0.295, 0.215, 0.118, 0.076],
  [0.062, 0.105, 0.280, 0.420, 0.420, 0.280, 0.105, 0.062],
];

// ---------------------------------------------------------------------------
// Implementaciones JS equivalentes al motor C++20 (usadas en navegador/fallback)
// ---------------------------------------------------------------------------

function jsTurfWearAt(x, z) {
  const ax = Math.abs(x), az = Math.abs(z);
  let w = 0;
  const dBox = Math.hypot(Math.max(0, ax - (HL - 5.2)), Math.max(0, az - 6.8));
  if (dBox < 3.6) w = Math.max(w, 0.36 * (1 - dBox / 3.6));
  const dPen = Math.hypot(ax - (HL - PEN_SPOT), az);
  if (dPen < 1.8) w = Math.max(w, 0.28 * (1 - dPen / 1.8));
  const dCtr = Math.hypot(x, z);
  if (dCtr < 2.2) w = Math.max(w, 0.22 * (1 - dCtr / 2.2));
  return w;
}

function jsSyncSpin3DBuf(s) {
  const hs = Math.hypot(s[3], s[5]);
  s[13] = (s[6] || 0) * SPIN_RAD;
  if (hs > 0.25 && Math.abs(s[7] || 0) > 1e-4) {
    const ux = s[3] / hs, uz = s[5] / hs;
    const wMag = -(s[7] || 0) * 18.0;
    s[12] = -uz * wMag;
    s[14] = ux * wMag;
  } else {
    s[12] = s[12] || 0;
    s[14] = s[14] || 0;
  }
}

function jsStepBallArr(s, dt, sc, windX = 0, windZ = 0, airDensity = 1, localRestMul = 1, localDragMul = 1, localRollMul = 1) {
  let bounce = 0;
  const has3D = s.length >= 15;
  let wx = has3D ? s[12] : 0;
  let wy = has3D ? s[13] : (s[6] || 0) * SPIN_RAD;
  let wz = has3D ? s[14] : 0;

  const baseRollAMul = sc === 1 ? 0.78 : sc === 2 ? 1.48 : 1;
  const baseRollKMul = sc === 1 ? 0.85 : sc === 2 ? 1.35 : 1;
  const baseRestMul = sc === 1 ? 0.92 : sc === 2 ? 0.78 : 1;
  const baseBFricMul = sc === 1 ? 1.12 : sc === 2 ? 0.84 : 1;
  const wear = jsTurfWearAt(s[0], s[2]);
  const rollAMul = baseRollAMul * clamp(localRollMul, 0.82, 1.75) * (1 + wear * 0.20);
  const rollKMul = baseRollKMul * clamp(localRollMul, 0.82, 1.60) * (1 + wear * 0.16);
  const restMul = baseRestMul * clamp(localRestMul, 0.62, 1.08) * (1 - wear * 0.10);
  const bFricMul = baseBFricMul * clamp(localDragMul, 0.72, 1.08);
  const rho = clamp(airDensity, 0.72, 1.18);

  if (s[1] <= R + 1e-4 && s[4] === 0) {
    const hs = Math.hypot(s[3], s[5]);
    if (hs > 1e-3) {
      const slipX = s[3] - wz * R;
      const slipZ = s[5] + wx * R;
      const slipSp = Math.hypot(slipX, slipZ);
      const mu = BALL.KINETIC_MU * (sc === 1 ? 0.68 : sc === 2 ? 1.16 : 1);
      if (slipSp > 0.35) {
        const slipFric = Math.min(slipSp, mu * BALL.G * dt * 1.45);
        const ux = slipX / slipSp, uz = slipZ / slipSp;
        s[3] -= ux * slipFric * 0.42;
        s[5] -= uz * slipFric * 0.42;
        const dw = (slipFric * MASS * R) / INERTIA;
        wz += ux * dw * 0.65;
        wx -= uz * dw * 0.65;
      }
      const nhs = Math.hypot(s[3], s[5]);
      if (nhs > 1e-3) {
        const nh = Math.max(0, nhs - (BALL.ROLL_A * rollAMul + BALL.ROLL_K * rollKMul * nhs) * dt);
        const k = nh / nhs;
        s[3] *= k;
        s[5] *= k;
        const spinGrip = sc === 1 ? 0.64 : 1;
        const curl = s[6] * (BALL.ROLL_CURL ?? 0.085) * spinGrip * dt;
        if (Math.abs(curl) > 1e-9) {
          const cs = Math.cos(curl), sn = Math.sin(curl);
          const rx = s[3] * cs - s[5] * sn;
          s[5] = s[3] * sn + s[5] * cs;
          s[3] = rx;
        }
      }
      wz = wz * 0.8 + (s[3] / R) * 0.2;
      wx = wx * 0.8 - (s[5] / R) * 0.2;
    } else {
      s[3] = 0; s[5] = 0;
      wx = 0; wz = 0;
    }
    if (hs > 0.25 && (windX !== 0 || windZ !== 0)) {
      s[3] += windX * 0.035 * dt;
      s[5] += windZ * 0.035 * dt;
    }
    s[0] += s[3] * dt;
    s[2] += s[5] * dt;
    s[1] = R;
    s[6] *= Math.exp(-2.8 * dt);
    wy = s[6] * SPIN_RAD;
    s[7] = 0;
  } else {
    const vx = s[3], vy = s[4], vz = s[5], spinY = s[6], lift = s[7];
    const rvx = vx - windX, rvy = vy, rvz = vz - windZ;
    const rsp = Math.hypot(rvx, rvy, rvz);
    const totalSpin = Math.abs(spinY * SPIN_RAD) + Math.abs(wx) + Math.abs(wz);
    const reynolds = rsp > 18 ? (0.89 + 0.11 * Math.exp(-(rsp - 18) * 0.14)) : (1 + Math.min(0.10, rsp * 0.002));
    const spinParam = clamp((totalSpin * R) / Math.max(1.2, rsp), 0, 1.25);
    const highAltSpinDrag = s[1] > 2.2 ? (1 + spinParam * 0.42) : (1 + spinParam * 0.22);
    const drag = BALL.DRAG * rho * reynolds * highAltSpinDrag * rsp;
    const rhs = Math.hypot(rvx, rvz);
    const magnusScale = BALL.MAGNUS * rho * (1 + Math.min(0.28, rsp * 0.008));
    const magVert3D = clamp(-(wz * rvx - wx * rvz) * BALL.MAGNUS_3D * (s[1] > 2.5 ? 0.34 : 0.26), -9.0, 9.0);
    let knuckX = 0, knuckY = 0, knuckZ = 0;
    if (rsp > 22 && totalSpin < 4.5 && rhs > 2) {
      const ph = s[0] * 0.85 + s[2] * 0.65 + s[1] * 1.4;
      const amp = clamp((rsp - 22) / 10, 0, 1) * (1 - totalSpin / 4.5) * 1.85;
      knuckX = (-rvz / rhs) * Math.sin(ph * 3.1) * amp;
      knuckZ = (rvx / rhs) * Math.sin(ph * 3.1) * amp;
      knuckY = Math.cos(ph * 2.4) * amp * 0.55;
    }

    const ax = -drag * rvx - rvz * spinY * magnusScale + knuckX;
    const az = -drag * rvz + rvx * spinY * magnusScale + knuckZ;
    const ay = -drag * rvy - BALL.G + lift * BALL.LIFT * rho * rhs + magVert3D + knuckY;

    s[3] += ax * dt;
    s[4] += ay * dt;
    s[5] += az * dt;
    s[0] += s[3] * dt;
    s[1] += s[4] * dt;
    s[2] += s[5] * dt;

    const distSpinDecay = BALL.SPIN_DECAY * (1 + Math.min(0.65, rsp * 0.022));
    const d = Math.exp(-distSpinDecay * dt);
    s[6] *= d;
    s[7] *= d;
    wx *= d;
    wy = s[6] * SPIN_RAD;
    wz *= d;

    if (s[1] <= R) {
      s[1] = R;
      if (s[4] < 0) {
        if (s[4] > -1.3) {
          s[4] = 0;
          wz = s[3] / R;
          wx = -s[5] / R;
        } else {
          bounce = -s[4];
          const e = BALL.REST * restMul;
          const jN = MASS * (1 + e) * bounce;
          s[4] = bounce * e;

          const slipX = s[3] - wz * R;
          const slipZ = s[5] + wx * R;
          const slipSp = Math.hypot(slipX, slipZ);
          const mu = (slipSp < 1.2 ? BALL.STATIC_MU : BALL.KINETIC_MU) * (sc === 1 ? 0.68 : sc === 2 ? 1.15 : 1);
          const jTMax = mu * jN;
          const reqJ = slipSp / (1 / MASS + (R * R) / INERTIA);
          const jT = Math.min(jTMax, reqJ * 0.52);
          if (slipSp > 1e-4 && jT > 0) {
            const ux = slipX / slipSp, uz = slipZ / slipSp;
            s[3] -= (jT / MASS) * ux;
            s[5] -= (jT / MASS) * uz;
            wz += (jT * R * ux) / INERTIA;
            wx -= (jT * R * uz) / INERTIA;
          }

          const hsPost = Math.hypot(s[3], s[5]);
          const hydroSkim = (sc === 1 && hsPost > 14) ? 1.07 : 1;
          const fric = clamp(BALL.BOUNCE_FRICTION * bFricMul * hydroSkim, 0.70, 0.96);
          s[3] *= fric;
          s[5] *= fric;
          if (hsPost > 0.5 && Math.abs(s[6]) > 0.05) {
            const nx = -s[5] / hsPost, nz = s[3] / hsPost;
            const wetBite = sc === 1 ? 0.45 : 1;
            const kick = s[6] * (BALL.BOUNCE_SPIN_TRANSFER ?? 0.24) * wetBite * Math.min(1.6, bounce * 0.22);
            s[3] += nx * kick;
            s[5] += nz * kick;
          }
          if (hsPost > 0.5 && Math.abs(s[7]) > 0.03) {
            const forwardKick = 1 - clamp(s[7] * 0.14, -0.1, 0.1);
            s[3] *= forwardKick;
            s[5] *= forwardKick;
          }
          s[6] *= 0.56;
          wy = s[6] * SPIN_RAD;
          s[7] *= 0.34;
        }
      }
    }
  }
  if (has3D) {
    s[12] = wx;
    s[13] = wy;
    s[14] = wz;
  }
  return bounce;
}

function jsCollideGoalArr(b, px, py, pz) {
  let ev = 0;
  const s = b[0] >= 0 ? 1 : -1;
  const gx = s * HL;
  if (Math.abs(b[0] - gx) > 4.2 && Math.abs(px - gx) > 4.2) return 0;
  if (Math.abs(b[2]) > GOAL_HW + 3.2 && Math.abs(pz) > GOAL_HW + 3.2) return 0;
  const minD = R + POST_R;

  const POST_REST = 0.78;
  const POST_FRIC = 0.09;
  const invE = 1 + POST_REST;

  // 1) Top-corner 3D spherical joins (post meets crossbar)
  for (let k = -1; k <= 1; k += 2) {
    const cz = k * GOAL_HW;
    const dx = b[0] - gx, dy = b[1] - GOAL_H, dz = b[2] - cz;
    const d = Math.hypot(dx, dy, dz);
    if (d < minD && d > 1e-6 && (b[1] >= GOAL_H - POST_R * 0.5 || Math.abs(b[2]) >= GOAL_HW - POST_R * 0.5)) {
      const nx = dx / d, ny = dy / d, nz = dz / d;
      const vn = b[3] * nx + b[4] * ny + b[5] * nz;
      if (vn < 0) {
        const vtx = b[3] - vn * nx, vty = b[4] - vn * ny, vtz = b[5] - vn * nz;
        b[3] = vtx * (1 - POST_FRIC) + (vn - invE * vn) * nx;
        b[4] = vty * (1 - POST_FRIC) + (vn - invE * vn) * ny;
        b[5] = vtz * (1 - POST_FRIC) + (vn - invE * vn) * nz;
        b[6] = clamp(b[6] * 0.35 + (vtz * nx - vtx * nz) * 0.05, -1.8, 1.8);
        if (b.length >= 15) b[13] = b[6] * SPIN_RAD;
        b[7] = clamp(b[7] * 0.25 - vty * 0.02, -0.35, 0.35);
        b[9] = -vn;
        ev = 2;
      }
      b[0] = gx + nx * minD;
      b[1] = GOAL_H + ny * minD;
      b[2] = cz + nz * minD;
    }
  }

  // 2) Swept vertical posts (cylindrical normal in X-Z plane)
  if (b[1] < GOAL_H + POST_R || py < GOAL_H + POST_R) {
    const segX = b[0] - px, segZ = b[2] - pz;
    const segLen2 = segX * segX + segZ * segZ;
    for (let k = -1; k <= 1; k += 2) {
      const cz = k * GOAL_HW;
      const t = segLen2 > 1e-9 ? clamp(((gx - px) * segX + (cz - pz) * segZ) / segLen2, 0, 1) : 1;
      const cx = px + segX * t, czAt = pz + segZ * t, cyAt = lerp(py, b[1], t);
      if (cyAt < GOAL_H) {
        const dx = cx - gx, dz = czAt - cz;
        const d = Math.hypot(dx, dz);
        if (d < minD && d > 1e-6) {
          const nx = dx / d, nz = dz / d;
          const vn = b[3] * nx + b[5] * nz;
          if (vn < 0) {
            const vt = b[3] * (-nz) + b[5] * nx;
            b[3] -= invE * vn * nx + POST_FRIC * vt * (-nz);
            b[5] -= invE * vn * nz + POST_FRIC * vt * nx;
            b[4] *= 0.96;
            b[6] = clamp(b[6] * 0.36 + vt * 0.062, -1.8, 1.8);
            if (b.length >= 15) b[13] = b[6] * SPIN_RAD;
            b[7] *= 0.30;
            b[9] = -vn;
            ev = 1;
          }
          b[0] = gx + nx * minD;
          b[2] = cz + nz * minD;
        }
      }
    }
  }

  // 3) Swept horizontal crossbar (cylindrical normal in X-Y plane)
  if (Math.abs(b[2]) < GOAL_HW + POST_R || Math.abs(pz) < GOAL_HW + POST_R) {
    const segX = b[0] - px, segY = b[1] - py;
    const segLen2 = segX * segX + segY * segY;
    const t = segLen2 > 1e-9 ? clamp(((gx - px) * segX + (GOAL_H - py) * segY) / segLen2, 0, 1) : 1;
    const cx = px + segX * t, cy = py + segY * t, cz = lerp(pz, b[2], t);
    if (Math.abs(cz) < GOAL_HW) {
      const dx = cx - gx, dy = cy - GOAL_H;
      const d = Math.hypot(dx, dy);
      if (d < minD && d > 1e-6) {
        const nx = dx / d, ny = dy / d;
        const vn = b[3] * nx + b[4] * ny;
        if (vn < 0) {
          const vt = b[3] * (-ny) + b[4] * nx;
          const underside = ny < -0.22;
          const barInvE = underside ? 1.72 : 1.80;
          const barFric = underside ? 0.11 : 0.08;
          b[3] -= barInvE * vn * nx + barFric * vt * (-ny);
          b[4] -= barInvE * vn * ny + barFric * vt * nx;
          if (underside) {
            b[4] = Math.min(b[4], -Math.max(2.2, Math.abs(vn) * 0.58));
            b[3] += s * Math.max(0, s * b[3] * 0.08);
          }
          b[5] *= 0.96;
          b[6] *= 0.40;
          if (b.length >= 15) b[13] = b[6] * SPIN_RAD;
          b[7] = clamp(b[7] * 0.24 - vt * (underside ? 0.042 : 0.028), -0.44, 0.44);
          b[9] = -vn;
          ev = 2;
        }
        b[0] = gx + nx * minD;
        b[1] = GOAL_H + ny * minD;
      }
    }
  }

  const depth = s * (b[0] - gx);
  const pdepth = s * (px - gx);
  if ((b[8] | 0) === s) {
    if (depth > GOAL_D - R) {
      b[0] = gx + s * (GOAL_D - R);
      if (s * b[3] > 0) {
        b[9] = Math.abs(b[3]);
        b[3] *= -0.10; b[4] *= 0.42; b[5] *= 0.34;
        b[6] *= 0.3;
        ev = 3;
      }
    }
    if (Math.abs(b[2]) > GOAL_HW - R) {
      const k = b[2] > 0 ? 1 : -1;
      b[2] = k * (GOAL_HW - R);
      if (b[5] * k > 0) {
        b[9] = Math.abs(b[5]);
        b[5] *= -0.10; b[3] *= 0.34;
        ev = 3;
      }
    }
    if (b[1] > GOAL_H - R) {
      b[1] = GOAL_H - R;
      if (b[4] > 0) {
        b[9] = Math.abs(b[4]);
        b[4] *= -0.10;
        ev = 3;
      }
    }
    if (depth < -0.4) b[8] = 0;
  } else if (depth > 0 && depth < GOAL_D && Math.abs(b[2]) < GOAL_HW && b[1] < GOAL_H) {
    if (pdepth <= 0) {
      b[8] = s;
    } else if (Math.abs(pz) >= GOAL_HW) {
      const k = pz > 0 ? 1 : -1;
      b[2] = k * (GOAL_HW + R);
      b[5] = -b[5] * 0.2;
      b[3] *= 0.5;
      ev = 3;
    } else if (py >= GOAL_H) {
      b[1] = GOAL_H + R;
      b[4] = Math.abs(b[4]) * 0.2;
      b[3] *= 0.6; b[5] *= 0.6;
      ev = 3;
    } else {
      b[0] = gx + s * (GOAL_D + R);
      b[3] = -b[3] * 0.2;
      ev = 3;
    }
  }
  return ev;
}

function jsStepBallSubsteps(buf, nSub, dt, sc, limX, limZ, windX = 0, windZ = 0, airDensity = 1, localRestMul = 1, localDragMul = 1, localRollMul = 1) {
  let lastEv = 0, maxHit = 0, maxBounce = 0;
  const h = dt / Math.max(1, nSub);
  if (buf.length >= 15 && buf[12] === 0 && buf[13] === 0 && buf[14] === 0 && (buf[6] || buf[7])) {
    jsSyncSpin3DBuf(buf);
  }
  buf[9] = 0;
  for (let i = 0; i < nSub; i++) {
    const px = buf[0], py = buf[1], pz = buf[2];
    const bounce = jsStepBallArr(buf, h, sc, windX, windZ, airDensity, localRestMul, localDragMul, localRollMul);
    if (bounce > maxBounce) maxBounce = bounce;
    const g = jsCollideGoalArr(buf, px, py, pz);
    if (g > 0) {
      lastEv = g;
      if (buf[9] > maxHit) maxHit = buf[9];
    }
    if (Math.abs(buf[0]) > limX && buf[1] < 1.1 && (buf[8] | 0) === 0) {
      const sgn = buf[0] >= 0 ? 1 : -1;
      buf[0] = sgn * limX;
      if (buf[3] * sgn > 0) {
        buf[3] *= -0.42;
        buf[5] *= 0.88;
        buf[6] = clamp(buf[6] - sgn * buf[5] * 0.04, -1.6, 1.6);
        if (buf.length >= 15) buf[13] = buf[6] * SPIN_RAD;
        buf[7] *= 0.25;
      }
    }
    if (Math.abs(buf[2]) > limZ && buf[1] < 1.1) {
      const sgn = buf[2] >= 0 ? 1 : -1;
      buf[2] = sgn * limZ;
      if (buf[5] * sgn > 0) {
        buf[5] *= -0.42;
        buf[3] *= 0.88;
        buf[6] = clamp(buf[6] + sgn * buf[3] * 0.04, -1.6, 1.6);
        if (buf.length >= 15) buf[13] = buf[6] * SPIN_RAD;
        buf[7] *= 0.25;
      }
    }
  }
  buf[9] = maxHit;
  buf[10] = lastEv;
  buf[11] = maxBounce;
}

function jsComputeReception(inBuf, out) {
  const by = inBuf[1];
  const bvx = inBuf[3], bvy = inBuf[4], bvz = inBuf[5];
  const spinY = inBuf[6];
  const pvx = inBuf[7], pvz = inBuf[8];
  const controlStat = clamp(inBuf[9], 20, 99);
  const receiveAngle = inBuf[10];
  const diff = inBuf[11];
  const firstTouchKnock = inBuf[12] > 0.5;
  const enemyShot = inBuf[13] > 0.5;
  const surf = inBuf.length >= 15 ? (inBuf[14] | 0) : 0;
  const partHint = inBuf.length >= 16 ? (inBuf[15] | 0) : -1;

  const rvx = bvx - pvx, rvy = bvy, rvz = bvz - pvz;
  const relSpeed = Math.hypot(rvx, rvy, rvz);
  const cNorm = controlStat / 100;
  const dirX = Math.cos(receiveAngle), dirZ = Math.sin(receiveAngle);

  // 0=empeine, 1=interior, 2=pecho, 3=cabeza
  let bodyPart = partHint;
  if (bodyPart < 0 || bodyPart > 3) {
    const hSp = Math.hypot(rvx, rvz);
    const align = hSp > 0.5 ? Math.abs((rvx * dirX + rvz * dirZ) / hSp) : 1;
    if (by >= 1.50) bodyPart = 3;
    else if (by >= 0.96) bodyPart = 2;
    else if (by >= 0.34 || align < 0.72 || (!firstTouchKnock && relSpeed < 13)) bodyPart = 1;
    else bodyPart = 0;
  }
  const partRest = bodyPart === 0 ? 0.66 : bodyPart === 1 ? 0.40 : bodyPart === 2 ? 0.28 : 0.62;
  const partSteer = bodyPart === 1 ? 0.94 : bodyPart === 2 ? 0.80 : bodyPart === 0 ? 0.72 : 0.76;
  const wetPenalty = surf === 1 ? 0.095 : surf === 2 ? 0.115 : 0;

  const baseCushion = (1 - partRest * 0.68) * 0.55 + cNorm * 0.46;
  const cushion = clamp(baseCushion - Math.max(0, diff) * 0.14 - (enemyShot ? 0.22 : 0) - wetPenalty, 0.12, 0.92);
  const reboundCoeff = clamp((1 - cushion) * (0.72 + partRest * 0.56), 0.14, 0.96);

  let nvx, nvy, nvz, nspin, bounceDur, looseFlag, touchDist;
  if (firstTouchKnock) {
    const knockBonus = bodyPart === 0 ? 1.18 : bodyPart === 1 ? 0.98 : 0.92;
    const knockSp = Math.min(10.2, (Math.hypot(pvx, pvz) * 1.15 + 1.8 + cNorm * 0.9) * knockBonus);
    nvx = dirX * knockSp + rvx * reboundCoeff * 0.20;
    nvz = dirZ * knockSp + rvz * reboundCoeff * 0.20;
    nvy = by > 0.42 ? clamp(Math.abs(bvy) * (partRest * 0.34) + 0.38, 0, 1.55) : 0;
    nspin = spinY * 0.25;
    bounceDur = clamp(0.14 + (1 - cNorm) * 0.10 + wetPenalty * 0.4, 0.11, 0.30);
    looseFlag = (surf > 0 && relSpeed > 18 && cNorm < 0.62) ? 1 : 0;
    touchDist = 0.58 + (bodyPart === 0 ? 0.10 : 0) + wetPenalty * 0.8;
  } else if (diff < 1) {
    const horizRel = Math.hypot(rvx, rvz);
    const wetSlip = surf === 1 ? 1.24 : surf === 2 ? 1.18 : 1;
    const bounceMag = horizRel * reboundCoeff * wetSlip * (0.44 + (by > 0.45 ? 0.12 : 0));
    const orientSpeed = Math.hypot(pvx, pvz) * (0.85 + cNorm * 0.18) + Math.min(2.8, horizRel * (0.20 + partRest * 0.14) * cNorm);
    const relNx = horizRel > 1e-4 ? rvx / horizRel : dirX;
    const relNz = horizRel > 1e-4 ? rvz / horizRel : dirZ;
    const blend = clamp((0.35 + cNorm * 0.52) * partSteer, 0.22, 0.94);
    nvx = dirX * orientSpeed + ((relNx * (1 - blend) + dirX * blend) * bounceMag);
    nvz = dirZ * orientSpeed + ((relNz * (1 - blend) + dirZ * blend) * bounceMag);
    const impactY = Math.abs(bvy);
    if (bodyPart === 2) {
      nvy = clamp(impactY * 0.18 + 0.25, 0, 1.05);
    } else if (bodyPart === 3) {
      nvy = clamp(impactY * 0.42 + relSpeed * 0.12, 0.25, 2.25);
    } else if (by > 0.36 || impactY > 2.2 || (relSpeed > 9 && cNorm < 0.86) || surf > 0) {
      nvy = clamp(impactY * reboundCoeff * 0.48 + relSpeed * reboundCoeff * 0.14, 0.22, 2.35);
    } else {
      nvy = 0;
    }
    nspin = spinY * (bodyPart === 2 ? 0.16 : bodyPart === 1 ? 0.22 : 0.32);
    bounceDur = clamp(0.06 + (relSpeed * (1.15 - cNorm)) * 0.016 + (nvy > 0.2 ? 0.07 : 0) + wetPenalty * 0.35, 0.06, 0.38);
    looseFlag = ((relSpeed > (surf > 0 ? 15.8 : 19) && cNorm < 0.72) || (bodyPart === 0 && relSpeed > 21 && cNorm < 0.78)) ? 1 : 0;
    touchDist = clamp(0.26 + bounceMag * 0.15 + (bodyPart === 0 ? 0.07 : bodyPart === 2 ? -0.04 : 0), 0.24, 1.12);
  } else {
    const k = clamp(((diff - 1) * 0.46 + 0.18 + (1 - cNorm) * 0.14 + wetPenalty * 0.5) * (0.72 + partRest * 0.58), 0.18, 0.76);
    const horizRel = Math.hypot(rvx, rvz);
    const rnx = horizRel > 1e-4 ? -rvx / horizRel : -dirX;
    const rnz = horizRel > 1e-4 ? -rvz / horizRel : -dirZ;
    const deflectSp = relSpeed * k;
    nvx = pvx * 0.42 + rnx * deflectSp;
    nvz = pvz * 0.42 + rnz * deflectSp;
    const vyPart = bodyPart === 2 ? 0.18 : bodyPart === 3 ? 0.55 : bodyPart === 0 ? 0.44 : 0.28;
    nvy = clamp(Math.abs(bvy) * (vyPart + (1 - cNorm) * 0.16) + (by > 0.45 ? 0.65 : 0.15), 0, 3.4);
    nspin = spinY * 0.22;
    bounceDur = 0;
    looseFlag = 1;
    touchDist = 0.55;
  }

  out[0] = nvx; out[1] = nvy; out[2] = nvz; out[3] = nspin;
  out[4] = bounceDur; out[5] = looseFlag; out[6] = relSpeed; out[7] = touchDist;
  if (out.length >= 9) out[8] = bodyPart;
  if (out.length >= 10) out[9] = partRest;
}

function jsResolvePlayerCollisions(pBuf, count, outPairs, maxPairs) {
  const S = 16;
  const ITERS = 4;
  const SLOP = 0.015;
  let pairCount = 0;
  for (let i = 0; i < count; i++) {
    const o = i * S;
    pBuf[o + 13] = 0; pBuf[o + 14] = 0; pBuf[o + 15] = 0;
  }
  for (let iter = 0; iter < ITERS; iter++) {
    const relax = iter === 0 ? 1.0 : 0.78;
    let anyOverlap = false;
    for (let i = 0; i < count; i++) {
      const oa = i * S;
      const rA = pBuf[oa + 5], hA = pBuf[oa + 6], mA = Math.max(45, pBuf[oa + 7]);
      const fixA = pBuf[oa + 9] > 0.5;
      for (let j = i + 1; j < count; j++) {
        const ob = j * S;
        const rB = pBuf[ob + 5], hB = pBuf[ob + 6], mB = Math.max(45, pBuf[ob + 7]);
        const fixB = pBuf[ob + 9] > 0.5;
        const yA = pBuf[oa + 1], yB = pBuf[ob + 1];
        if (yA > yB + hB || yB > yA + hA) continue;
        const dx = pBuf[ob] - pBuf[oa];
        const dz = pBuf[ob + 2] - pBuf[oa + 2];
        const rSum = rA + rB;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rSum * rSum) continue;
        let nx, nz, d;
        if (d2 < 1e-8) {
          const ang = i * 2.3999632 + j * 1.1;
          nx = Math.cos(ang);
          nz = Math.sin(ang);
          d = 0;
        } else {
          d = Math.sqrt(d2);
          nx = dx / d;
          nz = dz / d;
        }
        const pen = rSum - d;
        if (pen <= SLOP && iter > 0) continue;
        anyOverlap = true;
        const invA = fixA ? 0 : 1 / mA;
        const invB = fixB ? 0 : 1 / mB;
        const invSum = invA + invB;
        if (invSum <= 0) continue;

        const sepBiasA = invA / invSum, sepBiasB = invB / invSum;
        const corr = (iter === 0 ? pen : Math.max(0, pen - SLOP)) * relax;
        pBuf[oa] -= nx * corr * sepBiasA;
        pBuf[oa + 2] -= nz * corr * sepBiasA;
        pBuf[ob] += nx * corr * sepBiasB;
        pBuf[ob + 2] += nz * corr * sepBiasB;

        if (iter > 0) continue;

        const rvx = pBuf[ob + 3] - pBuf[oa + 3];
        const rvz = pBuf[ob + 4] - pBuf[oa + 4];
        const vn = rvx * nx + rvz * nz;
        const rivals = (pBuf[oa + 10] | 0) !== (pBuf[ob + 10] | 0);

        if (rivals && !fixA && !fixB && pen > 0.08 && vn > -0.85) {
          const strA0 = Math.max(30, pBuf[oa + 8]) * (pBuf[oa + 12] > 0.5 ? 1.32 : 1) * (mA / 78);
          const strB0 = Math.max(30, pBuf[ob + 8]) * (pBuf[ob + 12] > 0.5 ? 1.32 : 1) * (mB / 78);
          const pushA = clamp(strB0 / (strA0 + strB0), 0.18, 0.82);
          const pushB = 1 - pushA;
          const shove = Math.min(1.4, pen * 3.8);
          pBuf[oa + 14] -= nx * shove * pushA;
          pBuf[oa + 15] -= nz * shove * pushA;
          pBuf[ob + 14] += nx * shove * pushB;
          pBuf[ob + 15] += nz * shove * pushB;
          pBuf[oa + 13] = Math.max(pBuf[oa + 13], clamp(pen * 0.24 * pushA, 0, 0.16));
          pBuf[ob + 13] = Math.max(pBuf[ob + 13], clamp(pen * 0.24 * pushB, 0, 0.16));
        }

        if (vn < 0) {
          const rest = -vn < 0.9 ? 0.0 : (rivals ? 0.36 : 0.16);
          const jNorm = Math.min(18.0, -(1 + rest) * vn / invSum);

          pBuf[oa + 3] -= jNorm * invA * nx;
          pBuf[oa + 4] -= jNorm * invA * nz;
          pBuf[ob + 3] += jNorm * invB * nx;
          pBuf[ob + 4] += jNorm * invB * nz;

          const tx = -nz, tz = nx;
          const vt = rvx * tx + rvz * tz;
          const mu = rivals ? 0.22 : 0.13;
          const maxTan = jNorm * mu;
          const jTan = clamp(-vt / invSum, -maxTan, maxTan);
          pBuf[oa + 3] -= jTan * invA * tx;
          pBuf[oa + 4] -= jTan * invA * tz;
          pBuf[ob + 3] += jTan * invB * tx;
          pBuf[ob + 4] += jTan * invB * tz;

          if (rivals && -vn > 1.35 && Math.abs(vt) < 1.5) {
            const glanceSign = vt >= 0 ? 1 : -1;
            const glance = Math.min(1.45, (-vn - 1.0) * 0.30) * glanceSign;
            pBuf[oa + 3] -= tx * glance * sepBiasA;
            pBuf[oa + 4] -= tz * glance * sepBiasA;
            pBuf[ob + 3] += tx * glance * sepBiasB;
            pBuf[ob + 4] += tz * glance * sepBiasB;
          }

          if (rivals && !fixA && !fixB && -vn > 0.85) {
            const momA = Math.max(0, pBuf[oa + 3] * nx + pBuf[oa + 4] * nz) * mA;
            const momB = Math.max(0, -(pBuf[ob + 3] * nx + pBuf[ob + 4] * nz)) * mB;
            const strA = Math.max(30, pBuf[oa + 8]) * (pBuf[oa + 12] > 0.5 ? 1.32 : 1) * (mA / 78) + momA * 0.075;
            const strB = Math.max(30, pBuf[ob + 8]) * (pBuf[ob + 12] > 0.5 ? 1.32 : 1) * (mB / 78) + momB * 0.075;
            const impact = -vn;
            const ratioA = clamp(strB / (strA + strB), 0.14, 0.86);
            const ratioB = 1 - ratioA;
            const imbScale = 0.11 + Math.min(0.08, impact * 0.012);
            const imbA = clamp((impact - 0.8) * imbScale * ratioA, 0, 0.58);
            const imbB = clamp((impact - 0.8) * imbScale * ratioB, 0, 0.58);
            if (imbA > 0.04) {
              pBuf[oa + 13] = Math.max(pBuf[oa + 13], imbA);
              pBuf[oa + 14] -= nx * impact * ratioA * 0.68;
              pBuf[oa + 15] -= nz * impact * ratioA * 0.68;
            }
            if (imbB > 0.04) {
              pBuf[ob + 13] = Math.max(pBuf[ob + 13], imbB);
              pBuf[ob + 14] += nx * impact * ratioB * 0.68;
              pBuf[ob + 15] += nz * impact * ratioB * 0.68;
            }
            let spill = 0;
            if (pBuf[oa + 11] > 0.5 && imbA > 0.24 && ratioA > 0.51 && impact > 3.2) spill = 1;
            else if (pBuf[ob + 11] > 0.5 && imbB > 0.24 && ratioB > 0.51 && impact > 3.2) spill = 2;
            if (pairCount < maxPairs && impact > 1.75) {
              const po = pairCount * 4;
              outPairs[po] = i; outPairs[po + 1] = j; outPairs[po + 2] = impact; outPairs[po + 3] = spill;
              pairCount++;
            }
          }
        }
      }
    }
    if (!anyOverlap) break;
  }
  return pairCount;
}

const tmpArr = new Float64Array(15);
const tmpFlight = { range: 0, lateral: 0, time: 0 };

function jsFlight(speed, angle, spinY, lift, h0, hEnd) {
  const s = tmpArr;
  s[0] = 0; s[1] = h0; s[2] = 0;
  s[3] = speed * Math.cos(angle); s[4] = speed * Math.sin(angle); s[5] = 0;
  s[6] = spinY; s[7] = lift;
  jsSyncSpin3DBuf(s);
  const dt = 1 / 90;
  let t = 0;
  for (let i = 0; i < 700; i++) {
    const py = s[1];
    jsStepBallArr(s, dt, 0);
    t += dt;
    if ((s[4] <= 0 && s[1] <= hEnd && py >= s[1]) || s[1] <= R + 1e-3) break;
  }
  tmpFlight.range = s[0]; tmpFlight.lateral = s[2]; tmpFlight.time = t;
  return tmpFlight;
}

function jsAimVelocity(fx, fz, tx, tz, angle, spinY, lift, h0, hEnd, out) {
  const d = Math.hypot(tx - fx, tz - fz);
  let lo = 3, hi = 46, res = null;
  for (let i = 0; i < 18; i++) {
    const v = (lo + hi) * 0.5;
    res = jsFlight(v, angle, spinY, lift, h0, hEnd);
    if (Math.hypot(res.range, res.lateral) < d) lo = v; else hi = v;
  }
  const speed = (lo + hi) * 0.5;
  res = jsFlight(speed, angle, spinY, lift, h0, hEnd);
  const yaw = Math.atan2(tz - fz, tx - fx) - Math.atan2(res.lateral, res.range);
  const ch = Math.cos(angle) * speed;
  out[0] = Math.cos(yaw) * ch;
  out[1] = Math.sin(angle) * speed;
  out[2] = Math.sin(yaw) * ch;
  out[3] = speed;
  out[4] = res.time;
  out[5] = yaw;
}

const tmpH = { y: 0, lateral: 0, time: 0, reached: false };
function jsHeightAt(speed, elev, spinY, h0, D, lift) {
  const s = tmpArr;
  s[0] = 0; s[1] = h0; s[2] = 0;
  s[3] = speed * Math.cos(elev); s[4] = speed * Math.sin(elev); s[5] = 0;
  s[6] = spinY; s[7] = lift;
  jsSyncSpin3DBuf(s);
  if (s[1] <= R && s[4] <= 0) { s[1] = R; s[4] = 0; }
  const dt = 1 / 90;
  let t = 0;
  for (let i = 0; i < 400; i++) {
    jsStepBallArr(s, dt, 0);
    t += dt;
    if (s[0] >= D) {
      tmpH.y = s[1]; tmpH.lateral = s[2]; tmpH.time = t; tmpH.reached = true;
      return tmpH;
    }
    if (Math.abs(s[3]) < 0.3) break;
  }
  tmpH.y = s[1]; tmpH.lateral = s[2]; tmpH.time = t; tmpH.reached = false;
  return tmpH;
}

function jsSolveShot(D, speed, targetY, spinY, h0, lift, out) {
  let lo = -0.12, hi = 0.78, r = null;
  for (let i = 0; i < 16; i++) {
    const e = (lo + hi) * 0.5;
    r = jsHeightAt(speed, e, spinY, h0, D, lift);
    if (!r.reached || r.y < targetY) lo = e; else hi = e;
  }
  const elev = (lo + hi) * 0.5;
  r = jsHeightAt(speed, elev, spinY, h0, D, lift);
  out[0] = elev;
  out[1] = -Math.atan2(r.lateral, D);
  out[2] = r.time;
}

function jsPredictGoalCross(bIn, gx, maxT, out) {
  const s = tmpArr;
  for (let i = 0; i < 8; i++) s[i] = bIn[i];
  jsSyncSpin3DBuf(s);
  const sg = gx > 0 ? 1 : -1;
  if (sg * s[3] <= 0.5) return false;
  const dt = 1 / 120;
  for (let t = 0; t < maxT; t += dt) {
    const px = s[0], py = s[1], pz = s[2];
    jsStepBallArr(s, dt, 0);
    if (sg * (s[0] - gx) >= 0) {
      const k = (gx - px) / (s[0] - px || 1e-9);
      out[0] = pz + (s[2] - pz) * k;
      out[1] = py + (s[1] - py) * k;
      out[2] = t + dt * k;
      return true;
    }
    if (Math.hypot(s[3], s[5]) < 0.2) return false;
  }
  return false;
}

function jsPredictTrajectory(bIn, nPts, predDt, sub, outX, outY, outZ, sc = 0) {
  const s = tmpArr;
  for (let i = 0; i < 8; i++) s[i] = bIn[i];
  jsSyncSpin3DBuf(s);
  const h = predDt / Math.max(1, sub);
  for (let i = 0; i < nPts; i++) {
    outX[i] = s[0]; outY[i] = s[1]; outZ[i] = s[2];
    for (let k = 0; k < sub; k++) jsStepBallArr(s, h, sc);
  }
}

// ---------------------------------------------------------------------------
// 20 Nuevos Solvers JS deterministas (1:1 con physics_engine.hpp C++20)
// ---------------------------------------------------------------------------

function jsEvalPitchXt(u, v) {
  const nx = clamp((u + HL) / (2 * HL), 0, 0.9999) * 11;
  const nz = clamp((v + HW) / (2 * HW), 0, 0.9999) * 7;
  const ix = nx | 0;
  const iz = nz | 0;
  const fx = nx - ix;
  const fz = nz - iz;
  const v00 = XT_GRID[ix][iz];
  const v10 = XT_GRID[ix + 1][iz];
  const v01 = XT_GRID[ix][iz + 1];
  const v11 = XT_GRID[ix + 1][iz + 1];
  return lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fz);
}

function jsEvalShotXgPro(sx, sz, shotStat, dir, oppBuf, oppCount, out) {
  const gx = HL * dir;
  const dx = Math.abs(gx - sx);
  const d = Math.hypot(gx - sx, sz);
  const open = Math.abs(Math.atan2(GOAL_HW - sz, dx) - Math.atan2(-GOAL_HW - sz, dx));
  let blockers = 0, gkCoverage = 1;
  const segX = gx - sx, segZ = -sz, len2 = segX * segX + segZ * segZ;

  for (let i = 0; i < oppCount; i++) {
    const ox = oppBuf[i * 3], oz = oppBuf[i * 3 + 1], isGK = oppBuf[i * 3 + 2] > 0.5;
    const t = len2 > 1e-6 ? ((ox - sx) * segX + (oz - sz) * segZ) / len2 : 0;
    const tc = clamp(t, 0, 1);
    const px = sx + segX * tc, pz = sz + segZ * tc;
    const distSeg = Math.hypot(ox - px, oz - pz);
    if (isGK) {
      if (tc > 0.15 && distSeg < 2.2) gkCoverage = clamp(0.68 + distSeg * 0.14, 0.66, 1);
    } else if (distSeg < 1.0 && t > 0.03 && t < 0.95) {
      blockers++;
    }
  }
  let xg = clamp(open / 1.1, 0, 1) * Math.exp(-d / 17) * 1.62;
  xg *= Math.pow(0.55, blockers) * gkCoverage * (0.70 + shotStat / 330);
  out[0] = clamp(xg, 0, 0.95);
  out[1] = d;
  out[2] = open;
  out[3] = blockers;
}

function jsEvalPassLaneTensor(ax, az, bx, bz, ballSpeed, oppBuf, oppCount, out) {
  let risk = 0, minMargin = 9, biasDir = 0;
  const segX = bx - ax, segZ = bz - az;
  const len = Math.hypot(segX, segZ), len2 = len * len;
  const safeSp = Math.max(4, ballSpeed);

  for (let i = 0; i < oppCount; i++) {
    if (oppBuf[i * 4 + 3] > 0.5) continue;
    const ox = oppBuf[i * 4], oz = oppBuf[i * 4 + 1], topSp = Math.max(4, oppBuf[i * 4 + 2]);
    const t = len2 > 1e-6 ? clamp(((ox - ax) * segX + (oz - az) * segZ) / len2, 0, 1) : 0;
    const px = ax + segX * t, pz = az + segZ * t;
    const dPerp = Math.hypot(ox - px, oz - pz);
    const along = t * len;
    if (along < 1.2 && dPerp > 1.2) continue;
    const tb = along / safeSp;
    const to = Math.max(0, dPerp - 0.9) / (topSp * 0.85) + 0.18;
    const margin = to - tb;
    if (margin < minMargin) {
      minMargin = margin;
      const cross = segX * (oz - az) - segZ * (ox - ax);
      biasDir = cross >= 0 ? -1 : 1;
    }
    const k = margin < 0 ? 1 : margin < 0.35 ? 1 - margin / 0.35 : 0;
    if (k > risk) risk = k;
  }
  out[0] = risk;
  out[1] = minMargin;
  out[2] = biasDir;
}

function jsSolveThroughBallPro(px, pz, tx, tz, tvx, tvz, tTopSp, dir, power, oppBuf, oppCount, out) {
  const sp = Math.hypot(tvx, tvz);
  let rx = dir, rz = 0;
  if (sp > 1.4) {
    rx = (tvx / sp) * 0.72 + dir * 0.28;
    rz = (tvz / sp) * 0.72;
    const l = Math.hypot(rx, rz);
    if (l > 1e-6) { rx /= l; rz /= l; }
  }
  const lead = 3.8 + power * 10.5 + sp * 0.85;
  let x = tx + rx * lead;
  const z = clamp(tz + rz * lead, -HW + 2.2, HW - 2.2);
  x = dir > 0 ? Math.min(x, HL - 3.5) : Math.max(x, -HL + 3.5);

  const D = Math.hypot(x - px, z - pz);
  if (D < 5.5 || D > 52) return false;
  if ((x - px) * dir < -4) return false;

  const tm = Math.hypot(x - tx, z - tz) / (Math.max(4.5, tTopSp) * 0.92) + 0.18;
  let td = 9;
  for (let i = 0; i < oppCount; i++) {
    const ox = oppBuf[i * 4], oz = oppBuf[i * 4 + 1];
    const oSp = Math.max(4.5, oppBuf[i * 4 + 2]);
    const isGK = oppBuf[i * 4 + 3] > 0.5;
    const k = Math.hypot(x - ox, z - oz) / (oSp * 0.90) + (isGK ? 0.28 : 0);
    if (k < td) td = k;
  }
  out[0] = x; out[1] = z; out[2] = tm; out[3] = td - tm; out[4] = D;
  return true;
}

const SUP_ANGS = [-2.2, -1.4, -0.7, 0.7, 1.4, 2.2, Math.PI];
function jsScoreSupportRuns(px, pz, pAu, pAv, cx, cz, offsideU, dir, tempo, oppBuf, oppCount, out) {
  const a0 = dir > 0 ? 0 : Math.PI;
  const cu = cx * dir;
  const baseXt = jsEvalPitchXt(cu, cz * dir);
  let bestScore = -1e9, bestX = cx, bestZ = cz, found = false;

  for (let ai = 0; ai < SUP_ANGS.length; ai++) {
    const angOff = SUP_ANGS[ai];
    for (let r = 7.5; r <= 15.5; r += 4) {
      const x = cx + Math.cos(a0 + angOff) * r;
      const z = cz + Math.sin(a0 + angOff) * r;
      if (Math.abs(x) > HL - 2 || Math.abs(z) > HW - 2) continue;
      const u = x * dir, v = z * dir;
      if (u > offsideU - 0.5 && u > cu) continue;

      let laneMin = 9, nearOpp = 12;
      const segX = x - cx, segZ = z - cz, len2 = segX * segX + segZ * segZ;
      for (let k = 0; k < oppCount; k++) {
        const ox = oppBuf[k * 2], oz = oppBuf[k * 2 + 1];
        const dPoint = Math.hypot(ox - x, oz - z);
        if (dPoint < nearOpp) nearOpp = dPoint;
        if (len2 > 1e-6) {
          const t = ((ox - cx) * segX + (oz - cz) * segZ) / len2;
          if (t > 0.05 && t < 0.97) {
            const dSeg = Math.hypot(ox - (cx + segX * t), oz - (cz + segZ * t));
            if (dSeg < laneMin) laneMin = dSeg;
          }
        }
      }
      const openLane = clamp(laneMin / 4, 0, 1);
      const openSpot = Math.min(nearOpp, 8) / 8;
      const xtGain = (jsEvalPitchXt(u, v) - baseXt) * 1.4;
      const s = openLane * 1.05 + openSpot * 0.58 + xtGain -
        Math.hypot(u - pAu, v - pAv) / 25 - Math.hypot(x - px, z - pz) / 40 + ((u - cu) / 14) * 0.24 * tempo;
      if (s > bestScore) { bestScore = s; bestX = x; bestZ = z; found = true; }
    }
  }
  out[0] = bestX; out[1] = bestZ; out[2] = bestScore;
  return found;
}

function jsSolveFreeKickWall(bx, bz, targetZ, dir, shotStat, wallX, wallZ, out) {
  const gx = HL * dir;
  const distGoal = Math.hypot(gx - bx, targetZ - bz);
  const distWall = Math.hypot(wallX - bx, wallZ - bz);
  const tech = 0.76 + (clamp(shotStat, 40, 99) / 100) * 0.36;
  let strat = 0;
  let spin = -(targetZ >= 0 ? 1 : -1) * dir * 1.05 * tech;
  let lift = -0.26;
  let aimY = 1.65;
  let aimZBias = 0;

  if (distGoal > 25.5) {
    strat = 1; spin *= 0.25; lift = -0.34; aimY = 1.92;
  } else if (distGoal < 20.5 && distWall > 7.5 && Math.abs(bz) < 7) {
    strat = 2; spin *= 0.25; lift = -0.06; aimY = 0.22;
  } else {
    aimZBias = bz >= 0 ? -0.35 : 0.35;
    aimY = clamp(1.48 + (25 - distGoal) * 0.05, 1.35, 2.05);
  }
  out[0] = strat; out[1] = spin; out[2] = lift; out[3] = aimY; out[4] = aimZBias;
}

function jsSolveGkPositionPro(bx, bz, gx, dir, tacLine, weHavePoss, nearestDefDist, carrierIsOpp, out) {
  const dBG = Math.max(1, Math.hypot(bx - gx, bz));
  const central = Math.abs(bx - gx) / dBG;
  let r = Math.max(0.9, clamp(dBG * 0.13, 1, 7) * (0.3 + 0.7 * central));
  const ballU = bx * dir;
  if (ballU > 0 && weHavePoss) r = clamp(8 + tacLine * 8, 7, 16);
  let tx = gx + ((bx - gx) / dBG) * r;
  let tz = (bz / dBG) * r;
  let sprint = 0, rush = 0;
  if (carrierIsOpp) {
    const cu = bx * dir;
    const inDangerZone = cu < -HL + 24 && Math.abs(bz) < 16;
    if (inDangerZone && (nearestDefDist > 5.8 || (cu < -HL + BOX_D && nearestDefDist > 2.2))) {
      r = clamp(dBG - 3.4, 1, 7.5);
      tx = gx + ((bx - gx) / dBG) * r;
      tz = (bz / dBG) * r;
      sprint = 1; rush = 1;
    }
  }
  out[0] = tx; out[1] = tz; out[2] = sprint; out[3] = rush;
}

function jsSolveGkSavePro(gkPosZ, gkRating, gkReachMul, baseReact, ballX, ballY, ballZ, ballVx, ballVy, ballVz, dir, hitZ, hitY, out) {
  const bSpeed = Math.hypot(ballVx, ballVy, ballVz);
  const gx = -HL * dir;
  const dx = ballX - gx;
  const dist = Math.hypot(dx, ballZ - gkPosZ);
  const shotAng = Math.atan2(Math.abs(ballZ - hitZ), Math.max(1.0, Math.abs(dx)));
  const gNorm = clamp(gkRating / 100, 0.45, 0.99);
  const reactDiff = Math.pow(1 - gNorm, 1.35) * 0.38;
  const angDelay = Math.min(0.06, shotAng * 0.055);
  const distAdj = dist < 10.5 ? -0.045 : Math.min(0.05, (dist - 18.0) * 0.0025);
  const reactionSec = clamp(baseReact + reactDiff + angDelay + distAdj, 0.055, 0.48);
  const lat = Math.abs(hitZ - gkPosZ);
  const armReach = 1.95 * gkReachMul * (0.9 + gNorm * 0.14);
  const fastShot = bSpeed > 21.5;
  const cornerStretch = lat > armReach * 0.68 || hitY > 1.72;
  const shouldCatch = !fastShot && !cornerStretch && (gNorm * gkReachMul > 0.56);
  const side = Math.abs(hitZ) > 0.35 ? (hitZ >= 0 ? 1 : -1) : (ballVz >= 0 ? 1 : -1);
  const parryAng = Math.atan2(side * 0.85, dir * 0.52);
  const parrySp = clamp(bSpeed * 0.44 + 3.5, 6.5, 14.5);
  let diveType = 3;
  if (lat < 0.75 && hitY < 1.15) diveType = 0;
  else if (hitY < 0.9) diveType = 1;
  else if (hitY < 1.75) diveType = 2;

  out[0] = reactionSec; out[1] = shouldCatch ? 1 : 0;
  out[2] = Math.cos(parryAng) * parrySp; out[3] = clamp(1.4 + hitY * 0.65, 1, 4.2); out[4] = Math.sin(parryAng) * parrySp;
  out[5] = diveType;
}

function jsSolveTackleDuelPro(defRating, defStr, attDrib, attStr, attCtrl, approachCos, slide, shotBlock, hook, behind, ballFirst, ballGap, relSpeed, attShield, attFeint, attSprint, attSpeed, tackleQuality, tackleSkill, out, surf = 0) {
  const wet = surf === 1;
  const snow = surf === 2;
  const surfReach = slide ? (wet ? 1.14 : snow ? 1.05 : 1) : (wet ? 1.03 : 1);
  const reach = (slide ? 1.56 : 1.12) * surfReach * (shotBlock ? 1.22 : hook ? 1.08 : 1) * (approachCos < 0.25 ? 0.74 : approachCos > 0.78 ? 1.06 : 0.92);

  let prob = (slide ? 0.50 : 0.59) + (defRating - attDrib) * 0.0062 + (defStr - attStr) * 0.0022;
  prob += (ballFirst ? (slide ? 0.20 : 0.16) : (slide ? -0.18 : -0.12)) + approachCos * 0.08 + (hook ? 0.08 : 0) + (shotBlock ? 0.14 : 0);
  prob *= tackleQuality;
  if (behind) prob -= slide ? 0.28 : 0.20;
  if (attShield) prob -= 0.16 + (attStr - defStr) * 0.004;
  if (attFeint) prob -= slide ? 0.32 : 0.25;
  if (attSprint && attSpeed > 5.2) prob += 0.11 + Math.min(0.08, (attSpeed - 5.2) * 0.02);
  if (attSpeed > 7.2 && attCtrl < 70) prob += 0.05;
  if (wet) prob -= slide ? 0.065 : 0.03;
  else if (snow) prob -= slide ? 0.085 : 0.05;
  prob = clamp(prob * tackleSkill, 0.07, 0.92);

  const late = !ballFirst || ballGap > 0.40;
  const baseFoul = slide ? 0.18 : 0.065;
  const latePen = late ? (slide ? 0.26 : 0.14) : -0.035;
  const behindPen = behind ? (slide ? 0.34 : 0.24) : 0;
  const slipFoul = wet ? (slide ? 0.11 : 0.045) : snow ? (slide ? 0.08 : 0.04) : 0;
  let foulP = (baseFoul + behindPen + latePen + slipFoul +
    Math.max(0, relSpeed - 2.8) * (slide ? 0.032 : 0.022) -
    (defRating - 70) * 0.0032 - (hook ? 0.04 : 0)) * (shotBlock ? 0.32 : 1);
  foulP = clamp(foulP, 0.02, 0.86);

  let severity = 1;
  const recklessSlide = slide && ((behind && relSpeed > 4.2) || (late && behind && relSpeed > 3.2) || (wet && late && relSpeed > 5.6));
  const dogsoBehind = behind && relSpeed > 6.2 && late;
  if (recklessSlide || dogsoBehind) severity = 3;
  else if ((slide && (late || behind || wet || relSpeed > 3.4)) || (behind && late) || (late && relSpeed > 4.4)) severity = 2;
  out[0] = reach; out[1] = prob; out[2] = foulP; out[3] = severity;
}

function jsSolveShoulderDuel(nx, nz, avx, avz, bvx, bvz, massA, massB, strA, strB, shieldA, shieldB, aHasBall, out) {
  const rel = (bvx - avx) * nx + (bvz - avz) * nz;
  const impact = Math.max(0, -rel);
  const momA = Math.max(0, avx * nx + avz * nz) * massA;
  const momB = Math.max(0, -(bvx * nx + bvz * nz)) * massB;
  const effA = Math.max(30, strA) * (shieldA ? 1.26 : 1) * (massA / 78) + momA * 0.065;
  const effB = Math.max(30, strB) * (shieldB ? 1.26 : 1) * (massB / 78) + momB * 0.065;
  const ratioA = clamp(effB / (effA + effB), 0.16, 0.84);
  const ratioB = 1 - ratioA;
  const drainA = clamp((impact - 1) * 0.105 * ratioA, 0, 0.48);
  const drainB = clamp((impact - 1) * 0.105 * ratioB, 0, 0.48);
  out[0] = -nx * impact * ratioA * 0.52;
  out[1] = -nz * impact * ratioA * 0.52;
  out[2] = drainA;
  out[3] = drainB;
  out[4] = (aHasBall && drainA > 0.27 && ratioA > 0.53 && impact > 3.9) ? 1 : 0;
}

function jsSolveAerialDuelPro(physStat, strStat, heightMul, jumpH, jumping, jumpProg, dist, ballY, alignDot, manualJump, out) {
  const headBase = 1.78 * heightMul;
  const jumpBonus = jumping
    ? (18 + jumpH * 15 - Math.abs(jumpProg - 0.5) * 8)
    : Math.max(0, 4 - Math.abs(ballY - headBase) * 6);
  const facing = Math.max(0, alignDot) * 0.25;
  const heightBonus = (heightMul - 1) * 45;
  out[0] = (physStat + strStat) * 0.5 + jumpBonus + facing + heightBonus + (manualJump ? 5 : 0) - dist * 26;
  out[1] = jumping
    ? clamp(1.06 - Math.abs(jumpProg - 0.5) * 0.90 - Math.abs(ballY - (headBase + jumpH)) * 0.45, 0.55, 1.06)
    : 0.78;
}

function jsSolveFirstTouchPro(relSpeed, controlStat, press, ballY, playerSp, fatigue, balance, turfMoisture, passTarget, sameTeamPass, sprinting, shielding, enemyShot, out) {
  const wetSlip = turfMoisture * Math.max(0, relSpeed - 9.5) * 0.018;
  let diff = relSpeed / (10 + controlStat * 0.22) + press * 0.12 + (ballY > 0.6 ? 0.20 : 0) +
    (playerSp > 6.5 ? 0.10 : 0) + fatigue * 0.08 + wetSlip + (1 - clamp(balance, 0.25, 1)) * 0.28;
  if (passTarget) diff -= 0.28;
  else if (sameTeamPass) diff -= 0.12;
  if (sprinting) diff += 0.06;
  if (shielding) diff -= 0.08;
  if (enemyShot) diff += 0.50;
  out[0] = diff;
  out[1] = clamp(0.24 + controlStat * 0.004 - diff * 0.08, 0.24, 0.64);
  out[2] = wetSlip;
}

function jsEvalPressingTrap(carrierPresDist, carrierFacingAtkDot, carrierSpeed, ballU, tacLine, tacPressing, profPressers, counterpress, teamPressActive, out) {
  let lineReact = 0;
  if (carrierPresDist < 2.6 || carrierFacingAtkDot < 0.32) lineReact = 3.2;
  else if (carrierPresDist > 4.2 && carrierFacingAtkDot > 0.32) lineReact = -3.6;
  const trapZone = (ballU > -18 && ballU < 12 && carrierSpeed < 3.6) ? 1 : 0;
  const trapScore = clamp(trapZone * tacLine * tacPressing * (carrierFacingAtkDot < 0.2 ? 1.35 : 0.9), 0, 1.2);
  let n = clamp(Math.round(profPressers * (0.55 + tacPressing * 0.75)), 1, 3);
  if (counterpress) n = Math.max(n, 2);
  if (teamPressActive) n = Math.max(n, 3);
  if (ballU < -25) n = Math.max(n, 2);
  out[0] = lineReact; out[1] = trapScore; out[2] = n;
}

function jsSolveLocomotionTraction(x, z, turfGrip, vx, vz, mx, mz, agilityRegate, ctrlStat, hasBall, feinting, dt, out) {
  const wear = jsTurfWearAt(x, z);
  const grip = clamp(turfGrip * (1 - wear * 0.14), 0.64, 1.08);
  const curSp = Math.hypot(vx, vz);
  const align = curSp > 0.15 ? (vx * mx + vz * mz) / curSp : 1;
  const alignW = clamp((align + 0.35) / 1.05, 0, 1);
  const alignCurve = alignW * alignW * (3 - 2 * alignW);
  const targetScale = 0.74 + alignCurve * 0.26;
  let cutDamp = 1, balDrain = 0;
  if (align < 0.35 && curSp > 3.6 && !feinting) {
    const cutStr = Math.max(0, (0.35 - align) / 1.35) * Math.min(1, (curSp - 3.6) / 4.2);
    const plantRate = (hasBall ? 3.8 : 3.1) * cutStr * grip;
    cutDamp = Math.exp(-plantRate * dt);
    const agiSave = 0.55 + (agilityRegate + ctrlStat) / 360;
    balDrain = (cutStr * (1.16 - grip) * 2.4 / agiSave) * dt;
  }
  const spNorm = clamp(curSp / 7.5, 0, 1);
  const turnMul = (14.2 - 5.8 * spNorm + (ctrlStat / 100) * 2.4) * (0.75 + 0.25 * grip);
  out[0] = grip; out[1] = targetScale; out[2] = cutDamp; out[3] = balDrain; out[4] = turnMul;
}

function jsEvalMatchNerves(px, pz, matchTimeNorm, scoreDiffAbs, momentumAbs, composureStat, oppBuf, oppCount, out) {
  let press = 0;
  for (let i = 0; i < oppCount; i++) {
    const d = Math.hypot(oppBuf[i * 2] - px, oppBuf[i * 2 + 1] - pz);
    if (d < 3.2) press += 1 - d / 3.2;
  }
  press = Math.min(1.6, press);
  const late = clamp((matchTimeNorm - 0.7) * 1.5, 0, 0.4);
  const tight = scoreDiffAbs <= 1 ? 0.15 : 0;
  const comp = clamp(composureStat / 100, 0.35, 0.99);
  const nerv = clamp((press * 0.55 + late * (tight + momentumAbs * 0.12)) * (1.25 - comp * 0.5), 0, 1);
  out[0] = press; out[1] = nerv;
}

function jsEvalFatigueStep(stamina, fatigue, stamStat, speed, sprintBlend, sprinting, dt, out) {
  const rNorm = clamp(stamStat / 100, 0.35, 0.99);
  let nextStam = stamina;
  let nextFat = fatigue;
  if (sprinting && speed > 5) {
    nextStam = Math.max(0, stamina - dt * (0.072 - 0.044 * rNorm) * (0.85 + sprintBlend * 0.30));
    nextFat = Math.min(0.95, fatigue + dt * 0.0055 * (1.15 - rNorm * 0.45));
  } else {
    nextStam = Math.min(1, stamina + dt * (speed < 2 ? 0.050 : 0.026) * (1 - 0.40 * fatigue));
  }
  const crampRate = (fatigue > 0.72 && nextStam < 0.08) ? 0.08 * (1.15 - rNorm * 0.35) : 0;
  out[0] = nextStam; out[1] = nextFat; out[2] = crampRate;
}

function jsSolvePassGuidance(bx, bz, bvx, bvz, tx, tz, tvx, tvz, maxTurnRate, dt, out) {
  const hs = Math.hypot(bvx, bvz);
  const px = tx + tvx * 0.16, pz = tz + tvz * 0.16;
  const d = Math.hypot(px - bx, pz - bz);
  if (hs <= 2.2 || d <= 0.7 || d >= 34) {
    out[0] = bvx; out[1] = bvz; out[2] = 0; return;
  }
  const err = angDiff(Math.atan2(bvz, bvx), Math.atan2(pz - bz, px - bx));
  if (Math.abs(err) >= 0.44) {
    out[0] = bvx; out[1] = bvz; out[2] = 0; return;
  }
  const turn = clamp(err * 2.2 * dt, -maxTurnRate * dt, maxTurnRate * dt);
  const c = Math.cos(turn), s = Math.sin(turn);
  out[0] = bvx * c - bvz * s;
  out[1] = bvx * s + bvz * c;
  out[2] = turn;
}

function jsSolveFootContactPro(pvx, pvz, strStat, balance, bvx, bvy, bvz, aimAng, speed, elev, surfCode, power, spinSign, out) {
  const pwr = clamp(power, 0, 1);
  const bal = clamp(balance, 0.25, 1.05);
  const footMass = 1.35 + (clamp(strStat, 40, 99) / 100) * 0.45;
  const eRest = surfCode === 1 ? 0.62 : surfCode === 2 ? 0.70 : surfCode === 4 ? 0.54 : 0.74;
  const massFactor = (footMass * (1 + eRest)) / (footMass + MASS);
  const ca = Math.cos(aimAng), sa = Math.sin(aimAng);
  const ce = Math.cos(elev), se = Math.sin(elev);
  const dirX = ca * ce, dirY = se, dirZ = sa * ce;

  const bProj = bvx * dirX + bvy * dirY + bvz * dirZ;
  const targetRel = Math.max(0, speed - bProj * 0.16);
  const footSpeed = (targetRel / Math.max(0.5, massFactor)) * (0.94 + 0.06 * bal);
  const imp = massFactor * footSpeed;
  const outSpeed = clamp(imp * (0.95 + 0.08 * pwr), 2.5, 42);

  let latOff = 0, vertOff = 0;
  if (surfCode === 1) { latOff = (spinSign !== 0 ? spinSign : 1) * 0.028 * (0.5 + 0.5 * pwr); vertOff = -0.008; }
  else if (surfCode === 2) { latOff = (spinSign !== 0 ? spinSign : 1) * 0.036; vertOff = -0.006; }
  else if (surfCode === 3) { vertOff = -0.042; }
  else if (surfCode === 0) { vertOff = pwr > 0.75 ? 0.014 : -0.004; latOff = spinSign * 0.016; }
  else if (surfCode === 4) { vertOff = pwr > 0.5 ? 0.018 : -0.012; }

  const spinTorque = (outSpeed * MASS * 0.24) / INERTIA;
  const wy = -latOff * spinTorque * 0.16;
  const wTop = vertOff * spinTorque * 0.18;

  out[0] = dirX * outSpeed + pvx * 0.05;
  out[1] = dirY * outSpeed;
  out[2] = dirZ * outSpeed + pvz * 0.05;
  out[3] = -sa * wTop;
  out[4] = wy;
  out[5] = ca * wTop;
  out[6] = clamp(wy / SPIN_RAD, -1.65, 1.65);
  out[7] = clamp(-vertOff * 5.2, -0.45, 0.45);
}

// ---------------------------------------------------------------------------
// API unificada (despacha a C++20 N-API en Node.js y a TypedArray JS en navegador)
// ---------------------------------------------------------------------------

export function stepBallArr(buf, dt, sc = 0, windX = 0, windZ = 0, airDensity = 1, localRestMul = 1, localDragMul = 1, localRollMul = 1) {
  return native
    ? native.stepBall(buf, dt, sc, windX, windZ, airDensity, localRestMul, localDragMul, localRollMul)
    : jsStepBallArr(buf, dt, sc, windX, windZ, airDensity, localRestMul, localDragMul, localRollMul);
}

export function stepBallSubsteps(buf, nSub, dt, sc, limX, limZ, windX = 0, windZ = 0, airDensity = 1, localRestMul = 1, localDragMul = 1, localRollMul = 1) {
  if (native) native.stepBallSubsteps(buf, nSub, dt, sc, limX, limZ, windX, windZ, airDensity, localRestMul, localDragMul, localRollMul);
  else jsStepBallSubsteps(buf, nSub, dt, sc, limX, limZ, windX, windZ, airDensity, localRestMul, localDragMul, localRollMul);
}

export function collideGoalArr(buf, px, py, pz) {
  return native ? native.collideGoal(buf, px, py, pz) : jsCollideGoalArr(buf, px, py, pz);
}

export function computeReceptionArr(inBuf, outBuf) {
  if (native) native.computeReception(inBuf, outBuf);
  else jsComputeReception(inBuf, outBuf);
}

export function resolvePlayerCollisionsArr(pBuf, count, outPairs, maxPairs) {
  return native
    ? native.resolvePlayerCollisions(pBuf, count, outPairs, maxPairs)
    : jsResolvePlayerCollisions(pBuf, count, outPairs, maxPairs);
}

export function aimVelocityArr(fx, fz, tx, tz, angle, spinY, lift, h0, hEnd, outBuf) {
  if (native) native.aimVelocity(fx, fz, tx, tz, angle, spinY, lift, h0, hEnd, outBuf);
  else jsAimVelocity(fx, fz, tx, tz, angle, spinY, lift, h0, hEnd, outBuf);
}

export function solveShotArr(D, speed, targetY, spinY, h0, lift, outBuf) {
  if (native) native.solveShot(D, speed, targetY, spinY, h0, lift, outBuf);
  else jsSolveShot(D, speed, targetY, spinY, h0, lift, outBuf);
}

export function predictGoalCrossArr(bIn, gx, maxT, outBuf) {
  return native
    ? native.predictGoalCross(bIn, gx, maxT, outBuf)
    : jsPredictGoalCross(bIn, gx, maxT, outBuf);
}

export function predictTrajectoryArr(bIn, nPts, predDt, sub, outX, outY, outZ, sc = 0) {
  if (native) native.predictTrajectory(bIn, nPts, predDt, sub, outX, outY, outZ, sc);
  else jsPredictTrajectory(bIn, nPts, predDt, sub, outX, outY, outZ, sc);
}

export function turfWearAt(x, z) {
  return native ? native.turfWearAt(x, z) : jsTurfWearAt(x, z);
}

export function evalPitchXt(u, v) {
  return native ? native.evalPitchXt(u, v) : jsEvalPitchXt(u, v);
}

export function evalShotXgProArr(sx, sz, shotStat, dir, oppBuf, oppCount, outBuf) {
  if (native) native.evalShotXgPro(sx, sz, shotStat, dir, oppBuf, oppCount, outBuf);
  else jsEvalShotXgPro(sx, sz, shotStat, dir, oppBuf, oppCount, outBuf);
}

export function evalPassLaneTensorArr(ax, az, bx, bz, ballSpeed, oppBuf, oppCount, outBuf) {
  if (native) native.evalPassLaneTensor(ax, az, bx, bz, ballSpeed, oppBuf, oppCount, outBuf);
  else jsEvalPassLaneTensor(ax, az, bx, bz, ballSpeed, oppBuf, oppCount, outBuf);
}

export function solveThroughBallProArr(px, pz, tx, tz, tvx, tvz, tTopSp, dir, power, oppBuf, oppCount, outBuf) {
  return native
    ? native.solveThroughBallPro(px, pz, tx, tz, tvx, tvz, tTopSp, dir, power, oppBuf, oppCount, outBuf)
    : jsSolveThroughBallPro(px, pz, tx, tz, tvx, tvz, tTopSp, dir, power, oppBuf, oppCount, outBuf);
}

export function scoreSupportRunsArr(px, pz, pAu, pAv, cx, cz, offsideU, dir, tempo, oppBuf, oppCount, outBuf) {
  return native
    ? native.scoreSupportRuns(px, pz, pAu, pAv, cx, cz, offsideU, dir, tempo, oppBuf, oppCount, outBuf)
    : jsScoreSupportRuns(px, pz, pAu, pAv, cx, cz, offsideU, dir, tempo, oppBuf, oppCount, outBuf);
}

export function solveFreeKickWallArr(bx, bz, targetZ, dir, shotStat, wallX, wallZ, outBuf) {
  if (native) native.solveFreeKickWall(bx, bz, targetZ, dir, shotStat, wallX, wallZ, outBuf);
  else jsSolveFreeKickWall(bx, bz, targetZ, dir, shotStat, wallX, wallZ, outBuf);
}

export function solveGkPositionProArr(bx, bz, gx, dir, tacLine, weHavePoss, nearestDefDist, carrierIsOpp, outBuf) {
  if (native) native.solveGkPositionPro(bx, bz, gx, dir, tacLine, weHavePoss, nearestDefDist, carrierIsOpp, outBuf);
  else jsSolveGkPositionPro(bx, bz, gx, dir, tacLine, weHavePoss, nearestDefDist, carrierIsOpp, outBuf);
}

export function solveGkSaveProArr(gkPosZ, gkRating, gkReachMul, baseReact, ballX, ballY, ballZ, ballVx, ballVy, ballVz, dir, hitZ, hitY, outBuf) {
  if (native) native.solveGkSavePro(gkPosZ, gkRating, gkReachMul, baseReact, ballX, ballY, ballZ, ballVx, ballVy, ballVz, dir, hitZ, hitY, outBuf);
  else jsSolveGkSavePro(gkPosZ, gkRating, gkReachMul, baseReact, ballX, ballY, ballZ, ballVx, ballVy, ballVz, dir, hitZ, hitY, outBuf);
}

export function solveTackleDuelProArr(defRating, defStr, attDrib, attStr, attCtrl, approachCos, slide, shotBlock, hook, behind, ballFirst, ballGap, relSpeed, attShield, attFeint, attSprint, attSpeed, tackleQuality, tackleSkill, outBuf, surfCode = 0) {
  if (native) native.solveTackleDuelPro(defRating, defStr, attDrib, attStr, attCtrl, approachCos, slide, shotBlock, hook, behind, ballFirst, ballGap, relSpeed, attShield, attFeint, attSprint, attSpeed, tackleQuality, tackleSkill, outBuf, surfCode);
  else jsSolveTackleDuelPro(defRating, defStr, attDrib, attStr, attCtrl, approachCos, slide, shotBlock, hook, behind, ballFirst, ballGap, relSpeed, attShield, attFeint, attSprint, attSpeed, tackleQuality, tackleSkill, outBuf, surfCode);
}

export function solveShoulderDuelArr(nx, nz, avx, avz, bvx, bvz, massA, massB, strA, strB, shieldA, shieldB, aHasBall, outBuf) {
  if (native) native.solveShoulderDuel(nx, nz, avx, avz, bvx, bvz, massA, massB, strA, strB, shieldA, shieldB, aHasBall, outBuf);
  else jsSolveShoulderDuel(nx, nz, avx, avz, bvx, bvz, massA, massB, strA, strB, shieldA, shieldB, aHasBall, outBuf);
}

export function solveAerialDuelProArr(physStat, strStat, heightMul, jumpH, jumping, jumpProg, dist, ballY, alignDot, manualJump, outBuf) {
  if (native) native.solveAerialDuelPro(physStat, strStat, heightMul, jumpH, jumping, jumpProg, dist, ballY, alignDot, manualJump, outBuf);
  else jsSolveAerialDuelPro(physStat, strStat, heightMul, jumpH, jumping, jumpProg, dist, ballY, alignDot, manualJump, outBuf);
}

export function solveFirstTouchProArr(relSpeed, controlStat, press, ballY, playerSp, fatigue, balance, turfMoisture, passTarget, sameTeamPass, sprinting, shielding, enemyShot, outBuf) {
  if (native) native.solveFirstTouchPro(relSpeed, controlStat, press, ballY, playerSp, fatigue, balance, turfMoisture, passTarget, sameTeamPass, sprinting, shielding, enemyShot, outBuf);
  else jsSolveFirstTouchPro(relSpeed, controlStat, press, ballY, playerSp, fatigue, balance, turfMoisture, passTarget, sameTeamPass, sprinting, shielding, enemyShot, outBuf);
}

export function evalPressingTrapArr(carrierPresDist, carrierFacingAtkDot, carrierSpeed, ballU, tacLine, tacPressing, profPressers, counterpress, teamPressActive, outBuf) {
  if (native) native.evalPressingTrap(carrierPresDist, carrierFacingAtkDot, carrierSpeed, ballU, tacLine, tacPressing, profPressers, counterpress, teamPressActive, outBuf);
  else jsEvalPressingTrap(carrierPresDist, carrierFacingAtkDot, carrierSpeed, ballU, tacLine, tacPressing, profPressers, counterpress, teamPressActive, outBuf);
}

export function solveLocomotionTractionArr(x, z, turfGrip, vx, vz, mx, mz, agilityRegate, ctrlStat, hasBall, feinting, dt, outBuf) {
  if (native) native.solveLocomotionTraction(x, z, turfGrip, vx, vz, mx, mz, agilityRegate, ctrlStat, hasBall, feinting, dt, outBuf);
  else jsSolveLocomotionTraction(x, z, turfGrip, vx, vz, mx, mz, agilityRegate, ctrlStat, hasBall, feinting, dt, outBuf);
}

export function evalMatchNervesArr(px, pz, matchTimeNorm, scoreDiffAbs, momentumAbs, composureStat, oppBuf, oppCount, outBuf) {
  if (native) native.evalMatchNerves(px, pz, matchTimeNorm, scoreDiffAbs, momentumAbs, composureStat, oppBuf, oppCount, outBuf);
  else jsEvalMatchNerves(px, pz, matchTimeNorm, scoreDiffAbs, momentumAbs, composureStat, oppBuf, oppCount, outBuf);
}

export function evalFatigueStepArr(stamina, fatigue, stamStat, speed, sprintBlend, sprinting, dt, outBuf) {
  if (native) native.evalFatigueStep(stamina, fatigue, stamStat, speed, sprintBlend, sprinting, dt, outBuf);
  else jsEvalFatigueStep(stamina, fatigue, stamStat, speed, sprintBlend, sprinting, dt, outBuf);
}

export function solvePassGuidanceArr(bx, bz, bvx, bvz, tx, tz, tvx, tvz, maxTurnRate, dt, outBuf) {
  if (native) native.solvePassGuidance(bx, bz, bvx, bvz, tx, tz, tvx, tvz, maxTurnRate, dt, outBuf);
  else jsSolvePassGuidance(bx, bz, bvx, bvz, tx, tz, tvx, tvz, maxTurnRate, dt, outBuf);
}

export function solveFootContactProArr(pvx, pvz, strStat, balance, bvx, bvy, bvz, aimAng, speed, elev, surfCode, power, spinSign, outBuf) {
  if (native) native.solveFootContactPro(pvx, pvz, strStat, balance, bvx, bvy, bvz, aimAng, speed, elev, surfCode, power, spinSign, outBuf);
  else jsSolveFootContactPro(pvx, pvz, strStat, balance, bvx, bvy, bvz, aimAng, speed, elev, surfCode, power, spinSign, outBuf);
}

// ---------------------------------------------------------------------------
// 21..50 Equivalentes deterministas JS 1:1 de los 30 nuevos sistemas C++20
// ---------------------------------------------------------------------------

const BOX_HW = 20.15;
const KINETIC_MU = 0.26;

function jsSolveShotConversionPro(sx, sz, goalX, aimZ, gkX, gkZ, gkVz, shooterFin, shooterPow, shooterCurv, power, finesse, outside, out) {
  const dx = Math.max(1.2, Math.abs(goalX - sx));
  const halfW = GOAL_HW - 0.34;
  const nearPostZ = gkZ >= 0 ? -halfW : halfW;
  const farPostZ = -nearPostZ;
  const gkDistPostGap = Math.abs(farPostZ - gkZ);
  const gkVelRead = clamp(gkVz * 0.28, -1.35, 1.35);
  const finNorm = clamp(shooterFin / 100, 0.4, 0.99);
  const curvNorm = clamp(shooterCurv / 100, 0.35, 0.99);
  const powNorm = clamp(shooterPow / 100, 0.4, 0.99);

  const openSideZ = Math.abs(gkZ + gkVelRead - farPostZ) > Math.abs(gkZ + gkVelRead - nearPostZ) ? farPostZ : nearPostZ;
  const smartW = clamp((0.18 + finNorm * 0.24) * (dx > 8 ? 1 : 0.65), 0.12, 0.45);
  const optAimZ = clamp(lerp(aimZ, openSideZ * 0.94, smartW), -halfW, halfW);
  const speedMul = clamp(0.95 + powNorm * 0.08 + (outside ? 0.04 : 0) - (finesse ? 0.03 : 0), 0.88, 1.10);
  const angleFactor = clamp(1 - Math.abs(sz) / 24, 0.35, 1);
  const gapFactor = clamp(gkDistPostGap / (GOAL_HW * 1.45), 0.25, 1.15);
  const xgBoost = clamp((0.06 + finNorm * 0.14 + (finesse ? curvNorm * 0.06 : 0)) * angleFactor * gapFactor * (0.65 + 0.35 * clamp(power, 0, 1)), 0.01, 0.35);
  const bluffProb = clamp((Math.abs(gkZ - optAimZ) > 1.75 ? 0.38 : 0.14) + finNorm * 0.22 + (outside ? 0.10 : 0), 0.05, 0.78);

  out[0] = optAimZ; out[1] = speedMul; out[2] = xgBoost; out[3] = bluffProb;
}

function jsEvalOffsideTrapTiming(ballX, ballZ, atkDir, lineX, runnerX, runnerZ, runnerVx, runnerVz, passerKicking, passDist, tacLine, teamSync, out) {
  const oppAtkDir = -atkDir;
  const oppProgLine = (lineX - runnerX) * oppAtkDir;
  const runnerToGoalSp = runnerVx * oppAtkDir;
  const ballDepth = ballX * oppAtkDir;
  const latGap = Math.abs(ballZ - runnerZ);
  const safeZone = (ballDepth < 26 && ballDepth > -14) ? 1 : 0;

  let stepUp = 0, trigger = 0;
  if (safeZone > 0.5 && passerKicking && runnerToGoalSp > 2.4 && oppProgLine > -0.35 && oppProgLine < 2.1 && passDist > 9) {
    const syncW = clamp(teamSync * 0.75 + tacLine * 0.25, 0.35, 1.15);
    stepUp = oppAtkDir * -1 * clamp(1.4 * syncW, 0.4, 2.2);
    trigger = clamp((0.55 + runnerToGoalSp * 0.06 - latGap * 0.012) * syncW, 0.15, 1);
  } else if (oppProgLine < 0.8 && runnerToGoalSp > 4) {
    stepUp = oppAtkDir * 1.8;
  }
  out[0] = stepUp; out[1] = trigger; out[2] = oppProgLine;
}

function jsSolveCrossTrajectoryPro(sx, sz, tx, tz, tvx, tvz, gkX, gkZ, boxDefenders, crossStat, curveStat, crossMode, out) {
  const crossNorm = clamp(crossStat / 100, 0.4, 0.99);
  const curvNorm = clamp(curveStat / 100, 0.35, 0.99);
  const dEst = Math.hypot(tx - sx, tz - sz);
  const baseSp = crossMode === 2 ? clamp(15.5 + dEst * 0.26, 14, 23) : crossMode === 0 ? clamp(18.5 + dEst * 0.22, 16.5, 25.5) : clamp(15 + dEst * 0.20, 14, 22);
  const flightT = clamp(dEst / Math.max(8, baseSp), 0.25, 1.35);

  let aimX = tx + tvx * flightT * 0.72;
  let aimZ = tz + tvz * flightT * 0.72;
  const dGk = Math.hypot(aimX - gkX, aimZ - gkZ);
  if (crossMode !== 2 && dGk < 4.8 && dGk > 0.1) {
    const push = (4.8 - dGk) * 0.55;
    aimX += ((aimX - gkX) / dGk) * push;
    aimZ += ((aimZ - gkZ) / dGk) * push;
  }
  if (crossMode === 2) {
    const dirGoal = sx > 0 ? 1 : -1;
    aimX = dirGoal * (HL - 11.2);
    aimZ = clamp(aimZ * 0.72, -6.5, 6.5);
  }
  aimX = clamp(aimX, -HL + 1.5, HL - 1.5);
  aimZ = clamp(aimZ, -BOX_HW + 2, BOX_HW - 2);

  const congestion = clamp(boxDefenders * 0.18, 0, 0.85);
  const aimY = crossMode === 2 ? 0.18 : (crossMode === 0 ? 1.85 + congestion * 0.35 : 2.55 + congestion * 0.45);
  const sideSign = sz >= 0 ? -1 : 1;
  const spinY = crossMode === 2 ? sideSign * 0.15 : sideSign * (0.45 + curvNorm * 0.58) * (crossMode === 0 ? 1 : 0.72);
  const speed = clamp(baseSp * (0.94 + crossNorm * 0.10), 13.5, 27);

  out[0] = aimX; out[1] = aimY; out[2] = aimZ; out[3] = speed; out[4] = spinY;
}

function jsEvalDribbleEvasionCone(px, pz, vx, vz, atkDir, goalX, dribStat, agiStat, oppBuf, oppCount, out) {
  const dribNorm = clamp(dribStat / 100, 0.4, 0.99);
  const agiNorm = clamp(agiStat / 100, 0.4, 0.99);
  const toGoalX = goalX - px, toGoalZ = -pz * 0.55;
  const gNorm = Math.max(0.01, Math.hypot(toGoalX, toGoalZ));
  const gUx = toGoalX / gNorm, gUz = toGoalZ / gNorm;

  let bestScore = -1e9, bestUx = atkDir, bestUz = 0, nearestOpp = 99;
  const SECTORS = 16, TWO_PI = 2 * Math.PI;
  for (let s = 0; s < SECTORS; s++) {
    const ang = (TWO_PI * s) / SECTORS;
    const ux = Math.cos(ang), uz = Math.sin(ang);
    let score = (ux * gUx + uz * gUz) * 1.45 + (ux * atkDir) * 0.75;
    if (Math.abs(px + ux * 4) > HL - 2) score -= 2.2;
    if (Math.abs(pz + uz * 4) > HW - 2) score -= 2.2;

    const curSp = Math.hypot(vx, vz);
    if (curSp > 0.4) score += ((vx * ux + vz * uz) / curSp) * 0.35;

    for (let i = 0; i < oppCount; i++) {
      const ox = oppBuf[i * 4] - px, oz = oppBuf[i * 4 + 1] - pz;
      const d = Math.hypot(ox, oz);
      if (d < nearestOpp) nearestOpp = d;
      if (d > 8.5 || d < 1e-4) continue;
      const ovx = oppBuf[i * 4 + 2], ovz = oppBuf[i * 4 + 3];
      const pxFuture = ox + ovx * 0.25, pzFuture = oz + ovz * 0.25;
      const df = Math.max(0.25, Math.hypot(pxFuture, pzFuture));
      const coneDot = (pxFuture * ux + pzFuture * uz) / df;
      if (coneDot > 0.25) score -= (coneDot - 0.25) * (5.2 / Math.max(0.75, df));
      if (d < 2.2) score -= (2.2 - d) * 0.85 * Math.max(0, (ox * ux + oz * uz) / d);
    }
    if (score > bestScore) { bestScore = score; bestUx = ux; bestUz = uz; }
  }

  out[0] = bestUx;
  out[1] = bestUz;
  out[2] = clamp(((3.2 - nearestOpp) / 2.2) * (0.85 + agiNorm * 0.25), 0, 1);
  out[3] = clamp(0.55 + dribNorm * 0.35 + (nearestOpp < 3 ? 0.14 : 0), 0.55, 1.08);
}

function jsSolveOneTwoWallPass(px, pz, mateX, mateZ, mateVx, mateVz, defX, defZ, atkDir, passStat, visionStat, out) {
  const dMate = Math.hypot(mateX - px, mateZ - pz);
  const passNorm = clamp(passStat / 100, 0.4, 0.99);
  const visNorm = clamp(visionStat / 100, 0.4, 0.99);
  const wallX = clamp(mateX + mateVx * 0.24, -HL + 2, HL - 2);
  const wallZ = clamp(mateZ + mateVz * 0.24, -HW + 2, HW - 2);
  const sideOffset = (defZ - pz >= 0) ? -3.4 : 3.4;
  const runDist = clamp(7.5 + dMate * 0.45, 6.5, 16);
  const runX = clamp(px + atkDir * runDist, -HL + 3, HL - 3);
  const runZ = clamp(pz + sideOffset * 0.85, -HW + 2.5, HW - 2.5);
  const dDef = Math.hypot(defX - runX, defZ - runZ);
  const spaceQ = clamp(dDef / 6.5, 0.1, 1);
  const distQ = clamp(1 - Math.abs(dMate - 11) / 18, 0.2, 1);
  out[0] = wallX; out[1] = wallZ; out[2] = runX; out[3] = runZ;
  out[4] = clamp(spaceQ * 0.55 + distQ * 0.25 + (passNorm + visNorm) * 0.12, 0, 1);
}

function jsSolveBodyLeanInertia(vx, vz, wantVx, wantVz, mass, agiStat, balStat, turfGrip, curLean, dt, out) {
  const sp = Math.hypot(vx, vz), wsp = Math.hypot(wantVx, wantVz);
  let targetLean = 0, latX = 0, latZ = 0;
  if (sp > 1.2 && wsp > 0.6) {
    const cross = (vx * wantVz - vz * wantVx) / Math.max(0.1, sp * wsp);
    const cenFactor = clamp((sp * sp) / (14.5 * Math.max(0.5, turfGrip)), 0, 1.2);
    targetLean = clamp(cross * 0.44 * cenFactor, -0.52, 0.52);
    const gripSave = clamp(turfGrip * (0.72 + (balStat + agiStat) / 620), 0.45, 1.15);
    const slipMag = Math.max(0, Math.abs(cross) * sp * (1.08 - gripSave) * 0.18);
    const ux = vx / sp, uz = vz / sp;
    const signC = cross >= 0 ? -1 : 1;
    latX = -uz * signC * slipMag;
    latZ = ux * signC * slipMag;
  }
  const massInertia = clamp(76 / Math.max(55, mass), 0.78, 1.15);
  const blend = clamp(1 - Math.exp(-9.5 * massInertia * dt), 0, 1);
  const nextLean = lerp(curLean, targetLean, blend);
  const turnBonus = clamp(1 + Math.abs(nextLean) * 0.28 + (agiStat - 70) * 0.0025, 0.85, 1.26);
  out[0] = nextLean; out[1] = latX; out[2] = latZ; out[3] = turnBonus;
}

function jsEvalAdvantagePlayPro(foulX, foulZ, atkDir, carrierVx, carrierVz, severity, foulZoneDanger, nearbyAtk, nearbyDef, nearestDefDist, matchTimeNorm, out) {
  const forwardSp = carrierVx * atkDir;
  const progX = clamp((foulX * atkDir + HL) / (2 * HL), 0, 1);
  const supportRatio = clamp((nearbyAtk + 1) / Math.max(1, nearbyDef + 1), 0.35, 2);
  const clearSpace = clamp(nearestDefDist / 4.5, 0.15, 1.25);
  let val = (0.35 * clamp(forwardSp / 6.5, 0, 1.2) + 0.32 * progX + 0.25 * clearSpace) * supportRatio;
  val -= clamp(foulZoneDanger * 0.35, 0, 0.45);
  if (severity >= 2.8) val *= 0.22;
  if (matchTimeNorm > 0.90) val *= 1.08;
  const hold = val > 0.44 && severity < 2.95;
  out[0] = hold ? 1 : 0;
  out[1] = hold ? clamp(1.8 + val * 1.4, 1.6, 3.8) : 0;
  out[2] = clamp(val, 0, 1.5);
}

function jsEvalRefereePersonalityCall(strictness, matchTimeNorm, scoreDiffAbs, foulSeverity, prevFouls, prevYellows, inBox, lastMan, crowdHeat, out) {
  const strict = clamp(strictness, 0.4, 1.5);
  const foulProbMul = clamp((0.88 + strict * 0.24) * (inBox ? 0.86 : 1) * (1 + crowdHeat * 0.06), 0.72, 1.38);
  let score = foulSeverity * (0.85 + strict * 0.28) + prevFouls * 0.24 + prevYellows * 0.95;
  if (lastMan) score += 1.55;
  if (matchTimeNorm > 0.82 && scoreDiffAbs <= 1) score += 0.18;
  if (inBox && foulSeverity < 2) score -= 0.15;

  let card = 0;
  if (score >= 3.25 || (prevYellows >= 1 && score >= 2.35) || (lastMan && foulSeverity >= 1.85)) card = 3;
  else if (score >= 2.15) card = 2;
  else if (score >= 1.55) card = 1;

  out[0] = foulProbMul;
  out[1] = card;
  out[2] = clamp(2.6 - strict * 0.45, 1.5, 3.2);
  out[3] = card >= 2 ? clamp(1.1 + (card === 3 ? 0.55 : 0), 1, 2) : 0;
}

function jsSolveGkSweeperIntercept(gkX, gkZ, goalX, bx, bz, bvx, bvz, runnerX, runnerZ, runnerSp, gkSpeed, gkAnticip, out) {
  const anticip = clamp(gkAnticip / 100, 0.4, 0.99);
  const tAhead = 0.55 + anticip * 0.25;
  const predX = clamp(bx + bvx * tAhead, -HL + 0.8, HL - 0.8);
  const predZ = clamp(bz + bvz * tAhead, -BOX_HW, BOX_HW);
  const dGk = Math.hypot(predX - gkX, predZ - gkZ);
  const dRun = Math.hypot(predX - runnerX, predZ - runnerZ);
  const gkEta = dGk / Math.max(4.5, gkSpeed);
  const runEta = dRun / Math.max(5, runnerSp);
  const margin = runEta - gkEta;
  const distFromGoal = Math.abs(predX - goalX);
  const looseForward = ((predX - gkX) * (goalX > 0 ? -1 : 1)) > 0;
  const shouldSweep = looseForward && distFromGoal < 30 && Math.abs(predZ) < 18 && margin > (0.14 - anticip * 0.10);
  out[0] = margin; out[1] = shouldSweep ? 1 : 0; out[2] = predX; out[3] = predZ;
}

function jsSolveGkDistributionVision(gkX, gkZ, atkDir, pressDist, mateBuf, mateCount, kickStat, visionStat, out) {
  const visNorm = clamp(visionStat / 100, 0.4, 0.99);
  const kickNorm = clamp(kickStat / 100, 0.4, 0.99);
  let bestIdx = -1, bestScore = -1e9, bestLeadX = gkX + atkDir * 24, bestLeadZ = gkZ * 0.5, bestMode = 2;
  for (let i = 0; i < mateCount; i++) {
    const mx = mateBuf[i * 5], mz = mateBuf[i * 5 + 1], mvx = mateBuf[i * 5 + 2], mvz = mateBuf[i * 5 + 3], oppD = mateBuf[i * 5 + 4];
    const d = Math.hypot(mx - gkX, mz - gkZ), prog = (mx - gkX) * atkDir;
    if (d < 4.5 || prog < -2) continue;
    const mode = (d < 20 && pressDist > 5) ? 0 : (d < 28 ? 1 : 2);
    const safeW = clamp(oppD / 7.5, 0.15, 1.35);
    const rangeBonus = mode === 2 ? kickNorm * 0.65 : (mode === 0 ? 0.85 : 0.72);
    const counterBonus = clamp(prog / 38, 0, 1.2) * (0.65 + visNorm * 0.55);
    const score = safeW * 1.35 + counterBonus + rangeBonus - (d > 48 ? 0.4 : 0);
    if (score > bestScore) {
      bestScore = score; bestIdx = i; bestMode = mode;
      const leadT = clamp(d / (mode === 2 ? 22 : 15), 0.15, 0.85);
      bestLeadX = clamp(mx + mvx * leadT, -HL + 2.5, HL - 2.5);
      bestLeadZ = clamp(mz + mvz * leadT, -HW + 2.5, HW - 2.5);
    }
  }
  out[0] = bestIdx; out[1] = bestMode; out[2] = bestLeadX; out[3] = bestLeadZ;
}

function jsSolveCornerRoutinePro(cornerX, cornerZ, goalX, atkDir, sideSign, gkX, gkZ, mateBuf, mateCount, cornerStat, out) {
  const cNorm = clamp(cornerStat / 100, 0.4, 0.99);
  let bestIdx = -1, bestScore = -1e9, bestX = goalX - atkDir * 8.5, bestZ = -sideSign * 1.4;
  for (let i = 0; i < mateCount; i++) {
    const mx = mateBuf[i * 4], mz = mateBuf[i * 4 + 1], headS = clamp(mateBuf[i * 4 + 2] / 100, 0.4, 0.99), oppD = mateBuf[i * 4 + 3];
    const distGoal = Math.hypot(mx - goalX, mz);
    if (distGoal > 21) continue;
    const dGk = Math.hypot(mx - gkX, mz - gkZ);
    const gkSafe = clamp((dGk - 2.2) / 4.5, 0.15, 1.1);
    const spotScore = (1 - distGoal / 22) * 1.15 + headS * 0.95 + clamp(oppD / 4, 0.1, 1) * 0.85 + gkSafe * 0.65;
    if (spotScore > bestScore) { bestScore = spotScore; bestIdx = i; bestX = mx; bestZ = mz; }
  }
  const dg = Math.hypot(bestX - gkX, bestZ - gkZ);
  if (dg < 3.6 && dg > 0.1) {
    bestX += ((bestX - gkX) / dg) * (3.6 - dg) * 0.65;
    bestZ += ((bestZ - gkZ) / dg) * (3.6 - dg) * 0.65;
  }
  const dCorner = Math.hypot(bestX - cornerX, bestZ - cornerZ);
  out[0] = bestIdx;
  out[1] = clamp(bestX, -HL + 1.2, HL - 1.2);
  out[2] = clamp(bestZ, -BOX_HW + 2, BOX_HW - 2);
  out[3] = clamp(0.24 + (dCorner / 34) * 0.16, 0.22, 0.42);
  out[4] = -sideSign * (0.55 + cNorm * 0.52);
}

function jsSolvePenaltyMindgame(penStat, compStat, gkRefl, gkRead, matchPressure, stutter, aimBias, randU, out) {
  const penNorm = clamp(penStat / 100, 0.4, 0.99);
  const compNorm = clamp(compStat / 100, 0.4, 0.99);
  const readNorm = clamp(gkRead / 100, 0.35, 0.99);
  const reflNorm = clamp(gkRefl / 100, 0.4, 0.99);
  const isStutter = typeof stutter === 'boolean' ? stutter : stutter > 0.5;
  const pressNoise = matchPressure * (1 - compNorm) * 0.32;
  const corner = aimBias !== 0 ? clamp(aimBias, -1, 1) : ((randU >= 0.5 ? 1 : -1) * (0.68 + penNorm * 0.25));
  out[0] = clamp(corner * (GOAL_HW - 0.42) + (randU - 0.5) * pressNoise, -GOAL_HW + 0.3, GOAL_HW - 0.3);
  out[1] = clamp(0.35 + (penNorm * 0.65 + (isStutter ? -0.18 : 0.22)) * (0.5 + randU * 0.7), 0.25, 1.88);
  out[2] = clamp((isStutter ? 0.88 : 1.04) + penNorm * 0.08 - pressNoise * 0.1, 0.82, 1.14);
  out[3] = (isStutter && (1 - readNorm) > 0.28) ? ((randU > 0.42 ? -1 : 1) * clamp(0.65 + (1 - reflNorm) * 0.3, 0.4, 1)) : ((randU - 0.5) * 0.4 * readNorm);
}

function jsEvalCounterAttackTrigger(ballX, ballZ, atkDir, atkAhead, defBehind, carrierSp, openLaneWidth, tacCounter, out) {
  const behindFrac = (atkAhead + defBehind > 0) ? atkAhead / (atkAhead + defBehind + 1) : 0.4;
  const ownHalfBonus = (ballX * atkDir) < 8 ? 1.22 : 0.88;
  const laneW = clamp(openLaneWidth / 14, 0.2, 1.25);
  const trig = clamp((behindFrac * 0.68 + laneW * 0.34 + clamp(carrierSp / 8, 0, 0.4)) * ownHalfBonus * clamp(tacCounter, 0.4, 1.45), 0, 1);
  const urgency = clamp((trig - 0.25) * 1.35, 0, 1);
  out[0] = trig; out[1] = urgency; out[2] = 1 + urgency * 0.075;
}

function jsSolveDefensiveCompactness(ballX, ballZ, atkDir, anchorX, anchorZ, lineX, widthScale, compactScale, ballSideWeight, out) {
  const comp = clamp(compactScale, 0.55, 1.45), wid = clamp(widthScale, 0.55, 1.35), bsb = clamp(ballSideWeight, 0, 0.65);
  const squeezeZ = anchorZ * (0.86 / comp) * wid;
  const clampZ = clamp(lerp(squeezeZ, ballZ * 0.52, bsb), -HW + 2.5, HW - 2.5);
  const vertComp = clamp((anchorX - lineX) * (0.94 / comp), -26, 26);
  out[0] = clamp(lineX + vertComp + (ballX - lineX) * 0.06 * atkDir, -HL + 3, HL - 3);
  out[1] = clampZ;
  out[2] = clamp(comp * (1 - (Math.abs(ballZ) / 68) * 0.15), 0.55, 1.40);
}

function jsEvalManMarkingShadow(defX, defZ, carrierX, carrierZ, markX, markZ, goalX, defStat, tacTightness, out) {
  const defNorm = clamp(defStat / 100, 0.4, 0.99), tight = clamp(tacTightness, 0.4, 1.45);
  const cx = carrierX - markX, cz = carrierZ - markZ, dc = Math.max(0.2, Math.hypot(cx, cz));
  const gx = goalX - markX, gz = -markZ * 0.55, dg = Math.max(0.2, Math.hypot(gx, gz));
  const laneW = clamp(0.32 + defNorm * 0.25, 0.25, 0.60);
  let sx = (cx / dc) * laneW + (gx / dg) * (1 - laneW);
  let sz = (cz / dc) * laneW + (gz / dg) * (1 - laneW);
  const sl = Math.max(0.01, Math.hypot(sx, sz)); sx /= sl; sz /= sl;
  const cushion = clamp(2.35 / tight - defNorm * 0.55, 0.95, 3.10);
  const tx = clamp(markX + sx * cushion, -HL + 2, HL - 2);
  const tz = clamp(markZ + sz * cushion, -HW + 2, HW - 2);
  out[0] = tx; out[1] = tz; out[2] = clamp(1 - Math.hypot(tx - defX, tz - defZ) / 6, 0, 1);
}

function jsSolveHeaderRedirectPro(headStat, jumpTiming, ballVx, ballVy, ballVz, aimAng, power, contestPress, strStat, out, impactRelY = 0, jumpBoost = 1) {
  const hNorm = clamp(headStat / 100, 0.4, 0.99), sNorm = clamp(strStat / 100, 0.4, 0.99);
  const timing = clamp(jumpTiming, 0.50, 1.08), pwr = clamp(power, 0.15, 1), pp = clamp(contestPress * 0.18, 0, 0.26);
  const ca = Math.cos(aimAng), sa = Math.sin(aimAng);
  const inSp = Math.hypot(ballVx, ballVz);
  const whipDot = inSp > 1 ? clamp((-ballVx * ca - ballVz * sa) / inSp, -1, 1) : 0.3;
  const neckSnap = 0.86 + Math.max(0, whipDot) * 0.26;
  const sweetHit = clamp(1 - Math.abs(impactRelY) * 0.58, 0.68, 1.06);
  const jMul = clamp(jumpBoost, 0.85, 1.24);
  const incMom = inSp * (0.20 + Math.max(0, whipDot) * 0.14);
  const exitSp = clamp((10.8 + pwr * 8.2 + incMom) * (0.82 + hNorm * 0.22 + sNorm * 0.10) * timing * neckSnap * sweetHit * jMul * (1 - pp), 7.8, 25.5);
  const heightBias = clamp(-impactRelY * 3.4, -1.8, 2.2);
  const vy = clamp(-1.7 + (1 - pwr) * 3.6 + heightBias + pp * 4.0 - Math.max(0, ballVy) * 0.16, -4.4, 5.4);
  out[0] = ca * exitSp; out[1] = vy; out[2] = sa * exitSp;
  out[3] = clamp(0.28 + hNorm * 0.26 * (vy < 0 ? 1 : 0.45) + (1 - Math.abs(whipDot)) * 0.18, 0.1, 0.72);
}

function jsSolveVolleyHalfvolleyPro(ballY, ballVy, volStat, balStat, techStat, relAngle, power, out) {
  const vNorm = clamp(volStat / 100, 0.4, 0.99), bNorm = clamp(balStat / 100, 0.4, 0.99), tNorm = clamp(techStat / 100, 0.4, 0.99);
  let hitType = 0;
  if (ballY > 1.42 && Math.abs(relAngle) > 1.45) hitType = 3;
  else if (ballY > 0.56) hitType = 2;
  else if (ballY > 0.22 && Math.abs(ballVy) > 0.8) hitType = 1;
  const tb = hitType === 1 ? 1.08 : hitType === 2 ? 1.04 : hitType === 3 ? 1.10 : 1;
  const baseErr = hitType === 0 ? 0.04 : hitType === 1 ? 0.06 : hitType === 2 ? 0.09 : 0.14;
  out[0] = hitType;
  out[1] = clamp(tb * (0.88 + vNorm * 0.16 + bNorm * 0.06) * (0.78 + clamp(power, 0, 1) * 0.28), 0.78, 1.24);
  out[2] = (hitType === 2 || hitType === 1) ? clamp(0.18 + tNorm * 0.28, 0.12, 0.48) : 0.06;
  out[3] = clamp(baseErr * (1.35 - (vNorm + tNorm) * 0.45), 0.015, 0.24);
}

function jsSolveShieldingPivotPro(px, pz, tx, tz, atkDir, strStat, balStat, stamina, pressForce, out) {
  const sNorm = clamp(strStat / 100, 0.4, 0.99), bNorm = clamp(balStat / 100, 0.4, 0.99);
  const dx = tx - px, dz = tz - pz, d = Math.max(0.1, Math.hypot(dx, dz));
  const perpZ = dz >= 0 ? -1 : 1;
  const rx = atkDir * 0.55 - (dx / d) * 0.35, rz = perpZ * 0.78, rl = Math.max(0.01, Math.hypot(rx, rz));
  out[0] = Math.atan2(-dz, -dx);
  out[1] = clamp(0.32 + (sNorm * 0.34 + bNorm * 0.22) * (0.65 + clamp(stamina, 0.1, 1) * 0.35) - pressForce * 0.12, 0.20, 0.88);
  out[2] = rx / rl; out[3] = rz / rl;
}

function jsEvalSkillMoveOutcome(skillId, dribStat, agiStat, defStat, defVx, defVz, px, pz, dx, dz, timingQ, out) {
  const dribN = clamp(dribStat / 100, 0.4, 0.99), agiN = clamp(agiStat / 100, 0.4, 0.99), defN = clamp(defStat / 100, 0.4, 0.99);
  const dist = Math.hypot(dx - px, dz - pz), defSp = Math.hypot(defVx, defVz);
  const sweetDist = clamp(1 - Math.abs(dist - 2.1) / 2.2, 0, 1);
  const momentumTrap = clamp(defSp / 6.2, 0.15, 1.25);
  const skillDiff = (dribN * 0.58 + agiN * 0.42) - defN * 0.76 + timingQ * 0.25;
  out[0] = clamp((0.35 + skillDiff * 0.55) * sweetDist * (0.65 + momentumTrap * 0.45) + (skillId % 3 === 0 ? 0.08 : 0), 0.10, 1.15);
  out[1] = clamp((0.12 + skillDiff * 0.28) * sweetDist * (skillId === 2 || skillId === 5 ? 1.4 : 1), 0.02, 0.48);
  out[2] = clamp(1.06 + agiN * 0.18 + timingQ * 0.06, 1.02, 1.32);
  out[3] = clamp(0.24 - skillDiff * 0.30 + (dist < 1 ? 0.18 : 0), 0.03, 0.55);
}

function jsEvalStaminaRecoveryBudget(stamina, fatigue, matchTimeNorm, scoreDiff, teamStamAvg, tacPressing, inPossession, transition, out) {
  const isPos = typeof inPossession === 'boolean' ? inPossession : inPossession > 0.5;
  const isTrans = typeof transition === 'boolean' ? transition : transition > 0.5;
  const reserve = clamp(stamina * (1 - fatigue * 0.35), 0.05, 1);
  let urge = 0;
  if (isTrans) urge += 0.28;
  if (scoreDiff < 0 && matchTimeNorm > 0.65) urge += 0.26;
  else if (scoreDiff > 0 && matchTimeNorm > 0.75 && isPos) urge -= 0.16;
  out[0] = clamp(reserve * 0.92 + urge + (matchTimeNorm > 0.85 ? 0.14 : 0), 0.22, 1);
  out[1] = clamp(tacPressing * (0.55 + teamStamAvg * 0.55) + (isTrans ? 0.18 : 0), 0.35, 1.25);
  out[2] = clamp((1 - stamina) * 0.55 + fatigue * 0.65 + (matchTimeNorm > 0.60 ? 0.15 : -0.25), 0, 1);
}

function jsEvalCrowdMomentumWave(curMom, eventImp, homeAdvantage, timeNorm, scoreDiff, dt, out) {
  const decay = Math.exp(-0.085 * Math.max(0, dt));
  const clutchScale = 1 + clamp((timeNorm - 0.68) * 1.4, 0, 0.45) + (Math.abs(scoreDiff) <= 1 ? 0.18 : 0);
  const nextMom = clamp(curMom * decay + eventImp * clutchScale, -1, 1);
  out[0] = nextMom;
  out[1] = clamp(0.32 + Math.abs(nextMom) * 0.55 + (timeNorm > 0.80 ? 0.15 : 0), 0.2, 1);
  out[2] = clamp(homeAdvantage * (0.04 + nextMom * 0.05), -0.06, 0.10);
}

function jsSolveWeatherBallAero(weatherCode, altitudeKm, tempC, baseWindX, baseWindZ, gustPhase, out) {
  const altScale = Math.exp(-clamp(altitudeKm, 0, 4) * 0.118);
  const tempScale = 288.15 / Math.max(245, 273.15 + tempC);
  const airDensity = clamp(altScale * tempScale * (weatherCode === 1 ? 0.985 : 1.01), 0.62, 1.15);
  const moisture = weatherCode === 2 ? 0.72 : weatherCode === 1 ? 0.26 : 0.08;
  const grip = weatherCode === 2 ? 0.84 : weatherCode === 1 ? 0.94 : 1.02;
  const gustScale = weatherCode === 3 ? 1.55 : weatherCode === 2 ? 1.18 : 0.75;
  const gust = 1 + 0.34 * Math.sin(gustPhase) * gustScale;
  out[0] = airDensity; out[1] = grip; out[2] = moisture;
  out[3] = baseWindX * gustScale * gust;
  out[4] = baseWindZ * gustScale * (1 + 0.28 * Math.cos(gustPhase * 0.73));
}

function jsEvalGkWallCoord(fkX, fkZ, goalX, distToGoal, oppShooters, fkDanger, out) {
  let cnt = 2;
  if (distToGoal < 20.5) cnt = 5;
  else if (distToGoal < 26) cnt = 4;
  else if (distToGoal < 32) cnt = 3;
  if (oppShooters > 1 && distToGoal < 28) cnt = Math.min(5, cnt + 1);
  if (fkDanger > 0.8 && cnt < 5) cnt = Math.min(5, cnt + 1);
  const dx = goalX - fkX, dz = -fkZ, d = Math.max(1, Math.hypot(dx, dz));
  const wallDist = Math.min(9.15, d * 0.48);
  const nearPostZ = fkZ >= 0 ? 3.2 : -3.2;
  const wallAimZ = nearPostZ * 0.62;
  out[0] = cnt;
  out[1] = clamp(fkX + (dx / d) * wallDist, -HL + 2, HL - 2);
  out[2] = clamp(fkZ + ((wallAimZ - fkZ) / d) * wallDist, -BOX_HW, BOX_HW);
  out[3] = fkZ >= 0 ? -1.15 : 1.15;
}

function jsSolveThrowInTactics(tx, tz, atkDir, mateBuf, mateCount, throwStat, out) {
  const tNorm = clamp(throwStat / 100, 0.4, 0.99), maxRange = 16 + tNorm * 18;
  let bestIdx = -1, bestScore = -1e9, longMode = 0, aimX = tx + atkDir * 8, aimZ = tz * 0.72;
  for (let i = 0; i < mateCount; i++) {
    const mx = mateBuf[i * 4], mz = mateBuf[i * 4 + 1], oppD = mateBuf[i * 4 + 2], space = mateBuf[i * 4 + 3];
    const d = Math.hypot(mx - tx, mz - tz);
    if (d < 3 || d > maxRange) continue;
    const prog = (mx - tx) * atkDir;
    const boxBonus = ((mx * atkDir) > HL - 19 && Math.abs(mz) < 12) ? 0.55 * tNorm : 0;
    const score = clamp(oppD / 5.5, 0.1, 1.3) * 1.35 + space * 0.8 + prog * 0.045 + boxBonus;
    if (score > bestScore) {
      bestScore = score; bestIdx = i; longMode = d > 19 ? 1 : 0;
      aimX = clamp(mx + atkDir * (longMode ? 1.5 : 0.4), -HL + 1.5, HL - 1.5);
      aimZ = clamp(mz * 0.92, -HW + 1.5, HW - 1.5);
    }
  }
  out[0] = bestIdx; out[1] = longMode; out[2] = aimX; out[3] = aimZ;
}

function jsSolveClearanceSafetyPro(px, pz, goalX, atkDir, oppBuf, oppCount, strStat, out) {
  const sNorm = clamp(strStat / 100, 0.4, 0.99);
  let bestScore = -1e9, bestX = px + atkDir * 32, bestZ = pz >= 0 ? 26 : -26;
  const CANDS = 9, baseAng = atkDir > 0 ? 0 : Math.PI;
  for (let c = 0; c < CANDS; c++) {
    const ang = baseAng + (-1.10 + (2.20 * c) / (CANDS - 1));
    const tx = px + Math.cos(ang) * 30, tz = pz + Math.sin(ang) * 30;
    let score = (tx - px) * atkDir * 0.14 + Math.abs(tz) * 0.08;
    if ((tx - px) * (goalX - px) > 0 && Math.abs(goalX - px) < 22) score -= 25;
    for (let i = 0; i < oppCount; i++) {
      const ox = oppBuf[i * 2] - px, oz = oppBuf[i * 2 + 1] - pz, od = Math.hypot(ox, oz);
      if (od > 14 || od < 0.1) continue;
      const dot = (ox * Math.cos(ang) + oz * Math.sin(ang)) / od;
      if (dot > 0.65) score -= (dot - 0.65) * (8.5 / Math.max(0.8, od));
    }
    if (score > bestScore) { bestScore = score; bestX = tx; bestZ = tz; }
  }
  out[0] = clamp(bestX, -HL + 1, HL - 1);
  out[1] = clamp(bestZ, -HW, HW);
  out[2] = clamp(0.32 + sNorm * 0.12, 0.28, 0.46);
  out[3] = clamp(0.84 + sNorm * 0.14, 0.78, 1);
}

function jsEvalSwitchPlayerPriority(px, pz, pvx, pvz, bx, bz, bvx, bvz, goalX, defStat, behindBall, out) {
  const predBx = bx + bvx * 0.25, predBz = bz + bvz * 0.25;
  const dBall = Math.hypot(predBx - px, predBz - pz);
  const sp = Math.max(5.2, Math.hypot(pvx, pvz) * 0.35 + 6.4);
  const eta = dBall / sp;
  const goalSide = Math.hypot(goalX - px, -pz * 0.45) < Math.hypot(goalX - bx, -bz * 0.45) + 1.5;
  const defN = clamp(defStat / 100, 0.4, 0.99);
  let score = 45 - dBall * 2.15 - eta * 5.2 + defN * 3.5;
  if (goalSide) score += 6.8;
  if (behindBall) score -= 4.2;
  out[0] = score; out[1] = eta;
}

function jsEvalTacticalTempoShift(matchTimeNorm, scoreDiff, ownRed, oppRed, momentum, baseTempo, baseLine, basePress, out) {
  let urgency = 0;
  if (scoreDiff < 0) urgency = clamp((matchTimeNorm - 0.35) * 0.7 + Math.abs(scoreDiff) * 0.12, 0.05, 0.55);
  else if (scoreDiff > 0) urgency = -clamp((matchTimeNorm - 0.55) * 0.65, 0, 0.35);
  const shift = urgency + (oppRed - ownRed) * 0.14 + momentum * 0.10;
  out[0] = clamp(baseTempo * (1 + shift * 0.45), 0.62, 1.48);
  out[1] = clamp(baseLine * (1 + shift * 0.42), 0.58, 1.44);
  out[2] = clamp(basePress * (1 + shift * 0.52), 0.55, 1.52);
  out[3] = clamp(0.5 + shift * 0.65, 0.15, 0.98);
}

function jsSolveInjuryTimeUrgency(elapsedSec, halfLenSec, stoppageAccumSec, scoreDiffAbs, trailingAtkCorner, momentumAbs, out) {
  const added = clamp(stoppageAccumSec + (halfLenSec > 180 ? 8 : 4), 3, 45);
  const rem = (halfLenSec + added) - elapsedSec;
  const lateFrac = clamp(1 - rem / Math.max(20, halfLenSec * 0.25), 0, 1);
  out[0] = added;
  out[1] = clamp(1 + lateFrac * (scoreDiffAbs <= 1 ? 0.55 : 0.20) + momentumAbs * 0.15, 1, 1.75);
  out[2] = (trailingAtkCorner && rem < 26 && scoreDiffAbs === 1) ? 1 : 0;
  out[3] = (lateFrac > 0.72 && scoreDiffAbs <= 1) ? 1 : 0;
}

function jsEvalNetRipplesImpulse(bx, by, bz, bvx, bvy, bvz, goalX, netDepth, out) {
  const sp = Math.hypot(bvx, Math.hypot(bvy, bvz));
  const pen = clamp((Math.abs(bx) - Math.abs(goalX)) / Math.max(0.5, netDepth), 0, 1);
  const cornerBias = clamp(Math.abs(bz) / GOAL_HW, 0, 1) * clamp(by / GOAL_H, 0, 1);
  const ripple = clamp((sp / 24) * (0.45 + pen * 0.55 + cornerBias * 0.25), 0, 1.45);
  const damp = clamp(0.32 - pen * 0.18, 0.08, 0.36);
  out[0] = ripple; out[1] = bvx * damp; out[2] = bvy * (damp * 1.15); out[3] = bvz * damp;
}

function jsSolveBallSpinRecovery(vx, vy, vz, wx, wy, wz, turfWear, moisture, eRest, out) {
  const mu = clamp(KINETIC_MU * (1 - moisture * 0.32 + turfWear * 0.14), 0.10, 0.42);
  const impN = (1 + clamp(eRest, 0.3, 0.78)) * Math.max(0, -vy);
  const slipVx = vx - wz * R, slipVz = vz + wx * R, slipSp = Math.hypot(slipVx, slipVz);
  let jx = 0, jz = 0;
  if (slipSp > 1e-4) {
    const jMag = Math.min(mu * impN, slipSp / 3.5);
    jx = -(slipVx / slipSp) * jMag;
    jz = -(slipVz / slipSp) * jMag;
  }
  const spinGain = 2.5 / R;
  out[0] = vx + jx; out[1] = Math.max(0, -vy * clamp(eRest, 0.35, 0.76)); out[2] = vz + jz;
  out[3] = wx + jz * spinGain * 0.35; out[4] = wy * (0.94 - moisture * 0.04); out[5] = wz - jx * spinGain * 0.35;
}

function jsSmoothstepKin(e0, e1, x) {
  const span = e1 - e0;
  const t = span > 1e-9 ? clamp((x - e0) / span, 0, 1) : (x >= e1 ? 1 : 0);
  return t * t * (3 - 2 * t);
}

function jsResetPose32(out32, extra4) {
  for (let i = 0; i < 32; i++) out32[i] = 0;
  out32[2] = 0.14; out32[3] = 0.14;
  out32[14] = 0.09; out32[15] = 0.09;
  out32[18] = 0.24; out32[19] = 0.24;
  extra4[0] = 0; extra4[1] = 0; extra4[2] = 0; extra4[3] = 1;
}

function jsSolveLocomotionGaitPro(speed, phase, fwdDot, latDot, turnRate, accel, cutForce,
                                  ballYaw, ballPitch, ballDist, timeSec, seed,
                                  dribble, agile, knockOn, useDir, tired, out32, extra4) {
  jsResetPose32(out32, extra4);
  const wMove = jsSmoothstepKin(0.12, 1.05, speed);
  const wJog = jsSmoothstepKin(2.00, 4.45, speed);
  const wRun = jsSmoothstepKin(4.90, 7.65, speed);
  const burstW = jsSmoothstepKin(2.6, 7.0, accel) * jsSmoothstepKin(0.6, 5.2, speed);
  const brakeW = jsSmoothstepKin(-3.0, -9.2, accel) * jsSmoothstepKin(1.2, 5.4, speed);
  const spNorm = clamp(speed / 7.5, 0, 1);

  const backW = useDir ? jsSmoothstepKin(-0.14, -0.64, fwdDot) * wMove : 0;
  const strafeW = useDir ? jsSmoothstepKin(0.32, 0.78, Math.abs(latDot)) * (1 - jsSmoothstepKin(0.50, 0.85, Math.abs(fwdDot))) * wMove : 0;

  const legSpan = lerp(lerp(0.48, 0.78, wJog), 1.06, wRun) * (1 + 0.08 * burstW) * (1 - 0.50 * strafeW) * (1 - 0.24 * backW) * (1 - 0.18 * brakeW);
  const kneeFlex = lerp(lerp(0.50, 0.96, wJog), 1.46, wRun) * (1 + 0.08 * burstW) * (1 - 0.34 * strafeW);
  const armSpan = lerp(lerp(0.36, 0.68, wJog), 1.02, wRun) * (1 + 0.14 * burstW) * (1 - 0.42 * strafeW) * (1 - 0.28 * backW);
  const elBase = lerp(0.26, lerp(lerp(0.66, 1.16, wJog), 1.54, wRun), wMove) + 0.16 * burstW - 0.20 * brakeW;
  const armElSwing = 0.28 * wMove * (0.45 + 0.55 * wRun);

  const s = Math.sin(phase), c = Math.cos(phase);
  const sDir = s * (1 - 1.76 * backW);
  const cDir = c * (1 - 1.56 * backW);

  const swingL = 0.5 * (cDir + Math.sqrt(cDir * cDir + 0.04));
  const swingR = 0.5 * (-cDir + Math.sqrt(cDir * cDir + 0.04));
  const stanceL = 0.5 * (sDir + Math.sqrt(sDir * sDir + 0.05)) * Math.max(0, -cDir * 0.5 + 0.5);
  const stanceR = 0.5 * (-sDir + Math.sqrt(sDir * sDir + 0.05)) * Math.max(0, cDir * 0.5 + 0.5);
  const toeOffL = Math.max(0, -sDir) * Math.max(0, -cDir);
  const toeOffR = Math.max(0, sDir) * Math.max(0, cDir);

  const fwdBiasL = sDir > 0 ? sDir * (1 + 0.12 * wRun) : sDir * (1 - 0.08 * wRun);
  const fwdBiasR = -sDir > 0 ? -sDir * (1 + 0.12 * wRun) : -sDir * (1 - 0.08 * wRun);

  let thL = fwdBiasL * legSpan * wMove;
  let thR = fwdBiasR * legSpan * wMove;
  const stanceYield = (0.14 * wJog + 0.17 * wRun) * (1 - backW * 0.5);
  let knL = 0.09 + (kneeFlex * swingL + stanceYield * stanceL + 0.16 * backW * Math.max(0, -sDir) + 0.26 * strafeW) * wMove + 0.06 * (1 - wMove) + 0.24 * brakeW;
  let knR = 0.09 + (kneeFlex * swingR + stanceYield * stanceR + 0.16 * backW * Math.max(0, sDir) + 0.26 * strafeW) * wMove + 0.06 * (1 - wMove) + 0.24 * brakeW;

  const pelvicDrop = (0.045 * (1 - wRun * 0.45) + 0.025 * wJog) * wMove * (1 - strafeW);
  let hipLz = pelvicDrop * Math.max(0, sDir);
  let hipRz = pelvicDrop * Math.max(0, -sDir);
  let hipYawL = -0.04 * (1 - wMove) - sDir * (0.055 + 0.045 * wRun) * wMove;
  let hipYawR = -0.04 * (1 - wMove) + sDir * (0.055 + 0.045 * wRun) * wMove;
  if (strafeW > 0.01) {
    const shuf = 0.5 + 0.5 * s;
    hipLz += strafeW * (0.08 + 0.24 * shuf);
    hipRz += strafeW * (0.08 + 0.24 * (1 - shuf));
    hipYawL -= strafeW * 0.14 * shuf;
    hipYawR -= strafeW * 0.14 * (1 - shuf);
  }

  let footL = (swingL * 0.24 - toeOffL * (0.28 + 0.18 * wRun) - 0.09 * wRun + 0.18 * brakeW) * wMove;
  let footR = (swingR * 0.24 - toeOffR * (0.28 + 0.18 * wRun) - 0.09 * wRun + 0.18 * brakeW) * wMove;
  let footRollL = (-0.05 * sDir + 0.04 * swingL) * wMove;
  let footRollR = (0.05 * sDir + 0.04 * swingR) * wMove;

  let shLx = -sDir * armSpan * wMove;
  let shRx = sDir * armSpan * wMove;
  let shLz = 0.10 + 0.07 * wRun + 0.03 * Math.abs(sDir) * wMove + 0.15 * strafeW + 0.25 * brakeW;
  let shRz = 0.10 + 0.07 * wRun + 0.03 * Math.abs(sDir) * wMove + 0.15 * strafeW + 0.25 * brakeW;
  let shLy = clamp(-sDir * 0.22 * wRun - sDir * 0.09 * wJog, -0.36, 0.36) * wMove;
  let shRy = clamp(sDir * 0.22 * wRun + sDir * 0.09 * wJog, -0.36, 0.36) * wMove;
  let elL = elBase - (sDir * 0.88 - cDir * 0.22) * armElSwing;
  let elR = elBase + (sDir * 0.88 - cDir * 0.22) * armElSwing;
  let elRollL = (0.18 + 0.22 * wRun) * wMove - sDir * 0.14 * wRun;
  let elRollR = (0.18 + 0.22 * wRun) * wMove + sDir * 0.14 * wRun;
  let wristL = (-0.07 + (sDir * 0.72 + cDir * 0.35) * (0.11 + 0.12 * wRun) - 0.16 * brakeW) * wMove;
  let wristR = (-0.07 - (sDir * 0.72 + cDir * 0.35) * (0.11 + 0.12 * wRun) - 0.16 * brakeW) * wMove;
  let wristRollL = (0.06 * cDir) * wMove + 0.14 * brakeW + 0.06 * strafeW;
  let wristRollR = (-0.06 * cDir) * wMove + 0.14 * brakeW + 0.06 * strafeW;

  const accelLean = (clamp(accel * 0.015, -0.10, 0.12) * wMove) + 0.13 * burstW - 0.14 * brakeW;
  let lean = lerp(0.035, lerp(0.09, 0.26, wRun), wMove) * (1 - 0.55 * backW) + accelLean;
  let roll = 0, torsoYaw = 0, head = 0, headYaw = 0, headRoll = 0;

  if (wMove > 0.01) {
    torsoYaw = sDir * lerp(0.05, lerp(0.13, 0.24, wRun), wMove) * wMove * (1 - 0.5 * strafeW);
    roll = s * lerp(0.024, 0.048, wRun) * wMove + latDot * 0.09 * strafeW;
    head -= 0.036 * wRun - 0.042 * backW + 0.04 * burstW;
    headRoll = -roll * 0.45;
  }

  const stepWave = 0.5 * (1 - Math.cos(phase * 2));
  const bounceAmp = lerp(0.008, lerp(0.018, 0.034, wRun), wJog);
  let yOff = stepWave * bounceAmp * wMove - 0.03 * strafeW - 0.045 * brakeW;
  lean += Math.sin(phase * 2) * lerp(0.006, 0.016, wRun) * wMove;
  head -= stepWave * 0.016 * wRun;

  const idleW = 1 - wMove;
  const br = Math.sin(timeSec * 1.75 + seed * 1.3);
  const wShift = Math.sin(timeSec * 0.68 + seed * 1.9);
  if (idleW > 0.01) {
    const shiftL = Math.max(0, wShift);
    const shiftR = Math.max(0, -wShift);
    hipLz += shiftL * 0.055 * idleW;
    hipRz += shiftR * 0.055 * idleW;
    knL += shiftR * 0.11 * idleW;
    knR += shiftL * 0.11 * idleW;
    thL -= shiftR * 0.04 * idleW;
    thR -= shiftL * 0.04 * idleW;
    roll += wShift * 0.035 * idleW;
    torsoYaw += Math.sin(timeSec * 0.85 + seed * 1.1) * 0.045 * idleW;
    shLx += (br * 0.032 + wShift * 0.025) * idleW;
    shRx -= (br * 0.032 - wShift * 0.025) * idleW;
    elL += (0.04 + br * 0.03) * idleW;
    elR += (0.04 - br * 0.03) * idleW;
    wristL += br * 0.025 * idleW;
    wristR -= br * 0.025 * idleW;
    lean += br * 0.010 * idleW;
  }

  const scanWeight = 1 - wJog;
  const ambientScan = Math.sin(timeSec * 0.92 + seed * 1.7) * 0.14 * scanWeight;
  const trackW = !dribble ? clamp(1.12 - ballDist / 36, 0.22, 0.92) : 0;
  const targetHeadYaw = clamp(ballYaw, -0.68, 0.68) * trackW;
  headYaw = lerp(ambientScan, targetHeadYaw, trackW > 0.35 ? 0.78 : 0.40);
  head += clamp(-ballPitch * 0.28, -0.18, 0.16) * trackW * (1 - wRun * 0.65);

  const bankSignal = clamp((turnRate * Math.min(speed, 7.5)) / 17.5, -1, 1) * jsSmoothstepKin(1.9, 5.0, speed);
  roll += bankSignal * 0.25;
  headRoll -= bankSignal * 0.14;
  lean += Math.abs(bankSignal) * 0.07;
  yOff -= Math.abs(bankSignal) * 0.028 + cutForce * 0.036;
  shLz += Math.abs(bankSignal) * 0.20 + cutForce * 0.15;
  shRz += Math.abs(bankSignal) * 0.20 + cutForce * 0.15;
  footRollL += bankSignal * 0.24;
  footRollR += bankSignal * 0.24;
  wristRollL += Math.abs(bankSignal) * 0.18;
  wristRollR += Math.abs(bankSignal) * 0.18;

  if (cutForce > 0.18) {
    const cf = jsSmoothstepKin(0.18, 0.95, cutForce);
    torsoYaw -= clamp(latDot, -1, 1) * 0.26 * cf;
    knL += 0.20 * cf; knR += 0.20 * cf;
    hipLz += 0.10 * cf; hipRz += 0.10 * cf;
    hipYawL -= clamp(latDot, -1, 1) * 0.22 * cf;
    hipYawR -= clamp(latDot, -1, 1) * 0.22 * cf;
    footRollL += clamp(latDot, -1, 1) * 0.22 * cf;
    footRollR += clamp(latDot, -1, 1) * 0.22 * cf;
    wristL -= 0.18 * cf; wristR -= 0.18 * cf;
  }

  if (dribble) {
    const dribBlend = Math.min(1, speed / 0.9);
    const tapR = Math.max(0, s);
    const tapL = Math.max(0, -s);
    const closeCtrl = 1 - jsSmoothstepKin(4.2, 7.8, speed) * 0.45;
    yOff -= 0.026 * dribBlend;
    hipLz += 0.07 * dribBlend; hipRz += 0.07 * dribBlend;
    hipYawR -= 0.18 * tapR * dribBlend; hipYawL += 0.18 * tapL * dribBlend;
    footRollR += 0.18 * tapR * dribBlend; footRollL -= 0.18 * tapL * dribBlend;
    const strideScale = 1 - 0.16 * closeCtrl * dribBlend;
    thL *= strideScale; thR *= strideScale;
    knL += (0.24 * closeCtrl + 0.14 * tapL) * dribBlend;
    knR += (0.24 * closeCtrl + 0.14 * tapR) * dribBlend;
    footR += (-0.28 * tapR + 0.14 * tapL) * dribBlend;
    footL += (-0.26 * tapL + 0.14 * tapR) * dribBlend;
    lean += (0.12 + 0.07 * spNorm) * dribBlend;
    roll += s * (0.055 * closeCtrl + 0.025) * dribBlend;
    torsoYaw += s * 0.095 * dribBlend;
    const scan = Math.sin(timeSec * 2.6 + seed * 0.7);
    head += (0.14 - Math.max(0, scan) * 0.08) * dribBlend;
    headYaw += scan * 0.14 * dribBlend;
    shLx *= 0.72; shRx *= 0.72;
    shLz += (0.26 + 0.10 * spNorm) * dribBlend;
    shRz += (0.26 + 0.10 * spNorm) * dribBlend;
    elL += 0.32 * dribBlend; elR += 0.32 * dribBlend;
    wristL -= 0.14 * dribBlend; wristR -= 0.14 * dribBlend;
  }

  if (agile && dribble) {
    const sway = Math.sin(timeSec * 14.5);
    yOff -= 0.05;
    hipLz += 0.16; hipRz += 0.16;
    thL *= 0.70; thR *= 0.70;
    knL += 0.38; knR += 0.38;
    lean += 0.18;
    roll += sway * 0.095;
    headRoll -= sway * 0.06;
    torsoYaw += Math.cos(timeSec * 14.5) * 0.14;
    shLz += 0.40; shRz += 0.40;
    elL += 0.46; elR += 0.46;
    wristRollL += 0.22; wristRollR += 0.22;
  }

  if (knockOn) {
    lean += 0.17;
    thL *= 1.14; thR *= 1.14;
    knL += 0.19 * swingL; knR += 0.19 * swingR;
    shLx *= 1.24; shRx *= 1.24;
    head -= 0.06;
    wristL += 0.12; wristR += 0.12;
  }

  if (tired) {
    const restT = 1 - jsSmoothstepKin(0.35, 1.4, speed);
    const pant = Math.sin(timeSec * 4.4 + seed);
    if (restT > 0.01) {
      lean = lerp(lean, 0.42 + pant * 0.035, restT);
      head = lerp(head, -0.18 + pant * 0.02, restT);
      shLx = lerp(shLx, 0.54, restT); shRx = lerp(shRx, 0.54, restT);
      shLz = lerp(shLz, 0.28, restT); shRz = lerp(shRz, 0.28, restT);
      elL = lerp(elL, 1.18, restT); elR = lerp(elR, 1.18, restT);
      wristL = lerp(wristL, 0.36, restT); wristR = lerp(wristR, 0.36, restT);
      thL = lerp(thL, 0.14, restT); thR = lerp(thR, 0.08, restT);
      knL = lerp(knL, 0.30, restT); knR = lerp(knR, 0.24, restT);
    }
    const jogT = 1 - restT;
    if (jogT > 0.01) {
      lean += 0.15 * jogT;
      head += 0.11 * jogT;
      roll += s * 0.055 * jogT;
      thL *= 1 - 0.15 * jogT;
    }
  }

  out32[0] = thL; out32[1] = thR; out32[2] = knL; out32[3] = knR;
  out32[4] = hipLz; out32[5] = hipRz; out32[6] = hipYawL; out32[7] = hipYawR;
  out32[8] = footL; out32[9] = footR; out32[10] = footRollL; out32[11] = footRollR;
  out32[12] = shLx; out32[13] = shRx; out32[14] = shLz; out32[15] = shRz;
  out32[16] = shLy; out32[17] = shRy;
  out32[18] = elL; out32[19] = elR; out32[20] = elRollL; out32[21] = elRollR;
  out32[22] = wristL; out32[23] = wristR; out32[24] = wristRollL; out32[25] = wristRollR;
  out32[26] = lean; out32[27] = torsoYaw; out32[28] = roll;
  out32[29] = head; out32[30] = headYaw; out32[31] = headRoll;
  extra4[0] = yOff; extra4[1] = 0; extra4[2] = 0; extra4[3] = 1;
}

function jsSolveJumpAirbornePro(prog, aux, holds, facingSign, out32, extra4) {
  jsResetPose32(out32, extra4);
  const p = clamp(prog, 0, 1);
  const pi = Math.PI;
  const takeOff = 1 - jsSmoothstepKin(0, 0.22, p);
  const pushOff = Math.sin(clamp(p / 0.24, 0, 1) * pi);
  const landPrep = jsSmoothstepKin(0.74, 1.0, p);
  const cr = Math.max(takeOff, landPrep);
  const up = Math.sin(clamp((p - 0.06) / 0.88, 0, 1) * pi);
  const air = jsSmoothstepKin(0.06, 0.30, p) * (1 - jsSmoothstepKin(0.72, 0.96, p));
  let groundFlag = (p < 0.06 || p > 0.92) ? 1 : 0;

  let thL = 0, thR = 0, knL = 0.14, knR = 0.14, hipLz = 0, hipRz = 0;
  let hipYawL = 0, hipYawR = 0, footL = 0, footR = 0, footRollL = 0, footRollR = 0;
  let shLx = 0, shRx = 0, shLz = 0.12, shRz = 0.12, shLy = 0, shRy = 0;
  let elL = 0.42, elR = 0.42, elRollL = 0, elRollR = 0;
  let wristL = 0, wristR = 0, wristRollL = 0, wristRollR = 0;
  let lean = 0, pitch = 0, roll = 0, torsoYaw = 0;
  let head = 0, headYaw = 0, headRoll = 0, yOff = 0, hipOff = 0;

  if (aux === 1) {
    yOff = -takeOff * 0.08 - landPrep * 0.10;
    lean = 0.20 * cr + 0.06 * air;
    shLx = lerp(0.45, holds === 1 ? 2.48 : 2.94, air) + landPrep * 0.25;
    shRx = lerp(0.45, holds === 1 ? 2.42 : 2.88, air) + landPrep * 0.25;
    shLz = lerp(0.32, holds === 1 ? 0.14 : 0.22, air);
    shRz = lerp(0.32, holds === 1 ? 0.14 : 0.22, air);
    shLy = 0.25 * air; shRy = 0.25 * air;
    elL = lerp(0.86, holds === 1 ? 0.42 : 0.22, air);
    elR = lerp(0.86, holds === 1 ? 0.48 : 0.26, air);
    elRollL = -0.35 * air; elRollR = -0.35 * air;
    wristL = -0.28 * air; wristR = -0.28 * air;
    wristRollL = -0.18 * air; wristRollR = -0.18 * air;
    thL = 0.34 * cr + 0.42 * up; knL = 0.72 * cr + 0.86 * up + 0.12;
    thR = 0.34 * cr - 0.10 * up; knR = 0.72 * cr + 0.42 * up + 0.12;
    footL = -0.26 * up - 0.12 * pushOff; footR = -0.22 * up - 0.12 * pushOff;
    head = -0.24 * air;
  } else if (aux === 4) {
    const punch = jsSmoothstepKin(0.24, 0.56, p) * (1 - jsSmoothstepKin(0.76, 1.0, p));
    yOff = -takeOff * 0.08 - landPrep * 0.10;
    lean = 0.16 * air + 0.20 * cr;
    torsoYaw = -0.24 * air + 0.48 * punch;
    shRx = lerp(0.55, 3.06, air * (0.65 + 0.35 * punch)); shRz = lerp(0.34, 0.16, air);
    elR = lerp(0.75, 0.12, air);
    shRy = 0.38 * punch; elRollR = 0.48 * punch; wristR = 0.06;
    shLx = lerp(0.55, 1.32, air); shLz = 0.62 * air + 0.18; elL = 1.18 * air + 0.45; wristL = 0.18 * air;
    thL = 0.94 * air + 0.30 * cr; knL = 1.46 * air + 0.65 * cr + 0.10;
    thR = -0.18 * air + 0.30 * cr; knR = 0.44 * air + 0.65 * cr + 0.10;
    footL = -0.32 * air; footR = -0.24 * air;
    head = -0.26 * air; headRoll = -0.10 * facingSign * punch;
  } else if (aux === 5) {
    groundFlag = (p < 0.06 || p > 0.92) ? 1 : 0;
    yOff = 0.22 * up - landPrep * 0.08;
    lean = 0.28 * up + 0.14 * landPrep;
    thL = 1.06 * up + 0.22 * landPrep; knL = 1.54 * up + 0.36 * landPrep + 0.14; hipLz = 0.14 * up;
    thR = 0.92 * up + 0.22 * landPrep; knR = 1.46 * up + 0.36 * landPrep + 0.14; hipRz = 0.14 * up;
    footL = 0.24 * up - 0.12 * landPrep; footR = 0.22 * up - 0.12 * landPrep;
    shLx = 0.78 * up + 0.25 * landPrep; shRx = -0.45 * up + 0.25 * landPrep;
    shLz = 0.78 * up + 0.18; shRz = 0.78 * up + 0.18;
    elL = 0.62; elR = 0.72;
    wristL = -0.24 * up; wristR = -0.24 * up;
    wristRollL = 0.24 * up; wristRollR = 0.24 * up;
    head = 0.16 * up;
  } else if (aux === 2) {
    groundFlag = 0;
    const whip = jsSmoothstepKin(0.30, 0.56, p) * (1 - jsSmoothstepKin(0.68, 0.92, p));
    pitch = 1.14 * up;
    hipOff = -0.18 * up;
    lean = 0.18 * up + 0.14 * whip;
    shLx = -0.64 * up + 0.45 * landPrep; shRx = -0.64 * up + 0.45 * landPrep;
    shLz = 0.52; shRz = 0.52;
    shLy = -0.22 * up; shRy = -0.22 * up;
    elL = 0.36 + 0.45 * landPrep; elR = 0.36 + 0.45 * landPrep;
    elRollL = 0.32 * air; elRollR = 0.32 * air;
    wristL = 0.24 * up; wristR = 0.24 * up;
    thL = -0.26 * up + 0.35 * landPrep; thR = -0.18 * up + 0.35 * landPrep;
    knL = 0.86 * up + 0.55 * landPrep; knR = 0.72 * up + 0.55 * landPrep;
    footL = -0.28 * up; footR = -0.28 * up;
    head = lerp(-0.40, 0.36, whip) * air;
  } else if (aux === 3) {
    yOff = -takeOff * 0.07 - landPrep * 0.10;
    thL = 0.74 * up + 0.32 * cr; knL = 1.18 * up + 0.62 * cr + 0.12;
    thR = 0.54 * up + 0.32 * cr; knR = 0.98 * up + 0.62 * cr + 0.12;
    footL = -0.22 * up - 0.14 * landPrep; footR = -0.22 * up - 0.14 * landPrep;
    shLx = 0.58 * air - 0.28 * takeOff + 0.32 * landPrep;
    shRx = 0.58 * air - 0.28 * takeOff + 0.32 * landPrep;
    shLz = 0.84 * up + 0.24; shRz = 0.84 * up + 0.24;
    elL = 0.72 + 0.20 * landPrep; elR = 0.72 + 0.20 * landPrep;
    elRollL = 0.24 * air; elRollR = 0.24 * air;
    wristL = 0.16 * air - 0.18 * landPrep; wristR = 0.16 * air - 0.18 * landPrep;
    lean = 0.22 * up + 0.24 * cr;
    head = -0.14 * air;
  } else {
    const arch = jsSmoothstepKin(0.14, 0.42, p) * (1 - jsSmoothstepKin(0.40, 0.60, p));
    const whip = jsSmoothstepKin(0.38, 0.62, p) * (1 - jsSmoothstepKin(0.68, 0.92, p));
    const split = jsSmoothstepKin(0.08, 0.36, p) * (1 - jsSmoothstepKin(0.66, 0.92, p));
    yOff = -takeOff * 0.08 - landPrep * 0.11;

    shLx = -0.48 * takeOff + 1.24 * air - 0.26 * whip + 0.36 * landPrep;
    shRx = -0.48 * takeOff + 1.16 * air - 0.26 * whip + 0.36 * landPrep;
    shLz = 0.24 * takeOff + 0.68 * air + 0.44 * landPrep;
    shRz = 0.24 * takeOff + 0.68 * air + 0.44 * landPrep;
    shLy = 0.24 * arch - 0.18 * whip; shRy = 0.24 * arch - 0.18 * whip;
    elL = 0.46 * takeOff + 0.84 * air + 0.22 * whip + 0.72 * landPrep;
    elR = 0.46 * takeOff + 0.84 * air + 0.22 * whip + 0.72 * landPrep;
    wristL = 0.22 * takeOff + 0.22 * whip - 0.16 * arch - 0.22 * landPrep;
    wristR = 0.22 * takeOff + 0.22 * whip - 0.16 * arch - 0.22 * landPrep;
    wristRollL = 0.14 * up; wristRollR = 0.14 * up;

    head = -0.10 * takeOff - 0.34 * arch + 0.52 * whip - 0.12 * (air * (1 - arch - whip));
    lean = 0.24 * takeOff - 0.14 * arch + 0.24 * whip + 0.08 * up + 0.24 * landPrep;
    roll = 0.07 * split * facingSign;
    headRoll = -roll * 0.5;

    thL = 0.34 * takeOff + 0.56 * split + 0.34 * landPrep;
    knL = 0.66 * takeOff + 0.98 * split + 0.72 * landPrep + 0.12;
    thR = 0.28 * takeOff - 0.16 * split + 0.34 * landPrep;
    knR = 0.62 * takeOff + 0.56 * split + 0.72 * landPrep + 0.12;
    footL = -0.26 * pushOff - 0.22 * air - 0.14 * landPrep;
    footR = -0.26 * pushOff - 0.18 * air - 0.14 * landPrep;
  }

  out32[0] = thL; out32[1] = thR; out32[2] = knL; out32[3] = knR;
  out32[4] = hipLz; out32[5] = hipRz; out32[6] = hipYawL; out32[7] = hipYawR;
  out32[8] = footL; out32[9] = footR; out32[10] = footRollL; out32[11] = footRollR;
  out32[12] = shLx; out32[13] = shRx; out32[14] = shLz; out32[15] = shRz;
  out32[16] = shLy; out32[17] = shRy;
  out32[18] = elL; out32[19] = elR; out32[20] = elRollL; out32[21] = elRollR;
  out32[22] = wristL; out32[23] = wristR; out32[24] = wristRollL; out32[25] = wristRollR;
  out32[26] = lean; out32[27] = torsoYaw; out32[28] = roll;
  out32[29] = head; out32[30] = headYaw; out32[31] = headRoll;
  extra4[0] = yOff; extra4[1] = pitch; extra4[2] = hipOff; extra4[3] = groundFlag;
}

function jsSolveKickBiomechanicsPro(prog, aux, varCode, facingSign, out32, extra4) {
  jsResetPose32(out32, extra4);
  const p = clamp(prog, 0, 1);
  const pi = Math.PI;

  let thL = 0, thR = 0, knL = 0.14, knR = 0.14, hipLz = 0, hipRz = 0;
  let hipYawL = 0, hipYawR = 0, footL = 0, footR = 0, footRollL = 0, footRollR = 0;
  let shLx = 0, shRx = 0, shLz = 0.14, shRz = 0.14, shLy = 0, shRy = 0;
  let elL = 0.45, elR = 0.45, elRollL = 0, elRollR = 0;
  let wristL = 0, wristR = 0, wristRollL = 0, wristRollR = 0;
  let lean = 0, pitch = 0, roll = 0, torsoYaw = 0;
  let head = 0, headYaw = 0, headRoll = 0, yOff = 0, hipOff = 0;
  let groundFlag = 1;

  if (aux === -2 && varCode === 1) {
    const air = Math.sin(p * pi);
    const wKick = jsSmoothstepKin(0.22, 0.56, p) * (1 - jsSmoothstepKin(0.68, 1.0, p));
    groundFlag = 0;
    yOff = 0.34 * air;
    pitch = 1.04 * air;
    lean = 0.42 * air;
    head = -0.52 * air;
    thL = -0.34 * air; knL = 1.12 * air + 0.12;
    thR = -1.16 * wKick - 0.14 * air;
    knR = 1.68 * wKick + 0.34 * air;
    footR = 0.54 * air;
    shLx = 1.14 * air; shRx = 1.14 * air; shLz = 0.90 * air + 0.12; shRz = 0.90 * air + 0.12;
    elL = 0.42; elR = 0.42;
    wristL = 0.30 * air; wristR = 0.30 * air;
    wristRollL = 0.24 * air; wristRollR = 0.24 * air;
  } else if (aux === 4 && varCode === 1) {
    const air = Math.sin(p * pi);
    const wUp = jsSmoothstepKin(0, 0.30, p);
    const wKick = jsSmoothstepKin(0.26, 0.58, p);
    const rec = 1 - jsSmoothstepKin(0.70, 1.0, p);
    groundFlag = 0;
    yOff = 0.54 * air;
    pitch = -1.64 * air;
    roll = -0.22 * air;
    torsoYaw = (-0.24 + p * 0.78) * air;
    head = 0.34 * air;
    thL = lerp(1.14 * wUp, -0.34 * air, wKick); knL = 0.40 * air + 0.10;
    thR = lerp(-0.60 * wUp, 1.76 * rec, wKick);
    knR = lerp(0.86 * wUp, 0.10 + 0.26 * (1 - rec), wKick);
    footR = -0.46 * air;
    hipYawR = -0.14 * wKick * rec;
    shLx = -0.52 * air; shRx = -0.64 * air; shLz = 0.90 * air + 0.12; shRz = 0.90 * air + 0.12;
    elL = 0.48; elR = 0.48;
    wristL = 0.26 * air; wristR = 0.26 * air;
  } else if (aux === 4) {
    const air = Math.sin(p * pi);
    const wUp = jsSmoothstepKin(0, 0.34, p);
    const wKick = jsSmoothstepKin(0.26, 0.56, p);
    const rec = 1 - jsSmoothstepKin(0.68, 1.0, p);
    groundFlag = 0;
    yOff = 0.28 * air;
    roll = -0.92 * air;
    pitch = -0.46 * air;
    torsoYaw = (-0.38 + p * 1.08) * air;
    thL = -0.34 * air; knL = 0.84 * air + 0.12;
    thR = lerp(-1.12 * wUp, 1.24 * rec, wKick);
    knR = lerp(1.22 * wUp, 0.14 + 0.22 * (1 - rec), wKick);
    footR = lerp(-0.28, -0.44, wKick) * air;
    hipYawR = -0.22 * wKick * rec;
    footRollR = 0.22 * wKick * rec;
    shLx = 0.60 * air; shRx = -0.68 * air; shLz = 0.80 * air + 0.12; shRz = 0.70 * air + 0.12;
    elL = 0.50; elR = 0.50;
    wristL = -0.22 * air; wristR = 0.18 * air;
    head = 0.16 * air; headRoll = 0.36 * air;
  } else if (aux === 7) {
    const air = Math.sin(p * pi);
    const wUp = jsSmoothstepKin(0, 0.34, p);
    const wKick = jsSmoothstepKin(0.26, 0.56, p);
    const rec = 1 - jsSmoothstepKin(0.68, 1.0, p);
    groundFlag = 0;
    yOff = 0.24 * air;
    roll = 0.94 * air * facingSign;
    pitch = -0.18 * air;
    torsoYaw = (-0.42 + p * 1.18) * air;
    thL = 0.34 * air; knL = 0.96 * air + 0.12;
    thR = lerp(-0.84 * wUp, 1.24 * rec, wKick);
    knR = lerp(1.14 * wUp, 0.14 + 0.22 * (1 - rec), wKick);
    footR = -0.42 * air;
    hipYawR = -0.20 * wKick * rec;
    shLx = 0.70 * air; shRx = -0.56 * air; shLz = 0.84 * air + 0.12; shRz = 0.78 * air + 0.12;
    elL = 0.45; elR = 0.45;
    wristL = -0.20 * air; wristR = 0.18 * air;
    headRoll = -0.32 * air * facingSign;
  } else {
    const k = aux === 5 ? 1.22 : aux === 6 ? 1.06 : aux === 3 ? 0.88 : 1.02;
    const wUp = jsSmoothstepKin(0, 0.30, p);
    const wWhip = jsSmoothstepKin(0.24, 0.50, p);
    const wFollow = jsSmoothstepKin(0.44, 0.78, p);
    const wRec = jsSmoothstepKin(0.66, 1.0, p);
    const actEnv = Math.sin(p * pi);

    thR = -1.12 * k * wUp * (1 - wWhip) + (1.16 * k * wWhip) * (1 - 0.68 * wRec);
    knR = (1.34 * k * wUp * (1 - wWhip * 0.90)) + (0.12 + 0.30 * wFollow * (1 - 0.45 * wRec));
    footR = lerp(-0.20 * wUp, aux === 3 ? -0.10 : -0.38, wWhip) * (1 - 0.54 * wRec);

    thL = -0.15 * actEnv + 0.12 * wFollow * (1 - wRec);
    knL = 0.18 + 0.34 * actEnv;
    footL = 0.06 * actEnv;
    hipYawL = -0.16 * actEnv;
    footRollL = 0.10 * actEnv;

    lean = (0.14 * wUp * (1 - wWhip) + (aux === 5 ? 0.32 : -0.16 * k) * wWhip) * (1 - 0.64 * wRec);
    torsoYaw = (-0.36 * k * wUp + (aux === 6 ? -0.58 : 0.74 * k) * wWhip) * (1 - 0.52 * wRec);

    if (aux === 3) {
      roll = -0.28 * actEnv;
      hipRz = 0.34 * actEnv;
      hipYawR = -0.56 * actEnv;
      footRollR = 0.34 * actEnv;
    } else if (aux === 6) {
      roll = 0.24 * actEnv;
      hipRz = -0.34 * actEnv;
      hipLz = 0.14 * actEnv;
      hipYawR = 0.48 * actEnv;
      footRollR = -0.38 * actEnv;
    } else {
      roll = -0.16 * k * actEnv;
      hipYawR = -0.18 * actEnv;
      footRollR = 0.14 * actEnv;
    }

    shLx = 0.82 * k * actEnv;
    shLz = 0.56 * k * actEnv + 0.12;
    shLy = 0.30 * actEnv;
    shRx = -0.64 * k * actEnv;
    shRz = 0.36 * k * actEnv + 0.12;
    shRy = -0.24 * actEnv;
    elL = lerp(0.55, 0.44, actEnv);
    elR = lerp(0.55, 0.58, actEnv);
    elRollL = -0.30 * actEnv;
    elRollR = 0.26 * actEnv;
    wristL = -0.24 * actEnv;
    wristRollL = 0.26 * actEnv;
    wristR = 0.16 * actEnv;
    wristRollR = -0.12 * actEnv;

    head = 0.15 * wUp - 0.12 * wFollow;
    headYaw = -0.11 * wUp + 0.13 * wFollow;
    headRoll = -roll * 0.42;
  }

  out32[0] = thL; out32[1] = thR; out32[2] = knL; out32[3] = knR;
  out32[4] = hipLz; out32[5] = hipRz; out32[6] = hipYawL; out32[7] = hipYawR;
  out32[8] = footL; out32[9] = footR; out32[10] = footRollL; out32[11] = footRollR;
  out32[12] = shLx; out32[13] = shRx; out32[14] = shLz; out32[15] = shRz;
  out32[16] = shLy; out32[17] = shRy;
  out32[18] = elL; out32[19] = elR; out32[20] = elRollL; out32[21] = elRollR;
  out32[22] = wristL; out32[23] = wristR; out32[24] = wristRollL; out32[25] = wristRollR;
  out32[26] = lean; out32[27] = torsoYaw; out32[28] = roll;
  out32[29] = head; out32[30] = headYaw; out32[31] = headRoll;
  extra4[0] = yOff; extra4[1] = pitch; extra4[2] = hipOff; extra4[3] = groundFlag;
}

function jsSolvePassKinematicsPro(prog, aux, varCode, facingSign, out32, extra4) {
  jsResetPose32(out32, extra4);
  const p = clamp(prog, 0, 1);
  const pi = Math.PI;
  const env = Math.sin(p * pi);

  let thL = 0, thR = 0, knL = 0.14, knR = 0.14, hipLz = 0, hipRz = 0;
  let hipYawL = 0, hipYawR = 0, footL = 0, footR = 0, footRollL = 0, footRollR = 0;
  let shLx = 0, shRx = 0, shLz = 0.14, shRz = 0.14, shLy = 0, shRy = 0;
  let elL = 0.45, elR = 0.45, elRollL = 0, elRollR = 0;
  let wristL = 0, wristR = 0, wristRollL = 0, wristRollR = 0;
  let lean = 0, roll = 0, torsoYaw = 0, head = 0, headYaw = 0, headRoll = 0;

  if (aux === -2) {
    const wind = jsSmoothstepKin(0, 0.34, p) * (1 - jsSmoothstepKin(0.30, 0.56, p));
    const kickBack = jsSmoothstepKin(0.28, 0.58, p) * (1 - jsSmoothstepKin(0.62, 1.0, p));
    headYaw = 0.56 * env;
    headRoll = -0.10 * env;
    lean = 0.22 * env;
    thL = 0.28 * env; knL = 0.42 * env + 0.10; footL = 0.05 * env;
    thR = 0.34 * wind - 0.86 * kickBack;
    knR = 0.26 * wind + 0.90 * kickBack + 0.12;
    footR = 0.36 * kickBack;
    hipYawR = 0.20 * kickBack;
    shLx = 0.54 * env; shRx = -0.42 * env; shLz = 0.46 * env + 0.10; shRz = 0.46 * env + 0.10;
    wristL = -0.18 * env; wristR = 0.18 * env;
  } else if (aux === -1) {
    const whip = jsSmoothstepKin(0.24, 0.54, p);
    const rec = 1 - jsSmoothstepKin(0.62, 1.0, p);
    lean = 0.20 * env;
    roll = 0.26 * env;
    torsoYaw = -0.50 * env;
    thL = 0.12 * env; knL = 0.48 * env + 0.10; hipLz = 0.18 * env; hipYawL = -0.18 * env;
    hipRz = -0.60 * env; hipYawR = 0.36 * env;
    thR = lerp(-0.40 * jsSmoothstepKin(0, 0.34, p), 0.70 * rec, whip);
    knR = 0.74 * env + 0.14; footR = -0.24 * env; footRollR = -0.26 * env;
    shLz = 0.74 * env + 0.12; shRz = 0.62 * env + 0.12; shLx = 0.44 * env; shRx = -0.34 * env;
    elRollL = -0.24 * env; elRollR = 0.24 * env;
    wristL = -0.20 * env; wristR = 0.18 * env;
    head = 0.12 * env; headRoll = -0.14 * env;
  } else if (aux === 2) {
    const wUp = jsSmoothstepKin(0, 0.30, p);
    const wWhip = jsSmoothstepKin(0.22, 0.50, p);
    const wFollow = jsSmoothstepKin(0.44, 0.78, p);
    const wRec = jsSmoothstepKin(0.64, 1.0, p);

    thR = -1.02 * wUp * (1 - wWhip) + (1.06 * wWhip) * (1 - 0.66 * wRec);
    knR = (1.22 * wUp * (1 - wWhip * 0.88)) + (0.14 + 0.28 * wFollow * (1 - 0.46 * wRec));
    footR = lerp(-0.18 * wUp, -0.28, wWhip) * (1 - 0.55 * wRec);
    hipRz = 0.22 * env;
    hipYawR = -0.42 * env;
    footRollR = 0.24 * env;

    thL = -0.14 * env + 0.10 * wFollow * (1 - wRec);
    knL = 0.18 + 0.30 * env; footL = 0.06 * env; hipYawL = -0.14 * env;
    lean = (0.10 * wUp * (1 - wWhip) - 0.15 * wWhip) * (1 - 0.66 * wRec);
    roll = -0.22 * env;
    torsoYaw = (-0.28 * wUp + 0.58 * wWhip) * (1 - 0.52 * wRec);

    shLx = 0.72 * env; shLz = 0.54 * env + 0.12; shLy = 0.22 * env;
    shRx = -0.56 * env; shRz = 0.36 * env + 0.12; shRy = -0.18 * env;
    elL = lerp(0.55, 0.46, env); elR = lerp(0.55, 0.54, env);
    wristL = -0.20 * env; wristRollL = 0.22 * env; wristR = 0.14 * env;
    head = 0.12 * wUp - 0.10 * wFollow;
    headRoll = 0.10 * env;
  } else {
    const wUp = jsSmoothstepKin(0, 0.28, p);
    const wWhip = jsSmoothstepKin(0.18, 0.48, p);
    const wFollow = jsSmoothstepKin(0.40, 0.78, p);
    const wRec = jsSmoothstepKin(0.62, 1.0, p);

    thR = -0.56 * wUp * (1 - wWhip) + (0.64 * wWhip) * (1 - 0.70 * wRec);
    knR = (0.72 * wUp * (1 - wWhip * 0.84)) + (0.16 + 0.24 * wFollow * (1 - 0.46 * wRec));
    footR = lerp(-0.08 * wUp, -0.04, wWhip) * (1 - 0.55 * wRec);
    hipRz = (varCode === 1 ? 0.38 : 0.26) * env;
    hipYawR = -0.62 * env;
    footRollR = 0.24 * env;

    thL = -0.12 * env + 0.10 * wFollow * (1 - wRec);
    knL = 0.20 + 0.26 * env; footL = 0.05 * env; hipYawL = -0.12 * env;
    lean = (0.08 * wUp * (1 - wWhip) + 0.04 * wWhip) * (1 - 0.65 * wRec);
    roll = -0.12 * env;
    torsoYaw = (varCode === 1 ? -0.28 * env : (-0.18 * wUp + 0.34 * wWhip) * (1 - 0.52 * wRec));

    shLx = 0.44 * env; shLz = 0.42 * env + 0.12; shLy = 0.14 * env;
    shRx = -0.34 * env; shRz = 0.30 * env + 0.12; shRy = -0.14 * env;
    elL = lerp(0.60, 0.50, env); elR = lerp(0.60, 0.54, env);
    elRollL = -0.18 * env; elRollR = 0.16 * env;
    wristL = -0.16 * env; wristRollL = 0.16 * env; wristR = 0.12 * env;

    head = 0.12 * wUp - 0.06 * wFollow;
    if (varCode === 1) {
      headYaw = -0.74 * env;
      headRoll = 0.12 * env;
    } else {
      headRoll = 0.07 * env;
    }
  }

  out32[0] = thL; out32[1] = thR; out32[2] = knL; out32[3] = knR;
  out32[4] = hipLz; out32[5] = hipRz; out32[6] = hipYawL; out32[7] = hipYawR;
  out32[8] = footL; out32[9] = footR; out32[10] = footRollL; out32[11] = footRollR;
  out32[12] = shLx; out32[13] = shRx; out32[14] = shLz; out32[15] = shRz;
  out32[16] = shLy; out32[17] = shRy;
  out32[18] = elL; out32[19] = elR; out32[20] = elRollL; out32[21] = elRollR;
  out32[22] = wristL; out32[23] = wristR; out32[24] = wristRollL; out32[25] = wristRollR;
  out32[26] = lean; out32[27] = torsoYaw; out32[28] = roll;
  out32[29] = head; out32[30] = headYaw; out32[31] = headRoll;
  extra4[0] = 0; extra4[1] = 0; extra4[2] = 0; extra4[3] = 1;
}

function jsSolveTackleKinematicsPro(prog, mode, aux, holds, varCode, facingSign, timeSec, out32, extra4) {
  jsResetPose32(out32, extra4);
  const p = clamp(prog, 0, 1);
  const pi = Math.PI;

  let thL = 0, thR = 0, knL = 0.14, knR = 0.14, hipLz = 0, hipRz = 0;
  let hipYawL = 0, hipYawR = 0, footL = 0, footR = 0, footRollL = 0, footRollR = 0;
  let shLx = 0, shRx = 0, shLz = 0.14, shRz = 0.14, shLy = 0, shRy = 0;
  let elL = 0.45, elR = 0.45, elRollL = 0, elRollR = 0;
  let wristL = 0, wristR = 0, wristRollL = 0, wristRollR = 0;
  let lean = 0, pitch = 0, roll = 0, torsoYaw = 0;
  let head = 0, headYaw = 0, headRoll = 0, yOff = 0, hipOff = 0;
  let groundFlag = 1;

  if (mode === 2) {
    const drop = jsSmoothstepKin(0, 0.18, p) * (1 - jsSmoothstepKin(0.26, 0.54, p));
    const snap = jsSmoothstepKin(0.12, 0.46, p) * (1 - jsSmoothstepKin(0.64, 1.0, p));
    const rec = jsSmoothstepKin(0.64, 1.0, p);

    if (aux === 1) {
      yOff = -0.08 * (drop + snap * 0.7);
      roll = 0.42 * snap - 0.12 * drop; lean = 0.24 * (drop + snap); torsoYaw = -0.44 * snap;
      thL = 0.28 * snap + 0.18 * drop; thR = 0.44 * snap + 0.18 * drop;
      knL = 0.56 * snap + 0.28 * drop + 0.10; knR = 0.48 * snap + 0.28 * drop + 0.10;
      hipLz = 0.22 * snap; hipRz = -0.24 * snap;
      shLx = 0.42; elL = 1.54; shLz = 0.10; elRollL = 0.56; wristL = 0.12;
      shRx = -0.28; elR = 0.85; shRz = 0.54; wristR = -0.18;
      headRoll = -0.18 * snap;
    } else if (aux === 2) {
      hipOff = -0.25 * snap - 0.08 * drop;
      thR = 1.40 * snap - 0.34 * drop; knR = 0.06 + 0.24 * rec; footR = 0.40 * snap;
      thL = -0.76 * snap + 0.24 * drop; knL = 0.96 * snap + 0.32 * drop; footL = -0.26 * snap;
      lean = 0.52 * snap + 0.16 * drop; torsoYaw = 0.42 * snap;
      shLz = 0.90 * snap + 0.12; shRz = 0.90 * snap + 0.12; shLx = -0.40 * snap; shRx = -0.40 * snap;
      wristL = -0.26 * snap; wristR = -0.26 * snap; wristRollL = 0.22 * snap; wristRollR = 0.22 * snap;
      head = -0.18 * snap;
    } else if (aux === 3) {
      yOff = -0.07 * snap;
      torsoYaw = -0.60 * snap + 0.16 * drop;
      roll = 0.24 * snap; lean = 0.30 * snap;
      hipRz = -0.58 * snap; hipYawR = -0.60 * snap; footRollR = 0.34 * snap;
      thR = 0.94 * snap - 0.20 * drop; knR = 0.86 * snap; footR = -0.32 * snap;
      thL = -0.18 * snap; knL = 0.64 * (drop + snap) + 0.10; hipYawL = -0.18 * snap;
      shLx = 0.64 * snap; shRx = -0.44 * snap; shLz = 0.80 * snap + 0.12; shRz = 0.72 * snap + 0.12;
      wristL = -0.22 * snap; wristR = 0.18 * snap;
    } else if (aux === 4) {
      yOff = -0.14 * (drop + snap * 0.8);
      hipLz = 0.38 * snap; hipRz = 0.38 * snap; hipYawL = -0.24 * snap; hipYawR = -0.24 * snap;
      torsoYaw = 0.66 * snap; roll = -0.16 * snap; lean = 0.22 * snap;
      thR = 0.62 * snap; knR = 0.34 * snap; footR = -0.24 * snap;
      thL = 0.12 * snap; knL = 0.78 * snap + 0.15;
      shLx = -0.26 * (drop + snap); shRx = -0.26 * (drop + snap);
      shLz = -0.08 * (drop + snap) + 0.12 * rec; shRz = -0.08 * (drop + snap) + 0.12 * rec;
      elL = lerp(0.45, 1.50, drop + snap); elR = elL;
      elRollL = 0.44 * (drop + snap); elRollR = elRollL;
      wristL = 0.22 * (drop + snap); wristR = wristL;
    } else {
      yOff = -0.08 * drop;
      thR = 1.24 * snap - 0.26 * drop; knR = 0.08 + 0.24 * drop + 0.24 * rec; footR = 0.34 * snap;
      thL = -0.60 * snap + 0.18 * drop; knL = 1.04 * snap + 0.34 * drop; footL = -0.24 * snap;
      lean = 0.44 * snap + 0.18 * drop; torsoYaw = 0.38 * snap;
      shLz = 0.84 * snap + 0.12; shRz = 0.84 * snap + 0.12; shLx = -0.34 * snap; shRx = -0.34 * snap;
      wristL = -0.22 * snap; wristR = -0.22 * snap;
      head = -0.16 * snap;
    }
  } else if (mode === 3) {
    const e = jsSmoothstepKin(0, 0.16, p);
    const mid = jsSmoothstepKin(0.16, 0.52, p);
    const settle = jsSmoothstepKin(0.64, 1.0, p);
    groundFlag = 0;

    if (aux === 1) {
      pitch = -1.30 * e + settle * 0.48;
      roll = 0.32 * Math.sin(p * pi);
      hipOff = -0.68 * e + settle * 0.24;
      thR = 0.56 * e + 0.22 * Math.sin(mid * pi); knR = 0.06; footR = -0.32 * e; hipRz = -0.28 * e;
      hipYawR = -0.24 * e; footRollR = 0.26 * e;
      thL = 0.42 * mid; knL = 1.20 * e; hipLz = 0.38 * e;
      lean = 0.34 * e; torsoYaw = 0.42 * e;
      shLx = -1.10 * e + settle * 0.84; shRx = 0.72 * e;
      shLz = 0.76 * e + 0.12; shRz = 0.76 * e + 0.12; elL = 0.38; elR = 0.64;
      elRollL = 0.52 * e; wristL = 0.92 * e * (1 - settle * 0.6);
      wristR = -0.22 * e;
      head = -0.24 * e;
    } else if (aux === 2) {
      pitch = -0.94 * e + settle * 0.38;
      roll = -0.44 * e;
      hipOff = -0.60 * e + settle * 0.20;
      thR = 0.44 * e; knR = 0.06; footR = -0.22 * e; hipRz = -0.18 * e;
      thL = 0.18 * e; knL = 1.30 * e; hipLz = 0.32 * e;
      lean = 0.18 * e; torsoYaw = 0.56 * e;
      shLx = -0.28 * e; shRx = -0.28 * e; shLz = -0.06 * e; shRz = -0.06 * e; elL = lerp(0.45, 1.52, e); elR = elL;
      wristL = 0.20 * e; wristR = 0.20 * e;
    } else {
      pitch = -1.24 * e + settle * 0.44;
      hipOff = -0.66 * e + settle * 0.24;
      thR = 0.42 * e; knR = 0.05; footR = -0.28 * e; hipRz = -0.16 * e;
      hipYawR = -0.18 * e; footRollR = 0.18 * e;
      thL = 0.08; knL = 1.42 * e; hipLz = 0.28 * e;
      lean = 0.36 * e; torsoYaw = 0.26 * e;
      shLx = -1.04 * e + settle * 0.84; shRx = -0.60 * e + settle * 0.56;
      shLz = 0.56 * e + settle * 0.34 + 0.10; shRz = 0.56 * e + settle * 0.34 + 0.10; elL = 0.40; elR = 0.54;
      elRollL = 0.55 * e; wristL = 0.94 * e * (1 - settle * 0.65);
      wristR = -0.20 * e;
      roll = Math.sin(p * pi) * 0.18;
      head = -0.22 * e;
    }
  } else {
    groundFlag = 0;
    if (aux === 1) {
      const e = 1 - jsSmoothstepKin(0.16, 1.0, p);
      const push = Math.sin(p * pi);
      pitch = -1.20 * e; hipOff = -0.64 * e; lean = 0.36 * e + 0.18 * push;
      thL = 0.14 + 0.36 * push; knL = 0.86 * e + 0.44 * push + 0.10;
      thR = 0.32 * e; knR = 0.12 + (1 - e) * 0.34;
      shLx = -0.80 * e + 0.50 * push; shRx = -0.56 * e + 0.40 * push;
      wristL = 0.80 * e; wristR = 0.40 * push;
      head = -0.16 * e;
    } else if (aux >= 2) {
      const land = 1 - jsSmoothstepKin(0.08, 0.44, p);
      const pushUp = jsSmoothstepKin(0.16, 0.56, p) * (1 - jsSmoothstepKin(0.68, 1.0, p));
      const stand = jsSmoothstepKin(0.56, 1.0, p);
      if (aux === 4) {
        pitch = 0.92 * land + 0.34 * pushUp;
        roll = 0.26 * land * facingSign;
        hipOff = -0.56 * land - 0.32 * pushUp;
        lean = 0.28 * pushUp + 0.10 * (1 - stand);
        head = -0.24 * land - 0.12 * pushUp;
        thL = 0.25 * land + 0.60 * pushUp; knL = 0.42 * land + 1.12 * pushUp + 0.14 * (1 - stand);
        thR = -0.10 * land + 0.12 * pushUp; knR = 0.36 * land + 0.84 * pushUp + 0.14 * (1 - stand);
        if (holds === 1) {
          shLx = 1.32 * land + 1.10 * pushUp + 0.96 * stand; shRx = shLx;
          shLz = 0.14; shRz = 0.14; elL = 1.28; elR = 1.28;
        } else {
          shLx = 1.70 * land + 1.26 * pushUp + 0.30 * stand;
          shRx = 1.48 * land + 1.14 * pushUp + 0.30 * stand;
          shLz = 0.28 * land + 0.20 * pushUp + 0.10; shRz = 0.26 * land + 0.20 * pushUp + 0.10;
          elL = 0.85 * land + 0.38 * pushUp + 0.24; elR = 0.72 * land + 0.42 * pushUp + 0.24;
          wristL = 0.70 * pushUp; wristR = 0.70 * pushUp;
        }
      } else {
        const sLoc = (aux === 2 ? 1 : -1) * facingSign;
        const isRLead = sLoc > 0;
        roll = sLoc * (1.36 * land + 0.38 * pushUp);
        torsoYaw = sLoc * (0.24 * land - 0.18 * pushUp);
        hipOff = -0.54 * land - 0.30 * pushUp;
        lean = 0.34 * pushUp + 0.14 * (1 - stand);
        head = -0.22 * land - 0.12 * pushUp;
        headYaw = -sLoc * 0.22 * land;
        const leadTh = -0.12 * land + 0.22 * pushUp;
        const leadKn = 0.34 * land + 0.92 * pushUp + 0.14 * (1 - stand);
        const topTh = 0.26 * land + 0.66 * pushUp;
        const topKn = 0.62 * land + 1.16 * pushUp + 0.14 * (1 - stand);
        if (isRLead) { thR = leadTh; knR = leadKn; thL = topTh; knL = topKn; }
        else { thL = leadTh; knL = leadKn; thR = topTh; knR = topKn; }
        if (holds === 1) {
          shLx = 1.62 * land + 1.06 * pushUp + 0.96 * stand; shRx = shLx;
          shLz = 0.16; shRz = 0.16;
          elL = 1.15 * land + 1.32 * (1 - land); elR = elL;
        } else {
          const leadSx = 2.00 * land + 1.16 * pushUp + 0.28 * stand;
          const leadSz = 0.12 * land + 0.26 * pushUp + 0.10;
          const leadEl = 0.52 * land + 0.28 * pushUp + 0.24;
          const topSx = 1.90 * land + 0.90 * pushUp + 0.28 * stand;
          const topSz = 0.18 * land + 0.42 * pushUp + 0.10;
          const topEl = 0.62 * land + 0.72 * pushUp + 0.24;
          if (isRLead) {
            shRx = leadSx; shRz = leadSz; elR = leadEl; wristR = 0.66 * pushUp;
            shLx = topSx; shLz = topSz; elL = topEl; wristL = 0.50 * pushUp;
          } else {
            shLx = leadSx; shLz = leadSz; elL = leadEl; wristL = 0.66 * pushUp;
            shRx = topSx; shRz = topSz; elR = topEl; wristR = 0.50 * pushUp;
          }
        }
      }
    } else if (varCode === 1) {
      const trip = jsSmoothstepKin(0, 0.28, p);
      const writhe = jsSmoothstepKin(0.28, 0.72, p) * (1 - jsSmoothstepKin(0.72, 1.0, p));
      const stand = jsSmoothstepKin(0.68, 1.0, p);
      pitch = (1.42 * trip - 0.18 * writhe) * (1 - stand);
      hipOff = (-0.70 * trip - 0.04 * writhe) * (1 - stand);
      lean = -0.26 * (1 - trip) + 0.22 * stand;
      head = -0.34 * trip;
      headYaw = 0.56 * writhe;
      thL = -0.22 * trip + 0.46 * stand; knL = 0.35 * trip + 0.92 * stand + 0.12;
      thR = 0.18 * trip; knR = 0.84 * writhe + 0.20 * stand + 0.12;
      shLx = 1.16 * trip + 0.92 * stand; shRx = 1.06 * trip + 0.92 * stand;
      shLz = 0.54 * trip + 0.10; shRz = 0.54 * trip + 0.10; elL = 0.72; elR = 0.72;
      wristL = 0.44 * stand; wristR = 0.44 * stand;
    } else if (varCode === 2) {
      const rollT = jsSmoothstepKin(0, 0.42, p);
      const appeal = jsSmoothstepKin(0.36, 0.78, p) * (1 - jsSmoothstepKin(0.82, 1.0, p));
      const stand = jsSmoothstepKin(0.76, 1.0, p);
      pitch = (1.12 * Math.sin(clamp(p * 1.45, 0, 1) * pi)) * (1 - stand);
      roll = 1.30 * rollT * (1 - stand);
      hipOff = -0.62 * (1 - stand * 0.85);
      thL = 0.54 * appeal; knL = 1.14 * appeal + 0.20;
      thR = 0.25 * rollT; knR = 0.66 * appeal + 0.12;
      shRx = 1.92 * appeal + 0.44 * stand; shRz = 0.82 * appeal + 0.10; elR = 0.26;
      shLx = 1.12 * rollT; shLz = 0.44; elL = 0.84;
      wristR = -0.32 * appeal; wristL = 0.40 * stand;
      headYaw = -0.38 * appeal;
    } else {
      const trip = jsSmoothstepKin(0, 0.24, p);
      const clutch = jsSmoothstepKin(0.24, 0.68, p) * (1 - jsSmoothstepKin(0.68, 1.0, p));
      const stand = jsSmoothstepKin(0.68, 1.0, p);
      const pulse = Math.sin(timeSec * 10) * 0.08 * clutch;
      pitch = (1.36 * trip) * (1 - stand) + 0.26 * clutch;
      roll = 0.36 * trip * (1 - stand) + pulse;
      hipOff = (-0.70 * trip) * (1 - stand) - 0.28 * clutch;
      thR = 0.80 * clutch + 0.14 * trip; knR = 1.34 * clutch + 0.24 * trip + 0.12;
      thL = 0.12 * trip + 0.50 * stand; knL = 0.38 * trip + 0.90 * stand + 0.12;
      shLx = 1.22 * trip + 1.12 * clutch + 0.82 * stand;
      shRx = 1.16 * trip + 1.12 * clutch + 0.82 * stand;
      shLz = 0.48 * trip - 0.18 * clutch + 0.10; shRz = 0.48 * trip - 0.18 * clutch + 0.10;
      elL = 0.82 + 0.44 * clutch; elR = 0.82 + 0.44 * clutch;
      wristL = 0.34 * clutch; wristR = 0.34 * clutch;
      head = -0.28 * trip + 0.22 * clutch;
    }
  }

  out32[0] = thL; out32[1] = thR; out32[2] = knL; out32[3] = knR;
  out32[4] = hipLz; out32[5] = hipRz; out32[6] = hipYawL; out32[7] = hipYawR;
  out32[8] = footL; out32[9] = footR; out32[10] = footRollL; out32[11] = footRollR;
  out32[12] = shLx; out32[13] = shRx; out32[14] = shLz; out32[15] = shRz;
  out32[16] = shLy; out32[17] = shRy;
  out32[18] = elL; out32[19] = elR; out32[20] = elRollL; out32[21] = elRollR;
  out32[22] = wristL; out32[23] = wristR; out32[24] = wristRollL; out32[25] = wristRollR;
  out32[26] = lean; out32[27] = torsoYaw; out32[28] = roll;
  out32[29] = head; out32[30] = headYaw; out32[31] = headRoll;
  extra4[0] = yOff; extra4[1] = pitch; extra4[2] = hipOff; extra4[3] = groundFlag;
}

function jsSolveLimbSpringIkPro(target32, state32, spring16, extra4, dt, h, state, prevState,
                                aux, skillOrTrap, accel, turnRate, seed, landImpact, snap, out32, ikOut4) {
  const targetYOff = extra4[0];
  const targetPitch = extra4[1];
  const targetHipOff = extra4[2];
  const ground = extra4[3] > 0.5;
  const thighL = 0.44 * h, shinL = 0.465 * h;
  const computeHipY = (thL, knL, thR, knR) => {
    if (ground) {
      const fl = thighL * Math.cos(thL) + shinL * Math.cos(thL - knL);
      const fr = thighL * Math.cos(thR) + shinL * Math.cos(thR - knR);
      return Math.max(fl, fr) + 0.025 * h;
    }
    let hy = 0.93 * h + targetHipOff * h;
    if (state === 4 || state === 3 || (state === 6 && aux !== 0)) hy = Math.max(0.24 * h, hy);
    return hy;
  };

  if (snap || dt <= 0) {
    for (let i = 0; i < 32; i++) { state32[i] = target32[i]; out32[i] = target32[i]; }
    for (let i = 0; i < 14; i++) spring16[i] = 0;
    spring16[14] = accel; spring16[15] = turnRate;
    ikOut4[0] = targetYOff;
    ikOut4[1] = computeHipY(target32[0], target32[2], target32[1], target32[3]);
    ikOut4[2] = targetPitch;
    ikOut4[3] = targetHipOff;
    return;
  }

  const explosive = (state === 1 || state === 2 || state === 3 || state === 6 || state === 8);
  const airOrSkill = (state === 5 || (state === 0 && (aux >= 1 || skillOrTrap)));
  const recovering = (state === 4);
  const leavingAction = (prevState !== 0 && state === 0);

  const coreRate = explosive ? 20.5 : airOrSkill ? 17.5 : recovering ? 14.0 : leavingAction ? 12.5 : 17.0;
  const limbRate = explosive ? 19.5 : airOrSkill ? 17.0 : recovering ? 13.5 : leavingAction ? 13.0 : 16.5;
  const distalRate = explosive ? 15.5 : airOrSkill ? 14.0 : recovering ? 11.5 : leavingAction ? 11.0 : 13.5;
  const hipRate = explosive ? 18.0 : recovering ? 13.5 : leavingAction ? 12.0 : 16.0;

  const aCore = 1 - Math.exp(-coreRate * dt);
  const aLimb = 1 - Math.exp(-limbRate * dt);
  const aDist = 1 - Math.exp(-distalRate * dt);
  const ah = 1 - Math.exp(-hipRate * dt);

  for (let i = 0; i < 32; i++) {
    let a = aLimb;
    if (i === 0 || i === 1 || i === 4 || i === 5 || i === 6 || i === 7 || i === 26 || i === 27 || i === 28) a = aCore;
    else if ((i >= 8 && i <= 11) || (i >= 18 && i <= 25) || i >= 29) a = aDist;

    if (i === 27 && Math.abs(target32[i] - state32[i]) > Math.PI) {
      state32[i] += angDiff(state32[i], target32[i]) * a;
    } else {
      state32[i] += (target32[i] - state32[i]) * a;
    }
  }

  const stepDt = Math.min(dt, 0.033);
  const dAccel = accel - spring16[14];
  const dTurn = turnRate - spring16[15];
  spring16[14] = accel;
  spring16[15] = turnRate;

  if (Math.abs(dAccel) > 5.2) spring16[1] += clamp(-dAccel * 0.042, -1.45, 1.45);
  if (Math.abs(dTurn) > 4.6) spring16[5] += clamp(dTurn * 0.055, -1.4, 1.4);
  if (state === 1 && prevState !== 1) {
    spring16[9] += 1.05;
    spring16[11] += 0.65;
  }
  if (state === 10 && prevState !== 10) {
    spring16[1] += 2.0;
    spring16[3] += (seed % 2 ? 1 : -1) * 1.9;
    spring16[7] += 2.4;
    spring16[9] += 2.3;
  }
  const impact = Math.max(0, landImpact);
  if ((prevState === 6 && state === 4) || (prevState === 5 && state === 0) || (prevState !== 4 && state === 4) || impact > 0.15) {
    const mul = impact > 0.15 ? clamp(impact, 0.55, 1.55) : 1.0;
    spring16[1] += 1.45 * mul;
    spring16[7] += 2.1 * mul;
    spring16[9] += 2.0 * mul;
    spring16[11] += 1.85 * mul;
    spring16[13] += 2.35 * mul;
  }

  const stepSpring = (idx, w2, damp, lim) => {
    const nv = spring16[idx + 1] + (-w2 * spring16[idx] - damp * spring16[idx + 1]) * stepDt;
    const nk = clamp(spring16[idx] + nv * stepDt, -lim, lim);
    spring16[idx] = nk;
    spring16[idx + 1] = nv;
  };
  stepSpring(0, 52, 11.2, 0.30);
  stepSpring(2, 48, 10.6, 0.30);
  stepSpring(4, 54, 11.4, 0.30);
  stepSpring(6, 62, 12.0, 0.28);
  stepSpring(8, 46, 10.2, 0.30);
  stepSpring(10, 56, 11.6, 0.30);
  stepSpring(12, 58, 12.6, 0.28);

  const squat = Math.max(0, spring16[12]);

  for (let i = 0; i < 32; i++) out32[i] = state32[i];
  out32[0] += squat * 0.46;
  out32[1] += squat * 0.46;
  out32[2] = Math.max(0.02, out32[2] + spring16[10] * 0.48 + squat * 0.94);
  out32[3] = Math.max(0.02, out32[3] + spring16[10] * 0.48 + squat * 0.94);
  out32[8] += spring16[10] * 0.20 + squat * 0.26;
  out32[9] += spring16[10] * 0.20 + squat * 0.26;
  out32[12] += spring16[8] * 0.42;
  out32[13] += spring16[8] * 0.32;
  out32[14] += Math.abs(spring16[8]) * 0.34 + squat * 0.32;
  out32[15] += Math.abs(spring16[8]) * 0.34 + squat * 0.32;
  out32[18] += spring16[8] * 0.26 + squat * 0.18;
  out32[19] += spring16[8] * 0.26 + squat * 0.18;
  out32[22] += spring16[8] * 0.22 - squat * 0.34;
  out32[23] += spring16[8] * 0.22 - squat * 0.34;
  out32[26] += spring16[0] + squat * 0.30;
  out32[27] += spring16[4];
  out32[28] += spring16[2];
  out32[29] += spring16[6] - squat * 0.14;

  const targetHy = computeHipY(out32[0], out32[2], out32[1], out32[3]);
  ikOut4[0] = ikOut4[0] + (targetYOff - squat * 0.16 - ikOut4[0]) * ah;
  ikOut4[1] = ikOut4[1] + (targetHy - ikOut4[1]) * ah;
  if (Math.abs(targetPitch - ikOut4[2]) > Math.PI) ikOut4[2] += angDiff(ikOut4[2], targetPitch) * aCore;
  else ikOut4[2] += (targetPitch - ikOut4[2]) * aCore;
  ikOut4[3] = targetHipOff;
}

// Unified exports 21..56

export function solveShotConversionProArr(sx, sz, goalX, aimZ, gkX, gkZ, gkVz, shooterFin, shooterPow, shooterCurv, power, finesse, outside, outBuf) {
  if (native) native.solveShotConversionPro(sx, sz, goalX, aimZ, gkX, gkZ, gkVz, shooterFin, shooterPow, shooterCurv, power, finesse, outside, outBuf);
  else jsSolveShotConversionPro(sx, sz, goalX, aimZ, gkX, gkZ, gkVz, shooterFin, shooterPow, shooterCurv, power, finesse, outside, outBuf);
}

export function evalOffsideTrapTimingArr(ballX, ballZ, atkDir, lineX, runnerX, runnerZ, runnerVx, runnerVz, passerKicking, passDist, tacLine, teamSync, outBuf) {
  if (native) native.evalOffsideTrapTiming(ballX, ballZ, atkDir, lineX, runnerX, runnerZ, runnerVx, runnerVz, passerKicking, passDist, tacLine, teamSync, outBuf);
  else jsEvalOffsideTrapTiming(ballX, ballZ, atkDir, lineX, runnerX, runnerZ, runnerVx, runnerVz, passerKicking, passDist, tacLine, teamSync, outBuf);
}

export function solveCrossTrajectoryProArr(sx, sz, tx, tz, tvx, tvz, gkX, gkZ, boxDefenders, crossStat, curveStat, crossMode, outBuf) {
  if (native) native.solveCrossTrajectoryPro(sx, sz, tx, tz, tvx, tvz, gkX, gkZ, boxDefenders, crossStat, curveStat, crossMode, outBuf);
  else jsSolveCrossTrajectoryPro(sx, sz, tx, tz, tvx, tvz, gkX, gkZ, boxDefenders, crossStat, curveStat, crossMode, outBuf);
}

export function evalDribbleEvasionConeArr(px, pz, vx, vz, atkDir, goalX, dribStat, agiStat, oppBuf, oppCount, outBuf) {
  if (native) native.evalDribbleEvasionCone(px, pz, vx, vz, atkDir, goalX, dribStat, agiStat, oppBuf, oppCount, outBuf);
  else jsEvalDribbleEvasionCone(px, pz, vx, vz, atkDir, goalX, dribStat, agiStat, oppBuf, oppCount, outBuf);
}

export function solveOneTwoWallPassArr(px, pz, mateX, mateZ, mateVx, mateVz, defX, defZ, atkDir, passStat, visionStat, outBuf) {
  if (native) native.solveOneTwoWallPass(px, pz, mateX, mateZ, mateVx, mateVz, defX, defZ, atkDir, passStat, visionStat, outBuf);
  else jsSolveOneTwoWallPass(px, pz, mateX, mateZ, mateVx, mateVz, defX, defZ, atkDir, passStat, visionStat, outBuf);
}

export function solveBodyLeanInertiaArr(vx, vz, wantVx, wantVz, mass, agiStat, balStat, turfGrip, curLean, dt, outBuf) {
  if (native) native.solveBodyLeanInertia(vx, vz, wantVx, wantVz, mass, agiStat, balStat, turfGrip, curLean, dt, outBuf);
  else jsSolveBodyLeanInertia(vx, vz, wantVx, wantVz, mass, agiStat, balStat, turfGrip, curLean, dt, outBuf);
}

export function evalAdvantagePlayProArr(foulX, foulZ, atkDir, carrierVx, carrierVz, severity, foulZoneDanger, nearbyAtk, nearbyDef, nearestDefDist, matchTimeNorm, outBuf) {
  if (native) native.evalAdvantagePlayPro(foulX, foulZ, atkDir, carrierVx, carrierVz, severity, foulZoneDanger, nearbyAtk, nearbyDef, nearestDefDist, matchTimeNorm, outBuf);
  else jsEvalAdvantagePlayPro(foulX, foulZ, atkDir, carrierVx, carrierVz, severity, foulZoneDanger, nearbyAtk, nearbyDef, nearestDefDist, matchTimeNorm, outBuf);
}

export function evalRefereePersonalityCallArr(strictness, matchTimeNorm, scoreDiffAbs, foulSeverity, prevFouls, prevYellows, inBox, lastMan, crowdHeat, outBuf) {
  if (native) native.evalRefereePersonalityCall(strictness, matchTimeNorm, scoreDiffAbs, foulSeverity, prevFouls, prevYellows, inBox, lastMan, crowdHeat, outBuf);
  else jsEvalRefereePersonalityCall(strictness, matchTimeNorm, scoreDiffAbs, foulSeverity, prevFouls, prevYellows, inBox, lastMan, crowdHeat, outBuf);
}

export function solveGkSweeperInterceptArr(gkX, gkZ, goalX, bx, bz, bvx, bvz, runnerX, runnerZ, runnerSp, gkSpeed, gkAnticip, outBuf) {
  if (native) native.solveGkSweeperIntercept(gkX, gkZ, goalX, bx, bz, bvx, bvz, runnerX, runnerZ, runnerSp, gkSpeed, gkAnticip, outBuf);
  else jsSolveGkSweeperIntercept(gkX, gkZ, goalX, bx, bz, bvx, bvz, runnerX, runnerZ, runnerSp, gkSpeed, gkAnticip, outBuf);
}

export function solveGkDistributionVisionArr(gkX, gkZ, atkDir, pressDist, mateBuf, mateCount, kickStat, visionStat, outBuf) {
  if (native) native.solveGkDistributionVision(gkX, gkZ, atkDir, pressDist, mateBuf, mateCount, kickStat, visionStat, outBuf);
  else jsSolveGkDistributionVision(gkX, gkZ, atkDir, pressDist, mateBuf, mateCount, kickStat, visionStat, outBuf);
}

export function solveCornerRoutineProArr(cornerX, cornerZ, goalX, atkDir, sideSign, gkX, gkZ, mateBuf, mateCount, cornerStat, outBuf) {
  if (native) native.solveCornerRoutinePro(cornerX, cornerZ, goalX, atkDir, sideSign, gkX, gkZ, mateBuf, mateCount, cornerStat, outBuf);
  else jsSolveCornerRoutinePro(cornerX, cornerZ, goalX, atkDir, sideSign, gkX, gkZ, mateBuf, mateCount, cornerStat, outBuf);
}

export function solvePenaltyMindgameArr(penStat, compStat, gkRefl, gkRead, matchPressure, stutter, aimBias, randU, outBuf) {
  if (native) native.solvePenaltyMindgame(penStat, compStat, gkRefl, gkRead, matchPressure, stutter, aimBias, randU, outBuf);
  else jsSolvePenaltyMindgame(penStat, compStat, gkRefl, gkRead, matchPressure, stutter, aimBias, randU, outBuf);
}

export function evalCounterAttackTriggerArr(ballX, ballZ, atkDir, atkAhead, defBehind, carrierSp, openLaneWidth, tacCounter, outBuf) {
  if (native) native.evalCounterAttackTrigger(ballX, ballZ, atkDir, atkAhead, defBehind, carrierSp, openLaneWidth, tacCounter, outBuf);
  else jsEvalCounterAttackTrigger(ballX, ballZ, atkDir, atkAhead, defBehind, carrierSp, openLaneWidth, tacCounter, outBuf);
}

export function solveDefensiveCompactnessArr(ballX, ballZ, atkDir, anchorX, anchorZ, lineX, widthScale, compactScale, ballSideWeight, outBuf) {
  if (native) native.solveDefensiveCompactness(ballX, ballZ, atkDir, anchorX, anchorZ, lineX, widthScale, compactScale, ballSideWeight, outBuf);
  else jsSolveDefensiveCompactness(ballX, ballZ, atkDir, anchorX, anchorZ, lineX, widthScale, compactScale, ballSideWeight, outBuf);
}

export function evalManMarkingShadowArr(defX, defZ, carrierX, carrierZ, markX, markZ, goalX, defStat, tacTightness, outBuf) {
  if (native) native.evalManMarkingShadow(defX, defZ, carrierX, carrierZ, markX, markZ, goalX, defStat, tacTightness, outBuf);
  else jsEvalManMarkingShadow(defX, defZ, carrierX, carrierZ, markX, markZ, goalX, defStat, tacTightness, outBuf);
}

export function solveHeaderRedirectProArr(headStat, jumpTiming, ballVx, ballVy, ballVz, aimAng, power, contestPress, strStat, outBuf, impactRelY = 0, jumpBoost = 1) {
  if (native) native.solveHeaderRedirectPro(headStat, jumpTiming, ballVx, ballVy, ballVz, aimAng, power, contestPress, strStat, outBuf, impactRelY, jumpBoost);
  else jsSolveHeaderRedirectPro(headStat, jumpTiming, ballVx, ballVy, ballVz, aimAng, power, contestPress, strStat, outBuf, impactRelY, jumpBoost);
}

export function solveVolleyHalfvolleyProArr(ballY, ballVy, volStat, balStat, techStat, relAngle, power, outBuf) {
  if (native) native.solveVolleyHalfvolleyPro(ballY, ballVy, volStat, balStat, techStat, relAngle, power, outBuf);
  else jsSolveVolleyHalfvolleyPro(ballY, ballVy, volStat, balStat, techStat, relAngle, power, outBuf);
}

export function solveShieldingPivotProArr(px, pz, tx, tz, atkDir, strStat, balStat, stamina, pressForce, outBuf) {
  if (native) native.solveShieldingPivotPro(px, pz, tx, tz, atkDir, strStat, balStat, stamina, pressForce, outBuf);
  else jsSolveShieldingPivotPro(px, pz, tx, tz, atkDir, strStat, balStat, stamina, pressForce, outBuf);
}

export function evalSkillMoveOutcomeArr(skillId, dribStat, agiStat, defStat, defVx, defVz, px, pz, dx, dz, timingQ, outBuf) {
  if (native) native.evalSkillMoveOutcome(skillId, dribStat, agiStat, defStat, defVx, defVz, px, pz, dx, dz, timingQ, outBuf);
  else jsEvalSkillMoveOutcome(skillId, dribStat, agiStat, defStat, defVx, defVz, px, pz, dx, dz, timingQ, outBuf);
}

export function evalStaminaRecoveryBudgetArr(stamina, fatigue, matchTimeNorm, scoreDiff, teamStamAvg, tacPressing, inPossession, transition, outBuf) {
  if (native) native.evalStaminaRecoveryBudget(stamina, fatigue, matchTimeNorm, scoreDiff, teamStamAvg, tacPressing, inPossession, transition, outBuf);
  else jsEvalStaminaRecoveryBudget(stamina, fatigue, matchTimeNorm, scoreDiff, teamStamAvg, tacPressing, inPossession, transition, outBuf);
}

export function evalCrowdMomentumWaveArr(curMom, eventImp, homeAdvantage, timeNorm, scoreDiff, dt, outBuf) {
  if (native) native.evalCrowdMomentumWave(curMom, eventImp, homeAdvantage, timeNorm, scoreDiff, dt, outBuf);
  else jsEvalCrowdMomentumWave(curMom, eventImp, homeAdvantage, timeNorm, scoreDiff, dt, outBuf);
}

export function solveWeatherBallAeroArr(weatherCode, altitudeKm, tempC, baseWindX, baseWindZ, gustPhase, outBuf) {
  if (native) native.solveWeatherBallAero(weatherCode, altitudeKm, tempC, baseWindX, baseWindZ, gustPhase, outBuf);
  else jsSolveWeatherBallAero(weatherCode, altitudeKm, tempC, baseWindX, baseWindZ, gustPhase, outBuf);
}

export function evalGkWallCoordArr(fkX, fkZ, goalX, distToGoal, oppShooters, fkDanger, outBuf) {
  if (native) native.evalGkWallCoord(fkX, fkZ, goalX, distToGoal, oppShooters, fkDanger, outBuf);
  else jsEvalGkWallCoord(fkX, fkZ, goalX, distToGoal, oppShooters, fkDanger, outBuf);
}

export function solveThrowInTacticsArr(tx, tz, atkDir, mateBuf, mateCount, throwStat, outBuf) {
  if (native) native.solveThrowInTactics(tx, tz, atkDir, mateBuf, mateCount, throwStat, outBuf);
  else jsSolveThrowInTactics(tx, tz, atkDir, mateBuf, mateCount, throwStat, outBuf);
}

export function solveClearanceSafetyProArr(px, pz, goalX, atkDir, oppBuf, oppCount, strStat, outBuf) {
  if (native) native.solveClearanceSafetyPro(px, pz, goalX, atkDir, oppBuf, oppCount, strStat, outBuf);
  else jsSolveClearanceSafetyPro(px, pz, goalX, atkDir, oppBuf, oppCount, strStat, outBuf);
}

export function evalSwitchPlayerPriorityArr(px, pz, pvx, pvz, bx, bz, bvx, bvz, goalX, defStat, behindBall, outBuf) {
  if (native) native.evalSwitchPlayerPriority(px, pz, pvx, pvz, bx, bz, bvx, bvz, goalX, defStat, behindBall, outBuf);
  else jsEvalSwitchPlayerPriority(px, pz, pvx, pvz, bx, bz, bvx, bvz, goalX, defStat, behindBall, outBuf);
}

export function evalTacticalTempoShiftArr(matchTimeNorm, scoreDiff, ownRed, oppRed, momentum, baseTempo, baseLine, basePress, outBuf) {
  if (native) native.evalTacticalTempoShift(matchTimeNorm, scoreDiff, ownRed, oppRed, momentum, baseTempo, baseLine, basePress, outBuf);
  else jsEvalTacticalTempoShift(matchTimeNorm, scoreDiff, ownRed, oppRed, momentum, baseTempo, baseLine, basePress, outBuf);
}

export function solveInjuryTimeUrgencyArr(elapsedSec, halfLenSec, stoppageAccumSec, scoreDiffAbs, trailingAtkCorner, momentumAbs, outBuf) {
  if (native) native.solveInjuryTimeUrgency(elapsedSec, halfLenSec, stoppageAccumSec, scoreDiffAbs, trailingAtkCorner, momentumAbs, outBuf);
  else jsSolveInjuryTimeUrgency(elapsedSec, halfLenSec, stoppageAccumSec, scoreDiffAbs, trailingAtkCorner, momentumAbs, outBuf);
}

export function evalNetRipplesImpulseArr(bx, by, bz, bvx, bvy, bvz, goalX, netDepth, outBuf) {
  if (native) native.evalNetRipplesImpulse(bx, by, bz, bvx, bvy, bvz, goalX, netDepth, outBuf);
  else jsEvalNetRipplesImpulse(bx, by, bz, bvx, bvy, bvz, goalX, netDepth, outBuf);
}

export function solveBallSpinRecoveryArr(vx, vy, vz, wx, wy, wz, turfWear, moisture, eRest, outBuf) {
  if (native) native.solveBallSpinRecovery(vx, vy, vz, wx, wy, wz, turfWear, moisture, eRest, outBuf);
  else jsSolveBallSpinRecovery(vx, vy, vz, wx, wy, wz, turfWear, moisture, eRest, outBuf);
}

export function solveLocomotionGaitProArr(speed, phase, fwdDot, latDot, turnRate, accel, cutForce,
                                          ballYaw, ballPitch, ballDist, timeSec, seed,
                                          dribble, agile, knockOn, useDir, tired, out32, extra4) {
  if (native) native.solveLocomotionGaitPro(speed, phase, fwdDot, latDot, turnRate, accel, cutForce,
                                           ballYaw, ballPitch, ballDist, timeSec, seed,
                                           dribble, agile, knockOn, useDir, tired, out32, extra4);
  else jsSolveLocomotionGaitPro(speed, phase, fwdDot, latDot, turnRate, accel, cutForce,
                                ballYaw, ballPitch, ballDist, timeSec, seed,
                                dribble, agile, knockOn, useDir, tired, out32, extra4);
}

export function solveJumpAirborneProArr(prog, aux, holds, facingSign, out32, extra4) {
  if (native) native.solveJumpAirbornePro(prog, aux, holds, facingSign, out32, extra4);
  else jsSolveJumpAirbornePro(prog, aux, holds, facingSign, out32, extra4);
}

export function solveKickBiomechanicsProArr(prog, aux, varCode, facingSign, out32, extra4) {
  if (native) native.solveKickBiomechanicsPro(prog, aux, varCode, facingSign, out32, extra4);
  else jsSolveKickBiomechanicsPro(prog, aux, varCode, facingSign, out32, extra4);
}

export function solvePassKinematicsProArr(prog, aux, varCode, facingSign, out32, extra4) {
  if (native) native.solvePassKinematicsPro(prog, aux, varCode, facingSign, out32, extra4);
  else jsSolvePassKinematicsPro(prog, aux, varCode, facingSign, out32, extra4);
}

export function solveTackleKinematicsProArr(prog, mode, aux, holds, varCode, facingSign, timeSec, out32, extra4) {
  if (native) native.solveTackleKinematicsPro(prog, mode, aux, holds, varCode, facingSign, timeSec, out32, extra4);
  else jsSolveTackleKinematicsPro(prog, mode, aux, holds, varCode, facingSign, timeSec, out32, extra4);
}

export function solveLimbSpringIkProArr(target32, state32, spring16, extra4, dt, h, state, prevState,
                                        aux, skillOrTrap, accel, turnRate, seed, landImpact, snap, out32, ikOut4) {
  if (native) native.solveLimbSpringIkPro(target32, state32, spring16, extra4, dt, h, state, prevState,
                                          aux, skillOrTrap, accel, turnRate, seed, landImpact, snap, out32, ikOut4);
  else jsSolveLimbSpringIkPro(target32, state32, spring16, extra4, dt, h, state, prevState,
                              aux, skillOrTrap, accel, turnRate, seed, landImpact, snap, out32, ikOut4);
}

// ---------------------------------------------------------------------------
// #57. Rebote viscoelástico con deformación Hertziana y mordida de giro
// ---------------------------------------------------------------------------
function jsSolveBallDeformationBounce(vx, vy, vz, wx, wy, wz, impactVy, turfWear, moisture, baseRest, isIndoor, out6) {
  const vImp = Math.max(0, Math.abs(impactVy));
  const wear = isIndoor ? 0 : clamp(turfWear, 0, 0.45);
  const wet = isIndoor ? 0 : clamp(moisture, 0, 1);
  const rBall = isIndoor ? 0.10 : 0.11;

  const compStrain = clamp((vImp - 3.0) / 24.0, 0, 1);
  const hystLoss = isIndoor
    ? (0.045 * compStrain + 0.055 * compStrain * compStrain)
    : (0.075 * compStrain + 0.090 * compStrain * compStrain + wear * 0.06);
  const effRest = clamp(baseRest * (1 - hystLoss) * (1 - wet * 0.12), 0.18, 0.86);
  const newVy = vImp > 0.05 ? vImp * effRest : 0;

  const slipX = vx + wz * rBall;
  const slipZ = vz - wx * rBall;
  const slipSpd = Math.hypot(slipX, slipZ);

  const muBase = isIndoor ? 0.24 : (0.48 - wet * 0.21 + wear * 0.10);
  const gripFrac = slipSpd > 0.02
    ? clamp((muBase * (1 + compStrain * 0.35) * vImp * 0.12) / (slipSpd + 0.35), 0, isIndoor ? 0.42 : 0.62)
    : 0;

  const jX = -slipX * gripFrac * 0.42;
  const jZ = -slipZ * gripFrac * 0.42;

  let outVx = vx + jX;
  let outVz = vz + jZ;

  if (!isIndoor && wet > 0.25 && vImp > 1.2) {
    const skidBoost = 1 + wet * 0.06 * (1 - clamp(Math.abs(wx) + Math.abs(wz), 0, 12) / 16);
    outVx *= skidBoost;
    outVz *= skidBoost;
  }

  const invIR = 1.5 / rBall;
  const outWx = clamp(wx + jZ * invIR * 0.48, -42, 42);
  const outWz = clamp(wz - jX * invIR * 0.48, -42, 42);
  const spinYDrag = isIndoor ? 0.88 : (0.80 - wear * 0.08 + wet * 0.08);
  const outWy = clamp(wy * clamp(spinYDrag, 0.55, 0.96), -28, 28);

  out6[0] = outVx;
  out6[1] = newVy;
  out6[2] = outVz;
  out6[3] = outWx;
  out6[4] = outWy;
  out6[5] = outWz;
}

export function solveBallDeformationBounceArr(vx, vy, vz, wx, wy, wz, impactVy, turfWear, moisture, baseRest, isIndoor, out6) {
  if (native && native.solveBallDeformationBounce) {
    native.solveBallDeformationBounce(vx, vy, vz, wx, wy, wz, impactVy, turfWear, moisture, baseRest, !!isIndoor, out6);
  } else {
    jsSolveBallDeformationBounce(vx, vy, vz, wx, wy, wz, impactVy, turfWear, moisture, baseRest, !!isIndoor, out6);
  }
}

// ---------------------------------------------------------------------------
// #58. Crisis de arrastre de Reynolds y efecto knuckleball (vórtices de Kármán)
// ---------------------------------------------------------------------------
function jsSolveAeroKnuckleDrag(x, y, z, vx, vy, vz, wx, wy, wz, airDensity, dt, timeSec, dragMul, out6) {
  const spd = Math.sqrt(vx * vx + vy * vy + vz * vz);
  if (spd < 1.0 || dt <= 0.0) {
    out6[0] = vx; out6[1] = vy; out6[2] = vz;
    out6[3] = 1.0; out6[4] = 0.0; out6[5] = 0.0;
    return;
  }

  const rho = clamp(airDensity, 0.72, 1.18);
  const reMid = 20.5;
  const crisisSig = 1.0 / (1.0 + Math.exp(-(spd - reMid) * 0.38));
  const cdRatio = (1.0 - 0.36 * crisisSig) * clamp(dragMul, 0.65, 1.35);

  const kDiff = (cdRatio - 1.0) * 0.022 * rho * spd;
  const dragScale = Math.exp(-kDiff * dt);
  let dvx = vx * (dragScale - 1.0);
  let dvy = vy * (dragScale - 1.0);
  let dvz = vz * (dragScale - 1.0);

  const spinMag = Math.sqrt(wx * wx + wy * wy + wz * wz);
  const lowSpinFactor = clamp(1.0 - spinMag / 5.5, 0.0, 1.0);
  const speedFactor = clamp((spd - 14.5) / 14.0, 0.0, 1.0);
  const knuckleAmp = lowSpinFactor * lowSpinFactor * speedFactor * rho;

  let latAcc = 0.0;
  let dipAcc = 0.0;
  if (knuckleAmp > 0.01 && y > 0.45) {
    const hs = Math.hypot(vx, vz);
    if (hs > 1.0) {
      const rx = -vz / hs;
      const rz = vx / hs;
      const phaseSeed = (x * 0.17 + z * 0.23) * 0.25;
      const oscLat = 0.65 * Math.sin(timeSec * 11.4 + phaseSeed)
                   + 0.35 * Math.sin(timeSec * 19.7 - phaseSeed * 1.6);
      const oscVert = 0.55 * Math.cos(timeSec * 13.8 + phaseSeed * 0.8) - 0.45;
      latAcc = knuckleAmp * 2.65 * oscLat;
      const lateDip = (0.35 + 0.65 * Math.exp(-((spd - 19.0) * (spd - 19.0)) / 36.0));
      dipAcc = knuckleAmp * 1.85 * oscVert * lateDip;
      dvx += rx * latAcc * dt;
      dvz += rz * latAcc * dt;
      dvy += dipAcc * dt;
    }
  }

  out6[0] = vx + dvx;
  out6[1] = vy + dvy;
  out6[2] = vz + dvz;
  out6[3] = cdRatio;
  out6[4] = latAcc;
  out6[5] = dipAcc;
}

export function solveAeroKnuckleDragArr(x, y, z, vx, vy, vz, wx, wy, wz, airDensity, dt, timeSec, dragMul, out6) {
  if (native && native.solveAeroKnuckleDrag) {
    native.solveAeroKnuckleDrag(x, y, z, vx, vy, vz, wx, wy, wz, airDensity, dt, timeSec, dragMul, out6);
  } else {
    jsSolveAeroKnuckleDrag(x, y, z, vx, vy, vz, wx, wy, wz, airDensity, dt, timeSec, dragMul, out6);
  }
}

// ---------------------------------------------------------------------------
// #59. Solver iterativo Gauss-Seidel multi-cuerpo para melés y córners
// ---------------------------------------------------------------------------
function jsSolveMultiBodyImpulsePro(pBuf, count, stride, iters, dt) {
  if (!pBuf || count < 2 || stride < 16) return 0;
  const nIters = Math.max(1, Math.min(iters | 0, 6));
  const safeDt = clamp(dt, 0.004, 0.05);
  const slop = 0.008;
  const baumgarte = 0.36;
  const muTang = 0.24;
  let resolvedContacts = 0;

  for (let it = 0; it < nIters; it++) {
    for (let i = 0; i < count; i++) {
      const ao = i * stride;
      const fixA = pBuf[ao + 9];
      const radA = Math.max(0.20, pBuf[ao + 5]);
      const massA = Math.max(45.0, pBuf[ao + 7]) * (1.0 + (pBuf[ao + 8] - 70.0) * 0.005);
      const invMA = fixA > 0.5 ? 0.0 : (1.0 / massA);

      for (let j = i + 1; j < count; j++) {
        const bo = j * stride;
        const fixB = pBuf[bo + 9];
        if (fixA > 0.5 && fixB > 0.5) continue;

        const dx = pBuf[bo] - pBuf[ao];
        const dz = pBuf[bo + 2] - pBuf[ao + 2];
        const minDist = radA + Math.max(0.20, pBuf[bo + 5]);
        const distSq = dx * dx + dz * dz;
        if (distSq >= minDist * minDist) continue;

        const dist = Math.sqrt(Math.max(1e-8, distSq));
        const nx = dist > 1e-4 ? dx / dist : 1.0;
        const nz = dist > 1e-4 ? dz / dist : 0.0;
        const pen = minDist - dist;
        const massB = Math.max(45.0, pBuf[bo + 7]) * (1.0 + (pBuf[bo + 8] - 70.0) * 0.005);
        const invMB = fixB > 0.5 ? 0.0 : (1.0 / massB);
        const invSum = invMA + invMB;
        if (invSum <= 1e-8) continue;

        if (it === 0) resolvedContacts++;

        const corrMag = (Math.max(0.0, pen - slop) * baumgarte) / invSum;
        if (invMA > 0.0) { pBuf[ao] -= nx * corrMag * invMA; pBuf[ao + 2] -= nz * corrMag * invMA; }
        if (invMB > 0.0) { pBuf[bo] += nx * corrMag * invMB; pBuf[bo + 2] += nz * corrMag * invMB; }

        const rvx = pBuf[bo + 3] - pBuf[ao + 3];
        const rvz = pBuf[bo + 4] - pBuf[ao + 4];
        const vn = rvx * nx + rvz * nz;
        const bias = Math.max(0.0, pen - slop) * 0.25 / safeDt;

        if (vn < 0.0 || pen > slop * 2.0) {
          const e = pBuf[ao + 10] !== pBuf[bo + 10] ? 0.14 : 0.06;
          let jn = (-(1.0 + e) * Math.min(0.0, vn) + bias * 0.12) / invSum;
          jn = clamp(jn, 0.0, 420.0);

          const jnx = nx * jn, jnz = nz * jn;
          if (invMA > 0.0) { pBuf[ao + 3] -= jnx * invMA; pBuf[ao + 4] -= jnz * invMA; }
          if (invMB > 0.0) { pBuf[bo + 3] += jnx * invMB; pBuf[bo + 4] += jnz * invMB; }

          const tx = -nz, tz = nx;
          const vt = rvx * tx + rvz * tz;
          const jt = clamp(-vt / invSum, -jn * muTang, jn * muTang);
          const jtx = tx * jt, jtz = tz * jt;
          if (invMA > 0.0) { pBuf[ao + 3] -= jtx * invMA; pBuf[ao + 4] -= jtz * invMA; }
          if (invMB > 0.0) { pBuf[bo + 3] += jtx * invMB; pBuf[bo + 4] += jtz * invMB; }

          if (it === 0 && pBuf[ao + 10] !== pBuf[bo + 10] && jn > 90.0) {
            const extraImb = clamp((jn - 90.0) / 1400.0, 0.0, 0.08);
            if (invMA > 0.0) pBuf[ao + 13] = Math.max(pBuf[ao + 13], extraImb * (massB / (massA + massB)));
            if (invMB > 0.0) pBuf[bo + 13] = Math.max(pBuf[bo + 13], extraImb * (massA / (massA + massB)));
          }
        }
      }
    }
  }
  return resolvedContacts;
}

export function solveMultiBodyImpulseProArr(pBuf, count, stride = 16, iters = 3, dt = 0.016667) {
  if (native && native.solveMultiBodyImpulsePro) {
    return native.solveMultiBodyImpulsePro(pBuf, count, stride, iters, dt);
  }
  return jsSolveMultiBodyImpulsePro(pBuf, count, stride, iters, dt);
}

// ---------------------------------------------------------------------------
// #60. Reacción contextual del arquero, cierre de ángulo y estabilidad
// ---------------------------------------------------------------------------
function jsSolveGkDeflectionReaction(
  baseReact, minReact, isImposible, deflectAge, yAtGoal, isFutsal,
  gkX, gkZ, carrierX, carrierZ, goalX, idealX, idealZ, fatigue, nerves, out5,
) {
  const rawReact = isImposible
    ? Math.max(minReact, baseReact * 0.68)
    : Math.max(minReact, baseReact);

  const freshDeflect = deflectAge >= 0.0 && deflectAge < 0.30;
  const surpriseMul = freshDeflect
    ? (1.25 + clamp((0.30 - deflectAge) / 0.30, 0.0, 1.0) * 0.15)
    : 1.0;

  const lowCapBase = yAtGoal < 0.72 ? (isFutsal ? 0.14 : 0.22) : 0.45;
  const lowShotCap = lowCapBase * surpriseMul;

  let angleFactor = 0.0;
  if (Math.hypot(carrierX - goalX, carrierZ) > 0.05) {
    const lgx = goalX - carrierX, lgz = -carrierZ;
    const lgLen = Math.hypot(lgx, lgz);
    const kgx = gkX - carrierX, kgz = gkZ - carrierZ;
    const kgLen = Math.hypot(kgx, kgz);
    if (lgLen > 1e-4 && kgLen > 1e-4) {
      const alignCos = (lgx * kgx + lgz * kgz) / (lgLen * kgLen);
      const distIdeal = Math.hypot(gkX - idealX, gkZ - idealZ);
      const advance = clamp(Math.abs(gkX - goalX) / (isFutsal ? 4.2 : 8.0), 0.0, 1.0);
      const alignScore = clamp((alignCos - 0.86) / 0.14, -1.0, 1.0);
      const posBonus = clamp(1.0 - distIdeal / (isFutsal ? 2.8 : 4.5), -0.5, 1.0) * 0.08;
      angleFactor = clamp(alignScore * 0.11 + advance * 0.06 + posBonus - 0.04, -0.18, 0.18);
    }
  }

  const fat = clamp(fatigue, 0.0, 1.0);
  const nrv = clamp(nerves, 0.0, 1.0);
  const stabilityMul = clamp(1.0 - nrv * 0.38 - fat * 0.24, 0.42, 1.0);

  out5[0] = rawReact * surpriseMul;
  out5[1] = surpriseMul;
  out5[2] = lowShotCap;
  out5[3] = angleFactor;
  out5[4] = stabilityMul;
}

export function solveGkDeflectionReactionArr(
  baseReact, minReact, isImposible, deflectAge, yAtGoal, isFutsal,
  gkX, gkZ, carrierX, carrierZ, goalX, idealX, idealZ, fatigue, nerves, out5,
) {
  if (native && native.solveGkDeflectionReaction) {
    native.solveGkDeflectionReaction(
      baseReact, minReact, !!isImposible, deflectAge, yAtGoal, !!isFutsal,
      gkX, gkZ, carrierX, carrierZ, goalX, idealX, idealZ, fatigue, nerves, out5,
    );
  } else {
    jsSolveGkDeflectionReaction(
      baseReact, minReact, !!isImposible, deflectAge, yAtGoal, !!isFutsal,
      gkX, gkZ, carrierX, carrierZ, goalX, idealX, idealZ, fatigue, nerves, out5,
    );
  }
}

// ---------------------------------------------------------------------------
// #61. Animación física híbrida (reacción PD por impulsos y fatiga)
// ---------------------------------------------------------------------------
function jsSolveHybridAnimImpulse(accel, latDot, turnRate, cutForce, impactPulse, recoilPulse, moisture, fatigue, out7) {
  const imp = clamp(impactPulse, 0, 2);
  const rec = clamp(recoilPulse, 0, 1.5);
  const fat = clamp(fatigue, 0, 1);
  const wet = clamp(moisture, 0, 1);
  const cut = clamp(cutForce, 0, 1.5);

  const accLean = clamp(accel * 0.011, -0.14, 0.16);
  const pitchOff = clamp(accLean + imp * 0.16 - rec * 0.11 + fat * 0.085, -0.26, 0.34);
  const wetSlip = 1 + wet * 0.28;
  const rollOff = clamp((-latDot * 0.095 - turnRate * 0.022) * wetSlip + imp * 0.06, -0.28, 0.28);
  const yawOff = clamp(rec * 0.18 + turnRate * 0.025 + imp * 0.12, -0.32, 0.32);
  const kneeBrace = clamp(cut * 0.16 + imp * 0.22 + (accel < -4 ? (-accel - 4) * 0.018 : 0) + fat * 0.07, 0, 0.42);
  const armFlare = clamp(cut * 0.22 + imp * 0.30 + wet * cut * 0.14 + rec * 0.16, 0, 0.56);
  const headLag = clamp(-accLean * 0.45 - imp * 0.11 + rec * 0.06 - fat * 0.04, -0.18, 0.18);
  const hipDrop = clamp(kneeBrace * 0.11 + imp * 0.03, 0, 0.08);

  out7[0] = pitchOff;
  out7[1] = rollOff;
  out7[2] = yawOff;
  out7[3] = kneeBrace;
  out7[4] = armFlare;
  out7[5] = headLag;
  out7[6] = hipDrop;
}

export function solveHybridAnimImpulseArr(accel, latDot, turnRate, cutForce, impactPulse, recoilPulse, moisture, fatigue, out7) {
  if (native && native.solveHybridAnimImpulse) {
    native.solveHybridAnimImpulse(accel, latDot, turnRate, cutForce, impactPulse, recoilPulse, moisture, fatigue, out7);
  } else {
    jsSolveHybridAnimImpulse(accel, latDot, turnRate, cutForce, impactPulse, recoilPulse, moisture, fatigue, out7);
  }
}

// ---------------------------------------------------------------------------
// #62. Colisión avanzada barrida balón-cuerpo por zonas anatómicas
// ---------------------------------------------------------------------------
function jsSolveBallLimbCollisionPro(
  bx0, by0, bz0, bx1, by1, bz1, bvx, bvy, bvz, wx, wy, wz,
  px, pz, pvx, pvz, pRadius, pHeight, pMass, pFacing, isSlide, ballR, out11,
) {
  const sx = bx1 - bx0, sz = bz1 - bz0;
  const segLenSq = sx * sx + sz * sz;
  let tHit = 1;
  if (segLenSq > 1e-6) {
    tHit = clamp(((px - bx0) * sx + (pz - bz0) * sz) / segLenSq, 0, 1);
  }
  const cx = bx0 + sx * tHit;
  const cy = by0 + (by1 - by0) * tHit;
  const cz = bz0 + sz * tHit;
  if (cy > pHeight + ballR + 0.06 || cy < 0) return 0;

  let zone = 0;
  let zoneR = pRadius + ballR + (isSlide ? 0.24 : 0.08);
  let rest = isSlide ? 0.56 : 0.52;
  if (cy >= pHeight * 0.86) {
    zone = 3;
    zoneR = 0.21 + ballR;
    rest = 0.46;
  } else if (cy >= pHeight * 0.56) {
    const fx = Math.cos(pFacing), fz = Math.sin(pFacing);
    const lat = Math.abs((cx - px) * (-fz) + (cz - pz) * fx);
    if (lat > pRadius * 0.62) {
      zone = 2;
      zoneR = pRadius + ballR + 0.06;
      rest = 0.58;
    } else {
      zone = 1;
      zoneR = pRadius + ballR + 0.03;
      rest = 0.39;
    }
  }

  const dx = cx - px, dz = cz - pz;
  const dist = Math.hypot(dx, dz);
  if (dist > zoneR) return 0;

  const rvx = bvx - pvx, rvz = bvz - pvz;
  const rSpd = Math.hypot(rvx, rvz);
  if (rSpd < 1.1) return 0;

  let nx = dist > 1e-4 ? dx / dist : (-rvx / rSpd);
  let nz = dist > 1e-4 ? dz / dist : (-rvz / rSpd);
  let vn = rvx * nx + rvz * nz;
  if (tHit < 0.999 && vn >= -1.1) {
    nx = -rvx / rSpd;
    nz = -rvz / rSpd;
    vn = rvx * nx + rvz * nz;
  }
  if (vn >= -1.1) return 0;

  const jn = -(1 + rest) * vn;
  let outVx = bvx + nx * jn + pvx * 0.22;
  let outVz = bvz + nz * jn + pvz * 0.22;
  const outVy = zone === 3
    ? Math.max(bvy * 0.45, 2.2 + Math.min(3.0, Math.abs(vn) * 0.16))
    : zone === 1
      ? Math.max(bvy * 0.50, 1.5 + Math.min(2.4, Math.abs(vn) * 0.10))
      : Math.max(bvy * 0.58, 2.5 + Math.min(3.6, Math.abs(vn) * 0.15));

  const tx = -nz, tz = nx;
  const vt = rvx * tx + rvz * tz;
  const mu = zone === 1 ? 0.36 : 0.28;
  const jt = clamp(-vt * mu, -Math.abs(jn) * 0.42, Math.abs(jn) * 0.42);
  outVx += tx * jt;
  outVz += tz * jt;

  const outWy = clamp(wy * 0.45 + vt * 0.85, -28, 28);
  const outWx = clamp(wx * 0.58 - (outVz - bvz) * 0.52, -40, 40);
  const outWz = clamp(wz * 0.58 + (outVx - bvx) * 0.52, -40, 40);

  const massSafe = Math.max(48, pMass);
  const recoilScale = (0.43 / massSafe) * 14.0;
  out11[0] = px + nx * (zoneR + 0.04);
  out11[1] = pz + nz * (zoneR + 0.04);
  out11[2] = outVx;
  out11[3] = outVy;
  out11[4] = outVz;
  out11[5] = outWx;
  out11[6] = outWy;
  out11[7] = outWz;
  out11[8] = -nx * jn * recoilScale;
  out11[9] = -nz * jn * recoilScale;
  out11[10] = zone;
  return 1;
}

export function solveBallLimbCollisionProArr(
  bx0, by0, bz0, bx1, by1, bz1, bvx, bvy, bvz, wx, wy, wz,
  px, pz, pvx, pvz, pRadius, pHeight, pMass, pFacing, isSlide, ballR, out11,
) {
  if (native && native.solveBallLimbCollisionPro) {
    return native.solveBallLimbCollisionPro(
      bx0, by0, bz0, bx1, by1, bz1, bvx, bvy, bvz, wx, wy, wz,
      px, pz, pvx, pvz, pRadius, pHeight, pMass, pFacing, !!isSlide, ballR, out11,
    );
  }
  return jsSolveBallLimbCollisionPro(
    bx0, by0, bz0, bx1, by1, bz1, bvx, bvy, bvz, wx, wy, wz,
    px, pz, pvx, pvz, pRadius, pHeight, pMass, pFacing, !!isSlide, ballR, out11,
  );
}

// ---------------------------------------------------------------------------
// #63. Biomecánica del jugador (COM, GRF, frenado, giro y estabilidad de tiro)
// ---------------------------------------------------------------------------
function jsSolvePlayerBiomechanicsPro(
  vx, vz, comLagX, comLagZ, wantVx, wantVz, facing,
  mass, agility, strength, fatigue, turfGrip, hasBall, prefFootSign, dt, out7,
) {
  const spd = Math.hypot(vx, vz);
  const fat = clamp(fatigue, 0, 1);
  const agi = clamp(agility / 100, 0.40, 0.99);
  const str = clamp(strength / 100, 0.40, 0.99);
  const grip = clamp(turfGrip, 0.45, 1.25);

  const comErr = Math.hypot(vx - comLagX, vz - comLagZ);
  const stanceCap = 0.85 + agi * 0.65 + str * 0.35 - fat * 0.25;
  const comMargin = clamp(1 - comErr / Math.max(0.45, stanceCap), 0, 1);

  const safeDt = clamp(dt, 0.004, 0.05);
  const reqAcc = Math.hypot(wantVx - vx, wantVz - vz) / Math.max(0.08, safeDt * 6.0);
  const latDir = spd > 0.3 ? (-(wantVx - vx) * vz + (wantVz - vz) * vx) / spd : 0;
  const footAsym = (prefFootSign * latDir >= 0) ? 1.03 : 0.97;
  const grfBW = clamp(1 + reqAcc * 0.14 + spd * 0.12 + (1 - comMargin) * 0.65, 1, 3.8);

  const maxBrakeA = (11.5 + agi * 6.5 + str * 2.5) * grip * footAsym * (1 - fat * 0.22);
  const brakeDist = (spd * spd) / (2 * Math.max(4, maxBrakeA));
  const turnCap = clamp((0.55 + agi * 0.45) * grip * (0.72 + 0.28 * comMargin) * (1 - fat * 0.18), 0.35, 1.25);
  const speedPen = hasBall ? clamp((spd - 6.0) * 0.06, 0, 0.22) : 0;
  const kickStability = clamp(0.35 + comMargin * 0.55 + agi * 0.15 - fat * 0.16 - speedPen, 0.20, 1.05);
  const loadRate = (grfBW > 2.25 ? (grfBW - 2.25) * 0.022 : 0) * (1.35 - comMargin * 0.55) * (1 + fat * 0.65) * (1.15 - str * 0.25);
  const brakeMul = clamp(0.82 + (1 - clamp((mass - 60) / 38, 0, 1)) * 0.18 + agi * 0.12, 0.78, 1.16);

  out7[0] = comMargin;
  out7[1] = grfBW;
  out7[2] = brakeDist;
  out7[3] = turnCap;
  out7[4] = kickStability;
  out7[5] = loadRate;
  out7[6] = brakeMul;
}

export function solvePlayerBiomechanicsProArr(
  vx, vz, comLagX, comLagZ, wantVx, wantVz, facing,
  mass, agility, strength, fatigue, turfGrip, hasBall, prefFootSign, dt, out7,
) {
  if (native && native.solvePlayerBiomechanicsPro) {
    native.solvePlayerBiomechanicsPro(
      vx, vz, comLagX, comLagZ, wantVx, wantVz, facing,
      mass, agility, strength, fatigue, turfGrip, !!hasBall, prefFootSign | 0, dt, out7,
    );
  } else {
    jsSolvePlayerBiomechanicsPro(
      vx, vz, comLagX, comLagZ, wantVx, wantVz, facing,
      mass, agility, strength, fatigue, turfGrip, !!hasBall, prefFootSign | 0, dt, out7,
    );
  }
}

// ---------------------------------------------------------------------------
// #64. Fricción dinámica anisotrópica del césped (celdas, charcos y grano)
// ---------------------------------------------------------------------------
function jsEvalDynamicTurfFriction(x, z, dirX, dirZ, cellWear, moisture, tempC, baseGrip, isIndoor, out5) {
  if (isIndoor) {
    out5[0] = 0.84;
    out5[1] = 1.04;
    out5[2] = 0.0018;
    out5[3] = 1.0;
    out5[4] = 0.0;
    return;
  }
  const wear = clamp(cellWear, 0, 1);
  const wet = clamp(moisture, 0, 1);
  const dLen = Math.hypot(dirX, dirZ);
  const ux = dLen > 1e-4 ? dirX / dLen : 1.0;

  const stripe = Math.floor((x + 52.5) / 5.25);
  const grainSign = (stripe & 1) ? 1.0 : -1.0;
  const alongGrain = ux * grainSign;
  const grainMul = 1 - alongGrain * 0.032;

  const puddle = clamp(wet * (0.25 + wear * 1.15) - 0.32, 0, 1);
  const coldHard = tempC < 4 ? clamp((4 - tempC) / 10, 0, 1) : 0;

  out5[0] = clamp(grainMul * (1 - wet * 0.14 + puddle * 0.38 + wear * 0.16 - coldHard * 0.05), 0.76, 1.58);
  out5[1] = clamp(baseGrip * (1 - wear * 0.24 - wet * 0.18 - puddle * 0.20 + coldHard * 0.06), 0.46, 1.18);
  out5[2] = clamp(wet * (1 - puddle * 0.85) * 0.0020, 0, 0.0024);
  out5[3] = clamp(1 - puddle * 0.28 - wear * 0.09 + coldHard * 0.08, 0.62, 1.12);
  out5[4] = wear > 0.18 ? clamp((wear - 0.18) * 0.24 * (1 - puddle * 0.5), 0, 0.22) : 0;
}

export function evalDynamicTurfFrictionArr(x, z, dirX, dirZ, cellWear, moisture, tempC, baseGrip, isIndoor, out5) {
  if (native && native.evalDynamicTurfFriction) {
    native.evalDynamicTurfFriction(x, z, dirX, dirZ, cellWear, moisture, tempC, baseGrip, !!isIndoor, out5);
  } else {
    jsEvalDynamicTurfFriction(x, z, dirX, dirZ, cellWear, moisture, tempC, baseGrip, !!isIndoor, out5);
  }
}

// ---------------------------------------------------------------------------
// #65. Modelo de decisión IA informado por física (césped, biomecánica y balón)
// ---------------------------------------------------------------------------
function jsEvalPhysicsAiDecision(
  passDist, ballSpd, rollDragMul, shooterKickStab, passerComMargin,
  mateBrakeDist, defInterceptTime, ballFlightTime, defTurnCap, moisture, out4,
) {
  const drag = clamp(rollDragMul, 0.72, 1.65);
  const wet = clamp(moisture, 0, 1);
  const flight = Math.max(0.08, ballFlightTime);

  const dragLoss = Math.max(0, drag - 1) * (passDist / 26.0);
  const wetSkidRisk = wet * clamp((ballSpd - 14.0) / 14.0, 0, 1) * 0.22;
  out4[0] = clamp(1 - dragLoss * 0.55 - wetSkidRisk - (1 - passerComMargin) * 0.28 - mateBrakeDist * 0.035, 0.15, 1.08);
  out4[1] = clamp((shooterKickStab - 0.72) * 0.65, -0.34, 0.22);
  const effDefTime = defInterceptTime / clamp(defTurnCap, 0.40, 1.25);
  out4[2] = clamp(0.5 - (effDefTime - flight) * 0.95, 0, 1);
  out4[3] = clamp(0.92 + (drag - 1) * 0.48 - wet * 0.10, 0.80, 1.32);
}

export function evalPhysicsAiDecisionArr(
  passDist, ballSpd, rollDragMul, shooterKickStab, passerComMargin,
  mateBrakeDist, defInterceptTime, ballFlightTime, defTurnCap, moisture, out4,
) {
  if (native && native.evalPhysicsAiDecision) {
    native.evalPhysicsAiDecision(
      passDist, ballSpd, rollDragMul, shooterKickStab, passerComMargin,
      mateBrakeDist, defInterceptTime, ballFlightTime, defTurnCap, moisture, out4,
    );
  } else {
    jsEvalPhysicsAiDecision(
      passDist, ballSpd, rollDragMul, shooterKickStab, passerComMargin,
      mateBrakeDist, defInterceptTime, ballFlightTime, defTurnCap, moisture, out4,
    );
  }
}

export {
  jsSolveBallDeformationBounce,
  jsSolveAeroKnuckleDrag,
  jsSolveMultiBodyImpulsePro,
  jsSolveGkDeflectionReaction,
  jsSolveHybridAnimImpulse,
  jsSolveBallLimbCollisionPro,
  jsSolvePlayerBiomechanicsPro,
  jsEvalDynamicTurfFriction,
  jsEvalPhysicsAiDecision,
};
