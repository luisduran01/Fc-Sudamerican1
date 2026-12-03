// Futbolistas 3D articulados dibujados con primitivas instanciadas, y su
// animación por código: carrera (sincronizada con la distancia recorrida para
// que no patinen), golpeos, entradas, saltos, estiradas, caídas y celebraciones.

import { clamp, smoothstep, hexToRgb } from '../core/MathUtils.js';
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
  emit(look, x, y, z, facing, speed, phase, state, prog, auxRaw, time) {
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
    const walking = speed >= 0.35 && speed < 3.2;
    const jogging = speed >= 3.2 && speed < 6.1;
    const running = speed >= 6.1;

    // --- Pose base: caminar / trotar / correr / reposo ---
    const blend = Math.min(1, speed / 1.15);
    const amp = (walking ? 0.32 : jogging ? 0.48 : 0.34 + 0.72 * A) * blend;
    const s = Math.sin(phase), c = Math.cos(phase);
    const stepLift = Math.max(0, c), stepLiftR = Math.max(0, -c);
    const legSpan = walking ? 0.56 : jogging ? 0.78 : 1.02;
    const kneeFlex = walking ? 0.58 : jogging ? 0.98 : 1.42;

    let thL = s * legSpan * amp, thR = -s * legSpan * amp;
    let knL = 0.08 + kneeFlex * amp * stepLift;
    let knR = 0.08 + kneeFlex * amp * stepLiftR;
    let hipLz = 0, hipRz = 0;
    let footL = (walking ? c * 0.24 : c * 0.22 - 0.14) * amp;
    let footR = (walking ? -c * 0.24 : -c * 0.22 - 0.14) * amp;

    const armSpan = walking ? 0.42 : jogging ? 0.68 : 0.94;
    let shLx = -s * armSpan * amp, shRx = s * armSpan * amp;
    let shLz = 0.1, shRz = 0.1;
    let elL = 0.25 + (walking ? 0.45 : jogging ? 0.95 : 1.28) * amp;
    let elR = 0.25 + (walking ? 0.45 : jogging ? 0.95 : 1.28) * amp;

    let lean = walking ? 0.04 : 0.08 + 0.2 * A;
    let pitch = 0, roll = 0, torsoYaw = 0, head = 0, headYaw = 0;
    if (A > 0.2) {
      torsoYaw = s * (walking ? 0.05 : jogging ? 0.13 : 0.24) * A;
      roll = s * (walking ? 0.025 : 0.048) * A;
      head -= 0.04 * A;
    }

    let ground = true;
    let hipOff = 0, yOff = 0;
    if (walking || jogging || running) {
      yOff = Math.abs(Math.sin(phase * 2)) * (walking ? 0.008 : jogging ? 0.017 : 0.03) * A;
      lean += Math.sin(phase * 2) * (walking ? 0.008 : jogging ? 0.014 : 0.022) * A;
      if (running) {
        shLz += 0.07 * A;
        shRz += 0.07 * A;
        head -= Math.abs(Math.sin(phase * 2)) * 0.02 * A;
      } else if (walking) {
        headYaw = Math.sin(time * 1.15 + x * 0.4 + z * 0.3) * 0.13;
      }
    } else {
      const br = Math.sin(time * 1.85 + x * 0.7 + z);
      shLx += br * 0.03; shRx -= br * 0.03;
      lean += br * 0.008;
      headYaw = Math.sin(time * 0.9 + x * 0.5) * 0.16;
    }

    // Pose cansada o con calambre
    if (tired && state === 0) {
      if (speed < 0.45) {
        const pant = Math.sin(time * 4.4 + x);
        lean = 0.42 + pant * 0.035;
        head = -0.18 + pant * 0.02;
        shLx = 0.54; shRx = 0.54; shLz = 0.28; shRz = 0.28;
        elL = 1.18; elR = 1.18;
        thL = 0.14; thR = 0.08; knL = 0.3; knR = 0.24;
      } else {
        lean += 0.16;
        head += 0.12;
        roll += s * 0.06;
        thL *= 0.84;
      }
    }

    // Inclinación al girar a velocidad (banking estilo FIFA)
    if (state === 0 && (aux === -1 || aux === -2) && !gkReady && !shield) {
      const bank = (aux === -1 ? -0.17 : 0.17) * clamp(speed / 5.5, 0.35, 1);
      roll += bank;
      yOff -= 0.024 * clamp(speed / 6, 0, 1);
      lean += 0.06;
      shLz += 0.2; shRz += 0.2;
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
        const pc = 0.4;
        if (aux === -2) {
          // Pase de tacón mirando de reojo hacia atrás
          headYaw = 0.58;
          lean = 0.24;
          thL = 0.32; knL = 0.48; footL = 0.06;
          if (prog < pc) {
            const q = prog / pc;
            thR = 0.36 * q; knR = 0.28 * q;
          } else {
            const q = (prog - pc) / (1 - pc);
            const snap = Math.sin(q * Math.PI);
            thR = 0.2 - 0.96 * snap; knR = 0.95 * snap; footR = 0.36 * snap;
          }
          shLx = 0.55; shRx = -0.45; shLz = 0.48; shRz = 0.48;
        } else if (aux === -1) {
          // Rabona: la pierna derecha cruza por detrás del apoyo
          const swing = Math.sin(clamp(prog, 0, 1) * Math.PI);
          lean = 0.22;
          roll = 0.28 * swing;
          torsoYaw = -0.52 * swing;
          thL = 0.12; knL = 0.48; hipLz = 0.18;
          hipRz = -0.62 * swing;
          thR = prog < pc ? -0.42 * (prog / pc) : 0.78 * (1 - (prog - pc) / (1 - pc));
          knR = 0.78 * swing; footR = -0.26;
          shLz = 0.85; shRz = 0.68; shLx = 0.45; shRx = -0.35;
        } else if (aux === 4) {
          const air = Math.sin(clamp(prog, 0, 1) * Math.PI);
          ground = false;
          yOff += 0.28 * air;
          roll = -0.92 * air;
          pitch = -0.48 * air;
          torsoYaw = -0.4 + prog * 1.1;
          thL = -0.35 * air; knL = 0.85 * air;
          if (prog < pc) {
            const q = prog / pc;
            thR = -1.15 * q; knR = 1.25 * q; footR = -0.3;
          } else {
            const q = (prog - pc) / (1 - pc);
            thR = -1.15 + q * 2.45; knR = 0.15; footR = -0.45;
          }
          shLx = 0.6; shRx = -0.7; shLz = 0.9; shRz = 0.75; elL = 0.5; elR = 0.5;
        } else if (aux === 7) {
          // Tijera lateral acrobática
          const air = Math.sin(clamp(prog, 0, 1) * Math.PI);
          ground = false;
          yOff += 0.24 * air;
          roll = 0.96 * air * this.sideSign(facing);
          pitch = -0.18 * air;
          torsoYaw = -0.45 + prog * 1.25;
          thL = 0.32 * air; knL = 0.96 * air;
          if (prog < pc) {
            const q = prog / pc;
            thR = -0.85 * q; knR = 1.15 * q;
          } else {
            const q = (prog - pc) / (1 - pc);
            thR = -0.85 + q * 2.15; knR = 0.12; footR = -0.42;
          }
          shLx = 0.75; shRx = -0.6; shLz = 0.96; shRz = 0.88; elL = 0.45; elR = 0.45;
        } else {
          if (prog < pc) {
            const q = prog / pc;
            thR = q < 0.6 ? -1.15 * k * Math.sin((q / 0.6) * Math.PI * 0.5) : -1.15 * k + (q - 0.6) / 0.4 * 1.52 * k;
            knR = q < 0.6 ? 1.38 * k * (q / 0.6) : 1.38 * k * (1 - (q - 0.6) / 0.4) + 0.12;
            footR = -0.25 * q;
            lean = aux === 5 ? 0.02 : 0.12;
            torsoYaw = aux === 6 ? -0.25 * q : -0.38 * k * q;
          } else {
            const q = (prog - pc) / (1 - pc);
            thR = q < 0.35 ? 0.36 * k + (q / 0.35) * 0.9 * k : 1.26 * k * (1 - (q - 0.35) / 0.65);
            knR = 0.1 + 0.34 * q;
            footR = aux === 0 ? 0.24 : aux === 3 ? 0.26 : -0.36 * (1 - q);
            lean = (aux === 5 ? 0.34 : -0.14 * k) * (1 - q);
            torsoYaw = (aux === 6 ? 0.52 : 0.42 * k) * (1 - q * 0.5);
          }
          thL = -0.18; knL = 0.38; footL = 0.05;
          if (aux === 0) hipRz = -0.24;
          if (aux === 2 || aux === 3) {
            const w = Math.sin(prog * Math.PI);
            roll = (aux === 3 ? -0.28 : -0.22) * w;
            if (aux === 3) hipRz = -0.3 * w;
          }
          if (aux === 6) {
            const w = Math.sin(prog * Math.PI);
            roll = 0.26 * w;
            hipRz = 0.42 * w;
            hipLz = 0.14;
          }
          shLx = 0.78 * k; shLz = 0.62 * k; shRx = -0.68 * k; shRz = 0.38 * k;
          elL = 0.45; elR = 0.52;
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
          const e = 1 - smoothstep(0.3, 1, prog);
          roll = (aux === 2 ? 1 : -1) * 1.35 * e * this.sideSign(facing);
          hipOff = -0.52 * e;
          shLx = 2.4 * e; shRx = 2.4 * e; knL = 0.3; knR = 0.5;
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
        if (crouch > 0 && aux !== 2) {
          yOff -= crouch * 0.11;
          knL = crouch * 0.72; knR = crouch * 0.72;
          thL = crouch * 0.36; thR = crouch * 0.36;
          lean = crouch * 0.26;
          shLx = -0.45 * crouch; shRx = -0.45 * crouch;
        } else if (aux === 1) {
          shLx = 3.05; shRx = 3.05; elL = 0.1; elR = 0.1;
          thL = 0.25 * up; knL = 0.65 * up + 0.1; thR = -0.05 * up; knR = 0.45 * up + 0.1;
          lean = 0.06;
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
        const e = smoothstep(0, 0.28, prog);
        if (aux === 0) {
          pitch = 1.18 * e;
          hipOff = -0.56 * e;
          shLx = 2.65 * e; shRx = 2.65 * e; shLz = 0.12; shRz = 0.12; elL = 0.35; elR = 0.35;
          thL = -0.15; thR = 0.1; knL = 0.45; knR = 0.35;
          lean = 0;
        } else {
          const high = Math.abs(aux) >= 2;
          const sign = Math.sign(aux);
          roll = sign * (high ? 1.48 : 1.32) * e * this.sideSign(facing);
          torsoYaw = sign * 0.22 * e;
          hipOff = -(high ? 0.38 : 0.5) * e;
          shLx = (high ? 3.12 : 2.95) * e; shRx = (high ? 3.12 : 2.95) * e;
          shLz = high ? 0.06 : 0.15; shRz = high ? 0.06 : 0.15;
          elL = 0.08; elR = 0.08;
          thL = -0.18; thR = 0.24; knL = 0.28; knR = 0.58;
          footL = -0.25; footR = -0.25;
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
      // Contención defensiva (jockey FIFA): cadera baja, rodillas abiertas y pies reactivos
      yOff -= 0.05;
      hipLz = 0.24; hipRz = 0.24;
      knL = 0.62; knR = 0.62;
      thL = 0.26 + s * 0.14 * blend;
      thR = 0.26 - s * 0.14 * blend;
      lean = 0.28; head = -0.14;
      shLx = 0.72; shRx = 0.72;
      shLz = 0.54; shRz = 0.54;
      elL = 1.24; elR = 1.24;
      torsoYaw = 0; roll = s * 0.04 * blend;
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
