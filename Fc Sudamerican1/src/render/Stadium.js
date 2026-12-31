// Estadio 3D: césped, porterías con red, vallas, gradas de dos anfiteatros,
// público instanciado, cubiertas, banquillos, túnel, torres de luz y
// videomarcadores. Devuelve también los ajustes de iluminación de día y noche.

import { PITCH, FUTSAL_PITCH } from '../core/Config.js';
import { RNG, hexToRgb } from '../core/MathUtils.js';
import * as M from './Mat4.js';
import { MeshBuilder, crowdPerson, billboardQuad, unitStreak } from './Geo.js';
import { pitchTexture, futsalCourtTexture, futsalAdsTexture, netTexture, seatsTexture, adsTexture, glowTexture, beamTexture, drawScoreboard } from './Textures.js';
import { GoalNetXPBD, CornerFlagCloth } from './Cloth.js';

const { HL, HW, GOAL_HW, GOAL_H, GOAL_D, MARGIN_X, MARGIN_Z } = PITCH;

const BX = HL + MARGIN_X, BZ = HW + MARGIN_Z;      // vallas
const L_FRONT_Z = BZ + 2.2, L_FRONT_X = BX + 2.2;  // inicio de la grada baja
const L_ROWS = 14, L_DEPTH = 0.9, L_RISE = 0.47, L_Y0 = 1.3;
const U_ROWS = 12, U_DEPTH = 0.9, U_RISE = 0.62;
const L_BACK = L_ROWS * L_DEPTH, L_TOP = L_Y0 + L_ROWS * L_RISE;
const U_Y0 = L_TOP + 2.6;
const U_FRONT_Z = L_FRONT_Z + L_BACK - 1.5, U_FRONT_X = L_FRONT_X + L_BACK - 1.5;
const U_BACK = U_ROWS * U_DEPTH, U_TOP = U_Y0 + U_ROWS * U_RISE;
const ROOF_Y = U_TOP + 4.2;
const SEAT = 0.8;

export function environment(weather = 'soleado') {
  if (weather === true) weather = 'noche';
  if (weather === false) weather = 'soleado';
  const night = weather === 'noche';
  const lamps = [[-83, 44, -66], [83, 44, -66], [-83, 44, 66], [83, 44, 66]];
  const lampFlat = new Float32Array(12);
  lamps.forEach((l, i) => lampFlat.set(l, i * 3));
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
  if (night) {
    return {
      night: true,
      sun: norm([0.18, 1, 0.3]), sunCol: [0.62, 0.66, 0.74],
      sky: [0.2, 0.23, 0.32], ground: [0.1, 0.12, 0.14],
      fog: [0.03, 0.04, 0.08], fogD: 0.0011,
      top: [0.01, 0.015, 0.05], horizon: [0.07, 0.09, 0.17], glow: [0.25, 0.28, 0.4],
      lampFlat, lampCol: [1.15, 1.02, 0.78], lamps,
      excite: [0, 0], shadowFocus: [0, 0], shadowRange: 46,
    };
  }
  if (weather === 'tarde') {
    return {
      night: false, sun: norm([-0.55, 0.45, 0.7]), sunCol: [1.0, 0.58, 0.34],
      sky: [0.48, 0.25, 0.3], ground: [0.27, 0.22, 0.2], fog: [0.24, 0.12, 0.15], fogD: 0.001,
      top: [0.19, 0.08, 0.2], horizon: [0.92, 0.35, 0.2], glow: [1, 0.45, 0.18],
      lampFlat, lampCol: [0.05, 0.04, 0.06], lamps, excite: [0, 0], shadowFocus: [0, 0], shadowRange: 46,
    };
  }
  if (weather === 'lluvia') {
    return {
      night: false, sun: norm([0.25, 0.9, 0.35]), sunCol: [0.72, 0.78, 0.86],
      sky: [0.25, 0.3, 0.38], ground: [0.12, 0.17, 0.16], fog: [0.12, 0.16, 0.2], fogD: 0.0015,
      top: [0.1, 0.15, 0.25], horizon: [0.35, 0.43, 0.5], glow: [0.35, 0.42, 0.5],
      lampFlat, lampCol: [0.08, 0.09, 0.11], lamps, excite: [0, 0], shadowFocus: [0, 0], shadowRange: 40,
    };
  }
  if (weather === 'nieve') {
    return {
      night: false, sun: norm([-0.25, 0.85, 0.2]), sunCol: [0.9, 0.94, 1],
      sky: [0.62, 0.7, 0.8], ground: [0.62, 0.67, 0.7], fog: [0.52, 0.59, 0.67], fogD: 0.0017,
      top: [0.38, 0.5, 0.68], horizon: [0.82, 0.88, 0.94], glow: [0.8, 0.86, 0.95],
      lampFlat, lampCol: [0.02, 0.025, 0.03], lamps, excite: [0, 0], shadowFocus: [0, 0], shadowRange: 43,
    };
  }
  if (weather === 'dia') {
    return {
      night: false, sun: norm([0.42, 0.78, 0.5]), sunCol: [1.0, 0.95, 0.84],
      sky: [0.5, 0.58, 0.72], ground: [0.26, 0.3, 0.24], fog: [0.7, 0.8, 0.92], fogD: 0.0009,
      top: [0.16, 0.38, 0.78], horizon: [0.72, 0.84, 0.96], glow: [1.0, 0.9, 0.7],
      lampFlat, lampCol: [0, 0, 0], lamps, excite: [0, 0], shadowFocus: [0, 0], shadowRange: 46,
    };
  }
  if (weather === 'despejado') {
    return {
      night: false, sun: norm([0.32, 0.9, 0.28]), sunCol: [1.0, 1.0, 0.95],
      sky: [0.32, 0.56, 0.92], ground: [0.24, 0.34, 0.22], fog: [0.58, 0.76, 0.98], fogD: 0.0006,
      top: [0.04, 0.3, 0.9], horizon: [0.72, 0.9, 1], glow: [1, 0.96, 0.78],
      lampFlat, lampCol: [0, 0, 0], lamps, excite: [0, 0], shadowFocus: [0, 0], shadowRange: 48,
    };
  }
  return {
    night: false,
    sun: norm([0.42, 0.78, 0.5]), sunCol: [1.0, 0.95, 0.84],
    sky: [0.5, 0.58, 0.72], ground: [0.26, 0.3, 0.24],
    fog: [0.7, 0.8, 0.92], fogD: 0.0009,
    top: [0.16, 0.38, 0.78], horizon: [0.72, 0.84, 0.96], glow: [1.0, 0.9, 0.7],
    lampFlat, lampCol: [0, 0, 0], lamps,
    excite: [0, 0], shadowFocus: [0, 0], shadowRange: 46,
  };
}

/** Marco local de cada grada: dirección a lo largo y dirección hacia atrás. */
const SIDES = {
  N: { ax: 1, az: 0, bx: 0, bz: -1 },
  S: { ax: -1, az: 0, bx: 0, bz: 1 },
  W: { ax: 0, az: -1, bx: -1, bz: 0 },
  E: { ax: 0, az: 1, bx: 1, bz: 0 },
};

