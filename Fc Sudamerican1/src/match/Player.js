// Jugador: estado físico, locomoción con inercia, cansancio y estados de acción.
// Las decisiones vienen de fuera (IA o usuario) a través de player.intent.

import { clamp, angDiff } from '../core/MathUtils.js';
import { PITCH } from '../core/Config.js';
import { resolveTackle } from './Actions.js';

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
    this.anaerobicDebt = 0;
    this.sprintLocked = false;
    this.sprintBlend = 0;
    this.stride = 0;
    this.pace = 'idle';
    this.surface = 'soleado';
    this.localGrip = 1;
    this.comHeight = 1;         // centro de masa dinámico (0.65 agachado/barrida .. 1.0 erguido)
    this.rebalanceT = 0;        // fase de incorporación/reaceleración tras caída o desequilibrio
    this.mistakeShakeT = 0;     // nerviosismo temporal tras pérdida peligrosa o fallo claro
    this.state = 'free';
    this.stateT = 0;
    this.stateDur = 0;
    this.aux = 0;               // dato extra para la animación
    this.runPhase = 0;
    this.intent = { mx: 0, mz: 0, speed: 0, sprint: false, face: null };
    this.cooldownControl = 0;
    this.cooldownTackle = 0;
    this.cooldownFeint = 0;
    this.feintT = 0;
    this.feintDur = 0;
    this.feintSide = 1;
    this.feintKind = '';
    this.knockOnT = 0;
    this.trapT = 0;
    this.trapDur = 0;
    this.softTouchT = 0;
    this.quickPassFollow = false;
    this.shielding = false;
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
    this.imbalanceT = 0;
    this.imbalanceVx = 0;
    this.imbalanceVz = 0;
    this.cooldownBump = 0;
    this.benchLookIdx = -1;
    this.ai = { decT: 0, holdT: 0, runMode: 'rest', runT: Math.random() * 3, icept: { x: 0, z: 0, t: 0 }, eta: 9, au: 0, av: 0, supT: 0 };
    this.dist = 0;              // distancia recorrida (estadística)
  }

  get dirX() { return Math.cos(this.facing); }
  get dirZ() { return Math.sin(this.facing); }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get u() { return this.x * this.team.dir; }
  get v() { return this.z * this.team.dir; }
  get capsuleRadius() { return clamp(0.34 + ((this.a.fuerza - 65) / 35) * 0.03, 0.30, 0.39); }
  get capsuleHeight() { return 1.78 * (this.data.height || 1) * clamp(0.75 + 0.25 * this.comHeight, 0.72, 1); }
  get mass() { return 66 + this.a.fuerza * 0.19 + ((this.data.height || 1) - 1) * 42; }

  replaceWith(playerData, benchLookIdx = -1) {
    this.data = playerData;
    this.a = { ...playerData.attrs };
    this.stamina = 1;
    this.fatigue = 0;
    this.anaerobicDebt = 0;
    this.sprintLocked = false;
    this.localGrip = 1;
    this.comHeight = 1;
    this.rebalanceT = 0;
    this.mistakeShakeT = 0;
    this.yellow = 0;
    this.sentOff = false;
    this.crampT = 0;
    this.crampCd = 0;
    this.cooldownControl = 0;
    this.cooldownTackle = 0;
    this.cooldownFeint = 0;
    this.feintT = 0;
    this.feintDur = 0;
    this.feintKind = '';
    this.knockOnT = 0;
    this.trapT = 0;
    this.trapDur = 0;
    this.agile = false;
    this.imbalanceT = 0;
    this.imbalanceVx = 0;
    this.imbalanceVz = 0;
    this.cooldownBump = 0;
    this.dist = 0;
    this.benchLookIdx = benchLookIdx;
  }

  /** Velocidad punta actual (la resistencia anaeróbica y la fatiga acumulada la reducen). */
  topSpeed() {
    const base = 5.15 + (4.35 * this.a.ritmo) / 100;
    const surface = this.surface === 'nieve' ? 0.88 : this.surface === 'lluvia' ? 0.97 : 1;
    const cramp = this.crampT > 0 ? 0.72 : 1;
    const stamFactor = 0.67 + 0.33 * Math.pow(this.stamina, 0.72);
    const fatFactor = clamp(1 - 0.16 * this.fatigue - 0.08 * this.anaerobicDebt, 0.72, 1);
    const rebal = this.rebalanceT > 0 ? clamp(1 - this.rebalanceT * 0.42, 0.52, 1) : 1;
    return base * surface * cramp * stamFactor * fatFactor * rebal;
  }

  accel() {
    const base = 8.5 + (9 * this.a.aceleracion) / 100;
    const stam = 0.72 + 0.28 * this.stamina;
    const fat = clamp(1 - 0.18 * this.fatigue - 0.08 * this.anaerobicDebt, 0.68, 1);
    const rebal = this.rebalanceT > 0 ? clamp(1 - this.rebalanceT * 0.52, 0.45, 1) : 1;
    return base * stam * fat * rebal;
  }

  setState(state, dur = 0, aux = 0) {
    this.state = state;
    this.stateT = 0;
    this.stateDur = dur;
    this.aux = aux;
    if (state !== 'kick' && state !== 'throw') this.pending = null;
    if (state !== 'jump') this.manualJump = false;
  }

  place(x, z, facing) {
    this.x = x; this.z = z; this.y = 0;
    this.vx = 0; this.vz = 0;
    if (facing !== undefined) this.facing = facing;
    this.intent.mx = 0; this.intent.mz = 0; this.intent.speed = 0; this.intent.sprint = false; this.intent.face = null;
    if (this.state !== 'free') this.setState('free');
    this.pending = null;
    this.queued = null;
    this.shielding = false;
    this.agile = false;
    this.holdHigh = false;
    this.feintT = 0;
    this.feintDur = 0;
    this.feintKind = '';
    this.knockOnT = 0;
    this.trapT = 0;
    this.trapDur = 0;
    this.softTouchT = 0;
    this.quickPassFollow = false;
    this.imbalanceT = 0;
    this.imbalanceVx = 0;
    this.imbalanceVz = 0;
    this.rebalanceT = 0;
    this.mistakeShakeT = 0;
    this.comHeight = 1;
    this.sprintLocked = false;
    this.cooldownBump = 0;
  }

  stop() {
    const it = this.intent;
    it.mx = 0; it.mz = 0; it.speed = 0; it.sprint = false;
  }

  /** Movimiento con aceleración, frenada, transferencia de peso e inercia natural en los giros. */
  locomote(dt, limit, hasBall) {
    const it = this.intent;
    let mx = it.mx, mz = it.mz, target = 0;
    const len = Math.hypot(mx, mz);
    let sprinting = false;
    let sharpTurnCut = 0;
    const currentSpeed = Math.hypot(this.vx, this.vz);
    if (this.stamina < 0.05) this.sprintLocked = true;
    else if (this.stamina > 0.15) this.sprintLocked = false;
    if (len > 1e-3 && !this.fixed) {
      mx /= len; mz /= len;
      const top = this.topSpeed();
      sprinting = it.sprint && !this.sprintLocked && this.stamina > 0.04 && this.rebalanceT < 0.25;
      const requested = clamp(it.speed, 0, 1);
      const sprintTarget = sprinting ? 1 : 0;
      this.sprintBlend += (sprintTarget - this.sprintBlend) * (1 - Math.exp(-(sprinting ? 7.5 : 9.5) * dt));
      // Zancada progresiva y control corporal según velocidad y regate
      const runSpeed = top * (0.64 + 0.36 * this.sprintBlend) * (this.knockOnT > 0 ? 1.07 : 1);
      target = runSpeed * requested * limit;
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
      if (this.imbalanceT > 0) target *= 0.82;
      const alignment = currentSpeed > 0.15 ? (this.vx * mx + this.vz * mz) / currentSpeed : 1;
      // Limitación física de cambios de dirección a alta velocidad:
      // impide giros bruscos de 180° a sprint máximo; exige desacelerar y plantar pie de apoyo.
      const alignW = Math.max(0, Math.min(1, (alignment + 0.35) / 1.05));
      const alignCurve = alignW * alignW * (3 - 2 * alignW);
      target *= 0.66 + alignCurve * 0.34;
      if (alignment < 0.38 && currentSpeed > 4.4 && this.feintT <= 0) {
        sharpTurnCut = Math.max(0, (0.38 - alignment) / 1.38) * Math.min(1, (currentSpeed - 4.4) / 3.8);
        const plantRate = (hasBall ? 4.8 : 4.2) * sharpTurnCut * clamp(this.localGrip, 0.72, 1.05);
        const damp = Math.exp(-plantRate * dt);
        this.vx *= damp;
        this.vz *= damp;
        if (sharpTurnCut > 0.52 && this.localGrip < 0.85 && this.imbalanceT <= 0.02) {
          this.imbalanceT = Math.max(this.imbalanceT, 0.15 * sharpTurnCut);
        }
        // Restringe giro instantáneo de la velocidad deseada en pleno sprint
        if (currentSpeed > 6.2 && alignment < -0.25) {
          const vnX = this.vx / currentSpeed, vnZ = this.vz / currentSpeed;
          mx = mx * 0.58 + vnX * 0.42;
          mz = mz * 0.58 + vnZ * 0.42;
          const ml = Math.hypot(mx, mz) || 1;
          mx /= ml; mz /= ml;
        }
      }
    }
    if (len <= 1e-3 || this.fixed) {
      this.sprintBlend += (0 - this.sprintBlend) * (1 - Math.exp(-9 * dt));
    }
    const dvx = mx * target - this.vx, dvz = mz * target - this.vz;
    const dv = Math.hypot(dvx, dvz);
    let braking = false;
    if (dv > 1e-5) {
      braking = target < 1e-3 || this.vx * dvx + this.vz * dvz < 0;
      const postSpeed = Math.hypot(this.vx, this.vz);
      const alignment = postSpeed > 0.15 ? (this.vx * mx + this.vz * mz) / postSpeed : 1;
      const alignW = Math.max(0, Math.min(1, (alignment + 0.25) / 0.95));
      const comTurnBonus = 1 + (1 - this.comHeight) * 0.38;
      const turnBoost = (this.shielding && !hasBall) || (this.agile && hasBall)
        ? 1.56
        : (1 + (1 - alignW) * 0.30) * comTurnBonus;
      const sprintAccel = sprinting ? 1.10 : 1;
      const baseGrip = this.surface === 'nieve' ? 0.78 : this.surface === 'lluvia' ? 0.88 : 1;
      const grip = baseGrip * clamp(this.localGrip, 0.72, 1.04);
      const controlBrake = hasBall ? 0.86 + (this.a.control / 100) * 0.14 : 1;
      const sprintBrake = sprinting && alignment < 0.7 ? 0.78 : 1;
      const a = (braking ? (13.8 + (8.2 * this.a.aceleracion) / 100) * controlBrake * sprintBrake : this.accel() * turnBoost * sprintAccel) * grip;
      if (target < 1e-3 && postSpeed < 1.35) {
        const settle = Math.exp(-10.5 * dt);
        this.vx *= settle;
        this.vz *= settle;
        if (Math.hypot(this.vx, this.vz) < 0.04) { this.vx = 0; this.vz = 0; }
      } else {
        const step = Math.min(dv, a * dt);
        this.vx += (dvx / dv) * step;
        this.vz += (dvz / dv) * step;
      }
    }
    const sp = this.speed;
    this.pace = sp < 0.35 ? 'idle' : sp < 3.2 ? 'walk' : sp < 6.1 ? 'jog' : 'sprint';
    // Centro de masa dinámico: baja al frenar, recortar o proteger balón para estabilizar el cuerpo
    const targetCom = this.shielding ? 0.77
      : (sharpTurnCut > 0.2 || (braking && sp > 3.2)) ? clamp(0.92 - Math.max(sharpTurnCut, sp / 12) * 0.18, 0.74, 0.94)
        : (this.agile && hasBall) ? 0.85
          : (this.rebalanceT > 0 ? 0.80 : 1.0);
    this.comHeight += (targetCom - this.comHeight) * (1 - Math.exp(-10 * dt));

    // Resistencia anaeróbica realista: esprintar a lo largo del campo agota y obliga a dosificar
    if (sprinting && sp > 3.8) {
      const drainBase = 0.165 - (0.072 * this.a.resistencia) / 100;
      const load = (0.72 + this.sprintBlend * 0.45) * (hasBall ? 1.08 : 1.0) * (this.surface === 'nieve' ? 1.15 : 1.0);
      const cutCost = sharpTurnCut * 0.045;
      this.stamina = Math.max(0, this.stamina - dt * (drainBase * load + cutCost));
      this.anaerobicDebt = Math.min(1, this.anaerobicDebt + dt * 0.085);
    } else if (sp > 5.0) {
      this.stamina = Math.max(0, this.stamina - dt * (0.012 + sharpTurnCut * 0.025));
      this.anaerobicDebt = Math.max(0, this.anaerobicDebt - dt * 0.012);
    } else {
      const recRate = sp < 0.6 ? 0.058 : sp < 3.0 ? 0.036 : 0.012;
      this.stamina = Math.min(1, this.stamina + dt * recRate * (1 - 0.52 * this.fatigue));
      this.anaerobicDebt = Math.max(0, this.anaerobicDebt - dt * (sp < 2.5 ? 0.055 : 0.022));
    }

    // Giro progresivo del cuerpo limitado por velocidad lineal
    let want = null;
    if (it.face !== null) want = it.face;
    else if (sp > 0.45) want = Math.atan2(this.vz, this.vx);
    if (want !== null) {
      const spNorm = clamp(sp / 7.8, 0, 1);
      const baseRate = this.agile && hasBall ? 16.5 : this.shielding && !hasBall ? 14.0 : (13.6 - 7.4 * spNorm);
      this.turnToward(want, baseRate + (this.a.control / 100) * 2.4, dt, true);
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
    if (this.cooldownControl > 0) this.cooldownControl -= dt;
    if (this.cooldownTackle > 0) this.cooldownTackle -= dt;
    if (this.cooldownFeint > 0) this.cooldownFeint -= dt;
    if (this.knockOnT > 0) this.knockOnT = Math.max(0, this.knockOnT - dt);
    if (this.trapT > 0) this.trapT = Math.max(0, this.trapT - dt);
    if (this.softTouchT > 0) this.softTouchT = Math.max(0, this.softTouchT - dt);
    if (this.rebalanceT > 0) this.rebalanceT = Math.max(0, this.rebalanceT - dt);
    if (this.mistakeShakeT > 0) this.mistakeShakeT = Math.max(0, this.mistakeShakeT - dt);
    if (this.feintT > 0) {
      this.feintT -= dt;
      if (this.feintT <= 0) {
        this.feintKind = '';
        if (this.state === 'free') this.aux = 0;
      }
    }
    if (this.crampT > 0) this.crampT = Math.max(0, this.crampT - dt);
    if (this.crampCd > 0) this.crampCd = Math.max(0, this.crampCd - dt);
    if (this.cooldownBump > 0) this.cooldownBump = Math.max(0, this.cooldownBump - dt);
    if (this.imbalanceT > 0) {
      this.imbalanceT = Math.max(0, this.imbalanceT - dt);
      if (this.imbalanceT > 0.22) this.rebalanceT = Math.max(this.rebalanceT, 0.34);
      const decay = Math.exp(-7.5 * dt);
      this.vx += this.imbalanceVx * dt * 2.4;
      this.vz += this.imbalanceVz * dt * 2.4;
      this.imbalanceVx *= decay;
      this.imbalanceVz *= decay;
    }
    if (this.state === 'slide' || this.state === 'down') {
      this.comHeight += (0.65 - this.comHeight) * (1 - Math.exp(-12 * dt));
    } else if (this.state === 'tackle') {
      this.comHeight += (0.76 - this.comHeight) * (1 - Math.exp(-12 * dt));
    } else if (this.state !== 'free') {
      this.comHeight += (0.98 - this.comHeight) * (1 - Math.exp(-8 * dt));
    }
    if (match.live && !this.isGK && this.crampCd <= 0 && this.fatigue > 0.72 && this.stamina < 0.08 && match.rng.chance(dt * 0.08)) {
      this.crampT = 4.5;
      this.crampCd = 45;
      match.emit('cramp', { player: this });
    }
    if (this.queued && (this.queued.t -= dt) <= 0) this.queued = null;
    const hasBall = match.ball.owner === this;
    const p = this.stateDur > 0 ? this.stateT / this.stateDur : 1;

    switch (this.state) {
      case 'free':
        this.locomote(dt, 1, hasBall);
        break;
      case 'hold':
        this.locomote(dt, 0.45, false);
        break;
      case 'celeb':
        this.locomote(dt, 0.8, false);
        break;
      case 'stun':
        this.locomote(dt, 0.34, false);
        if (p >= 1) this.setState('free');
        break;
      case 'kick':
      case 'throw': {
        const keep = this.intent.face;
        const releaseDone = !this.pending;
        const followOut = this.state === 'kick' && releaseDone && p > 0.62;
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
        if (this.state === 'kick' && this.quickPassFollow && releaseDone && p > 0.66) {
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
        // Impulso realista: apoyo rápido -> estocada explosiva -> frenada
        const peak = 5.4 + (this.a.aceleracion / 100) * 1.8;
        const sp = p < 0.16 ? peak * 0.45 : p < 0.56 ? peak : peak * Math.max(0.12, 1 - (p - 0.56) * 1.9);
        this.vx = Math.cos(this.tackleDir) * sp;
        this.vz = Math.sin(this.tackleDir) * sp;
        this.facing = this.tackleDir;
        if (!this.tackleResolved && p > 0.14 && p < 0.82) resolveTackle(match, this);
        if (p >= 1) {
          this.cooldownTackle = Math.max(this.cooldownTackle, 0.35);
          this.setState('free');
        }
        break;
      }
      case 'slide': {
        const wet = this.surface === 'lluvia' ? 1.12 : this.surface === 'nieve' ? 0.94 : 1;
        const sp = (8.4 * wet) * Math.pow(Math.max(0, 1 - p), 1.08);
        this.vx = Math.cos(this.tackleDir) * sp;
        this.vz = Math.sin(this.tackleDir) * sp;
        this.facing = this.tackleDir;
        if (!this.tackleResolved && p > 0.08 && p < 0.78) resolveTackle(match, this);
        if (p >= 1) {
          this.cooldownTackle = Math.max(this.cooldownTackle, 0.48);
          this.setState('down', 0.62, 1);
        }
        break;
      }
      case 'down': {
        const damp = Math.exp(-5.5 * dt);
        this.vx *= damp;
        this.vz *= damp;
        if (p >= 1) {
          this.rebalanceT = Math.max(this.rebalanceT, this.aux === 1 ? 0.48 : 0.62);
          this.setState('free');
        }
        break;
      }
      case 'jump': {
        this.y = 4 * this.jumpH * p * (1 - p);
        const drag = this.aux === 2 ? 0.88 : 1.3;
        this.vx *= Math.max(0, 1 - drag * dt);
        this.vz *= Math.max(0, 1 - drag * dt);
        if (this.intent.face !== null) this.turnToward(this.intent.face, 4.8, dt);
        else if (this.intent.mx || this.intent.mz) this.turnToward(Math.atan2(this.intent.mz, this.intent.mx), 3.6, dt);
        if (p >= 1) {
          this.y = 0;
          this.manualJump = false;
          this.setState('free');
        }
        break;
      }
      case 'dive': {
        // Impulso progresivo -> arco parabólico aéreo -> caída amortiguada con deslizamiento sobre el césped
        const d = this.dive, pc = Math.max(0.18, Math.min(0.85, d.pc));
        let k, sp;
        if (p < pc) {
          const u = p / pc;
          const ramp = p < 0.14 ? (0.45 + 0.55 * Math.sin((p / 0.14) * Math.PI * 0.5)) : 1;
          k = Math.sin(u * Math.PI * 0.5);
          sp = ramp;
        } else {
          const q = Math.min(1, (p - pc) / (1 - pc));
          k = Math.pow(Math.cos(q * Math.PI * 0.5), 0.92);
          sp = 1 - 0.52 * q * q;
        }
        this.vx = d.vx * sp;
        this.vz = d.vz * sp;
        this.y = d.h * k;
        if (p >= 1) {
          this.y = 0;
          const collapse = this.aux === 0 && d.h < 0.15;
          this.setState('down', collapse ? 0.52 : 0.6, collapse ? 4 : (d.side > 0 ? 2 : 3));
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
    const sp = this.speed;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.dist += sp * dt;
    this.stride = clamp(sp / Math.max(0.1, this.topSpeed()), 0, 1);
    this.runPhase += (sp * dt * Math.PI) / (0.78 - this.sprintBlend * 0.13 + 0.1 * sp);
    const lx = PITCH.HL + 4.5, lz = PITCH.HW + 3.8;
    if (this.x > lx) this.x = lx; else if (this.x < -lx) this.x = -lx;
    if (this.z > lz) this.z = lz; else if (this.z < -lz) this.z = -lz;
  }
}
