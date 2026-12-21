// Módulo TacticalAI: lógica táctica modular de zonas, perfiles de mentalidad
// (contener, equilibrado, atacar), desmarques al espacio y dirección inteligente
// de rechaces del portero. Complementa a TeamAI y GoalkeeperAI.

import { clamp } from '../core/MathUtils.js';

export const MENTALITY_PROFILES = {
  contener: {
    id: 'contener',
    label: 'CONTENER',
    lineOffset: -5.5,
    pressMul: 0.78,
    widthMul: 0.86,
    depthMul: 0.84,
    runBoost: 0.72,
    recoverySpeed: 1.12,
  },
  equilibrado: {
    id: 'equilibrado',
    label: 'EQUILIBRADO',
    lineOffset: 0,
    pressMul: 1.0,
    widthMul: 1.0,
    depthMul: 1.0,
    runBoost: 1.0,
    recoverySpeed: 1.0,
  },
  atacar: {
    id: 'atacar',
    label: 'ATACAR',
    lineOffset: 5.2,
    pressMul: 1.18,
    widthMul: 1.1,
    depthMul: 1.12,
    runBoost: 1.24,
    recoverySpeed: 0.94,
  },
};

/** Traduce la mentalidad numérica (-2..+2) del equipo al perfil táctico claro. */
export function getMentalityProfile(mentality = 0) {
  if (mentality <= -1) return MENTALITY_PROFILES.contener;
  if (mentality >= 1) return MENTALITY_PROFILES.atacar;
  return MENTALITY_PROFILES.equilibrado;
}

/**
 * Calcula ajustes zonales coordinados para TeamAI:
 * - Compactación defensiva en repliegue
 * - Altura de la línea según mentalidad y transición
 * - Ventana de desmarque al espacio detrás del último defensa rival
 */
export function computeZonalTacticalOverlay(teamAI) {
  const tac = teamAI.team.tactics;
  const prof = getMentalityProfile(tac.mentality || 0);
  const inTransitionAtk = teamAI.wonT < 4.5 && teamAI.attackness > 0.45;
  const inTransitionDef = teamAI.lostT < 4.5;

  const lineDelta = prof.lineOffset + (inTransitionDef ? -2.2 : inTransitionAtk ? 2.4 : 0);
  const pressScale = clamp(prof.pressMul * (inTransitionDef ? 1.14 : 1.0), 0.65, 1.35);
  const widthScale = clamp(prof.widthMul * (teamAI.attackness > 0.6 ? 1.04 : 0.96), 0.78, 1.18);

  return {
    profile: prof,
    lineDelta,
    pressScale,
    widthScale,
    spaceRunTrigger: inTransitionAtk || (teamAI.ballU > 0 && teamAI.offsideU < 44 && prof.runBoost >= 1.0),
    recoveryMul: inTransitionDef ? prof.recoverySpeed * 1.08 : prof.recoverySpeed,
  };
}

/**
 * Calcula un vector seguro de desvío/rechace para el portero, evitando dejar el
 * balón muerto en el punto de penalti y orientándolo hacia las bandas o córner.
 */
export function computeGkParryVector(gk, ball, dir, impactY = 1.0, kSkill = 0.75) {
  const sp = Math.hypot(ball.vx, ball.vy, ball.vz);
  const outSide = ball.z >= gk.z ? 1 : -1;
  const tipOver = impactY > 1.72 && sp > 12.5;
  const safeSpread = clamp(0.62 + kSkill * 0.34, 0.55, 0.96);

  if (tipOver) {
    return {
      vx: -dir * (2.6 + Math.min(3.5, sp * 0.14)),
      vy: 4.4 + Math.min(2.8, sp * 0.1),
      vz: outSide * (3.8 + sp * 0.12) * safeSpread,
      kind: 'tip_over',
    };
  }
  return {
    vx: dir * (2.4 + Math.min(4.0, sp * 0.18)),
    vy: 1.9 + (impactY > 0.8 ? 1.4 : 0.8),
    vz: outSide * (6.2 + Math.min(6.4, sp * 0.25)) * safeSpread,
    kind: 'wide_parry',
  };
}