export function buildStadium(r, scene, opts) {
  const { home, away, weather = 'soleado', night = weather === 'noche', quality = 1 } = opts;
  const rng = new RNG(4242);
  const homeCol = home.home.shirt, homeAcc = home.home.accent;
  const out = { items: {}, near: [], cornerFlags: [] };

  // ---------------------------------------------------------------- Césped
  const pb = new MeshBuilder();
  pb.color(1, 1, 1);
  pb.quad([-BX, 0, BZ], [BX, 0, BZ], [BX, 0, -BZ], [-BX, 0, -BZ], [0, 0, 1, 1]);
  const pitchSize = opts.pitchSize || (quality >= 1 ? 2048 : 1024);
  const aniso = opts.aniso ?? (quality >= 0.9 ? 8 : quality >= 0.6 ? 4 : 2);
  const pitchTex = r.texture(pitchTexture(pitchSize, weather), { aniso });
  const grassDetail = r.loadImageTexture('./src/assets/images/pitch_grass_tile_1797716250562.jpg', {
    repeat: true, aniso: Math.min(4, aniso), fallbackColor: [40, 110, 52, 255],
  });
  scene.add({
    geo: pb.build(r),
    mat: { map: pitchTex, detailMap: grassDetail, spec: weather === 'lluvia' ? 0.24 : 0.05 },
  });

  // Precipitación animada en GPU mediante lote instanciado (sin sobrecarga de CPU).
  if (weather === 'lluvia' || weather === 'nieve') {
    const isRain = weather === 'lluvia';
    const streakGeo = r.geometry(unitStreak(isRain));
    const pScale = opts.precipScale ?? (quality >= 1 ? 1 : 0.55);
    const count = Math.max(40, Math.round((isRain ? 240 : 160) * pScale));
    const pBatch = r.batch(streakGeo, count, false);
    const prng = new RNG(isRain ? 812 : 913);
    const pm = M.create();
    for (let i = 0; i < count; i++) {
      const px = (prng.next() * 2 - 1) * (BX + 10);
      const pz = (prng.next() * 2 - 1) * (BZ + 10);
      const py = 1 + prng.next() * 17;
      M.fromTranslation(pm, px, py, pz);
      if (isRain) pBatch.push(pm, 0.72, 0.85, 1.0, 0.42, prng.next(), prng.next(), 1, 1);
      else pBatch.push(pm, 0.96, 0.98, 1.0, 0.86, prng.next(), prng.next(), 1, 1);
    }
    scene.add({
      geo: streakGeo,
      batch: pBatch,
      mat: { blend: 'alpha', unlit: true, noShadow: true, precip: isRain ? 1 : 2, alpha: isRain ? 0.56 : 0.88 },
    });
  }

  // ------------------------------------------------- Estructura (color por vértice)
  const b = new MeshBuilder();
  const concrete = '#3f4650', dark = '#171b22', steel = '#8793a3', roofTop = '#c7cdd6', roofUnder = '#252c36';
  // Suelo exterior y pista perimetral realista
  b.color('#181b20');
  b.quad([-400, -0.06, 400], [400, -0.06, 400], [400, -0.06, -400], [-400, -0.06, -400]);
  b.color('#262a31');
  const ring = (x0, z0, x1, z1) => b.quad([x0, -0.02, z1], [x1, -0.02, z1], [x1, -0.02, z0], [x0, -0.02, z0]);
  ring(-L_FRONT_X, BZ, L_FRONT_X, L_FRONT_Z); ring(-L_FRONT_X, -L_FRONT_Z, L_FRONT_X, -BZ);
  ring(BX, -BZ, L_FRONT_X, BZ); ring(-L_FRONT_X, -BZ, -BX, BZ);

  // Porterías de estadio moderno: postes con casquillos, codos superiores en D,
  // marco lastrado al césped, tensores traseros con poleas y ganchos de red
  for (const s of [-1, 1]) {
    const gx = s * HL;
    const bx = gx + s * GOAL_D;
    // Postes y larguero blancos reglamentarios con codos redondeados
    b.color('#f7f8fa');
    for (const k of [-1, 1]) {
      b.tube([gx, 0.08, k * GOAL_HW], [gx, GOAL_H, k * GOAL_HW], 0.064, 12);
      b.sphere(gx, GOAL_H, k * GOAL_HW, 0.068, 0.068, 0.068, 10, 8);
      // Casquillo inferior anclado al césped
      b.color('#1d222b');
      b.cylinder(gx, 0, k * GOAL_HW, 0.072, 0.14, 10, 0.070, false);
      b.color('#f7f8fa');
    }
    b.tube([gx, GOAL_H, -GOAL_HW], [gx, GOAL_H, GOAL_HW], 0.064, 12);

    // Soportes europeos en D, marco inferior acolchado y tirantes de tensión
    for (const k of [-1, 1]) {
      b.color('#dfe3ea');
      // Codo superior curvado en D hacia el tirante trasero
      b.tube([gx, GOAL_H - 0.02, k * GOAL_HW], [gx + s * 0.42, GOAL_H + 0.06, k * GOAL_HW], 0.032, 8);
      b.tube([gx + s * 0.42, GOAL_H + 0.06, k * GOAL_HW], [bx, GOAL_H + 0.02, k * GOAL_HW], 0.03, 8);
      b.tube([bx, GOAL_H + 0.02, k * GOAL_HW], [bx, 0.06, k * GOAL_HW], 0.028, 8);
      // Marco inferior lastrado sobre el césped con patines oscuros
      b.color('#cfd4dc');
      b.tube([gx + s * 0.05, 0.045, k * GOAL_HW], [bx, 0.045, k * GOAL_HW], 0.026, 8);
      b.color('#1b1f27');
      b.box(gx + s * 0.25, 0.045, k * GOAL_HW, 0.16, 0.075, 0.09);
      b.box(bx, 0.045, k * GOAL_HW, 0.16, 0.075, 0.09);

      // Postes tensores traseros altos con polea y cable tensor superior
      b.color('#2a303b');
      const px = gx + s * (GOAL_D + 1.35), pz = k * (GOAL_HW + 0.42);
      b.tube([px, 0, pz], [px, GOAL_H + 0.56, pz], 0.036, 8);
      b.sphere(px, GOAL_H + 0.56, pz, 0.05, 0.05, 0.05, 8, 6);
      b.color('#161920');
      b.cylinder(px, 0, pz, 0.068, 0.14, 8, 0.062, false);
      b.color('#d8dde6');
      b.tube([bx, GOAL_H + 0.02, k * GOAL_HW], [px, GOAL_H + 0.54, pz], 0.014, 5);
      // Anillas de sujeción de la red en los postes verticales
      b.color('#1e232c');
      for (let hy = 0.35; hy < GOAL_H - 0.1; hy += 0.45) {
        b.box(gx + s * 0.065, hy, k * GOAL_HW, 0.028, 0.035, 0.035);
      }
    }
    // Barra trasera superior e inferior lastrada
    b.color('#dfe3ea');
    b.tube([bx, GOAL_H + 0.02, -GOAL_HW], [bx, GOAL_H + 0.02, GOAL_HW], 0.028, 8);
    b.color('#cfd4dc');
    b.tube([bx, 0.045, -GOAL_HW], [bx, 0.045, GOAL_HW], 0.026, 8);
    b.color('#1b1f27');
    b.box(bx, 0.045, 0, 0.11, 0.07, 0.24);
    for (let hz = -GOAL_HW + 0.55; hz <= GOAL_HW - 0.55; hz += 0.6) {
      b.box(gx + s * 0.065, GOAL_H - 0.04, hz, 0.03, 0.035, 0.03);
    }
    b.color('#f7f8fa');
    // Cámaras TV detrás de portería
    for (const cz of [-8.5, 8.5]) {
      const cx = gx + s * (GOAL_D + 2.5);
      b.color('#1c2028');
      b.tube([cx, 0, cz - 0.35], [cx, 1.05, cz], 0.025, 5);
      b.tube([cx, 0, cz + 0.35], [cx, 1.05, cz], 0.025, 5);
      b.tube([cx + s * 0.35, 0, cz], [cx, 1.05, cz], 0.025, 5);
      b.box(cx, 1.15, cz, 0.44, 0.24, 0.22);
      b.color('#0d1016');
      b.box(cx - s * 0.28, 1.15, cz, 0.2, 0.14, 0.14);
      b.color('#e3263f');
      b.box(cx - s * 0.14, 1.29, cz, 0.06, 0.04, 0.08);
    }
    // Banderines de córner (mástil fijo + tela XPBD dinámica con viento y estela)
    for (const k of [-1, 1]) {
      b.color('#f0f0f0');
      b.tube([gx, 0, k * HW], [gx, 1.56, k * HW], 0.023, 6);
      b.color('#f4f4f4');
      const flagSim = new CornerFlagCloth(gx, k * HW, -s, homeCol);
      const flagGeo = r.dynamicGeometry(flagSim.geoData);
      scene.add({ geo: flagGeo, mat: { doubleSided: true, spec: 0.08 }, castShadow: true });
      out.cornerFlags.push({ sim: flagSim, geo: flagGeo });
    }
  }

  // Cuerpo de las vallas (la cara interior va texturizada aparte)
  b.color(dark);
  b.box(0, 0.5, -BZ - 0.12, BX * 2, 1.0, 0.24);
  b.box(0, 0.5, BZ + 0.12, BX * 2, 1.0, 0.24);
  b.box(BX + 0.12, 0.5, 0, 0.24, 1.0, BZ * 2);
  b.box(-BX - 0.12, 0.5, 0, 0.24, 1.0, BZ * 2);

  // Gradas
  const seats = new MeshBuilder();
  const nearB = new MeshBuilder();
  const nearSeats = new MeshBuilder();
  const crowd = [], crowdNear = [];
  const homeRgb = hexToRgb(homeCol), accRgb = hexToRgb(homeAcc), awayRgb = hexToRgb(opts.awayColor || away.home.shirt);
  const neutrals = [[0.9, 0.9, 0.9], [0.15, 0.16, 0.2], [0.55, 0.57, 0.62], [0.75, 0.2, 0.2], [0.2, 0.3, 0.6], [0.85, 0.78, 0.6]];
  const mat = M.create();

  const tier = (sideName, a0, a1, front, y0, rows, depth, rise, isNear, gap) => {
    const S = SIDES[sideName];
    const sb = isNear ? nearSeats : seats, cb = isNear ? nearB : b, list = isNear ? crowdNear : crowd;
    const P = (a, d, y) => [S.ax * a + S.bx * d, y, S.az * a + S.bz * d];
    const back = front + rows * depth, top = y0 + rows * rise;
    const segs = gap ? [[a0, gap[0]], [gap[1], a1]] : [[a0, a1]];
    for (const [s0, s1] of segs) {
      // Superficie inclinada con asientos
      const tint = sideName === 'N' || sideName === 'S' ? homeRgb : accRgb;
      sb.color(tint[0] * 0.75 + 0.2, tint[1] * 0.75 + 0.2, tint[2] * 0.75 + 0.2);
      sb.quad(P(s0, front, y0), P(s1, front, y0), P(s1, back, top), P(s0, back, top), [0, 0, Math.round((s1 - s0) / SEAT), rows]);
      // Muro frontal y laterales
      cb.color(concrete);
      cb.quad(P(s0, front, 0), P(s1, front, 0), P(s1, front, y0), P(s0, front, y0));
      cb.color(dark);
      cb.quad(P(s0, back, 0), P(s0, front, 0), P(s0, front, y0), P(s0, back, top));
      cb.quad(P(s1, front, 0), P(s1, back, 0), P(s1, back, top), P(s1, front, y0));
      // Público
      const yaw = Math.atan2(-S.bx, -S.bz);
      const n = Math.floor((s1 - s0) / SEAT);
      const crowdKeep = quality >= 0.9 ? 0.92 : quality >= 0.6 ? 0.6 : quality >= 0.3 ? 0.34 : 0.16;
      for (let row = 0; row < rows; row++) {
        for (let i = 0; i < n; i++) {
          if (!rng.chance(crowdKeep)) continue;
          const a = s0 + (i + 0.5) * SEAT, d = front + (row + 0.55) * depth, y = y0 + (row + 0.45) * rise;
          const p = P(a, d, y);
          // Sector visitante: una esquina del anfiteatro superior
          const awaySector = y0 > 5 && sideName === 'E' && a < -14;
          let col;
          const k = rng.next();
          if (awaySector) col = k < 0.85 ? awayRgb : neutrals[rng.int(0, 5)];
          else if (k < 0.6) col = homeRgb;
          else if (k < 0.7) col = accRgb;
          else col = neutrals[rng.int(0, 5)];
          const v = 0.78 + rng.next() * 0.35;
          const sc = 0.9 + rng.next() * 0.2;
          M.fromTranslation(mat, p[0], p[1], p[2]);
          M.rotateY(mat, mat, yaw + rng.gauss() * 0.12);
          M.scale(mat, mat, sc, sc, sc);
          list.push({ m: Float32Array.from(mat), c: [col[0] * v, col[1] * v, col[2] * v], ph: rng.next(), away: awaySector ? 1 : 0 });
        }
      }
    }
    return { back, top };
  };

  const lowerSpanX = L_FRONT_X + L_BACK, upperSpanX = U_FRONT_X + U_BACK;
  // Anfiteatro bajo (el fondo norte deja hueco para el túnel)
  tier('N', -lowerSpanX, lowerSpanX, L_FRONT_Z, L_Y0, L_ROWS, L_DEPTH, L_RISE, false, [-4.2, 4.2]);
  tier('S', -lowerSpanX, lowerSpanX, L_FRONT_Z, L_Y0, L_ROWS, L_DEPTH, L_RISE, false);
  tier('W', -L_FRONT_Z, L_FRONT_Z, L_FRONT_X, L_Y0, L_ROWS, L_DEPTH, L_RISE, false);
  tier('E', -L_FRONT_Z, L_FRONT_Z, L_FRONT_X, L_Y0, L_ROWS, L_DEPTH, L_RISE, false);
  // Anfiteatro alto
  tier('N', -upperSpanX, upperSpanX, U_FRONT_Z, U_Y0, U_ROWS, U_DEPTH, U_RISE, false);
  tier('S', -upperSpanX, upperSpanX, U_FRONT_Z, U_Y0, U_ROWS, U_DEPTH, U_RISE, true);
  tier('W', -U_FRONT_Z, U_FRONT_Z, U_FRONT_X, U_Y0, U_ROWS, U_DEPTH, U_RISE, false);
  tier('E', -U_FRONT_Z, U_FRONT_Z, U_FRONT_X, U_Y0, U_ROWS, U_DEPTH, U_RISE, false);

  // Frente del anfiteatro alto, muros traseros y cubiertas
  const shell = (sideName, half, front, isNear) => {
    const S = SIDES[sideName], cb = isNear ? nearB : b;
    const P = (a, d, y) => [S.ax * a + S.bx * d, y, S.az * a + S.bz * d];
    const back = front + U_BACK;
    cb.color(homeCol);
    cb.quad(P(-half, front, L_TOP + 1.1), P(half, front, L_TOP + 1.1), P(half, front, U_Y0), P(-half, front, U_Y0));
    cb.color('#f0f0f0');
    cb.quad(P(-half, front - 0.02, U_Y0 - 0.35), P(half, front - 0.02, U_Y0 - 0.35), P(half, front - 0.02, U_Y0 - 0.15), P(-half, front - 0.02, U_Y0 - 0.15));
    cb.color(roofUnder);
    cb.quad(P(-half, front, L_TOP + 1.1), P(-half, front + 3, L_TOP + 1.1), P(half, front + 3, L_TOP + 1.1), P(half, front, L_TOP + 1.1));
    // Muro trasero (dos caras)
    cb.color(dark);
    cb.quad(P(-half, back, 0), P(half, back, 0), P(half, back, ROOF_Y), P(-half, back, ROOF_Y));
    cb.color(concrete);
    cb.quad(P(half, back + 0.3, 0), P(-half, back + 0.3, 0), P(-half, back + 0.3, ROOF_Y), P(half, back + 0.3, ROOF_Y));
    // Cubierta en voladizo
    const rf = front - 7;
    cb.color(roofUnder);
    cb.quad(P(-half, rf, ROOF_Y - 1.8), P(-half, back + 0.3, ROOF_Y), P(half, back + 0.3, ROOF_Y), P(half, rf, ROOF_Y - 1.8));
    cb.color(roofTop);
    cb.quad(P(-half, rf, ROOF_Y - 1.5), P(half, rf, ROOF_Y - 1.5), P(half, back + 0.3, ROOF_Y + 0.3), P(-half, back + 0.3, ROOF_Y + 0.3));
    cb.color(steel);
    cb.quad(P(-half, rf, ROOF_Y - 1.8), P(half, rf, ROOF_Y - 1.8), P(half, rf, ROOF_Y - 1.5), P(-half, rf, ROOF_Y - 1.5));
    // Cerchas
    for (let a = -half + 6; a < half; a += 14) {
      cb.tube(P(a, back, ROOF_Y - 0.3), P(a, rf + 0.5, ROOF_Y - 2.0), 0.16, 5);
      cb.tube(P(a, back, U_TOP + 0.2), P(a, rf + 8, ROOF_Y - 1.9), 0.1, 5);
    }
  };
  shell('N', upperSpanX + 0.3, U_FRONT_Z, false);
  shell('S', upperSpanX + 0.3, U_FRONT_Z, true);
  shell('W', U_FRONT_Z, U_FRONT_X, false);
  shell('E', U_FRONT_Z, U_FRONT_X, false);

  // Túnel de vestuarios (fondo norte, centro)
  const tunD = ((3.25 - L_Y0) / L_RISE) * L_DEPTH; // fondo a partir del cual la grada pasa por encima
  b.color('#3a3d45');
  b.box(0, 1.625, -L_FRONT_Z - tunD / 2, 8.4, 3.25, tunD, 'f');
  b.color('#08090b');
  b.quad([-4.2, 0, -L_FRONT_Z - 0.5], [4.2, 0, -L_FRONT_Z - 0.5], [4.2, 3.25, -L_FRONT_Z - 0.5], [-4.2, 3.25, -L_FRONT_Z - 0.5]);
  b.color(concrete);
  b.quad([-4.2, 3.25, -L_FRONT_Z - tunD], [4.2, 3.25, -L_FRONT_Z - tunD], [4.2, L_TOP, -L_FRONT_Z - L_BACK], [-4.2, L_TOP, -L_FRONT_Z - L_BACK]);
  b.color(homeCol);
  b.box(0, 3.25, -L_FRONT_Z + 0.9, 9.4, 0.3, 3.2);
  b.color(steel);
  for (const k of [-1, 1]) {
    b.box(k * 4.5, 1.55, -L_FRONT_Z + 0.9, 0.2, 3.1, 3.0);
    b.tube([k * 4.4, 0, -BZ - 0.3], [k * 4.4, 1.1, -BZ - 0.3], 0.05, 6);
  }
  b.color('#d9dce2');
  b.quad([-4.1, 0.01, -BZ - 0.2], [4.1, 0.01, -BZ - 0.2], [4.1, 0.01, -L_FRONT_Z], [-4.1, 0.01, -L_FRONT_Z]);

  // Banquillos (banda norte)
  [[-15, home.home], [15, opts.awayKit || away.home]].forEach(([cx, kit]) => {
    const z0 = -HW - 4.9;
    const kc = hexToRgb(kit.shirt), ka = hexToRgb(kit.accent);
    b.color('#2c3038');
    b.box(cx, 0.15, z0, 10.4, 0.3, 2.0);
    b.color('#dfe6ee');
    b.box(cx, 1.0, z0 - 0.95, 10.4, 2.0, 0.1);
    b.box(cx - 5.2, 1.0, z0, 0.1, 2.0, 2.0);
    b.box(cx + 5.2, 1.0, z0, 0.1, 2.0, 2.0);
    // Marquesina translúcida y faldón con los colores del equipo.
    b.color(kc[0] * 0.55 + 0.35, kc[1] * 0.55 + 0.35, kc[2] * 0.55 + 0.35, 1);
    b.quad([cx - 5.2, 2.0, z0 - 0.95], [cx - 5.2, 1.75, z0 + 1.05], [cx + 5.2, 1.75, z0 + 1.05], [cx + 5.2, 2.0, z0 - 0.95]);
    b.color(kc[0], kc[1], kc[2]);
    b.box(cx, 0.42, z0 - 1.05, 10.5, 0.18, 0.12);
    b.color(ka[0], ka[1], ka[2]);
    b.box(cx, 0.34, z0 - 1.06, 7.6, 0.06, 0.13);
    b.color('#16181d');
    b.box(cx, 0.55, z0 - 0.35, 9.6, 0.12, 0.6);
    // Suplentes sentados
    const sk = [0.82, 0.64, 0.5];
    for (let i = 0; i < 7; i++) {
      const px = cx - 3.9 + i * 1.3;
      b.color(kc[0], kc[1], kc[2]);
      b.box(px, 0.95, z0 - 0.38, 0.46, 0.62, 0.26);
      b.color(hexToRgb(kit.shorts)[0], hexToRgb(kit.shorts)[1], hexToRgb(kit.shorts)[2]);
      b.box(px, 0.66, z0 - 0.12, 0.42, 0.16, 0.5);
      b.color(sk[0], sk[1], sk[2]);
      b.sphere(px, 1.4, z0 - 0.38, 0.11, 0.125, 0.11, 8, 6);
    }
    // Entrenador de pie en el área técnica
    b.color('#1b1d22');
    b.box(cx + 3, 0.45, z0 + 2.6, 0.34, 0.9, 0.24);
    b.color('#2f3440');
    b.box(cx + 3, 1.2, z0 + 2.6, 0.48, 0.62, 0.28);
    b.color(sk[0], sk[1], sk[2]);
    b.sphere(cx + 3, 1.66, z0 + 2.6, 0.11, 0.125, 0.11, 8, 6);
  });

  // Torres de iluminación
  const lampMesh = new MeshBuilder();
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * 83, z = sz * 66;
      const cb = sz > 0 ? nearB : b;
      cb.color(steel);
      cb.tube([x, 0, z], [x, 42, z], 0.55, 8);
      cb.color('#3a3e46');
      // Panel orientado al centro del campo
      const yaw = Math.atan2(-x, -z);
      const pm = M.create();
      M.fromTranslation(pm, x, 44, z);
      M.rotateY(pm, pm, yaw);
      M.rotateX(pm, pm, 0.35);
      cb.m = pm;
      cb.box(0, 0, 0, 11, 6, 0.6);
      cb.m = null;
      lampMesh.m = pm;
      lampMesh.color(1, 0.98, 0.9);
      for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) {
        lampMesh.quad([i * 2 - 0.75, j * 1.8 - 0.65, 0.32], [i * 2 + 0.75, j * 1.8 - 0.65, 0.32], [i * 2 + 0.75, j * 1.8 + 0.65, 0.32], [i * 2 - 0.75, j * 1.8 + 0.65, 0.32]);
      }
      lampMesh.m = null;
    }
  }

  // Soportes de los videomarcadores (sobre las cubiertas de los fondos)
  const sbGeo = new MeshBuilder();
  for (const s of [-1, 1]) {
    const x = s * (U_FRONT_X - 6.5);
    b.color('#15171c');
    b.box(x + s * 0.5, ROOF_Y + 4.6, 0, 0.8, 9.4, 27);
    b.color(steel);
    for (const k of [-1, 1]) b.tube([x + s * 0.6, ROOF_Y - 1.6, k * 9], [x + s * 0.6, ROOF_Y, k * 9], 0.3, 6);
    sbGeo.color(1, 1, 1);
    const z0 = -s * 13, z1 = s * 13;
    sbGeo.quad([x, ROOF_Y + 0.4, z0], [x, ROOF_Y + 0.4, z1], [x, ROOF_Y + 8.8, z1], [x, ROOF_Y + 8.8, z0], [0, 0, 1, 1]);
  }

  scene.add({ geo: b.build(r), mat: {}, castShadow: false });
  const seatTex = r.texture(seatsTexture(), { repeat: true, aniso: 4 });
  scene.add({ geo: seats.build(r), mat: { map: seatTex } });
  out.near.push(scene.add({ geo: nearB.build(r), mat: {} }));
  out.near.push(scene.add({ geo: nearSeats.build(r), mat: { map: seatTex } }));
  scene.add({ geo: lampMesh.build(r), mat: { unlit: true, emissive: night ? 0.6 : 0, noShadow: true } });

  // Sombra de las porterías sobre el césped: postes, larguero y tirantes proyectan
  const gb = new MeshBuilder();
  for (const s of [-1, 1]) {
    const gx = s * HL, bx = gx + s * GOAL_D;
    for (const k of [-1, 1]) {
      gb.tube([gx, 0, k * GOAL_HW], [gx, GOAL_H, k * GOAL_HW], 0.072, 6);
      gb.tube([gx, GOAL_H, k * GOAL_HW], [bx, GOAL_H, k * GOAL_HW], 0.036, 5);
      gb.tube([bx, GOAL_H, k * GOAL_HW], [bx, 0, k * GOAL_HW], 0.036, 5);
      gb.tube([gx + s * (GOAL_D + 1.35), 0, k * (GOAL_HW + 0.42)], [gx + s * (GOAL_D + 1.35), GOAL_H + 0.56, k * (GOAL_HW + 0.42)], 0.04, 5);
    }
    gb.tube([gx, GOAL_H, -GOAL_HW], [gx, GOAL_H, GOAL_HW], 0.072, 6);
    gb.tube([bx, GOAL_H, -GOAL_HW], [bx, GOAL_H, GOAL_HW], 0.036, 5);
  }
  scene.add({ geo: gb.build(r), mat: { alpha: 0, blend: 'alpha' }, castShadow: true });

  // ------------------------------------------------------------ Vallas LED
  const ads = adsTexture();
  const adTex = r.texture(ads.canvas, { repeat: true, aniso: 4 });
  const ab = new MeshBuilder();
  ab.color(1, 1, 1);
  const panelW = 7;
  const rep = (len) => len / (panelW * ads.panels);
  ab.quad([-BX, 0.03, -BZ], [BX, 0.03, -BZ], [BX, 0.97, -BZ], [-BX, 0.97, -BZ], [0, 0, rep(BX * 2), 1]);
  ab.quad([BX, 0.03, BZ], [-BX, 0.03, BZ], [-BX, 0.97, BZ], [BX, 0.97, BZ], [0.3, 0, 0.3 + rep(BX * 2), 1]);
  ab.quad([BX, 0.03, -BZ], [BX, 0.03, BZ], [BX, 0.97, BZ], [BX, 0.97, -BZ], [0.5, 0, 0.5 + rep(BZ * 2), 1]);
  ab.quad([-BX, 0.03, BZ], [-BX, 0.03, -BZ], [-BX, 0.97, -BZ], [-BX, 0.97, BZ], [0.7, 0, 0.7 + rep(BZ * 2), 1]);
  const adsMat = { map: adTex, unlit: true, emissive: night ? 0.18 : 0.04, noShadow: true, scroll: 0.018 };
  scene.add({ geo: ab.build(r), mat: adsMat });
  out.adsMat = adsMat;

  // ----------------------------------------- Banderas / Tifos ondulantes en GPU
  if (opts.tifo !== false) {
    const tifoTex = r.loadImageTexture('./src/assets/images/crowd_tifo_banner_1797716253301.jpg', {
      mip: true, aniso: Math.min(2, aniso), fallbackColor: [24, 92, 180, 255],
    });
    const tifoGeo = r.geometry(billboardQuad());
    const tifoBatch = r.batch(tifoGeo, 14, false);
    const tm = M.create();
    const spots = [
      // Bandejas frontales Norte
      [-38, U_Y0 - 0.5, -U_FRONT_Z + 0.5, 0, 12, 3.4, 0.1],
      [-14, U_Y0 - 0.5, -U_FRONT_Z + 0.5, 0, 12, 3.4, 0.35],
      [14, U_Y0 - 0.5, -U_FRONT_Z + 0.5, 0, 12, 3.4, 0.62],
      [38, U_Y0 - 0.5, -U_FRONT_Z + 0.5, 0, 12, 3.4, 0.85],
      // Fondos Oeste y Este (donde vibran las barras bravas)
      [-U_FRONT_X + 0.5, U_Y0 + 1.8, -18, Math.PI / 2, 14, 4.2, 0.2],
      [-U_FRONT_X + 0.5, U_Y0 + 1.8, 0, Math.PI / 2, 16, 4.6, 0.5],
      [-U_FRONT_X + 0.5, U_Y0 + 1.8, 18, Math.PI / 2, 14, 4.2, 0.78],
      [U_FRONT_X - 0.5, U_Y0 + 1.8, -18, -Math.PI / 2, 14, 4.2, 0.15],
      [U_FRONT_X - 0.5, U_Y0 + 1.8, 0, -Math.PI / 2, 16, 4.6, 0.45],
      [U_FRONT_X - 0.5, U_Y0 + 1.8, 18, -Math.PI / 2, 14, 4.2, 0.72],
    ];
    for (const [fx, fy, fz, yaw, fw, fh, ph] of spots) {
      M.fromTranslation(tm, fx, fy, fz);
      M.rotateY(tm, tm, yaw);
      M.scale(tm, tm, fw, fh, 1);
      // UV recortado al centro de la bandera para evitar bordes de estadio
      tifoBatch.push(tm, 1, 1, 1, 0.94, 0.13 + ph * 0.01, 0.16, 0.72, 0.68);
    }
    scene.add({
      geo: tifoGeo,
      batch: tifoBatch,
      mat: { map: tifoTex, doubleSided: true, wave: true, unlit: false, emissive: night ? 0.12 : 0.05, noShadow: true },
    });
  }

  // -------------------------------------------------------------- Marcador
  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 1024; sbCanvas.height = 384;
  drawScoreboard(sbCanvas, { home, away, score: [0, 0], clock: '00:00' });
  const sbTex = r.texture(sbCanvas, { aniso: 4 });
  scene.add({ geo: sbGeo.build(r), mat: { map: sbTex, unlit: true, emissive: night ? 0.3 : 0.05, noShadow: true } });
  out.scoreboard = { canvas: sbCanvas, tex: sbTex };

  // ---------------------------------------------------------------- Público
  const personGeo = r.geometry(crowdPerson());
  const mkCrowd = (list) => {
    const batch = r.batch(personGeo, Math.max(1, list.length), false);
    for (const p of list) batch.push(p.m, p.c[0], p.c[1], p.c[2], 1, p.ph, p.away, 0, 0);
    return scene.add({ geo: personGeo, batch, mat: { crowd: true, noShadow: true } });
  };
  out.items.crowd = mkCrowd(crowd);
  out.near.push(mkCrowd(crowdNear));
  out.crowdCount = crowd.length + crowdNear.length;

  // ------------------------------------------------------------------ Redes XPBD
  // Mallas conectadas de partículas con restricciones XPBD cosidas en las
  // costuras entre paño trasero, techo y laterales para deformarse en tiempo real.
  const netTex = r.texture(netTexture(), { repeat: true, aniso: 4 });
  const netMat = { map: netTex, blend: 'alpha', doubleSided: true, noShadow: true, unlit: true, alpha: night ? 0.8 : 0.88 };
  const xpbdW = new GoalNetXPBD(-1), xpbdE = new GoalNetXPBD(1);
  const netGeoW = r.dynamicGeometry(xpbdW.geoData), netGeoE = r.dynamicGeometry(xpbdE.geoData);
  const netBatchW = r.batch(netGeoW, 1, false), netBatchE = r.batch(netGeoE, 1, false);
  const netM = M.create();
  M.fromTranslation(netM, -HL, 0, 0);
  netBatchW.push(netM, 1, 1, 1, 1);
  M.fromTranslation(netM, HL, 0, 0);
  netBatchE.push(netM, 1, 1, 1, 1);
  scene.add({ geo: netGeoW, batch: netBatchW, mat: netMat });
  scene.add({ geo: netGeoE, batch: netBatchE, mat: netMat });
  out.goalNets = {
    west: { xpbd: xpbdW, geo: netGeoW, batch: netBatchW, baseX: -HL, sign: -1 },
    east: { xpbd: xpbdE, geo: netGeoE, batch: netBatchE, baseX: HL, sign: 1 },
  };

  // ------------------------------------------------- Resplandor de los focos
  if (night) {
    const qg = r.geometry(billboardQuad());
    const glow = r.batch(qg, 8, true);
    out.glow = { batch: glow, pos: [[-83, 44, -66], [83, 44, -66], [-83, 44, 66], [83, 44, 66]] };
    scene.add({ geo: qg, batch: glow, mat: { map: r.texture(glowTexture()), blend: 'add', unlit: true, noShadow: true, doubleSided: true } });

    // Halos cálidos suaves sobre el césped (aCol.a es máscara de tinte, la opacidad real va en mat.alpha).
    const pool = new MeshBuilder();
    const poolTex = r.texture(glowTexture());
    for (const [x, z] of [[-42, -31], [42, -31], [-42, 31], [42, 31]]) {
      pool.color(1, 0.92, 0.72, 0);
      pool.quad([x - 27, 0.018, z + 27], [x + 27, 0.018, z + 27], [x + 27, 0.018, z - 27], [x - 27, 0.018, z - 27]);
    }
    scene.add({ geo: pool.build(r), mat: { map: poolTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true, alpha: 0.12, offset: true } });

    // Haces volumétricos degradados y sutiles desde las torres (omitidos en calidad baja)
    if (quality >= 0.55) {
      const beams = new MeshBuilder();
      const beamTex = r.texture(beamTexture());
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const tx = sx * 83, ty = 43.5, tz = sz * 66;
          const bx = sx * 24, bz = sz * 18;
          beams.color(1, 0.96, 0.84, 0);
          beams.quad([tx - 3.2, ty, tz], [tx + 3.2, ty, tz], [bx + 18, 0.5, bz], [bx - 18, 0.5, bz]);
          beams.quad([tx, ty, tz - 3.2], [tx, ty, tz + 3.2], [bx, 0.5, bz + 16], [bx, 0.5, bz - 16]);
        }
      }
      scene.add({ geo: beams.build(r), mat: { map: beamTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true, alpha: 0.085 } });
    }
  }
  return out;
}

