// Futbolistas 3D articulados dibujados con primitivas instanciadas, y su
// animación por código: carrera (sincronizada con la distancia recorrida para
// que no patinen), golpeos, entradas, saltos, estiradas, caídas y celebraciones.

import { clamp, smoothstep, lerp, hexToRgb } from '../core/MathUtils.js';
import * as M from './Mat4.js';
import { PlayerClothSim } from './Cloth.js';
import { resolvePlayerIdentity } from './PlayerIdentity.js';
import {
  solveLocomotionGaitProArr,
  solveJumpAirborneProArr,
  solveKickBiomechanicsProArr,
  solvePassKinematicsProArr,
  solveTackleKinematicsProArr,
  solveLimbSpringIkProArr,
  solveHybridAnimImpulseArr,
} from '../match/PhysicsBridge.js';
import {
  unitLimb, unitSphere, unitTorso, unitBox,
  unitPelvis, unitShorts, unitThigh, unitCalf,
  unitUpperArm, unitForearm, unitHand, unitBoot, unitFutsalBoot,
  unitHead, unitHair,
} from './Geo.js';

const R = M.create(), SP = M.create(), J = M.create(), K = M.create(), W = M.create(), T = M.create(), H = M.create();
const _target32 = new Float64Array(32);
const _gait32 = new Float64Array(32);
const _gaitExtra4 = new Float64Array(4);
const _out32 = new Float64Array(32);
const _hybOut = new Float64Array(7);
const _extra4 = new Float64Array(4);

const BOOTS = [[0.09, 0.09, 0.11], [0.94, 0.94, 0.96], [0.95, 0.34, 0.1], [0.1, 0.74, 0.92], [0.92, 0.86, 0.14], [0.78, 0.14, 0.24]];
const FUTSAL_BOOTS = [[0.96, 0.96, 0.98], [0.12, 0.46, 0.95], [0.96, 0.74, 0.08], [0.92, 0.20, 0.26], [0.06, 0.78, 0.62], [0.12, 0.14, 0.20]];

/** Aspecto determinista y único por jugador (morfología, rostro, piel, cabello, accesorios y personalidad). */
export function makeLook(data, kit, rect, isGK, seed = 0) {
  const sleeveCol = kit.pattern === 'sleeves' ? kit.accent : kit.shirt;
  const id = resolvePlayerIdentity(data, kit, isGK, seed);
  return {
    ...id,
    shirt: hexToRgb(kit.shirt),
    sleeve: hexToRgb(sleeveCol),
    accent: hexToRgb(kit.accent || sleeveCol),
    shorts: hexToRgb(kit.shorts),
    socks: hexToRgb(kit.socks),
    gloves: isGK ? [0.96, 0.96, 0.97] : null,
    rect,
    flag: null,
    wear: { dirt: 0, sweat: 0 },
  };
}

export class Figures {
  constructor(r, scene, atlasTex, capacity = 40) {
    this.limbGeo = r.geometry(unitLimb(10));
    this.sphereGeo = r.geometry(unitSphere(12, 8));
    this.torsoGeo = r.geometry(unitTorso(26));
    this.pelvisGeo = r.geometry(unitPelvis());
    this.shortsGeo = r.geometry(unitShorts());
    this.thighGeo = r.geometry(unitThigh());
    this.calfGeo = r.geometry(unitCalf());
    this.armGeo = r.geometry(unitUpperArm());
    this.forearmGeo = r.geometry(unitForearm());
    this.handGeo = r.geometry(unitHand(false));
    this.gloveGeo = r.geometry(unitHand(true));
    this.bootGeo = r.geometry(unitBoot());
    this.futsalBootGeo = r.geometry(unitFutsalBoot());
    this.headGeo = r.geometry(unitHead());
    this.hairGeos = [0, 1, 2, 3].map((s) => r.geometry(unitHair(s)));
    this.boxGeo = r.geometry(unitBox());

    this.limbs = r.batch(this.limbGeo, capacity * 4);
    this.spheres = r.batch(this.sphereGeo, capacity * 22);
    this.torsos = r.batch(this.torsoGeo, capacity);
    this.pelvis = r.batch(this.pelvisGeo, capacity);
    this.shorts = r.batch(this.shortsGeo, capacity * 2);
    this.thighs = r.batch(this.thighGeo, capacity * 2);
    this.calves = r.batch(this.calfGeo, capacity * 4);
    this.arms = r.batch(this.armGeo, capacity * 2);
    this.forearms = r.batch(this.forearmGeo, capacity * 2);
    this.hands = r.batch(this.handGeo, capacity * 2);
    this.gloves = r.batch(this.gloveGeo, 10);
    this.boots = r.batch(this.bootGeo, capacity * 2);
    this.futsalBoots = r.batch(this.futsalBootGeo, capacity * 2);
    this.heads = r.batch(this.headGeo, capacity);
    this.hairs = this.hairGeos.map((g) => r.batch(g, capacity));
    this.boxes = r.batch(this.boxGeo, capacity * 48);

    this.mat = { map: atlasTex, spec: 0.15 };
    this.torsoItem = scene.add({ geo: this.torsoGeo, batch: this.torsos, mat: this.mat, castShadow: true });
    scene.add({ geo: this.pelvisGeo, batch: this.pelvis, mat: { spec: 0.12 }, castShadow: true });
    scene.add({ geo: this.shortsGeo, batch: this.shorts, mat: { spec: 0.12 }, castShadow: true });
    scene.add({ geo: this.thighGeo, batch: this.thighs, mat: { spec: 0.13 }, castShadow: true });
    scene.add({ geo: this.calfGeo, batch: this.calves, mat: { spec: 0.14 }, castShadow: true });
    scene.add({ geo: this.armGeo, batch: this.arms, mat: { spec: 0.14 }, castShadow: true });
    scene.add({ geo: this.forearmGeo, batch: this.forearms, mat: { spec: 0.14 }, castShadow: true });
    scene.add({ geo: this.handGeo, batch: this.hands, mat: { spec: 0.12 }, castShadow: true });
    scene.add({ geo: this.gloveGeo, batch: this.gloves, mat: { spec: 0.22 }, castShadow: true });
    scene.add({ geo: this.bootGeo, batch: this.boots, mat: { spec: 0.36 }, castShadow: true });
    scene.add({ geo: this.futsalBootGeo, batch: this.futsalBoots, mat: { spec: 0.28 }, castShadow: true });
    scene.add({ geo: this.headGeo, batch: this.heads, mat: { spec: 0.13 }, castShadow: true });
    for (let i = 0; i < 4; i++) scene.add({ geo: this.hairGeos[i], batch: this.hairs[i], mat: { spec: 0.08 }, castShadow: true });
    scene.add({ geo: this.limbGeo, batch: this.limbs, mat: { spec: 0.12 }, castShadow: true });
    scene.add({ geo: this.sphereGeo, batch: this.spheres, mat: { spec: 0.14 }, castShadow: true });
    scene.add({ geo: this.boxGeo, batch: this.boxes, mat: { spec: 0.12 }, castShadow: true });
  }

  begin() {
    this.limbs.reset();
    this.spheres.reset();
    this.torsos.reset();
    this.pelvis.reset();
    this.shorts.reset();
    this.thighs.reset();
    this.calves.reset();
    this.arms.reset();
    this.forearms.reset();
    this.hands.reset();
    this.gloves.reset();
    this.boots.reset();
    this.futsalBoots.reset();
    this.heads.reset();
    for (const h of this.hairs) h.reset();
    this.boxes.reset();
  }

