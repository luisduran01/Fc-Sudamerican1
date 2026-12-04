// Física del balón y colisiones: vuelo con efecto Magnus, bote, rodadura,
// portería, recepción y choques por cápsula. Despacha al motor C++ en Node.js
// y a TypedArrays equivalentes en navegador.

import { BALL } from '../core/Config.js';
import {
  isNativeCpp,
  surfaceCode,
  stepBallArr,
  stepBallSubsteps as bridgeStepBallSubsteps,
  collideGoalArr,
  computeReceptionArr,
  resolvePlayerCollisionsArr,
  aimVelocityArr,
  solveShotArr,
  predictGoalCrossArr,
  predictTrajectoryArr,
} from './PhysicsBridge.js';

export { isNativeCpp };

const R = BALL.R;

// Buffers reutilizables sin asignaciones por frame
const _bBuf = new Float64Array(12);
const _bIn8 = new Float64Array(8);
const _out6 = new Float64Array(6);
const _out3 = new Float64Array(3);
const _recIn = new Float64Array(14);
const _recOut = new Float64Array(8);
const _subRes = { goalEv: 0, hit: 0, maxBounce: 0 };

const MAX_PLAYERS = 26;
const P_STRIDE = 16;
const MAX_PAIRS = 64;
const _pBuf = new Float64Array(MAX_PLAYERS * P_STRIDE);
const _pairOut = new Float64Array(MAX_PAIRS * 4);

/**
 * Avanza el estado del balón un paso dt. Devuelve la velocidad de impacto
 * vertical si ha botado (0 si no).
 * s: { x, y, z, vx, vy, vz, spinY, lift }
 */
export function stepBall(s, dt, surface = 'soleado') {
  _bBuf[0] = s.x; _bBuf[1] = s.y; _bBuf[2] = s.z;
  _bBuf[3] = s.vx; _bBuf[4] = s.vy; _bBuf[5] = s.vz;
  _bBuf[6] = s.spinY || 0; _bBuf[7] = s.lift || 0;
  const bounce = stepBallArr(_bBuf, dt, surfaceCode(surface));
  s.x = _bBuf[0]; s.y = _bBuf[1]; s.z = _bBuf[2];
  s.vx = _bBuf[3]; s.vy = _bBuf[4]; s.vz = _bBuf[5];
  s.spinY = _bBuf[6]; s.lift = _bBuf[7];
  return bounce;
}

/**
 * Ejecuta nSub subpasos completos del balón (vuelo Magnus + bote + portería + vallas)
 * en una sola llamada nativa sin asignaciones.
 */
export function stepBallSubsteps(b, nSub, dt, surface, limX, limZ, env = null) {
  _bBuf[0] = b.x; _bBuf[1] = b.y; _bBuf[2] = b.z;
  _bBuf[3] = b.vx; _bBuf[4] = b.vy; _bBuf[5] = b.vz;
  _bBuf[6] = b.spinY || 0; _bBuf[7] = b.lift || 0;
  _bBuf[8] = b.inNet || 0;
  _bBuf[9] = b.hit || 0;
  _bBuf[10] = 0;
  _bBuf[11] = 0;

  const windX = env ? env.windX : 0;
  const windZ = env ? env.windZ : 0;
  const airDensity = env ? env.airDensity : 1;
  const restMul = env ? env.restMul : 1;
  const dragMul = env ? env.dragMul : 1;
  const rollMul = env ? env.rollMul : 1;

  bridgeStepBallSubsteps(_bBuf, nSub, dt, surfaceCode(surface), limX, limZ, windX, windZ, airDensity, restMul, dragMul, rollMul);

  b.x = _bBuf[0]; b.y = _bBuf[1]; b.z = _bBuf[2];
  b.vx = _bBuf[3]; b.vy = _bBuf[4]; b.vz = _bBuf[5];
  b.spinY = _bBuf[6]; b.lift = _bBuf[7];
  b.inNet = _bBuf[8] | 0;
  b.hit = _bBuf[9];

  _subRes.hit = _bBuf[9];
  _subRes.goalEv = _bBuf[10] | 0;
  _subRes.maxBounce = _bBuf[11];
  return _subRes;
}

/**
 * Colisión con postes, larguero y red. b necesita además b.inNet (0, -1 o +1).
 * Devuelve 0 (nada), 1 (poste), 2 (larguero) o 3 (red).
 */
