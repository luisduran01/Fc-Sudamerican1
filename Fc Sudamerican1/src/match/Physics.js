// Física del balón (cuerpo rígido 3D con inercia, velocidad angular, aerodinámica
// y contacto/fricción con césped según estado del terreno), contacto pie-balón,
// colisión con portería y solvers predictivos vía PhysicsBridge (C++20 / JS parity).

import { BALL, PITCH, resolveTurf } from '../core/Config.js';
import {
  surfaceCode,
  turfWearAt as bridgeTurfWearAt,
  stepBallArr,
  collideGoalArr,
  aimVelocityArr,
  solveShotArr,
  predictGoalCrossArr,
  predictTrajectoryArr,
  solveFootContactProArr,
  solveWeatherBallAeroArr,
  evalNetRipplesImpulseArr,
  solveBallSpinRecoveryArr,
  solveBallDeformationBounceArr,
} from './PhysicsBridge.js';

const R = BALL.R;
const SPIN_RAD = 14.0;

const SURF_CODE_MAP = { instep: 0, inside: 1, outside: 2, chip: 3, header: 4, sole: 5 };
const _ballBuf = new Float64Array(15);
const _footOut = new Float64Array(8);
const _aimOut = new Float64Array(6);
const _shotOut = new Float64Array(3);
const _crossIn = new Float64Array(8);
const _crossOut = new Float64Array(3);
const _aeroOut = new Float64Array(5);
const _netOut = new Float64Array(4);
const _spinRecOut = new Float64Array(6);
const _defBounceOut = new Float64Array(6);

/** Desgaste espacial del terreno (0 = intacto, 0..0.38 = zonas castigadas). */
export function turfWearAt(x, z) {
  return bridgeTurfWearAt(x, z);
}

/** Sincroniza wx/wy/wz a partir de spinY/lift cuando lo fijan solvers heredados. */
export function syncSpin3D(s) {
  const hs = Math.hypot(s.vx, s.vz);
  s.wy = (s.spinY || 0) * SPIN_RAD;
  if (hs > 0.25 && Math.abs(s.lift || 0) > 1e-4) {
    const ux = s.vx / hs, uz = s.vz / hs;
    const wMag = -(s.lift || 0) * 18.0;
    s.wx = -uz * wMag;
    s.wz = ux * wMag;
  } else {
    s.wx = s.wx || 0;
    s.wz = s.wz || 0;
  }
}

/**
 * Calcula la transferencia física pie-balón en el punto de impacto (C++20 #20).
 */
export function computeFootBallContact(player, ball, aimAng, speed, elev, opts = {}) {
  const surface = opts.surface || 'instep';
  const sc = SURF_CODE_MAP[surface] ?? 0;
  const power = opts.power ?? 0.5;
  const bal = player.balance ?? 1;
  const str = player.a?.fuerza || 75;
  const spinSign = opts.spinSign || 0;

  solveFootContactProArr(
    player.vx, player.vz, str, bal,
    ball.vx, ball.vy, ball.vz,
    aimAng, speed, elev, sc, power, spinSign, _footOut
  );

  const ca = Math.cos(aimAng), sa = Math.sin(aimAng);
  const ce = Math.cos(elev), se = Math.sin(elev);
  const dirX = ca * ce, dirZ = sa * ce;
  const rightX = -sa, rightZ = ca;
  const latOff = sc === 1 ? (spinSign || 1) * 0.028 * (0.5 + 0.5 * power)
    : sc === 2 ? (spinSign || 1) * 0.036
    : sc === 0 ? spinSign * 0.016 : 0;

  return {
    vx: _footOut[0], vy: _footOut[1], vz: _footOut[2],
    wx: _footOut[3], wy: _footOut[4], wz: _footOut[5],
    spinY: _footOut[6], lift: _footOut[7],
    contact: { ox: -dirX * R + rightX * latOff, oy: -_footOut[7] / 5.2, oz: -dirZ * R + rightZ * latOff },
  };
}

/**
 * Avanza el estado del balón un paso dt usando los solvers C++20 #1 y #42.
 */
