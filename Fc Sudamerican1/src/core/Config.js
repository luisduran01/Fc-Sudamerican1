// Constantes globales del juego. Unidades: metros, segundos.
// Ejes: X a lo largo del campo, Z a lo ancho, Y hacia arriba.

export const PITCH = {
  L: 105, W: 68, HL: 52.5, HW: 34,
  GOAL_HW: 3.66, GOAL_H: 2.44, GOAL_D: 2.2, POST_R: 0.06,
  BOX_D: 16.5, BOX_HW: 20.16,
  SIX_D: 5.5, SIX_HW: 9.16,
  PEN_SPOT: 11, CIRCLE_R: 9.15,
  MARGIN_X: 7, MARGIN_Z: 5.5, // césped hasta las vallas
};

/** Cancha oficial de Fútbol Sala / Baby Fútbol adaptada a juego rápido 5v5. */
export const FUTSAL_PITCH = {
  L: 48, W: 28, HL: 24, HW: 14,
  GOAL_HW: 2.35, GOAL_H: 2.08, GOAL_D: 1.45, POST_R: 0.055,
  BOX_R: 7.4,
  PEN_SPOT: 6.2, PEN2_SPOT: 10.0, CIRCLE_R: 3.6,
  MARGIN_X: 3.4, MARGIN_Z: 2.8,
  WALL_H: 1.15,
};

export const BALL = {
  R: 0.11,
  MASS: 0.43,         // kg (balón FIFA oficial)
  INERTIA: 0.00315,   // kg·m² (esfera presurizada hueca ≈ 0.61·m·R²)
  G: 9.81,
  SUBSTEPS: 6,        // sub-stepping fijo para evitar túnel a alta velocidad
  DRAG: 0.0068,       // resistencia del aire (cuadrática)
  REST: 0.54,         // restitución vertical base
  BOUNCE_FRICTION: 0.72,
  STATIC_MU: 0.62,    // fricción estática balón-césped
  KINETIC_MU: 0.46,   // fricción cinética al deslizar/botar
  ROLL_A: 1.25,       // frenada constante al rodar
  ROLL_K: 0.115,      // frenada proporcional a la velocidad
  MAGNUS: 0.45,       // efecto lateral realista (rosca / trivela / centros)
  MAGNUS_3D: 0.032,   // acoplamiento (ω × v) desde velocidad angular en rad/s
  LIFT: 0.25,         // sustentación o caída por topspin
  SPIN_DECAY: 0.46,
  ROLL_CURL: 0.085,   // curvatura al rodar con efecto
  BOUNCE_SPIN_TRANSFER: 0.24, // transferencia de spin lateral en el bote
};

/** Perfiles físicos diferenciados: balón FIFA 11 vs balón oficial de Fútbol Sala (tamaño 4, low-bounce). */
export const BALL_PROFILES = {
  football: { ...BALL, id: 'football', name: 'FIFA Tamaño 5' },
  futsal: {
    ...BALL,
    id: 'futsal',
    name: 'Futsal Tamaño 4 (Low-Bounce)',
    R: 0.098,           // diámetro ~62 cm (más compacto que F11)
    MASS: 0.42,         // más denso / compacto en proporción
    INERTIA: 0.00246,   // menor momento de inercia -> respuesta más rápida al efecto
    DRAG: 0.0062,       // vuelo indoor sin turbulencia de viento
    REST: 0.36,         // bote reducido oficial (low-bounce)
    BOUNCE_FRICTION: 0.88, // mayor arrastre/deslizamiento horizontal al picar en parquet
    STATIC_MU: 0.42,    // menor agarre de frenado en madera pulida
    KINETIC_MU: 0.30,   // patinaje raso rápido
    ROLL_A: 0.68,       // menor deceleración de rodadura sobre parquet
    ROLL_K: 0.058,      // pase raso veloz y lineal
    MAGNUS: 0.40,
    MAGNUS_3D: 0.026,
    LIFT: 0.16,         // menos sustentación vertical
    SPIN_DECAY: 0.42,
    ROLL_CURL: 0.064,
    BOUNCE_SPIN_TRANSFER: 0.32, // mordida nítida del spin en madera lisa
  },
};

export function getBallProfile(isFutsal = false) {
  return isFutsal ? BALL_PROFILES.futsal : BALL_PROFILES.football;
}

