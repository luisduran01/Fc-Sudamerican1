// Jugador: estado físico, locomoción con inercia, cansancio y estados de acción.
// Las decisiones vienen de fuera (IA o usuario) a través de player.intent.

import { clamp, angDiff, lerp } from '../core/MathUtils.js';
import { PITCH, FUTSAL_PITCH, resolveTurf } from '../core/Config.js';
import { resolveTackle } from './Actions.js';
import { evaluateLocomotionKinematics } from './MatchController.js';
import {
  solveLocomotionTractionArr,
  evalFatigueStepArr,
  solveBodyLeanInertiaArr,
  solveShieldingPivotProArr,
  solvePlayerBiomechanicsProArr,
  evalDynamicTurfFrictionArr,
} from './PhysicsBridge.js';

const _tracOut = new Float64Array(5);
const _fatOut = new Float64Array(3);
const _leanOut = new Float64Array(4);
const _shieldOut = new Float64Array(4);
const _bioOut = new Float64Array(7);
const _pTurfOut = new Float64Array(5);

export const PSTATE = {
  free: 0, kick: 1, tackle: 2, slide: 3, down: 4, jump: 5, dive: 6,
  hold: 7, throw: 8, celeb: 9, stun: 10, gesture: 11,
};

export class Player {
  constructor(team, entry, index) {
    this.team = team;
    this.data = entry.player;
    this.a = entry.player.attrs;
    this.slot = entry.slot;
    this.role = entry.slot.role;
    this.isGK = this.role === 'GK';
    this.index = index;
    this.x = 0; this.y = 0; this.z = 0;
    this.vx = 0; this.vz = 0;
    this.facing = team.dir > 0 ? 0 : Math.PI;
    this.fatigue = clamp(entry.player.initialFatigue || 0, 0, 0.55);
    this.stamina = clamp(1 - this.fatigue * 0.75, 0.45, 1);
    this.sprintBlend = 0;
    this.burstSprint = false;
    this.stride = 0;
    this.pace = 'idle';
    this.surface = 'soleado';
    this.turf = 'auto';
    this.radius = 0.34;
    this._cellWear = 0;
    this._hitImpactPulse = 0;
    this.bio = { comMargin: 1, grfBW: 1, brakeDist: 0, turnCap: 1, kickStability: 1, loadRate: 0, brakeMul: 1 };
    this.mass = clamp(68 + ((this.a.fuerza || 70) - 70) * 0.24 + (((entry.player.height || 1) - 1) * 34), 56, 94);
    this.balance = 1;
    this.impulseX = 0; this.impulseZ = 0;
    this.comLagX = 0; this.comLagZ = 0;
    this.state = 'free';
    this.stateT = 0;
    this.stateDur = 0;
    this.aux = 0;               // dato extra para la animación
    this.runPhase = 0;
    this.intent = { mx: 0, mz: 0, speed: 0, sprint: false, burstSprint: false, face: null };
    this.cooldownControl = 0;
    this.cooldownTackle = 0;
    this.cooldownFeint = 0;
    this.feintT = 0;
    this.feintDur = 0;
    this.feintSide = 1;
    this.feintKind = '';
    this.skillVar = 0;
    this.animVar = 0;
    this._skillCycle = 0;
    this.knockOnT = 0;
    this.trapT = 0;
    this.trapDur = 0;
    this.softTouchT = 0;
    this.quickPassFollow = false;
    this.shielding = false;
    this.bodyLean = 0;
    this.shieldBlockMul = 1;
    this.agile = false;
    this.pending = null;        // golpeo pendiente de soltar
    this.kickAngle = 0;
    this.tackleDir = 0;
    this.tackleResolved = true;
    this.queued = null;         // acción en cola para rematar de primeras
    this.yellow = 0;
    this.sentOff = false;
    this.fixed = false;         // colocado para un saque: no se desplaza
    this.holdHigh = false;
    this.dive = null;
    this.jumpH = 0;
    this.manualJump = false;
    this.crampT = 0;
    this.crampCd = 0;
    this._muscleFatigue = 0;
    this._sprintBursts = 0;
    this._minorInjuryT = 0;
    this._injuryLoad = 0;
    this._subRequested = false;
    this._composure = 0.85;
    this.freshSubT = 0;
    this.crampRiskRate = 0;
    this.benchLookIdx = -1;
    this.onFire = 0;
    this._fireStreak = 0;
    this.powerup = null;
    this.legendActive = false;
    this.rushPace = 1;
    this.eventTurbo = false;
    this.minutesPlayed = 0;
    this.matchRating = 6.0;
    this.lastRatingDelta = 0;
    this.lastRatingAt = -99;
    this.lastRatingReason = '';
    this.ratingSeq = 0;
    this._lastTurnoverAt = -99;
    this.matchStats = { goals: 0, assists: 0, shots: 0, passes: 0, passesOk: 0, tackles: 0, skills: 0, saves: 0, turnovers: 0, maxShotKmh: 0 };
    this.ai = { decT: 0, holdT: 0, runMode: 'rest', runT: Math.random() * 3, icept: { x: 0, z: 0, t: 0 }, eta: 9, au: 0, av: 0, supT: 0 };
    this.dist = 0;              // distancia recorrida (estadística)
  }

  get dirX() { return Math.cos(this.facing); }
  get dirZ() { return Math.sin(this.facing); }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get u() { return this.x * this.team.dir; }
  get v() { return this.z * this.team.dir; }

