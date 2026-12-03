// Futbolistas 3D articulados dibujados con primitivas instanciadas, y su
// animación por código: carrera (sincronizada con la distancia recorrida para
// que no patinen), golpeos, entradas, saltos, estiradas, caídas y celebraciones.

import { clamp, smoothstep, lerp, angDiff, hexToRgb } from '../core/MathUtils.js';
import * as M from './Mat4.js';
import {
  unitLimb, unitSphere, unitTorso, unitBox,
  unitPelvis, unitShorts, unitThigh, unitCalf,
  unitUpperArm, unitForearm, unitHand, unitBoot,
  unitHead, unitHair,
} from './Geo.js';

const R = M.create(), SP = M.create(), J = M.create(), K = M.create(), T = M.create(), H = M.create();

const BOOTS = [[0.09, 0.09, 0.11], [0.94, 0.94, 0.96], [0.95, 0.34, 0.1], [0.1, 0.74, 0.92], [0.92, 0.86, 0.14], [0.78, 0.14, 0.24]];

/** Aspecto fijo de una figura (colores, estatura, complexión, rostro y equipación). */
export function makeLook(data, kit, rect, isGK, seed = 0) {
  const sleeveCol = kit.pattern === 'sleeves' ? kit.accent : kit.shirt;
  const num = data.number || 0;
  const tag = seed * 7 + num;
  const hair = hexToRgb(data.hair || '#1b1512');
  const skin = hexToRgb(data.skin || '#e6b38c');
  let hairStyle = data.hairStyle ?? 0;
  if (hairStyle === 1 && (seed + num) % 5 === 0) hairStyle = 4; // algunos jugadores totalmente rapados
  const beard = (seed * 3 + num) % 3 === 0;
  const build = 0.95 + ((tag % 7) * 0.018) + (isGK ? 0.035 : 0);
  return {
    h: data.height || 1,
    build,
    sleeve: hexToRgb(sleeveCol),
    shorts: hexToRgb(kit.shorts),
    socks: hexToRgb(kit.socks),
    skin,
    hair,
    hairStyle,
    beard,
    beardCol: [hair[0] * 0.6 + skin[0] * 0.4, hair[1] * 0.6 + skin[1] * 0.4, hair[2] * 0.6 + skin[2] * 0.4],
    boots: BOOTS[tag % BOOTS.length],
    gloves: isGK ? [0.96, 0.96, 0.97] : null,
    longSleeve: !!isGK,
    rect,
    flag: null,
  };
}

