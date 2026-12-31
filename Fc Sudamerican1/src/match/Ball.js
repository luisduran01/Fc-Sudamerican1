// El balón: objeto físico independiente. Cuando un jugador lo conduce no va
// "pegado": se le empuja por delante con toques y puede perderse en los giros.

import { BALL, PITCH, FUTSAL_PITCH, getBallProfile } from '../core/Config.js';
import { stepBall, collideGoal, predictTrajectory, applyPostBounceSpinRecovery } from './Physics.js';
import { solvePassGuidanceArr, solveAeroKnuckleDragArr } from './PhysicsBridge.js';
import { computeDribbleTouchOffset } from './BallPhysics.js';

const R = BALL.R;
const PRED_N = 40;
const PRED_DT = 0.1;
const _guidOut = new Float64Array(3);
const _knuckleOut = new Float64Array(6);

export class Ball {
  constructor(isFutsal = false) {
    this.pred = { n: PRED_N, dt: PRED_DT, x: new Float32Array(PRED_N), y: new Float32Array(PRED_N), z: new Float32Array(PRED_N) };
    this.predTick = -1;
    this.kickId = 0;
    this.surface = 'soleado';
    this.turf = 'auto';
    this.isFutsal = !!isFutsal;
    this.profile = getBallProfile(this.isFutsal);
    this.wind = { x: 0, z: 0, phase: 0 };
    this.altitudeKm = 0;
    this.tempC = 20;
    this.netRipple = 0;
    this.gravityScale = 1;
    this.radiusScale = 1;
    this.stylePhysics = { spinMul: 1, dragMul: 1, bounceMul: 1, powerMul: 1 };
    this.reset(0, 0);
  }

  setFutsalMode(flag) {
    this.isFutsal = !!flag;
    this.profile = getBallProfile(this.isFutsal);
    if (this.isFutsal) {
      this.turf = 'parquet';
      this.wetness = 0;
    }
  }