  replaceWith(playerData, benchLookIdx = -1) {
    this.data = playerData;
    this.a = { ...playerData.attrs };
    this.mass = clamp(68 + ((this.a.fuerza || 70) - 70) * 0.24 + (((playerData.height || 1) - 1) * 34), 56, 94);
    this.balance = 1;
    this.impulseX = 0; this.impulseZ = 0;
    this.comLagX = 0; this.comLagZ = 0;
    this.stamina = 1;
    this.fatigue = 0;
    this.yellow = 0;
    this.sentOff = false;
    this.crampT = 0;
    this.crampCd = 0;
    this.crampRiskRate = 0;
    this._muscleFatigue = 0;
    this._sprintBursts = 0;
    this._minorInjuryT = 0;
    this._injuryLoad = 0;
    this._subRequested = false;
    this._composure = 0.85;
    this.freshSubT = 14;
    this.cooldownControl = 0;
    this.cooldownTackle = 0;
    this.cooldownFeint = 0;
    this.feintT = 0;
    this.feintDur = 0;
    this.feintKind = '';
    this.skillVar = 0;
    this.animVar = 0;
    this._skillCycle = 0;
    this.knockOnT = 0;
    this.trapT = 0;
    this.trapDur = 0;
    this.agile = false;
    this.bodyLean = 0;
    this.shieldBlockMul = 1;
    this.dist = 0;
    this.minutesPlayed = 0;
    this.matchRating = 6.0;
    this.lastRatingDelta = 0;
    this.lastRatingAt = -99;
    this.lastRatingReason = '';
    this.ratingSeq = 0;
    this._lastTurnoverAt = -99;
    this.matchStats = { goals: 0, assists: 0, shots: 0, passes: 0, passesOk: 0, tackles: 0, skills: 0, saves: 0, turnovers: 0, maxShotKmh: 0 };
    this.benchLookIdx = benchLookIdx;
  }

  turfProfile() {
    return resolveTurf(this.turf, this.surface);
  }

  /** Velocidad punta actual (fatiga no lineal por minutos/sprints y estado del césped). */
  topSpeed() {
    const base = 5.15 + (4.35 * this.a.ritmo) / 100;
    const turf = this.turfProfile();
    const surface = this.surface === 'nieve' ? 0.86 : this.surface === 'lluvia' ? 0.95 : (0.93 + 0.07 * turf.grip);
    const cramp = this.crampT > 0 ? 0.72 : 1;
    const limp = this._minorInjuryT > 0 ? 0.78 : 1;
    // Degradación no lineal según fatiga acumulada, minutos jugados (>55') y sprints sostenidos
    const f = clamp(this.fatigue || 0, 0, 1);
    const mins = Math.max(0, (this.minutesPlayed || 0) - 55) / 45;
    const sprintLoad = clamp((this._sprintBursts || 0) / 120, 0, 1.5);
    const muscle = clamp(this._muscleFatigue || 0, 0, 1);
    const resist = clamp((this.a.resistencia || 72) / 100, 0.45, 0.99);
    const nlFatiguePen = Math.min(0.24, (f * f * 0.14 + mins * mins * 0.065 + sprintLoad * sprintLoad * 0.045 + muscle * 0.09) * (1.28 - resist * 0.45));
    const fireMul = this.onFire > 0 ? 1.07 : 1;
    const turboMul = this.powerup && this.powerup.kind === 'turbo' ? 1.18 : 1;
    const legendMul = this.legendActive ? 1.15 : 1;
    const evMul = this.eventTurbo ? 1.15 : 1;
    const freshMul = this.freshSubT > 0 ? 1.03 : 1;
    return base * surface * cramp * limp * (1 - nlFatiguePen) * fireMul * turboMul * legendMul * evMul * freshMul * (this.rushPace || 1) * (0.82 + 0.18 * Math.pow(this.stamina, 0.62));
  }

  accel() {
    const boost = (this.onFire > 0 ? 1.12 : 1) * (this.powerup && this.powerup.kind === 'turbo' ? 1.24 : 1) * (this.legendActive ? 1.22 : 1) * (this.eventTurbo ? 1.2 : 1) * (this.freshSubT > 0 ? 1.05 : 1);
    const f = clamp(this.fatigue || 0, 0, 1);
    const mins = Math.max(0, (this.minutesPlayed || 0) - 50) / 50;
    const sprintLoad = clamp((this._sprintBursts || 0) / 105, 0, 1.5);
    const muscle = clamp(this._muscleFatigue || 0, 0, 1);
    const resist = clamp((this.a.resistencia || 72) / 100, 0.45, 0.99);
    const nlAccPen = Math.min(0.32, (f * f * 0.17 + mins * mins * 0.08 + sprintLoad * sprintLoad * 0.06 + muscle * 0.13) * (1.3 - resist * 0.45));
    const wetAcc = this.surface === 'nieve' ? 0.86 : this.surface === 'lluvia' ? 0.92 : 1;
    const limpAcc = this._minorInjuryT > 0 ? 0.74 : 1;
    return (8.5 + (9 * this.a.aceleracion) / 100) * boost * (1 - nlAccPen) * wetAcc * limpAcc;
  }

  setState(state, dur = 0, aux = 0, animVar = 0) {
    this.state = state;
    this.stateT = 0;
    this.stateDur = dur;
    this.aux = aux;
    this.animVar = animVar;
    if (state !== 'kick' && state !== 'throw') this.pending = null;
    if (state !== 'jump') this.manualJump = false;
    if (state !== 'dive') this.dive = null;
    if (state === 'tackle' || state === 'slide' || state === 'down' || state === 'stun' || state === 'celeb') {
      this.queued = null;
    }
  }

