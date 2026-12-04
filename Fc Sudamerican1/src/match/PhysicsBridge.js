// Puente de física C++ / JS:
// - En Node.js (servidor multijugador autoritativo y herramientas CLI) carga el addon nativo C++17 (physics_native.node).
// - En navegador usa el núcleo determinista equivalente sin asignaciones sobre TypedArrays.

import { BALL, PITCH } from '../core/Config.js';

const R = BALL.R;
const HL = PITCH.HL;
const GOAL_HW = PITCH.GOAL_HW;
const GOAL_H = PITCH.GOAL_H;
const GOAL_D = PITCH.GOAL_D;
const POST_R = PITCH.POST_R;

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

// ---------------------------------------------------------------------------
// Implementación JS equivalente al motor C++ (usada en navegador o fallback)
// ---------------------------------------------------------------------------

function jsStepBallArr(s, dt, sc, windX = 0, windZ = 0, airDensity = 1, localRestMul = 1, localDragMul = 1, localRollMul = 1) {
  let bounce = 0;
  const baseRollAMul = sc === 1 ? 0.78 : sc === 2 ? 1.48 : 1;
  const baseRollKMul = sc === 1 ? 0.85 : sc === 2 ? 1.35 : 1;
  const baseRestMul = sc === 1 ? 0.92 : sc === 2 ? 0.78 : 1;
  const baseBFricMul = sc === 1 ? 1.12 : sc === 2 ? 0.84 : 1;
  const rollAMul = baseRollAMul * clamp(localRollMul, 0.82, 1.75);
  const rollKMul = baseRollKMul * clamp(localRollMul, 0.82, 1.60);
  const restMul = baseRestMul * clamp(localRestMul, 0.62, 1.08);
  const bFricMul = baseBFricMul * clamp(localDragMul, 0.72, 1.08);
  const rho = clamp(airDensity, 0.72, 1.18);

  if (s[1] <= R + 1e-4 && s[4] === 0) {
    const hs = Math.hypot(s[3], s[5]);
    if (hs > 1e-3) {
      const nh = Math.max(0, hs - (BALL.ROLL_A * rollAMul + BALL.ROLL_K * rollKMul * hs) * dt);
      const k = nh / hs;
      s[3] *= k;
      s[5] *= k;
      const curl = s[6] * BALL.ROLL_CURL * dt;
      if (Math.abs(curl) > 1e-9) {
        const cs = Math.cos(curl), sn = Math.sin(curl);
        const rx = s[3] * cs - s[5] * sn;
        s[5] = s[3] * sn + s[5] * cs;
        s[3] = rx;
      }
    } else {
      s[3] = 0;
      s[5] = 0;
    }
    if (hs > 0.25 && (windX !== 0 || windZ !== 0)) {
      s[3] += windX * 0.035 * dt;
      s[5] += windZ * 0.035 * dt;
    }
    s[0] += s[3] * dt;
    s[2] += s[5] * dt;
    s[1] = R;
    s[6] *= Math.exp(-2.8 * dt);
    s[7] = 0;
  } else {
    const vx = s[3], vy = s[4], vz = s[5], spinY = s[6], lift = s[7];
    const rvx = vx - windX, rvy = vy, rvz = vz - windZ;
    const rsp = Math.hypot(rvx, rvy, rvz);
    const reynolds = 1 + Math.min(0.12, rsp * 0.0025);
    const drag = BALL.DRAG * rho * reynolds * rsp;
    const rhs = Math.hypot(rvx, rvz);
    const magnusScale = BALL.MAGNUS * rho * (1 + Math.min(0.28, rsp * 0.008));
    const ax = -drag * rvx - rvz * spinY * magnusScale;
    const az = -drag * rvz + rvx * spinY * magnusScale;
    const ay = -drag * rvy - BALL.G + lift * BALL.LIFT * rho * rhs;

    s[3] += ax * dt;
    s[4] += ay * dt;
    s[5] += az * dt;
    s[0] += s[3] * dt;
    s[1] += s[4] * dt;
    s[2] += s[5] * dt;

    const d = Math.exp(-BALL.SPIN_DECAY * dt);
    s[6] *= d;
    s[7] *= d;

    if (s[1] <= R) {
      s[1] = R;
      if (s[4] < 0) {
        if (s[4] > -1.3) {
          s[4] = 0;
        } else {
          bounce = -s[4];
          s[4] = -s[4] * BALL.REST * restMul;
          const fric = Math.min(0.95, BALL.BOUNCE_FRICTION * bFricMul);
          s[3] *= fric;
          s[5] *= fric;
          const hsPost = Math.hypot(s[3], s[5]);
          if (hsPost > 0.5 && Math.abs(s[6]) > 0.05) {
            const nx = -s[5] / hsPost, nz = s[3] / hsPost;
            const kick = s[6] * BALL.BOUNCE_SPIN_TRANSFER * Math.min(1.6, bounce * 0.22);
            s[3] += nx * kick;
            s[5] += nz * kick;
          }
          if (hsPost > 0.5 && Math.abs(s[7]) > 0.03) {
            const forwardKick = 1 - clamp(s[7] * 0.14, -0.1, 0.1);
            s[3] *= forwardKick;
            s[5] *= forwardKick;
          }
          s[6] *= 0.56;
          s[7] *= 0.34;
        }
      }
    }
  }
  return bounce;
}