  reset(x, z) {
    this.x = x; this.y = (this.profile ? this.profile.R : R); this.z = z;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.wx = 0; this.wy = 0; this.wz = 0;
    this.spinY = 0; this.lift = 0;
    this.owner = null;          // jugador que lo controla
    this.held = false;          // en las manos (portero o saque de banda)
    this.frozen = false;        // colocado para un saque
    this.inNet = 0;
    this.netRipple = 0;
    this.entering = false;
    this.hit = 0;
    this.lastTouch = null;      // último jugador que lo tocó
    this.lastKicker = null;     // último que lo golpeó voluntariamente
    this.kickTime = -99;
    this.lastDeflectTime = -99;
    this.lastDeflectBy = null;
    this.kickType = null;       // pass, through, lob, cross, shot, clear, header, throw, tackle...
    this.passTarget = null;     // destinatario previsto
    this.shot = null;           // datos del tiro en curso
    this.offside = null;        // jugadores en fuera de juego en el momento del pase
    this.lastPassOffsideClose = false; // jugada realmente al límite del fuera de juego
    this.lastKickSetPiece = null;      // tipo de saque del último golpeo (PENALTY, CORNER, etc.)
    this.predTick = -1;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy, this.vz);
  }

  get free() {
    return !this.owner;
  }

  /** Paso de simulación con sub-stepping adaptativo (evita túnel en tiros > 30 m/s y redes). */
  update(dt, match) {
    if (this.owner) {
      this.followOwner(dt);
      return;
    }
    if (this.frozen) {
      this.vx = this.vy = this.vz = 0;
      this.wx = this.wy = this.wz = 0;
      return;
    }
    const t = this.passTarget;
    if (t && match && t.state === 'free' && this.lastKicker && t.team === this.lastKicker.team) {
      const age = match.clock - this.kickTime;
      const isPass = this.kickType === 'pass' || this.kickType === 'through' || this.kickType === 'lob' || this.kickType === 'cross';
      if (isPass && age > 0.06 && age < 2.2) {
        const maxRate = (this.kickType === 'pass' || this.kickType === 'through') ? 1.45 : 0.85;
        solvePassGuidanceArr(this.x, this.z, this.vx, this.vz, t.x, t.z, t.vx, t.vz, maxRate, dt, _guidOut);
        if (_guidOut[2] !== 0) {
          this.vx = _guidOut[0];
          this.vz = _guidOut[1];
        }
      }
    }
    // Guardar posición previa para colisiones continuas barridas (evita túneles en tiros potentes)
    this.prevX = this.x;
    this.prevY = this.y;
    this.prevZ = this.z;
    const n = this.speed > 24 ? 10 : BALL.SUBSTEPS;
    const h = dt / n;
    const gScale = clampGravity(this.gravityScale);
    const rScale = this.radiusScale > 0 ? this.radiusScale : 1;
    const baseR = this.profile ? this.profile.R : R;
    const effR = baseR * rScale;
    const FP = this.isFutsal ? FUTSAL_PITCH : PITCH;
    const limX = FP.HL + FP.MARGIN_X - 0.6, limZ = FP.HW + FP.MARGIN_Z - 0.6;
    const onNetHit = match && match.onBallNetImpact
      ? (hx, hy, hz, hvx, hvy, hvz, ripple) => match.onBallNetImpact(hx, hy, hz, hvx, hvy, hvz, ripple)
      : null;
    // Absorción progresiva de agua en lluvia (en futsal indoor siempre 0)
    const isRain = !this.isFutsal && this.surface === 'lluvia';
    const matchProg = match && match.clock ? Math.min(1, match.clock / 180) : 0;
    const prevWet = this.wetness || 0;
    this.wetness = this.isFutsal
      ? 0
      : isRain
        ? Math.min(1, Math.max(prevWet + dt / 240, matchProg * 0.65))
        : Math.max(0, prevWet - dt / 180);
    for (let i = 0; i < n; i++) {
      const px = this.x, py = this.y, pz = this.z;
      let bounce = stepBall(this, h, this.surface, this.turf, this.wind, this.isFutsal);
      if (gScale !== 1 && this.y > effR + 0.01) {
        this.vy += (1 - gScale) * 9.81 * h;
      }
      if (rScale > 1.05 && this.y < effR) {
        this.y = effR;
        if (this.vy < -0.5) {
          bounce = Math.max(bounce, -this.vy);
          this.vy = -this.vy * 0.78;
        } else if (this.vy < 0) {
          this.vy = 0;
        }
      }
      const sp = this.stylePhysics;
      const altKm = this.isFutsal ? 0 : (this.altitudeKm || 0);
      const altFactor = altKm >= 1.8 ? Math.min(0.24, (altKm - 1.5) * 0.085) : 0;
      if ((sp && sp.dragMul !== 1) || altFactor > 0) {
        if (this.y > effR + 0.04) {
          const baseDrag = sp ? sp.dragMul : 1;
          const effDrag = Math.max(0.68, baseDrag * (1 - altFactor));
          if (effDrag !== 1) {
            const df = Math.exp(-(effDrag - 1) * 0.45 * h);
            this.vx *= df;
            this.vz *= df;
          }
        }
      }
      // Aerodinámica C++20: densidad por altitud/temperatura/humedad + crisis de arrastre + knuckleball
      if (!this.isFutsal && this.y > effR + 0.35) {
        const curSpdSq = this.vx * this.vx + this.vy * this.vy + this.vz * this.vz;
        if (curSpdSq > 196) {
          const tempAdj = 1 - (((Number.isFinite(this.tempC) ? this.tempC : 20) - 20) * 0.0032);
          const humidAdj = 1 - (this.wetness || 0) * 0.025;
          const airRho = Math.max(0.74, Math.min(1.16, (1 - altFactor * 0.9) * tempAdj * humidAdj));
          solveAeroKnuckleDragArr(
            this.x, this.y, this.z,
            this.vx, this.vy, this.vz,
            this.wx || 0, this.wy || 0, this.wz || 0,
            airRho, h, (match && match.clock) || 0, sp ? sp.dragMul : 1,
            _knuckleOut,
          );
          this.vx = _knuckleOut[0];
          this.vy = _knuckleOut[1];
          this.vz = _knuckleOut[2];
        }
      }
      if (bounce > 2.0 && !this.isFutsal) {
        // Micro-variación por orientación de costuras/paneles del balón (según fase angular real, no mapa)
        const seamPhase = (this.wx || 0) * 0.71 + (this.wy || 0) * 0.53 + (this.wz || 0) * 0.39 + (this.kickId || 0) * 1.618;
        const seamJ = Math.sin(seamPhase) * 0.018 * Math.min(1, bounce / 12);
        this.vx += seamJ * Math.sign(this.vz || 1);
        this.vz -= seamJ * Math.sign(this.vx || 1);
      }
      if (sp && bounce > 0.6 && sp.bounceMul !== 1 && this.vy > 0) {
        this.vy = Math.min(28, this.vy * sp.bounceMul);
      }
      if (bounce > 0.6) applyPostBounceSpinRecovery(this, bounce, this.surface, this.turf, this.isFutsal);
      if (bounce > 2.2) match.onBallBounce(bounce);
      const g = collideGoal(this, px, py, pz, onNetHit);
      if (g) match.onBallFrame(g, this.hit);
      // Vallas publicitarias: restitución + fricción tangencial con transferencia de spin
      if (Math.abs(this.x) > limX && this.y < 1.1 && !this.inNet) {
        const sgn = Math.sign(this.x);
        this.x = sgn * limX;
        if (this.vx * sgn > 0) {
          this.vx *= -0.42;
          this.vz *= 0.88;
          this.spinY = Math.max(-1.6, Math.min(1.6, (this.spinY || 0) - sgn * this.vz * 0.04));
          this.wy = this.spinY * 14.0;
        }
      }
      if (Math.abs(this.z) > limZ && this.y < 1.1) {
        const sgn = Math.sign(this.z);
        this.z = sgn * limZ;
        if (this.vz * sgn > 0) {
          this.vz *= -0.42;
          this.vx *= 0.88;
          this.spinY = Math.max(-1.6, Math.min(1.6, (this.spinY || 0) + sgn * this.vx * 0.04));
          this.wy = this.spinY * 14.0;
        }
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
      this.wx = 0; this.wy = 0; this.wz = 0;
      return;
    }
    const sp = o.speed;
    const effR = R * (this.radiusScale > 0 ? this.radiusScale : 1);
    const sprinting = o.intent.sprint && o.sprintBlend > 0.55 && sp > 5.2;
    const strideSin = Math.sin(o.runPhase * 2);
    const touch = 0.5 + 0.5 * strideSin;
    let tx, tz, ty = effR;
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
      const knd = o.feintKind || '';
      let lead = 0.42 + sp * 0.05;
      let lat = 0;
      if (o.aux === 1) { // Recorte / Amago / Caños (Pannas)
        if (knd === 'cano_pisado' || knd === 'cano_con_arrastre') {
          lead = p < 0.45 ? 0.24 : 0.24 + ((p - 0.45) / 0.55) * 0.92;
          lat = side * (p < 0.45 ? Math.sin((p / 0.45) * Math.PI) * 0.24 : 0);
        } else if (knd === 'cano_de_espuela' || knd === 'cano_de_rabona') {
          lead = p < 0.35 ? 0.2 : 0.2 + ((p - 0.35) / 0.65) * 0.95;
          lat = side * Math.sin(p * Math.PI) * 0.22;
        } else if (knd === 'cano_aereo') {
          lead = 0.34 + p * 0.78;
          ty = R + Math.sin(p * Math.PI) * 0.36;
        } else {
          lead = 0.38 + p * 0.25;
          lat = side * Math.sin(p * Math.PI) * 0.34;
        }
      } else if (o.aux === 2) { // Bicicletas y Tijeras
        if (knd === 'bicicleta_inversa') {
          lead = 0.44 + sp * 0.05;
          lat = -Math.sin(p * Math.PI * 2.5) * 0.18;
        } else if (knd === 'tijera_corta') {
          lead = 0.38 + p * 0.35;
          lat = side * (p < 0.5 ? -0.18 : 0.34);
          ty = R + Math.sin(p * Math.PI) * 0.08;
        } else if (knd === 'amago_elastico_tijera') {
          lead = 0.42 + p * 0.32;
          lat = side * (p < 0.45 ? Math.sin(p * Math.PI * 4) * 0.14 : -0.28 + ((p - 0.45) / 0.55) * 0.62);
        } else if (knd === 'finta_de_tiro_suela') {
          lead = p < 0.5 ? 0.52 - p * 0.36 : 0.34 + (p - 0.5) * 0.45;
          lat = side * (p < 0.5 ? 0.1 : -0.32);
        } else {
          lead = 0.46 + sp * 0.05;
          lat = Math.sin(p * Math.PI * 3.5) * 0.16;
        }
      } else if (o.aux === 3) { // Elásticos, Cola de Vaca, Hocus Pocus, Rabona falsa
        if (knd === 'elastico_inverso') {
          lead = 0.42 + p * 0.24;
          lat = side * (p < 0.45 ? -(p / 0.45) * 0.32 : -0.32 + ((p - 0.45) / 0.55) * 0.64);
        } else if (knd === 'cola_de_vaca') {
          const ang = o.facing + side * (-0.55 + p * 2.05);
          const rad = 0.42 + Math.sin(p * Math.PI) * 0.18;
          tx = o.x + Math.cos(ang) * rad;
          tz = o.z + Math.sin(ang) * rad;
          lead = -1;
        } else if (knd === 'doble_elastico') {
          lead = 0.4 + p * 0.28;
          lat = side * Math.sin(p * Math.PI * 2.5) * 0.36;
        } else if (knd === 'hocus_pocus' || knd === 'rabona_falsa') {
          lead = p < 0.4 ? 0.18 : 0.18 + ((p - 0.4) / 0.6) * 0.52;
          lat = side * (p < 0.4 ? -0.28 : -0.28 + ((p - 0.4) / 0.6) * 0.68);
        } else {
          lead = 0.42 + p * 0.22;
          lat = side * (p < 0.45 ? (p / 0.45) * 0.34 : 0.34 - ((p - 0.45) / 0.55) * 0.62);
        }
      } else if (o.aux === 4) { // Ruletas, Giros de Pívot, Cruyff, McGeady
        if (knd === 'giro_cruyff_sala' || knd === 'finta_puntera_tacon') {
          lead = p < 0.4 ? 0.48 - p * 0.7 : 0.2 + (p - 0.4) * 0.48;
          lat = side * (p < 0.4 ? 0 : (p - 0.4) * 0.75);
        } else if (knd === 'giro_de_pivot' || knd === 'media_ruleta_espaldas') {
          const ang = o.facing + side * (Math.PI + p * Math.PI);
          tx = o.x + Math.cos(ang) * 0.32;
          tz = o.z + Math.sin(ang) * 0.32;
          lead = -1;
        } else {
          const ang = o.facing + side * p * Math.PI * 2;
          tx = o.x + Math.cos(ang) * 0.34;
          tz = o.z + Math.sin(ang) * 0.34;
          lead = -1;
        }
      } else if (o.aux === 5) { // Croquetas, Serpiente y Cambios de Ritmo
        if (knd === 'croqueta_doble_sala' || knd === 'serpiente_sala') {
          lead = 0.38 + p * 0.34;
          lat = side * Math.sin(p * Math.PI * 2.2) * 0.34;
        } else if (knd === 'croqueta_de_suela') {
          lead = p < 0.6 ? 0.36 + p * 0.25 : 0.51 - (p - 0.6) * 0.22;
          lat = side * (-0.28 + Math.min(1, p / 0.65) * 0.64);
        } else {
          lead = 0.4 + p * 0.28;
          lat = side * (-0.28 + p * 0.66);
        }
      } else if (o.aux === 6) { // Aéreos: Lambretta, Espuela Ricardinho, Sombrero, Espaldinha
        const high = knd === 'rainbow' || knd === 'lambretta_falcao' || knd === 'espuela_ricardinho' || knd === 'sombrero_invertido';
        const peak = knd === 'espuela_ricardinho' ? 1.26 : high ? 1.16 : knd === 'vaselina_cortita' ? 0.56 : 0.78;
        lead = high ? (0.34 + p * 0.92) : (0.42 + p * 0.72);
        lat = knd === 'espaldinha_control' ? side * Math.sin(p * Math.PI) * 0.32 : 0;
        ty = R + Math.sin(p * Math.PI) * peak;
      } else if (o.aux === 7) { // Pisa y Arrastre (Suela), Freno en V, La Boba
        if (knd === 'freno_en_v' || knd === 'bobo_d_alessandro') {
          lead = p < 0.42 ? 0.36 - p * 0.65 : 0.08 + ((p - 0.42) / 0.58) * 0.58;
          lat = side * (p < 0.42 ? 0 : ((p - 0.42) / 0.58) * 0.48);
        } else if (knd === 'arrastre_doble') {
          lead = 0.3 + Math.sin(p * Math.PI) * 0.22;
          lat = side * Math.sin(p * Math.PI * 2) * 0.34;
        } else {
          lead = 0.22 + Math.sin(p * Math.PI) * 0.2;
          lat = side * (-0.22 + p * 0.58);
        }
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
      // Toques rítmicos sincronizados con la zancada, velocidad, sprint, pivote y pie hábil
      const drib = computeDribbleTouchOffset(o, sp, sprinting, o.runPhase);
      const knockBoost = o.knockOnT > 0 ? 0.56 * (o.knockOnT / 0.38) : 0;
      const soft = o.softTouchT > 0;
      const lead = soft ? (0.32 + sp * 0.062) : (drib.lead + knockBoost);
      const lat = drib.lat;
      tx = o.x + fx * lead - fz * lat;
      tz = o.z + fz * lead + fx * lat;
      if (!soft && drib.hop > 0) ty = R + drib.hop;
    }
    const fastK = o.feintT > 0 || o.agile ? 21 : o.softTouchT > 0 ? (10.5 + o.a.control * 0.05) : (o.knockOnT > 0 ? 11.5 : 13.5 + o.a.regate * 0.13 - (sprinting ? 1.4 : 0));
    const k = 1 - Math.exp(-fastK * dt);
    const nx = this.x + (tx - this.x) * k, nz = this.z + (tz - this.z) * k;
    this.vx = (nx - this.x) / dt;
    this.vz = (nz - this.z) / dt;
    this.x = nx; this.z = nz;
    const minY = R * (this.radiusScale > 0 ? this.radiusScale : 1);
    this.y = this.y + (Math.max(ty, minY) - this.y) * (1 - Math.exp(-20 * dt));
    this.vy = 0;
    this.wz = this.vx / R;
    this.wx = -this.vz / R;
    this.wy = 0;
    this.spinY = 0; this.lift = 0;
  }

  /** Trayectoria prevista del balón libre (muestras cada 0,1 s). Se cachea por tick. */
  predict(tick) {
    const p = this.pred;
    if (this.predTick === tick) return p;
    this.predTick = tick;
    predictTrajectory(this, PRED_N, PRED_DT, 5, p.x, p.y, p.z, this.surface);
    return p;
  }
}

function clampGravity(g) {
  return Number.isFinite(g) && g > 0.15 && g < 3 ? g : 1;
}