const GLOW_M = M.create();

/** Orienta los resplandores de los focos hacia la cámara. */
export function updateGlow(out, cam) {
  if (!out.glow) return;
  const b = out.glow.batch;
  b.reset();
  const m = GLOW_M;
  const v = cam.view;
  for (const p of out.glow.pos) {
    // Matriz con los ejes de la cámara (inversa de la rotación de la vista)
    m[0] = v[0]; m[1] = v[4]; m[2] = v[8]; m[3] = 0;
    m[4] = v[1]; m[5] = v[5]; m[6] = v[9]; m[7] = 0;
    m[8] = v[2]; m[9] = v[6]; m[10] = v[10]; m[11] = 0;
    m[12] = p[0]; m[13] = p[1]; m[14] = p[2]; m[15] = 1;
    M.scale(m, m, 36, 36, 1);
    b.push(m, 1, 0.97, 0.88, 0.55);
  }
}

/** Iluminación de pabellón indoor de Fútbol Sala: reflectores LED cálidos/neutros sobre duela brillante. */
export function futsalEnvironment() {
  const lamps = [[-18, 16.5, -10.5], [18, 16.5, -10.5], [-18, 16.5, 10.5], [18, 16.5, 10.5]];
  const lampFlat = new Float32Array(12);
  lamps.forEach((l, i) => lampFlat.set(l, i * 3));
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
  return {
    night: true,
    sun: norm([0.16, 1.0, 0.24]), sunCol: [0.36, 0.39, 0.46],
    sky: [0.22, 0.25, 0.34], ground: [0.13, 0.12, 0.11],
    fog: [0.06, 0.09, 0.16], fogD: 0.0014,
    top: [0.04, 0.06, 0.12], horizon: [0.09, 0.13, 0.22], glow: [0.24, 0.32, 0.48],
    lampFlat, lampCol: [0.46, 0.44, 0.40], lamps,
    excite: [0, 0], shadowFocus: [0, 0], shadowRange: 30,
  };
}