export function collideGoal(b, px, py, pz) {
  _bBuf[0] = b.x; _bBuf[1] = b.y; _bBuf[2] = b.z;
  _bBuf[3] = b.vx; _bBuf[4] = b.vy; _bBuf[5] = b.vz;
  _bBuf[6] = b.spinY || 0; _bBuf[7] = b.lift || 0;
  _bBuf[8] = b.inNet || 0;
  _bBuf[9] = b.hit || 0;
  const ev = collideGoalArr(_bBuf, px, py, pz);
  b.x = _bBuf[0]; b.y = _bBuf[1]; b.z = _bBuf[2];
  b.vx = _bBuf[3]; b.vy = _bBuf[4]; b.vz = _bBuf[5];
  b.spinY = _bBuf[6]; b.lift = _bBuf[7];
  b.inNet = _bBuf[8] | 0;
  b.hit = _bBuf[9];
  return ev;
}

// ---------------------------------------------------------------------------
// Rodadura: fórmulas cerradas (dv/dt = -(A + K v)).
// ---------------------------------------------------------------------------
const A = BALL.ROLL_A, K = BALL.ROLL_K, C = A / K;

function rollDistAt(v0, t) {
  const tStop = Math.log((v0 + C) / C) / K;
  const tt = Math.min(t, tStop);
  return ((v0 + C) * (1 - Math.exp(-K * tt))) / K - C * tt;
}

/** Velocidad inicial para recorrer d metros y llegar con velocidad vEnd. */
export function rollSpeedFor(d, vEnd = 3) {
  let lo = vEnd, hi = 45;
  for (let i = 0; i < 22; i++) {
    const v0 = (lo + hi) / 2;
    const te = Math.log((v0 + C) / (vEnd + C)) / K;
    if (rollDistAt(v0, te) < d) lo = v0;
    else hi = v0;
  }
  return hi;
}

/** Velocidad inicial para recorrer d metros en un tiempo t. */
export function rollSpeedForTime(d, t) {
  let lo = 0, hi = 45;
  for (let i = 0; i < 22; i++) {
    const v0 = (lo + hi) / 2;
    if (rollDistAt(v0, t) < d) lo = v0;
    else hi = v0;
  }
  return hi;
}

/** Tiempo que tarda un balón raso lanzado a v0 en recorrer d (Infinity si no llega). */
export function rollTime(v0, d) {
  const tStop = Math.log((v0 + C) / C) / K;
  if (rollDistAt(v0, tStop) < d) return Infinity;
  let lo = 0, hi = tStop;
  for (let i = 0; i < 22; i++) {
    const t = (lo + hi) / 2;
    if (rollDistAt(v0, t) < d) lo = t;
    else hi = t;
  }
  return hi;
}

// ---------------------------------------------------------------------------
// Solvers de trayectoria y predicción (C++ / TypedArray)
// ---------------------------------------------------------------------------

/**
 * Calcula el vector velocidad para enviar el balón por el aire desde (fx,fz)
 * hasta (tx,tz) con un ángulo de salida dado. Compensa el efecto lateral.
 */
export function aimVelocity(fx, fz, tx, tz, angle, spinY = 0, lift = 0, h0 = R, hEnd = R) {
  aimVelocityArr(fx, fz, tx, tz, angle, spinY, lift, h0, hEnd, _out6);
  return {
    vx: _out6[0], vy: _out6[1], vz: _out6[2],
    speed: _out6[3], time: _out6[4], yaw: _out6[5],
  };
}

/**
 * Tiro a puerta: dada la velocidad, busca la elevación que hace pasar el balón
 * a la altura targetY tras recorrer D metros.
 */
export function solveShot(D, speed, targetY, spinY = 0, h0 = R, lift = 0) {
  solveShotArr(D, speed, targetY, spinY, h0, lift, _out3);
  return { elev: _out3[0], yawFix: _out3[1], time: _out3[2] };
}

/**
 * Predice por dónde cruzará el balón la línea de fondo x = gx.
 * Devuelve { z, y, t } o null si no llega en maxT segundos.
 */
export function predictGoalCross(b, gx, maxT = 3) {
  _bIn8[0] = b.x; _bIn8[1] = b.y; _bIn8[2] = b.z;
  _bIn8[3] = b.vx; _bIn8[4] = b.vy; _bIn8[5] = b.vz;
  _bIn8[6] = b.spinY || 0; _bIn8[7] = b.lift || 0;
  if (!predictGoalCrossArr(_bIn8, gx, maxT, _out3)) return null;
  return { z: _out3[0], y: _out3[1], t: _out3[2] };
}

