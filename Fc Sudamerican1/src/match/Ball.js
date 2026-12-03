// El balón: objeto físico independiente. Cuando un jugador lo conduce no va
// "pegado": se le empuja por delante con toques y puede perderse en los giros.

import { BALL, PITCH } from '../core/Config.js';
import { stepBall, collideGoal } from './Physics.js';

const R = BALL.R;
const PRED_N = 40;
const PRED_DT = 0.1;

export class Ball {
  constructor() {
    this.pred = { n: PRED_N, dt: PRED_DT, x: new Float32Array(PRED_N), y: new Float32Array(PRED_N), z: new Float32Array(PRED_N) };
    this.predTick = -1;
    this.kickId = 0;
    this.surface = 'soleado';
    this.reset(0, 0);
  }

  reset(x, z) {
    this.x = x; this.y = R; this.z = z;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.spinY = 0; this.lift = 0;
    this.owner = null;          // jugador que lo controla
    this.held = false;          // en las manos (portero o saque de banda)
    this.frozen = false;        // colocado para un saque
    this.inNet = 0;
    this.entering = false;
    this.hit = 0;
    this.lastTouch = null;      // último jugador que lo tocó
    this.lastKicker = null;     // último que lo golpeó voluntariamente
    this.kickTime = -99;
    this.kickType = null;       // pass, through, lob, cross, shot, clear, header, throw, tackle...
    this.passTarget = null;     // destinatario previsto
    this.shot = null;           // datos del tiro en curso
    this.offside = null;        // jugadores en fuera de juego en el momento del pase
    this.predTick = -1;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy, this.vz);
  }

  get free() {
    return !this.owner;
  }

  /** Paso de simulación. match recibe los avisos de bote / poste / red. */
  update(dt, match) {
    if (this.owner) {
      this.followOwner(dt);
      return;
    }
    if (this.frozen) {
      this.vx = this.vy = this.vz = 0;
      return;
    }
    const n = 4, h = dt / n;
    const limX = PITCH.HL + PITCH.MARGIN_X - 0.6, limZ = PITCH.HW + PITCH.MARGIN_Z - 0.6;
    for (let i = 0; i < n; i++) {
      const px = this.x, py = this.y, pz = this.z;
      const bounce = stepBall(this, h, this.surface);
      if (bounce > 2.2) match.onBallBounce(bounce);
      const g = collideGoal(this, px, py, pz);
      if (g) match.onBallFrame(g, this.hit);
      // Vallas publicitarias
      if (Math.abs(this.x) > limX && this.y < 1.1 && !this.inNet) {
        this.x = Math.sign(this.x) * limX;
        this.vx *= -0.42;
        this.vz *= 0.92;
      }
      if (Math.abs(this.z) > limZ && this.y < 1.1) {
        this.z = Math.sign(this.z) * limZ;
        this.vz *= -0.42;
        this.vx *= 0.92;
      }
    }
  }

  /** Conducción: el balón persigue un punto por delante del pie del jugador. */
  followOwner(dt) {
    const o = this.owner;
    if (this.held) {
      const f = o.facing;
      const h = o.data.height || 1;
      let tx, ty, tz;
      if (o.state === 'dive' && o.dive) {
        const prog = o.stateDur > 0 ? Math.min(1, o.stateT / o.stateDur) : 0.5;
        if (o.aux === 0) {
          tx = o.x + Math.cos(f) * 0.54;
          tz = o.z + Math.sin(f) * 0.54;
          ty = Math.max(R, o.y + 0.24 * h);
        } else {
          const pc = Math.max(0.2, o.dive.pc || 0.6);
          const reachIn = Math.min(1, prog / pc);
          const tuck = prog > 0.65 ? Math.min(1, (prog - 0.65) / 0.35) : 0;
          const ext = reachIn * (1 - 0.38 * tuck);
          tx = o.x + Math.cos(f) * 0.22;
          tz = o.z + o.dive.side * (0.46 + 0.44 * ext);
          ty = Math.max(R, o.y + (0.34 + 0.14 * ext) * h);
        }
      } else if (o.state === 'down' && o.aux >= 2) {
        const prog = o.stateDur > 0 ? Math.min(1, o.stateT / o.stateDur) : 1;
        const r = prog * prog * (3 - 2 * prog);
        const reach = 0.38 - 0.02 * r;
        tx = o.x + Math.cos(f) * reach;
        tz = o.z + Math.sin(f) * reach;
        ty = Math.max(R, o.y + (0.28 + 0.84 * r) * h);
      } else {
        const high = o.state === 'throw' || o.holdHigh;
        const reach = high ? 0.12 : 0.36;
        tx = o.x + Math.cos(f) * reach;
        tz = o.z + Math.sin(f) * reach;
        ty = o.y + (high ? 2.02 : 1.12) * h;
      }
      const dist = Math.hypot(tx - this.x, ty - this.y, tz - this.z);
      const k = (dt <= 0 || dist > 2.2) ? 1 : (1 - Math.exp(-28 * dt));
      this.x += (tx - this.x) * k;
      this.y += (ty - this.y) * k;
      this.z += (tz - this.z) * k;
      this.vx = o.vx; this.vy = 0; this.vz = o.vz;
      return;
    }
    const sp = o.speed;
    const sprinting = o.intent.sprint && o.sprintBlend > 0.55 && sp > 5.2;
    const strideSin = Math.sin(o.runPhase * 2);
    const touch = 0.5 + 0.5 * strideSin;
    let tx, tz, ty = R;
    const fx = Math.cos(o.facing), fz = Math.sin(o.facing);
    if (o.shielding && o.shieldX !== undefined) {
      tx = o.x + o.shieldX * 0.5;
      tz = o.z + o.shieldZ * 0.5;
    } else if (o.trapT > 0 && o.state === 'free') {
      const dur = o.trapDur || 0.34;
      const tp = Math.max(0, Math.min(1, 1 - o.trapT / dur));
      const lead = 0.26 + tp * 0.28;
      tx = o.x + fx * lead;
      tz = o.z + fz * lead;
      ty = R + Math.pow(1 - tp, 1.45) * 0.92;
    } else if (o.feintT > 0 && o.state === 'free' && o.aux >= 1 && o.aux <= 7) {
      const dur = o.feintDur || 0.5;
      const p = Math.max(0, Math.min(1, 1 - o.feintT / dur));
      const side = o.feintSide || 1;
      let lead = 0.42 + sp * 0.05;
      let lat = 0;
      if (o.aux === 1) { // Recorte / Amago
        lead = 0.38 + p * 0.25;
        lat = side * Math.sin(p * Math.PI) * 0.34;
      } else if (o.aux === 2) { // Bicicleta (Stepovers)
        lead = 0.46 + sp * 0.05;
        lat = Math.sin(p * Math.PI * 3) * 0.14;
      } else if (o.aux === 3) { // Elástico: afuera -> adentro rápido
        lead = 0.42 + p * 0.22;
        lat = side * (p < 0.45 ? (p / 0.45) * 0.34 : 0.34 - ((p - 0.45) / 0.55) * 0.62);
      } else if (o.aux === 4) { // Ruleta 360: gira alrededor del cuerpo
        const ang = o.facing + side * p * Math.PI * 2;
        tx = o.x + Math.cos(ang) * 0.34;
        tz = o.z + Math.sin(ang) * 0.34;
        lead = -1;
      } else if (o.aux === 5) { // La Croqueta: desplazamiento lateral limpio entre pies
        lead = 0.4 + p * 0.28;
        lat = side * (-0.28 + p * 0.66);
      } else if (o.aux === 6) { // Autopase / Sombrero / Rainbow flick
        const rainbow = o.feintKind === 'rainbow';
        lead = rainbow ? (0.36 + p * 0.88) : (0.45 + p * 0.68);
        ty = R + Math.sin(p * Math.PI) * (rainbow ? 1.15 : 0.72);
      } else if (o.aux === 7) { // Pisar balón / Drag-back
        lead = 0.2 + Math.sin(p * Math.PI) * 0.18;
        lat = side * p * 0.22;
      }
      if (lead >= 0) {
        tx = o.x + fx * lead - fz * lat;
        tz = o.z + fz * lead + fx * lat;
      }
    } else if (o.agile) {
      // Conducción técnica ágil (R1 / Finesse Dribble): toques ultracortos y cambios laterales rápidos
      const lead = 0.26 + sp * 0.045;
      const lat = Math.sin(o.runPhase * 1.35) * 0.125 * Math.min(1, sp / 1.5 + 0.35);
      tx = o.x + fx * lead - fz * lat;
      tz = o.z + fz * lead + fx * lat;
    } else {
      // Toques rítmicos sincronizados con la zancada + amortiguación en primer control
      const control = o.a.control / 100;
      const touchLead = sprinting ? 0.14 + (1 - control) * 0.17 : 0.072;
      const knockBoost = o.knockOnT > 0 ? 0.56 * (o.knockOnT / 0.38) : 0;
      const soft = o.softTouchT > 0;
      const lead = soft
        ? (0.32 + sp * 0.062)
        : (0.33 + sp * (sprinting ? 0.094 : 0.07) + touch * sp * touchLead + knockBoost);
      const latAmp = sprinting ? 0.048 : 0.092;
      const footSign = (o.data.number % 4 === 0) ? -1 : 1;
      const lat = (Math.sin(o.runPhase) * latAmp + footSign * 0.042) * Math.min(1, sp / 2.0);
      tx = o.x + fx * lead - fz * lat;
      tz = o.z + fz * lead + fx * lat;
      if (sp > 2.8 && !soft) ty = R + Math.max(0, strideSin) * 0.022 * Math.min(1, sp / 6.5);
    }
    const fastK = o.feintT > 0 || o.agile ? 21 : o.softTouchT > 0 ? (10.5 + o.a.control * 0.05) : (o.knockOnT > 0 ? 11.5 : 13.5 + o.a.regate * 0.13 - (sprinting ? 1.4 : 0));
    const k = 1 - Math.exp(-fastK * dt);
    const nx = this.x + (tx - this.x) * k, nz = this.z + (tz - this.z) * k;
    this.vx = (nx - this.x) / dt;
    this.vz = (nz - this.z) / dt;
    this.x = nx; this.z = nz;
    this.y = this.y + (ty - this.y) * (1 - Math.exp(-20 * dt));
    this.vy = 0;
    this.spinY = 0; this.lift = 0;
  }

  /** Trayectoria prevista del balón libre (muestras cada 0,1 s). Se cachea por tick. */
  predict(tick) {
    const p = this.pred;
    if (this.predTick === tick) return p;
    this.predTick = tick;
    const s = { x: this.x, y: this.y, z: this.z, vx: this.vx, vy: this.vy, vz: this.vz, spinY: this.spinY, lift: this.lift };
    const sub = 5, h = PRED_DT / sub;
    for (let i = 0; i < PRED_N; i++) {
      p.x[i] = s.x; p.y[i] = s.y; p.z[i] = s.z;
      for (let k = 0; k < sub; k++) stepBall(s, h);
    }
    return p;
  }
}