  place(x, z, facing) {
    this.x = x; this.z = z; this.y = 0;
    this.vx = 0; this.vz = 0;
    this.balance = 1;
    this.impulseX = 0; this.impulseZ = 0;
    this.comLagX = 0; this.comLagZ = 0;
    if (facing !== undefined) this.facing = facing;
    this.intent.mx = 0; this.intent.mz = 0; this.intent.speed = 0; this.intent.sprint = false; this.intent.burstSprint = false; this.intent.face = null;
    this.burstSprint = false;
    if (this.state !== 'free') this.setState('free');
    this.pending = null;
    this.queued = null;
    this.shielding = false;
    this.bodyLean = 0;
    this.shieldBlockMul = 1;
    this.agile = false;
    this.holdHigh = false;
    this.feintT = 0;
    this.feintDur = 0;
    this.feintKind = '';
    this.skillVar = 0;
    this.animVar = 0;
    this.knockOnT = 0;
    this.trapT = 0;
    this.trapDur = 0;
    this.softTouchT = 0;
    this.quickPassFollow = false;
  }

  stop() {
    const it = this.intent;
    it.mx = 0; it.mz = 0; it.speed = 0; it.sprint = false; it.burstSprint = false;
    this.burstSprint = false;
  }

  /** Movimiento con aceleración, frenada, transferencia de peso, tracción del césped e inercia corporal. */
  locomote(dt, limit, hasBall) {
    const it = this.intent;
    const turf = this.turfProfile();
    let mx = it.mx, mz = it.mz, target = 0;
    const len = Math.hypot(mx, mz);
    let sprinting = false;
    if (len > 1e-3 && !this.fixed) {
      mx /= len; mz /= len;
    }
    const effGrip = this.surface === 'nieve' ? turf.grip * 0.78 : this.surface === 'lluvia' ? turf.grip * 0.84 : turf.grip;
    solveLocomotionTractionArr(
      this.x, this.z, effGrip, this.vx, this.vz, mx, mz,
      this.a.regate, this.a.control, hasBall, this.feintT > 0, dt, _tracOut
    );
    const spNow = this.speed || 0;
    const cutDot = (len > 1e-3 && spNow > 0.3) ? (this.vx * mx + this.vz * mz) / spNow : 1;
    const isSynthetic = this.turf === 'sintetico' || this.turf === 'futsal' || !!(turf.name && /sint|futsal|baby/i.test(turf.name));
    // Fricción direccional del calzado/tacos según superficie (giro lateral vs frenado frontal)
    const latGripMul = this.surface === 'lluvia' ? 0.78 : this.surface === 'nieve' ? 0.72 : isSynthetic ? 1.14 : 1.0;
    const brakeGripMul = this.surface === 'lluvia' ? 0.84 : this.surface === 'nieve' ? 0.76 : isSynthetic ? 1.10 : 1.04;
    const dirGrip = cutDot < 0.35 ? lerp(brakeGripMul, latGripMul, 1 - Math.abs(cutDot)) : 1.0;
    const isIndoor = this.turf === 'parquet';
    const wetLvl = isIndoor ? 0 : (this.surface === 'lluvia' ? 0.85 : this.surface === 'nieve' ? 0.45 : 0.14);
    evalDynamicTurfFrictionArr(
      this.x, this.z, mx || Math.cos(this.facing), mz || Math.sin(this.facing),
      this._cellWear || 0, wetLvl, 20, _tracOut[0] * dirGrip, isIndoor, _pTurfOut,
    );
    const grip = _pTurfOut[1];

    // Momentum acumulado en regates: la inercia lateral aumenta el riesgo de perder control en recortes bruscos
    if (hasBall && spNow > 3.2) {
      this.dribbleMomentum = Math.min(1, (this.dribbleMomentum || 0) + dt * (0.42 + (spNow - 3.2) * 0.14));
    } else {
      this.dribbleMomentum = Math.max(0, (this.dribbleMomentum || 0) - dt * (hasBall ? 0.65 : 1.35));
    }
    this._dribbleSlip = 0;
    if (hasBall && len > 1e-3 && spNow > 4.2 && cutDot < 0.18 && (this.dribbleMomentum || 0) > 0.45) {
      const ctrlSkill = clamp((this.a.control * 0.5 + this.a.regate * 0.5) / 100, 0.35, 0.99);
      const wetMul = (this.surface === 'lluvia' || this.surface === 'nieve') ? 1.45 : 1.0;
      const slipAmt = (0.18 - cutDot) * this.dribbleMomentum * (1.28 - ctrlSkill * 0.82) * wetMul;
      this.balance = Math.max(0.14, (this.balance ?? 1) - slipAmt * dt * 1.4);
      if (cutDot < -0.15 && this.dribbleMomentum > 0.68 && slipAmt > 0.24) {
        this._dribbleSlip = clamp(slipAmt, 0.2, 1.0);
        this.dribbleMomentum *= 0.45;
      }
    }
    // Resbalones sutiles en lluvia/nieve al hacer cambios de dirección bruscos a alta velocidad
    if ((this.surface === 'lluvia' || this.surface === 'nieve') && len > 1e-3 && spNow > 4.6 && cutDot < 0.35) {
      this.balance = Math.max(0.14, (this.balance ?? 1) - dt * (this.surface === 'nieve' ? 0.42 : 0.32));
    }
    if (len > 1e-3 && !this.fixed) {
      const top = this.topSpeed();
      sprinting = it.sprint && this.stamina > 0.04;
      const bursting = !!(sprinting && it.burstSprint && this.stamina > 0.05);
      this.burstSprint = bursting;
      const requested = clamp(it.speed, 0, 1);
      const sprintTarget = sprinting ? 1 : 0;
      this.sprintBlend += (sprintTarget - this.sprintBlend) * (1 - Math.exp(-(bursting ? 11.5 : sprinting ? 7.5 : 9.5) * dt));
      const runSpeed = top * (0.65 + 0.35 * this.sprintBlend) * (bursting ? 1.18 : 1) * (this.knockOnT > 0 ? 1.07 : 1);
      target = runSpeed * requested * limit * (0.84 + 0.16 * this.balance);
      if (hasBall) {
        const control = this.a.control / 100;
        const dribble = this.a.regate / 100;
        target *= 0.87 + dribble * 0.13;
        if (sprinting) target *= 0.94 + control * 0.06;
      }
      if (this.agile && hasBall && !this.shielding) {
        target = Math.min(target, 5.1);
      } else if (this.shielding) {
        target = Math.min(target, hasBall ? 2.55 : 4.85);
      }
      if (this.trapT > 0) target *= 0.88;
      else if (this.softTouchT > 0 && sprinting && hasBall) target *= 1.04;
      target *= _tracOut[1];
      if (_tracOut[2] < 1) {
        this.vx *= _tracOut[2];
        this.vz *= _tracOut[2];
      }
      if (_tracOut[3] > 0.0008) {
        this.balance = Math.max(0.15, this.balance - _tracOut[3]);
      }
    }
    if (len <= 1e-3 || this.fixed) {
      this.sprintBlend += (0 - this.sprintBlend) * (1 - Math.exp(-9 * dt));
    }
    const dvx = mx * target - this.vx, dvz = mz * target - this.vz;
    const dv = Math.hypot(dvx, dvz);
    if (dv > 1e-5) {
      const braking = target < 1e-3 || this.vx * dvx + this.vz * dvz < 0;
      const postSpeed = Math.hypot(this.vx, this.vz);
      const alignment = postSpeed > 0.15 ? (this.vx * mx + this.vz * mz) / postSpeed : 1;
      const alignW = Math.max(0, Math.min(1, (alignment + 0.25) / 0.95));
      const turnBoost = (this.shielding && !hasBall) || (this.agile && hasBall)
        ? 1.56
        : 1 + (1 - alignW) * 0.35;
      const sprintAccel = this.burstSprint ? 1.32 : (sprinting ? 1.10 : 1);
      const controlBrake = hasBall ? 0.86 + (this.a.control / 100) * 0.14 : 1;
      const sprintBrake = sprinting && alignment < 0.7 ? 0.82 : 1;
      const balFactor = 0.72 + 0.28 * this.balance;
      const loco = evaluateLocomotionKinematics(this, mx, mz, hasBall, dt);
      if (loco.pivotBalanceLoss > 0) this.balance = Math.max(0.2, this.balance - loco.pivotBalanceLoss);
      const bioBrakeMul = this.bio && Number.isFinite(this.bio.brakeMul) ? clamp(this.bio.brakeMul, 0.72, 1.25) : 1;
      const massAccelMul = clamp(74 / Math.max(58, this.mass || 72), 0.90, 1.12);
      const cellWear = clamp(this._cellWear || 0, 0, 1);
      const wearGripMul = cellWear > 0.25 ? clamp(1 - (cellWear - 0.25) * 0.22, 0.84, 1) : 1;
      if (cellWear > 0.35 && cutDot < 0.3 && postSpeed > 4.2) {
        this.balance = Math.max(0.18, (this.balance ?? 1) - dt * (cellWear - 0.35) * 0.42);
      }
      const a = (braking
        ? (13.8 + (8.2 * this.a.aceleracion) / 100) * controlBrake * sprintBrake * loco.pivotBrakeMul * brakeGripMul * bioBrakeMul
        : this.accel() * massAccelMul * turnBoost * sprintAccel * loco.inertiaDrag * (cutDot < 0.55 ? latGripMul : 1)) * grip * wearGripMul * balFactor;
      if (target < 1e-3 && postSpeed < 1.35) {
        const settle = Math.exp(-10.5 * grip * wearGripMul * dt);
        this.vx *= settle;
        this.vz *= settle;
        if (Math.hypot(this.vx, this.vz) < 0.04) { this.vx = 0; this.vz = 0; }
      } else {
        const step = Math.min(dv, a * dt);
        this.vx += (dvx / dv) * step;
        this.vz += (dvz / dv) * step;
      }
    }
    if (Math.abs(this.impulseX) > 0.01 || Math.abs(this.impulseZ) > 0.01) {
      this.vx += this.impulseX * dt * 5.2;
      this.vz += this.impulseZ * dt * 5.2;
      const id = Math.exp(-7.5 * dt);
      this.impulseX *= id;
      this.impulseZ *= id;
    }
    const comRate = 1 - Math.exp(-8.5 * grip * dt);
    this.comLagX += (this.vx - this.comLagX) * comRate;
    this.comLagZ += (this.vz - this.comLagZ) * comRate;

    const sp = this.speed;
    this.pace = sp < 0.35 ? 'idle' : sp < 3.2 ? 'walk' : sp < 6.1 ? 'jog' : 'sprint';
    evalFatigueStepArr(this.stamina, this.fatigue, this.a.resistencia, sp, this.sprintBlend, sprinting, dt, _fatOut);
    this.stamina = _fatOut[0];
    if (sprinting && sp > 5) {
      this.fatigue = Math.max(this.fatigue, _fatOut[1]);
      this._sprintBursts = Math.min(999, (this._sprintBursts || 0) + dt);
      const rResist = clamp(1.25 - (this.a.resistencia || 72) / 120, 0.45, 0.95);
      this._muscleFatigue = Math.min(1, (this._muscleFatigue || 0) + dt * 0.0085 * rResist);
    } else if (!sprinting && this._muscleFatigue > 0) {
      this._muscleFatigue = Math.max(0, this._muscleFatigue - dt * 0.0012);
    }
    if (this._minorInjuryT > 0) {
      this._minorInjuryT = Math.max(0, this._minorInjuryT - dt);
      if (this._minorInjuryT > 12) this._subRequested = true;
    }
    if (this.burstSprint && sp > 3.5) {
      const rNorm = clamp(this.a.resistencia / 100, 0.35, 0.99);
      this.stamina = Math.max(0, this.stamina - dt * (0.11 - 0.042 * rNorm));
      this.fatigue = Math.min(0.95, this.fatigue + dt * 0.011);
      this._muscleFatigue = Math.min(1, (this._muscleFatigue || 0) + dt * 0.015);
      if (this.stamina <= 0.05) {
        this.burstSprint = false;
        it.burstSprint = false;
      }
    } else if (!sprinting) {
      this.burstSprint = false;
      it.burstSprint = false;
    }
    this.crampRiskRate = _fatOut[2];
    const recRate = sp < 2.2 ? 0.92 : 0.48;
    this.balance = Math.min(1, this.balance + dt * recRate * (0.75 + (this.a.fuerza || 75) / 280));

    // Inercia de inclinación corporal y deriva centrífuga en recortes (C++20 #26)
    solveBodyLeanInertiaArr(
      this.vx, this.vz, mx * target, mz * target,
      this.mass, this.a.regate, clamp((this.balance ?? 1) * 85, 25, 95),
      grip, this.bodyLean || 0, dt, _leanOut,
    );
    this.bodyLean = _leanOut[0];
    this.vx += _leanOut[1] * dt * 0.4;
    this.vz += _leanOut[2] * dt * 0.4;

    // Biomecánica del jugador C++20 #63: polígono de apoyo COM, fuerza de reacción (GRF), frenado y carga muscular real
    const pf = (this.data && this.data.preferredFoot) === 'left' ? -1 : 1;
    solvePlayerBiomechanicsProArr(
      this.vx, this.vz, this.comLagX, this.comLagZ,
      mx * target, mz * target, this.facing,
      this.mass || 72, this.a.regate || 72, this.a.fuerza || 72,
      this.fatigue || 0, grip, hasBall, pf, dt, _bioOut,
    );
    const bio = this.bio || (this.bio = {});
    bio.comMargin = _bioOut[0];
    bio.grfBW = _bioOut[1];
    bio.brakeDist = _bioOut[2];
    bio.turnCap = _bioOut[3];
    bio.kickStability = _bioOut[4];
    bio.loadRate = _bioOut[5];
    bio.brakeMul = _bioOut[6];
    if (bio.loadRate > 0.0005) {
      this._injuryLoad = Math.min(1, (this._injuryLoad || 0) + bio.loadRate * dt);
      this._muscleFatigue = Math.min(1, (this._muscleFatigue || 0) + bio.loadRate * dt * 0.65);
    }

    // Cobertura corporal y pivote con balón (C++20 #38)
    let want = null;
    if (it.face !== null) want = it.face;
    else if (sp > 0.45) want = Math.atan2(this.vz, this.vx);
    if (this.shielding && hasBall) {
      let near = null, nd = 99;
      for (const o of this.team.opponent.players) {
        const dd = Math.hypot(o.x - this.x, o.z - this.z);
        if (dd < nd) { nd = dd; near = o; }
      }
      if (near && nd < 3.2) {
        solveShieldingPivotProArr(
          this.x, this.z, near.x, near.z, this.team.dir,
          this.a.fuerza || 75, clamp((this.balance ?? 1) * 92, 30, 96),
          this.stamina, clamp(1.25 - nd / 2.6, 0.2, 1.3), _shieldOut,
        );
        this.shieldX = Math.cos(_shieldOut[0]);
        this.shieldZ = Math.sin(_shieldOut[0]);
        this.shieldBlockMul = _shieldOut[1];
        want = _shieldOut[0];
      } else {
        this.shieldBlockMul = 1.08;
      }
    } else {
      this.shieldBlockMul = 1;
    }

    if (want !== null) {
      const spNorm = clamp(sp / 7.5, 0, 1);
      const baseRate = this.agile && hasBall ? 16.5 : this.shielding && !hasBall ? 14.0 : (14.2 - 5.8 * spNorm);
      const rateMul = ((this.agile && hasBall) || (this.shielding && !hasBall)
        ? (baseRate + (this.a.control / 100) * 2.4) * (0.75 + 0.25 * grip)
        : _tracOut[4]) * _leanOut[3];
      this.turnToward(want, rateMul, dt, true);
    }
    if (this.state === 'free' && this.feintT <= 0) {
      this.aux = 0;
    }
    if (this.feintT > 0 && this.state === 'free') {
      const boost = this.feintT > 0.22 ? 1 + dt * 0.65 : Math.max(0.93, 1 - dt * 0.35);
      this.vx *= boost;
      this.vz *= boost;
    }
  }