/** Rellena los Float32Array de predicción del balón en una sola llamada. */
export function predictTrajectory(b, nPts, predDt, sub, outX, outY, outZ) {
  _bIn8[0] = b.x; _bIn8[1] = b.y; _bIn8[2] = b.z;
  _bIn8[3] = b.vx; _bIn8[4] = b.vy; _bIn8[5] = b.vz;
  _bIn8[6] = b.spinY || 0; _bIn8[7] = b.lift || 0;
  predictTrajectoryArr(_bIn8, nPts, predDt, sub, outX, outY, outZ);
}

// ---------------------------------------------------------------------------
// Recepción física con velocidad relativa y control
// ---------------------------------------------------------------------------
const _recRes = {
  nvx: 0, nvy: 0, nvz: 0, nspin: 0,
  bounceDur: 0, loose: false, relSpeed: 0, touchDist: 0.35,
};

export function computeReception(b, p, receiveAngle, diff, firstTouchKnock, enemyShot) {
  _recIn[0] = b.x; _recIn[1] = b.y; _recIn[2] = b.z;
  _recIn[3] = b.vx; _recIn[4] = b.vy; _recIn[5] = b.vz;
  _recIn[6] = b.spinY || 0;
  _recIn[7] = p.vx; _recIn[8] = p.vz;
  _recIn[9] = p.a.control;
  _recIn[10] = receiveAngle;
  _recIn[11] = diff;
  _recIn[12] = firstTouchKnock ? 1 : 0;
  _recIn[13] = enemyShot ? 1 : 0;
  computeReceptionArr(_recIn, _recOut);
  _recRes.nvx = _recOut[0];
  _recRes.nvy = _recOut[1];
  _recRes.nvz = _recOut[2];
  _recRes.nspin = _recOut[3];
  _recRes.bounceDur = _recOut[4];
  _recRes.loose = _recOut[5] > 0.5;
  _recRes.relSpeed = _recOut[6];
  _recRes.touchDist = _recOut[7];
  return _recRes;
}

// ---------------------------------------------------------------------------
// Colisiones físicas por cápsulas/cilindros entre jugadores
// ---------------------------------------------------------------------------
export function resolvePlayerCollisions(players, ballOwner) {
  const count = Math.min(players.length, MAX_PLAYERS);
  for (let i = 0; i < count; i++) {
    const p = players[i];
    const o = i * P_STRIDE;
    _pBuf[o] = p.x;
    _pBuf[o + 1] = p.y;
    _pBuf[o + 2] = p.z;
    _pBuf[o + 3] = p.vx;
    _pBuf[o + 4] = p.vz;
    _pBuf[o + 5] = p.capsuleRadius;
    _pBuf[o + 6] = p.capsuleHeight;
    _pBuf[o + 7] = p.mass;
    _pBuf[o + 8] = p.a.fuerza * (1 + (1 - (p.comHeight ?? 1)) * 0.55) * (0.76 + 0.24 * (p.stamina ?? 1));
    _pBuf[o + 9] = (p.fixed || p.state === 'down' || p.sentOff) ? 1 : 0;
    _pBuf[o + 10] = p.team.side;
    _pBuf[o + 11] = (ballOwner === p) ? 1 : 0;
    _pBuf[o + 12] = p.shielding ? 1 : 0;
    _pBuf[o + 13] = 0;
    _pBuf[o + 14] = 0;
    _pBuf[o + 15] = 0;
  }

  const pairCount = resolvePlayerCollisionsArr(_pBuf, count, _pairOut, MAX_PAIRS);

  for (let i = 0; i < count; i++) {
    const p = players[i];
    const o = i * P_STRIDE;
    p.x = _pBuf[o];
    p.z = _pBuf[o + 2];
    p.vx = _pBuf[o + 3];
    p.vz = _pBuf[o + 4];
    const imbT = _pBuf[o + 13];
    if (imbT > 0.05 && imbT > p.imbalanceT) {
      p.imbalanceT = imbT;
      p.imbalanceVx = _pBuf[o + 14];
      p.imbalanceVz = _pBuf[o + 15];
    }
  }
  return { count: pairCount, pairs: _pairOut };
}