export const TURF_CONDITIONS = {
  auto: { id: 'auto', name: 'SEGÚN CLIMA', rollA: 1, rollK: 1, rest: 1, bounceFric: 1, mu: 1, grip: 1, moisture: 0.25 },
  seco: { id: 'seco', name: 'SECO RÁPIDO', rollA: 0.86, rollK: 0.88, rest: 1.07, bounceFric: 0.96, mu: 1.06, grip: 1.05, moisture: 0.05 },
  normal: { id: 'normal', name: 'ÓPTIMO', rollA: 1, rollK: 1, rest: 1, bounceFric: 1, mu: 1, grip: 1, moisture: 0.22 },
  mojado: { id: 'mojado', name: 'MOJADO / RIEGO', rollA: 0.76, rollK: 0.82, rest: 0.88, bounceFric: 1.14, mu: 0.72, grip: 0.85, moisture: 0.88 },
  pesado: { id: 'pesado', name: 'PESADO / BARRO', rollA: 1.42, rollK: 1.32, rest: 0.76, bounceFric: 0.82, mu: 1.18, grip: 0.76, moisture: 0.74 },
  parquet: { id: 'parquet', name: 'PARQUET SALA', rollA: 0.56, rollK: 0.54, rest: 0.72, bounceFric: 1.18, mu: 0.64, grip: 1.08, moisture: 0.0, indoor: true },
};

export function resolveTurf(turf = 'auto', weather = 'soleado', isFutsal = false) {
  if (isFutsal || turf === 'parquet' || turf === 'futsal') return TURF_CONDITIONS.parquet;
  if (turf && turf !== 'auto' && TURF_CONDITIONS[turf]) return TURF_CONDITIONS[turf];
  if (weather === 'lluvia') return TURF_CONDITIONS.mojado;
  if (weather === 'nieve') return TURF_CONDITIONS.pesado;
  if (weather === 'despejado' || weather === 'tarde') return TURF_CONDITIONS.seco;
  return TURF_CONDITIONS.normal;
}

export const SIM_DT = 1 / 60;

export const STATE = {
  INTRO: 'INTRO',
  KICKOFF: 'KICKOFF',
  PLAYING: 'PLAYING',
  BALL_OUT: 'BALL_OUT',
  THROW_IN: 'THROW_IN',
  GOAL_KICK: 'GOAL_KICK',
  CORNER: 'CORNER',
  FREE_KICK: 'FREE_KICK',
  PENALTY: 'PENALTY',
  OFFSIDE: 'OFFSIDE',
  FOUL: 'FOUL',
  GOAL: 'GOAL',
  HALF_TIME: 'HALF_TIME',
  SHOOTOUT: 'SHOOTOUT',
  FULL_TIME: 'FULL_TIME',
};

/** Estados en los que hay un lanzador esperando para poner el balón en juego. */
export const SET_PIECES = new Set(['KICKOFF', 'THROW_IN', 'GOAL_KICK', 'CORNER', 'FREE_KICK', 'PENALTY']);

/** Perfiles de rendimiento gráfico pensados para correr fluido en cualquier PC. */
export const QUALITY_PRESETS = {
  ultrabaja: {
    id: 'ultrabaja', name: 'ULTRA BAJA', dpr: 0.62, shadows: 0, shadowTaps: 1, shadowSkip: 1,
    crowd: 0.16, pitchSize: 1024, atlasCell: 128, fxCap: 120, cloth: false, animDetail: 0,
    precipScale: 0.35, tifo: false, aniso: 1,
  },
  baja: {
    id: 'baja', name: 'BAJA', dpr: 0.8, shadows: 0, shadowTaps: 1, shadowSkip: 1,
    crowd: 0.38, pitchSize: 1024, atlasCell: 192, fxCap: 240, cloth: true, animDetail: 1,
    precipScale: 0.55, tifo: true, aniso: 2,
  },
  media: {
    id: 'media', name: 'MEDIA', dpr: 1.0, shadows: 1024, shadowTaps: 4, shadowSkip: 2,
    crowd: 0.72, pitchSize: 2048, atlasCell: 256, fxCap: 420, cloth: true, animDetail: 2,
    precipScale: 0.8, tifo: true, aniso: 4,
  },
  alta: {
    id: 'alta', name: 'ALTA', dpr: 1.4, shadows: 2048, shadowTaps: 9, shadowSkip: 1,
    crowd: 1.0, pitchSize: 2048, atlasCell: 384, fxCap: 720, cloth: true, animDetail: 2,
    precipScale: 1.0, tifo: true, aniso: 8,
  },
};

export function detectRecommendedQuality(gl = null) {
  try {
    const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || 4) : 4;
    const mem = typeof navigator !== 'undefined' ? (navigator.deviceMemory || 8) : 8;
    let rendererStr = '';
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) rendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    }
    const lowGpu = /swiftshader|llvmpipe|software|intel\(r\)\s*(hd|uhd\s*6[01]|gma)|mali-4|adreno\s*[34]/i.test(rendererStr);
    if (lowGpu && (cores <= 4 || mem <= 4)) return 'ultrabaja';
    if (lowGpu || cores <= 2 || mem <= 2) return 'baja';
    if (cores <= 4 || mem <= 4) return 'media';
    return 'alta';
  } catch (e) {
    return 'media';
  }
}

export const VERSION = '0.1.0';