export function stepBall(s, dt, surface = 'soleado', turfMode = 'auto', wind = null, isFutsal = false) {
  const indoor = !!isFutsal || !!s.isFutsal || turfMode === 'parquet';
  const turf = typeof surface === 'object' && surface ? surface : resolveTurf(turfMode, surface, indoor);
  const sc = indoor ? 0 : (turf.moisture > 0.7 ? 1 : (typeof surface === 'string' ? surfaceCode(surface) : 0));
  if (s.wx === undefined || s.wy === undefined || s.wz === undefined) syncSpin3D(s);

  solveWeatherBallAeroArr(
    sc,
    indoor ? 0 : (s.altitudeKm || 0),
    indoor ? 21 : (s.tempC ?? 20),
    indoor ? 0 : (wind ? (wind.x || 0) : 0),
    indoor ? 0 : (wind ? (wind.z || 0) : 0),
    indoor ? 0 : (wind ? (wind.phase || 0) : 0),
    _aeroOut,
  );

  _ballBuf[0] = s.x; _ballBuf[1] = s.y; _ballBuf[2] = s.z;
  _ballBuf[3] = s.vx; _ballBuf[4] = s.vy; _ballBuf[5] = s.vz;
  _ballBuf[6] = s.spinY || 0; _ballBuf[7] = s.lift || 0;
  _ballBuf[12] = s.wx || 0; _ballBuf[13] = s.wy || 0; _ballBuf[14] = s.wz || 0;

  const wet = indoor ? 0 : Math.max(0, Math.min(1, s.wetness || 0));
  // Ratios físicos específicos: balón futsal (tamaño 4, low-bounce) + parquet (menor rodadura, deslizamiento limpio)
  const bp = indoor && s.profile ? s.profile : null;
  const baseRest = bp ? (bp.REST / BALL.REST) : 1;
  const baseDrag = bp ? (bp.BOUNCE_FRICTION / BALL.BOUNCE_FRICTION) : 1;
  const baseRoll = bp ? (bp.ROLL_A / BALL.ROLL_A) : 1;
  const localRest = (turf.rest ? (turf.rest / (sc === 1 ? 0.92 : sc === 2 ? 0.78 : 1)) : 1) * baseRest * (1 - wet * 0.20);
  const localDrag = (turf.bounceFric ? (turf.bounceFric / (sc === 1 ? 1.12 : sc === 2 ? 0.84 : 1)) : 1) * baseDrag * (1 - wet * 0.06);
  const localRoll = (turf.rollA ? (turf.rollA / (sc === 1 ? 0.78 : sc === 2 ? 1.48 : 1)) : 1) * baseRoll * (1 + wet * 0.08);

  const bounce = stepBallArr(_ballBuf, dt, sc, _aeroOut[3], _aeroOut[4], _aeroOut[0], localRest, localDrag, localRoll);

  s.x = _ballBuf[0]; s.y = _ballBuf[1]; s.z = _ballBuf[2];
  s.vx = _ballBuf[3]; s.vy = _ballBuf[4]; s.vz = _ballBuf[5];
  s.spinY = _ballBuf[6]; s.lift = _ballBuf[7];
  s.wx = _ballBuf[12]; s.wy = _ballBuf[13]; s.wz = _ballBuf[14];
  return bounce;
}

/**
 * Intercambio realista de giro/deslizamiento tras un bote significativo (C++20 #50).
 */
export function applyPostBounceSpinRecovery(b, bounceVy, surface = 'soleado', turfMode = 'auto', isFutsal = false) {
  if (bounceVy <= 0.6) return;
  const indoor = !!isFutsal || !!b.isFutsal || turfMode === 'parquet';
  const turf = typeof surface === 'object' && surface ? surface : resolveTurf(turfMode, surface, indoor);
  const wear = indoor ? 0 : bridgeTurfWearAt(b.x, b.z);
  const moisture = indoor ? 0 : (turf.moisture ?? (surface === 'lluvia' ? 0.85 : surface === 'nieve' ? 0.45 : 0.12));
  const eRest = indoor ? ((b.profile?.REST ?? 0.36) * (turf.rest ?? 0.72)) : (turf.rest ?? 0.62);
  solveBallSpinRecoveryArr(
    b.vx, -Math.abs(bounceVy), b.vz,
    b.wx || 0, b.wy || 0, b.wz || 0,
    wear, moisture, eRest, _spinRecOut,
  );
  solveBallDeformationBounceArr(
    b.vx, -Math.abs(bounceVy), b.vz,
    b.wx || 0, b.wy || 0, b.wz || 0,
    bounceVy, wear, moisture, eRest, indoor, _defBounceOut,
  );
  b.vx = b.vx * 0.35 + _spinRecOut[0] * 0.30 + _defBounceOut[0] * 0.35;
  b.vz = b.vz * 0.35 + _spinRecOut[2] * 0.30 + _defBounceOut[2] * 0.35;
  if (bounceVy > 3.2 && b.vy > 0.2) {
    // Histéresis viscoelástica en botes fuertes: la deformación absorbe energía extra
    b.vy = b.vy * 0.65 + _defBounceOut[1] * 0.35;
  }
  b.wx = _spinRecOut[3] * 0.50 + _defBounceOut[3] * 0.50;
  b.wy = _spinRecOut[4] * 0.50 + _defBounceOut[4] * 0.50;
  b.wz = _spinRecOut[5] * 0.50 + _defBounceOut[5] * 0.50;
  b.spinY = b.wy / SPIN_RAD;
}

