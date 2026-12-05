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

export const TURF_CONDITIONS = {
  auto: { id: 'auto', name: 'SEGÚN CLIMA', rollA: 1, rollK: 1, rest: 1, bounceFric: 1, mu: 1, grip: 1, moisture: 0.25 },
  seco: { id: 'seco', name: 'SECO RÁPIDO', rollA: 0.86, rollK: 0.88, rest: 1.07, bounceFric: 0.96, mu: 1.06, grip: 1.05, moisture: 0.05 },
  normal: { id: 'normal', name: 'ÓPTIMO', rollA: 1, rollK: 1, rest: 1, bounceFric: 1, mu: 1, grip: 1, moisture: 0.22 },
  mojado: { id: 'mojado', name: 'MOJADO / RIEGO', rollA: 0.76, rollK: 0.82, rest: 0.88, bounceFric: 1.14, mu: 0.72, grip: 0.85, moisture: 0.88 },
  pesado: { id: 'pesado', name: 'PESADO / BARRO', rollA: 1.42, rollK: 1.32, rest: 0.76, bounceFric: 0.82, mu: 1.18, grip: 0.76, moisture: 0.74 },
};

export function resolveTurf(turf = 'auto', weather = 'soleado') {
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

export const VERSION = '0.1.0';