  turnToward(angle, rate, dt, smooth = false) {
    const d = angDiff(this.facing, angle);
    if (smooth) {
      const k = 1 - Math.exp(-rate * 0.82 * dt);
      const step = clamp(d * Math.max(k, Math.min(1, rate * dt * 0.45)), -rate * dt, rate * dt);
      this.facing += Math.abs(d) < 0.008 ? d : step;
    } else {
      const step = rate * dt;
      this.facing += clamp(d, -step, step);
    }
  }

  update(dt, match) {
    this.stateT += dt;
    this.legendActive = !!(match.ultimateActive && match.ultimateActive[this.team.side] > 0);
    this.rushPace = match.arcadeMode === 'rush5v5' ? 1.1 : 1;
    this.eventTurbo = !!(match.liveEvent && match.liveEvent.kind === 'hyper_turbo') || match.rouletteMod === 'turboAll';
    if (this.legendActive || this.rushPace > 1) {
      this.stamina = Math.min(1, this.stamina + dt * 0.28);
    }
    if (this.cooldownControl > 0) this.cooldownControl -= dt;
    if (this.cooldownTackle > 0) this.cooldownTackle -= dt;
    if (this.cooldownFeint > 0) this.cooldownFeint -= dt;
    if (this.knockOnT > 0) this.knockOnT = Math.max(0, this.knockOnT - dt);
    if (this.trapT > 0) {
      this.trapT = Math.max(0, this.trapT - dt);
      if (this.trapT <= 0 && this.state === 'free' && this.feintT <= 0) this.animVar = 0;
    }
    if (this.softTouchT > 0) this.softTouchT = Math.max(0, this.softTouchT - dt);
    if (this.feintT > 0) {
      this.feintT -= dt;
      if (this.feintT <= 0) {
        this.feintKind = '';
        this.skillVar = 0;
        if (this.state === 'free') { this.aux = 0; this.animVar = 0; }
      }
    }
    if (this.crampT > 0) this.crampT = Math.max(0, this.crampT - dt);
    if (this.crampCd > 0) this.crampCd = Math.max(0, this.crampCd - dt);
    if (this.freshSubT > 0) this.freshSubT = Math.max(0, this.freshSubT - dt);
    if (this._injuryLoad > 0 && this.speed < 4.5) this._injuryLoad = Math.max(0, this._injuryLoad - dt * 0.008);
    if (this._hitImpactPulse > 0) this._hitImpactPulse = Math.max(0, this._hitImpactPulse - dt * 4.5);
    if (this.onFire > 0) this.onFire = Math.max(0, this.onFire - dt);
    if (this.powerup) {
      this.powerup.t -= dt;
      if (this.powerup.kind === 'turbo') this.stamina = Math.min(1, this.stamina + dt * 0.25);
      if (this.powerup.t <= 0) this.powerup = null;
    }
    if (match.live && !this.isGK && this.crampCd <= 0 && (this.crampRiskRate || 0) > 0 && match.rng.chance(dt * this.crampRiskRate)) {
      this.crampT = 4.5;
      this.crampCd = 45;
      match.emit('cramp', { player: this });
    }
    if (this.queued && (this.queued.t -= dt) <= 0) this.queued = null;
    const hasBall = match.ball.owner === this;
    const p = this.stateDur > 0 ? this.stateT / this.stateDur : 1;

    switch (this.state) {
      case 'free':
        if (this.y > 0) this.y = Math.max(0, this.y - 9.0 * dt);
        this.locomote(dt, 1, hasBall);
        if (this._dribbleSlip > 0 && match.ball.owner === this && match.live) {
          const b = match.ball, s = this._dribbleSlip;
          const sp0 = Math.max(0.5, this.speed || 1);
          const ix = this.vx / sp0, iz = this.vz / sp0;
          b.owner = null;
          b.vx = ix * (3.6 + s * 2.8);
          b.vy = 0.08 * s;
          b.vz = iz * (3.6 + s * 2.8);
          b.spinY = Math.max(-0.5, Math.min(0.5, (b.spinY || 0) + (match.rng.next() - 0.5) * 0.4));
          b.lastTouch = this;
          this.cooldownControl = 0.28 + s * 0.16;
          this._dribbleSlip = 0;
          match.emit('dribbleSlip', { player: this, slip: s });
        }
        break;
      case 'hold':
        if (this.y > 0) this.y = Math.max(0, this.y - 9.0 * dt);
        this.locomote(dt, 0.45, false);
        break;
      case 'celeb':
        if (this.y > 0) this.y = Math.max(0, this.y - 12.0 * dt);
        this.locomote(dt, 0.8, false);
        break;
      case 'stun':
        if (this.y > 0) this.y = Math.max(0, this.y - 9.0 * dt);
        this.locomote(dt, 0.34, false);
        if (p >= 1) this.setState('free');
        break;
      case 'kick':
      case 'throw': {
        const keep = this.intent.face;
        const releaseDone = !this.pending;
        const followOut = this.state === 'kick' && releaseDone && p > 0.54;
        this.intent.face = followOut ? keep : this.kickAngle;
        const isPassKick = this.state === 'kick' && (this.aux === 0 || this.aux === 3 || this.aux === 6);
        const kickLimit = this.state === 'throw' ? 0 : isPassKick ? (releaseDone ? 0.92 : 0.74) : 0.6;
        if (this.state === 'kick' && this.pending && match.setPiece && match.setPiece.taker === this) {
          const dx = match.ball.x - this.x, dz = match.ball.z - this.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.36) {
            this.intent.mx = dx / d; this.intent.mz = dz / d; this.intent.speed = 0.65; this.intent.sprint = false;
          }
        }
        this.locomote(dt, kickLimit, hasBall);
        this.intent.face = keep;
        if (this.y > 0 && this.aux !== 4 && this.aux !== 7) this.y = Math.max(0, this.y - 4.5 * dt);
        if (this.pending && this.stateT >= this.pending.at) {
          const fn = this.pending.fn;
          this.pending = null;
          fn();
        }
        if (this.state === 'kick' && this.quickPassFollow && releaseDone && p > 0.84) {
          this.y = 0;
          this.quickPassFollow = false;
          this.setState('free');
        } else if (p >= 1 && this.state !== 'free') {
          this.y = 0;
          this.quickPassFollow = false;
          this.setState('free');
        }
        break;
      }
      case 'tackle': {
        // Impulso realista: apoyo rápido -> estocada/gancho/bloqueo -> frenada
        const isBlock = this.aux === 4;
        const isHook = this.aux === 3;
        const peak = isBlock ? 3.2 : (isHook ? 6.0 : 5.4) + (this.a.aceleracion / 100) * 1.8;
        const sp = isBlock
          ? peak * Math.max(0.08, 1 - p * 1.35)
          : (p < 0.16 ? peak * 0.45 : p < 0.56 ? peak : peak * Math.max(0.12, 1 - (p - 0.56) * 1.9));
        this.vx = Math.cos(this.tackleDir) * sp;
        this.vz = Math.sin(this.tackleDir) * sp;
        this.facing = this.tackleDir;
        if (!this.tackleResolved && p > 0.12 && p < 0.84) resolveTackle(match, this);
        if (p >= 1) {
          this.cooldownTackle = Math.max(this.cooldownTackle, isBlock ? 0.28 : 0.35);
          this.setState('free');
        }
        break;
      }
      case 'slide': {
        const wearSlide = clamp(this._cellWear || 0, 0, 1);
        const wet = this.surface === 'lluvia' ? (1.18 + wearSlide * 0.14) : this.surface === 'nieve' ? 0.90 : (1.0 - wearSlide * 0.08);
        const baseSp = this.aux === 2 ? 6.4 : this.aux === 1 ? 9.1 : 8.4;
        if (this.surface === 'nieve') this.balance = Math.max(0.12, (this.balance ?? 1) - dt * 0.35);
        // Las barridas desgastan realmente la celda pisada del césped
        if (!match.isFutsal && match._realism && match._realism.turfWear && match._realism.turfWear.grid && Math.random() < dt * 8) {
          const tw = match._realism.turfWear;
          const cols = tw.cols || 21, rows = tw.rows || 14;
          const gx = clamp(Math.floor(((this.x + 52.5) / 105) * cols), 0, cols - 1);
          const gz = clamp(Math.floor(((this.z + 34) / 68) * rows), 0, rows - 1);
          const idx = gz * cols + gx;
          tw.grid[idx] = Math.min(1, (tw.grid[idx] || 0) + 0.018);
          tw.events = (tw.events || 0) + 1;
        }
        const sp = (baseSp * wet) * Math.pow(Math.max(0, 1 - p), this.aux === 2 ? 1.25 : (this.surface === 'lluvia' ? 0.92 : 1.08));
        this.vx = Math.cos(this.tackleDir) * sp;
        this.vz = Math.sin(this.tackleDir) * sp;
        this.facing = this.tackleDir;
        if (!this.tackleResolved && p > 0.08 && p < 0.8) resolveTackle(match, this);
        if (p >= 1) {
          this.cooldownTackle = Math.max(this.cooldownTackle, 0.48);
          const fatGetUp = 1 + clamp(this.fatigue || 0, 0, 1) * 0.32;
          this.setState('down', (this.aux === 2 ? 0.48 : 0.62) * fatGetUp, 1, this.aux);
        }
        break;
      }
      case 'down': {
        const damp = Math.exp(-(this.surface === 'lluvia' ? 4.4 : 5.5) * dt);
        this.vx *= damp;
        this.vz *= damp;
        if (p >= 1) {
          this.balance = Math.max(0.45, Math.min(1, (this.balance ?? 1) + 0.12));
          this.setState('free');
        }
        break;
      }
      case 'jump': {
        const jumpFatMul = 1 - clamp(this.fatigue || 0, 0, 1) * 0.12;
        const jumpSurfMul = this.surface === 'nieve' ? 0.91 : this.surface === 'lluvia' ? 0.95 : 1;
        const runBoost = this.speed > 4.2 ? 1.06 : 1;
        const effH = this.jumpH * jumpFatMul * jumpSurfMul * runBoost * (match.isLowGrav ? 1.48 : 1);
        this.y = 4 * effH * p * (1 - p);
        const drag = this.aux === 5 ? 0.28 : this.aux === 2 ? 0.88 : 1.3;
        this.vx *= Math.max(0, 1 - drag * dt);
        this.vz *= Math.max(0, 1 - drag * dt);
        if (this.intent.face !== null) this.turnToward(this.intent.face, 4.8, dt);
        else if (this.intent.mx || this.intent.mz) this.turnToward(Math.atan2(this.intent.mz, this.intent.mx), 3.6, dt);
        if (p >= 1) {
          this.y = 0;
          // Absorción real de aterrizaje: reduce un poco el equilibrio y amortigua la inercia
          this.vx *= 0.86;
          this.vz *= 0.86;
          this.balance = Math.max(0.42, (this.balance ?? 1) - (effH > 0.65 ? 0.14 : 0.08));
          this.manualJump = false;
          this.setState('free');
        }
        break;
      }
      case 'dive': {
        // Impulso progresivo -> arco parabólico aéreo -> caída amortiguada con deslizamiento sobre el césped
        const d = this.dive;
        if (!d) {
          this.y = 0;
          this.vx *= 0.4;
          this.vz *= 0.4;
          this.setState('free');
          break;
        }
        const pc = Math.max(0.18, Math.min(0.85, d.pc));
        const isSplit = this.animVar === 1;
        let k, sp;
        if (p < pc) {
          const u = p / pc;
          const ramp = p < 0.14 ? (0.45 + 0.55 * Math.sin((p / 0.14) * Math.PI * 0.5)) : 1;
          k = Math.sin(u * Math.PI * 0.5);
          sp = ramp;
        } else {
          const q = Math.min(1, (p - pc) / (1 - pc));
          k = Math.pow(Math.cos(q * Math.PI * 0.5), 0.92);
          sp = 1 - (isSplit ? 0.68 : 0.52) * q * q;
        }
        this.vx = d.vx * sp;
        this.vz = d.vz * sp;
        this.y = d.h * k;
        if (p >= 1) {
          this.y = 0;
          const collapse = this.aux === 0 && d.h < 0.15;
          this.setState('down', isSplit ? 0.36 : collapse ? 0.52 : 0.6, collapse ? 4 : (d.side > 0 ? 2 : 3), isSplit ? 1 : 0);
        }
        break;
      }
      case 'gesture':
        this.vx *= Math.max(0, 1 - 8 * dt);
        this.vz *= Math.max(0, 1 - 8 * dt);
        if (p >= 1) this.setState('free');
        break;
      default:
        break;
    }

