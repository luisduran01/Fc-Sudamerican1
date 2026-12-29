// Diccionario determinista de identidad visual, morfología, detalles, accesorios
// y personalidad en cancha para que cada jugador (propio y rival) tenga un aspecto
// y estilo de movimiento único y persistente por ID.

import { clamp, hexToRgb } from '../core/MathUtils.js';

/** Hash FNV-1a de 32 bits para seeds deterministas estables entre partidos. */
export function hashString(str) {
  const s = String(str || 'player_0');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** PRNG determinista ligero (mulberry32). */
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Diccionario de presets y paletas gratuitas/procedurales.
 * Cero dependencias externas ni texturas pesadas.
 */
export const PRESET_DICTIONARY = {
  skinTones: [
    '#f4d1b5', '#edc29c', '#e6b38c', '#d9a176', '#cc9268',
    '#b87a52', '#a1643f', '#8a5031', '#6e3d24', '#522c19',
  ],
  hairBase: [
    '#141210', '#1f1814', '#2e2017', '#4a3220', '#694526',
    '#8c6239', '#b88f4c', '#d4b46c', '#3d3c3b', '#5e231c',
  ],
  hairHighlights: [
    '#d9b976', '#a87d43', '#e8d5a3', '#5c4028', '#332820',
    '#94a3b8', '#78350f', '#cbd5e1',
  ],
  eyeColors: [
    '#241812', '#3d2618', '#5e3b1e', '#6f7332', '#2e6f56', '#35608a',
  ],
  facePresets: [
    // mandíbula (ancho/alto), nariz (largo/ancho), cejas (grosor/inclinación/altura), pómulos
    { id: 0, label: 'Clásico', jawW: 0.96, jawH: 0.96, noseLen: 0.98, noseW: 0.94, browThick: 1.0, browTilt: 0.0, browDrop: 0.0, cheek: 1.0 },
    { id: 1, label: 'Anguloso', jawW: 1.12, jawH: 1.04, noseLen: 1.08, noseW: 0.92, browThick: 1.18, browTilt: 0.14, browDrop: -0.04, cheek: 1.08 },
    { id: 2, label: 'Juvenil', jawW: 0.9, jawH: 0.9, noseLen: 0.9, noseW: 0.9, browThick: 0.88, browTilt: -0.04, browDrop: 0.05, cheek: 0.98 },
    { id: 3, label: 'Fuerte', jawW: 1.18, jawH: 1.08, noseLen: 1.14, noseW: 1.12, browThick: 1.32, browTilt: 0.18, browDrop: -0.08, cheek: 1.12 },
    { id: 4, label: 'Estilizado', jawW: 0.88, jawH: 1.08, noseLen: 1.1, noseW: 0.85, browThick: 0.92, browTilt: 0.06, browDrop: 0.02, cheek: 0.95 },
    { id: 5, label: 'Expresivo', jawW: 1.04, jawH: 1.0, noseLen: 1.0, noseW: 1.06, browThick: 1.24, browTilt: -0.1, browDrop: -0.02, cheek: 1.04 },
    { id: 6, label: 'Veterano', jawW: 1.1, jawH: 1.02, noseLen: 1.06, noseW: 1.04, browThick: 1.28, browTilt: 0.1, browDrop: -0.06, cheek: 1.02 },
    { id: 7, label: 'Compacto', jawW: 1.02, jawH: 0.92, noseLen: 0.94, noseW: 1.02, browThick: 1.05, browTilt: 0.02, browDrop: 0.01, cheek: 1.05 },
  ],
  facialHair: ['clean', 'stubble', 'mustache', 'goatee', 'full'],
  details: ['none', 'freckles', 'scar_brow', 'scar_cheek', 'band_nose'],
  tattoos: ['none', 'arm_l', 'arm_r', 'both_arms', 'calf_l', 'calf_r', 'neck', 'full_tribal'],
  sockStyles: ['high', 'mid', 'low', 'taped'],
  bootPalettes: [
    ['#14151a', '#e2e8f0'], // negro clásico / plata
    ['#f4f5f7', '#0ea5e9'], // blanco / cian
    ['#f2561d', '#111827'], // naranja fuego / negro
    ['#14b8e6', '#fef08a'], // turquesa / amarillo
    ['#eab308', '#18181b'], // dorado / carbón
    ['#c81e3b', '#f8fafc'], // carmesí / blanco
    ['#10b981', '#0f172a'], // esmeralda / pizarra
    ['#7c3aed', '#e9d5ff'], // violeta / lavanda
    ['#f43f5e', '#1e293b'], // coral / marino
    ['#2563eb', '#fbbf24'], // azul eléctrico / oro
    ['#e5e7eb', '#ef4444'], // hielo / rojo
    ['#1f2937', '#84cc16'], // grafito / lima
  ],
  wristColors: ['#f8fafc', '#18181b', '#0ea5e9', '#ef4444', '#facc15'],
  /** Personalidades de movimiento en cancha (correr, celebrar y reaccionar al fallo). */
  runStyles: [
    // 0: Elegante erguido
    { id: 0, label: 'Elegante', lean: -0.05, armSwing: 0.88, elbowOff: -0.08, bob: 0.012, headBob: -0.04, yaw: 0.04 },
    // 1: Agresivo inclinado
    { id: 1, label: 'Agresivo', lean: 0.09, armSwing: 1.14, elbowOff: 0.14, bob: 0.0, headBob: 0.04, yaw: 0.08 },
    // 2: Potencia braceo amplio
    { id: 2, label: 'Potente', lean: 0.04, armSwing: 1.24, elbowOff: 0.18, bob: 0.018, headBob: 0.0, yaw: 0.12 },
    // 3: Eléctrico compacto
    { id: 3, label: 'Eléctrico', lean: 0.06, armSwing: 1.06, elbowOff: 0.24, bob: 0.015, headBob: 0.02, yaw: 0.05 },
    // 4: Zancada amplia / cadenciosa
    { id: 4, label: 'Cadencioso', lean: -0.02, armSwing: 0.94, elbowOff: -0.04, bob: 0.022, headBob: -0.02, yaw: 0.09 },
  ],
  missStyles: [
    'hands_head',     // 0: manos a la cabeza
    'fist_punch',     // 1: puño frustrado hacia abajo
    'hands_hips',     // 2: manos en la cintura y mirada baja
    'applause',       // 3: aplauso resignado al compañero
    'arms_wide',      // 4: brazos abiertos incrédulo
  ],
};

/** Registro global determinista en memoria por ID de jugador. */
export const IDENTITY_REGISTRY = new Map();

function jitterRgb(rgb, rng, amt = 0.03) {
  return [
    clamp(rgb[0] + (rng() - 0.5) * amt * 2, 0.04, 0.98),
    clamp(rgb[1] + (rng() - 0.5) * amt * 2, 0.04, 0.98),
    clamp(rgb[2] + (rng() - 0.5) * amt * 2, 0.04, 0.98),
  ];
}

function mixRgb(a, b, t) {
  return [
    a[0] * (1 - t) + b[0] * t,
    a[1] * (1 - t) + b[1] * t,
    a[2] * (1 - t) + b[2] * t,
  ];
}

function pick(list, rng) {
  return list[Math.floor(rng() * list.length) % list.length];
}

/**
 * Construye una identidad visual y de personalidad determinista para cualquier jugador.
 * Respeta siempre las opciones explícitas del Creador de Jugador cuando existen.
 */
export function resolvePlayerIdentity(data = {}, kit = {}, isGK = false, fallbackSeed = 0) {
  const key = data.id
    || `${kit.shirt || 'k'}:${data.name || data.short || 'p'}:${data.number ?? fallbackSeed}`;
  const isCustom = !!data.isCareerPro;
  const seedHash = hashString(`${key}#${data.number ?? 0}`);
  const rng = seededRng(seedHash);

  // Cache solo para jugadores no editables dinámicamente
  if (!isCustom && IDENTITY_REGISTRY.has(key)) {
    return IDENTITY_REGISTRY.get(key);
  }

  // --- 1. Morfología y rostro ---
  const baseH = data.height ? Number(data.height) : clamp(0.95 + rng() * 0.12, 0.92, 1.12);
  const pos = data.pos || '';
  const posBulk = (isGK || pos === 'CB' || pos === 'DFC' || pos === 'ST' || pos === 'DC') ? 0.04 : (pos === 'LW' || pos === 'RW' || pos === 'EXI' || pos === 'EXD' ? -0.025 : 0);
  const shirtFit = data.shirtFit || (rng() < 0.42 ? 'fitted' : 'normal');
  const fitMul = shirtFit === 'fitted' ? 0.94 : 1.015;
  const buildMap = { lean: -0.055, athletic: 0, muscular: 0.065, stocky: 0.095 };
  const buildMul = data.build ? (buildMap[data.build] || 0) : 0;
  const shoulderW = clamp(0.94 + rng() * 0.18 + posBulk + (data.build === 'muscular' ? 0.08 : data.build === 'stocky' ? 0.06 : data.build === 'lean' ? -0.04 : 0), 0.88, 1.18);
  const legLen = clamp(0.95 + rng() * 0.11, 0.93, 1.08);
  const build = clamp((0.93 + rng() * 0.14 + posBulk + buildMul + (isGK ? 0.03 : 0)) * fitMul, 0.86, 1.18);
  const headScale = clamp(0.94 + rng() * 0.12, 0.92, 1.08);
  const faceIdx = data.facePreset !== undefined ? (Number(data.facePreset) % PRESET_DICTIONARY.facePresets.length) : Math.floor(rng() * PRESET_DICTIONARY.facePresets.length);
  const face = PRESET_DICTIONARY.facePresets[faceIdx] || PRESET_DICTIONARY.facePresets[0];
  const browStyleMul = data.browStyle === 'thick' ? 1.32 : data.browStyle === 'sharp' ? 0.92 : 1;
  const faceMorph = {
    jawWidth: clamp(face.jawW + (rng() - 0.5) * 0.08, 0.84, 1.24),
    jawHeight: clamp(face.jawH + (rng() - 0.5) * 0.08, 0.84, 1.18),
    noseLen: clamp(face.noseLen + (rng() - 0.5) * 0.1, 0.82, 1.22),
    noseWidth: clamp(face.noseW + (rng() - 0.5) * 0.08, 0.80, 1.20),
    browThick: clamp((face.browThick + (rng() - 0.5) * 0.16) * browStyleMul, 0.78, 1.56),
    browTilt: clamp(face.browTilt + (data.browStyle === 'sharp' ? 0.1 : data.browStyle === 'arched' ? -0.05 : 0) + (rng() - 0.5) * 0.08, -0.22, 0.28),
    browDrop: clamp(face.browDrop + (rng() - 0.5) * 0.05, -0.12, 0.10),
    cheekbone: face.cheek,
  };

  // --- 2. Piel, vello facial, tatuajes y detalles ---
  const skinRaw = data.skin ? hexToRgb(data.skin) : hexToRgb(pick(PRESET_DICTIONARY.skinTones, rng));
  const skin = data.skin ? skinRaw : jitterRgb(skinRaw, rng, 0.025);
  const eyeColor = data.eyeColor ? hexToRgb(data.eyeColor) : hexToRgb(pick(PRESET_DICTIONARY.eyeColors, rng));

  const facialRoll = rng();
  const facialHair = data.facialHair
    || (facialRoll < 0.36 ? 'clean' : facialRoll < 0.62 ? 'stubble' : facialRoll < 0.74 ? 'mustache' : facialRoll < 0.86 ? 'goatee' : 'full');

  const detailRoll = rng();
  const detail = data.faceDetail
    || (detailRoll < 0.66 ? 'none' : detailRoll < 0.78 ? 'freckles' : detailRoll < 0.86 ? 'scar_brow' : detailRoll < 0.94 ? 'scar_cheek' : 'band_nose');

  const tatRoll = rng();
  const tattooRaw = data.tattoo
    || (tatRoll < 0.58 ? 'none' : tatRoll < 0.72 ? 'arm_l' : tatRoll < 0.84 ? 'arm_r' : tatRoll < 0.91 ? 'both_arms' : tatRoll < 0.96 ? 'calf_l' : 'neck');
  // Mapear diseños extendidos a la zona 3D visible
  const tatZone = data.tattooZone || 'arm_l';
  const tattoo = (['japanese', 'tribal', 'lion_crown', 'wolf_geo', 'wings', 'custom'].includes(tattooRaw))
    ? ((tatZone === 'chest' || tatZone === 'back') ? 'both_arms' : tatZone)
    : tattooRaw;
  const chestTattoo = data.chestTattoo || 'none';
  const backTattoo = data.backTattoo || 'none';
  const tattooInk = data.tattooInk ? hexToRgb(data.tattooInk) : [0.14, 0.16, 0.22];

  // --- 3. Cabello, degradado/mechas y accesorios ---
  const hairBaseRgb = data.hair ? hexToRgb(data.hair) : hexToRgb(pick(PRESET_DICTIONARY.hairBase, rng));
  const fadeAmt = data.hairFade !== undefined ? clamp(Number(data.hairFade), 0, 1) : (0.28 + rng() * 0.18);
  const hairFadeRgb = data.hairGradient
    ? mixRgb(hexToRgb(data.hairGradient), skin, fadeAmt * 0.45)
    : mixRgb(hairBaseRgb, skin, fadeAmt);
  const hasHighlights = data.hasHighlights !== undefined ? !!data.hasHighlights : (!!data.hairGradient || rng() < 0.24);
  const hairHighlightRgb = data.hairHighlight
    ? hexToRgb(data.hairHighlight)
    : (data.hairGradient ? hexToRgb(data.hairGradient) : hexToRgb(pick(PRESET_DICTIONARY.hairHighlights, rng)));
  const rawHairStyle = data.hairStyle !== undefined ? clamp(Number(data.hairStyle), 0, 29) : Math.floor(rng() * 5);
  const HAIR_3D_MAP = {
    0: 0, 1: 1, 2: 2, 3: 3, 4: 4,
    5: 1, 6: 2, 7: 3, 8: 0, 9: 0,
    10: 1, 11: 2, 12: 4, 13: 2, 14: 2,
    15: 3, 16: 1, 17: 1, 18: 0, 19: 3,
    20: 1, 21: 2, 22: 0, 23: 0, 24: 0,
    25: 3, 26: 4, 27: 2, 28: 4, 29: 3,
  };
  let hairStyle = HAIR_3D_MAP[rawHairStyle] ?? 0;
  if (!isCustom && data.hairStyle === 1 && rng() < 0.2) hairStyle = 4;
  const hair = hasHighlights ? mixRgb(hairBaseRgb, hairHighlightRgb, 0.20) : hairBaseRgb;
  const beardCol = mixRgb(hairBaseRgb, skin, facialHair === 'profiled' ? 0.24 : 0.34);

  const bootPair = pick(PRESET_DICTIONARY.bootPalettes, rng);
  const boots = data.bootPrimary ? hexToRgb(data.bootPrimary) : hexToRgb(bootPair[0]);
  const bootAccent = data.bootAccent ? hexToRgb(data.bootAccent) : hexToRgb(bootPair[1]);
  const bootStyle = data.bootSole === 'chrome' || data.bootSole === 'gold' ? 2 : data.bootSole === 'neon' ? 1 : Math.floor(rng() * 3);

  const sockStyle = data.sockStyle || pick(PRESET_DICTIONARY.sockStyles, rng);
  const sockColor = data.sockColor && data.sockColor !== 'team' ? hexToRgb(data.sockColor) : null;
  const wristRoll = rng();
  const wristMaskMap = { none: 0, left: 1, right: 2, both: 3, pro_tape: 3, band: 1 };
  const wristMask = !isGK
    ? (data.wristAcc !== undefined ? (wristMaskMap[data.wristAcc] ?? 0) : (wristRoll < 0.45 ? 0 : wristRoll < 0.65 ? 1 : wristRoll < 0.82 ? 2 : 3))
    : 0;
  const wristCol = data.wristColor ? hexToRgb(data.wristColor) : hexToRgb(pick(PRESET_DICTIONARY.wristColors, rng));
  const ankleTape = !isGK && (sockStyle === 'taped' || rng() < 0.36);
  const kneeTape = !isGK && rng() < 0.16;
  const headbandOpt = data.headband;
  const hbColors = { white: '#f8fafc', black: '#111827', gold: '#eab308', red: '#dc2626', club: kit.accent || '#f8fafc' };
  const headband = !isGK && (
    headbandOpt !== undefined
      ? (headbandOpt && headbandOpt !== 'none')
      : (hairStyle >= 2 && rng() < 0.24)
  );
  const headbandCol = hexToRgb((headbandOpt && hbColors[headbandOpt]) || kit.accent || '#f8fafc');
  const longSleeve = !!isGK || (data.sleeveStyle ? (data.sleeveStyle === 'long' || data.sleeveStyle === 'thermal') : (!isGK && rng() < 0.16));
  const faceAccessory = data.faceAccessory || 'none';
  const watch = data.watch || 'none';
  const chain = data.chain || 'none';
  const chains = Array.isArray(data.chains) ? data.chains.filter((id) => id && id !== 'none') : (chain !== 'none' ? [chain] : []);
  const rings = Array.isArray(data.rings) ? data.rings.filter((id) => id && id !== 'none') : [];
  const customWatch = data.customWatchCfg ? {
    strap: hexToRgb(data.customWatchCfg.strapColor || data.customWatchCfg.caseColor || '#eab308'),
    bezel: hexToRgb(data.customWatchCfg.caseColor || '#f5c542'),
    dial: hexToRgb(data.customWatchCfg.dialColor || '#0f172a'),
    iced: data.customWatchCfg.bezel === 'diamantes' || data.customWatchCfg.shape === 'diamond_crown',
    shape: data.customWatchCfg.shape || 'redondo',
  } : null;
  const mapChainCfg = (c) => ({
    col: hexToRgb(c.color || '#f5c542'),
    acc: hexToRgb(c.hi || '#fff3b0'),
    thick: c.thickness === 3 ? 1.55 : c.thickness === 1 ? 0.92 : 1.25,
    iced: !!c.iced,
    pendant: c.pendantType || 'initials',
  });
  const customChain = data.customChainCfg ? mapChainCfg(data.customChainCfg) : null;
  const customChains = Array.isArray(data.customChains) && data.customChains.length
    ? data.customChains.map(mapChainCfg)
    : (customChain ? [customChain] : []);
  const customRings = Array.isArray(data.customRings) && data.customRings.length
    ? data.customRings.map((r) => ({
      metal: hexToRgb(r.metalColor || '#cbd5e1'),
      gem: r.gemColor ? hexToRgb(r.gemColor) : null,
      shape: r.shape || 'gothic_cross',
      finger: r.finger || 'ring',
      hand: r.hand === 'right' ? 'right' : 'left',
      bandWidth: Number(r.bandWidth) || 2,
    }))
    : (data.customRingCfg ? [{
      metal: hexToRgb(data.customRingCfg.metalColor || '#cbd5e1'),
      gem: data.customRingCfg.gemColor ? hexToRgb(data.customRingCfg.gemColor) : null,
      shape: data.customRingCfg.shape || 'gothic_cross',
      finger: data.customRingCfg.finger || 'ring',
      hand: data.customRingCfg.hand === 'right' ? 'right' : 'left',
      bandWidth: Number(data.customRingCfg.bandWidth) || 2,
    }] : []);

  // --- 4. Personalidad de movimiento y gestos ---
  const runStyleDef = PRESET_DICTIONARY.runStyles[Math.floor(rng() * PRESET_DICTIONARY.runStyles.length)];
  const celebrationStyle = data.celebration !== undefined
    ? clamp(Number(data.celebration), 0, 7)
    : Math.floor(rng() * 8);
  const missStyle = Math.floor(rng() * PRESET_DICTIONARY.missStyles.length);

  const identity = {
    id: key,
    seed: seedHash,
    h: baseH,
    build,
    shoulderW,
    legLen,
    headScale,
    faceMorph,
    skin,
    eyeColor,
    facialHair,
    beard: facialHair !== 'clean',
    beardCol,
    detail,
    faceAccessory,
    tattoo,
    chestTattoo,
    backTattoo,
    armTattoo: data.armTattoo || 'none',
    armTattooSide: data.armTattooSide || 'both',
    armTattooLeft: data.armTattooLeft !== undefined ? data.armTattooLeft : ((data.armTattoo && data.armTattoo !== 'none' && (data.armTattooSide || 'both') !== 'right') ? data.armTattoo : 'none'),
    armTattooRight: data.armTattooRight !== undefined ? data.armTattooRight : ((data.armTattoo && data.armTattoo !== 'none' && (data.armTattooSide || 'both') !== 'left') ? data.armTattoo : 'none'),
    legTattoo: data.legTattoo || 'none',
    legTattooSide: data.legTattooSide || 'both',
    legTattooLeft: data.legTattooLeft !== undefined ? data.legTattooLeft : ((data.legTattoo && data.legTattoo !== 'none' && (data.legTattooSide || 'both') !== 'right') ? data.legTattoo : 'none'),
    legTattooRight: data.legTattooRight !== undefined ? data.legTattooRight : ((data.legTattoo && data.legTattoo !== 'none' && (data.legTattooSide || 'both') !== 'left') ? data.legTattoo : 'none'),
    tattooInk,
    armSleeve: data.armSleeve || 'none',
    armSleeveColor: data.armSleeveColor || '#111827',
    kneeBrace: data.kneeBrace || 'none',
    ankleTapeColor: typeof data.ankleTape === 'string' && data.ankleTape.startsWith('#') ? data.ankleTape : 'none',
    jerseyCollar: data.jerseyCollar || 'crew',
    undershirtColor: data.undershirtColor || 'none',
    captainBand: data.captainBand || 'none',
    earrings: data.earrings || 'none',
    mouthguard: data.mouthguard || 'none',
    glovesField: data.glovesField || 'none',
    shinGuards: data.shinGuards || 'none',
    shirtUntuck: data.shirtUntuck || 'untucked',
    compressionShorts: data.compressionShorts || 'none',
    studColor: data.studColor || 'silver',
    eyeBlack: data.eyeBlack || 'none',
    neckTape: data.neckTape || 'none',
    noseBridgeStrip: data.noseBridgeStrip || 'none',
    neckScarf: data.neckScarf || 'none',
    bootAnkleCollar: data.bootAnkleCollar || 'none',
    numberStyle: data.numberStyle || 'classic',
    hair,
    hairBase: hairBaseRgb,
    hairFade: hairFadeRgb,
    hairHighlight: hairHighlightRgb,
    hasHighlights,
    hairStyle,
    rawHairStyle,
    boots,
    bootAccent,
    bootStyle,
    sockStyle,
    sockColor,
    shirtFit,
    wristMask,
    wristCol,
    ankleTape,
    kneeTape,
    headband,
    headbandCol,
    longSleeve,
    watch,
    chain,
    chains,
    rings,
    customWatch,
    customChain,
    customChains,
    customRings,
    personality: {
      runStyle: runStyleDef.id,
      runLabel: runStyleDef.label,
      runLean: runStyleDef.lean + (rng() - 0.5) * 0.03,
      armSwing: runStyleDef.armSwing + (rng() - 0.5) * 0.08,
      elbowOff: runStyleDef.elbowOff,
      strideBob: runStyleDef.bob,
      headBob: runStyleDef.headBob,
      torsoYaw: runStyleDef.yaw,
      celebrationStyle,
      missStyle,
      missLabel: PRESET_DICTIONARY.missStyles[missStyle],
    },
  };

  if (!isCustom) {
    IDENTITY_REGISTRY.set(key, identity);
  }
  return identity;
}
