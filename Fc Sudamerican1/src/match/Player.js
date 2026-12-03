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
    this.sprintBlend = 0;
    this.stride = 0;
    this.pace = 'idle';
    this.surface = 'soleado';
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
    this.crampT = 0;
    this.crampCd = 0;
    this.benchLookIdx = -1;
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
    this.stamina = 1;
    this.fatigue = 0;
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
    this.dist = 0;
    this.benchLookIdx = benchLookIdx;
  }

  /** Velocidad punta actual (el cansancio la reduce). */
  topSpeed() {
    const base = 5.15 + (4.35 * this.a.ritmo) / 100;
    const surface = this.surface === 'nieve' ? 0.88 : this.surface === 'lluvia' ? 0.97 : 1;
    const cramp = this.crampT > 0 ? 0.72 : 1;
    return base * surface * cramp * (0.82 + 0.18 * Math.pow(this.stamina, 0.6)) * (1 - 0.08 * this.fatigue);
  }

  accel() {
    return 8.5 + (9 * this.a.aceleracion) / 100;
  }

  setState(state, dur = 0, aux = 0) {
    this.state = state;
    this.stateT = 0;
    this.stateDur = dur;
    this.aux = aux;
    if (state !== 'kick' && state !== 'throw') this.pending = null;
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
  }

  stop() {
    const it = this.intent;
    it.mx = 0; it.mz = 0; it.speed = 0; it.sprint = false;
  }

  /** Movimiento con aceleración, frenada e inercia en los giros. */
  locomote(dt, limit, hasBall) {
    const it = this.intent;
    let mx = it.mx, mz = it.mz, target = 0;
    const len = Math.hypot(mx, mz);
    let sprinting = false;
    if (len > 1e-3 && !this.fixed) {
      mx /= len; mz /= len;
      const top = this.topSpeed();
      sprinting = it.sprint && this.stamina > 0.04;
      const requested = clamp(it.speed, 0, 1);
      const sprintTarget = sprinting ? 1 : 0;
      this.sprintBlend += (sprintTarget - this.sprintBlend) * Math.min(1, dt * (sprinting ? 8 : 10));
      // Conducir a máxima velocidad exige más control corporal y zancada progresiva.
      const runSpeed = top * (0.66 + 0.34 * this.sprintBlend) * (this.knockOnT > 0 ? 1.07 : 1);
      target = runSpeed * requested * limit;
      if (hasBall) {
        const control = this.a.control / 100;
        const dribble = this.a.regate / 100;
        target *= 0.87 + dribble * 0.13;
        if (sprinting) target *= 0.94 + control * 0.06;
      }
      if (this.agile && hasBall && !this.shielding) {
        target = Math.min(target, 4.95);
      } else if (this.shielding) {
        target = Math.min(target, hasBall ? 2.4 : 4.65);
      }
      if (this.trapT > 0) target *= 0.84;
      const currentSpeed = Math.hypot(this.vx, this.vz);
      const alignment = currentSpeed > 0.1 ? (this.vx * mx + this.vz * mz) / currentSpeed : 1;
      if (alignment < 0.5) target *= 0.78 + Math.max(0, alignment) * 0.22;
      // Frenada de apoyo realista al recortar bruscamente a alta velocidad
      if (alignment < 0.2 && currentSpeed > 4.2 && this.feintT <= 0) {
        const plantDamp = Math.max(0.84, 1 - dt * (hasBall ? 3.2 : 2.6));
        this.vx *= plantDamp;
        this.vz *= plantDamp;
      }
    }
    if (len <= 1e-3 || this.fixed) {
      this.sprintBlend += (0 - this.sprintBlend) * Math.min(1, dt * 10);
    }
    const dvx = mx * target - this.vx, dvz = mz * target - this.vz;
    const dv = Math.hypot(dvx, dvz);
    if (dv > 1e-5) {
      const braking = target < 1e-3 || this.vx * dvx + this.vz * dvz < 0;
      const currentSpeed = Math.hypot(this.vx, this.vz);
      const alignment = currentSpeed > 0.1 ? (this.vx * mx + this.vz * mz) / currentSpeed : 1;
      const turnBoost = (this.shielding && !hasBall) || (this.agile && hasBall) ? 1.48 : (target > 0 && alignment < 0.35 ? 1.28 : 1);
      const sprintAccel = sprinting ? 1.1 : 1;
      const grip = this.surface === 'nieve' ? 0.78 : this.surface === 'lluvia' ? 0.88 : 1;
      const controlBrake = hasBall ? 0.86 + (this.a.control / 100) * 0.14 : 1;
      const sprintBrake = sprinting && alignment < 0.7 ? 0.78 : 1;
      const a = (braking ? (14.5 + (8.5 * this.a.aceleracion) / 100) * controlBrake * sprintBrake : this.accel() * turnBoost * sprintAccel) * grip;
      const step = Math.min(dv, a * dt);
      this.vx += (dvx / dv) * step;
      this.vz += (dvz / dv) * step;
    }
    const sp = this.speed;
    this.pace = sp < 0.35 ? 'idle' : sp < 3.2 ? 'walk' : sp < 6.1 ? 'jog' : 'sprint';
    if (sprinting && sp > 5) {
      this.stamina = Math.max(0, this.stamina - dt * (0.072 - (0.044 * this.a.resistencia) / 100) * (0.85 + this.sprintBlend * 0.3));
    } else {
      this.stamina = Math.min(1, this.stamina + dt * (sp < 2 ? 0.05 : 0.026) * (1 - 0.4 * this.fatigue));
    }
    // Orientación del cuerpo e inclinación natural en giros cerrados
    let want = null;
    if (it.face !== null) want = it.face;
    else if (sp > 0.55) want = Math.atan2(this.vz, this.vx);
    let turnErr = 0;
    if (want !== null) {
      turnErr = angDiff(this.facing, want);
      const baseRate = this.agile && hasBall ? 17.2 : this.shielding && !hasBall ? 14.5 : (sp > 6.2 ? 8.2 : sp > 3 ? 11.4 : 15);
      this.turnToward(want, baseRate + (this.a.control / 100) * 2.2, dt);
    }
    if (this.state === 'free' && this.feintT <= 0) {
      if (!this.shielding && sp > 3.1 && Math.abs(turnErr) > 0.18) {
        this.aux = turnErr < 0 ? -1 : -2;
      } else {
        this.aux = 0;
      }
    }
    if (this.feintT > 0 && this.state === 'free') {
      const boost = this.feintT > 0.22 ? 1 + dt * 0.65 : Math.max(0.93, 1 - dt * 0.35);
      this.vx *= boost;
      this.vz *= boost;
    }
  }

  turnToward(angle, rate, dt) {
    const d = angDiff(this.facing, angle);
    const step = rate * dt;
    this.facing += clamp(d, -step, step);
  }

  update(dt, match) {
    this.stateT += dt;
    if (this.cooldownControl > 0) this.cooldownControl -= dt;
    if (this.cooldownTackle > 0) this.cooldownTackle -= dt;
    if (this.cooldownFeint > 0) this.cooldownFeint -= dt;
    if (this.knockOnT > 0) this.knockOnT = Math.max(0, this.knockOnT - dt);
    if (this.trapT > 0) this.trapT = Math.max(0, this.trapT - dt);
    if (this.feintT > 0) {
      this.feintT -= dt;
      if (this.feintT <= 0) {
        this.feintKind = '';
        if (this.state === 'free') this.aux = 0;
      }
    }
    if (this.crampT > 0) this.crampT = Math.max(0, this.crampT - dt);
    if (this.crampCd > 0) this.crampCd = Math.max(0, this.crampCd - dt);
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
        this.intent.face = this.kickAngle;
        this.locomote(dt, this.state === 'throw' ? 0 : 0.56, hasBall);
        this.intent.face = keep;
        if (this.pending && this.stateT >= this.pending.at) {
          const fn = this.pending.fn;
          this.pending = null;
          fn();
        }
        if (p >= 1 && this.state !== 'free') this.setState('free');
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
        this.vx *= Math.max(0, 1 - 6 * dt);
        this.vz *= Math.max(0, 1 - 6 * dt);
        if (p >= 1) this.setState('free');
        break;
      }
      case 'jump': {
        this.y = 4 * this.jumpH * p * (1 - p);
        const drag = this.aux === 2 ? 0.9 : 1.35;
        this.vx *= Math.max(0, 1 - drag * dt);
        this.vz *= Math.max(0, 1 - drag * dt);
        if (p >= 1) {
          this.y = 0;
          this.setState('free');
        }
        break;
      }
      case 'dive': {
        // Vuela hasta el punto de contacto (pc) y después cae
        const d = this.dive, pc = d.pc;
        let k, sp;
        if (p < pc) { k = Math.sin((p / pc) * Math.PI * 0.5); sp = 1; }
        else { const q = Math.min(1, (p - pc) / (1 - pc)); k = Math.cos(q * Math.PI * 0.5); sp = 1 - q; }
        this.vx = d.vx * sp;
        this.vz = d.vz * sp;
        this.y = d.h * k;
        if (p >= 1) {
          this.y = 0;
          this.setState('down', 0.55, d.side > 0 ? 2 : 3);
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