  /**
   * Dibuja una figura a partir de su estado resumido.
   * x,y,z posición; facing orientación; speed, phase (ciclo de carrera);
   * state código; prog progreso o tiempo en el estado; auxRaw dato extra.
   */
  emit(look, x, y, z, facing, speed, phase, state, prog, auxRaw, time, dt = 0, meta = null) {
    if (state < 0) return;
    auxRaw = Math.round(auxRaw);
    const flags = Math.floor(auxRaw / 100);
    const shield = (flags & 1) !== 0;
    const tired = (flags & 2) !== 0;
    const gkReady = (flags & 4) !== 0;
    const captain = (flags & 8) !== 0;
    const dribbling = (flags & 16) !== 0;
    const trapping = (flags & 32) !== 0;
    const agile = (flags & 64) !== 0;
    const knockOn = (flags & 128) !== 0;
    const softTouch = (flags & 256) !== 0;
    const wallStance = (flags & 512) !== 0;
    const skillVar = (flags >> 10) & 7;
    const varCode = skillVar;
    const rem = auxRaw % 100;
    const holds = Math.floor(rem / 10);
    const aux = (rem % 10) - 2;
    const h = look.h;
    const bw = look.build || 1;
    const A = clamp(speed / 7.5, 0, 1);

    const fwdDot = meta ? meta.fwdDot : 1;
    const latDot = meta ? meta.latDot : 0;
    const turnRate = meta ? meta.turnRate : 0;
    const accel = meta ? meta.accel : 0;
    const ballYaw = meta ? meta.ballYaw : 0;
    const ballPitch = meta ? meta.ballPitch : 0;
    const ballDist = meta ? meta.ballDist : 30;
    const cutForce = meta ? meta.cutForce : 0;
    const landImpact = meta ? (meta.landImpact || 0) : 0;
    const seed = meta ? meta.seed : 0;

    // Relojes internos de fase para animaciones progresivas de control y regate (FC 27 Motion-Matching)
    let pose = look._pose;
    const trapClock = pose && (trapping || softTouch) ? (pose.trapClock || 0) : 0;
    const skillClock = pose && state === 0 && aux >= 1 && aux <= 7 && pose.lastAux === aux ? (pose.skillClock || 0) : 0;
    const facingSign = this.sideSign(facing);

    // --- Solver biomecánico C++20 #51: marcha, trote, sprint, frenada, giro y regate ---
    const useDir = state === 0 && !gkReady && !dribbling && !(aux >= 1 && aux <= 7);
    solveLocomotionGaitProArr(
      speed, phase, fwdDot, latDot, turnRate, accel, cutForce,
      ballYaw, ballPitch, ballDist, time, seed,
      dribbling && state === 0 && !gkReady && !shield && !(aux >= 1 && aux <= 7),
      agile && state === 0 && !gkReady && !shield && !(aux >= 1 && aux <= 7),
      knockOn && state === 0 && !gkReady && !shield && !(aux >= 1 && aux <= 7),
      useDir, tired && state === 0,
      _target32, _extra4
    );
    if (state === 1 || state === 2 || state === 5) {
      for (let i = 0; i < 32; i++) _gait32[i] = _target32[i];
      for (let i = 0; i < 4; i++) _gaitExtra4[i] = _extra4[i];
    }

    let thL = _target32[0], thR = _target32[1], knL = _target32[2], knR = _target32[3];
    let hipLz = _target32[4], hipRz = _target32[5], hipYawL = _target32[6], hipYawR = _target32[7];
    let footL = _target32[8], footR = _target32[9], footRollL = _target32[10], footRollR = _target32[11];
    let shLx = _target32[12], shRx = _target32[13], shLz = _target32[14], shRz = _target32[15];
    let shLy = _target32[16], shRy = _target32[17];
    let elL = _target32[18], elR = _target32[19], elRollL = _target32[20], elRollR = _target32[21];
    let wristL = _target32[22], wristR = _target32[23], wristRollL = _target32[24], wristRollR = _target32[25];
    let lean = _target32[26], torsoYaw = _target32[27], roll = _target32[28];
    let head = _target32[29], headYaw = _target32[30], headRoll = _target32[31];
    let yOff = _extra4[0], pitch = _extra4[1], hipOff = _extra4[2], ground = _extra4[3] > 0.5;

    const s = Math.sin(phase);
    const wMove = smoothstep(0.12, 1.05, speed);
    const wJog = smoothstep(2.00, 4.45, speed);
    const wRun = smoothstep(4.90, 7.65, speed);
    const strafeW = useDir ? smoothstep(0.32, 0.78, Math.abs(latDot)) * (1 - smoothstep(0.5, 0.85, Math.abs(fwdDot))) * wMove : 0;
    const sDir = s * (1 - 1.76 * (useDir ? smoothstep(-0.14, -0.64, fwdDot) * wMove : 0));
    if (state !== 0) {
      // Para acciones discretas se recalcula el foco de la cabeza según cada estado o solver C++
      const trackW = clamp(1.12 - ballDist / 36, 0.22, 0.92);
      headYaw = clamp(ballYaw, -0.68, 0.68) * trackW;
      head = clamp(-ballPitch * 0.28, -0.18, 0.16) * trackW * (1 - wRun * 0.65);
    }

    // Personalidad única en cancha: postura al correr, braceo y zancada por jugador
    // sincronizados con velocidad real (reposo → caminar → trote → sprint) y fatiga.
    const pers = look.personality;
    const armSpeedSync = clamp(0.68 + wJog * 0.24 + wRun * 0.28 - (tired ? 0.14 : 0), 0.56, 1.24);
    if (state === 0 && !gkReady && !shield && !(aux >= 1 && aux <= 7)) {
      shLx *= armSpeedSync;
      shRx *= armSpeedSync;
      // Inclinación centrípeta orgánica al girar rápido / paso de frenado en pivote
      const cutBank = clamp(turnRate * 0.055 * (0.35 + wMove * 0.85), -0.26, 0.26);
      roll += cutBank;
      if (cutForce > 0.45) {
        const piv = clamp((cutForce - 0.45) * 0.75, 0, 0.65);
        hipOff -= 0.055 * piv;
        knL += 0.14 * piv;
        knR += 0.14 * piv;
        lean -= 0.08 * piv;
      }
      if (pers) {
        lean += pers.runLean * wMove + (tired ? 0.075 * wMove : 0);
        shLx *= pers.armSwing;
        shRx *= pers.armSwing;
        elL = clamp(elL + pers.elbowOff * wMove + (tired ? 0.1 * wMove : 0), 0.08, 2.25);
        elR = clamp(elR + pers.elbowOff * wMove + (tired ? 0.1 * wMove : 0), 0.08, 2.25);
        head += pers.headBob * wMove;
        torsoYaw += Math.sin(phase) * pers.torsoYaw * wMove;
        yOff += Math.abs(Math.sin(phase)) * pers.strideBob * wMove;
      }
    }

    // Inclinación centrípeta + apoyo de recorte ya resueltos en C++20 #51
    // Regates FIFA/FC 27 y Fútbol Sala progresivos (aux 1..7 + skillVar 0..7)
    if (state === 0 && aux >= 1 && aux <= 7) {
      const sk = clamp(skillClock / 0.44, 0, 1);
      const env = Math.sin(sk * Math.PI);
      const fPulse = Math.sin(sk * Math.PI * 2.2);
      const sFlip = (skillVar % 2 === 1) ? -1 : 1;
      if (aux === 1) {
        if (skillVar === 2 || skillVar === 5) {
          torsoYaw = sFlip * 0.46 * env;
          roll = -sFlip * 0.24 * env;
          thR = -0.35 * env; knR = 0.92 * env; hipRz = -0.28 * env; hipYawR = 0.35 * env;
          footR = 0.42 * env;
          shLz = 0.68; shRz = 0.68; wristL = -0.2 * env; wristR = -0.2 * env;
        } else {
          roll += 0.32 * sFlip * env; lean += 0.18 * env; torsoYaw = -0.3 * sFlip * env;
          knL += 0.34 * env; knR += 0.38 * env;
          footRollL = 0.24 * sFlip * env; footRollR = 0.24 * sFlip * env;
          shLz = 0.62; shRz = 0.62; wristL = -0.18 * env; wristR = -0.18 * env;
        }
      } else if (aux === 2) {
        const freq = skillVar === 1 ? 4.0 : 3.0;
        const stepOver = Math.sin(sk * Math.PI * freq) * sFlip;
        torsoYaw = stepOver * 0.44 * env;
        roll = -stepOver * 0.16 * env;
        if (skillVar === 3) yOff += env * 0.12;
        knL += Math.max(0, stepOver) * 0.78 * env;
        knR += Math.max(0, -stepOver) * 0.78 * env;
        hipLz = Math.max(0, stepOver) * 0.28 * env;
        hipRz = Math.max(0, -stepOver) * 0.28 * env;
        hipYawL = -Math.max(0, stepOver) * 0.22 * env;
        hipYawR = -Math.max(0, -stepOver) * 0.22 * env;
        shLz = 0.58; shRz = 0.58;
      } else if (aux === 3) {
        const wave = skillVar === 5 ? Math.sin(sk * Math.PI * 2.5) : (sk < 0.45 ? smoothstep(0, 0.45, sk) : -smoothstep(0.42, 0.92, sk));
        const outIn = wave * sFlip;
        torsoYaw = outIn * (skillVar === 3 ? 0.85 : 0.54);
        roll = -outIn * 0.3;
        hipRz = Math.max(0, outIn) * 0.42;
        hipYawR = outIn * 0.45;
        if (skillVar === 4 || skillVar === 6) { knL += 0.55 * env; hipLz = -0.22 * env; }
        footR = outIn * 0.38; footRollR = -outIn * 0.32;
        shLz = 0.68; shRz = 0.52; wristL = -0.22 * env; wristR = -0.22 * env;
      } else if (aux === 4) {
        const spinMul = (skillVar === 3 || skillVar === 4) ? 1.0 : 2.0;
        torsoYaw = sFlip * sk * Math.PI * spinMul;
        lean += (skillVar === 1 ? 0.22 : 0.16) * env;
        thR = (0.38 + fPulse * 0.18) * env;
        knR = 0.78 * env + 0.1; footR = -0.3 * env;
        shLz = 0.72; shRz = 0.72;
      } else if (aux === 5) {
        const lat = Math.sin(sk * Math.PI * (skillVar === 1 || skillVar === 4 ? 3 : 2)) * sFlip;
        roll += 0.26 * lat;
        hipLz = 0.28 * env; hipRz = 0.28 * env;
        hipYawL = -0.26 * env; hipYawR = -0.26 * env;
        footRollL = 0.25 * env; footRollR = 0.25 * env;
        knL += 0.36 * env; knR += 0.36 * env;
        lean += 0.18 * env;
        shLz = 0.54; shRz = 0.54;
      } else if (aux === 6) {
        const hop = Math.sin(sk * Math.PI);
        yOff += hop * (skillVar === 7 || skillVar === 1 ? 0.2 : 0.14);
        if (skillVar === 7) {
          thR = -0.52 * hop; knR = 1.08 * hop; footR = 0.42 * hop;
          lean = 0.26 * hop; torsoYaw = sFlip * 0.42 * hop;
        } else if (skillVar === 6) {
          torsoYaw = sFlip * 1.15 * hop; lean = -0.18 * hop;
        } else {
          thR = 0.72 * hop; knR = 0.58 * hop; footR = -0.38 * hop;
          lean -= 0.1 * hop;
        }
        shLz = 0.68; shRz = 0.68;
      } else {
        lean = 0.24 * env;
        const drag = Math.sin(sk * Math.PI * (skillVar === 4 ? 2.4 : 1.2));
        thR = (0.46 + 0.14 * drag) * env; knR = 0.68 * env; footR = 0.38 * env;
        torsoYaw = smoothstep(0.2, 0.95, sk) * (skillVar === 3 ? 1.55 : 0.95) * sFlip;
        roll += 0.2 * drag * sFlip;
        shLz = 0.58; shRz = 0.48;
      }
    }

    // Control orientado / amortiguación en dos fases (trapping aéreo, pecho de seda o softTouch raso)
    if (state === 0 && (trapping || softTouch) && !gkReady && !shield) {
      if (trapping && varCode === 2) {
        // Pecho de Seda y Giro: amortiguación alta abriendo brazos y giro orientado hacia la carrera
        const tp = clamp(trapClock / 0.38, 0, 1);
        const cushion = Math.sin(tp * Math.PI);
        const turn = smoothstep(0.32, 0.95, tp);
        yOff += 0.055 * cushion - 0.03 * turn;
        lean = lerp(lean, -0.34, cushion) + 0.14 * turn;
        head = lerp(head, 0.22, cushion);
        shLx = lerp(shLx, 0.36, cushion); shRx = lerp(shRx, 0.36, cushion);
        shLz = lerp(shLz, 1.05, cushion); shRz = lerp(shRz, 1.05, cushion);
        elL = lerp(elL, 0.72, cushion); elR = lerp(elR, 0.72, cushion);
        thL = lerp(thL, 0.22, cushion); knL = lerp(knL, 0.56, cushion);
        thR = lerp(thR, -0.16, cushion); knR = lerp(knR, 0.44, cushion);
        torsoYaw += (turn * 0.48 - 0.22 * cushion);
        roll -= 0.14 * turn;
      } else if (trapping) {
        const tp = clamp(trapClock / 0.36, 0, 1);
        const cushion = Math.sin(tp * Math.PI);
        yOff += 0.045 * cushion;
        lean = lerp(lean, -0.26, cushion);
        head = lerp(head, 0.16, cushion);
        shLx = lerp(shLx, 0.25, cushion); shRx = lerp(shRx, 0.25, cushion);
        shLz = lerp(shLz, 0.84, cushion); shRz = lerp(shRz, 0.84, cushion);
        elL = lerp(elL, 0.86, cushion); elR = lerp(elR, 0.86, cushion);
        thR = lerp(thR, 0.56, cushion); knR = lerp(knR, 0.92, cushion); footR = lerp(footR, -0.24, cushion);
        thL = lerp(thL, -0.14, cushion); knL = lerp(knL, 0.36, cushion);
        torsoYaw += Math.sin(tp * Math.PI * 1.4) * 0.18;
      } else {
        const stp = clamp(trapClock / 0.22, 0, 1);
        const absorb = Math.sin(stp * Math.PI);
        yOff -= 0.032 * absorb;
        knL += 0.2 * absorb; knR += 0.24 * absorb;
        thR += 0.26 * absorb;
        footR -= 0.22 * absorb;
        hipRz += 0.18 * absorb;
        lean += 0.08 * absorb;
        shLz += 0.22 * absorb; shRz += 0.22 * absorb;
      }
    }

    // Posición alerta del portero con balanceo lateral reactivo, muelles en rodillas y seguimiento de mirada
    if (state === 0 && gkReady) {
      const sway = Math.sin(time * 3.4);
      const bounce = 0.5 * (1 - Math.cos(time * 5.2)) * 0.028;
      const coil = clamp(Math.abs(latDot) * wMove, 0, 1);
      yOff -= 0.065 + coil * 0.035 - bounce;
      hipLz = 0.25 + coil * 0.06 + Math.max(0, sway) * 0.04;
      hipRz = 0.25 + coil * 0.06 + Math.max(0, -sway) * 0.04;
      thL = 0.42 + coil * 0.08; thR = 0.42 + coil * 0.08;
      knL = 0.78 + sway * 0.05 + coil * 0.1; knR = 0.78 - sway * 0.05 + coil * 0.1;
      footL = -0.18; footR = -0.18;
      lean = 0.38 + coil * 0.06; head = -0.24;
      headYaw = clamp(ballYaw, -0.68, 0.68);
      shLx = 0.96 + bounce * 2.4 - coil * 0.08;
      shRx = 0.96 + bounce * 2.4 - coil * 0.08;
      shLz = 0.48 + coil * 0.12 + 0.04 * (0.5 + 0.5 * Math.cos(time * 3.4));
      shRz = shLz;
      elL = 1.22 - coil * 0.14; elR = 1.22 - coil * 0.14;
      wristL = -0.16; wristR = -0.16;
      torsoYaw = headYaw * 0.3 + sway * 0.045;
      roll = latDot * 0.12 * wMove + sway * 0.028;
    }

    // Postura compacta en la barrera (brazos cruzados/pegados al pecho protegiendo)
    if (state === 0 && wallStance && !gkReady && !dribbling) {
      yOff -= 0.015;
      lean = 0.14;
      shLx = 0.56; shRx = 0.50;
      shLz = -0.14; shRz = -0.14;
      elL = 1.62; elR = 1.62;
      knL += 0.14; knR += 0.14;
      roll += Math.sin(time * 3.4 + seed) * 0.025;
    }

    // Concentración y respiración viva en lanzadores parados (penalti / tiro libre / córner)
    if (state === 0 && wMove < 0.05 && !wallStance && !gkReady && !dribbling && !shield && !trapping && !softTouch) {
      const breath = Math.sin(time * 2.3 + seed);
      const poise = Math.sin(time * 1.15 + seed * 1.7);
      yOff += breath * 0.012;
      lean += 0.06 + breath * 0.018;
      knL += 0.08; knR += 0.09;
      shLz += 0.12 + breath * 0.02; shRz += 0.12 + breath * 0.02;
      elL += 0.18; elR += 0.18;
      torsoYaw += poise * 0.04;
      headYaw += poise * 0.06;
    }

    let card = 0, flagUp = false;

    switch (state) {
      case 1: { // C++20 #53/#54: pases, centros, golpeos, tiros, voleas, chilenas y escorpión
        const isPass = (aux === -2 && varCode !== 1) || aux === -1 || aux === 0 || aux === 2;
        if (isPass) solvePassKinematicsProArr(prog, aux, varCode, facingSign, _target32, _extra4);
        else solveKickBiomechanicsProArr(prog, aux, varCode, facingSign, _target32, _extra4);
        ground = _extra4[3] > 0.5;
        if (ground && wMove > 0.02) {
          const enterMix = 1 - smoothstep(0.0, 0.14, prog);
          const exitMix = smoothstep(0.58, 1.0, prog);
          const gaitW = Math.min(1, enterMix + exitMix) * wMove * 0.86;
          if (gaitW > 0.005) {
            for (let i = 0; i < 32; i++) _target32[i] = lerp(_target32[i], _gait32[i], gaitW);
            _extra4[0] = lerp(_extra4[0], _gaitExtra4[0], gaitW);
          }
        }
        thL = _target32[0]; thR = _target32[1]; knL = _target32[2]; knR = _target32[3];
        hipLz = _target32[4]; hipRz = _target32[5]; hipYawL = _target32[6]; hipYawR = _target32[7];
        footL = _target32[8]; footR = _target32[9]; footRollL = _target32[10]; footRollR = _target32[11];
        shLx = _target32[12]; shRx = _target32[13]; shLz = _target32[14]; shRz = _target32[15];
        shLy = _target32[16]; shRy = _target32[17];
        elL = _target32[18]; elR = _target32[19]; elRollL = _target32[20]; elRollR = _target32[21];
        wristL = _target32[22]; wristR = _target32[23]; wristRollL = _target32[24]; wristRollR = _target32[25];
        lean = _target32[26]; torsoYaw = _target32[27]; roll = _target32[28];
        head = _target32[29]; headYaw = _target32[30]; headRoll = _target32[31];
        yOff = _extra4[0]; pitch = _extra4[1]; hipOff = _extra4[2];
        // Acento biomecánico de pierna de apoyo, rotación de cadera y seguimiento (follow-through)
        // respetando el preset visual de cada jugador.
        if (ground) {
          const coil = Math.sin(clamp(prog / 0.42, 0, 1) * Math.PI);
          const follow = smoothstep(0.36, 0.72, prog) * (1 - smoothstep(0.76, 1.0, prog));
          const powerBoost = (aux === 5 || aux === 3 || aux === 6) ? 1.25 : aux === 2 ? 0.8 : 0.95;
          const pLean = pers ? pers.runLean * 0.45 : 0;
          const pArm = pers ? pers.armSwing : 1;
          torsoYaw += facingSign * (-0.14 * coil + 0.22 * follow) * powerBoost;
          lean += (-0.06 * coil + 0.1 * follow) * powerBoost + pLean;
          shLx *= clamp(pArm * (0.94 + follow * 0.14), 0.75, 1.32);
          shRx *= clamp(pArm * (0.94 + follow * 0.14), 0.75, 1.32);
          if (facingSign > 0) knL = clamp(knL + 0.12 * coil, 0.04, 2.25);
          else knR = clamp(knR + 0.12 * coil, 0.04, 2.25);
        }
        break;
      }
      case 2:
      case 3:
      case 4: { // C++20 #55: entradas de pie, cargas, bloqueos, barridas y recuperaciones
        solveTackleKinematicsProArr(prog, state, aux, holds, varCode, facingSign, time, _target32, _extra4);
        if (state === 2 && wMove > 0.02) {
          const enterMix = 1 - smoothstep(0.0, 0.12, prog);
          const exitMix = smoothstep(0.66, 1.0, prog);
          const gaitW = Math.min(1, enterMix + exitMix) * wMove * 0.80;
          if (gaitW > 0.005) {
            for (let i = 0; i < 32; i++) _target32[i] = lerp(_target32[i], _gait32[i], gaitW);
            _extra4[0] = lerp(_extra4[0], _gaitExtra4[0], gaitW);
          }
        }
        thL = _target32[0]; thR = _target32[1]; knL = _target32[2]; knR = _target32[3];
        hipLz = _target32[4]; hipRz = _target32[5]; hipYawL = _target32[6]; hipYawR = _target32[7];
        footL = _target32[8]; footR = _target32[9]; footRollL = _target32[10]; footRollR = _target32[11];
        shLx = _target32[12]; shRx = _target32[13]; shLz = _target32[14]; shRz = _target32[15];
        shLy = _target32[16]; shRy = _target32[17];
        elL = _target32[18]; elR = _target32[19]; elRollL = _target32[20]; elRollR = _target32[21];
        wristL = _target32[22]; wristR = _target32[23]; wristRollL = _target32[24]; wristRollR = _target32[25];
        lean = _target32[26]; torsoYaw = _target32[27]; roll = _target32[28];
        head = _target32[29]; headYaw = _target32[30]; headRoll = _target32[31];
        yOff = _extra4[0]; pitch = _extra4[1]; hipOff = _extra4[2]; ground = _extra4[3] > 0.5;
        break;
      }
      case 5: { // C++20 #52: saltos atléticos, remates de cabeza, planchas, puños GK y saltos de entrada
        solveJumpAirborneProArr(prog, aux, holds, facingSign, _target32, _extra4);
        if (aux !== 2 && wMove > 0.02) {
          const enterMix = 1 - smoothstep(0.0, 0.14, prog);
          const exitMix = smoothstep(0.80, 1.0, prog);
          const gaitW = Math.min(1, enterMix + exitMix) * wMove * 0.78;
          if (gaitW > 0.005) {
            for (let i = 0; i < 32; i++) _target32[i] = lerp(_target32[i], _gait32[i], gaitW);
          }
        }
        thL = _target32[0]; thR = _target32[1]; knL = _target32[2]; knR = _target32[3];
        hipLz = _target32[4]; hipRz = _target32[5]; hipYawL = _target32[6]; hipYawR = _target32[7];
        footL = _target32[8]; footR = _target32[9]; footRollL = _target32[10]; footRollR = _target32[11];
        shLx = _target32[12]; shRx = _target32[13]; shLz = _target32[14]; shRz = _target32[15];
        shLy = _target32[16]; shRy = _target32[17];
        elL = _target32[18]; elR = _target32[19]; elRollL = _target32[20]; elRollR = _target32[21];
        wristL = _target32[22]; wristR = _target32[23]; wristRollL = _target32[24]; wristRollR = _target32[25];
        lean = _target32[26]; torsoYaw = _target32[27]; roll = _target32[28];
        head = _target32[29]; headYaw = _target32[30]; headRoll = _target32[31];
        yOff = _extra4[0]; pitch = _extra4[1]; hipOff = _extra4[2]; ground = _extra4[3] > 0.5;
        break;
      }
      case 6: {
        ground = false;
        const push = smoothstep(0, 0.16, prog);
        const flight = smoothstep(0.06, 0.32, prog);
        const brace = smoothstep(0.68, 1, prog);
        if (aux === 0) {
          // Caída diagonal rápida a ras de suelo para embolsar
          const sLoc = this.sideSign(facing);
          pitch = 0.94 * flight - 0.08 * brace;
          roll = 0.46 * flight * sLoc;
          torsoYaw = 0.18 * flight * sLoc;
          hipOff = -0.54 * flight;
          head = -0.34 * flight;
          shLx = 2.45 * flight - 0.65 * brace; shRx = 2.35 * flight - 0.65 * brace;
          shLz = 0.18 - 0.06 * brace; shRz = 0.18 - 0.06 * brace;
          elL = 0.42 + 0.68 * brace; elR = 0.48 + 0.68 * brace;
          thL = -0.18 * push + 0.28 * brace; thR = 0.12 * push + 0.42 * brace;
          knL = 0.42 * push + 0.68 * brace; knR = 0.56 * push + 0.54 * brace;
          lean = 0.12 * (1 - flight);
        } else if (varCode === 1) {
          // Parada Refleja en Spagat con el Pie (GK Reflex Foot-Save Split)
          const sLoc = Math.sign(aux) * this.sideSign(facing);
          const isRLead = sLoc > 0;
          const kick = smoothstep(0.08, 0.42, prog) * (1 - smoothstep(0.74, 1.0, prog));
          hipOff = -0.56 * kick;
          roll = sLoc * (0.48 * kick);
          lean = -0.18 * kick;
          torsoYaw = -sLoc * 0.24 * kick;
          head = 0.2 * kick;
          headYaw = -sLoc * 0.34 * kick;
          const leadTh = 0.45 * kick; const leadKn = 0.06; const leadHz = -0.96 * kick; const leadFp = -0.25 * kick;
          const trailTh = 0.28 * kick; const trailKn = 1.42 * kick; const trailHz = 0.34 * kick;
          if (isRLead) {
            thR = leadTh; knR = leadKn; hipRz = leadHz; footR = leadFp;
            thL = trailTh; knL = trailKn; hipLz = trailHz;
          } else {
            thL = leadTh; knL = leadKn; hipLz = leadHz; footL = leadFp;
            thR = trailTh; knR = trailKn; hipRz = trailHz;
          }
          shLx = 0.85 * kick; shRx = 0.85 * kick; shLz = 0.88 * kick; shRz = 0.88 * kick; elL = 0.72; elR = 0.72;
        } else if (varCode === 2) {
          // Estirada espectacular a la escuadra con "mano cambiada" (arqueo dorsal completo)
          const sLoc = (aux === 0 ? 1 : Math.sign(aux)) * this.sideSign(facing);
          const isRLead = sLoc > 0;
          const arch = smoothstep(0.08, 0.46, prog) * (1 - smoothstep(0.76, 1.0, prog));
          roll = sLoc * (1.58 * flight - 0.14 * brace);
          pitch = -0.24 * arch + 0.12 * brace;
          torsoYaw = sLoc * (0.32 * flight);
          hipOff = -0.32 * flight;
          head = -0.44 * flight;
          headYaw = -sLoc * 0.36 * flight;
          const reachSx = 3.22 * flight - 0.45 * brace;
          const reachSz = 0.46 * flight;
          const reachEl = 0.06 + 0.28 * brace;
          const leadSx = 2.64 * flight - 0.35 * brace;
          const leadSz = -0.12 * flight;
          if (isRLead) {
            shLx = reachSx; shLz = reachSz; elL = reachEl;
            shRx = leadSx; shRz = leadSz; elR = 0.28 + 0.38 * brace;
            thR = -0.32 * flight; knR = 0.22 * flight + 0.42 * brace;
            thL = 0.38 * flight; knL = 0.72 * flight;
          } else {
            shRx = reachSx; shRz = reachSz; elR = reachEl;
            shLx = leadSx; shLz = leadSz; elL = 0.28 + 0.38 * brace;
            thL = -0.32 * flight; knL = 0.22 * flight + 0.42 * brace;
            thR = 0.38 * flight; knR = 0.72 * flight;
          }
          footL = -0.36 * flight; footR = -0.36 * flight;
          lean = 0;
        } else if (varCode === 3) {
          // Bloqueo en abanico / K-Block 1v1 ("estrella" ante el delantero)
          const sLoc = (aux === 0 ? 1 : Math.sign(aux)) * this.sideSign(facing);
          const spread = smoothstep(0.06, 0.36, prog) * (1 - smoothstep(0.74, 1.0, prog));
          hipOff = -0.52 * spread;
          lean = 0.16 * spread;
          roll = sLoc * 0.14 * spread;
          torsoYaw = -sLoc * 0.12 * spread;
          head = -0.22 * spread;
          shLx = 0.92 * spread; shRx = 0.92 * spread;
          shLz = 1.48 * spread; shRz = 1.48 * spread;
          elL = 0.18 + 0.22 * brace; elR = 0.18 + 0.22 * brace;
          wristL = -0.22 * spread; wristR = -0.22 * spread;
          if (sLoc > 0) {
            thR = 0.26 * spread; knR = 0.12; hipRz = 0.94 * spread; footR = -0.28 * spread;
            thL = 0.62 * spread; knL = 1.38 * spread; hipLz = 0.56 * spread;
          } else {
            thL = 0.26 * spread; knL = 0.12; hipLz = 0.94 * spread; footL = -0.28 * spread;
            thR = 0.62 * spread; knR = 1.38 * spread; hipRz = 0.56 * spread;
          }
        } else if (varCode === 4) {
          // Parada baja rastrera a una mano (barrido lateral de largo alcance)
          const sLoc = (aux === 0 ? 1 : Math.sign(aux)) * this.sideSign(facing);
          const isRLead = sLoc > 0;
          roll = sLoc * (1.42 * flight - 0.1 * brace);
          pitch = 0.26 * flight + 0.08 * brace;
          hipOff = -0.66 * flight;
          torsoYaw = sLoc * 0.24 * flight;
          head = -0.28 * flight;
          headYaw = -sLoc * 0.26 * flight;
          if (isRLead) {
            shRx = 3.04 * flight - 0.45 * brace; shRz = 0.12; elR = 0.06 + 0.34 * brace;
            shLx = 0.65 * flight; shLz = 0.52 * flight; elL = 1.15;
            thR = -0.1 * flight; knR = 0.18 * flight; thL = 0.32 * flight; knL = 0.88 * flight;
          } else {
            shLx = 3.04 * flight - 0.45 * brace; shLz = 0.12; elL = 0.06 + 0.34 * brace;
            shRx = 0.65 * flight; shRz = 0.52 * flight; elR = 1.15;
            thL = -0.1 * flight; knL = 0.18 * flight; thR = 0.32 * flight; knR = 0.88 * flight;
          }
          lean = 0;
        } else if (varCode === 5) {
          // Embolsado aéreo seguro con rodilla arriba y giro de protección sobre el balón
          const sLoc = (aux === 0 ? 1 : Math.sign(aux)) * this.sideSign(facing);
          const tuck = smoothstep(0.32, 0.78, prog);
          roll = sLoc * (0.68 * flight + 0.42 * tuck);
          pitch = 0.18 * flight + 0.32 * tuck;
          hipOff = -0.34 * flight - 0.22 * tuck;
          head = -0.18 * flight + 0.28 * tuck;
          shLx = lerp(2.6 * flight, 1.05, tuck); shRx = shLx;
          shLz = lerp(0.18, -0.06, tuck); shRz = shLz;
          elL = lerp(0.45, 1.48, tuck); elR = elL;
          thL = 0.65 * tuck + 0.18 * flight; knL = 1.18 * tuck + 0.42 * flight;
          thR = 0.24 * flight; knR = 0.52 * flight;
          lean = 0.1 * tuck;
        } else {
          // Estirada lateral asimétrica con impulso de pierna, brazo guía/superior ("mano cambiada" en altas) y caída amortiguada
          const high = Math.abs(aux) >= 2;
          const sLoc = Math.sign(aux) * this.sideSign(facing);
          const isRLead = sLoc > 0;
          roll = sLoc * ((high ? 1.46 : 1.32) * flight - 0.08 * brace);
          pitch = (high ? -0.12 : 0.10) * flight + 0.08 * brace;
          torsoYaw = sLoc * (0.20 * flight - 0.06 * brace);
          hipOff = -(high ? 0.38 : 0.52) * flight;
          head = -0.34 * flight;
          headYaw = -sLoc * 0.28 * flight;
          if (holds === 1) {
            shLx = 2.68 * flight - 0.92 * brace; shRx = shLx;
            shLz = 0.14; shRz = 0.14;
            elL = 0.48 + 0.72 * brace; elR = elL;
          } else {
            const leadSx = (high ? 2.98 : 2.86) * flight - 0.45 * brace;
            const leadSz = -0.06 * flight + 0.18 * brace;
            const leadEl = (high ? 0.12 : 0.16) + 0.36 * brace;
            const topSx = (high ? 3.12 : 2.82) * flight - 0.52 * brace;
            const topSz = (high ? 0.34 : 0.22) * flight;
            const topEl = (high ? 0.08 : 0.24) + 0.42 * brace;
            if (isRLead) {
              shRx = leadSx; shRz = leadSz; elR = leadEl;
              shLx = topSx; shLz = topSz; elL = topEl;
            } else {
              shLx = leadSx; shLz = leadSz; elL = leadEl;
              shRx = topSx; shRz = topSz; elR = topEl;
            }
          }
          const leadTh = -0.24 * flight + 0.18 * brace;
          const leadKn = 0.16 * flight + 0.44 * brace;
          const leadFoot = -0.32 * flight;
          const topTh = 0.28 * flight + 0.12 * brace;
          const topKn = 0.58 * flight + 0.24 * brace;
          const topFoot = -0.22 * flight;
          if (isRLead) {
            thR = leadTh; knR = leadKn; footR = leadFoot;
            thL = topTh; knL = topKn; footL = topFoot;
          } else {
            thL = leadTh; knL = leadKn; footL = leadFoot;
            thR = topTh; knR = topKn; footR = topFoot;
          }
          lean = 0;
        }
        break;
      }
      case 7: {
        const br = Math.sin(time * 2.1 + seed * 1.4);
        if (varCode === 1) {
          // Rebote táctico del balón contra el césped mientras analiza opciones
          const bounce = Math.abs(Math.sin(time * 4.4 + seed));
          yOff -= (1 - bounce) * 0.05;
          lean = 0.22 * (1 - bounce);
          shRx = 0.72 + bounce * 0.52;
          elR = 0.42 + bounce * 0.78;
          shLx = 0.72; elL = 1.24;
          shLz = 0.22; shRz = 0.18;
          wristR = -0.25 + bounce * 0.2;
          head = 0.14 * (1 - bounce) - 0.1;
          headYaw = Math.sin(time * 1.8) * 0.34;
        } else if (varCode === 2) {
          // Balón en la cadera izquierda mientras indica al equipo que suba con el brazo derecho
          const wave = Math.sin(time * 5.6 + seed);
          shLx = 0.76; shLz = -0.18; elL = 1.54; wristL = -0.12;
          shRx = 2.05 + wave * 0.22; shRz = 0.36; elR = 0.32 + Math.max(0, wave) * 0.24;
          torsoYaw = -0.18;
          lean = -0.04;
          headYaw = Math.sin(time * 2.4) * 0.42;
          roll += wave * 0.02;
        } else {
          shLx = 1.02 + br * 0.03; shRx = 1.02 + br * 0.03;
          elL = 1.38 - br * 0.04; elR = 1.38 - br * 0.04;
          shLz = -0.04; shRz = -0.04;
          wristL = -0.10; wristR = -0.10;
          roll += Math.sin(time * 0.9 + seed) * 0.024;
          headYaw = Math.sin(time * 2.1) * 0.26;
        }
        break;
      }
      case 8: {
        if (aux === 1) {
          // Saque Raso de Bolos del Portero (Low Bowling Roll-Out)
          const env = Math.sin(clamp(prog, 0, 1) * Math.PI);
          const swing = smoothstep(0.18, 0.62, prog);
          hipOff = -0.28 * env;
          lean = 0.64 * env;
          torsoYaw = -0.32 * env + 0.68 * swing * (1 - smoothstep(0.7, 1.0, prog));
          thL = 0.52 * env; knL = 1.02 * env + 0.1;
          thR = -0.38 * env; knR = 0.85 * env + 0.1;
          shRx = lerp(-0.92 * env, 1.48 * env, swing);
          shRz = 0.22 * env; elR = 0.18;
          shLx = 0.48 * env; shLz = 0.45 * env; elL = 0.72;
        } else if (aux === 2) {
          // Saque rápido lateral de jabalina / contragolpe (Sidearm Javelin Sling)
          const wind = smoothstep(0.0, 0.42, prog);
          const whip = smoothstep(0.42, 0.72, prog);
          const follow = smoothstep(0.72, 1.0, prog);
          torsoYaw = (-0.72 * wind + 0.96 * whip) * (1 - 0.55 * follow);
          lean = (-0.12 * wind + 0.34 * whip) * (1 - 0.6 * follow);
          shRx = lerp(-0.35 * wind, 1.85, whip) * (1 - 0.45 * follow);
          shRz = lerp(1.18 * wind, 0.52, whip);
          elR = lerp(0.55, 0.14, whip) + 0.25 * follow;
          shLx = 0.85 * (1 - 0.5 * follow); shLz = 0.56 * wind; elL = 1.1;
          thL = 0.32 * whip; knL = 0.36 * whip;
          thR = -0.24 * wind + 0.12 * whip; knR = 0.24;
          headYaw = -torsoYaw * 0.65;
        } else {
          // Saque de banda continuo: carga hacia atrás -> látigo fluido -> seguimiento y recuperación
          const pCock = smoothstep(0.0, 0.42, prog);
          const pThrow = smoothstep(0.42, 0.74, prog);
          const pRec = smoothstep(0.76, 1.0, prog);
          shLx = lerp(lerp(2.2, 3.22, pCock), 1.28, pThrow) * (1 - 0.45 * pRec);
          shRx = shLx;
          elL = lerp(lerp(0.82, 0.72, pCock), 0.18, pThrow) + 0.32 * pRec;
          elR = elL;
          lean = (-0.24 * pCock + 0.48 * pThrow) * (1 - 0.65 * pRec);
          head = -0.14 * pCock + 0.16 * pThrow;
          wristL = lerp(0.18, -0.34, pThrow) * (1 - pRec);
          wristR = wristL;
          shLz = 0.14; shRz = 0.14;
          thL = 0.22 - 0.08 * pThrow; thR = -0.26 + 0.18 * pThrow;
          knL = 0.28 + 0.12 * pThrow; knR = 0.22 + 0.10 * pThrow;
        }
        break;
      }
      case 9: { // Celebraciones de gol y reacción realista del equipo que encaja
        if (aux === -2) {
          // Decepción realista tras encajar gol: manos en la cintura, cabeza gacha y respiración pesada
          const breathe = Math.sin(time * 2.6 + seed * 0.9);
          const sigh = Math.max(0, breathe);
          lean = 0.13 + sigh * 0.05;
          head = 0.28 + sigh * 0.07;
          headYaw = Math.sin(time * 0.85 + seed * 1.7) * 0.14;
          roll = Math.sin(time * 0.7 + seed) * 0.025;
          shLz = 0.54; shRz = 0.54;
          shLx = -0.10 + sigh * 0.03; shRx = -0.10 + sigh * 0.03;
          elL = 1.48; elR = 1.48;
          wristL = -0.22; wristR = -0.22;
          hipLz = 0.09; hipRz = 0.09;
          knL = 0.09 + sigh * 0.02; knR = 0.09 + sigh * 0.02;
          yOff = -sigh * 0.015;
        } else if (aux === -1) {
          // Aplauso y saltos de alegría (compañeros)
          const clap = Math.abs(Math.sin(time * 10.5 + x));
          const hop = Math.max(0, Math.sin(time * 5.5 + z)) * 0.09;
          yOff = hop;
          shLx = 1.05; shRx = 1.05; elL = 1.45; elR = 1.45;
          shLz = -0.22 + clap * 0.22; shRz = -0.22 + clap * 0.22;
          knL = 0.22 - hop; knR = 0.22 - hop;
          head = -0.14;
        } else if (aux === 0) {
          // Carrera eufórica bombeando el puño derecho hacia el cielo
          const pump = Math.sin(time * 11.5);
          shRx = 2.45 + pump * 0.42; elR = 0.55 - pump * 0.2; shRz = 0.25;
          shLx = -0.45 - s * 0.55; elL = 0.85; shLz = 0.22;
          lean = 0.14; head = -0.18;
        } else if (aux === 1) {
          // Carrera "El Avión" con brazos abiertos y balanceo dinámico hacia la grada
          const bank = Math.sin(time * 3.8);
          shLz = 1.38 + bank * 0.14; shRz = 1.38 - bank * 0.14;
          shLx = 0.16; shRx = 0.16; elL = 0.12; elR = 0.12;
          roll += bank * 0.18;
          lean = 0.16; head = -0.15;
        } else if (aux === 2) {
          // Deslizamiento de rodillas sobre el césped
          const e = smoothstep(0, 0.24, prog);
          ground = false;
          hipOff = -0.46 * e;
          thL = 0.72 * e; thR = 0.68 * e;
          knL = 2.08 * e; knR = 2.08 * e;
          footL = -0.45 * e; footR = -0.45 * e;
          hipLz = 0.12 * e; hipRz = 0.12 * e;
          lean = -0.34 * e;
          head = -0.24 * e;
          const roar = Math.sin(time * 12) * 0.15;
          shLz = 1.05 * e; shRz = 1.05 * e;
          shLx = (0.85 + roar) * e; shRx = (0.85 - roar) * e;
          elL = 0.72 * e; elR = 0.72 * e;
        } else if (aux === 3) {
          // Saludo al cielo: brazo derecho extendido señalando arriba + mano izquierda al escudo
          const rise = smoothstep(0, 0.28, prog);
          const breath = Math.sin(time * 3.2) * 0.04;
          shRx = 2.95 * rise; elR = 0.08; shRz = 0.15;
          shLx = 0.92 * rise; elL = 1.88 * rise; shLz = -0.34 * rise;
          lean = -0.1 + breath; head = -0.28;
          hipLz = 0.08; hipRz = 0.08; knL = 0.14; knR = 0.14;
        } else if (aux === 4) {
          // Salto con giro 180º y caída en postura de poder ("SIUUU")
          if (prog < 0.62) {
            const q = prog / 0.62;
            const air = Math.sin(q * Math.PI);
            ground = false;
            yOff = air * 0.66;
            torsoYaw = q * Math.PI;
            thL = 0.35 * air; thR = 0.25 * air;
            knL = 0.92 * air + 0.1; knR = 0.85 * air + 0.1;
            shLx = 1.8 * air; shRx = 1.8 * air;
            shLz = 0.55 * air; shRz = 0.55 * air;
            elL = 0.65; elR = 0.65;
            lean = 0.05;
          } else {
            const land = smoothstep(0.62, 0.82, prog);
            const settle = Math.sin(Math.min(1, (prog - 0.62) * 5) * Math.PI) * 0.06;
            yOff = -0.09 * land - settle;
            torsoYaw = Math.PI;
            hipLz = 0.34 * land; hipRz = 0.34 * land;
            thL = 0.26 * land; thR = 0.26 * land;
            knL = 0.52 * land; knR = 0.52 * land;
            lean = 0.15 * land; head = -0.22 * land;
            shLx = -0.88 * land; shRx = -0.88 * land;
            shLz = 0.95 * land; shRz = 0.95 * land;
            elL = 0.14; elR = 0.14;
          }
        } else if (aux === 5) {
          // Mano al oído escuchando el rugido del estadio
          const e = smoothstep(0, 0.25, prog);
          shRx = 1.72 * e; elR = 2.08 * e; shRz = 0.32 * e;
          shLx = 0.22; elL = 0.95; shLz = 0.25;
          roll = -0.1 * e; headYaw = 0.22 * e; head = -0.1;
          hipLz = 0.1; hipRz = 0.1; knL = 0.16; knR = 0.14;
          torsoYaw = Math.sin(time * 2.1) * 0.16;
        } else if (aux === 6) {
          // Voltereta acrobática hacia adelante + aterrizaje triunfal
          if (prog < 0.82) {
            const q = prog / 0.82;
            const air = Math.sin(q * Math.PI);
            ground = false;
            yOff = air * 0.95;
            pitch = q * Math.PI * 2;
            thL = 1.38 * air; thR = 1.32 * air;
            knL = 1.92 * air; knR = 1.88 * air;
            shLx = 1.2 * air; shRx = 1.2 * air;
            elL = 1.45; elR = 1.45;
          } else {
            const land = smoothstep(0.82, 1.05, prog);
            yOff = -0.06 * (1 - land);
            shLz = 1.25 * land; shRz = 1.25 * land;
            shLx = 1.65 * land; shRx = 1.65 * land;
            elL = 0.22; elR = 0.22;
            knL = 0.38 * (1 - land) + 0.12; knR = knL;
            head = -0.2;
          }
        } else {
          // Baile rítmico sudamericano (aux === 7)
          const groove = Math.sin(time * 8.2 + x * 0.3);
          const bounce = Math.abs(Math.sin(time * 8.2));
          yOff = bounce * 0.085;
          torsoYaw = groove * 0.34;
          roll = Math.cos(time * 4.1) * 0.13;
          hipLz = 0.12; hipRz = 0.12;
          knL = 0.18 + Math.max(0, groove) * 0.38;
          knR = 0.18 + Math.max(0, -groove) * 0.38;
          thL = Math.max(0, groove) * 0.22;
          thR = Math.max(0, -groove) * 0.22;
          shLx = 1.35 + groove * 0.65; shRx = 1.35 - groove * 0.65;
          shLz = 0.45 + bounce * 0.22; shRz = 0.45 + bounce * 0.22;
          elL = 1.15 - groove * 0.35; elR = 1.15 + groove * 0.35;
          headYaw = -groove * 0.16;
        }
        break;
      }
      case 10: { // Desequilibrios progresivos (0 traspié, 1 carga de hombro, 2 amago de caída tocando el césped en ventaja)
        const env = Math.sin(clamp(prog, 0, 1) * Math.PI);
        if (aux === 1) {
          // Recoil lateral por choque cuerpo a cuerpo
          const sLoc = (seed % 2 ? 1 : -1);
          roll = 0.34 * env * sLoc; lean = 0.22 * env; torsoYaw = -0.28 * env * sLoc;
          knL += 0.38 * env; knR += 0.34 * env;
          shLz = 0.85 * env; shRz = 0.85 * env; shLx = 0.48 * env; shRx = 0.48 * env;
        } else if (aux === 2) {
          // Casi-caída en ley de la ventaja: mano rozando el suelo y reincorporación en carrera
          yOff -= 0.16 * env;
          lean = 0.76 * env;
          roll = 0.22 * env;
          thR = 0.56 * env; knR = 0.92 * env; thL = -0.32 * env; knL = 0.54 * env;
          shRx = 1.62 * env; elR = 0.18; shLx = -0.45 * env; shLz = 0.65 * env;
          head = -0.42 * env;
        } else {
          const wob = Math.sin(time * 16);
          lean = 0.44 * env; roll = wob * 0.16 * env; torsoYaw = wob * 0.24 * env;
          knL += 0.25 * env; knR += 0.35 * env;
          shLz = 0.92 * env; shRz = 0.96 * env; shLx += 0.42 * env; shRx -= 0.25 * env;
        }
        break;
      }
      case 11:
        if (aux === -1) {
          // Lenguaje corporal único al fallar según la personalidad del jugador
          const ms = look.personality ? look.personality.missStyle : 0;
          if (ms === 1) {
            // Puño frustrado hacia abajo
            const pump = Math.sin(time * 12);
            lean = 0.28; head = 0.22;
            shRx = 0.95 + pump * 0.45; elR = 1.45; shRz = 0.22;
            shLx = 0.35; elL = 0.9; shLz = 0.35;
            torsoYaw = -0.18 + pump * 0.12;
          } else if (ms === 2) {
            // Manos en la cintura y mirada baja
            lean = 0.22; head = 0.38;
            shLx = 0.22; shRx = 0.22; shLz = 0.72; shRz = 0.72;
            elL = 1.48; elR = 1.48;
            torsoYaw = Math.sin(time * 3.5) * 0.06;
          } else if (ms === 3) {
            // Aplauso resignado hacia el compañero
            const clap = Math.abs(Math.sin(time * 8.5));
            lean = 0.08; head = -0.06;
            shLx = 1.05; shRx = 1.05; elL = 1.38; elR = 1.38;
            shLz = -0.2 + clap * 0.22; shRz = -0.2 + clap * 0.22;
          } else if (ms === 4) {
            // Brazos abiertos incrédulo mirando arriba
            lean = -0.06; head = -0.26;
            shLx = 0.78; shRx = 0.78; shLz = 1.18; shRz = 1.18;
            elL = 0.58; elR = 0.58;
            torsoYaw = Math.sin(time * 4.5) * 0.14;
          } else {
            // Manos a la cabeza clásico
            lean = 0.18; head = 0.32;
            shLx = 2.15; shRx = 2.15; shLz = 0.36; shRz = 0.36;
            elL = 2.02; elR = 2.02;
            torsoYaw = Math.sin(time * 7) * 0.12;
          }
        } else if (aux === -2) {
          // Protesta dinámica al árbitro
          const w = Math.sin(time * 9);
          lean = 0.12; headYaw = w * 0.32;
          shLx = 1.05; shRx = 1.05; shLz = 1.15; shRz = 1.15;
          elL = 0.26 + w * 0.1; elR = 0.26 - w * 0.1;
          torsoYaw = w * 0.14;
        } else if (aux === 7) {
          // Gesto de inocencia ("yo no fui"): palmas arriba abiertas retrocediendo
          const sh = Math.sin(time * 6.5);
          lean = -0.06; headYaw = Math.sin(time * 5.2) * 0.26;
          shLx = 0.85; shRx = 0.85; shLz = 0.92; shRz = 0.92;
          elL = 1.15 + sh * 0.08; elR = 1.15 - sh * 0.08;
        } else if (aux === 1) { shRx = 1.5; elR = 0.05; }
        else if (aux === 2 || aux === 3) {
          // Árbitro: sacar tarjeta del bolsillo (0..0.30) -> mostrar arriba fluido (0.26..0.54) -> señalar banda en roja (0.80..1)
          const pDraw = smoothstep(0.0, 0.30, prog);
          const pRaise = smoothstep(0.26, 0.54, prog);
          const pPoint = aux === 3 ? smoothstep(0.80, 1.0, prog) : 0;
          const pDown = aux !== 3 ? smoothstep(0.84, 1.0, prog) : 0;
          shRx = lerp(lerp(0.92 * pDraw, 2.94, pRaise), 1.55, pPoint) * (1 - 0.55 * pDown);
          elR = lerp(1.92 * pDraw, 0.08, pRaise) + 0.45 * pDown;
          shRz = lerp(-0.22 * pDraw, 0.12, pRaise) + 0.62 * pPoint;
          wristR = -0.15 * pRaise;
          head = -0.10 * pRaise;
          if (prog > 0.24) card = aux;
        } else if (aux === 4) {
          // Árbitro pitando falta (silbato firme) y señalando saque
          shLx = 1.32; elL = 2.32; shLz = -0.18;
          shRx = 1.52; elR = 0.06; shRz = 0.12;
        } else if (aux === 5) { shRx = 3.0; elR = 0.05; flagUp = true; }
        else if (aux === 6) {
          // Ventaja fluida en carrera con ambos brazos extendidos hacia delante
          const sweep = smoothstep(0, 0.25, prog);
          shLx = 1.48 * sweep; shRx = 1.48 * sweep; shLz = 0.22; shRz = 0.22;
          elL = 0.08; elR = 0.08; lean = 0.1;
        }
        break;
      default:
        break;
    }
    if (holds === 2 && state !== 8) { shLx = 3.1; shRx = 3.1; elL = 0.6; elR = 0.6; shLz = 0.12; shRz = 0.12; }
    else if (holds === 1 && state !== 6 && state !== 4) { shLx = 0.98; shRx = 0.98; elL = 1.32; elR = 1.32; wristL = -0.10; wristR = -0.10; }
    if (shield && !dribbling && state === 0) {
      // Contención defensiva (jockey FIFA): cadera baja, pasos laterales fluidos y pies reactivos
      const shuf = 0.5 + 0.5 * Math.sin(phase);
      yOff -= 0.05;
      hipLz = 0.22 + strafeW * 0.16 * shuf;
      hipRz = 0.22 + strafeW * 0.16 * (1 - shuf);
      knL = 0.62 + strafeW * 0.1 * shuf; knR = 0.62 + strafeW * 0.1 * (1 - shuf);
      thL = 0.26 + sDir * 0.16 * wMove * (1 - 0.45 * strafeW);
      thR = 0.26 - sDir * 0.16 * wMove * (1 - 0.45 * strafeW);
      lean = 0.28; head = -0.14;
      shLx = 0.72; shRx = 0.72;
      shLz = 0.54; shRz = 0.54;
      elL = 1.24; elR = 1.24;
      wristL = -0.12; wristR = -0.12;
      torsoYaw = latDot * 0.12 * wMove;
      roll = s * 0.04 * wMove + latDot * 0.09 * wMove;
    } else if (shield) {
      lean = -0.05; torsoYaw = 0.22; shLz = 0.98; shRz = 0.98; knL += 0.38; knR += 0.38; hipLz = 0.14; hipRz = 0.14;
    }

    // Animación física híbrida C++20 #61: reacción PD por impulso, desaceleración, resbalón y fatiga
    if (ground && state !== 4 && state !== 6) {
      solveHybridAnimImpulseArr(
        accel, latDot, turnRate, cutForce,
        (meta && meta.impactPulse) || 0,
        (meta && meta.recoilPulse) || 0,
        (meta && meta.moisture) || 0.14,
        (meta && meta.fatigue) || 0,
        _hybOut,
      );
      lean += _hybOut[0] * 0.55;
      roll += _hybOut[1] * 0.55;
      torsoYaw += _hybOut[2] * 0.48;
      knL += _hybOut[3] * 0.45;
      knR += _hybOut[3] * 0.45;
      shLz += _hybOut[4] * 0.48;
      shRz += _hybOut[4] * 0.48;
      head += _hybOut[5] * 0.65;
      yOff -= _hybOut[6] * 0.65;
    }

    // --- Mezcla, física articular resorte-amortiguador y altura de cadera en C++20 #56 ---
    _target32[0] = thL; _target32[1] = thR; _target32[2] = knL; _target32[3] = knR;
    _target32[4] = hipLz; _target32[5] = hipRz; _target32[6] = hipYawL; _target32[7] = hipYawR;
    _target32[8] = footL; _target32[9] = footR; _target32[10] = footRollL; _target32[11] = footRollR;
    _target32[12] = shLx; _target32[13] = shRx; _target32[14] = shLz; _target32[15] = shRz;
    _target32[16] = shLy; _target32[17] = shRy;
    _target32[18] = elL; _target32[19] = elR; _target32[20] = elRollL; _target32[21] = elRollR;
    _target32[22] = wristL; _target32[23] = wristR; _target32[24] = wristRollL; _target32[25] = wristRollR;
    _target32[26] = lean; _target32[27] = torsoYaw; _target32[28] = roll;
    _target32[29] = head; _target32[30] = headYaw; _target32[31] = headRoll;
    _extra4[0] = yOff; _extra4[1] = pitch; _extra4[2] = hipOff; _extra4[3] = ground ? 1 : 0;

    const needSnap = !pose || dt <= 0 || !!(meta && meta.snap);
    const nextTrapClock = (trapping || softTouch) && !needSnap ? (pose.trapClock || 0) + dt : 0;
    const nextSkillClock = state === 0 && aux >= 1 && aux <= 7 && !needSnap && pose.lastAux === aux ? (pose.skillClock || 0) + dt : 0;
    if (!pose) {
      pose = {
        state32: new Float64Array(32),
        spring16: new Float64Array(16),
        ikOut4: new Float64Array(4),
        lastState: state, lastAux: aux, trapClock: 0, skillClock: 0,
        cloth: new PlayerClothSim(),
      };
      look._pose = pose;
    }

    solveLimbSpringIkProArr(
      _target32, pose.state32, pose.spring16, _extra4,
      dt, h, state, pose.lastState, aux, trapping || softTouch,
      accel, turnRate, seed, landImpact, needSnap,
      _out32, pose.ikOut4
    );

    const animDetail = meta && meta.animDetail !== undefined ? meta.animDetail : 2;
    const camDist = meta && meta.camDist !== undefined ? meta.camDist : 20;
    const lowDetail = animDetail === 0 || (animDetail === 1 && camDist > 34) || camDist > 52;
    const doCloth = animDetail >= 1 && camDist < 48;

    if (needSnap) {
      pose.trapClock = 0; pose.skillClock = 0;
      pose.cloth.reset();
    } else {
      const stepDt = Math.min(dt, 0.033);
      pose.trapClock = nextTrapClock;
      pose.skillClock = nextSkillClock;
      if (doCloth) {
        const wx = meta ? (meta.windX || 0) : 0.75;
        const wz = meta ? (meta.windZ || 0) : 0.35;
        const cf = Math.cos(facing), sf = Math.sin(facing);
        pose.cloth.step(stepDt, speed * fwdDot, speed * latDot, wx * sf - wz * cf, wx * cf + wz * sf, !ground, _out32[26]);
      }
    }
    pose.lastState = state;
    pose.lastAux = aux;

    thL = _out32[0]; thR = _out32[1]; knL = _out32[2]; knR = _out32[3];
    hipLz = _out32[4]; hipRz = _out32[5]; hipYawL = _out32[6]; hipYawR = _out32[7];
    footL = _out32[8]; footR = _out32[9]; footRollL = _out32[10]; footRollR = _out32[11];
    shLx = _out32[12]; shRx = _out32[13]; shLz = _out32[14]; shRz = _out32[15];
    shLy = _out32[16]; shRy = _out32[17];
    elL = _out32[18]; elR = _out32[19]; elRollL = _out32[20]; elRollR = _out32[21];
    wristL = _out32[22]; wristR = _out32[23]; wristRollL = _out32[24]; wristRollR = _out32[25];
    lean = _out32[26]; torsoYaw = _out32[27]; roll = _out32[28];
    head = _out32[29]; headYaw = _out32[30]; headRoll = _out32[31];
    yOff = pose.ikOut4[0];
    const hipY = pose.ikOut4[1];
    pitch = pose.ikOut4[2];

    const sw = look.shoulderW || 1;
    const ll = look.legLen || 1;
    const thighL = 0.44 * h * ll;
    const calfL = 0.422 * h * ll;
    const legLift = (ll - 1) * 0.40 * h;
    const dirt = clamp(look.wear ? look.wear.dirt : 0, 0, 1);
    const sweat = clamp(look.wear ? look.wear.sweat : 0, 0, 1);
    const mudCol = [0.22, 0.16, 0.10];
    const mixC = (c, d, t) => [c[0] * (1 - t) + d[0] * t, c[1] * (1 - t) + d[1] * t, c[2] * (1 - t) + d[2] * t];

    // --- Matrices jerárquicas 32-DOF ---
    M.fromTranslation(R, x, y + yOff + hipY + legLift, z);
    M.rotateY(R, R, Math.PI / 2 - facing);
    if (pitch) M.rotateX(R, R, pitch);
    if (roll) M.rotateZ(R, R, roll);
    const L = this.limbs, S = this.spheres;
    const sk = mixC(look.skin, [look.skin[0] * 0.90, look.skin[1] * 0.89, look.skin[2] * 0.88], sweat * 0.65);
    const sl = mixC(look.sleeve, [look.sleeve[0] * 0.84, look.sleeve[1] * 0.84, look.sleeve[2] * 0.86], sweat * 0.38);
    const sh = mixC(look.shorts, mudCol, dirt * 0.44);
    const so = mixC(look.sockColor || look.socks, mudCol, dirt * 0.58);
    const bt = mixC(look.boots, mudCol, dirt * 0.52);
    const btAcc = mixC(look.bootAccent || look.accent || [1, 1, 1], mudCol, dirt * 0.44);
    const sr = mixC(look.shirt || sl, mudCol, dirt * 0.18);
    const cloth = pose.cloth;

    // Pelvis anatómica
    M.translate(T, R, 0, 0.04 * h, 0);
    M.scale(T, T, 0.182 * h * bw, 0.135 * h, 0.136 * h * bw);
    this.pelvis.push(T, sh[0], sh[1], sh[2]);

    // Torso atlético con anchura de hombros y torsión axial única por jugador
    M.rotateX(SP, R, lean);
    if (torsoYaw) M.rotateY(SP, SP, torsoYaw);
    M.translate(T, SP, 0, 0.03 * h, 0);
    M.scale(T, T, 0.228 * h * bw * sw, 0.525 * h, 0.148 * h * bw);
    const rc = look.rect;
    this.torsos.push(T, 1, 1, 1, 1, rc[0], rc[1], rc[2], rc[3]);

    // Faldones de camiseta XPBD alrededor de la cintura (omitidos en LOD lejano / Ultra Baja)
    if (!lowDetail) {
      for (let ci = 0; ci < 4; ci++) {
        const ox = cloth.offX[ci] * h * bw, oy = cloth.offY[ci] * h, oz = cloth.offZ[ci] * h * bw;
        const fb = ci < 2;
        M.translate(T, SP, ox, 0.045 * h + oy, oz);
        M.rotateX(T, T, oz * 1.35);
        M.rotateZ(T, T, -ox * 1.15);
        M.scale(T, T, (fb ? 0.32 : 0.055) * h * bw, 0.115 * h, (fb ? 0.052 : 0.23) * h * bw);
        this.boxes.push(T, sr[0], sr[1], sr[2]);
      }
    }

    // Cuello y cabeza 3-DOF (morfología facial, ojos, cejas, nariz, barba y detalles únicos)
    const hsHead = (meta && meta.headScale ? meta.headScale : 1) * (look.headScale || 1);
    const fm = look.faceMorph || { jawWidth: 1, jawHeight: 1, noseLen: 1, noseWidth: 1, browThick: 1, browTilt: 0, browDrop: 0 };
    M.translate(T, SP, 0, 0.625 * h, -0.005 * h);
    M.scale(T, T, 0.046 * h * bw, 0.092 * h, 0.048 * h);
    L.push(T, sk[0], sk[1], sk[2]);

    // Tatuaje en cuello, clavícula/pecho alto o nuca opcional
    const tatCol = look.tattooInk || [0.14, 0.16, 0.20];
    if (!lowDetail && (look.tattoo === 'neck' || look.tattoo === 'full_tribal')) {
      M.translate(T, SP, 0, 0.618 * h, 0.025 * h);
      M.scale(T, T, 0.072 * h * bw, 0.03 * h, 0.036 * h);
      this.boxes.push(T, tatCol[0], tatCol[1], tatCol[2]);
    }
    if (!lowDetail && look.chestTattoo && look.chestTattoo !== 'none') {
      M.translate(T, SP, 0, 0.592 * h, 0.045 * h);
      M.scale(T, T, 0.088 * h * bw, 0.018 * h, 0.026 * h);
      this.boxes.push(T, tatCol[0], tatCol[1], tatCol[2]);
    }
    if (!lowDetail && look.backTattoo && look.backTattoo !== 'none') {
      M.translate(T, SP, 0, 0.598 * h, -0.044 * h);
      M.scale(T, T, 0.082 * h * bw, 0.022 * h, 0.022 * h);
      this.boxes.push(T, tatCol[0], tatCol[1], tatCol[2]);
    }

    // Cadenas 3D apiladas estéticamente alrededor del cuello y sobre el pecho
    if (!lowDetail) {
      const chMap = {
        gold_chain: { col: [0.98, 0.80, 0.14], acc: [1.0, 0.94, 0.56], p: 'none', thick: 1.0 },
        cuban_gold: { col: [0.94, 0.72, 0.08], acc: [1.0, 0.96, 0.64], p: 'medallion', thick: 1.45 },
        silver_chain: { col: [0.80, 0.84, 0.90], acc: [0.98, 0.99, 1.0], p: 'none', thick: 1.0 },
        diamond_chain: { col: [0.92, 0.96, 1.0], acc: [0.56, 0.86, 1.0], p: 'diamond', thick: 1.35 },
        cross_gold: { col: [0.98, 0.80, 0.14], acc: [1.0, 0.94, 0.56], p: 'cross', thick: 1.05 },
        chrome_cross: { col: [0.88, 0.91, 0.96], acc: [0.98, 0.99, 1.0], p: 'cross', thick: 1.18 },
        rosegold_chain: { col: [0.91, 0.64, 0.58], acc: [0.99, 0.88, 0.88], p: 'medallion', thick: 1.15 },
        obsidian_chain: { col: [0.22, 0.25, 0.32], acc: [0.72, 0.78, 0.86], p: 'cross', thick: 1.18 },
      };
      const stack = [];
      if (Array.isArray(look.customChains) && look.customChains.length) {
        for (const cc of look.customChains) {
          stack.push({
            col: cc.col,
            acc: cc.iced ? [0.82, 0.96, 1.0] : cc.acc,
            p: ['diamond', 'crown', 'star'].includes(cc.pendant) ? 'diamond' : (cc.pendant === 'anchor' || cc.pendant === 'gothic_cross') ? 'cross' : 'medallion',
            thick: cc.thick || 1.25,
            iced: !!cc.iced,
          });
        }
      } else if (look.customChain) {
        const cc = look.customChain;
        stack.push({
          col: cc.col,
          acc: cc.iced ? [0.82, 0.96, 1.0] : cc.acc,
          p: ['diamond', 'crown', 'star'].includes(cc.pendant) ? 'diamond' : (cc.pendant === 'anchor' || cc.pendant === 'gothic_cross') ? 'cross' : 'medallion',
          thick: cc.thick || 1.25,
          iced: !!cc.iced,
        });
      }
      const presetList = Array.isArray(look.chains) && look.chains.length
        ? look.chains
        : (!stack.length && look.chain && look.chain !== 'none' ? [look.chain] : []);
      for (const cid of presetList) {
        if (chMap[cid]) stack.push(chMap[cid]);
      }
      const renderCount = Math.min(4, stack.length);
      for (let idx = 0; idx < renderCount; idx++) {
        const ch = stack[idx];
        const dropY = idx * 0.028 * h;
        const fwdZ = idx * 0.007 * h * bw;
        for (let ci = -3; ci <= 3; ci++) {
          const frac = Math.abs(ci) / 3;
          const cx = ci * (0.025 + idx * 0.003) * h * bw;
          const cy = (0.556 - (1 - frac) * (0.056 + idx * 0.026)) * h;
          const cz = (0.045 + (1 - frac) * 0.082) * h * bw + fwdZ;
          M.translate(T, SP, cx, cy, cz);
          M.scale(T, T, 0.017 * h * ch.thick, 0.014 * h * ch.thick, 0.016 * h * ch.thick);
          const linkCol = ch.iced && (ci % 2 === 0) ? [0.95, 0.98, 1.0] : ch.col;
          S.push(T, linkCol[0], linkCol[1], linkCol[2]);
        }
        if (idx === 0) {
          M.translate(T, SP, 0, 0.565 * h, -0.052 * h);
          M.scale(T, T, 0.118 * h * bw, 0.014 * h * ch.thick, 0.018 * h * ch.thick);
          this.boxes.push(T, ch.col[0], ch.col[1], ch.col[2]);
        }
        const pY = 0.470 * h - dropY;
        const pZ = 0.132 * h * bw + fwdZ;
        if (ch.p === 'medallion') {
          M.translate(T, SP, 0, pY, pZ);
          M.scale(T, T, 0.032 * h, 0.032 * h, 0.010 * h);
          S.push(T, ch.acc[0], ch.acc[1], ch.acc[2]);
        } else if (ch.p === 'diamond') {
          M.translate(T, SP, 0, pY + 0.002 * h, pZ + 0.002 * h);
          M.rotateZ(T, T, Math.PI / 4);
          M.scale(T, T, 0.036 * h, 0.036 * h, 0.014 * h);
          this.boxes.push(T, ch.acc[0], ch.acc[1], ch.acc[2]);
        } else if (ch.p === 'cross') {
          M.translate(T, SP, 0, pY - 0.006 * h, pZ);
          M.scale(T, T, 0.014 * h, 0.056 * h, 0.010 * h);
          this.boxes.push(T, ch.col[0], ch.col[1], ch.col[2]);
          M.translate(T, SP, 0, pY + 0.006 * h, pZ);
          M.scale(T, T, 0.042 * h, 0.013 * h, 0.010 * h);
          this.boxes.push(T, ch.col[0], ch.col[1], ch.col[2]);
        }
      }
    }

    // Cuello térmico / Snood y cinta kinesiológica cervical
    if (!lowDetail && look.neckScarf && look.neckScarf !== 'none') {
      const nsCol = look.neckScarf === 'team' ? sh : (typeof look.neckScarf === 'string' && look.neckScarf.startsWith('#') ? hexToRgb(look.neckScarf) : [0.08, 0.09, 0.12]);
      M.translate(T, SP, 0, 0.595 * h, 0.008 * h);
      M.scale(T, T, 0.165 * h * bw, 0.095 * h, 0.165 * h * bw);
      this.boxes.push(T, nsCol[0], nsCol[1], nsCol[2]);
    }
    if (!lowDetail && typeof look.neckTape === 'string' && look.neckTape.startsWith('#')) {
      const ntCol = hexToRgb(look.neckTape);
      M.translate(T, SP, -0.072 * h * bw, 0.565 * h, 0.056 * h * bw);
      M.rotateZ(T, T, 0.45);
      M.scale(T, T, 0.022 * h * bw, 0.086 * h, 0.014 * h * bw);
      this.boxes.push(T, ntCol[0], ntCol[1], ntCol[2]);
    }

    M.translate(H, SP, 0, (0.72 + (hsHead - 1) * 0.095) * h, 0.014 * h);
    if (headYaw) M.rotateY(H, H, headYaw);
    if (headRoll) M.rotateZ(H, H, headRoll);
    if (head) M.rotateX(H, H, head);
    M.scale(T, H, 0.098 * h * hsHead * (0.94 + fm.jawWidth * 0.06), 0.122 * h * hsHead * (0.95 + fm.jawHeight * 0.05), 0.108 * h * hsHead);
    this.heads.push(T, sk[0], sk[1], sk[2]);

    // Rasgos faciales y detalles (LOD cercano/medio)
    if (!lowDetail) {
      // Ojos (esclerótica + iris de color único)
      const eyeCol = look.eyeColor || [0.22, 0.14, 0.10];
      for (let es = -1; es <= 1; es += 2) {
        M.translate(T, H, es * 0.036 * h * hsHead, 0.012 * h * hsHead, 0.094 * h * hsHead);
        M.scale(T, T, 0.014 * h * hsHead, 0.010 * h * hsHead, 0.008 * h * hsHead);
        S.push(T, 0.96, 0.96, 0.97);
        M.translate(T, H, es * 0.036 * h * hsHead, 0.012 * h * hsHead, 0.101 * h * hsHead);
        M.scale(T, T, 0.008 * h * hsHead, 0.008 * h * hsHead, 0.006 * h * hsHead);
        S.push(T, eyeCol[0], eyeCol[1], eyeCol[2]);
        // Cejas inclinadas según preset facial
        M.translate(T, H, es * 0.036 * h * hsHead, (0.036 + fm.browDrop * 0.025) * h * hsHead, 0.096 * h * hsHead);
        M.rotateZ(T, T, es * fm.browTilt);
        M.scale(T, T, 0.034 * h * hsHead, 0.010 * h * hsHead * fm.browThick, 0.012 * h * hsHead);
        this.boxes.push(T, look.hairBase ? look.hairBase[0] : look.hair[0], look.hairBase ? look.hairBase[1] : look.hair[1], look.hairBase ? look.hairBase[2] : look.hair[2]);
      }
      // Nariz esculpida según seed
      M.translate(T, H, 0, -0.012 * h * hsHead, 0.102 * h * hsHead);
      M.scale(T, T, 0.020 * h * hsHead * fm.noseWidth, 0.034 * h * hsHead * fm.noseLen, 0.026 * h * hsHead);
      this.boxes.push(T, sk[0] * 0.94, sk[1] * 0.92, sk[2] * 0.90);

      // Detalles únicos: pecas, cicatrices o tira nasal deportiva
      if (look.detail === 'band_nose' || (typeof look.noseBridgeStrip === 'string' && look.noseBridgeStrip.startsWith('#'))) {
        const nbCol = (typeof look.noseBridgeStrip === 'string' && look.noseBridgeStrip.startsWith('#')) ? hexToRgb(look.noseBridgeStrip) : [0.95, 0.96, 0.98];
        M.translate(T, H, 0, -0.008 * h * hsHead, 0.114 * h * hsHead);
        M.scale(T, T, 0.036 * h * hsHead, 0.010 * h * hsHead, 0.008 * h * hsHead);
        this.boxes.push(T, nbCol[0], nbCol[1], nbCol[2]);
      } else if (look.detail === 'scar_brow') {
        M.translate(T, H, 0.038 * h * hsHead, 0.036 * h * hsHead, 0.102 * h * hsHead);
        M.rotateZ(T, T, 0.45);
        M.scale(T, T, 0.008 * h * hsHead, 0.028 * h * hsHead, 0.008 * h * hsHead);
        this.boxes.push(T, sk[0] * 0.72, sk[1] * 0.62, sk[2] * 0.62);
      } else if (look.detail === 'scar_cheek') {
        M.translate(T, H, -0.044 * h * hsHead, -0.018 * h * hsHead, 0.094 * h * hsHead);
        M.rotateZ(T, T, -0.35);
        M.scale(T, T, 0.028 * h * hsHead, 0.007 * h * hsHead, 0.008 * h * hsHead);
        this.boxes.push(T, sk[0] * 0.70, sk[1] * 0.60, sk[2] * 0.60);
      } else if (look.detail === 'freckles') {
        for (let fs = -1; fs <= 1; fs += 2) {
          M.translate(T, H, fs * 0.038 * h * hsHead, -0.018 * h * hsHead, 0.092 * h * hsHead);
          M.scale(T, T, 0.012 * h * hsHead, 0.008 * h * hsHead, 0.006 * h * hsHead);
          S.push(T, sk[0] * 0.72, sk[1] * 0.62, sk[2] * 0.56);
        }
      }

      // Accesorios faciales 3D: máscara protectora, gafas deportivas o aretes
      if (look.faceAccessory === 'visor_mask') {
        M.translate(T, H, 0, 0.004 * h * hsHead, 0.104 * h * hsHead);
        M.scale(T, T, 0.146 * h * hsHead, 0.046 * h * hsHead, 0.024 * h * hsHead);
        this.boxes.push(T, 0.08, 0.09, 0.12);
      } else if (look.faceAccessory === 'sports_glasses') {
        M.translate(T, H, 0, 0.014 * h * hsHead, 0.106 * h * hsHead);
        M.scale(T, T, 0.136 * h * hsHead, 0.024 * h * hsHead, 0.016 * h * hsHead);
        this.boxes.push(T, 0.10, 0.62, 0.92);
        for (let gs = -1; gs <= 1; gs += 2) {
          M.translate(T, H, gs * 0.088 * h * hsHead, 0.014 * h * hsHead, 0.056 * h * hsHead);
          M.scale(T, T, 0.010 * h * hsHead, 0.010 * h * hsHead, 0.098 * h * hsHead);
          this.boxes.push(T, 0.08, 0.10, 0.14);
        }
      } else if (look.faceAccessory === 'stud_earring') {
        for (let es = -1; es <= 1; es += 2) {
          M.translate(T, H, es * 0.104 * h * hsHead, -0.018 * h * hsHead, 0.004 * h * hsHead);
          M.scale(T, T, 0.015 * h * hsHead, 0.015 * h * hsHead, 0.015 * h * hsHead);
          S.push(T, 0.99, 0.86, 0.24);
        }
      }

      // Pintura antireflejo bajo los ojos
      if (look.eyeBlack && look.eyeBlack !== 'none') {
        for (let es = -1; es <= 1; es += 2) {
          M.translate(T, H, es * 0.042 * h * hsHead, -0.014 * h * hsHead, 0.098 * h * hsHead);
          M.scale(T, T, look.eyeBlack === 'war' ? 0.036 * h * hsHead : 0.028 * h * hsHead, look.eyeBlack === 'double' ? 0.016 * h * hsHead : 0.010 * h * hsHead, 0.008 * h * hsHead);
          this.boxes.push(T, 0.05, 0.05, 0.06);
        }
      }

      // Brillo de sudor progresivo en la frente
      if (sweat > 0.35) {
        const swA = Math.min(0.45, (sweat - 0.35) * 0.7);
        M.translate(T, H, 0, 0.056 * h * hsHead, 0.095 * h * hsHead);
        M.scale(T, T, 0.048 * h * hsHead, 0.014 * h * hsHead, 0.010 * h * hsHead);
        S.push(T, Math.min(1, sk[0] + swA), Math.min(1, sk[1] + swA), Math.min(1, sk[2] + swA));
      }

      // Vello facial diferenciado (full, profiled, stubble, goatee, mustache)
      const fh = look.facialHair || (look.beard ? 'full' : 'clean');
      if (fh === 'full' || fh === 'profiled') {
        M.translate(T, H, 0, -0.058 * h * hsHead, 0.028 * h * hsHead);
        M.scale(T, T, 0.082 * h * hsHead * fm.jawWidth * (fh === 'profiled' ? 0.94 : 1), 0.062 * h * hsHead * (fh === 'profiled' ? 0.78 : 1), 0.082 * h * hsHead);
        S.push(T, look.beardCol[0], look.beardCol[1], look.beardCol[2]);
      } else if (fh === 'stubble') {
        const stb = mixC(sk, look.beardCol, 0.52);
        M.translate(T, H, 0, -0.058 * h * hsHead, 0.032 * h * hsHead);
        M.scale(T, T, 0.078 * h * hsHead * fm.jawWidth, 0.048 * h * hsHead, 0.074 * h * hsHead);
        S.push(T, stb[0], stb[1], stb[2]);
      } else if (fh === 'goatee') {
        M.translate(T, H, 0, -0.068 * h * hsHead, 0.072 * h * hsHead);
        M.scale(T, T, 0.036 * h * hsHead, 0.034 * h * hsHead, 0.038 * h * hsHead);
        S.push(T, look.beardCol[0], look.beardCol[1], look.beardCol[2]);
      } else if (fh === 'mustache') {
        M.translate(T, H, 0, -0.034 * h * hsHead, 0.094 * h * hsHead);
        M.scale(T, T, 0.054 * h * hsHead, 0.014 * h * hsHead, 0.016 * h * hsHead);
        this.boxes.push(T, look.beardCol[0], look.beardCol[1], look.beardCol[2]);
      }
    }

    // Cabello + estilos extendidos (5 tupé, 6 trenzas, 7 moño samurái, 8 undercut) + fade + mechas + cinta
    if (look.hairStyle < 4) {
      const hs = clamp(look.hairStyle, 0, 3);
      M.scale(T, H, 0.098 * h * hsHead, 0.122 * h * hsHead, 0.108 * h * hsHead);
      this.hairs[hs].push(T, look.hair[0], look.hair[1], look.hair[2]);
      if (!lowDetail && look.hairFade) {
        M.translate(T, H, 0, 0.025 * h * hsHead, -0.012 * h * hsHead);
        M.scale(T, T, 0.188 * h * hsHead, 0.032 * h * hsHead, 0.194 * h * hsHead);
        this.boxes.push(T, look.hairFade[0], look.hairFade[1], look.hairFade[2]);
      }
      if (!lowDetail && look.rawHairStyle === 5) {
        // Tupé texturizado con volumen frontal
        M.translate(T, H, 0, 0.118 * h * hsHead, 0.048 * h * hsHead);
        M.rotateX(T, T, -0.22);
        M.scale(T, T, 0.128 * h * hsHead, 0.048 * h * hsHead, 0.115 * h * hsHead);
        this.boxes.push(T, look.hair[0], look.hair[1], look.hair[2]);
      } else if (!lowDetail && look.rawHairStyle === 6) {
        // Trenzas / rastitas posteriores
        for (let bi = -2; bi <= 2; bi++) {
          M.translate(T, H, bi * 0.034 * h * hsHead, -0.01 * h * hsHead, -0.108 * h * hsHead);
          M.scale(T, T, 0.022 * h * hsHead, 0.145 * h * hsHead, 0.024 * h * hsHead);
          this.boxes.push(T, look.hair[0], look.hair[1], look.hair[2]);
        }
      } else if (!lowDetail && look.rawHairStyle === 7) {
        // Moño samurái en la coronilla posterior
        M.translate(T, H, 0, 0.068 * h * hsHead, -0.125 * h * hsHead);
        M.scale(T, T, 0.046 * h * hsHead, 0.046 * h * hsHead, 0.046 * h * hsHead);
        S.push(T, look.hair[0], look.hair[1], look.hair[2]);
      }
      if (!lowDetail && look.hasHighlights && look.hairHighlight) {
        M.translate(T, H, 0.018 * h * hsHead, 0.098 * h * hsHead, 0.028 * h * hsHead);
        M.scale(T, T, 0.052 * h * hsHead, 0.024 * h * hsHead, 0.102 * h * hsHead);
        this.boxes.push(T, look.hairHighlight[0], look.hairHighlight[1], look.hairHighlight[2]);
      }
    }
    if (!lowDetail && look.headband) {
      const hc = look.headbandCol || [0.96, 0.96, 0.98];
      M.translate(T, H, 0, 0.052 * h * hsHead, 0.012 * h * hsHead);
      M.scale(T, T, 0.198 * h * hsHead, 0.020 * h * hsHead, 0.212 * h * hsHead);
      this.boxes.push(T, hc[0], hc[1], hc[2]);
    }

    // Brazos, codos, antebrazos pronados, tatuajes y muñecas/manos articuladas (side = +1 izquierdo, -1 derecho)
    for (let side = 1; side >= -1; side -= 2) {
      const sx = side > 0 ? shLx : shRx, sz = side > 0 ? shLz : shRz, sy = side > 0 ? shLy : shRy;
      const el = side > 0 ? elL : elR, elRoll = side > 0 ? elRollL : elRollR;
      const wr = side > 0 ? wristL : wristR, wrRoll = side > 0 ? wristRollL : wristRollR;
      M.translate(J, SP, side * 0.214 * h * bw * sw, 0.52 * h, 0);
      M.rotateZ(J, J, side * sz);
      M.rotateX(J, J, -sx);
      if (sy) M.rotateY(J, J, side * sy);
      M.scale(T, J, 0.068 * h * bw, 0.068 * h * bw, 0.068 * h * bw);
      S.push(T, sl[0], sl[1], sl[2]);
      M.scale(T, J, 0.056 * h * bw, 0.272 * h, 0.056 * h * bw);
      this.arms.push(T, sl[0], sl[1], sl[2]);
      if (look.accent && !look.longSleeve && !lowDetail) {
        M.translate(T, J, 0, -0.252 * h, 0);
        M.scale(T, T, 0.098 * h * bw, 0.026 * h, 0.098 * h * bw);
        this.boxes.push(T, look.accent[0], look.accent[1], look.accent[2]);
      }
      if (side > 0 && captain) {
        M.translate(T, J, 0, -0.17 * h, 0);
        M.scale(T, T, 0.118 * h * bw, 0.052 * h, 0.118 * h * bw);
        this.boxes.push(T, 1, 0.84, 0.12);
      }
      M.translate(K, J, 0, -0.27 * h, 0);
      // Articulación del codo (esfera orgánica continua)
      M.scale(T, K, 0.045 * h * bw, 0.045 * h * bw, 0.045 * h * bw);
      if (look.longSleeve) S.push(T, sl[0], sl[1], sl[2]);
      else S.push(T, sk[0], sk[1], sk[2]);

      M.rotateX(K, K, -el);
      if (elRoll) M.rotateY(K, K, side * elRoll);
      M.scale(T, K, 0.048 * h * bw, 0.252 * h, 0.048 * h * bw);
      if (look.longSleeve) this.forearms.push(T, sl[0], sl[1], sl[2]);
      else this.forearms.push(T, sk[0], sk[1], sk[2]);

      // Tatuajes de antebrazo opcionales con color de tinta personalizado
      const hasArmTat = !lowDetail && !look.longSleeve && (
        look.tattoo === 'full_tribal'
        || look.tattoo === 'both_arms'
        || (side > 0 && look.tattoo === 'arm_l')
        || (side < 0 && look.tattoo === 'arm_r')
      );
      if (hasArmTat) {
        M.translate(T, K, 0, -0.115 * h, 0);
        M.scale(T, T, 0.064 * h * bw, 0.095 * h, 0.062 * h * bw);
        this.boxes.push(T, tatCol[0], tatCol[1], tatCol[2]);
      }

      const sideArmTat = side > 0
        ? (look.armTattooLeft && look.armTattooLeft !== 'none' ? look.armTattooLeft : (look.armTattoo && look.armTattoo !== 'none' && (look.armTattooSide || 'both') !== 'right' ? look.armTattoo : 'none'))
        : (look.armTattooRight && look.armTattooRight !== 'none' ? look.armTattooRight : (look.armTattoo && look.armTattoo !== 'none' && (look.armTattooSide || 'both') !== 'left' ? look.armTattoo : 'none'));
      if (!lowDetail && sideArmTat !== 'none' && !look.longSleeve) {
        const tatCol = look.tattooInk || [0.14, 0.16, 0.22];
        M.translate(T, K, 0, -0.105 * h, 0);
        M.scale(T, T, 0.064 * h * bw, 0.145 * h, 0.062 * h * bw);
        this.boxes.push(T, tatCol[0], tatCol[1], tatCol[2]);
      }

      // Manga de compresión personalizada
      if (!lowDetail && look.armSleeve && look.armSleeve !== 'none' && (
        look.armSleeve === 'both'
        || (side > 0 && look.armSleeve === 'left')
        || (side < 0 && look.armSleeve === 'right')
      )) {
        const asc = typeof look.armSleeveColor === 'string' && look.armSleeveColor.startsWith('#') ? hexToRgb(look.armSleeveColor) : sl;
        M.translate(T, K, 0, -0.105 * h, 0);
        M.scale(T, T, 0.068 * h * bw, 0.21 * h, 0.066 * h * bw);
        this.boxes.push(T, asc[0], asc[1], asc[2]);
      }

      // Brazalete de capitán personalizado (brazo izq.)
      if (!lowDetail && side > 0 && look.captainBand && look.captainBand !== 'none') {
        const cbHex = look.captainBand === 'gold' ? '#eab308' : look.captainBand === 'black' ? '#111827' : look.captainBand === 'blue' ? '#0284c7' : look.captainBand === 'red' ? '#dc2626' : '#ec4899';
        const cbCol = hexToRgb(cbHex);
        M.translate(T, K, 0, -0.025 * h, 0);
        M.scale(T, T, 0.072 * h * bw, 0.056 * h, 0.070 * h * bw);
        this.boxes.push(T, cbCol[0], cbCol[1], cbCol[2]);
      }

      if (!lowDetail && !look.gloves && look.wristMask && (side > 0 ? (look.wristMask & 1) : (look.wristMask & 2))) {
        const wc = look.wristCol || [0.95, 0.96, 0.98];
        M.translate(T, K, 0, -0.205 * h, 0);
        M.scale(T, T, 0.068 * h * bw, 0.048 * h, 0.062 * h * bw);
        this.boxes.push(T, wc[0], wc[1], wc[2]);
      }

      // Guantes de campo / frío (cuando no es arquero)
      if (!lowDetail && !look.gloves && typeof look.glovesField === 'string' && look.glovesField.startsWith('#')) {
        const fg = hexToRgb(look.glovesField);
        M.translate(T, K, 0, -0.268 * h, 0);
        M.scale(T, T, 0.058 * h * bw, 0.062 * h, 0.054 * h * bw);
        this.boxes.push(T, fg[0], fg[1], fg[2]);
      }

      // Reloj 3D equipado en la muñeca izquierda (visible sobre piel o muñequera)
      if (!lowDetail && !look.gloves && side > 0 && look.watch && look.watch !== 'none') {
        const wtMap = {
          gold: { strap: [0.85, 0.65, 0.10], bezel: [1.0, 0.85, 0.24], dial: [0.08, 0.10, 0.14] },
          silver: { strap: [0.64, 0.69, 0.76], bezel: [0.92, 0.95, 0.98], dial: [0.06, 0.10, 0.18] },
          rosegold: { strap: [0.76, 0.52, 0.46], bezel: [0.95, 0.72, 0.65], dial: [0.14, 0.11, 0.20] },
          diamond: { strap: [0.82, 0.87, 0.93], bezel: [0.98, 0.99, 1.0], dial: [0.22, 0.75, 0.98] },
          sport: { strap: [0.12, 0.16, 0.21], bezel: [0.24, 0.28, 0.34], dial: [0.16, 0.82, 0.40] },
        };
        const wt = look.customWatch || wtMap[look.watch];
        if (wt) {
          const boldCase = look.customWatch && ['diamond_crown', 'tourbillon', 'diver_bezel', 'futurista_led', 'driver_bullhead'].includes(look.customWatch.shape);
          const cSz = boldCase ? 0.046 : 0.040;
          // Correa metálica / deportiva
          M.translate(T, K, 0, -0.232 * h, 0);
          M.scale(T, T, 0.084 * h * bw, 0.026 * h, 0.082 * h * bw);
          this.boxes.push(T, wt.strap[0], wt.strap[1], wt.strap[2]);
          // Caja del reloj en el dorso de la muñeca
          M.translate(T, K, 0.042 * h * bw, -0.232 * h, 0.018 * h);
          M.scale(T, T, 0.022 * h * bw, cSz * h, cSz * h);
          this.boxes.push(T, wt.bezel[0], wt.bezel[1], wt.bezel[2]);
          // Carátula / esfera brillante
          M.translate(T, K, 0.052 * h * bw, -0.232 * h, 0.018 * h);
          M.scale(T, T, 0.008 * h * bw, (cSz - 0.012) * h, (cSz - 0.012) * h);
          this.boxes.push(T, wt.dial[0], wt.dial[1], wt.dial[2]);
        }
      }

      // Muñeca articulada + mano / guante
      M.translate(W, K, 0, -0.242 * h, 0);
      if (wrRoll) M.rotateZ(W, W, side * wrRoll);
      if (wr) M.rotateX(W, W, wr);
      const g = look.gloves;
      if (g) {
        M.scale(T, W, 0.056 * h, 0.095 * h, 0.052 * h);
        this.gloves.push(T, g[0], g[1], g[2]);
      } else {
        M.scale(T, W, 0.042 * h, 0.08 * h, 0.04 * h);
        this.hands.push(T, sk[0], sk[1], sk[2]);
        if (!lowDetail) {
          const fingerZ = { thumb: 0.022, index: 0.014, middle: 0.004, ring: -0.006, pinky: -0.015 };
          const ringItems = [];
          const presetRingMap = {
            gold_band: { metal: [0.98, 0.80, 0.14], gem: null, finger: 'ring', hand: 'left' },
            silver_band: { metal: [0.80, 0.84, 0.90], gem: null, finger: 'middle', hand: 'left' },
            diamond_ring: { metal: [0.88, 0.92, 0.96], gem: [0.76, 0.94, 1.0], finger: 'ring', hand: 'right' },
            ruby_signet: { metal: [0.92, 0.72, 0.10], gem: [0.94, 0.25, 0.25], finger: 'index', hand: 'right' },
            chrome_ring: { metal: [0.88, 0.91, 0.96], gem: [0.08, 0.10, 0.14], finger: 'index', hand: 'left' },
            champ_ring: { metal: [0.96, 0.62, 0.04], gem: [0.22, 0.75, 0.98], finger: 'pinky', hand: 'right' },
          };
          const hKey = side > 0 ? 'left' : 'right';
          if (Array.isArray(look.customRings)) {
            for (const cr of look.customRings) if (cr.hand === hKey) ringItems.push(cr);
          }
          if (Array.isArray(look.rings)) {
            for (const rid of look.rings) {
              const pr = presetRingMap[rid];
              if (pr && pr.hand === hKey) ringItems.push(pr);
            }
          }
          for (const rg of ringItems.slice(0, 5)) {
            const fz = (fingerZ[rg.finger] ?? -0.006) * h;
            const fy = rg.finger === 'thumb' ? -0.042 * h : -0.064 * h;
            M.translate(T, W, 0, fy, fz);
            M.scale(T, T, 0.032 * h, 0.011 * h, 0.015 * h);
            this.boxes.push(T, rg.metal[0], rg.metal[1], rg.metal[2]);
            if (rg.gem) {
              M.translate(T, W, side * 0.018 * h, fy, fz);
              M.scale(T, T, 0.010 * h, 0.012 * h, 0.012 * h);
              S.push(T, rg.gem[0], rg.gem[1], rg.gem[2]);
            }
          }
        }
      }
      if (side < 0 && (card || look.flag)) {
        M.translate(T, W, 0, -0.118 * h, 0);
        if (card) {
          M.scale(T, T, 0.085, 0.12, 0.01);
          if (card === 2) this.boxes.push(T, 1, 0.86, 0.1); else this.boxes.push(T, 0.9, 0.1, 0.1);
        } else {
          M.translate(T, T, 0, flagUp ? -0.22 : -0.1, 0);
          M.scale(T, T, 0.3, 0.26, 0.012);
          this.boxes.push(T, look.flag[0], look.flag[1], look.flag[2]);
        }
      }
    }

    // Piernas 6-DOF: longitud de pierna única, medias (altas/medias/bajas/vendadas), tatuajes y botas / baby fútbol
    const isFutsal = !!look.futsal;
    const sockStyle = isFutsal ? (look.sockStyle === 'high' ? 'mid' : 'low') : (look.sockStyle || 'high');
    const sockFrac = sockStyle === 'low' ? 0.34 : sockStyle === 'mid' ? 0.62 : 1.0;
    const futCol = isFutsal ? (look.futsalBoot || FUTSAL_BOOTS[(look.number || 0) % FUTSAL_BOOTS.length]) : bt;
    for (let side = 1; side >= -1; side -= 2) {
      const th = side > 0 ? thL : thR;
      const kn = side > 0 ? knL : knR;
      const hz = side > 0 ? hipLz : hipRz;
      const hyw = side > 0 ? hipYawL : hipYawR;
      const fp = side > 0 ? footL : footR;
      const fr = side > 0 ? footRollL : footRollR;
      M.translate(J, R, side * 0.094 * h * bw, 0, 0);
      if (hz) M.rotateZ(J, J, side * hz);
      if (hyw) M.rotateY(J, J, side * hyw);
      M.rotateX(J, J, -th);
      const flare = 1 + Math.min(0.18, Math.hypot(cloth.offX[side > 0 ? 2 : 3], cloth.offZ[0] - cloth.offZ[1]) * 0.35);
      M.scale(T, J, 0.104 * h * bw * flare, 0.218 * h, 0.106 * h * bw * flare);
      this.shorts.push(T, sh[0], sh[1], sh[2]);
      // Licra / calza térmica asomando bajo el pantalón
      if (!lowDetail && look.compressionShorts && look.compressionShorts !== 'none') {
        const csCol = look.compressionShorts === 'team' ? sh : (typeof look.compressionShorts === 'string' && look.compressionShorts.startsWith('#') ? hexToRgb(look.compressionShorts) : [0.08, 0.09, 0.12]);
        M.translate(T, J, 0, -0.175 * h, 0);
        M.scale(T, T, 0.096 * h * bw, 0.115 * h, 0.098 * h * bw);
        this.boxes.push(T, csCol[0], csCol[1], csCol[2]);
      }
      M.scale(T, J, 0.086 * h * bw, thighL, 0.088 * h * bw);
      this.thighs.push(T, sk[0], sk[1], sk[2]);
      M.translate(K, J, 0, -thighL, 0);
      M.scale(T, K, 0.068 * h * bw, 0.066 * h, 0.068 * h * bw);
      S.push(T, sk[0], sk[1], sk[2]);
      // Vendaje / rodillera opcional (aleatorio o personalizado)
      const hasCustomKnee = look.kneeBrace && look.kneeBrace !== 'none' && (
        look.kneeBrace === 'both'
        || (side > 0 && look.kneeBrace === 'left')
        || (side < 0 && look.kneeBrace === 'right')
      );
      if ((hasCustomKnee || (look.kneeTape && side > 0)) && !lowDetail) {
        const kbCol = hasCustomKnee ? [0.12, 0.14, 0.18] : [0.94, 0.95, 0.97];
        M.scale(T, K, 0.122 * h * bw, hasCustomKnee ? 0.088 * h : 0.068 * h, 0.126 * h * bw);
        this.boxes.push(T, kbCol[0], kbCol[1], kbCol[2]);
      }
      M.rotateX(K, K, kn);
      if (sockFrac < 0.99 && !lowDetail) {
        // Gemelo descubierto + media baja/media
        M.scale(T, K, 0.065 * h * bw, calfL * (1 - sockFrac + 0.06), 0.066 * h * bw);
        this.calves.push(T, sk[0], sk[1], sk[2]);
        M.translate(T, K, 0, -calfL * (1 - sockFrac), 0);
        M.scale(T, T, 0.067 * h * bw, calfL * sockFrac, 0.069 * h * bw);
        this.calves.push(T, so[0], so[1], so[2]);
        // Tatuaje en pantorrilla visible cuando la media no cubre todo
        const sideLegTat = side > 0
          ? (look.legTattooLeft && look.legTattooLeft !== 'none' ? look.legTattooLeft : (look.legTattoo && look.legTattoo !== 'none' && (look.legTattooSide || 'both') !== 'right' ? look.legTattoo : 'none'))
          : (look.legTattooRight && look.legTattooRight !== 'none' ? look.legTattooRight : (look.legTattoo && look.legTattoo !== 'none' && (look.legTattooSide || 'both') !== 'left' ? look.legTattoo : 'none'));
        if (sideLegTat !== 'none' || look.tattoo === 'full_tribal' || (side > 0 && look.tattoo === 'calf_l') || (side < 0 && look.tattoo === 'calf_r')) {
          M.translate(T, K, 0, -calfL * 0.28, 0);
          M.scale(T, T, 0.084 * h * bw, 0.115 * h, 0.086 * h * bw);
          this.boxes.push(T, 0.15, 0.17, 0.21);
        }
      } else {
        M.scale(T, K, 0.066 * h * bw, calfL, 0.068 * h * bw);
        this.calves.push(T, so[0], so[1], so[2]);
      }
      // Tobillera / vendaje personalizado sobre la bota
      const ankleHex = typeof look.ankleTapeColor === 'string' && look.ankleTapeColor.startsWith('#')
        ? look.ankleTapeColor
        : (typeof look.ankleTape === 'string' && look.ankleTape.startsWith('#') ? look.ankleTape : null);
      if (ankleHex && !lowDetail) {
        const at = hexToRgb(ankleHex);
        M.translate(T, K, 0, -calfL * 0.88, 0);
        M.scale(T, T, 0.098 * h * bw, 0.052 * h, 0.102 * h * bw);
        this.boxes.push(T, at[0], at[1], at[2]);
      }
      if (look.accent && !lowDetail && sockFrac >= 0.9) {
        M.translate(T, K, 0, -0.042 * h * ll, 0);
        M.scale(T, T, 0.132 * h * bw, 0.032 * h, 0.134 * h * bw);
        this.boxes.push(T, look.accent[0], look.accent[1], look.accent[2]);
      }
      if (!ankleHex && (look.ankleTape === true || sockStyle === 'taped') && !lowDetail) {
        M.translate(T, K, 0, -calfL * 0.86, 0);
        M.scale(T, T, 0.092 * h * bw, 0.042 * h, 0.098 * h * bw);
        this.boxes.push(T, 0.96, 0.96, 0.98);
      }
      // Espinillera / canillera bajo la media
      if (!lowDetail && look.shinGuards && look.shinGuards !== 'none') {
        const sgCol = look.shinGuards === 'carbon' ? [0.11, 0.14, 0.19] : [0.86, 0.90, 0.94];
        M.translate(T, K, 0, -calfL * 0.44, 0.064 * h * bw);
        M.scale(T, T, 0.078 * h * bw, look.shinGuards === 'low' ? 0.115 * h : 0.175 * h, 0.020 * h * bw);
        this.boxes.push(T, sgCol[0], sgCol[1], sgCol[2]);
      }
      // Tobillera de bota (calcetín knit)
      if (!lowDetail && look.bootAnkleCollar && look.bootAnkleCollar !== 'none') {
        M.translate(T, K, 0, -calfL * 0.94, 0);
        M.scale(T, T, 0.094 * h * bw, look.bootAnkleCollar === 'high' ? 0.088 * h : 0.056 * h, 0.098 * h * bw);
        this.boxes.push(T, btAcc[0], btAcc[1], btAcc[2]);
      }
      M.translate(T, K, 0, -calfL, 0);
      if (fr) M.rotateZ(T, T, side * fr);
      if (fp) M.rotateX(T, T, fp);
      M.translate(T, T, 0, isFutsal ? 0.008 * h : 0.002 * h, 0.045 * h);
      if (isFutsal) {
        M.scale(T, T, 0.056 * h, 0.060 * h, 0.128 * h);
        this.futsalBoots.push(T, futCol[0], futCol[1], futCol[2]);
        if (!lowDetail) {
          // Detalle de suela de goma caramelo visible desde la cámara de juego
          M.translate(T, T, 0, -0.025 * h, 0.01 * h);
          M.scale(T, T, 0.064 * h, 0.016 * h, 0.128 * h);
          this.boxes.push(T, 0.80, 0.52, 0.19);
        }
      } else {
        M.scale(T, T, 0.052 * h, 0.062 * h, 0.125 * h);
        this.boots.push(T, bt[0], bt[1], bt[2]);
        // Detalle bicolor de bota (franja / talón)
        if (!lowDetail) {
          M.translate(T, T, 0, 0.02 * h, -0.02 * h);
          M.scale(T, T, 0.060 * h, 0.022 * h, 0.105 * h);
          this.boxes.push(T, btAcc[0], btAcc[1], btAcc[2]);
          // Color de tacos / tapones
          if (look.studColor && look.studColor !== 'silver') {
            const studMap = { gold: [0.95, 0.78, 0.12], black: [0.07, 0.08, 0.10], red: [0.86, 0.15, 0.15], cyan: [0.04, 0.72, 0.84], lime: [0.64, 0.90, 0.21] };
            const sc = studMap[look.studColor] || [0.82, 0.85, 0.90];
            M.translate(T, T, 0, -0.048 * h, 0.015 * h);
            M.scale(T, T, 0.052 * h, 0.014 * h, 0.105 * h);
            this.boxes.push(T, sc[0], sc[1], sc[2]);
          }
        }
      }
    }
  }

  /** Signo para convertir un lado del mundo (eje Z) al lado local del modelo. */
  sideSign(facing) {
    const c = Math.cos(facing);
    return c >= 0 ? 1 : -1;
  }
}
