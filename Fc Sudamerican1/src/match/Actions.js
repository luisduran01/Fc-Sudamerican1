// Acciones con balón y defensivas. Las usan por igual la IA y el usuario,
// de modo que todas las mecánicas pasan por la misma física y las mismas reglas.

import { clamp, angDiff, lerp } from '../core/MathUtils.js';
import { PITCH, FUTSAL_PITCH, BALL } from '../core/Config.js';
import { rollSpeedFor, rollSpeedForTime, aimVelocity, solveShot, computeFootBallContact, syncSpin3D } from './Physics.js';
import {
  evalShotXgProArr,
  evalPassLaneTensorArr,
  solveThroughBallProArr,
  solveTackleDuelProArr,
  evalMatchNervesArr,
  solveShotConversionProArr,
  solveCrossTrajectoryProArr,
  solveOneTwoWallPassArr,
  solveHeaderRedirectProArr,
  solveVolleyHalfvolleyProArr,
  evalSkillMoveOutcomeArr,
  solveClearanceSafetyProArr,
} from './PhysicsBridge.js';
import { pickFutsalSkill, evaluateFutsalSkillMatchup, recordDefenderFeintMemory } from './FutsalSkills.js';
import { applyPreferredFootCurve, applyStrikeSpinProfile } from './BallPhysics.js';
import {
  getStaminaImpact,
  evaluatePlayerComposure,
  evaluateHumanError,
  getMuscleMemoryImpact,
  evaluateKickTechniqueProfile,
  evaluateDuelInjury,
  recordTurfEvent,
} from './MatchController.js';
import { ensureFIFA16Stats, tuneFIFA16DrivenPass, tuneFIFA16Finishing } from './FIFA16Gameplay.js';
import {
  tuneStunningAction,
  evaluateNextGenFinishing,
  evaluateShoulderCharge,
  ensureNextGenStats,
  computeIncisivePassCurve,
} from './NextGenGameplay.js';

const { HL, HW, GOAL_HW, BOX_D, BOX_HW } = PITCH;

const _oppBuf2 = new Float64Array(24);
const _oppBuf3 = new Float64Array(36);
const _oppBuf4 = new Float64Array(48);
const _nervOut = new Float64Array(2);
const _laneOut = new Float64Array(3);
const _xgOut = new Float64Array(4);
const _thOut = new Float64Array(5);
const _tackleOut = new Float64Array(4);
const _shotProOut = new Float64Array(4);
const _crossProOut = new Float64Array(5);
const _wallPassOut = new Float64Array(5);
const _headOut = new Float64Array(4);
const _volOut = new Float64Array(4);
const _skillOut = new Float64Array(4);
const _clrOut = new Float64Array(4);

// ---------------------------------------------------------------------------
// Utilidades de lectura del juego
// ---------------------------------------------------------------------------

/** Presión rival sobre un jugador (0 = libre, >1 = encimado por varios). */
export function pressure(match, p) {
  let s = 0;
  const opp = p.team.opponent.players;
  for (let i = 0; i < opp.length; i++) {
    const o = opp[i];
    const d = Math.hypot(o.x - p.x, o.z - p.z);
    if (d < 3.2) s += 1 - d / 3.2;
  }
  return Math.min(1.6, s);
}

/** Presión contextual de partido (rival cercano + momento del encuentro) vía C++20 #17. */
export function matchPressure(match, p) {
  const opp = p.team.opponent.players;
  const n = Math.min(opp.length, 12);
  for (let i = 0; i < n; i++) {
    _oppBuf2[i * 2] = opp[i].x;
    _oppBuf2[i * 2 + 1] = opp[i].z;
  }
  const timeNorm = match && match.halfLen ? clamp(match.time / (2 * match.halfLen), 0, 1) : (match && match.time ? clamp(match.time, 0, 1) : 0);
  const diff = p.team && p.team.opponent ? Math.abs(p.team.score - p.team.opponent.score) : 0;
  const mom = match ? Math.abs(match.momentum || 0) : 0;
  const comp = p.a && p.a.compostura ? p.a.compostura : 70;
  evalMatchNervesArr(p.x, p.z, timeNorm, diff, mom, comp, _oppBuf2, n, _nervOut);
  return { press: _nervOut[0], nerv: _nervOut[1] };
}

export function nearestOpponentDist(team, x, z) {
  let m = 99;
  const opp = team.opponent.players;
  for (let i = 0; i < opp.length; i++) {
    const d = Math.hypot(opp[i].x - x, opp[i].z - z);
    if (d < m) m = d;
  }
  return m;
}

/**
 * Riesgo (0..1) de que un rival intercepte un balón raso de (ax,az) a (bx,bz) vía C++20 #5.
 */
export function laneRisk(team, ax, az, bx, bz, ballSpeed = 15) {
  const opp = team.opponent.players;
  const n = Math.min(opp.length, 12);
  const segX = bx - ax, segZ = bz - az;
  const len = Math.hypot(segX, segZ);
  const len2 = Math.max(1e-6, len * len);
  const safeSp = Math.max(4, ballSpeed);
  let predRisk = 0;
  for (let i = 0; i < n; i++) {
    const o = opp[i];
    const down = (o.state === 'down' || o.state === 'slide') ? 1 : 0;
    _oppBuf4[i * 4] = o.x;
    _oppBuf4[i * 4 + 1] = o.z;
    _oppBuf4[i * 4 + 2] = o.topSpeed();
    _oppBuf4[i * 4 + 3] = down;
    if (down || len < 1.5) continue;
    // Cono de interceptación con velocidad: proyecta dónde estará el rival al tiempo de vuelo del pase
    const tProj = clamp(((o.x - ax) * segX + (o.z - az) * segZ) / len2, 0.06, 0.96);
    const along = tProj * len;
    const tb = along / safeSp;
    const react = 0.14;
    const effT = Math.max(0, tb - react);
    const ovx = o.vx || 0, ovz = o.vz || 0;
    const px = ax + segX * tProj, pz = az + segZ * tProj;
    const predX = o.x + ovx * effT;
    const predZ = o.z + ovz * effT;
    const dPred = Math.hypot(px - predX, pz - predZ);
    const dNow = Math.hypot(px - o.x, pz - o.z);
    // Componente de velocidad del rival acercándose a la línea de pase
    const toLineX = (px - o.x) / (dNow || 1);
    const toLineZ = (pz - o.z) / (dNow || 1);
    const closingSp = Math.max(0, ovx * toLineX + ovz * toLineZ);
    const maxReach = Math.max(0.95, 0.9 + (o.topSpeed() * 0.72 + closingSp * 0.28) * effT);
    const margin = (Math.min(dPred, dNow) - maxReach) / Math.max(3.5, o.topSpeed() * 0.65);
    const k = margin < 0 ? 1 : margin < 0.42 ? 1 - margin / 0.42 : 0;
    if (k > predRisk) predRisk = k;
  }
  evalPassLaneTensorArr(ax, az, bx, bz, ballSpeed, _oppBuf4, n, _laneOut);
  return Math.max(_laneOut[0], predRisk);
}

/** Calidad de una ocasión de tiro desde la posición del jugador vía C++20 #4. */
export function shotQuality(match, p) {
  const opp = p.team.opponent.players;
  const n = Math.min(opp.length, 12);
  for (let i = 0; i < n; i++) {
    _oppBuf3[i * 3] = opp[i].x;
    _oppBuf3[i * 3 + 1] = opp[i].z;
    _oppBuf3[i * 3 + 2] = opp[i].isGK ? 1 : 0;
  }
  evalShotXgProArr(p.x, p.z, p.a.tiro, p.team.dir, _oppBuf3, n, _xgOut);
  return { xg: _xgOut[0], d: _xgOut[1], open: _xgOut[2], blockers: _xgOut[3] };
}

/** Penalización por orientación del cuerpo, velocidad y equilibrio al golpear. */
function kickPenalty(p, ang) {
  const off = Math.abs(angDiff(p.facing, ang));
  const body = off < 0.6 ? 0 : (off - 0.6) / 2.5;
  const bal = Math.max(0, p.speed - 5.5) / 6;
  const stab = clamp(p.balance ?? 1, 0.25, 1);
  const stam = getStaminaImpact(p);
  return {
    err: (1 + body * 1.2 + bal * 0.5) * (1 + (1 - stab) * 0.55) * stam.errorMul,
    pow: (1 - body * 0.3) * (0.86 + 0.14 * stab) * clamp(0.92 + 0.08 * stam.speedMul, 0.85, 1),
  };
}

function canPlayBall(match, p) {
  const b = match.ball;
  if (b.owner === p) return true;
  if (b.owner) return false;
  return Math.hypot(b.x - p.x, b.z - p.z) < 1.38 && b.y < 1.45;
}

// ---------------------------------------------------------------------------
// Golpeo genérico
// ---------------------------------------------------------------------------

/** Suelta el balón con la velocidad y torque 3D indicados. Devuelve false si ya no puede. */
export function release(match, p, vx, vy, vz, spinY, lift, meta) {
  const b = match.ball;
  if (b.owner && b.owner !== p) return false;
  if (!b.owner && (Math.hypot(b.x - p.x, b.z - p.z) > 1.7 || b.y > 1.4)) return false;
  b.owner = null;
  b.held = false;
  b.frozen = false;
  p.holdHigh = false;
  p.shielding = false;
  if (b.y < BALL.R) b.y = BALL.R;
  const sp = b.stylePhysics;
  const pMul = sp ? (sp.powerMul || 1) : 1;
  const sMul = sp ? (sp.spinMul || 1) : 1;
  // Peso efectivo extra del balón mojado (absorción de agua)
  const wetMassMul = 1 / Math.sqrt(1 + (b.wetness || 0) * 0.14);
  const isGroundPass = meta.type === 'pass' || meta.type === 'through';
  const isShot = meta.type === 'shot' || !!meta.shot;
  const isAerialPass = meta.type === 'lob' || meta.type === 'cross' || meta.type === 'throw' || meta.type === 'clear' || (meta.type === 'header' && !meta.shot);
  const indoor = !!match.isFutsal;
  b.vx = vx * pMul * wetMassMul; b.vy = vy * pMul * wetMassMul; b.vz = vz * pMul * wetMassMul;
  if (isGroundPass) {
    b.vy = 0;
    if (b.y < 0.65) b.y = BALL.R;
    b.lift = 0;
  } else if (isShot) {
    const isChipShot = !!(meta.shot && meta.shot.chip);
    const isDrivenShot = !!(meta.shot && meta.shot.driven);
    const maxShotVy = indoor
      ? (isChipShot ? 8.2 : isDrivenShot ? 3.2 : meta.header ? 2.6 : 5.6)
      : (isChipShot ? 12.2 : isDrivenShot ? 4.4 : meta.header ? 3.6 : 10.0);
    b.vy = clamp(b.vy, -6.5, maxShotVy);
    b.lift = clamp(lift || 0, -0.58, isChipShot ? 0.24 : 0.06);
  } else if (isAerialPass) {
    const maxPassVy = indoor
      ? (meta.type === 'cross' ? 5.6 : meta.type === 'lob' ? 6.0 : meta.type === 'throw' ? 5.0 : meta.type === 'clear' ? 7.8 : 3.8)
      : (meta.type === 'cross' ? 10.4 : meta.type === 'lob' ? 11.4 : meta.type === 'throw' ? 8.4 : meta.type === 'clear' ? 14.2 : 4.8);
    b.vy = clamp(b.vy, -4.5, maxPassVy);
    b.lift = clamp(lift || 0, -0.22, 0.16);
  } else {
    b.lift = lift || 0;
  }
  const footCurve = applyPreferredFootCurve(p, spinY || 0, meta);
  b.spinY = footCurve * sMul;
  if (isGroundPass) {
    b.wx = 0;
    b.wy = (meta.wy ?? (b.spinY * 14.0)) * sMul;
    b.wz = 0;
  } else if (isShot && !meta.knuckle) {
    // Mantiene wx/wy/wz sincronizados exactamente con lift y spinY resueltos por solveShot
    b.wx = 0; b.wy = 0; b.wz = 0;
    syncSpin3D(b);
  } else if (meta && meta.wx !== undefined) {
    b.wx = meta.wx * sMul;
    b.wy = (meta.wy ?? (b.spinY * 14.0)) * sMul;
    b.wz = meta.wz * sMul;
  } else {
    b.wx = 0; b.wy = 0; b.wz = 0;
    syncSpin3D(b);
  }
  b.inNet = 0;
  b.lastKicker = p;
  b.lastTouch = p;
  b.kickTime = match.clock;
  b.kickType = meta.type;
  b.driven = !!meta.driven;
  b.passTarget = meta.target || null;
  b.shot = meta.shot || null;
  b.kickId++;
  b.predTick = -1;
  p.cooldownControl = 0.35;
  match.rules.onKick(p, meta);
  match.emit('kick', { player: p, type: meta.type, speed: Math.hypot(vx, vy, vz), perfect: !!(meta.shot && meta.shot.perfect) });
  return true;
}

function startKick(p, anim, windup, total, angle, fn, animVar = 0, meta = null) {
  p.setState('kick', total, anim, animVar);
  p.kickAngle = angle;
  p.pending = { at: windup, windup, fn, isShot: !!(meta && meta.isShot), timedQuality: null, timedDone: false };
}