    if (this.fixed) {
      this.vx = 0;
      this.vz = 0;
    }
    const px0 = this.x, pz0 = this.z;
    const sp = this.speed;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.dist += sp * dt;
    this.stride = clamp(sp / Math.max(0.1, this.topSpeed()), 0, 1);
    this.runPhase += (sp * dt * Math.PI) / (0.78 - this.sprintBlend * 0.13 + 0.1 * sp);

    // Contención física contra postes y red de ambas porterías (evita atravesar el arco al lanzarse o celebrar)
    const F = match.isFutsal ? FUTSAL_PITCH : PITCH;
    const ghw = F.GOAL_HW || 3.66;
    const gd = F.GOAL_D || 2.0;
    const pr = (F.POST_R || 0.06) + (this.radius || 0.34);
    const maxNetDepth = Math.max(0.9, gd - 0.42);
    for (let s = -1; s <= 1; s += 2) {
      const gx = s * F.HL;
      // Colisión circular con ambos postes
      for (let side = -1; side <= 1; side += 2) {
        const postZ = side * ghw;
        const dx = this.x - gx, dz = this.z - postZ;
        const dist = Math.hypot(dx, dz);
        if (dist < pr && dist > 1e-5) {
          const nx = dx / dist, nz = dz / dist;
          this.x = gx + nx * pr;
          this.z = postZ + nz * pr;
          const vn = this.vx * nx + this.vz * nz;
          if (vn < 0) {
            this.vx -= 1.2 * vn * nx;
            this.vz -= 1.2 * vn * nz;
            if (this.dive) { this.dive.vx *= 0.25; this.dive.vz *= 0.25; }
          }
        }
      }
      // Pared trasera de la red
      const depth = s * this.x - F.HL;
      const netZPad = ghw + 0.18;
      if (depth > maxNetDepth && Math.abs(this.z) < netZPad && s * px0 <= F.HL + gd + 0.1) {
        this.x = s * (F.HL + maxNetDepth);
        if (this.vx * s > 0) this.vx *= -0.15;
        if (this.dive) { this.dive.vx *= 0.2; this.dive.vz *= 0.35; }
      }
      // Redes laterales (evita salir o entrar atravesando los costados del arco)
      if (depth > 0.18 && depth < gd + 0.25) {
        const innerZ = Math.max(0.5, ghw - (this.radius || 0.34));
        const outerZ = ghw + (this.radius || 0.34);
        const wasInside = Math.abs(pz0) < ghw;
        if (wasInside && Math.abs(this.z) > innerZ) {
          this.z = Math.sign(this.z || 1) * innerZ;
          if (this.vz * Math.sign(this.z || 1) > 0) this.vz *= -0.15;
          if (this.dive) this.dive.vz *= 0.2;
        } else if (!wasInside && Math.abs(this.z) < outerZ) {
          this.z = Math.sign(pz0 || this.z || 1) * outerZ;
          if (this.vz * Math.sign(this.z || 1) < 0) this.vz *= -0.15;
          if (this.dive) this.dive.vz *= 0.2;
        }
      }
    }

    const lx = F.HL + (match.isFutsal ? 1.8 : 4.5), lz = F.HW + (match.isFutsal ? 1.5 : 3.8);
    if (this.x > lx) this.x = lx; else if (this.x < -lx) this.x = -lx;
    if (this.z > lz) this.z = lz; else if (this.z < -lz) this.z = -lz;
  }
}