function jsCollideGoalArr(b, px, py, pz) {
  let ev = 0;
  const s = b[0] >= 0 ? 1 : -1;
  const gx = s * HL;
  if (Math.abs(b[0] - gx) > 4 || Math.abs(b[2]) > GOAL_HW + 3) return 0;
  const minD = R + POST_R;

  if (b[1] < GOAL_H + POST_R) {
    for (let k = -1; k <= 1; k += 2) {
      const dx = b[0] - gx, dz = b[2] - k * GOAL_HW;
      const d = Math.hypot(dx, dz);
      if (d < minD && d > 1e-6) {
        const nx = dx / d, nz = dz / d;
        const vn = b[3] * nx + b[5] * nz;
        if (vn < 0) {
          const vt = b[3] * (-nz) + b[5] * nx;
          b[3] -= 1.65 * vn * nx;
          b[5] -= 1.65 * vn * nz;
          b[6] = b[6] * 0.34 + clamp(vt * 0.042, -0.45, 0.45);
          b[7] *= 0.25;
          b[9] = -vn;
          ev = 1;
        }
        b[0] = gx + nx * minD;
        b[2] = k * GOAL_HW + nz * minD;
      }
    }
  }

  if (Math.abs(b[2]) < GOAL_HW + POST_R) {
    const dx = b[0] - gx, dy = b[1] - GOAL_H;
    const d = Math.hypot(dx, dy);
    if (d < minD && d > 1e-6) {
      const nx = dx / d, ny = dy / d;
      const vn = b[3] * nx + b[4] * ny;
      if (vn < 0) {
        const vt = b[3] * (-ny) + b[4] * nx;
        b[3] -= 1.65 * vn * nx;
        b[4] -= 1.65 * vn * ny;
        b[6] *= 0.38;
        b[7] = b[7] * 0.22 + clamp(-vt * 0.028, -0.32, 0.32);
        b[9] = -vn;
        ev = 2;
      }
      b[0] = gx + nx * minD;
      b[1] = GOAL_H + ny * minD;
    }
  }

  const depth = s * (b[0] - gx);
  const pdepth = s * (px - gx);
  if ((b[8] | 0) === s) {
    if (depth > GOAL_D - R) {
      b[0] = gx + s * (GOAL_D - R);
      if (s * b[3] > 0) {
        b[9] = Math.abs(b[3]);
        b[3] *= -0.08; b[4] *= 0.4; b[5] *= 0.3;
        ev = 3;
      }
    }
    if (Math.abs(b[2]) > GOAL_HW - R) {
      const k = b[2] > 0 ? 1 : -1;
      b[2] = k * (GOAL_HW - R);
      if (b[5] * k > 0) {
        b[9] = Math.abs(b[5]);
        b[5] *= -0.08; b[3] *= 0.3;
        ev = 3;
      }
    }
    if (b[1] > GOAL_H - R) {
      b[1] = GOAL_H - R;
      if (b[4] > 0) {
        b[9] = Math.abs(b[4]);
        b[4] *= -0.08;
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
      buf[3] *= -0.42;
      buf[5] *= 0.88;
      buf[6] = buf[6] * 0.30 + clamp(sgn * buf[5] * 0.03, -0.35, 0.35);
      buf[7] *= 0.25;
    }
    if (Math.abs(buf[2]) > limZ && buf[1] < 1.1) {
      const sgn = buf[2] >= 0 ? 1 : -1;
      buf[2] = sgn * limZ;
      buf[5] *= -0.42;
      buf[3] *= 0.88;
      buf[6] = buf[6] * 0.30 - clamp(sgn * buf[3] * 0.03, -0.35, 0.35);
      buf[7] *= 0.25;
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

const tmpArr = new Float64Array(12);
const tmpFlight = { range: 0, lateral: 0, time: 0 };

function jsFlight(speed, angle, spinY, lift, h0, hEnd) {
  const s = tmpArr;
  s[0] = 0; s[1] = h0; s[2] = 0;
  s[3] = speed * Math.cos(angle); s[4] = speed * Math.sin(angle); s[5] = 0;
  s[6] = spinY; s[7] = lift;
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

function jsPredictTrajectory(bIn, nPts, predDt, sub, outX, outY, outZ) {
  const s = tmpArr;
  for (let i = 0; i < 8; i++) s[i] = bIn[i];
  const h = predDt / Math.max(1, sub);
  for (let i = 0; i < nPts; i++) {
    outX[i] = s[0]; outY[i] = s[1]; outZ[i] = s[2];
    for (let k = 0; k < sub; k++) jsStepBallArr(s, h, 0);
  }
}

// ---------------------------------------------------------------------------
// API unificada (despacha a C++ N-API en Node.js y a TypedArray JS en navegador)
// ---------------------------------------------------------------------------

export function stepBallArr(buf, dt, sc = 0) {
  return native ? native.stepBall(buf, dt, sc) : jsStepBallArr(buf, dt, sc);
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

export function predictTrajectoryArr(bIn, nPts, predDt, sub, outX, outY, outZ) {
  if (native) native.predictTrajectory(bIn, nPts, predDt, sub, outX, outY, outZ);
  else jsPredictTrajectory(bIn, nPts, predDt, sub, outX, outY, outZ);
}