/** Aplica Disparo Con Tiempo (Timing Verde/Amarillo/Rojo) durante la fase de armado. */
export function applyTimedFinish(match, p) {
  if (!p || p.state !== 'kick' || !p.pending || !p.pending.isShot || p.pending.timedDone) return null;
  const w = Math.max(0.06, p.pending.windup || p.pending.at || 0.14);
  const prog = p.stateT / w;
  p.pending.timedDone = true;
  let grade = 'yellow';
  if (prog >= 0.32 && prog <= 0.92) grade = 'green';
  else if (prog < 0.2) grade = 'red';
  p.pending.timedQuality = grade;
  match.emit('timedFinish', { player: p, team: p.team, grade, prog: Math.round(prog * 100) / 100 });
  return grade;
}

function rotate(v, a) {
  const c = Math.cos(a), s = Math.sin(a);
  const x = v.vx * c - v.vz * s, z = v.vx * s + v.vz * c;
  v.vx = x; v.vz = z;
}

// ---------------------------------------------------------------------------
// Selección de destinatario
// ---------------------------------------------------------------------------

export function findPassTarget(match, p, dirx, dirz, power, opts = {}) {
  const assist = opts.passAssist || (p && p.team && p.team.isUser && match && match.passAssist) || 'assisted';
  if (assist === 'manual' && !opts.forceTarget) return null;
  const hasDir = dirx !== 0 || dirz !== 0;
  const dirMag = opts.dirMag !== undefined ? opts.dirMag : (hasDir ? Math.hypot(dirx, dirz) : 0);
  const strongDir = hasDir && (!!opts.strongDir || dirMag >= 0.78);
  if (!hasDir) { dirx = p.dirX; dirz = p.dirZ; }
  const defaultCone = !hasDir
    ? 1.95
    : strongDir
      ? (assist === 'semi' ? 0.48 : 0.55)
      : (assist === 'semi' ? 0.68 : 0.96);
  const maxAng = opts.maxAng ?? defaultCone;
  const useClosest = opts.preferClosest !== undefined ? opts.preferClosest : (opts.pref == null);
  const pref = opts.pref ?? (useClosest ? 0 : 7.5 + power * 30);
  const min = opts.min ?? (hasDir ? 1.4 : 2.2), max = opts.max ?? 54;
  const a0 = Math.atan2(dirz, dirx);
  let best = null, bs = 1e9;
  const mates = p.team.players;
  for (let i = 0; i < mates.length; i++) {
    const t = mates[i];
    if (t === p) continue;
    const dx = t.x - p.x, dz = t.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < min || d > max) continue;
    const angTo = Math.atan2(dz, dx);
    const ang = Math.abs(angDiff(a0, angTo));
    if (ang > maxAng) continue;
    const runAlong = t.vx * Math.cos(angTo) + t.vz * Math.sin(angTo);
    let s;
    if (strongDir) {
      // Input direccional fuerte: prioriza alineación exacta con el vector sostenido
      if (useClosest) {
        const distW = power > 0.78 ? d / 42 : d / 26;
        s = ang * 2.55 + distW * 0.48;
      } else {
        s = ang * 2.75 + Math.abs(d - pref) / 48;
      }
      if (t.isGK) s += 0.30;
      if (runAlong > 2.4) s -= 0.05;
      if (t.ai && t.ai.runMode === 'run') s -= 0.04;
      if (opts.lanes !== false) s += laneRisk(p.team, p.x, p.z, t.x, t.z, 18) * 0.07;
    } else if (assist === 'semi') {
      if (useClosest) {
        const distW = power > 0.78 ? d / 32 : d / 16;
        s = ang * 1.75 + distW * 0.72;
      } else {
        s = ang * 1.95 + Math.abs(d - pref) / 36;
      }
      if (t.isGK) s += 0.34;
      if (runAlong > 2.4) s -= 0.06;
      if (t.ai && t.ai.runMode === 'run') s -= 0.05;
      if (opts.lanes !== false) s += laneRisk(p.team, p.x, p.z, t.x, t.z, 18) * 0.10;
    } else if (useClosest) {
      // Ayuda priorizando al compañero más cercano en la dirección elegida
      const distW = power > 0.78 ? d / 22 : d / 8.5;
      s = ang * 0.92 + distW;
      if (t.isGK) s += 0.34;
      if (runAlong > 2.4) s -= 0.06;
      if (t.ai && t.ai.runMode === 'run') s -= 0.05;
      if (opts.lanes !== false) s += laneRisk(p.team, p.x, p.z, t.x, t.z, 18) * 0.12;
    } else {
      s = ang * 1.28 + Math.abs(d - pref) / 28;
      if (t.isGK) s += 0.36;
      if (runAlong > 2.2) s -= 0.12;
      if (t.ai && t.ai.runMode === 'run') s -= 0.1;
      if (opts.lanes !== false) s += laneRisk(p.team, p.x, p.z, t.x, t.z, 18) * 0.28;
    }
    if (s < bs) { bs = s; best = t; }
  }
  return best;
}

/** Evalúa un pase al hueco hacia el compañero t vía C++20 #6. */
export function throughPlan(match, p, t, power = 0.5) {
  const opp = p.team.opponent.players;
  const n = Math.min(opp.length, 12);
  for (let i = 0; i < n; i++) {
    const o = opp[i];
    _oppBuf4[i * 4] = o.x;
    _oppBuf4[i * 4 + 1] = o.z;
    _oppBuf4[i * 4 + 2] = o.topSpeed();
    _oppBuf4[i * 4 + 3] = o.isGK ? 1 : 0;
  }
  if (!solveThroughBallProArr(p.x, p.z, t.x, t.z, t.vx, t.vz, t.topSpeed(), p.team.dir, power, _oppBuf4, n, _thOut)) {
    return null;
  }
  return { t, x: _thOut[0], z: _thOut[1], time: _thOut[2], adv: _thOut[3], D: _thOut[4] };
}