/** Pabellón cerrado de Fútbol Sala / Baby Fútbol 5v5: cancha azul y madera miel, vallas de rebote LED, porterías bicolores, gradas cercanas y techo con focos LED. */
export function buildFutsalArena(r, scene, opts) {
  const { home, away, quality = 1 } = opts;
  const F = FUTSAL_PITCH;
  const BX = F.HL + F.MARGIN_X, BZ = F.HW + F.MARGIN_Z;
  const WH = F.WALL_H || 1.15;
  const rng = new RNG(7771);
  const homeCol = home.home.shirt, homeAcc = home.home.accent;
  const out = { items: {}, near: [], cornerFlags: [], isFutsal: true };

  // --------------------------------------------------- Superficie de cancha (parquet + azul real)
  const pb = new MeshBuilder();
  pb.color(1, 1, 1);
  pb.quad([-BX, 0, BZ], [BX, 0, BZ], [BX, 0, -BZ], [-BX, 0, -BZ], [0, 0, 1, 1]);
  const courtSize = opts.pitchSize || (quality >= 1 ? 2048 : 1024);
  const aniso = opts.aniso ?? (quality >= 0.9 ? 8 : quality >= 0.6 ? 4 : 2);
  const courtTex = r.texture(futsalCourtTexture(courtSize), { aniso });
  const parquetDetail = r.loadImageTexture('./src/assets/images/futsal_parquet_tile_1798244303441.jpg', {
    repeat: true, aniso: Math.min(4, aniso), fallbackColor: [188, 134, 68, 255],
  });
  scene.add({
    geo: pb.build(r),
    mat: { map: courtTex, detailMap: parquetDetail, spec: 0.07 },
  });

  // --------------------------------------------------- Estructura del pabellón
  const b = new MeshBuilder();
  const darkWall = '#182438', steel = '#6e8099', roofDark = '#131c2e', woodBench = '#b47434';
  // Piso exterior del pabellón (tono azul pizarra para evitar esquinas negras)
  b.color('#162033');
  b.quad([-90, -0.05, 90], [90, -0.05, 90], [90, -0.05, -90], [-90, -0.05, -90]);

  // Vallas de rebote perimetrales sólidas sobre las líneas de la cancha (con marco acolchado superior)
  const wallX = F.HL + 0.16, wallZ = F.HW + 0.16;
  b.color(darkWall);
  // Laterales completos
  b.box(0, WH * 0.5, -wallZ - 0.12, F.HL * 2 + 0.6, WH, 0.24);
  b.box(0, WH * 0.5, wallZ + 0.12, F.HL * 2 + 0.6, WH, 0.24);
  // Fondos con hueco para las porterías de fútbol sala
  const endSeg = F.HW - F.GOAL_HW;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const zMid = sz * (F.GOAL_HW + endSeg * 0.5);
      b.box(sx * (wallX + 0.12), WH * 0.5, zMid, 0.24, WH, endSeg + 0.3);
    }
    // Pasamanos superior brillante azul/dorado en fondos
    b.color('#facc15');
    for (const sz of [-1, 1]) {
      const zMid = sz * (F.GOAL_HW + endSeg * 0.5);
      b.box(sx * (wallX + 0.08), WH + 0.04, zMid, 0.32, 0.08, endSeg + 0.3);
    }
    b.color(darkWall);
  }
  // Pasamanos superior en laterales
  b.color('#facc15');
  b.box(0, WH + 0.04, -wallZ - 0.08, F.HL * 2 + 0.6, 0.08, 0.32);
  b.box(0, WH + 0.04, wallZ + 0.08, F.HL * 2 + 0.6, 0.08, 0.32);

  // Porterías de Fútbol Sala (más pequeñas, postes bicolores blanco/azul marino)
  for (const s of [-1, 1]) {
    const gx = s * F.HL;
    const bx = gx + s * F.GOAL_D;
    const segs = 5;
    for (const k of [-1, 1]) {
      for (let i = 0; i < segs; i++) {
        b.color((i & 1) ? '#0f172a' : '#f8fafc');
        const y0 = (i / segs) * F.GOAL_H;
        const y1 = ((i + 1) / segs) * F.GOAL_H;
        b.tube([gx, y0, k * F.GOAL_HW], [gx, y1, k * F.GOAL_HW], F.POST_R, 10);
      }
      b.color('#f8fafc');
      b.sphere(gx, F.GOAL_H, k * F.GOAL_HW, F.POST_R * 1.08, F.POST_R * 1.08, F.POST_R * 1.08, 8, 6);
      // Marco trasero compacto de futsal
      b.color('#cbd5e1');
      b.tube([gx, F.GOAL_H, k * F.GOAL_HW], [bx, F.GOAL_H - 0.05, k * F.GOAL_HW], 0.032, 8);
      b.tube([bx, F.GOAL_H - 0.05, k * F.GOAL_HW], [bx, 0.03, k * F.GOAL_HW], 0.032, 8);
      b.tube([gx + s * 0.04, 0.03, k * F.GOAL_HW], [bx, 0.03, k * F.GOAL_HW], 0.03, 8);
    }
    // Larguero rayado
    const hSegs = 7;
    for (let i = 0; i < hSegs; i++) {
      b.color((i & 1) ? '#0f172a' : '#f8fafc');
      const z0 = -F.GOAL_HW + (i / hSegs) * F.GOAL_HW * 2;
      const z1 = -F.GOAL_HW + ((i + 1) / hSegs) * F.GOAL_HW * 2;
      b.tube([gx, F.GOAL_H, z0], [gx, F.GOAL_H, z1], F.POST_R, 10);
    }
    b.color('#cbd5e1');
    b.tube([bx, F.GOAL_H - 0.05, -F.GOAL_HW], [bx, F.GOAL_H - 0.05, F.GOAL_HW], 0.03, 8);
    b.tube([bx, 0.03, -F.GOAL_HW], [bx, 0.03, F.GOAL_HW], 0.03, 8);
  }

  // Banquillos de madera y cabinas junto a la banda norte
  for (const s of [-1, 1]) {
    const cx = s * 9.5, cz = -F.HW - 1.55;
    b.color(woodBench);
    b.box(cx, 0.42, cz, 5.2, 0.10, 0.55);
    b.color(steel);
    b.box(cx - 2.2, 0.21, cz, 0.12, 0.42, 0.48);
    b.box(cx + 2.2, 0.21, cz, 0.12, 0.42, 0.48);
  }

  // Gradas cercanas de pabellón cerrado (en 4 costados) + público
  const seats = new MeshBuilder();
  const nearB = new MeshBuilder();
  const nearSeats = new MeshBuilder();
  const crowd = [], crowdNear = [];
  const homeRgb = hexToRgb(homeCol), accRgb = hexToRgb(homeAcc), awayRgb = hexToRgb(opts.awayColor || away.home.shirt);
  const neutrals = [[0.92, 0.92, 0.94], [0.16, 0.20, 0.28], [0.95, 0.78, 0.16], [0.15, 0.42, 0.85], [0.85, 0.24, 0.28]];
  const mat = M.create();

  const ROWS = 9, DEPTH = 0.92, RISE = 0.54, Y0 = 1.45;
  const frontZ = F.HW + 2.6, frontX = F.HL + 2.6;
  const arenaSides = [
    { key: 'N', ax: 1, az: 0, bx: 0, bz: -1, len: (F.HL + 2.5) * 2, front: frontZ, target: b, sTarget: seats, list: crowd },
    { key: 'S', ax: -1, az: 0, bx: 0, bz: 1, len: (F.HL + 2.5) * 2, front: frontZ, target: nearB, sTarget: nearSeats, list: crowdNear },
    { key: 'W', ax: 0, az: -1, bx: -1, bz: 0, len: (F.HW + 2.5) * 2, front: frontX, target: b, sTarget: seats, list: crowd },
    { key: 'E', ax: 0, az: 1, bx: 1, bz: 0, len: (F.HW + 2.5) * 2, front: frontX, target: b, sTarget: seats, list: crowd },
  ];
  const density = quality >= 0.9 ? 0.88 : quality >= 0.5 ? 0.65 : 0.42;

  for (const s of arenaSides) {
    const hw = s.len * 0.5;
    for (let rIdx = 0; rIdx < ROWS; rIdx++) {
      const y = Y0 + rIdx * RISE;
      const d = s.front + rIdx * DEPTH;
      const x0 = -s.ax * hw + s.bx * d, z0 = -s.az * hw + s.bz * d;
      const x1 = s.ax * hw + s.bx * d, z1 = s.az * hw + s.bz * d;
      const x2 = x1 + s.bx * DEPTH, z2 = z1 + s.bz * DEPTH;
      const x3 = x0 + s.bx * DEPTH, z3 = z0 + s.bz * DEPTH;
      s.target.color('#1e293b');
      s.target.quad([x0, y, z0], [x1, y, z1], [x2, y, z2], [x3, y, z3]);
      s.sTarget.color(rIdx % 2 === 0 ? '#0f3c94' : '#162447');
      s.sTarget.quad([x0, y + 0.02, z0], [x1, y + 0.02, z1], [x2, y + 0.02, z2], [x3, y + 0.02, z3]);
      // Espectadores
      const count = Math.floor(s.len / 0.92);
      for (let k = 0; k < count; k++) {
        if (!rng.chance(density)) continue;
        const u = -hw + 0.55 + k * 0.92 + (rng.next() - 0.5) * 0.25;
        const px = s.ax * u + s.bx * (d + DEPTH * 0.5);
        const pz = s.az * u + s.bz * (d + DEPTH * 0.5);
        const yaw = Math.atan2(-s.bx, -s.bz);
        M.fromTranslation(mat, px, y + 0.1, pz);
        M.rotateY(mat, mat, yaw);
        const sc = 0.88 + rng.next() * 0.2;
        M.scale(mat, mat, sc, sc, sc);
        const isAway = (s.key === 'E' && rng.chance(0.55)) || rng.chance(0.18);
        const col = isAway ? awayRgb : (rng.chance(0.58) ? homeRgb : (rng.chance(0.35) ? accRgb : neutrals[Math.floor(rng.next() * neutrals.length)]));
        s.list.push({ m: new Float32Array(mat), c: col, ph: rng.next() * 6.28, away: isAway ? 1 : 0 });
      }
    }
    // Muro perimetral del pabellón cerrado (el muro Sur va en nearB para ocultarse detrás de la cámara)
    const backD = s.front + ROWS * DEPTH + 1.8;
    const bx0 = -s.ax * (hw + 12) + s.bx * backD, bz0 = -s.az * (hw + 12) + s.bz * backD;
    const bx1 = s.ax * (hw + 12) + s.bx * backD, bz1 = s.az * (hw + 12) + s.bz * backD;
    const wx = (bx0 + bx1) * 0.5, wz = (bz0 + bz1) * 0.5;
    s.target.color('#1c2a46');
    if (Math.abs(s.ax) > 0.5) s.target.box(wx, 9.4, wz, s.len + 24, 18.8, 0.8);
    else s.target.box(wx, 9.4, wz, 0.8, 18.8, s.len + 24);
  }

  // Esquinas cerradas con muretes arquitectónicos y columnas LED sutiles (elimina huecos negros en las 4 esquinas)
  const cornerLights = new MeshBuilder();
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const target = sz > 0 ? nearB : b;
      const cx = sx * (frontX + 4.4), cz = sz * (frontZ + 4.4);
      target.color('#182640');
      target.box(cx, 3.2, cz, 9.6, 6.4, 9.6);
      // Plataforma superior con pasamanos
      target.color('#223454');
      target.box(cx, 6.5, cz, 9.8, 0.25, 9.8);
      // Columna de esquina luminosa
      const px = sx * (F.HL + 2.45), pz = sz * (F.HW + 2.45);
      cornerLights.color(0.28, 0.54, 0.92);
      cornerLights.box(px, 4.8, pz, 0.35, 9.2, 0.35);
    }
  }
  scene.add({ geo: cornerLights.build(r), mat: { unlit: true, emissive: 0.32, noShadow: true } });

  // Cerchas de acero y techo del pabellón indoor + paneles LED luminosos
  const roofY = 18.6;
  b.color(roofDark);
  b.box(0, roofY + 0.3, 0, (frontX + ROWS * DEPTH + 5.5) * 2, 0.6, (frontZ + ROWS * DEPTH + 5.5) * 2);
  b.color(steel);
  for (let tx = -24; tx <= 24; tx += 12) {
    b.box(tx, roofY - 0.65, 0, 0.55, 0.75, (frontZ + ROWS * DEPTH + 1.2) * 2);
  }
  for (let tz = -12; tz <= 12; tz += 12) {
    b.box(0, roofY - 0.65, tz, (frontX + ROWS * DEPTH + 1.2) * 2, 0.55, 0.55);
  }
  // Plafones LED del techo (distribuidos incluyendo las zonas cercanas a las esquinas)
  const lightsB = new MeshBuilder();
  for (const lx of [-18, 0, 18]) {
    for (const lz of [-10, 10]) {
      lightsB.color(1, 0.98, 0.92);
      lightsB.quad([lx - 2.6, roofY - 1.15, lz + 1.1], [lx + 2.6, roofY - 1.15, lz + 1.1], [lx + 2.6, roofY - 1.15, lz - 1.1], [lx - 2.6, roofY - 1.15, lz - 1.1]);
    }
  }
  scene.add({ geo: lightsB.build(r), mat: { unlit: true, emissive: 0.52, noShadow: true, doubleSided: true } });

  // Marcador LED colgado del fondo norte + marco
  const sbX = 0, sbY = 9.2, sbZ = -frontZ - ROWS * DEPTH - 0.4;
  b.color('#090d16');
  b.box(sbX, sbY, sbZ, 12.6, 4.9, 0.6);
  const sbGeo = new MeshBuilder();
  sbGeo.color(1, 1, 1);
  sbGeo.quad([sbX - 5.9, sbY - 2.1, sbZ + 0.36], [sbX + 5.9, sbY - 2.1, sbZ + 0.36], [sbX + 5.9, sbY + 2.1, sbZ + 0.36], [sbX - 5.9, sbY + 2.1, sbZ + 0.36], [0, 0, 1, 1]);

  scene.add({ geo: b.build(r), mat: { spec: 0.16 }, castShadow: false });
  scene.add({ geo: seats.build(r), mat: { map: r.texture(seatsTexture(), { repeat: true }), spec: 0.08 }, castShadow: false });
  out.near.push(scene.add({ geo: nearB.build(r), mat: { spec: 0.12 }, castShadow: false }));
  out.near.push(scene.add({ geo: nearSeats.build(r), mat: { map: r.texture(seatsTexture(), { repeat: true }), spec: 0.08 }, castShadow: false }));

  // --------------------------------------------------- Vallas LED interiores planas
  const ads = futsalAdsTexture();
  const adTex = r.texture(ads.canvas, { repeat: true, aniso: Math.min(4, aniso) });
  const ab = new MeshBuilder();
  ab.color(1, 1, 1);
  const rep = (len) => len / (4.2 * ads.panels);
  ab.quad([-F.HL, 0.04, -wallZ], [F.HL, 0.04, -wallZ], [F.HL, WH - 0.04, -wallZ], [-F.HL, WH - 0.04, -wallZ], [0, 0, rep(F.HL * 2), 1]);
  ab.quad([F.HL, 0.04, wallZ], [-F.HL, 0.04, wallZ], [-F.HL, WH - 0.04, wallZ], [F.HL, WH - 0.04, wallZ], [0.25, 0, 0.25 + rep(F.HL * 2), 1]);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const zA = sz * F.GOAL_HW, zB = sz * F.HW;
      if (sx > 0) {
        ab.quad([wallX, 0.04, Math.min(zA, zB)], [wallX, 0.04, Math.max(zA, zB)], [wallX, WH - 0.04, Math.max(zA, zB)], [wallX, WH - 0.04, Math.min(zA, zB)], [0.4, 0, 0.4 + rep(endSeg), 1]);
      } else {
        ab.quad([-wallX, 0.04, Math.max(zA, zB)], [-wallX, 0.04, Math.min(zA, zB)], [-wallX, WH - 0.04, Math.min(zA, zB)], [-wallX, WH - 0.04, Math.max(zA, zB)], [0.6, 0, 0.6 + rep(endSeg), 1]);
      }
    }
  }
  const adsMat = { map: adTex, unlit: true, emissive: 0.10, noShadow: true, scroll: 0.022 };
  scene.add({ geo: ab.build(r), mat: adsMat });
  out.adsMat = adsMat;

  // --------------------------------------------------- Redes tensas de portería de Fútbol Sala
  const nb = new MeshBuilder();
  nb.color(1, 1, 1);
  for (const s of [-1, 1]) {
    const gx = s * F.HL, bx = gx + s * F.GOAL_D, gh = F.GOAL_H, gw = F.GOAL_HW;
    // Fondo
    nb.quad([bx, 0, -gw], [bx, 0, gw], [bx, gh - 0.05, gw], [bx, gh - 0.05, -gw], [0, 0, 4, 2]);
    // Techo
    nb.quad([gx, gh, -gw], [bx, gh - 0.05, -gw], [bx, gh - 0.05, gw], [gx, gh, gw], [0, 0, 2, 4]);
    // Laterales
    nb.quad([gx, 0, -gw], [bx, 0, -gw], [bx, gh - 0.05, -gw], [gx, gh, -gw], [0, 0, 2, 2]);
    nb.quad([gx, 0, gw], [bx, 0, gw], [bx, gh - 0.05, gw], [gx, gh, gw], [0, 0, 2, 2]);
  }
  scene.add({ geo: nb.build(r), mat: { map: r.texture(netTexture(), { repeat: true, aniso: 4 }), blend: 'alpha', doubleSided: true, noShadow: true, unlit: true, alpha: 0.88 } });

  // --------------------------------------------------- Marcador
  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 1024; sbCanvas.height = 384;
  drawScoreboard(sbCanvas, { home, away, score: [0, 0], clock: '00:00', isFutsal: true });
  const sbTex = r.texture(sbCanvas, { aniso: 4 });
  scene.add({ geo: sbGeo.build(r), mat: { map: sbTex, unlit: true, emissive: 0.22, noShadow: true } });
  out.scoreboard = { canvas: sbCanvas, tex: sbTex };

  // --------------------------------------------------- Público
  const personGeo = r.geometry(crowdPerson());
  const mkCrowd = (list) => {
    const batch = r.batch(personGeo, Math.max(1, list.length), false);
    for (const p of list) batch.push(p.m, p.c[0], p.c[1], p.c[2], 1, p.ph, p.away, 0, 0);
    return scene.add({ geo: personGeo, batch, mat: { crowd: true, noShadow: true } });
  };
  out.items.crowd = mkCrowd(crowd);
  out.near.push(mkCrowd(crowdNear));
  out.crowdCount = crowd.length + crowdNear.length;

  // --------------------------------------------------- Reflejos suaves de los LED sobre el parquet
  const pool = new MeshBuilder();
  const poolTex = r.texture(glowTexture());
  for (const [x, z] of [[-12, -6], [12, -6], [-12, 6], [12, 6]]) {
    pool.color(1, 0.96, 0.88, 0);
    pool.quad([x - 13, 0.015, z + 11], [x + 13, 0.015, z + 11], [x + 13, 0.015, z - 11], [x - 13, 0.015, z - 11]);
  }
  scene.add({ geo: pool.build(r), mat: { map: poolTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true, alpha: 0.025, offset: true } });

  return out;
}
