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
    const wMag = (s[7] || 0) * 18.0;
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
        const curl = s[6] * BALL.ROLL_CURL * spinGrip * dt;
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
    const reynolds = rsp > 18 ? (0.89 + 0.11 * Math.exp(-(rsp - 18) * 0.14)) : (1 + Math.min(0.10, rsp * 0.002));
    const drag = BALL.DRAG * rho * reynolds * rsp;
    const rhs = Math.hypot(rvx, rvz);
    const magnusScale = BALL.MAGNUS * rho * (1 + Math.min(0.28, rsp * 0.008));
    const magVert3D = (wz * rvx - wx * rvz) * BALL.MAGNUS_3D * 0.35;
    let knuckX = 0, knuckY = 0, knuckZ = 0;
    const totalSpin = Math.abs(spinY * SPIN_RAD) + Math.abs(wx) + Math.abs(wz);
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

    const d = Math.exp(-BALL.SPIN_DECAY * dt);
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
            const kick = s[6] * BALL.BOUNCE_SPIN_TRANSFER * wetBite * Math.min(1.6, bounce * 0.22);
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

  if (b[1] < GOAL_H + POST_R || py < GOAL_H + POST_R) {
    const segX = b[0] - px, segZ = b[2] - pz;
    const segLen2 = segX * segX + segZ * segZ;
    for (let k = -1; k <= 1; k += 2) {
      const cz = k * GOAL_HW;
      const t = segLen2 > 1e-9 ? clamp(((gx - px) * segX + (cz - pz) * segZ) / segLen2, 0, 1) : 1;
      const cx = px + segX * t, czAt = pz + segZ * t, cyAt = lerp(py, b[1], t);
      if (cyAt < GOAL_H + POST_R) {
        const dx = cx - gx, dz = czAt - cz;
        const d = Math.hypot(dx, dz);
        if (d < minD && d > 1e-6) {
          const nx = dx / d, nz = dz / d;
          const vn = b[3] * nx + b[5] * nz;
          if (vn < 0) {
            const vt = b[3] * (-nz) + b[5] * nx;
            b[3] -= 1.72 * vn * nx + 0.16 * vt * (-nz);
            b[5] -= 1.72 * vn * nz + 0.16 * vt * nx;
            b[6] = clamp(b[6] * 0.34 + vt * 0.055, -1.6, 1.6);
            if (b.length >= 15) b[13] = b[6] * SPIN_RAD;
            b[7] *= 0.25;
            b[9] = -vn;
            ev = 1;
          }
          b[0] = gx + nx * minD;
          b[2] = cz + nz * minD;
        }
      }
    }
  }

  if (Math.abs(b[2]) < GOAL_HW + POST_R || Math.abs(pz) < GOAL_HW + POST_R) {
    const segX = b[0] - px, segY = b[1] - py;
    const segLen2 = segX * segX + segY * segY;
    const t = segLen2 > 1e-9 ? clamp(((gx - px) * segX + (GOAL_H - py) * segY) / segLen2, 0, 1) : 1;
    const cx = px + segX * t, cy = py + segY * t, cz = lerp(pz, b[2], t);
    if (Math.abs(cz) < GOAL_HW + POST_R) {
      const dx = cx - gx, dy = cy - GOAL_H;
      const d = Math.hypot(dx, dy);
      if (d < minD && d > 1e-6) {
        const nx = dx / d, ny = dy / d;
        const vn = b[3] * nx + b[4] * ny;
        if (vn < 0) {
          const vt = b[3] * (-ny) + b[4] * nx;
          b[3] -= 1.72 * vn * nx;
          b[4] -= 1.72 * vn * ny;
          b[6] *= 0.38;
          b[7] = b[7] * 0.22 + clamp(-vt * 0.028, -0.32, 0.32);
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

  const rvx = bvx - pvx, rvy = bvy, rvz = bvz - pvz;
  const relSpeed = Math.hypot(rvx, rvy, rvz);
  const cNorm = controlStat / 100;
  const dirX = Math.cos(receiveAngle), dirZ = Math.sin(receiveAngle);
  const cushion = clamp(0.42 + cNorm * 0.44 - Math.max(0, diff) * 0.14 - (enemyShot ? 0.22 : 0), 0.15, 0.90);
  const reboundCoeff = 1 - cushion;

  let nvx, nvy, nvz, nspin, bounceDur, looseFlag, touchDist;
  if (firstTouchKnock) {
    const knockSp = Math.min(9.6, Math.hypot(pvx, pvz) * 1.15 + 1.8 + cNorm * 0.9);
    nvx = dirX * knockSp + rvx * reboundCoeff * 0.22;
    nvz = dirZ * knockSp + rvz * reboundCoeff * 0.22;
    nvy = by > 0.42 ? clamp(Math.abs(bvy) * 0.2 + 0.45, 0, 1.4) : 0;
    nspin = spinY * 0.25;
    bounceDur = clamp(0.14 + (1 - cNorm) * 0.10, 0.11, 0.26);
    looseFlag = 0;
    touchDist = 0.58;
  } else if (diff < 1) {
    const horizRel = Math.hypot(rvx, rvz);
    const bounceMag = horizRel * reboundCoeff * (0.48 + (by > 0.45 ? 0.16 : 0));
    const orientSpeed = Math.hypot(pvx, pvz) * (0.85 + cNorm * 0.18) + Math.min(2.6, horizRel * 0.24 * cNorm);
    const relNx = horizRel > 1e-4 ? rvx / horizRel : dirX;
    const relNz = horizRel > 1e-4 ? rvz / horizRel : dirZ;
    const blend = clamp(0.35 + cNorm * 0.55, 0.25, 0.92);
    nvx = dirX * orientSpeed + ((relNx * (1 - blend) + dirX * blend) * bounceMag);
    nvz = dirZ * orientSpeed + ((relNz * (1 - blend) + dirZ * blend) * bounceMag);
    const impactY = Math.abs(bvy);
    if (by > 0.36 || impactY > 2.2 || (relSpeed > 9 && cNorm < 0.86)) {
      nvy = clamp(impactY * reboundCoeff * 0.48 + relSpeed * reboundCoeff * 0.14, 0.35, 2.35);
    } else {
      nvy = 0;
    }
    nspin = spinY * 0.28;
    bounceDur = clamp(0.06 + (relSpeed * (1.15 - cNorm)) * 0.016 + (nvy > 0.2 ? 0.07 : 0), 0.06, 0.34);
    looseFlag = (relSpeed > 19 && cNorm < 0.72) ? 1 : 0;
    touchDist = clamp(0.28 + bounceMag * 0.14, 0.26, 0.95);
  } else {
    const k = clamp((diff - 1) * 0.48 + 0.18 + (1 - cNorm) * 0.14, 0.18, 0.62);
    const horizRel = Math.hypot(rvx, rvz);
    const rnx = horizRel > 1e-4 ? -rvx / horizRel : -dirX;
    const rnz = horizRel > 1e-4 ? -rvz / horizRel : -dirZ;
    const deflectSp = relSpeed * k;
    nvx = pvx * 0.45 + rnx * deflectSp;
    nvz = pvz * 0.45 + rnz * deflectSp;
    nvy = clamp(Math.abs(bvy) * (0.28 + (1 - cNorm) * 0.18) + (by > 0.45 ? 0.75 : 0.15), 0, 3.2);
    nspin = spinY * 0.2;
    bounceDur = 0;
    looseFlag = 1;
    touchDist = 0.55;
  }

  out[0] = nvx; out[1] = nvy; out[2] = nvz; out[3] = nspin;
  out[4] = bounceDur; out[5] = looseFlag; out[6] = relSpeed; out[7] = touchDist;
}

function jsResolvePlayerCollisions(pBuf, count, outPairs, maxPairs) {
  const S = 16;
  let pairCount = 0;
  for (let i = 0; i < count; i++) {
    const o = i * S;
    pBuf[o + 13] = 0; pBuf[o + 14] = 0; pBuf[o + 15] = 0;
  }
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
      if (d2 >= rSum * rSum || d2 < 1e-8) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, nz = dz / d;
      const pen = rSum - d;
      const invA = fixA ? 0 : 1 / mA;
      const invB = fixB ? 0 : 1 / mB;
      const invSum = invA + invB;
      if (invSum <= 0) continue;

      const sepBiasA = invA / invSum, sepBiasB = invB / invSum;
      pBuf[oa] -= nx * pen * sepBiasA;
      pBuf[oa + 2] -= nz * pen * sepBiasA;
      pBuf[ob] += nx * pen * sepBiasB;
      pBuf[ob + 2] += nz * pen * sepBiasB;

      const rvx = pBuf[ob + 3] - pBuf[oa + 3];
      const rvz = pBuf[ob + 4] - pBuf[oa + 4];
      const vn = rvx * nx + rvz * nz;
      if (vn < 0) {
        const rivals = (pBuf[oa + 10] | 0) !== (pBuf[ob + 10] | 0);
        const rest = rivals ? 0.34 : 0.18;
        const jNorm = -(1 + rest) * vn / invSum;

        pBuf[oa + 3] -= jNorm * invA * nx;
        pBuf[oa + 4] -= jNorm * invA * nz;
        pBuf[ob + 3] += jNorm * invB * nx;
        pBuf[ob + 4] += jNorm * invB * nz;

        const tx = -nz, tz = nx;
        const vt = rvx * tx + rvz * tz;
        const mu = rivals ? 0.18 : 0.12;
        const maxTan = jNorm * mu;
        const jTan = clamp(-vt / invSum, -maxTan, maxTan);
        pBuf[oa + 3] -= jTan * invA * tx;
        pBuf[oa + 4] -= jTan * invA * tz;
        pBuf[ob + 3] += jTan * invB * tx;
        pBuf[ob + 4] += jTan * invB * tz;

        if (rivals && -vn > 1.6 && Math.abs(vt) < 1.2) {
          const glanceSign = vt >= 0 ? 1 : -1;
          const glance = Math.min(1.1, (-vn - 1.2) * 0.24) * glanceSign;
          pBuf[oa + 3] -= tx * glance * sepBiasA;
          pBuf[oa + 4] -= tz * glance * sepBiasA;
          pBuf[ob + 3] += tx * glance * sepBiasB;
          pBuf[ob + 4] += tz * glance * sepBiasB;
        }

        if (rivals && !fixA && !fixB && -vn > 1.05) {
          const momA = Math.max(0, pBuf[oa + 3] * nx + pBuf[oa + 4] * nz) * mA;
          const momB = Math.max(0, -(pBuf[ob + 3] * nx + pBuf[ob + 4] * nz)) * mB;
          const strA = Math.max(30, pBuf[oa + 8]) * (pBuf[oa + 12] > 0.5 ? 1.24 : 1) * (mA / 78) + momA * 0.065;
          const strB = Math.max(30, pBuf[ob + 8]) * (pBuf[ob + 12] > 0.5 ? 1.24 : 1) * (mB / 78) + momB * 0.065;
          const impact = -vn;
          const ratioA = clamp(strB / (strA + strB), 0.16, 0.84);
          const ratioB = 1 - ratioA;
          const imbA = clamp((impact - 1.0) * 0.105 * ratioA, 0, 0.48);
          const imbB = clamp((impact - 1.0) * 0.105 * ratioB, 0, 0.48);
          if (imbA > 0.05) {
            pBuf[oa + 13] = Math.max(pBuf[oa + 13], imbA);
            pBuf[oa + 14] -= nx * impact * ratioA * 0.52;
            pBuf[oa + 15] -= nz * impact * ratioA * 0.52;
          }
          if (imbB > 0.05) {
            pBuf[ob + 13] = Math.max(pBuf[ob + 13], imbB);
            pBuf[ob + 14] += nx * impact * ratioB * 0.52;
            pBuf[ob + 15] += nz * impact * ratioB * 0.52;
          }
          let spill = 0;
          if (pBuf[oa + 11] > 0.5 && imbA > 0.27 && ratioA > 0.53 && impact > 3.9) spill = 1;
          else if (pBuf[ob + 11] > 0.5 && imbB > 0.27 && ratioB > 0.53 && impact > 3.9) spill = 2;
          if (pairCount < maxPairs && impact > 2.2) {
            const po = pairCount * 4;
            outPairs[po] = i; outPairs[po + 1] = j; outPairs[po + 2] = impact; outPairs[po + 3] = spill;
            pairCount++;
          }
        }
      }
    }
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
  const dist = Math.hypot(ballX - (-HL * dir), ballZ - gkPosZ);
  const gNorm = clamp(gkRating / 100, 0.45, 0.99);
  const reactionSec = Math.max(0.06, baseReact + (1 - gNorm) * 0.28 + (dist < 11 ? -0.04 : 0));
  const lat = Math.abs(hitZ - gkPosZ);
  const fastShot = bSpeed > 21.5;
  const cornerStretch = lat > 1.35 || hitY > 1.75;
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

function jsSolveTackleDuelPro(defRating, defStr, attDrib, attStr, attCtrl, approachCos, slide, shotBlock, hook, behind, ballFirst, ballGap, relSpeed, attShield, attFeint, attSprint, attSpeed, tackleQuality, tackleSkill, out) {
  const reach = (slide ? 1.48 : 1.14) * (shotBlock ? 1.22 : hook ? 1.08 : 1) * (approachCos < 0.25 ? 0.74 : approachCos > 0.78 ? 1.06 : 0.92);
  let prob = 0.56 + (defRating - attDrib) * 0.006 + (defStr - attStr) * 0.002;
  prob += (ballFirst ? 0.16 : -0.12) + approachCos * 0.08 + (hook ? 0.08 : 0) + (shotBlock ? 0.14 : 0);
  prob *= tackleQuality;
  if (behind) prob -= 0.22;
  if (attShield) prob -= 0.16 + (attStr - defStr) * 0.004;
  if (attFeint) prob -= 0.28;
  if (slide) prob += ballFirst ? 0.08 : -0.05;
  if (attSprint && attSpeed > 5.2) prob += 0.12 + Math.min(0.08, (attSpeed - 5.2) * 0.02);
  if (attSpeed > 7.2 && attCtrl < 70) prob += 0.05;
  prob = clamp(prob * tackleSkill, 0.08, 0.92);

  const late = !ballFirst || ballGap > 0.42;
  let foulP = (0.08 + (behind ? 0.30 : 0) + (late ? 0.16 : -0.025) + (slide ? 0.12 : 0) +
    Math.max(0, relSpeed - 3) * 0.025 - (defRating - 70) * 0.003 - (hook ? 0.05 : 0)) * (shotBlock ? 0.35 : 1);
  foulP = clamp(foulP, 0.02, 0.78);
  let severity = 1;
  if ((slide && behind && relSpeed > 4.6) || (behind && relSpeed > 6.4 && late)) severity = 3;
  else if (slide || behind || (late && relSpeed > 4.0)) severity = 2;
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

export function solveTackleDuelProArr(defRating, defStr, attDrib, attStr, attCtrl, approachCos, slide, shotBlock, hook, behind, ballFirst, ballGap, relSpeed, attShield, attFeint, attSprint, attSpeed, tackleQuality, tackleSkill, outBuf) {
  if (native) native.solveTackleDuelPro(defRating, defStr, attDrib, attStr, attCtrl, approachCos, slide, shotBlock, hook, behind, ballFirst, ballGap, relSpeed, attShield, attFeint, attSprint, attSpeed, tackleQuality, tackleSkill, outBuf);
  else jsSolveTackleDuelPro(defRating, defStr, attDrib, attStr, attCtrl, approachCos, slide, shotBlock, hook, behind, ballFirst, ballGap, relSpeed, attShield, attFeint, attSprint, attSpeed, tackleQuality, tackleSkill, outBuf);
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