export function findThroughTarget(match, p, dirx, dirz, power) {
  const hasDir = dirx !== 0 || dirz !== 0;
  if (!hasDir) { dirx = p.dirX; dirz = p.dirZ; }
  const a0 = Math.atan2(dirz, dirx);
  const dir = p.team.dir;
  const maxAng = hasDir ? 0.95 : 1.35;
  let best = null, bs = 1e9;
  for (const t of p.team.players) {
    if (t === p || t.isGK) continue;
    const plan = throughPlan(match, p, t, power);
    if (!plan) continue;
    const ang = Math.abs(angDiff(a0, Math.atan2(plan.z - p.z, plan.x - p.x)));
    if (ang > maxAng) continue;
    const dMate = Math.hypot(t.x - p.x, t.z - p.z);
    const s = ang * 1.35 + dMate / 38 - clamp(plan.adv, -1, 1.5) * 0.35 - ((plan.x - p.x) * dir) / 90;
    if (s < bs) { bs = s; best = plan; }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Pases
// ---------------------------------------------------------------------------

function nonlinearFatigueErrorMul(p) {
  const f = clamp(p.fatigue || 0, 0, 1);
  const mins = Math.max(0, (p.minutesPlayed || 0) - 55) / 45;
  const sprints = clamp((p._sprintBursts || 0) / 120, 0, 1.5);
  const muscle = clamp(p._muscleFatigue || 0, 0, 1);
  const resist = clamp((p.a.resistencia || 72) / 100, 0.45, 0.99);
  const load = (f * f * 0.55 + mins * mins * 0.32 + sprints * sprints * 0.22 + muscle * 0.35) * (1.28 - resist * 0.45);
  return 1 + Math.min(0.88, load);
}

function passSigma(match, p, ang, base, first) {
  const pen = kickPenalty(p, ang);
  const pressVal = pressure(match, p);
  const comp = evaluatePlayerComposure(match, p, pressVal);
  const musc = getMuscleMemoryImpact(p, match);
  const cap = p.team.hasCaptainOnPitch() ? 0.94 : 1;
  const chem = (match.chemistry && match.chemistry[p.team.side]) || 70;
  const chemMul = chem >= 80 ? 1 - (chem - 75) * 0.004 : 1 + (70 - chem) * 0.003;
  const fatErr = nonlinearFatigueErrorMul(p);
  const bioStab = p.bio && Number.isFinite(p.bio.kickStability) ? clamp(p.bio.kickStability, 0.55, 1) : 1;
  const bioErr = 1 + (1 - bioStab) * 0.42;
  const pf = (p.data && p.data.preferredFoot) || 'right';
  const relAng = angDiff(p.facing, ang);
  const wrongFoot = pf !== 'both' && ((pf === 'right' && relAng < -0.58) || (pf === 'left' && relAng > 0.58));
  const wfErr = wrongFoot ? 1.14 : 1.0;
  const s = base * (1.7 - (p.a.pase / 100) * 1.3) * (1 + pressVal * 0.5) * pen.err *
    comp.errorMul * musc.errorMul * bioErr * wfErr *
    p.team.profile.passError * (first ? 1.2 : 1) * fatErr * cap * chemMul;
  return { sigma: s, pow: pen.pow * (wrongFoot ? 0.96 : 1) * (0.94 + 0.06 * bioStab) };
}

/** Pase raso. o: { dirx, dirz, power, target, driven, dink, firstTouch, oneTwo } */
export function pass(match, p, o = {}) {
  if (!canPlayBall(match, p)) return false;
  const b = match.ball, rng = match.rng;
  const power = clamp(o.power ?? 0.3, 0, 1);
  const first = !!o.firstTouch || b.owner !== p;
  const driven = !!o.driven || power > 0.72;
  let dirx = o.dirx || 0, dirz = o.dirz || 0;
  const hasDir = dirx !== 0 || dirz !== 0;
  const assist = o.passAssist || (p.team && p.team.isUser && match.passAssist) || 'assisted';
  const strongDir = !!o.strongDir || (hasDir && (o.dirMag || 0) >= 0.78);
  const queryOpts = {
    ...(o.opts || {}),
    passAssist: assist,
    strongDir,
    dirMag: o.dirMag,
  };
  let t = o.target || null;
  if (!t && assist !== 'manual') {
    t = findPassTarget(match, p, dirx, dirz, power, queryOpts);
    if (!t && !strongDir && assist === 'assisted') {
      // Solo en modo asistido sin dirección fuerte ampliamos el abanico de rescate
      t = findPassTarget(match, p, dirx, dirz, power, { maxAng: 1.55, max: 46, preferClosest: true, lanes: false, passAssist: assist })
        || findPassTarget(match, p, p.dirX, p.dirZ, power, { maxAng: Math.PI, max: 28, preferClosest: true, lanes: false, passAssist: assist });
    } else if (!t && strongDir && assist === 'assisted') {
      // Con input direccional fuerte solo se permite un ajuste leve (0.72 rad) para no desviar el pase
      t = findPassTarget(match, p, dirx, dirz, power, { maxAng: 0.72, max: 48, strongDir: true, lanes: false, passAssist: assist });
    }
  }
  let tx, tz, speed, d = 14;
  if (t) {
    const d0 = Math.hypot(t.x - b.x, t.z - b.z);
    const angleToTarget = Math.atan2(t.z - b.z, t.x - b.x);
    const runAlong = t.vx * Math.cos(angleToTarget) + t.vz * Math.sin(angleToTarget);
    const vEnd = driven
      ? clamp(8.2 + power * 3.8, 8.0, 12.2)
      : (power < 0.36
        ? clamp(4.2 + d0 * 0.08 + power * 2.4, 4.2, 7.6)
        : clamp(4.9 + d0 * 0.11 + power * 3.6, 5.0, 10.6));
    const estV0 = clamp(rollSpeedFor(d0, vEnd) * (driven ? 1.18 : 1.08 + power * 0.12), driven ? 14.5 : 8.6, 32.0);
    const travelT = clamp(d0 / Math.max(9.0, (estV0 + vEnd) * 0.56), 0.06, 0.85);
    const lead = t.speed > 1.2 ? travelT * (runAlong > 0 ? 0.90 : 0.65) : 0.06;
    tx = clamp(t.x + t.vx * lead, -HL + 1.4, HL - 1.4);
    tz = clamp(t.z + t.vz * lead, -HW + 1.4, HW - 1.4);
    d = Math.hypot(tx - b.x, tz - b.z);
    const surfMul = p.surface === 'nieve' ? 1.06 : p.surface === 'lluvia' ? 0.94 : 1.0;
    const minGroundSp = d < 8 ? 6.8 : 8.6;
    speed = clamp(rollSpeedFor(d, vEnd) * (driven ? 1.18 : 1.08 + power * 0.12) * surfMul, driven ? 14.5 : minGroundSp, 32.0);
  } else {
    if (!hasDir) { dirx = p.dirX; dirz = p.dirZ; }
    const len = Math.hypot(dirx, dirz) || 1;
    const ndx = dirx / len, ndz = dirz / len;
    d = assist === 'manual' ? clamp(7 + power * 28, 7, 35) : clamp(8 + power * 22, 8, 30);
    tx = b.x + ndx * d;
    tz = b.z + ndz * d;
    speed = assist === 'manual'
      ? (driven ? 19 + power * 10.5 : 8.8 + power * 16.5)
      : (driven ? 20 + power * 9 : 10.5 + power * 13.5);
  }
  let ang = Math.atan2(tz - b.z, tx - b.x);
  if (!t && !hasDir && assist === 'assisted') {
    const nearMate = findPassTarget(match, p, Math.cos(ang), Math.sin(ang), power, { maxAng: 0.75, max: 40, lanes: false, preferClosest: true, passAssist: assist });
    if (nearMate) {
      const mAng = Math.atan2(nearMate.z + nearMate.vz * 0.25 - b.z, nearMate.x + nearMate.vx * 0.25 - b.x);
      ang += angDiff(ang, mAng) * 0.42;
    }
  }
  const e = passSigma(match, p, ang, driven ? 0.016 : (d < 14 ? 0.012 : 0.018), first);
  const risk = t ? laneRisk(p.team, b.x, b.z, tx, tz, speed) : 0;
  const relRaw = angDiff(p.facing, ang);
  const relAng = Math.abs(relRaw);
  const incisive = (!o.dink && t) ? computeIncisivePassCurve(p, { x: tx, z: tz }, p.team.opponent.players, speed) : { spinDelta: 0, angOffset: 0, laneClear: true };
  let passSpin = (p.a.pase >= 70 && t && (risk > 0.16 || (driven && relAng > 0.25)))
    ? Math.sign(relRaw || 1) * (0.2 + (p.a.pase / 100) * 0.18) : 0;
  if (!incisive.laneClear) {
    passSpin = clamp(passSpin * 0.35 + incisive.spinDelta, -0.58, 0.58);
    ang += incisive.angOffset;
  } else {
    ang -= passSpin * 0.018 * Math.min(1.2, d / 16);
  }
  const drivenTune = (driven && !o.dink) ? tuneFIFA16DrivenPass(p, d, power, speed) : null;
  if (drivenTune) speed = drivenTune.speed;
  const stunPass = !o.dink ? tuneStunningAction(match, p, 'pass', power, match.gameplayMode) : { isStunning: false, speedMul: 1, spinMul: 1, liftAdd: 0, sigmaMul: 1, windupAdd: 0 };
  if (stunPass.isStunning) speed *= stunPass.speedMul;
  const passErr = evaluateHumanError(match, p, 'pass', pressure(match, p));
  ang += (rng.gauss() * e.sigma * (drivenTune ? drivenTune.sigmaMul : 1) * stunPass.sigmaMul) + passErr.angleJitter;
  speed *= Math.max(0.95, e.pow) * (1 + rng.gauss() * 0.025) * passErr.speedMul;

  const dink = false;
  const passTech = evaluateKickTechniqueProfile(p, 'raso_interno', { ang, power, first });
  const passSpinProf = applyStrikeSpinProfile(p, 'raso_interno', passSpin, power);
  p._kickTech = passTech;
  const backheel = !driven && !first && relAng > 2.15 && p.a.pase >= 68;
  const rabona = !driven && !first && !backheel && relAng > 1.1 && (p.a.pase >= 80 || p.a.regate >= 82);
  const trivela = !first && !backheel && !rabona && relAng > 0.55 && relAng <= 1.15 && p.a.pase >= 76 && risk > 0.16;
  const noLook = !first && !backheel && !rabona && !trivela && p.a.pase >= 75 && relAng > 0.24 && relAng < 1.1 && (risk > 0.14 || pressure(match, p) > 0.35);
  const curled = !backheel && !rabona && !trivela && !noLook && (driven || Math.abs(passSpin) > 0.16);
  const kickAnim = backheel ? -2 : rabona ? -1 : trivela ? 6 : curled ? 3 : 0;
  const kickVar = noLook ? 1 : 0;
  const kickFace = (backheel || noLook) ? p.facing : rabona ? p.facing + Math.sign(relRaw) * 0.42 : ang;
  // El pase normal (X / Espacio) rueda SIEMPRE pegado al césped (vy = 0)
  const vy = 0;
  const windup = Math.max(first ? 0.045 : 0.075, passTech.windupSec) + stunPass.windupAdd;
  const total = Math.max(first ? 0.27 : 0.30, passTech.totalSec) + stunPass.windupAdd;
  p.quickPassFollow = !!(o.oneTwo || (first && d < 14));
  const bootSurface = trivela ? 'outside' : curled ? 'inside' : 'instep';
  const contact = computeFootBallContact(p, b, ang, speed, 0, {
    surface: bootSurface, power, spinSign: Math.sign(passSpinProf.spinY || 0),
  });
  startKick(p, kickAnim, windup, total, kickFace, () => {
    if (release(match, p, Math.cos(ang) * speed, vy, Math.sin(ang) * speed, passSpinProf.spinY || contact.spinY * 0.35, 0, {
      type: 'pass', driven: !!drivenTune, target: t, wx: contact.wx, wy: passSpinProf.spinY ? passSpinProf.spinY * 14 : contact.wy, wz: contact.wz,
    })) {
      p.team.stats.passes++;
      if (drivenTune) ensureFIFA16Stats(match).drivenPasses++;
      if (noLook) {
        for (const opp of p.team.opponent.players) {
          if (Math.hypot(opp.x - p.x, opp.z - p.z) < 6.5) opp.cooldownControl = Math.max(opp.cooldownControl, 0.22);
        }
      }
      if (o.oneTwo && !p.isGK) {
        let nearDef = null, nd = 99;
        for (const opp of p.team.opponent.players) {
          const dd = Math.hypot(opp.x - p.x, opp.z - p.z);
          if (dd < nd) { nd = dd; nearDef = opp; }
        }
        solveOneTwoWallPassArr(
          p.x, p.z, t ? t.x : tx, t ? t.z : tz,
          t ? t.vx : 0, t ? t.vz : 0,
          nearDef ? nearDef.x : p.x + p.team.dir * 5,
          nearDef ? nearDef.z : p.z,
          p.team.dir, p.a.pase || 74, p.a.control || 74,
          _wallPassOut,
        );
        const gx = _wallPassOut[4] > 0.25 ? clamp(_wallPassOut[2], -HL + 4, HL - 4) : clamp(p.x + p.team.dir * 16, -HL + 4, HL - 4);
        const gz = _wallPassOut[4] > 0.25 ? clamp(_wallPassOut[3], -HW + 3, HW - 3) : clamp(p.z + (o.dirz || 0) * 4.5, -HW + 3, HW - 3);
        p.ai.runTo = { x: gx, z: gz, until: match.clock + 2.6 };
        p.ai.runMode = 'run';
        p.ai.runT = 2.6;
        match.emit('tacticalCall', { side: p.team.side, team: p.team, kind: 'oneTwo', player: p });
      }
    }
  }, kickVar);
  return true;
}

/** Pase al hueco raso: el balón va al espacio que ataca el compañero. */
export function throughPass(match, p, o = {}) {
  if (!canPlayBall(match, p)) return false;
  const b = match.ball, rng = match.rng;
  const power = clamp(o.power ?? 0.5, 0, 1);
  const assist = o.passAssist || (p.team && p.team.isUser && match.passAssist) || 'assisted';
  if (assist === 'manual' && !o.plan) {
    return pass(match, p, { ...o, driven: true, power: Math.max(0.55, power), passAssist: 'manual' });
  }
  const plan = o.plan || findThroughTarget(match, p, o.dirx || 0, o.dirz || 0, power);
  if (!plan) return pass(match, p, o);
  const first = !!o.firstTouch || b.owner !== p;
  const D = Math.hypot(plan.x - b.x, plan.z - b.z);
  let ang = Math.atan2(plan.z - b.z, plan.x - b.x);
  const e = passSigma(match, p, ang, 0.024, first);
  const risk = laneRisk(p.team, b.x, b.z, lerp(b.x, plan.x, 0.6), lerp(b.z, plan.z, 0.6), 18);
  // Todos los pases filtrados se mantienen rasos, incluso con doble toque.
  const thruIncisive = computeIncisivePassCurve(p, { x: plan.x, z: plan.z }, p.team.opponent.players, 18);
  const relRaw = angDiff(p.facing, ang);
  let throughSpin = p.a.pase >= 72 && risk > 0.18
    ? Math.sign(relRaw || 1) * (0.24 + (p.a.pase / 100) * 0.14) : 0;
  if (!thruIncisive.laneClear) {
    throughSpin = clamp(throughSpin * 0.35 + thruIncisive.spinDelta, -0.58, 0.58);
  }
  const vEnd = clamp(4.1 + (1 - clamp(D / 30, 0, 1)) * 1.9 + power * 2.2, 4.0, 8.2);
  const weighted = rollSpeedFor(D, vEnd);
  const timed = rollSpeedForTime(D, plan.time * 0.94);
  const speed = clamp(lerp(weighted, timed, 0.38) * 1.16, 10.6, 30.5) * Math.max(0.96, e.pow);
  ang += thruIncisive.laneClear ? (-throughSpin * 0.02 * Math.min(1.2, D / 18)) : thruIncisive.angOffset;
  ang += rng.gauss() * e.sigma;
  const v = { vx: Math.cos(ang) * speed, vy: 0, vz: Math.sin(ang) * speed };
  const thruTech = evaluateKickTechniqueProfile(p, 'filtrado', { ang, power, first });
  const thruSpinProf = applyStrikeSpinProfile(p, 'filtrado', throughSpin, power);
  p._kickTech = thruTech;
  const kickAnim = Math.abs(throughSpin) > 0.2 ? 3 : 0;
  p.quickPassFollow = !!o.oneTwo;
  const thSp = Math.hypot(v.vx, v.vy, v.vz);
  const contact = computeFootBallContact(p, b, ang, thSp, 0, {
    surface: Math.abs(throughSpin) > 0.15 ? 'inside' : 'instep',
    power,
    spinSign: Math.sign(thruSpinProf.spinY || 0),
  });
  startKick(p, kickAnim, thruTech.windupSec, thruTech.totalSec, ang, () => {
    if (release(match, p, v.vx, v.vy, v.vz, thruSpinProf.spinY, 0, {
      type: 'through', target: plan.t, wx: contact.wx, wy: thruSpinProf.spinY ? thruSpinProf.spinY * 14 : contact.wy, wz: contact.wz,
    })) {
      p.team.stats.passes++;
      plan.t.ai.runTo = { x: plan.x, z: plan.z, until: match.clock + plan.time + 1.6 };
      if (o.oneTwo && !p.isGK) {
        let nearDef = null, nd = 99;
        for (const opp of p.team.opponent.players) {
          const dd = Math.hypot(opp.x - p.x, opp.z - p.z);
          if (dd < nd) { nd = dd; nearDef = opp; }
        }
        solveOneTwoWallPassArr(
          p.x, p.z, plan.t.x, plan.t.z, plan.t.vx, plan.t.vz,
          nearDef ? nearDef.x : p.x + p.team.dir * 5,
          nearDef ? nearDef.z : p.z,
          p.team.dir, p.a.pase || 74, p.a.control || 74,
          _wallPassOut,
        );
        const gx = _wallPassOut[4] > 0.25 ? clamp(_wallPassOut[2], -HL + 4, HL - 4) : clamp(p.x + p.team.dir * 16, -HL + 4, HL - 4);
        const gz = _wallPassOut[4] > 0.25 ? clamp(_wallPassOut[3], -HW + 3, HW - 3) : clamp(p.z + (o.dirz || 0) * 4.5, -HW + 3, HW - 3);
        p.ai.runTo = { x: gx, z: gz, until: match.clock + 2.6 };
        p.ai.runMode = 'run';
        p.ai.runT = 2.6;
        match.emit('tacticalCall', { side: p.team.side, team: p.team, kind: 'oneTwo', player: p });
      }
    }
  });
  return true;
}

/** Pase largo raso. */
export function lob(match, p, o = {}) {
  if (!canPlayBall(match, p)) return false;
  const b = match.ball, rng = match.rng;
  const power = o.power ?? 0.5;
  const first = b.owner !== p;
  let dirx = o.dirx || 0, dirz = o.dirz || 0;
  const assist = o.passAssist || (p.team && p.team.isUser && match.passAssist) || 'assisted';
  const t = o.target || (assist === 'manual'
    ? null
    : findPassTarget(match, p, dirx, dirz, power, { pref: 20 + power * 32, min: 9, max: 68, passAssist: assist, strongDir: !!o.strongDir, dirMag: o.dirMag }));
  // Efecto lateral "banana" visible en pases largos según distancia, pie hábil y técnica de pase
  const foot = (p.data && p.data.preferredFoot) || 'right';
  const dir = p.team ? p.team.dir : 1;
  const natSign = foot === 'left' ? -dir : dir;
  const passDist = t ? Math.hypot(t.x - b.x, t.z - b.z) : (18 + power * 26);
  const curveSkill = 0.65 + (p.a.pase / 100) * 0.45;
  const rawBanana = o.curl !== undefined
    ? o.curl
    : clamp(natSign * clamp((passDist - 12) / 28, 0.25, 1.0) * 0.46 * curveSkill, -0.78, 0.78);
  const indoor = !!match.isFutsal;
  let v, ang;
  if (t) {
    const d0 = Math.hypot(t.x - b.x, t.z - b.z);
    const ft = d0 / (indoor ? 16 : 20);
    const F = indoor ? FUTSAL_PITCH : PITCH;
    const tx = clamp(t.x + t.vx * ft * 0.72, -F.HL + 1.6, F.HL - 1.6), tz = clamp(t.z + t.vz * ft * 0.72, -F.HW + 1.6, F.HW - 1.6);
    const flightAngle = indoor
      ? clamp(0.12 + d0 * 0.0022, 0.12, 0.21)
      : clamp(0.19 + d0 * 0.0022, 0.19, 0.31);
    v = aimVelocity(b.x, b.z, tx, tz, flightAngle, rawBanana, indoor ? 0.02 : 0.08, b.y, 0.18);
    ang = v.yaw;
  } else {
    if (!dirx && !dirz) { dirx = p.dirX; dirz = p.dirZ; }
    ang = Math.atan2(dirz, dirx);
    const sp = (indoor ? 13.5 : 17.0) + power * (indoor ? 9.5 : 14.0);
    const flightAngle = indoor
      ? clamp(0.13 + power * 0.08, 0.13, 0.21)
      : clamp(0.19 + power * 0.11, 0.19, 0.30);
    v = {
      vx: Math.cos(ang) * sp * Math.cos(flightAngle),
      vy: sp * Math.sin(flightAngle),
      vz: Math.sin(ang) * sp * Math.cos(flightAngle),
    };
  }
  const lobTech = evaluateKickTechniqueProfile(p, 'centro_globo', { ang, power, first });
  const lobSpinProf = applyStrikeSpinProfile(p, 'centro_globo', rawBanana, power);
  p._kickTech = lobTech;
  const e = passSigma(match, p, ang, 0.030, first);
  rotate(v, rng.gauss() * e.sigma * lobTech.sigmaMul);
  const k = clamp(e.pow * lobTech.powerMul * 1.02 * (1 + rng.gauss() * 0.025), 0.86, 1.12);
  v.vx *= k; v.vy *= k; v.vz *= k;
  const lobSp = Math.hypot(v.vx, v.vy, v.vz);
  const lobContact = computeFootBallContact(p, b, ang, lobSp, 0.22, {
    surface: 'inside', power, spinSign: Math.sign(lobSpinProf.spinY || 1),
  });
  startKick(p, 2, lobTech.windupSec, lobTech.totalSec, ang, () => {
    if (release(match, p, v.vx, v.vy, v.vz, lobSpinProf.spinY, indoor ? 0.02 : (lobSpinProf.lift || 0.08), {
      type: 'lob', target: t, wx: lobContact.wx, wy: lobSpinProf.spinY * 14, wz: lobContact.wz,
    })) p.team.stats.passes++;
  });
  return true;
}

/** Centro al área: primer palo, punto de penalti o segundo palo. */
export function cross(match, p, o = {}) {
  if (!canPlayBall(match, p)) return false;
  const b = match.ball, rng = match.rng;
  const power = o.power ?? 0.5;
  const dir = p.team.dir;
  const first = b.owner !== p;
  const side = b.z * dir >= 0 ? 1 : -1;
  const zone = o.zone || (power < 0.34 ? 'near' : power < 0.67 ? 'spot' : 'far');
  const byline = p.u > HL - 11.5 && Math.abs(p.v) > 8.5;
  if (byline && !match.setPiece && (o.driven || zone === 'spot' || power < 0.48)) {
    let cutMate = null, cs = -1e9;
    for (const t of p.team.players) {
      if (t === p || t.isGK) continue;
      if (t.u > HL - 19 && t.u < HL - 5.5 && Math.abs(t.v) < 9.5) {
        const open = Math.min(nearestOpponentDist(p.team, t.x, t.z), 6);
        const lr = laneRisk(p.team, b.x, b.z, t.x, t.z, 19);
        const sc = open * 0.35 - lr * 1.4 - Math.abs(t.v) * 0.08;
        if (sc > cs) { cs = sc; cutMate = t; }
      }
    }
    if (cutMate && cs > -0.45) {
      const tx = clamp(cutMate.x + cutMate.vx * 0.42, -HL + 1.4, HL - 1.4);
      const tz = clamp(cutMate.z + cutMate.vz * 0.42, -HW + 1.4, HW - 1.4);
      const dCut = Math.hypot(tx - b.x, tz - b.z);
      const spCut = clamp(rollSpeedFor(dCut, 3.8) * 1.06, 13.5, 23);
      const eCut = passSigma(match, p, Math.atan2(tz - b.z, tx - b.x), 0.032, first);
      const angCut = Math.atan2(tz - b.z, tx - b.x) + rng.gauss() * eCut.sigma;
      startKick(p, 3, first ? 0.055 : 0.1, 0.28, angCut, () => {
        if (release(match, p, Math.cos(angCut) * spCut, 0.32, Math.sin(angCut) * spCut, -side * 0.25, 0, { type: 'cross', target: cutMate })) {
          p.team.stats.passes++;
        }
      });
      return true;
    }
  }
  const indoor = !!match.isFutsal;
  const drivenCross = !!o.driven;
  const whippedCross = !drivenCross && !!o.whipped;
  const floatedCross = !drivenCross && !whippedCross && !!o.floated;
  let tu, tv, angle;
  if (o.olympic) {
    tu = HL - 0.6; tv = -side * 1.4; angle = indoor ? 0.24 : 0.35;
  } else if (zone === 'near') {
    tu = HL - 5.5; tv = side * 3.3;
    angle = drivenCross ? 0.19 : whippedCross ? 0.26 : floatedCross ? 0.34 : 0.28;
  } else if (zone === 'far') {
    tu = HL - 6.2; tv = -side * 4.8;
    angle = drivenCross ? 0.23 : whippedCross ? 0.33 : floatedCross ? 0.42 : 0.39;
  } else {
    tu = HL - 10.6; tv = -side * 0.25;
    angle = drivenCross ? 0.21 : whippedCross ? 0.29 : floatedCross ? 0.38 : 0.34;
  }
  if (indoor) angle = clamp(angle * 0.62, 0.13, 0.24);
  const F = indoor ? FUTSAL_PITCH : PITCH;
  let tx = (indoor ? clamp(tu, 2, F.HL - 2.5) : tu) * dir;
  let tz = (indoor ? clamp(tv, -F.HW + 2.0, F.HW - 2.0) : tv) * dir;
  // Si hay un compañero atacando esa zona, se le busca anticipando su carrera.
  let mate = null, md = indoor ? 8.5 : 10.5;
  for (const t of p.team.players) {
    if (t === p || t.isGK) continue;
    const d = Math.hypot(t.x - tx, t.z - tz);
    if (d < md) { md = d; mate = t; }
  }
  if (mate && !o.olympic) {
    const runTarget = mate.ai && mate.ai.setRun;
    const leadX = runTarget ? lerp(mate.x + mate.vx * 0.72, runTarget.tx, 0.55) : mate.x + mate.vx * 0.68;
    const leadZ = runTarget ? lerp(mate.z + mate.vz * 0.72, runTarget.tz, 0.55) : mate.z + mate.vz * 0.68;
    tx = lerp(tx, leadX, 0.65);
    tz = lerp(tz, leadZ, 0.65);
  }
  const gkOpp = p.team.opponent.gk;
  let boxDef = 0;
  for (const opp of p.team.opponent.players) {
    if (!opp.isGK && opp.u < -F.HL + 18 && Math.abs(opp.v) < 16) boxDef++;
  }
  const crossMode = o.olympic ? 2 : (drivenCross ? 1 : (floatedCross || zone === 'far' ? 2 : 0));
  solveCrossTrajectoryProArr(
    b.x, b.z, tx, tz, mate ? mate.vx : 0, mate ? mate.vz : 0,
    gkOpp ? gkOpp.x : F.HL * dir, gkOpp ? gkOpp.z : 0,
    boxDef, p.a.pase || 74, p.a.control || 72, crossMode, _crossProOut,
  );
  if (!o.olympic && _crossProOut[3] > 5) {
    tx = lerp(tx, _crossProOut[0], 0.42);
    tz = lerp(tz, _crossProOut[2], 0.42);
  }
  const tech = 0.78 + (p.a.pase / 100) * 0.36;
  const curlMul = o.olympic ? 1.20 : drivenCross ? 0.76 : whippedCross ? 1.18 : floatedCross ? 0.85 : 1.0;
  const baseBanana = -side * (0.58 + (p.a.pase / 100) * 0.32) * curlMul;
  const curl = clamp(
    o.curl !== undefined
      ? o.curl * tech
      : (_crossProOut[4] ? lerp(baseBanana, _crossProOut[4], 0.45) : baseBanana),
    -1.25,
    1.25
  );
  const lift = drivenCross ? -0.10 : whippedCross ? -0.06 : floatedCross ? 0.06 : o.olympic ? -0.14 : 0.02;
  const targetH = indoor
    ? clamp(drivenCross ? 0.72 : 1.15, 0.60, 1.32)
    : drivenCross ? 1.12
      : whippedCross ? clamp(_crossProOut[1] || 1.72, 1.35, 2.02)
        : floatedCross ? clamp((_crossProOut[1] || 1.92) + 0.12, 1.65, 2.22)
          : o.olympic ? 1.65
            : clamp(_crossProOut[1] || 1.78, 1.32, 2.15);
  const v = aimVelocity(b.x, b.z, tx, tz, angle, curl, lift, b.y, targetH);
  const e = passSigma(match, p, v.yaw, 0.036, first);
  rotate(v, rng.gauss() * e.sigma);
  const k = clamp(e.pow * (1 + rng.gauss() * 0.025), 0.88, 1.10);
  v.vx *= k; v.vy *= k; v.vz *= k;
  const isCorner = match.setPiece && match.setPiece.type === 'CORNER' && match.setPiece.taker === p;
  if (isCorner) p.fixed = false;
  const rabona = !isCorner && !first && Math.abs(angDiff(p.facing, v.yaw)) > 1.05 && (p.a.pase >= 82 || p.a.regate >= 82);
  const kickFace = rabona ? p.facing + Math.sign(angDiff(p.facing, v.yaw)) * 0.45 : v.yaw;
  const wind = isCorner ? 0.2 : first ? 0.08 : 0.15;
  const crossSp = Math.hypot(v.vx, v.vy, v.vz);
  const contact = computeFootBallContact(p, b, v.yaw, crossSp, angle, {
    surface: drivenCross ? 'instep' : 'inside', power, spinSign: Math.sign(curl || 1),
  });
  startKick(p, rabona ? -1 : 2, wind, isCorner ? 0.44 : 0.36, kickFace, () => {
    if (release(match, p, v.vx, v.vy, v.vz, curl, lift, {
      type: 'cross', target: mate, wx: contact.wx, wy: curl * 14, wz: contact.wz,
    })) p.team.stats.passes++;
  });
  return true;
}

// ---------------------------------------------------------------------------
// Tiros
// ---------------------------------------------------------------------------

export const SHOT_NAMES = {
  low: 'RASO', mid: 'MEDIA ALTURA', high: 'ALTO', finesse: 'COLOCADO',
  power: 'POTENTE', knuckle: 'FOLHA SECA', chip: 'VASELINA', lifted: 'LEVANTADO',
  outside: 'EXTERIOR', trivela: 'TRIVELA', driven: 'RASO POTENTE',
  volley: 'VOLEA', bicycle: 'CHILENA', scorpion: 'ESCORPIÓN', scissor: 'TIJERA', header: 'CABEZA',
  underwall: 'POR DEBAJO', freekick: 'TIRO LIBRE',
  cometDrop: 'COMETA DESCENDENTE',
  roarCannon: 'CAÑÓN DEL RUGIDO',
};

export function shotKind(power, finesse, style = '') {
  if (style === 'cometDrop') return 'cometDrop';
  if (style === 'roarCannon') return 'roarCannon';
  if (style === 'lifted') return 'lifted';
  if (style === 'outside') return 'trivela';
  if (style === 'power') return power >= 0.88 ? 'knuckle' : 'power';
  if (style === 'driven') return 'driven';
  if (finesse) return 'finesse';
  if (power < 0.34) return 'low';
  if (power < 0.72) return 'mid';
  return 'high';
}

/** Disparo. o: { dirz, power, finesse, aimZ, aimY, style, perfect, overWall, underWall } */
export function shoot(match, p, o = {}) {
  if (!canPlayBall(match, p)) return false;
  const b = match.ball, rng = match.rng;
  const F = match.isFutsal ? FUTSAL_PITCH : PITCH;
  const dir = p.team.dir, gx = F.HL * dir;
  const power = clamp(o.power ?? 0.5, 0, 1);
  const first = b.owner !== p;
  const gk = p.team.opponent.gk;
  const finesse = !!o.finesse;
  const style = o.style || '';
  const isFK = !!(match.setPiece && match.setPiece.type === 'FREE_KICK' && match.setPiece.taker === p);
  const isPen = !!o.isPen;
  const maxGoalZ = F.GOAL_HW - (match.isFutsal ? 0.16 : 0.31);
  let zT;
  if (o.aimZ !== undefined) zT = o.aimZ;
  else if (Math.abs(o.dirz || 0) > 0.35) zT = Math.sign(o.dirz) * (maxGoalZ * 0.88);
  else {
    const spread = (p.team.isUser ? 2.55 : 1.3 + rng.next() * 1.8) * (match.isFutsal ? 0.68 : 1);
    if (gk && Math.abs(gk.z) > 0.35) zT = (gk.z > 0 ? -1 : 1) * spread;
    else zT = (Math.abs(b.z) > 1 ? -Math.sign(b.z) : rng.chance(0.5) ? 1 : -1) * spread;
  }
  if (finesse || style === 'outside') zT = clamp(zT * 1.16, -maxGoalZ, maxGoalZ);
  else zT = clamp(zT, -maxGoalZ, maxGoalZ);
  solveShotConversionProArr(
    b.x, b.z, gx, zT,
    gk ? gk.x : gx, gk ? gk.z : 0, gk ? gk.vz : 0,
    p.a.tiro || 74, p.a.fuerza || 74, p.a.pase || 72,
    power, finesse ? 1 : 0, style === 'outside' ? 1 : 0,
    _shotProOut,
  );
  if (o.aimZ === undefined && !isFK && !isPen) {
    zT = lerp(zT, _shotProOut[0], p.team.isUser ? 0.28 : 0.65);
  }
  const D = Math.hypot(gx - b.x, zT - b.z);
  let ang = Math.atan2(zT - b.z, gx - b.x);
  const pen = kickPenalty(p, ang);
  const cannonMul = 1;
  const fireShotMul = 1;
  const legendMul = 1;
  const perfect = !!o.perfect;
  const superNova = false;
  let speed = (19.2 + 16.8 * power) * (0.84 + (0.30 * p.a.tiro) / 100) * pen.pow * clamp(_shotProOut[1], 0.94, 1.12);
  const safeBar = F.GOAL_H - (match.isFutsal ? 0.26 : 0.30);
  const isChip = !!(o.chip || o.chipPen || style === 'chip');
  const isLifted = style === 'lifted';
  let yT;
  if (o.aimY !== undefined) yT = o.aimY;
  else if (style === 'driven' || o.underWall) yT = 0.14 + power * 0.18;
  else if (isChip) yT = (match.isFutsal ? 1.18 : 1.52) + power * (match.isFutsal ? 0.38 : 0.44);
  else if (isLifted) yT = (match.isFutsal ? 0.96 : 1.24) + power * (match.isFutsal ? 0.56 : 0.72);
  else if (finesse) yT = 0.46 + power * (match.isFutsal ? 0.96 : 1.40);
  else if (style === 'outside') yT = 0.52 + power * (match.isFutsal ? 0.92 : 1.36);
  else if (style === 'power') yT = 0.42 + power * (match.isFutsal ? 1.02 : 1.50);
  else if (power < 0.32) yT = 0.18 + (power / 0.32) * 0.26;
  else if (power < 0.68) yT = 0.44 + ((power - 0.32) / 0.36) * (match.isFutsal ? 0.66 : 0.86);
  else yT = (match.isFutsal ? 1.10 : 1.30) + ((power - 0.68) / 0.32) * (match.isFutsal ? 0.48 : 0.62);
  if (style === 'driven' || o.underWall) yT = clamp(yT, 0.14, 0.36);
  else yT = clamp(yT, 0.16, safeBar - 0.06);

  const tech = 0.78 + (p.a.tiro / 100) * 0.36;
  let spin = rng.gauss() * 0.06;
  let lift = 0;
  if (o.underWall) {
    speed = Math.max(speed, 22.5 * pen.pow);
    spin = o.curl ?? (-Math.sign(zT || 1) * dir * 0.25 * tech);
    lift = -0.06;
  } else if (finesse) {
    speed *= o.overWall ? 1.04 : 1.06;
    if (!match.isFutsal && !o.overWall) speed = Math.max(speed, 26.8 + power * 3.2);
    spin = o.curl ?? (-Math.sign(zT || 1) * dir * (o.overWall ? 0.72 : 0.56) * tech);
    lift = o.lift ?? (o.overWall ? -0.26 : -0.24);
  } else if (style === 'outside' || style === 'trivela') {
    const curveSide = Math.abs(o.dirz || 0) > 0.25 ? Math.sign(o.dirz) : (zT >= 0 ? 1 : -1);
    spin = o.curl ?? (curveSide * dir * 0.68 * tech);
    speed *= 1.03;
    lift = o.lift ?? (o.overWall ? -0.22 : -0.16);
  } else if (isLifted) {
    // Tiro levantado controlado: parábola media-alta que supera defensas y cae bajo el larguero
    speed *= 0.76;
    spin = o.curl ?? (-Math.sign(zT || 1) * dir * 0.42 * tech);
    lift = o.lift ?? -0.10;
  } else if (style === 'cometDrop') {
    // Tiro con efecto descendente pronunciado: sube con curva limpia y cae en picado hacia la escuadra
    speed *= 1.15;
    spin = o.curl ?? (-Math.sign(zT || 1) * dir * 1.18 * tech);
    lift = -0.52;
    p.stamina = Math.max(0, p.stamina - 0.055);
  } else if (style === 'roarCannon') {
    // Disparo recto ultrasónico de potencia máxima con impacto demoledor
    speed *= 1.38;
    spin *= 0.14;
    lift = -0.18;
    p.stamina = Math.max(0, p.stamina - 0.075);
  } else if (style === 'power') {
    speed *= 1.20;
    spin *= 0.25;
    lift = o.lift ?? (o.overWall ? -0.34 : -0.30); // efecto folha seca: sube tenso y cae en picado
  } else if (style === 'driven') {
    speed *= 1.22;
    spin *= 0.28;
    lift = -0.08;
  } else if (o.curl !== undefined || o.overWall) {
    spin = o.curl ?? (-Math.sign(zT || 1) * dir * 0.82 * tech);
    lift = o.lift ?? (o.overWall ? -0.26 : -0.14);
  }
  if (perfect) speed *= 1.12;
  if (superNova) speed *= 1.14;
  if (isFK || isPen) p.fixed = false;
  let volleyBonusErr = 1;
  if (first && b.y > 0.22) {
    solveVolleyHalfvolleyProArr(
      b.y, b.vy, p.a.tiro || 74, (p.balance ?? 1) * 90, p.a.control || 74,
      Math.abs(angDiff(p.facing, ang)), power, _volOut,
    );
    speed *= _volOut[1];
    lift = Math.min(lift, _volOut[2]);
    volleyBonusErr = clamp(_volOut[3] / 0.14, 0.78, 1.35);
  }
  const isVolleyStrike = first && b.y > 0.38;
  const shotArch = isChip ? 'vaselina_picada' : isLifted ? 'levantado_controlado' : isVolleyStrike ? 'volea_primera' : (finesse || style === 'outside' || style === 'trivela') ? 'colocado_rosca' : 'potente_empeine';
  const shotTech = evaluateKickTechniqueProfile(p, shotArch, { ang, power, first });
  const shotSpinProf = applyStrikeSpinProfile(p, shotArch, spin, power);
  p._kickTech = shotTech;
  if (isChip) {
    speed = match.isFutsal
      ? clamp(o.chipPen ? 8.2 + power * 1.4 : 7.8 + D * 0.32, 8.2, 13.0)
      : clamp(o.chipPen ? 10.6 + power * 2.0 : 9.6 + D * 0.34, 10.0, 17.8);
    lift = shotSpinProf.lift;
    spin = shotSpinProf.spinY;
  } else {
    spin = shotSpinProf.spinY || spin;
    if (isLifted) lift = Math.max(lift, -0.14);
  }
  const cap = p.team.hasCaptainOnPitch() ? 0.94 : 1;
  const shotPress = pressure(match, p);
  const shotComp = evaluatePlayerComposure(match, p, shotPress);
  const shotMusc = getMuscleMemoryImpact(p, match);
  const gkDistFromGoal = gk ? Math.hypot(gk.x - gx, gk.z) : 0;
  const f16Kind = isChip ? 'chip' : style === 'driven' ? 'driven' : (finesse || style === 'outside') ? 'finesse' : 'normal';
  const f16Finish = tuneFIFA16Finishing(p, f16Kind, D, angDiff(p.facing, ang), gkDistFromGoal);
  const ngFinish = evaluateNextGenFinishing(match, p, f16Kind, D, match.gameplayMode);
  const ngStun = (!isChip && !isLifted) ? tuneStunningAction(match, p, 'shot', power, match.gameplayMode) : { isStunning: false, speedMul: 1, spinMul: 1, liftAdd: 0, sigmaMul: 1, windupAdd: 0 };
  speed *= f16Finish.speedMul * ngFinish.speedMul * ngStun.speedMul;
  const maxShotSpin = (finesse || style === 'outside' || style === 'trivela' || style === 'cometDrop')
    ? (match.isFutsal ? 0.58 : 0.76)
    : 0.48;
  spin = clamp(spin * f16Finish.spinMul * ngFinish.spinMul * ngStun.spinMul, -maxShotSpin, maxShotSpin);
  lift = clamp(lift + ngStun.liftAdd, -0.56, isChip ? 0.20 : 0.04);
  if (f16Finish.yCap !== null && style === 'driven') yT = Math.min(yT, f16Finish.yCap);
  if (ngFinish.yCap !== null && style === 'driven') yT = Math.min(yT, ngFinish.yCap);
  const bioShotStab = p.bio && Number.isFinite(p.bio.kickStability) ? clamp(p.bio.kickStability, 0.55, 1) : 1;
  const shotPf = (p.data && p.data.preferredFoot) || 'right';
  const shotRelAng = angDiff(p.facing, ang);
  const shotWrongFoot = !isPen && shotPf !== 'both' && ((shotPf === 'right' && shotRelAng < -0.62) || (shotPf === 'left' && shotRelAng > 0.62));
  const wfShotErr = shotWrongFoot ? 1.18 : 1.0;
  const wetVolleySlip = (p.surface === 'lluvia' && isVolleyStrike) ? 1.12 : 1.0;
  if (shotWrongFoot) speed *= 0.95;
  speed *= 0.95 + 0.05 * bioShotStab;
  if (!isChip) {
    const maxShotSp = match.isFutsal
      ? (style === 'roarCannon' ? 30.5 : style === 'power' ? 28.5 : 26.5)
      : (style === 'roarCannon' ? 41.5 : style === 'power' ? 38.5 : style === 'cometDrop' ? 37.5 : 35.0);
    speed = Math.min(speed, maxShotSp);
  }
  if (p.surface === 'lluvia' && style === 'driven') yT = Math.min(yT, 0.22);
  // Resuelve la elevación DESPUÉS de fijar velocidad, efecto y caída finales para evitar que el balón se eleve de más
  const solvedY = isChip
    ? clamp(Math.min(safeBar - 0.18, yT), 1.08, safeBar - 0.14)
    : clamp(yT, 0.14, finesse && !o.overWall ? safeBar - 0.24 : safeBar - 0.08);
  const sol = solveShot(D, speed, solvedY, spin, b.y, lift);
  let sigma = 0.056 * (1.72 - (1.25 * p.a.tiro) / 100) * (1 + shotPress * 0.34) * pen.err *
    shotComp.errorMul * shotMusc.errorMul * shotTech.sigmaMul * f16Finish.sigmaMul * ngFinish.sigmaMul * ngStun.sigmaMul *
    (1 + (1 - bioShotStab) * 0.45) * wfShotErr * wetVolleySlip *
    nonlinearFatigueErrorMul(p) *
    (1 + Math.max(0, power - 0.84) * 2.4) * p.team.profile.shotError * (first ? 1.24 * volleyBonusErr : 1) * (finesse ? 0.78 : 1) * cap;
  if (perfect) sigma *= 0.44;
  if (superNova) sigma *= 0.62;
  if (isFK) sigma *= 0.68;
  if (isPen) sigma *= 0.42;
  if (o.sigmaMul) sigma *= o.sigmaMul;
  ang += sol.yawFix + rng.gauss() * sigma;
  const maxSafeElev = isChip
    ? (match.isFutsal ? 0.48 : 0.60)
    : o.overWall ? 0.40 : finesse ? (match.isFutsal ? 0.22 : 0.25) : (match.isFutsal ? 0.28 : 0.36);
  const elevJitter = rng.gauss() * sigma * (isChip ? 0.10 : 0.14);
  const elevUpper = Math.min(maxSafeElev, sol.elev + (isChip ? 0.022 : 0.020));
  const elev = clamp(sol.elev + elevJitter, -0.04, elevUpper);
  const q = shotQuality(match, p);
  q.xg = clamp(q.xg + _shotProOut[2], 0.01, 0.96);
  const volley = first && b.y > 0.45;
  const scorpion = first && b.y >= 0.65 && b.y <= 1.44 && Math.abs(angDiff(p.facing, ang)) > 1.78 && p.speed > 2.6 && (p.a.tiro >= 70 || p.a.regate >= 74);
  const bicycle = !scorpion && first && b.y > 0.85 && Math.abs(angDiff(p.facing, ang)) > 1.25;
  const scissor = !scorpion && !bicycle && first && b.y >= 0.58 && b.y <= 1.28 && Math.abs(angDiff(p.facing, ang)) >= 0.72;
  const kind = o.underWall ? 'underwall' : isChip ? 'chip' : scorpion ? 'scorpion' : bicycle ? 'bicycle' : scissor ? 'scissor' : volley ? 'volley' : shotKind(power, finesse, style);
  const kickAnim = o.underWall ? 1 : scorpion ? -2 : bicycle ? 4 : scissor ? 7 : (b.y > 0.78 && first) ? 4 : isChip ? 2 : (style === 'outside' || style === 'trivela') ? 6 : (finesse || o.overWall) ? 3 : (style === 'power' || power >= 0.82) ? 5 : 1;
  const kickVar = (scorpion || bicycle) ? 1 : 0;
  const wind = isFK ? 0.19 : isPen ? 0.14 : Math.max(first ? 0.05 : 0.09, shotTech.windupSec);
  const total = isFK ? 0.42 : isPen ? 0.46 : (kickAnim === 4 || kickAnim === 7 || scorpion ? 0.42 : Math.max(0.32, shotTech.totalSec));
  const bootSurface = o.underWall ? 'inside' : (style === 'outside' || style === 'trivela') ? 'outside' : finesse ? 'inside' : 'instep';
  const contact = computeFootBallContact(p, b, ang, speed, elev, {
    surface: bootSurface, power, spinSign: Math.sign(spin || 0),
  });
  // En folha seca / power puro mantenemos bajo spin para habilitar la inestabilidad aerodinámica
  const isKnuckle = style === 'power' && power >= 0.86;
  const wxOut = isKnuckle ? contact.wx * 0.15 : contact.wx;
  const wzOut = isKnuckle ? contact.wz * 0.15 : contact.wz;
  const wyOut = isKnuckle ? spin * 4 : spin * 14;
  const outsideBox = (b.x * dir) < (HL - BOX_D) || Math.abs(b.z) > BOX_HW;
  const altKm = match.ball.altitudeKm || 0;
  const altSpeedMul = altKm >= 1.8 ? 1 + Math.min(0.11, (altKm - 1.5) * 0.038) : 1;
  startKick(p, kickAnim, wind, total, ang, () => {
    const tq = p.pending ? p.pending.timedQuality : null;
    const tSpeed = (tq === 'green' ? 1.14 : tq === 'yellow' ? 1.03 : tq === 'red' ? 0.82 : 1) * altSpeedMul;
    const tSpin = tq === 'green' ? spin * 1.24 : spin;
    const tErr = tq === 'green' ? 0.45 : tq === 'red' ? 1.65 : 1;
    const fxAng = tErr === 1 ? ang : (ang + rng.gauss() * 0.035 * (tErr - 1));
    // Escala todo el vector proporcionalmente para no deformar el ángulo de salida ni elevar de más
    const effCh = Math.cos(elev) * speed * tSpeed;
    const effVy = Math.sin(elev) * speed * tSpeed;
    const ok = release(match, p, Math.cos(fxAng) * effCh, effVy, Math.sin(fxAng) * effCh, tSpin, lift, {
      type: 'shot',
      knuckle: isKnuckle,
      wx: wxOut, wy: wyOut * (tq === 'green' ? 1.20 : 1), wz: wzOut,
      shot: {
        team: p.team, shooter: p, xg: q.xg, dist: q.d, kind,
        specialStyle: (style === 'cometDrop' || style === 'roarCannon') ? style : null,
        perfect: perfect || tq === 'green', timedGrade: tq,
        superNova: superNova || style === 'roarCannon' || (tq === 'green' && (p.onFire > 0 || legendMul > 1)),
        outsideBox, time: match.clock, driven: style === 'driven', chip: isChip, stunning: ngStun.isStunning,
        isPen: !!isPen, isFK: !!isFK, fromSetPiece: match.setPiece ? match.setPiece.type : null,
      },
    });
    if (ok) {
      const f16Stats = ensureFIFA16Stats(match);
      if (isChip) f16Stats.chipShots++;
      if (f16Finish.clinical) f16Stats.clinicalFinishes++;
    }
    if (ok && (style === 'cometDrop' || style === 'roarCannon')) {
      match.emit('specialShot', {
        player: p, team: p.team, style,
        label: SHOT_NAMES[style],
        speedKmh: Math.round(speed * tSpeed * 3.6),
        x: p.x, y: Math.max(0.75, b.y), z: p.z,
      });
    } else if (ok && (superNova || (tq === 'green' && speed * tSpeed > 26))) {
      match.emit('superNova', { player: p, team: p.team, speedKmh: Math.round(speed * tSpeed * 3.6) });
    }
  }, kickVar, { isShot: true });
  return true;
}

/** Golpeo potente: trayectoria tensa con efecto descendente (folha seca). */
export function powerShot(match, p, o = {}) {
  return shoot(match, p, { ...o, style: 'power', power: clamp(o.power ?? 0.86, 0.76, 1) });
}

/** Tiro de exterior / trivela: curva lateral pronunciada con el empeine exterior. */
export function outsideShot(match, p, o = {}) {
  return shoot(match, p, { ...o, style: 'outside', power: clamp(o.power ?? 0.62, 0.36, 0.94) });
}

/** Tiro Cometa Descendente (genérico): parábola veloz con efecto en picado fulminante. */
export function cometShot(match, p, o = {}) {
  return shoot(match, p, {
    ...o,
    style: 'cometDrop',
    aimY: o.aimY ?? 1.88,
    power: clamp(o.power ?? 0.84, 0.68, 1),
  });
}

/** Cañón del Rugido (genérico): misil recto ultrapotente que estremece el arco. */
export function roarShot(match, p, o = {}) {
  return shoot(match, p, {
    ...o,
    style: 'roarCannon',
    aimY: o.aimY ?? 1.05,
    power: clamp(o.power ?? 0.96, 0.86, 1),
  });
}

/** Tiro levantado / bombeado controlado: supera defensas y cae bajo el larguero. */
export function liftedShot(match, p, o = {}) {
  return shoot(match, p, { ...o, style: 'lifted', power: clamp(o.power ?? 0.56, 0.30, 0.92) });
}

/** Vaselina / picarla: parábola suave con backspin para superar al portero sin pasarse del larguero. */
export function chip(match, p, o = {}) {
  const pow = clamp(o.power ?? 0.48, 0.22, 0.85);
  return shoot(match, p, { ...o, power: pow, chip: true, style: 'chip' });
}

/** Despeje: lejos y arriba, hacia la banda o hacia delante (C++20 #45). */
export function clearBall(match, p, o = {}) {
  if (!canPlayBall(match, p)) return false;
  const b = match.ball, rng = match.rng;
  const dir = p.team.dir;
  const opp = p.team.opponent.players;
  const n = Math.min(opp.length, 12);
  for (let i = 0; i < n; i++) {
    _oppBuf2[i * 2] = opp[i].x;
    _oppBuf2[i * 2 + 1] = opp[i].z;
  }
  solveClearanceSafetyProArr(p.x, p.z, -HL * dir, dir, _oppBuf2, n, p.a.fuerza || 74, _clrOut);
  let dx = o.dirx || 0, dz = o.dirz || 0;
  let speed = 23 + rng.next() * 5;
  let elev = 0.62 + rng.gauss() * 0.06;
  if (!dx && !dz) {
    dx = _clrOut[0] - p.x;
    dz = _clrOut[1] - p.z;
    speed = clamp(_clrOut[3] || 25, 20, 31);
    elev = clamp((_clrOut[2] || 6) / 14, 0.42, 0.74);
  }
  // Nunca hacia la propia portería si está cerca.
  if (dx * dir < 0.15 && b.x * dir < -HL + 30) dx = dir * 0.4;
  const clrErr = evaluateHumanError(match, p, 'clear', pressure(match, p));
  speed *= clrErr.speedMul;
  let ang = Math.atan2(dz, dx) + rng.gauss() * 0.11 + clrErr.angleJitter;
  const first = b.owner !== p;
  const onOwnLine = b.x * dir < -HL + 1.8 && Math.abs(b.z) < PITCH.GOAL_HW + 0.55 && b.lastKicker && b.lastKicker.team !== p.team;
  startKick(p, 2, first ? 0.05 : 0.1, 0.34, ang, () => {
    if (release(match, p, Math.cos(ang) * Math.cos(elev) * speed, Math.sin(elev) * speed, Math.sin(ang) * Math.cos(elev) * speed, 0, 0.1, { type: 'clear' }) && onOwnLine) {
      match.emit('goalLineSave', { player: p, team: p.team, gk: false });
    }
  });
  return true;
}

/** Cabezazo. mode: 'shot' | 'pass' | 'clear'. Se ejecuta en el momento del contacto (C++20 #36). */
export function header(match, p, mode, opts = {}) {
  const b = match.ball, rng = match.rng;
  const dir = p.team.dir, gx = HL * dir;
  const pow = clamp(opts.power ?? 0.5, 0, 1);
  const tq = clamp(opts.timingQuality ?? 0.9, 0.55, 1.05);
  const diving = p.state === 'jump' && p.aux === 2;
  const hasDir = Math.hypot(opts.dirx || 0, opts.dirz || 0) > 0.15;
  let vx, vy, vz, target = null, meta, headSpin = 0;
  if (mode === 'shot') {
    const gk = p.team.opponent.gk;
    const zT = Math.abs(opts.dirz || 0) > 0.15
      ? clamp((opts.dirz || 0) * 3.1, -3.15, 3.15)
      : (gk && gk.z > 0 ? -1 : 1) * (1.2 + rng.next() * 1.65);
    const D = Math.hypot(gx - b.x, zT - b.z);
    const ndOpp = nearestOpponentDist(p.team, p.x, p.z);
    const contested = ndOpp < 1.3;
    const contestPress = clamp(1 - ndOpp / 2.2, 0, 1);
    const baseAng = Math.atan2(zT - b.z, gx - b.x);
    const headBase = 1.78 * ((p.data && p.data.height) ? p.data.height : 1) + (p.y || 0);
    const impactRelY = clamp(b.y - headBase, -0.45, 0.45);
    const jumpBoost = diving ? 1.18 : p.state === 'jump' ? 1.10 : 0.94;
    solveHeaderRedirectProArr(
      p.a.tiro || 72, tq, b.vx, b.vy, b.vz,
      baseAng, pow, contestPress, p.a.fuerza || 74, _headOut,
      impactRelY, jumpBoost,
    );
    const speed = (11.2 + p.a.fisico * 0.065 + pow * 2.8) * jumpBoost * (contested ? 0.91 : 1) * (0.82 + 0.18 * tq) * (match.isFutsal ? 0.84 : 1);
    const targetY = match.isFutsal ? 0.22 : (pow > 0.52 ? 0.16 : 0.72); // cabezazo picado al suelo/césped
    const sol = solveShot(D, speed, targetY, 0, b.y);
    const sigma = 0.065 * (1.55 - p.a.tiro / 180 - p.a.fisico / 260) * p.team.profile.shotError * (contested ? 1.4 : 1) * (1.45 - 0.45 * tq);
    const ang = baseAng + rng.gauss() * sigma;
    const elev = match.isFutsal ? Math.min(0.06, sol.elev + rng.gauss() * sigma * 0.45) : (sol.elev + rng.gauss() * sigma * 0.45);
    vx = lerp(Math.cos(ang) * Math.cos(elev) * speed, _headOut[0], 0.50);
    vy = clamp(lerp(Math.sin(elev) * speed, _headOut[1], 0.55), -3.8, 1.85);
    vz = lerp(Math.sin(ang) * Math.cos(elev) * speed, _headOut[2], 0.50);
    headSpin = _headOut[3];
    p.facing = Math.atan2(vz, vx);
    const q = shotQuality(match, p);
    meta = { type: 'shot', header: true, shot: { team: p.team, shooter: p, xg: q.xg * 0.65, dist: q.d, kind: 'header', time: match.clock } };
  } else if (mode === 'pass') {
    const dx = hasDir ? opts.dirx : (opts.exactDir ? Math.cos(p.facing) : dir);
    const dz = hasDir ? opts.dirz : (opts.exactDir ? Math.sin(p.facing) : 0);
    const cone = opts.manual ? 0.72 : (hasDir ? 0.92 : 1.25);
    target = findPassTarget(match, p, dx, dz, pow, { min: 2.0, max: 22, maxAng: cone, preferClosest: true });
    let ang, sp = (9.5 + pow * 3.4) * (0.86 + 0.14 * tq);
    if (target) {
      ang = Math.atan2(target.z - b.z, target.x - b.x);
      sp = clamp(Math.hypot(target.x - b.x, target.z - b.z) * 0.88 + 3.0, 7, 15.5);
    } else if (opts.manual || hasDir || opts.exactDir) {
      ang = Math.atan2(dz, dx);
    } else {
      ang = Math.atan2(p.dirZ * 0.4, dir);
    }
    ang += rng.gauss() * ((opts.manual ? 0.025 : opts.exactDir ? 0.042 : 0.062) / tq);
    vx = Math.cos(ang) * sp; vz = Math.sin(ang) * sp; vy = 1.15;
    p.facing = ang;
    meta = { type: 'header', target };
  } else {
    let ang;
    if (opts.manual && hasDir) {
      ang = Math.atan2(opts.dirz, opts.dirx) + rng.gauss() * (0.025 / tq);
    } else if (hasDir) {
      ang = Math.atan2(opts.dirz, opts.dirx);
      if (p.u < -HL + 10 && Math.cos(ang) * dir < -0.55) {
        const wing = Math.abs(opts.dirz) > 0.2 ? Math.sign(opts.dirz) : (p.z >= 0 ? 1 : -1);
        ang = Math.atan2(wing * 0.92, dir * 0.35);
      }
      ang += rng.gauss() * (0.055 / tq);
    } else {
      const sideSign = Math.abs(b.z) > 2 ? Math.sign(b.z) : (p.z >= 0 ? 1 : -1);
      ang = Math.atan2(sideSign * 0.62, dir) + rng.gauss() * 0.085;
    }
    const sp = (12.8 + p.a.fisico * 0.055) * (0.85 + 0.15 * tq);
    vx = Math.cos(ang) * sp * 0.84; vz = Math.sin(ang) * sp * 0.84; vy = sp * 0.48;
    p.facing = ang;
    meta = { type: 'clear', header: true };
  }
  if (meta.type === 'shot') vy = clamp(vy, -3.8, match.isFutsal ? 2.2 : 3.2);
  else if (meta.type === 'header') vy = clamp(vy, -1.5, 2.8);
  const hSp = Math.hypot(vx, vy, vz);
  const hContact = computeFootBallContact(p, b, p.facing, hSp, Math.atan2(vy, Math.hypot(vx, vz)), {
    surface: 'header', power: pow, spinSign: 0,
  });
  b.owner = null;
  b.held = false;
  b.vx = vx; b.vy = vy; b.vz = vz;
  b.spinY = 0; b.lift = meta.type === 'shot' ? Math.min(headSpin, 0) : meta.type === 'header' ? 0 : headSpin;
  b.wx = hContact.wx; b.wy = 0; b.wz = hContact.wz;
  b.lastKicker = p; b.lastTouch = p;
  b.kickTime = match.clock;
  b.kickType = meta.type;
  b.passTarget = target;
  b.shot = meta.shot || null;
  b.kickId++;
  b.predTick = -1;
  p.cooldownControl = 0.4;
  match.rules.onKick(p, meta);
  match.emit('kick', { player: p, type: 'header', speed: hSp, header: true });
}

/** Saque de banda con las manos. */
export function throwIn(match, p, o = {}) {
  const b = match.ball;
  if (b.owner !== p) return false;
  const long = !!o.long;
  const hasDir = !!(o.dirx || o.dirz);
  const t = o.target || findPassTarget(match, p, o.dirx || 0, o.dirz || 0, 0.3, { min: 2.5, max: long ? 30 : 20, pref: long ? 24 : undefined, maxAng: hasDir ? 1.05 : 1.7, preferClosest: !long });
  let v;
  if (t) {
    v = aimVelocity(b.x, b.z, t.x + t.vx * 0.3, t.z + t.vz * 0.3, long ? 0.5 : 0.36, 0, 0, 2.0, 0.4);
  } else {
    const ang = o.dirx || o.dirz ? Math.atan2(o.dirz, o.dirx) : p.facing;
    v = { vx: Math.cos(ang) * 10, vy: 4.5, vz: Math.sin(ang) * 10, yaw: ang };
  }
  p.facing = v.yaw;
  p.setState('throw', 0.5, 0);
  p.kickAngle = v.yaw;
  p.pending = {
    at: 0.24,
    fn: () => {
      release(match, p, v.vx, v.vy, v.vz, 0, 0, { type: 'throw', target: t });
    },
  };
  return true;
}

/** Saque rápido del portero con la mano hacia un compañero desmarcado (largo por arriba o bowling raso). */
export function gkThrow(match, p, o = {}) {
  const b = match.ball;
  if (b.owner !== p) return false;
  const pow = o.power ?? 0.4;
  const hasDir = !!(o.dirx || o.dirz);
  const t = o.target || findPassTarget(match, p, o.dirx || p.team.dir, o.dirz || 0, pow, { min: 5, max: 38, pref: pow > 0.6 ? 12 + pow * 20 : undefined, maxAng: hasDir ? 1.05 : 1.85, preferClosest: pow <= 0.6 });
  const distT = t ? Math.hypot(t.x - b.x, t.z - b.z) : 25;
  const bowling = !!t && distT < 22 && pow < 0.54;
  let v;
  if (t) {
    if (bowling) {
      const lead = clamp(distT / 20, 0.12, 0.48);
      const tx = clamp(t.x + t.vx * lead, -HL + 1.5, HL - 1.5);
      const tz = clamp(t.z + t.vz * lead, -HW + 1.5, HW - 1.5);
      const yaw = Math.atan2(tz - b.z, tx - b.x);
      const sp = clamp(rollSpeedFor(Math.hypot(tx - b.x, tz - b.z), 4.2), 7.5, 16.5);
      v = { vx: Math.cos(yaw) * sp, vy: 0.25, vz: Math.sin(yaw) * sp, yaw };
    } else {
      const lead = clamp(distT / 24, 0.15, 0.65);
      v = aimVelocity(b.x, b.z, t.x + t.vx * lead, t.z + t.vz * lead, pow > 0.55 ? 0.32 : 0.18, 0, 0, 1.45, 0.35);
    }
  } else {
    const ang = (o.dirx || o.dirz) ? Math.atan2(o.dirz, o.dirx) : (p.team.dir > 0 ? 0 : Math.PI);
    const sp = 14 + pow * 10;
    v = { vx: Math.cos(ang) * sp, vy: 2.4 + pow * 2.2, vz: Math.sin(ang) * sp, yaw: ang };
  }
  const javelin = !bowling && distT >= 16 && pow >= 0.45;
  p.facing = v.yaw;
  p.setState('throw', bowling ? 0.44 : javelin ? 0.40 : 0.42, bowling ? 1 : javelin ? 2 : 0);
  p.kickAngle = v.yaw;
  p.pending = {
    at: bowling ? 0.22 : javelin ? 0.20 : 0.19,
    fn: () => {
      if (bowling) b.y = 0.22;
      if (release(match, p, v.vx, v.vy, v.vz, 0, 0, { type: 'pass', target: t })) p.team.stats.passes++;
    },
  };
  return true;
}

/** Saque de volea / despeje largo tenso del portero (drop kick estilo FIFA/PES). */
export function dropKick(match, p, o = {}) {
  const b = match.ball;
  if (b.owner !== p) return false;
  const pow = o.power ?? 0.7;
  const t = o.target || findPassTarget(match, p, o.dirx || p.team.dir, o.dirz || 0, pow, { min: 22, max: 66, pref: 38 + pow * 20, maxAng: 1.8 });
  let v;
  if (t) {
    v = aimVelocity(b.x, b.z, clamp(t.x + t.vx * 1.1, -HL + 3, HL - 3), clamp(t.z + t.vz * 1.1, -HW + 3, HW - 3), 0.38, 0, 0.14, 0.9, 1.3);
  } else {
    const ang = (o.dirx || o.dirz) ? Math.atan2(o.dirz, o.dirx) : (p.team.dir > 0 ? 0 : Math.PI);
    const sp = 23 + pow * 6;
    v = { vx: Math.cos(ang) * sp * 0.9, vy: sp * 0.42, vz: Math.sin(ang) * sp * 0.9, yaw: ang };
  }
  b.held = false;
  if (p.state === 'hold') p.setState('free');
  b.y = 0.65;
  b.x = p.x + Math.cos(v.yaw) * 0.5; b.z = p.z + Math.sin(v.yaw) * 0.5;
  startKick(p, 4, 0.14, 0.38, v.yaw, () => {
    if (release(match, p, v.vx, v.vy, v.vz, 0, 0.14, { type: 'lob', target: t })) p.team.stats.passes++;
  });
  return true;
}

// ---------------------------------------------------------------------------
// Regate y protección
// ---------------------------------------------------------------------------

function stunCloseDefenders(match, p, radius, stunDur, forcePush = 0.5) {
  const quality = p.a.regate / 100;
  for (const o of p.team.opponent.players) {
    if (o.isGK || o.state !== 'free') continue;
    const dx = o.x - p.x, dz = o.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < radius && d > 1e-4) {
      const resist = clamp((o.a.defensa / 100) * 0.55 - quality * 0.3, 0.1, 0.65);
      if (match.rng.next() > resist) {
        o.setState('stun', stunDur, 0);
        o.vx += (dx / d) * forcePush;
        o.vz += (dz / d) * forcePush;
      }
    }
  }
}

/** Recorte: cambio brusco de dirección que descoloca al defensor. */
export function feint(match, p, dirx, dirz) {
  if (match.ball.owner !== p || p.state !== 'free' || p.cooldownFeint > 0) return false;
  if (!dirx && !dirz) { dirx = p.dirX; dirz = p.dirZ; }
  const l = Math.hypot(dirx, dirz) || 1;
  const ang = Math.atan2(dirz, dirx);
  const side = Math.sign(angDiff(p.facing, ang) || 1);
  const sp = Math.min(p.topSpeed() * 1.05, p.speed * 0.58 + 3.4 + p.a.regate * 0.026);
  p.vx = (dirx / l) * sp;
  p.vz = (dirz / l) * sp;
  p.facing = ang;
  p.feintDur = 0.48;
  p.feintT = 0.48;
  p.feintSide = side;
  p.feintKind = 'cut';
  p.cooldownFeint = Math.max(0.68, 1.15 - p.a.regate * 0.003);
  p.aux = 1;
  stunCloseDefenders(match, p, 1.9, 0.28, 0.4);
  match.emit('feint', { player: p, kind: 'cut' });
  return true;
}

/** Amago de tiro: cancela la carga de disparo/centro y corta en seco descolocando al rival. */
export function fakeShot(match, p, dirx, dirz) {
  if (match.ball.owner !== p || p.state !== 'free' || p.cooldownFeint > 0) return false;
  const hasDir = dirx || dirz;
  const ang = hasDir ? Math.atan2(dirz, dirx) : p.facing + (p.data.number % 2 === 0 ? 0.85 : -0.85);
  const side = Math.sign(angDiff(p.facing, ang) || 1);
  const sp = Math.min(p.topSpeed() * 1.08, Math.max(4.4, p.speed * 0.65 + 3.6));
  p.vx = Math.cos(ang) * sp;
  p.vz = Math.sin(ang) * sp;
  p.facing = ang;
  p.feintDur = 0.54;
  p.feintT = 0.54;
  p.feintSide = side;
  p.feintKind = 'fakeshot';
  p.cooldownFeint = Math.max(0.75, 1.2 - p.a.regate * 0.003);
  p.aux = 1;
  stunCloseDefenders(match, p, 2.35, 0.38, 0.7);
  match.emit('feint', { player: p, kind: 'fakeshot' });
  return true;
}

/** Autopase largo en carrera (knock-on) con posibilidad de auto-caño al rival frontal. */
export function knockOn(match, p, dirx, dirz) {
  if (match.ball.owner !== p || p.state !== 'free' || p.knockOnT > 0 || p.stamina < 0.1) return false;
  const ang = (dirx || dirz) ? Math.atan2(dirz, dirx) : p.facing;
  const fx = Math.cos(ang), fz = Math.sin(ang);
  let bridged = false;
  for (const o of p.team.opponent.players) {
    if (o.isGK || o.state !== 'free') continue;
    const rx = o.x - p.x, rz = o.z - p.z;
    const along = rx * fx + rz * fz;
    const perp = Math.abs(rx * fz - rz * fx);
    if (along > 0.45 && along < 2.4 && perp < 0.75 && p.a.regate >= 76 && match.rng.chance(0.52)) {
      o.cooldownControl = 0.42;
      o.setState('stun', 0.38, 0);
      match.emit('nutmeg', { victim: o, passer: p });
      bridged = true;
      break;
    }
  }
  const sp = Math.min(p.topSpeed() * 1.1, Math.max(6.2, p.speed * (bridged ? 1.18 : 1.14)));
  p.vx = fx * sp;
  p.vz = fz * sp;
  p.facing = ang;
  p.knockOnT = bridged ? 0.46 : 0.38;
  p.stamina = Math.max(0, p.stamina - 0.022);
  match.emit('feint', { player: p, kind: bridged ? 'bridge' : 'knockon' });
  return true;
}

/** Habilidad contextual de fútbol sala (40 regates de salón: Suela, Elásticos, Giros de Pívot, Croquetas, Tijeras, Caños, Lambrettas y Fantasía). */
export function skillMove(match, p, dirx, dirz, opts = {}) {
  if (match.ball.owner !== p || p.state !== 'free' || p.cooldownFeint > 0) return false;
  const hasDir = Math.hypot(dirx, dirz) > 0.1;
  const mv = hasDir ? Math.atan2(dirz, dirx) : p.facing;
  const relAng = angDiff(p.facing, mv);
  let nearest = null, nd = 3.6;
  for (const o of p.team.opponent.players) {
    const d = Math.hypot(o.x - p.x, o.z - p.z);
    if (d < nd) { nd = d; nearest = o; }
  }
  const side = nearest ? Math.sign(Math.sin(mv - Math.atan2(nearest.z - p.z, nearest.x - p.x)) || 1) : (Math.sign(relAng) || 1);
  const quality = clamp((p.a.regate * 0.65 + p.a.control * 0.35) / 100, 0.25, 1);

  const futsal = !!match.isFutsal;
  const F = futsal ? FUTSAL_PITCH : PITCH;
  const toGoalAng = Math.atan2(-p.z, F.HL * p.team.dir - p.x);
  const backToGoal = Math.abs(angDiff(p.facing, toGoalAng)) > 1.75;
  const cycle = p._skillCycle || 0;
  const skill = pickFutsalSkill(p, {
    relAng, hasDir, nd, speed: p.speed, mod: opts.mod || '', cycle, defender: nearest, backToGoal,
  });
  p._skillCycle = (cycle + 1) % 64;
  const matchup = evaluateFutsalSkillMatchup(skill, nearest, match.clock || 0);

  evalSkillMoveOutcomeArr(
    skill.aux || 1,
    p.a.regate || 75, p.a.aceleracion || 75,
    nearest ? (nearest.a.defensa || 72) : 65,
    nearest ? nearest.vx : 0, nearest ? nearest.vz : 0,
    p.x, p.z, nearest ? nearest.x : p.x + Math.cos(mv) * 4, nearest ? nearest.z : p.z + Math.sin(mv) * 4,
    clamp(1 - Math.max(0, nd - 0.8) / 2.6, 0.2, 1),
    _skillOut,
  );
  const starPenalty = Math.max(0, (skill.stars - 3) * (futsal ? 0.012 : 0.035));
  const difficulty = nearest ? clamp((_skillOut[3] + starPenalty + matchup.readPenalty) * (futsal ? 0.46 : 0.9), 0.02, futsal ? 0.42 : 0.65) : 0;
  if (difficulty > 0 && match.rng.next() < difficulty * (1.02 - quality * (futsal ? 0.56 : 0.42))) {
    if (nearest) recordDefenderFeintMemory(nearest, skill.cat, false);
    p.stamina = Math.max(0, p.stamina - (futsal ? 0.012 : 0.028));
    p.cooldownControl = futsal ? 0.22 : 0.38;
    p.setState('stun', futsal ? 0.16 : 0.26, 0);
    match.emit('feint', {
      player: p, kind: 'failed',
      label: matchup.adapted ? '¡Regate leído!' : 'Fallo de regate',
      cat: skill.cat, counterTag: matchup.counterTag, fromUser: !!opts.fromUser,
    });
    return false;
  }

  let angle = mv;
  if (skill.cat === 'elastico' || skill.cat === 'croqueta' || skill.cat === 'bicicleta') {
    angle = (skill.cat === 'croqueta' ? p.facing : mv) + side * (skill.turnBias || 0);
  } else if (skill.cat === 'suela' && !hasDir) {
    angle = p.facing + side * (skill.turnBias || 0.65);
  } else if (skill.cat === 'giro' && !hasDir) {
    angle = p.facing + side * (skill.turnBias || Math.PI * 0.75);
  }

  // Intento real de caño (panna) ajustado por la postura y memoria del defensor
  let pannaHit = false;
  if ((skill.panna || (futsal && nd < 1.95 && match.rng.chance(0.28))) && nearest && !nearest.isGK && nearest.state === 'free' && nd < 2.35) {
    const fx = Math.cos(angle), fz = Math.sin(angle);
    const along = (nearest.x - p.x) * fx + (nearest.z - p.z) * fz;
    const perp = Math.abs((nearest.x - p.x) * fz - (nearest.z - p.z) * fx);
    const pannaChance = clamp(Math.max((futsal ? 0.56 : 0.42) + (p.a.regate - nearest.a.defensa) * 0.014, _skillOut[1]) + matchup.pannaBonus, 0.24, 0.94);
    if (along > 0.3 && along < 2.25 && perp < (futsal ? 0.95 : 0.85) && match.rng.next() < pannaChance) {
      nearest.cooldownControl = futsal ? 0.56 : 0.48;
      nearest.setState('stun', Math.max(futsal ? 0.54 : 0.44, _skillOut[0] * matchup.stunMul), 0);
      match.emit('nutmeg', { victim: nearest, passer: p, skill: skill.id });
      pannaHit = true;
    }
  }
  if (nearest) recordDefenderFeintMemory(nearest, skill.cat, true);

  const burst = (skill.burst || 4.6) * (0.9 + quality * 0.18) * (pannaHit ? 1.12 : 1) * (futsal ? 1.1 : 1) * clamp(_skillOut[2], 0.94, 1.15);
  p.vx = Math.cos(angle) * Math.min(p.topSpeed() * (futsal ? 1.18 : 1.1), p.speed * 0.35 + burst);
  p.vz = Math.sin(angle) * Math.min(p.topSpeed() * (futsal ? 1.18 : 1.1), p.speed * 0.35 + burst);
  p.facing = skill.cat === 'giro' && hasDir ? mv : angle;
  p.feintDur = futsal ? Math.max(0.24, skill.dur * 0.78) : skill.dur;
  p.feintT = p.feintDur;
  p.feintSide = side;
  p.feintKind = skill.id;
  p.skillVar = skill.sub || 0;
  p.cooldownFeint = futsal
    ? Math.max(0.24, 0.44 - p.a.regate * 0.002)
    : Math.max(0.72, 1.32 - p.a.regate * 0.0042);
  p.stamina = Math.max(0, p.stamina - (futsal ? 0.012 : 0.03));
  p.aux = skill.aux;
  stunCloseDefenders(match, p, skill.stunR || (futsal ? 2.55 : 2.25), Math.max(skill.stunT || 0.36, _skillOut[0] * 0.72) * (futsal ? 1.14 : 1) * matchup.stunMul, futsal ? 0.68 : 0.56);
  const tagSuffix = pannaHit ? ' · ¡CAÑO!' : matchup.counterTag === 'perfect' ? ' · ¡LECTURA!' : '';
  match.emit('feint', {
    player: p,
    kind: skill.id,
    label: `${skill.name}${tagSuffix}`,
    cat: skill.cat,
    counterTag: matchup.counterTag,
    fx: skill.fx || '',
    aerial: !!skill.aerial && !futsal,
    futsal,
    fromUser: !!opts.fromUser,
  });
  return true;
}

// ---------------------------------------------------------------------------
// Defensa
// ---------------------------------------------------------------------------

export function startTackle(match, p, slide, dirx = 0, dirz = 0, opts = {}) {
  if (p.state !== 'free' || p.cooldownTackle > 0) return false;
  if (slide && p.stamina < 0.16) return false;
  const b = match.ball;
  const prevFacing = p.facing;
  let ang = prevFacing;
  const d = Math.hypot(b.x - p.x, b.z - p.z);
  if (d < (slide ? 6.5 : 4.2)) {
    const k = slide ? 0.24 : 0.12;
    ang = Math.atan2(b.z + b.vz * k - p.z, b.x + b.vx * k - p.x);
  } else if (dirx || dirz) ang = Math.atan2(dirz, dirx);
  const relAng = Math.abs(angDiff(prevFacing, ang));
  const c = b.owner;
  const shotBlock = !!opts.shotBlock || (!!c && c.team !== p.team && c.state === 'kick' && d < 2.5);
  const shoulder = !slide && !shotBlock && (!!opts.shoulder || (relAng > 0.45 && d < 2.4 && p.speed > 3.0));
  const hook = !slide && !shotBlock && !shoulder && relAng > 0.55 && relAng < 2.1 && d < 2.7;
  p.tackleDir = ang;
  p.facing = ang;
  p.tackleQuality = clamp(0.76 + p.a.defensa * 0.002 + (shoulder ? p.a.fuerza * 0.0018 : hook ? p.a.defensa * 0.0012 : p.a.control * 0.001) - p.fatigue * 0.16, 0.58, 1.1);
  p.tackleSlide = slide;
  p.stamina = Math.max(0, p.stamina - (slide ? 0.048 : 0.015));
  p.tackleResolved = false;
  const tackleAux = slide
    ? (shotBlock ? 2 : (d > 2.6 || relAng > 0.78 ? 1 : 0))
    : (shotBlock ? 4 : shoulder ? 1 : hook ? 3 : d > 1.9 ? 2 : 0);
  p.setState(slide ? 'slide' : 'tackle', slide ? (shotBlock ? 0.52 : 0.68) : (shotBlock ? 0.3 : 0.35), tackleAux);
  p.cooldownTackle = slide ? 1.08 : (shotBlock ? 0.45 : 0.58);
  match.emit('tackleStart', { player: p, slide, shoulder, hook, shotBlock });
  return true;
}

/** Resuelve una entrada en curso. Se llama cada tick durante su ventana activa. */
export function resolveTackle(match, p) {
  const b = match.ball, rng = match.rng;
  const slide = p.state === 'slide';
  const shotBlock = (slide && p.aux === 2) || (!slide && p.aux === 4);
  const hook = !slide && p.aux === 3;
  const c = b.owner;
  if (c && c.team === p.team) return;
  if (b.y > 0.92) return;
  if (c && b.held) return;
  const toBallX = b.x - p.x, toBallZ = b.z - p.z;
  const toBall = Math.hypot(toBallX, toBallZ) || 1;
  const approach = (Math.cos(p.tackleDir) * toBallX + Math.sin(p.tackleDir) * toBallZ) / toBall;
  const reach = (slide ? 1.48 : 1.14) * (shotBlock ? 1.22 : hook ? 1.08 : 1) * (approach < 0.25 ? 0.74 : approach > 0.78 ? 1.06 : 0.92);
  const fx = p.x + Math.cos(p.tackleDir) * 0.55, fz = p.z + Math.sin(p.tackleDir) * 0.55;
  if (Math.hypot(fx - b.x, fz - b.z) > reach) {
    if (slide && !shotBlock) {
      for (const o of p.team.opponent.players) {
        if (o.isGK || o.state === 'down' || o.state === 'jump') continue;
        if (Math.hypot(o.x - p.x, o.z - p.z) < 0.75 && p.speed > 3) {
          p.tackleResolved = true;
          if ((o.feintT > 0.14 || o.agile) && rng.chance(0.35 + o.a.regate * 0.004)) {
            o.jumpH = 0.36;
            o.setState('jump', 0.36, 5); // salta limpiamente la barrida manteniendo impulso
            return;
          }
          if (rng.chance(0.75)) match.rules.foul(p, o, { slide: true, behind: false, late: true, relativeSpeed: p.speed, noBall: true });
          return;
        }
      }
    }
    return;
  }
  p.tackleResolved = true;
  if (!c) {
    const sp = slide ? 7.6 : 4.6;
    b.vx = Math.cos(p.tackleDir) * sp + rng.gauss();
    b.vz = Math.sin(p.tackleDir) * sp + rng.gauss();
    b.vy = slide ? 1.5 : 0;
    b.lastTouch = p;
    b.kickType = 'tackle';
    b.passTarget = null;
    b.offside = null;
    b.predTick = -1;
    p.cooldownControl = 0.25;
    match.emit('tackle', { player: p, clean: true, slide, shotBlock });
    return;
  }
  // Si el atacante ejecuta un regate o conducción ágil ante una barrida, puede saltarla manteniendo el balón
  if (slide && (c.feintT > 0.12 || c.agile) && rng.chance(0.3 + (c.a.regate / 100) * 0.36)) {
    c.jumpH = 0.38;
    c.vx *= 1.08;
    c.vz *= 1.08;
    c.setState('jump', 0.38, 5);
    p.setState('down', 0.5, 1, p.aux);
    match.emit('tackle', { player: p, victim: c, clean: false, slide });
    return;
  }
  const prof = p.team.profile;
  const tx = (p.x - c.x), tz = (p.z - c.z);
  const tl = Math.hypot(tx, tz) || 1;
  const behind = (c.dirX * tx + c.dirZ * tz) / tl < -0.45;
  const ballGap = Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(p.x - c.x, p.z - c.z);
  const ballFirst = ballGap < -0.12;
  const relativeSpeed = Math.max(0, (c.vx - p.vx) * Math.cos(p.tackleDir) + (c.vz - p.vz) * Math.sin(p.tackleDir));
  const late = !ballFirst || ballGap > 0.42;

  const weatherCode = match.weatherCode || 0;
  solveTackleDuelProArr(
    p.a.defensa, p.a.fuerza, c.a.regate, c.a.fuerza, c.a.control,
    approach, slide, shotBlock, hook, behind, ballFirst, ballGap, relativeSpeed,
    !!c.shielding, c.feintT > 0, !!(c.intent && c.intent.sprint), c.speed,
    p.tackleQuality || 1, prof.tackleSkill, _tackleOut, weatherCode
  );
  let prob = _tackleOut[1] / (c.shielding ? (c.shieldBlockMul || 1.12) : 1);
  if (c.state === 'kick') prob = Math.min(0.94, prob + 0.08);
  const foulP = _tackleOut[2];
  const cardSeverity = _tackleOut[3];
  const r = rng.next();
  if (r < prob) {
    c.cooldownControl = 0.55;
    c.shielding = false;
    // Transferencia de momento y pérdida de equilibrio al recibir la entrada
    const pushK = clamp((p.mass || 72) / ((p.mass || 72) + (c.mass || 72)), 0.35, 0.7);
    const isShoulder = !slide && p.aux === 1;
    const shEval = isShoulder ? evaluateShoulderCharge(p, c) : null;
    if (isShoulder && shEval && shEval.success) ensureNextGenStats(match).shoulderDuelsWon++;
    const pushPow = shEval ? shEval.pushImpulse : (slide ? 3.8 : 2.4);
    c.impulseX += Math.cos(p.tackleDir) * pushPow * pushK;
    c.impulseZ += Math.sin(p.tackleDir) * pushPow * pushK;
    c.balance = Math.max(0.15, (c.balance ?? 1) - (slide ? 0.55 : 0.35));
    const stunAux = (!slide && p.aux === 1) ? 1 : (c.balance < 0.35 ? 2 : 0);
    c.setState('stun', slide ? 0.52 : 0.34, stunAux);
    p.team.stats.tackles++;
    if (!slide && !shotBlock && r < prob * 0.55) {
      match.giveBall(p, true);
    } else {
      b.owner = null;
      const sp = (slide ? 5.2 : 3.8) + rng.next() * 3;
      b.vx = Math.cos(p.tackleDir) * sp + rng.gauss() * 1.4;
      b.vz = Math.sin(p.tackleDir) * sp + rng.gauss() * 1.4;
      b.vy = slide ? 1.35 : 0.2;
      b.spinY = 0; b.lift = 0;
      syncSpin3D(b);
      b.lastTouch = p;
      b.kickType = 'tackle';
      b.passTarget = null;
      b.offside = null;
      b.shot = null;
      b.predTick = -1;
      p.cooldownControl = slide ? 0.45 : 0.15;
    }
    match.emit('tackle', { player: p, victim: c, clean: true, slide, shoulder: !slide && p.aux === 1, hook, shotBlock });
    recordTurfEvent(match, p.x, p.z, slide ? 0.14 : 0.05);
    if (slide || cardSeverity >= 2 || relativeSpeed > 4.6) {
      evaluateDuelInjury(match, c, { cardSeverity, relativeSpeed, slide, behind, late, ballFirst, clean: true });
    }
  } else if (rng.chance(foulP)) {
    const pushK = clamp((p.mass || 72) / ((p.mass || 72) + (c.mass || 72)), 0.35, 0.7);
    c.impulseX += Math.cos(p.tackleDir) * (slide ? 4.4 : 2.8) * pushK;
    c.impulseZ += Math.sin(p.tackleDir) * (slide ? 4.4 : 2.8) * pushK;
    c.balance = Math.max(0.1, (c.balance ?? 1) - 0.65);
    recordTurfEvent(match, c.x, c.z, slide ? 0.18 : 0.08);
    evaluateDuelInjury(match, c, { cardSeverity, relativeSpeed, slide, behind, late, ballFirst, foul: true });
    match.rules.foul(p, c, { slide, behind, late, relativeSpeed, ballFirst, cardSeverity });
  } else {
    const slipped = weatherCode > 0 && (slide || relativeSpeed > 3.2);
    p.balance = Math.max(0.16, (p.balance ?? 1) - (slipped ? 0.48 : 0.35));
    if (!slide) p.setState('stun', slipped ? 0.44 : 0.34, 0);
    else p.setState('down', slipped ? 0.62 : 0.52, 1, p.aux);
    match.emit('tackle', { player: p, victim: c, clean: false, slide, slip: slipped });
  }
}