/**
 * Colisión continua barrida con postes, larguero y red (C++20 #2 y #49).
 */
export function collideGoal(b, px, py, pz, onNetHit = null) {
  _ballBuf[0] = b.x; _ballBuf[1] = b.y; _ballBuf[2] = b.z;
  _ballBuf[3] = b.vx; _ballBuf[4] = b.vy; _ballBuf[5] = b.vz;
  _ballBuf[6] = b.spinY || 0; _ballBuf[7] = b.lift || 0;
  _ballBuf[8] = b.inNet || 0;
  _ballBuf[9] = b.hit || 0;

  const preVx = b.vx, preVy = b.vy, preVz = b.vz;
  const ev = collideGoalArr(_ballBuf, px, py, pz);

  b.x = _ballBuf[0]; b.y = _ballBuf[1]; b.z = _ballBuf[2];
  b.vx = _ballBuf[3]; b.vy = _ballBuf[4]; b.vz = _ballBuf[5];
  b.spinY = _ballBuf[6]; b.lift = _ballBuf[7];
  b.inNet = _ballBuf[8] | 0;
  b.hit = _ballBuf[9];
  b.wy = b.spinY * SPIN_RAD;

  if (ev === 3) {
    evalNetRipplesImpulseArr(
      b.x, b.y, b.z, preVx, preVy, preVz,
      Math.sign(b.x || 1) * PITCH.HL, PITCH.GOAL_D || 2.1, _netOut,
    );
    b.netRipple = _netOut[0];
    b.vx = b.vx * 0.65 + _netOut[1] * 0.35;
    b.vy = b.vy * 0.65 + _netOut[2] * 0.35;
    b.vz = b.vz * 0.65 + _netOut[3] * 0.35;
    if (onNetHit) onNetHit(b.x, b.y, b.z, preVx, preVy, preVz, _netOut[0]);
  }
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

/** Calcula vector velocidad para enviar el balón por el aire con efecto (C++20). */
export function aimVelocity(fx, fz, tx, tz, angle, spinY = 0, lift = 0, h0 = R, hEnd = R) {
  aimVelocityArr(fx, fz, tx, tz, angle, spinY, lift, h0, hEnd, _aimOut);
  return {
    vx: _aimOut[0], vy: _aimOut[1], vz: _aimOut[2],
    speed: _aimOut[3], time: _aimOut[4], yaw: _aimOut[5],
  };
}

/** Tiro a puerta: busca elevación y corrección de deriva por rosca (C++20). */
export function solveShot(D, speed, targetY, spinY = 0, h0 = R, lift = 0) {
  solveShotArr(D, speed, targetY, spinY, h0, lift, _shotOut);
  return { elev: _shotOut[0], yawFix: _shotOut[1], time: _shotOut[2] };
}

/** Predice por dónde cruzará el balón la línea x = gx (C++20). */
export function predictGoalCross(b, gx, maxT = 3) {
  _crossIn[0] = b.x; _crossIn[1] = b.y; _crossIn[2] = b.z;
  _crossIn[3] = b.vx; _crossIn[4] = b.vy; _crossIn[5] = b.vz;
  _crossIn[6] = b.spinY || 0; _crossIn[7] = b.lift || 0;
  if (!predictGoalCrossArr(_crossIn, gx, maxT, _crossOut)) return null;
  return { z: _crossOut[0], y: _crossOut[1], t: _crossOut[2] };
}

/** Rellena arrays Float32 de trayectoria predictiva usando C++20. */
export function predictTrajectory(b, nPts, predDt, sub, outX, outY, outZ, surface = 'soleado') {
  _crossIn[0] = b.x; _crossIn[1] = b.y; _crossIn[2] = b.z;
  _crossIn[3] = b.vx; _crossIn[4] = b.vy; _crossIn[5] = b.vz;
  _crossIn[6] = b.spinY || 0; _crossIn[7] = b.lift || 0;
  predictTrajectoryArr(_crossIn, nPts, predDt, sub, outX, outY, outZ, surfaceCode(surface));
}