export class Figures {
  constructor(r, scene, atlasTex, capacity = 40) {
    this.limbGeo = r.geometry(unitLimb(10));
    this.sphereGeo = r.geometry(unitSphere(12, 8));
    this.torsoGeo = r.geometry(unitTorso(24));
    this.pelvisGeo = r.geometry(unitPelvis());
    this.shortsGeo = r.geometry(unitShorts());
    this.thighGeo = r.geometry(unitThigh());
    this.calfGeo = r.geometry(unitCalf());
    this.armGeo = r.geometry(unitUpperArm());
    this.forearmGeo = r.geometry(unitForearm());
    this.handGeo = r.geometry(unitHand(false));
    this.gloveGeo = r.geometry(unitHand(true));
    this.bootGeo = r.geometry(unitBoot());
    this.headGeo = r.geometry(unitHead());
    this.hairGeos = [0, 1, 2, 3].map((s) => r.geometry(unitHair(s)));
    this.boxGeo = r.geometry(unitBox());

    this.limbs = r.batch(this.limbGeo, capacity * 2);
    this.spheres = r.batch(this.sphereGeo, capacity * 6);
    this.torsos = r.batch(this.torsoGeo, capacity);
    this.pelvis = r.batch(this.pelvisGeo, capacity);
    this.shorts = r.batch(this.shortsGeo, capacity * 2);
    this.thighs = r.batch(this.thighGeo, capacity * 2);
    this.calves = r.batch(this.calfGeo, capacity * 2);
    this.arms = r.batch(this.armGeo, capacity * 2);
    this.forearms = r.batch(this.forearmGeo, capacity * 2);
    this.hands = r.batch(this.handGeo, capacity * 2);
    this.gloves = r.batch(this.gloveGeo, 10);
    this.boots = r.batch(this.bootGeo, capacity * 2);
    this.heads = r.batch(this.headGeo, capacity);
    this.hairs = this.hairGeos.map((g) => r.batch(g, capacity));
    this.boxes = r.batch(this.boxGeo, capacity * 3);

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
    const seed = meta ? meta.seed : 0;

    // --- Curvas biomecánicas continuas: reposo -> caminar -> trotar -> sprint ---
    const wMove = smoothstep(0.14, 1.05, speed);
    const wJog = smoothstep(2.05, 4.45, speed);
    const wRun = smoothstep(4.95, 7.65, speed);

    const useDir = state === 0 && !gkReady && !dribbling && !(aux >= 1 && aux <= 7);
    const backW = useDir ? smoothstep(-0.14, -0.64, fwdDot) * wMove : 0;
    const strafeW = useDir ? smoothstep(0.32, 0.78, Math.abs(latDot)) * (1 - smoothstep(0.5, 0.85, Math.abs(fwdDot))) * wMove : 0;

    const legSpan = lerp(lerp(0.52, 0.78, wJog), 1.05, wRun) * (1 - 0.5 * strafeW) * (1 - 0.24 * backW);
    const kneeFlex = lerp(lerp(0.50, 0.96, wJog), 1.44, wRun) * (1 - 0.34 * strafeW);
    const armSpan = lerp(lerp(0.38, 0.68, wJog), 0.98, wRun) * (1 - 0.42 * strafeW) * (1 - 0.28 * backW);
    const elBase = lerp(0.24, lerp(lerp(0.66, 1.18, wJog), 1.54, wRun), wMove);
    const armElSwing = 0.24 * wMove * (0.45 + 0.55 * wRun);

    const s = Math.sin(phase), c = Math.cos(phase);
    const sDir = s * (1 - 1.76 * backW);
    const cDir = c * (1 - 1.56 * backW);
    const stepLift = Math.max(0, cDir), stepLiftR = Math.max(0, -cDir);

    let thL = sDir * legSpan * wMove, thR = -sDir * legSpan * wMove;
    let knL = 0.08 + (kneeFlex * stepLift + 0.16 * backW * Math.max(0, -sDir) + 0.26 * strafeW) * wMove + 0.07 * (1 - wMove);
    let knR = 0.08 + (kneeFlex * stepLiftR + 0.16 * backW * Math.max(0, sDir) + 0.26 * strafeW) * wMove + 0.07 * (1 - wMove);
    let hipLz = 0, hipRz = 0;
    if (strafeW > 0.01) {
      const shuf = 0.5 + 0.5 * Math.sin(phase);
      hipLz += strafeW * (0.08 + 0.24 * shuf);
      hipRz += strafeW * (0.08 + 0.24 * (1 - shuf));
    }
    let footL = (cDir * 0.22 - 0.12 * wRun) * wMove;
    let footR = (-cDir * 0.22 - 0.12 * wRun) * wMove;

    let shLx = -sDir * armSpan * wMove, shRx = sDir * armSpan * wMove;
    let shLz = 0.09 + 0.08 * wRun + 0.14 * strafeW, shRz = 0.09 + 0.08 * wRun + 0.14 * strafeW;
    let elL = elBase - sDir * armElSwing;
    let elR = elBase + sDir * armElSwing;

    const accelLean = clamp(accel * 0.014, -0.09, 0.11) * wMove;
    let lean = lerp(0.03, lerp(0.09, 0.26, wRun), wMove) * (1 - 0.55 * backW) + accelLean;
    let pitch = 0, roll = 0, torsoYaw = 0, head = 0, headYaw = 0;

    if (wMove > 0.01) {
      torsoYaw = sDir * lerp(0.045, lerp(0.12, 0.23, wRun), wMove) * wMove * (1 - 0.5 * strafeW);
      roll = s * lerp(0.02, 0.046, wRun) * wMove + latDot * 0.09 * strafeW;
      head -= 0.038 * wRun - 0.045 * backW;
    }

    let ground = true;
    let hipOff = 0, yOff = 0;
    const bounceAmp = lerp(0.007, lerp(0.017, 0.031, wRun), wJog);
    yOff = Math.abs(Math.sin(phase * 2)) * bounceAmp * wMove - 0.03 * strafeW;
    lean += Math.sin(phase * 2) * lerp(0.007, 0.02, wRun) * wMove;
    head -= Math.abs(Math.sin(phase * 2)) * 0.018 * wRun;

    // Micro-movimientos naturales en reposo o caminando despacio
    const idleW = 1 - wMove;
    const br = Math.sin(time * 1.85 + seed * 1.3 + x * 0.35);
    shLx += br * 0.028 * idleW;
    shRx -= br * 0.028 * idleW;
    lean += br * 0.008 * idleW;
    roll += Math.sin(time * 1.05 + seed * 2.1) * 0.018 * idleW;
    const scanWeight = (1 - wJog) * (state === 0 ? 1 : 0);
    headYaw = Math.sin(time * 0.95 + seed * 1.7 + x * 0.2) * 0.15 * scanWeight;

    // Pose cansada o con calambre
    if (tired && state === 0) {
      const restT = 1 - smoothstep(0.35, 1.4, speed);
      const pant = Math.sin(time * 4.4 + seed);
      if (restT > 0.01) {
        lean = lerp(lean, 0.42 + pant * 0.035, restT);
        head = lerp(head, -0.18 + pant * 0.02, restT);
        shLx = lerp(shLx, 0.54, restT); shRx = lerp(shRx, 0.54, restT);
        shLz = lerp(shLz, 0.28, restT); shRz = lerp(shRz, 0.28, restT);
        elL = lerp(elL, 1.18, restT); elR = lerp(elR, 1.18, restT);
        thL = lerp(thL, 0.14, restT); thR = lerp(thR, 0.08, restT);
        knL = lerp(knL, 0.3, restT); knR = lerp(knR, 0.24, restT);
      }
      const jogT = 1 - restT;
      if (jogT > 0.01) {
        lean += 0.15 * jogT;
        head += 0.11 * jogT;
        roll += s * 0.055 * jogT;
        thL *= 1 - 0.15 * jogT;
      }
    }

    // Inclinación centrípeta continua en giros en carrera (sin saltos binarios)
    if (state === 0 && !gkReady && !shield) {
      const bankSignal = clamp((turnRate * Math.min(speed, 7.5)) / 18, -1, 1) * smoothstep(2.0, 5.2, speed);
      roll += bankSignal * 0.24;
      lean += Math.abs(bankSignal) * 0.065;
      yOff -= Math.abs(bankSignal) * 0.025;
      shLz += Math.abs(bankSignal) * 0.18;
      shRz += Math.abs(bankSignal) * 0.18;
    }

    // Regates FIFA en carrera libre (1 recorte/amago, 2 bicicleta, 3 elástico, 4 ruleta, 5 croqueta, 6 sombrero, 7 drag-back)
    if (state === 0 && aux >= 1 && aux <= 7) {
      const fPulse = Math.sin(time * 22);
      if (aux === 1) {
        roll += 0.28; lean += 0.16; torsoYaw = -0.26;
        knL += 0.28; knR += 0.32;
        shLz = 0.58; shRz = 0.58;
      } else if (aux === 2) {
        // Bicicleta: amagos rápidos de rodilla sobre el balón
        torsoYaw = fPulse * 0.42;
        roll = -fPulse * 0.14;
        knL += Math.max(0, fPulse) * 0.68;
        knR += Math.max(0, -fPulse) * 0.68;
        hipLz = Math.max(0, fPulse) * 0.22;
        hipRz = Math.max(0, -fPulse) * 0.22;
        shLz = 0.56; shRz = 0.56;
      } else if (aux === 3) {
        // Elástico: apertura exterior y latigazo interior rápido
        const snap = Math.sin(time * 26);
        torsoYaw = snap * 0.48;
        roll = -snap * 0.26;
        hipRz = Math.max(0, snap) * 0.34;
        footR = snap * 0.32;
        shLz = 0.68; shRz = 0.45;
      } else if (aux === 4) {
        // Ruleta 360°: giro continuo del eje corporal y arrastre con la suela
        torsoYaw = (time * 10.2) % (Math.PI * 2);
        lean += 0.14;
        thR = 0.35 + fPulse * 0.22;
        knR = 0.75; footR = -0.28;
        shLz = 0.62; shRz = 0.62;
      } else if (aux === 5) {
        // La Croqueta: deslizamiento lateral limpio de interior a interior
        const lat = Math.sin(time * 18);
        roll += 0.22 * lat;
        hipLz = 0.24; hipRz = 0.24;
        knL += 0.32; knR += 0.32;
        lean += 0.15;
        shLz = 0.48; shRz = 0.48;
      } else if (aux === 6) {
        // Sombrero / Autopase picado: pequeño brinco y toque de empeine arriba
        const hop = Math.abs(Math.sin(time * 14));
        yOff += hop * 0.12;
        thR = 0.65 * hop; knR = 0.48; footR = -0.35;
        lean -= 0.08;
        shLz = 0.62; shRz = 0.62;
      } else {
        // Drag-back: pisar el balón hacia atrás y girar
        lean = 0.22;
        thR = 0.45; knR = 0.62; footR = 0.26;
        torsoYaw = fPulse * 0.32;
        shLz = 0.55; shRz = 0.42;
      }
    }

    // Conducción realista con el balón: centro de gravedad más bajo, zancada controlada,
    // toques alternos con el empeine/interior, brazos equilibradores y mirada alterna balón/campo.
    if (state === 0 && dribbling && !gkReady && !shield && !(aux >= 1 && aux <= 7)) {
      const dribBlend = Math.min(1, speed / 0.9);
      const tapR = Math.max(0, Math.sin(phase));
      const tapL = Math.max(0, -Math.sin(phase));
      const closeCtrl = 1 - smoothstep(4.2, 7.8, speed) * 0.45;
      yOff -= 0.024 * dribBlend;
      hipLz += 0.065 * dribBlend;
      hipRz += 0.065 * dribBlend;
      // Zancada más compacta y rápida en conducción técnica; se alarga al esprintar
      const strideScale = 1 - 0.16 * closeCtrl * dribBlend;
      thL *= strideScale;
      thR *= strideScale;
      knL += (0.24 * closeCtrl + 0.14 * tapL) * dribBlend;
      knR += (0.24 * closeCtrl + 0.14 * tapR) * dribBlend;
      // Toque rítmico del empeine al proyectar el balón
      footR += (-0.28 * tapR + 0.12 * tapL) * dribBlend;
      footL += (-0.26 * tapL + 0.12 * tapR) * dribBlend;
      // Inclinación atlética sobre el balón y balanceo lateral de cadera/hombros
      lean += (0.11 + 0.07 * A) * dribBlend;
      roll += Math.sin(phase) * (0.055 * closeCtrl + 0.025) * dribBlend;
      torsoYaw += Math.sin(phase) * 0.09 * dribBlend;
      // Cabeza ligeramente inclinada vigilando el control y levantando la vista por instantes
      const scan = Math.sin(time * 2.6 + x * 0.45 + z * 0.35);
      head += (0.14 - Math.max(0, scan) * 0.08) * dribBlend;
      headYaw += scan * 0.13 * dribBlend;
      // Brazos semiflexionados y ligeramente abiertos para proteger espacio y equilibrar giros
      shLx *= 0.72;
      shRx *= 0.72;
      shLz += (0.26 + 0.1 * A) * dribBlend;
      shRz += (0.26 + 0.1 * A) * dribBlend;
      elL += 0.32 * dribBlend;
      elR += 0.32 * dribBlend;
    }

    // Conducción técnica ágil (R1 / Finesse Dribble): centro bajo, toques veloces y brazos equilibradores
    if (state === 0 && agile && dribbling && !gkReady && !shield && !(aux >= 1 && aux <= 7)) {
      const sway = Math.sin(time * 16);
      yOff -= 0.045;
      hipLz += 0.14; hipRz += 0.14;
      thL *= 0.72; thR *= 0.72;
      knL += 0.36; knR += 0.36;
      lean += 0.16;
      roll += sway * 0.085;
      torsoYaw += Math.cos(time * 16) * 0.12;
      shLz += 0.38; shRz += 0.38;
      elL += 0.44; elR += 0.44;
    }

    // Autopase explosivo en carrera (knock-on): zancada larga e inclinación agresiva
    if (state === 0 && knockOn && !gkReady && !shield && !(aux >= 1 && aux <= 7)) {
      lean += 0.15;
      thL *= 1.12; thR *= 1.12;
      knL += 0.18 * stepLift; knR += 0.18 * stepLiftR;
      shLx *= 1.22; shRx *= 1.22;
      head -= 0.05;
    }

    // Parada orientada de pecho / muslo al recibir balones aéreos
    if (state === 0 && trapping && !gkReady && !shield) {
      const tp = Math.sin(time * 14);
      yOff += 0.045;
      lean = -0.26;
      head = 0.16;
      shLx = 0.25; shRx = 0.25;
      shLz = 0.84; shRz = 0.84;
      elL = 0.86; elR = 0.86;
      thR = 0.56; knR = 0.92; footR = -0.22;
      thL = -0.14; knL = 0.34;
      torsoYaw = tp * 0.12;
    }

    // Posición alerta del portero esperando el disparo
    if (state === 0 && gkReady) {
      const bounce = Math.abs(Math.sin(time * 5.2)) * 0.022;
      yOff -= 0.045 - bounce;
      hipLz = 0.23; hipRz = 0.23;
      thL = 0.36; thR = 0.36; knL = 0.72; knR = 0.72;
      footL = -0.16; footR = -0.16;
      lean = 0.34; head = -0.22;
      shLx = 0.88 + bounce * 2; shRx = 0.88 + bounce * 2;
      shLz = 0.42; shRz = 0.42;
      elL = 1.25; elR = 1.25;
      torsoYaw = 0; roll = 0;
    }

    let card = 0, flagUp = false;

    switch (state) {
      case 1: { // golpeos y disparos (-2 tacón, -1 rabona, 0 pase, 1 tiro, 2 centro, 3 colocado, 4 volea/chilena, 5 potente/folha seca, 6 trivela, 7 tijera)
        const k = [0.56, 1.0, 0.94, 0.82, 1.15, 1.26, 1.06, 1.15][clamp(aux, 0, 7)] || 0.65;
        if (aux === -2) {
          // Pase de tacón mirando de reojo hacia atrás (continuo)
          const env = Math.sin(clamp(prog, 0, 1) * Math.PI);
          const wind = smoothstep(0, 0.35, prog) * (1 - smoothstep(0.32, 0.56, prog));
          const kickBack = smoothstep(0.32, 0.62, prog) * (1 - smoothstep(0.66, 1.0, prog));
          headYaw = 0.58 * env;
          lean = 0.24 * env;
          thL = 0.32 * env; knL = 0.44 * env + 0.08; footL = 0.06 * env;
          thR = 0.36 * wind - 0.88 * kickBack;
          knR = 0.26 * wind + 0.92 * kickBack;
          footR = 0.36 * kickBack;
          shLx = 0.55 * env; shRx = -0.45 * env; shLz = 0.46 * env + 0.1; shRz = 0.46 * env + 0.1;
        } else if (aux === -1) {
          // Rabona: la pierna derecha cruza suavemente por detrás del apoyo
          const swing = Math.sin(clamp(prog, 0, 1) * Math.PI);
          const whip = smoothstep(0.28, 0.56, prog);
          lean = 0.22 * swing;
          roll = 0.28 * swing;
          torsoYaw = -0.52 * swing;
          thL = 0.12 * swing; knL = 0.48 * swing + 0.08; hipLz = 0.18 * swing;
          hipRz = -0.62 * swing;
          thR = lerp(-0.42 * smoothstep(0, 0.36, prog), 0.72 * (1 - smoothstep(0.65, 1.0, prog)), whip);
          knR = 0.76 * swing; footR = -0.26 * swing;
          shLz = 0.75 * swing + 0.12; shRz = 0.62 * swing + 0.12; shLx = 0.45 * swing; shRx = -0.35 * swing;
        } else if (aux === 4) {
          const air = Math.sin(clamp(prog, 0, 1) * Math.PI);
          const wUp = smoothstep(0, 0.35, prog);
          const wKick = smoothstep(0.28, 0.58, prog);
          ground = false;
          yOff += 0.28 * air;
          roll = -0.92 * air;
          pitch = -0.48 * air;
          torsoYaw = -0.4 + prog * 1.1;
          thL = -0.35 * air; knL = 0.85 * air;
          thR = lerp(-1.15 * wUp, 1.25 * (1 - smoothstep(0.7, 1.0, prog)), wKick);
          knR = lerp(1.25 * wUp, 0.15, wKick);
          footR = lerp(-0.3, -0.45, wKick) * air;
          shLx = 0.6 * air; shRx = -0.7 * air; shLz = 0.8 * air + 0.1; shRz = 0.68 * air + 0.1; elL = 0.5; elR = 0.5;
        } else if (aux === 7) {
          // Tijera lateral acrobática
          const air = Math.sin(clamp(prog, 0, 1) * Math.PI);
          const wUp = smoothstep(0, 0.35, prog);
          const wKick = smoothstep(0.28, 0.58, prog);
          ground = false;
          yOff += 0.24 * air;
          roll = 0.96 * air * this.sideSign(facing);
          pitch = -0.18 * air;
          torsoYaw = -0.45 + prog * 1.25;
          thL = 0.32 * air; knL = 0.96 * air;
          thR = lerp(-0.85 * wUp, 1.25 * (1 - smoothstep(0.7, 1.0, prog)), wKick);
          knR = lerp(1.15 * wUp, 0.12, wKick);
          footR = -0.42 * air;
          shLx = 0.72 * air; shRx = -0.58 * air; shLz = 0.86 * air + 0.1; shRz = 0.78 * air + 0.1; elL = 0.45; elR = 0.45;
        } else {
          // Golpeos continuos C1: carga -> látigo de impacto -> acompañamiento -> recuperación natural
          const wUp = smoothstep(0, 0.32, prog);
          const wWhip = smoothstep(0.26, 0.52, prog);
          const wFollow = smoothstep(0.48, 0.80, prog);
          const wRec = smoothstep(0.72, 1.0, prog);
          const actEnv = Math.sin(clamp(prog, 0, 1) * Math.PI);

          thR = -1.14 * k * wUp * (1 - wWhip) + (1.18 * k * wWhip) * (1 - 0.72 * wRec);
          knR = (1.36 * k * wUp * (1 - wWhip * 0.92)) + (0.12 + 0.28 * wFollow * (1 - 0.5 * wRec));
          footR = lerp(-0.22 * wUp, (aux === 0 || aux === 3) ? -0.06 : -0.35, wWhip) * (1 - 0.55 * wRec);

          const supportBend = 0.18 + 0.30 * actEnv;
          thL = -0.16 * actEnv;
          knL = supportBend;
          footL = 0.06 * actEnv;

          lean = (0.12 * wUp * (1 - wWhip) + (aux === 5 ? 0.32 : aux === 0 ? 0.04 : -0.16 * k) * wWhip) * (1 - 0.68 * wRec);
          torsoYaw = (-0.34 * k * wUp + (aux === 6 ? -0.58 : 0.72 * k) * wWhip) * (1 - 0.5 * wRec);

          if (aux === 0) {
            hipRz = 0.26 * actEnv;
            roll = -0.14 * actEnv;
          }
          if (aux === 2 || aux === 3) {
            roll = (aux === 3 ? -0.28 : -0.22) * actEnv;
            if (aux === 3) hipRz = 0.34 * actEnv;
          }
          if (aux === 6) {
            roll = 0.24 * actEnv;
            hipRz = -0.36 * actEnv;
            hipLz = 0.14 * actEnv;
          }
          shLx = 0.78 * k * actEnv; shLz = 0.54 * k * actEnv + 0.12;
          shRx = -0.64 * k * actEnv; shRz = 0.36 * k * actEnv + 0.12;
          elL = lerp(elL, 0.48, actEnv);
          elR = lerp(elR, 0.54, actEnv);
        }
        break;
      }
      case 2: { // entradas de pie progresivas (0 frontal, 1 lateral con hombro, 2 estirada al límite)
        const e = Math.sin(clamp(prog, 0, 1) * Math.PI);
        if (aux === 1) {
          roll = 0.38 * e; lean = 0.24 * e; torsoYaw = -0.4 * e;
          thL = 0.26 * e; thR = 0.42 * e; knL = 0.48 * e + 0.1; knR = 0.42 * e + 0.1;
          hipLz = 0.18 * e; hipRz = -0.22 * e;
          shLx = 0.38; elL = 1.52; shLz = 0.12;
          shRx = -0.25; elR = 0.85; shRz = 0.52;
        } else if (aux === 2) {
          hipOff = -0.24 * e;
          thR = 1.36 * e; knR = 0.04; footR = 0.38 * e;
          thL = -0.76 * e; knL = 0.92 * e; footL = -0.28 * e;
          lean = 0.5 * e; torsoYaw = 0.42 * e;
          shLz = 0.92 * e; shRz = 0.92 * e; shLx = -0.4 * e; shRx = -0.4 * e;
        } else {
          thR = 1.24 * e; knR = 0.08; footR = 0.32 * e;
          thL = -0.62 * e; knL = 1.08 * e; footL = -0.26 * e;
          lean = 0.42 * e; torsoYaw = 0.36 * e;
          shLz = 0.85 * e; shRz = 0.85 * e; shLx = -0.35 * e; shRx = -0.35 * e;
        }
        break;
      }
      case 3: { // barrida progresiva realista con recuperación
        const e = smoothstep(0, 0.14, prog);
        const settle = smoothstep(0.68, 1.0, prog);
        pitch = -1.26 * e + settle * 0.42;
        ground = false;
        hipOff = -0.68 * e + settle * 0.22;
        thR = 0.38 * e; knR = 0.04; footR = -0.28 * e; hipRz = -0.14 * e;
        thL = 0.08; knL = 1.38 * e; hipLz = 0.26 * e;
        lean = 0.38 * e;
        torsoYaw = 0.24 * e;
        shLx = -1.04 * e + settle * 0.82; shRx = -0.68 * e + settle * 0.6;
        shLz = 0.55 + settle * 0.35; shRz = 0.55 + settle * 0.35; elL = 0.45; elR = 0.52;
        roll = Math.sin(prog * Math.PI) * 0.16;
        break;
      }
      case 4: {
        ground = false;
        if (aux === 1) {
          const e = 1 - smoothstep(0.25, 1, prog);
          pitch = -1.22 * e; hipOff = -0.66 * e; lean = 0.35 * e;
          thL = 0.1; knL = 0.75 * e + 0.1; thR = 0.28 * e; knR = 0.1 + (1 - e) * 0.3;
          shLx = -0.8 * e; shRx = -0.6 * e;
        } else if (aux >= 2) {
          // Recuperación atlética del portero: impacto en el césped -> apoyo/protección -> incorporación
          const land = 1 - smoothstep(0.08, 0.42, prog);
          const pushUp = smoothstep(0.18, 0.56, prog) * (1 - smoothstep(0.68, 0.98, prog));
          const stand = smoothstep(0.58, 1, prog);
          if (aux === 4) {
            pitch = 0.94 * land + 0.34 * pushUp;
            roll = 0.28 * land * this.sideSign(facing);
            hipOff = -0.58 * land - 0.32 * pushUp;
            lean = 0.28 * pushUp + 0.1 * (1 - stand);
            head = -0.24 * land - 0.12 * pushUp;
            thL = 0.25 * land + 0.62 * pushUp; knL = 0.42 * land + 1.15 * pushUp + 0.12 * (1 - stand);
            thR = -0.1 * land + 0.12 * pushUp; knR = 0.36 * land + 0.86 * pushUp + 0.12 * (1 - stand);
            if (holds === 1) {
              shLx = 1.35 * land + 1.12 * pushUp + 0.98 * stand; shRx = shLx;
              shLz = 0.14; shRz = 0.14; elL = 1.28; elR = 1.28;
            } else {
              shLx = 1.75 * land + 1.28 * pushUp + 0.32 * stand;
              shRx = 1.52 * land + 1.16 * pushUp + 0.32 * stand;
              shLz = 0.28 * land + 0.2 * pushUp; shRz = 0.26 * land + 0.2 * pushUp;
              elL = 0.85 * land + 0.38 * pushUp; elR = 0.72 * land + 0.42 * pushUp;
            }
          } else {
            const sLoc = (aux === 2 ? 1 : -1) * this.sideSign(facing);
            const isRLead = sLoc > 0;
            roll = sLoc * (1.38 * land + 0.38 * pushUp);
            torsoYaw = sLoc * (0.24 * land - 0.18 * pushUp);
            hipOff = -0.56 * land - 0.30 * pushUp;
            lean = 0.34 * pushUp + 0.14 * (1 - stand);
            head = -0.22 * land - 0.12 * pushUp;
            headYaw = -sLoc * 0.22 * land;
            const leadTh = -0.12 * land + 0.22 * pushUp;
            const leadKn = 0.34 * land + 0.94 * pushUp + 0.12 * (1 - stand);
            const topTh = 0.26 * land + 0.68 * pushUp;
            const topKn = 0.62 * land + 1.18 * pushUp + 0.12 * (1 - stand);
            if (isRLead) { thR = leadTh; knR = leadKn; thL = topTh; knL = topKn; }
            else { thL = leadTh; knL = leadKn; thR = topTh; knR = topKn; }
            if (holds === 1) {
              shLx = 1.65 * land + 1.08 * pushUp + 0.98 * stand; shRx = shLx;
              shLz = 0.16; shRz = 0.16;
              elL = 1.15 * land + 1.32 * (1 - land); elR = elL;
            } else {
              const leadSx = 2.05 * land + 1.18 * pushUp + 0.28 * stand;
              const leadSz = 0.12 * land + 0.26 * pushUp;
              const leadEl = 0.52 * land + 0.28 * pushUp;
              const topSx = 1.95 * land + 0.92 * pushUp + 0.28 * stand;
              const topSz = 0.18 * land + 0.42 * pushUp;
              const topEl = 0.62 * land + 0.72 * pushUp;
              if (isRLead) {
                shRx = leadSx; shRz = leadSz; elR = leadEl;
                shLx = topSx; shLz = topSz; elL = topEl;
              } else {
                shLx = leadSx; shLz = leadSz; elL = leadEl;
                shRx = topSx; shRz = topSz; elR = topEl;
              }
            }
          }
        } else {
          const e = smoothstep(0, 0.15, prog) * (1 - smoothstep(0.62, 1, prog));
          pitch = 1.42 * e; hipOff = -0.72 * e;
          thL = 0.1 * e; thR = -0.2 * e; knL = 0.3 * e + 0.1; knR = 0.6 * e + 0.1;
          shLx = 1.2 * e; shRx = 0.9 * e; shLz = 0.6 * e; shRz = 0.5 * e; elL = 0.9; elR = 0.9;
          head = -0.3 * e;
        }
        break;
      }
      case 5: { // saltos atléticos con impulso, golpeo aéreo y amortiguación al caer
        const crouch = prog < 0.14 ? (1 - prog / 0.14) : prog > 0.84 ? (prog - 0.84) / 0.16 : 0;
        const up = Math.sin(clamp((prog - 0.08) / 0.82, 0, 1) * Math.PI);
        ground = prog < 0.08 || prog > 0.9;
        if (aux === 1) {
          // Salto de portero con impulso asimétrico de rodilla, manos en diamante y recepción amortiguada
          const tk = Math.max(0, 1 - prog / 0.14);
          const ld = smoothstep(0.82, 1, prog);
          const cr = Math.max(tk, ld);
          const air = smoothstep(0.08, 0.34, prog) * (1 - smoothstep(0.74, 0.96, prog));
          yOff -= cr * 0.10;
          lean = 0.22 * cr + 0.06 * air;
          shLx = lerp(0.55, holds === 1 ? 2.48 : 2.92, air);
          shRx = lerp(0.55, holds === 1 ? 2.42 : 2.86, air);
          shLz = lerp(0.28, holds === 1 ? 0.14 : 0.22, air);
          shRz = lerp(0.28, holds === 1 ? 0.14 : 0.22, air);
          elL = lerp(0.82, holds === 1 ? 0.42 : 0.22, air);
          elR = lerp(0.82, holds === 1 ? 0.48 : 0.26, air);
          thL = 0.32 * cr + 0.38 * up; knL = 0.72 * cr + 0.84 * up + 0.1;
          thR = 0.32 * cr - 0.06 * up; knR = 0.72 * cr + 0.42 * up + 0.1;
          head = -0.24 * air;
        } else if (crouch > 0 && aux !== 2) {
          yOff -= crouch * 0.11;
          knL = crouch * 0.72; knR = crouch * 0.72;
          thL = crouch * 0.36; thR = crouch * 0.36;
          lean = crouch * 0.26;
          shLx = -0.45 * crouch; shRx = -0.45 * crouch;
        } else if (aux === 2) {
          pitch = 1.15 * up;
          hipOff = -0.18 * up;
          lean = 0.18 * up;
          shLx = -0.62 * up; shRx = -0.62 * up; shLz = 0.48; shRz = 0.48; elL = 0.35; elR = 0.35;
          thL = -0.25 * up; thR = -0.18 * up; knL = 0.88 * up; knR = 0.74 * up;
          head = prog > 0.32 && prog < 0.68 ? -0.36 : 0.25;
        } else if (aux === 3) {
          thL = 0.72 * up; knL = 1.18 * up + 0.1;
          thR = 0.54 * up; knR = 1.02 * up + 0.1;
          shLx = 0.55; shRx = 0.55; shLz = 0.82; shRz = 0.82; elL = 0.7; elR = 0.7;
          lean = 0.24;
        } else {
          shLx = 0.65 + up * 0.62; shRx = 0.65 + up * 0.62; shLz = 0.64; shRz = 0.64; elL = 0.88; elR = 0.88;
          head = prog > 0.36 && prog < 0.72 ? 0.48 : -0.24;
          thL = 0.36 * up; knL = 0.86 * up + 0.1; thR = -0.12 * up; knR = 0.58 * up + 0.1;
          lean = 0.08;
        }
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
        } else {
          // Estirada lateral asimétrica con impulso de pierna, brazo guía/superior y mirada al balón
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
            const leadSx = (high ? 3.04 : 2.86) * flight - 0.45 * brace;
            const leadSz = -0.06 * flight + 0.18 * brace;
            const leadEl = (high ? 0.08 : 0.16) + 0.36 * brace;
            const topSx = (high ? 2.94 : 2.82) * flight - 0.52 * brace;
            const topSz = (high ? 0.26 : 0.22) * flight;
            const topEl = (high ? 0.18 : 0.24) + 0.42 * brace;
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
      case 7:
        shLx = 1.02; shRx = 1.02; elL = 1.38; elR = 1.38; shLz = -0.04; shRz = -0.04;
        headYaw = Math.sin(time * 2.2) * 0.26;
        break;
      case 8: {
        if (prog < 0.48) {
          shLx = 3.25; shRx = 3.25; elL = 0.7; elR = 0.7; lean = -0.22 * (prog / 0.48);
        } else {
          const q = (prog - 0.48) / 0.52;
          shLx = 3.25 - q * 1.9; shRx = shLx; elL = 0.2; elR = 0.2; lean = -0.22 + q * 0.5;
        }
        shLz = 0.12; shRz = 0.12;
        thL = 0.15; thR = -0.2; knL = 0.2; knR = 0.2;
        break;
      }
      case 9: { // Celebraciones de gol realistas
        if (aux === -1) {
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
      case 10: {
        const wob = Math.sin(time * 18);
        lean = 0.44; roll = wob * 0.16; torsoYaw = wob * 0.24;
        knL += 0.25; knR += 0.35;
        shLz = 0.92; shRz = 0.96; shLx += 0.42; shRx -= 0.25;
        break;
      }
      case 11:
        if (aux === -1) {
          // Lamento: manos a la cabeza tras ocasión fallada o palo
          lean = 0.18; head = 0.32;
          shLx = 2.15; shRx = 2.15; shLz = 0.36; shRz = 0.36;
          elL = 2.02; elR = 2.02;
          torsoYaw = Math.sin(time * 7) * 0.12;
        } else if (aux === -2) {
          // Protesta: brazos abiertos al árbitro por falta o fuera de juego
          const w = Math.sin(time * 9);
          lean = 0.1; headYaw = w * 0.28;
          shLx = 0.95; shRx = 0.95; shLz = 1.12; shRz = 1.12;
          elL = 0.28 + w * 0.08; elR = 0.28 - w * 0.08;
        }
        else if (aux === 1) { shRx = 1.5; elR = 0.05; }
        else if (aux === 2 || aux === 3) { shRx = 2.95; elR = 0.1; card = aux; }
        else if (aux === 4) { shLx = 1.1; elL = 2.2; shRx = 1.5; elR = 0.05; }
        else if (aux === 5) { shRx = 3.0; elR = 0.05; flagUp = true; }
        break;
      default:
        break;
    }
    if (holds === 2 && state !== 8) { shLx = 3.1; shRx = 3.1; elL = 0.6; elR = 0.6; shLz = 0.12; shRz = 0.12; }
    else if (holds === 1 && state !== 6 && state !== 4) { shLx = 0.98; shRx = 0.98; elL = 1.32; elR = 1.32; }
    if (shield && !dribbling && state === 0) {
      // Contención defensiva (jockey FIFA): cadera baja, pasos laterales y pies reactivos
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
      torsoYaw = 0; roll = s * 0.04 * wMove + latDot * 0.09 * wMove;
    } else if (shield) {
      lean = -0.05; torsoYaw = 0.22; shLz = 0.98; shRz = 0.98; knL += 0.38; knR += 0.38; hipLz = 0.14; hipRz = 0.14;
    }

    // --- Altura de la cadera: el pie más bajo toca el suelo ---
    const thighL = 0.44 * h, shinL = 0.465 * h;
    let hipY;
    if (ground) {
      const fl = thighL * Math.cos(thL) + shinL * Math.cos(thL - knL);
      const fr = thighL * Math.cos(thR) + shinL * Math.cos(thR - knR);
      hipY = Math.max(fl, fr) + 0.025 * h;
    } else {
      hipY = 0.93 * h + hipOff * h;
    }

    // --- Mezcla y amortiguación esquelética por jugador (elimina cortes bruscos entre poses) ---
    let pose = look._pose;
    const needSnap = !pose || dt <= 0 || meta?.snap;
    if (!pose) {
      pose = {
        thL, thR, knL, knR, hipLz, hipRz, footL, footR,
        shLx, shRx, shLz, shRz, elL, elR,
        lean, pitch, roll, torsoYaw, head, headYaw, yOff, hipY,
        lastState: state,
      };
      look._pose = pose;
    } else if (needSnap) {
      pose.thL = thL; pose.thR = thR; pose.knL = knL; pose.knR = knR;
      pose.hipLz = hipLz; pose.hipRz = hipRz; pose.footL = footL; pose.footR = footR;
      pose.shLx = shLx; pose.shRx = shRx; pose.shLz = shLz; pose.shRz = shRz;
      pose.elL = elL; pose.elR = elR;
      pose.lean = lean; pose.pitch = pitch; pose.roll = roll; pose.torsoYaw = torsoYaw;
      pose.head = head; pose.headYaw = headYaw; pose.yOff = yOff; pose.hipY = hipY;
      pose.lastState = state;
    } else {
      const explosive = state === 1 || state === 2 || state === 3 || state === 6 || state === 8;
      const skillOrAir = state === 5 || (state === 0 && (aux >= 1 || trapping));
      const recovering = state === 4 && aux >= 2;
      const leavingAction = pose.lastState !== 0 && state === 0;
      const rate = explosive ? 27 : skillOrAir ? 21 : recovering ? 17 : leavingAction ? 14.5 : 22;
      const hipRate = explosive ? 24 : recovering ? 18 : leavingAction ? 16 : 20;
      const a = 1 - Math.exp(-rate * dt);
      const ah = 1 - Math.exp(-hipRate * dt);

      pose.thL += (thL - pose.thL) * a; pose.thR += (thR - pose.thR) * a;
      pose.knL += (knL - pose.knL) * a; pose.knR += (knR - pose.knR) * a;
      pose.hipLz += (hipLz - pose.hipLz) * a; pose.hipRz += (hipRz - pose.hipRz) * a;
      pose.footL += (footL - pose.footL) * a; pose.footR += (footR - pose.footR) * a;
      pose.shLx += (shLx - pose.shLx) * a; pose.shRx += (shRx - pose.shRx) * a;
      pose.shLz += (shLz - pose.shLz) * a; pose.shRz += (shRz - pose.shRz) * a;
      pose.elL += (elL - pose.elL) * a; pose.elR += (elR - pose.elR) * a;
      pose.lean += (lean - pose.lean) * a;
      pose.roll += (roll - pose.roll) * a;
      pose.head += (head - pose.head) * a;
      pose.headYaw += (headYaw - pose.headYaw) * a;
      pose.yOff += (yOff - pose.yOff) * ah;
      pose.hipY += (hipY - pose.hipY) * ah;
      if (Math.abs(torsoYaw - pose.torsoYaw) > Math.PI) pose.torsoYaw += angDiff(pose.torsoYaw, torsoYaw) * a;
      else pose.torsoYaw += (torsoYaw - pose.torsoYaw) * a;
      if (Math.abs(pitch - pose.pitch) > Math.PI) pose.pitch += angDiff(pose.pitch, pitch) * a;
      else pose.pitch += (pitch - pose.pitch) * a;
      pose.lastState = state;

      thL = pose.thL; thR = pose.thR; knL = pose.knL; knR = pose.knR;
      hipLz = pose.hipLz; hipRz = pose.hipRz; footL = pose.footL; footR = pose.footR;
      shLx = pose.shLx; shRx = pose.shRx; shLz = pose.shLz; shRz = pose.shRz;
      elL = pose.elL; elR = pose.elR;
      lean = pose.lean; pitch = pose.pitch; roll = pose.roll; torsoYaw = pose.torsoYaw;
      head = pose.head; headYaw = pose.headYaw; yOff = pose.yOff; hipY = pose.hipY;
    }

    // --- Matrices ---
    M.fromTranslation(R, x, y + yOff + hipY, z);
    M.rotateY(R, R, Math.PI / 2 - facing);
    if (pitch) M.rotateX(R, R, pitch);
    if (roll) M.rotateZ(R, R, roll);
    const L = this.limbs, S = this.spheres;
    const sk = look.skin, sl = look.sleeve, sh = look.shorts, so = look.socks, bt = look.boots;

    // Pelvis anatómica
    M.translate(T, R, 0, 0.04 * h, 0);
    M.scale(T, T, 0.182 * h * bw, 0.135 * h, 0.136 * h * bw);
    this.pelvis.push(T, sh[0], sh[1], sh[2]);

    // Torso atlético con torsión axial
    M.rotateX(SP, R, lean);
    if (torsoYaw) M.rotateY(SP, SP, torsoYaw);
    M.translate(T, SP, 0, 0.03 * h, 0);
    M.scale(T, T, 0.228 * h * bw, 0.525 * h, 0.148 * h * bw);
    const rc = look.rect;
    this.torsos.push(T, 1, 1, 1, 1, rc[0], rc[1], rc[2], rc[3]);

    // Cuello, cabeza esculpida con rostro, barba opcional y peinado 3D
    M.translate(T, SP, 0, 0.625 * h, -0.005 * h);
    M.scale(T, T, 0.046 * h * bw, 0.092 * h, 0.048 * h);
    L.push(T, sk[0], sk[1], sk[2]);

    M.translate(H, SP, 0, 0.72 * h, 0.014 * h);
    if (headYaw) M.rotateY(H, H, headYaw);
    if (head) M.rotateX(H, H, head);
    M.scale(T, H, 0.098 * h, 0.122 * h, 0.108 * h);
    this.heads.push(T, sk[0], sk[1], sk[2]);
    if (look.beard) {
      M.translate(T, H, 0, -0.058 * h, 0.028 * h);
      M.scale(T, T, 0.08 * h, 0.06 * h, 0.082 * h);
      S.push(T, look.beardCol[0], look.beardCol[1], look.beardCol[2]);
    }
    if (look.hairStyle < 4) {
      const hs = clamp(look.hairStyle, 0, 3);
      M.scale(T, H, 0.098 * h, 0.122 * h, 0.108 * h);
      this.hairs[hs].push(T, look.hair[0], look.hair[1], look.hair[2]);
    }

    // Brazos esculpidos (side = +1 izquierdo, -1 derecho)
    for (let side = 1; side >= -1; side -= 2) {
      const sx = side > 0 ? shLx : shRx, sz = side > 0 ? shLz : shRz, el = side > 0 ? elL : elR;
      M.translate(J, SP, side * 0.214 * h * bw, 0.52 * h, 0);
      M.rotateZ(J, J, side * sz);
      M.rotateX(J, J, -sx);
      M.scale(T, J, 0.068 * h * bw, 0.068 * h * bw, 0.068 * h * bw);
      S.push(T, sl[0], sl[1], sl[2]);
      M.scale(T, J, 0.056 * h * bw, 0.272 * h, 0.056 * h * bw);
      this.arms.push(T, sl[0], sl[1], sl[2]);
      if (side > 0 && captain) {
        M.translate(T, J, 0, -0.17 * h, 0);
        M.scale(T, T, 0.118 * h * bw, 0.052 * h, 0.118 * h * bw);
        this.boxes.push(T, 1, 0.84, 0.12);
      }
      M.translate(K, J, 0, -0.27 * h, 0);
      M.rotateX(K, K, -el);
      M.scale(T, K, 0.048 * h * bw, 0.252 * h, 0.048 * h * bw);
      if (look.longSleeve) this.forearms.push(T, sl[0], sl[1], sl[2]);
      else this.forearms.push(T, sk[0], sk[1], sk[2]);

      M.translate(T, K, 0, -0.242 * h, 0);
      const g = look.gloves;
      if (g) {
        M.scale(T, T, 0.056 * h, 0.095 * h, 0.052 * h);
        this.gloves.push(T, g[0], g[1], g[2]);
      } else {
        M.scale(T, T, 0.042 * h, 0.08 * h, 0.04 * h);
        this.hands.push(T, sk[0], sk[1], sk[2]);
      }
      if (side < 0 && (card || look.flag)) {
        M.translate(T, K, 0, -0.36 * h, 0);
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

    // Piernas anatómicas: pantalón corto, muslo, rodilla, gemelo, media y bota con tacos
    for (let side = 1; side >= -1; side -= 2) {
      const th = side > 0 ? thL : thR;
      const kn = side > 0 ? knL : knR;
      const hz = side > 0 ? hipLz : hipRz;
      const fp = side > 0 ? footL : footR;
      M.translate(J, R, side * 0.094 * h * bw, 0, 0);
      if (hz) M.rotateZ(J, J, side * hz);
      M.rotateX(J, J, -th);
      M.scale(T, J, 0.104 * h * bw, 0.218 * h, 0.106 * h * bw);
      this.shorts.push(T, sh[0], sh[1], sh[2]);
      M.scale(T, J, 0.086 * h * bw, thighL, 0.088 * h * bw);
      this.thighs.push(T, sk[0], sk[1], sk[2]);
      M.translate(K, J, 0, -thighL, 0);
      M.scale(T, K, 0.068 * h * bw, 0.066 * h, 0.068 * h * bw);
      S.push(T, sk[0], sk[1], sk[2]);
      M.rotateX(K, K, kn);
      M.scale(T, K, 0.066 * h * bw, 0.422 * h, 0.068 * h * bw);
      this.calves.push(T, so[0], so[1], so[2]);
      M.translate(T, K, 0, -0.425 * h, 0);
      if (fp) M.rotateX(T, T, fp);
      M.translate(T, T, 0, 0.002 * h, 0.045 * h);
      M.scale(T, T, 0.052 * h, 0.062 * h, 0.125 * h);
      this.boots.push(T, bt[0], bt[1], bt[2]);
    }
  }

  /** Signo para convertir un lado del mundo (eje Z) al lado local del modelo. */
  sideSign(facing) {
    const c = Math.cos(facing);
    return c >= 0 ? 1 : -1;
  }
}
