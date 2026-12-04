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
  G: 9.81,
  DRAG: 0.0068,       // resistencia del aire (cuadrática)
  REST: 0.54,         // rebote vertical
  BOUNCE_FRICTION: 0.72,
  ROLL_A: 1.25,       // frenada constante al rodar
  ROLL_K: 0.115,      // frenada proporcional a la velocidad
  MAGNUS: 0.62,       // efecto lateral continuo proporcional al spin y la velocidad
  LIFT: 0.27,         // sustentación o caída por topspin/backspin
  SPIN_DECAY: 0.44,
  ROLL_CURL: 0.085,   // curva residual al rodar con efecto
  BOUNCE_SPIN_TRANSFER: 0.24, // transferencia lateral del spin al botar
};

export const TURF = {
  NX: 42,
  NZ: 28,
  CELL_W: 105 / 42,
  CELL_D: 68 / 28,
};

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
