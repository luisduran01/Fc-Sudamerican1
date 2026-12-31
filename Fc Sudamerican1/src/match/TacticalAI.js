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

/**
 * Ventana moderna de presión tras pérdida (regla de los 5 segundos):
 * - 0..5s tras perder el balón en campo rival: enjambre de recuperación inmediata.
 * - 5..11s sin recuperar: repliegue ordenado a bloque medio compacto.
 */
export function computeModernCounterPressWindow(teamAI) {
  if (!teamAI || teamAI.m?.isFutsal) {
    return { active: false, intensity: 0, dropToMidBlock: false };
  }
  const press = teamAI.dynPress ?? teamAI.team?.tactics?.pressing ?? 0.5;
  const ment = teamAI.team?.tactics?.mentality ?? 0;
  const lostT = teamAI.lostT ?? 99;
  const inOppHalf = (teamAI.ballU ?? -99) > -6;
  const capable = press > 0.50 || ment >= 0 || (teamAI.teamPressT || 0) > 0;
  if (capable && inOppHalf && lostT < 5.0) {
    const intensity = clamp((1 - lostT / 5.0) * (0.72 + press * 0.45), 0.25, 1.15);
    return { active: true, intensity, dropToMidBlock: false };
  }
  if (lostT >= 5.0 && lostT < 11.5 && (teamAI.attackness ?? 0.5) < 0.48) {
    return { active: false, intensity: 0, dropToMidBlock: true };
  }
  return { active: false, intensity: 0, dropToMidBlock: false };
}

/**
 * Micro-IA por rol táctico moderno (juego de posición actual):
 * - Salida lavolpiana / centrales abiertos en inicio para superar presión alta.
 * - Lateral del lado opuesto se interioriza como doble pivote (3-2-5 / rest defense).
 * - Lateral del lado balón dobla por banda en último tercio.
 * - Interiores y extremo opuesto ocupan carriles interiores (half-spaces).
 * - Vigilancia ofensiva de centrales en campo rival.
 */
export function computeMicroSupportRole(teamAI, player) {
  if (!teamAI || !player || player.isGK) return { du: 0, dv: 0, tag: 'normal' };
  const role = player.role || '';
  const mine = teamAI.attackness > 0.52;
  const match = teamAI.m;
  const min = match && match.minute ? match.minute() : 0;
  const scoreDiff = teamAI.team.score - teamAI.team.opponent.score;
  const ment = teamAI.team.tactics?.mentality ?? 0;
  const isCB = role === 'CB' || role === 'LCB' || role === 'RCB';
  const isFB = role === 'LB' || role === 'RB' || role === 'LWB' || role === 'RWB';

  // 1a. Salida de balón moderna: centrales se abren para ampliar líneas de pase
  if (mine && isCB && teamAI.ballU < -16) {
    const wSign = (player.slot?.w || 0) !== 0 ? Math.sign(player.slot.w) : (player.z >= 0 ? 1 : -1);
    return { du: -2.2, dv: wSign * 3.8, tag: 'cb_split' };
  }

  // 1b. Laterales modernos: doblar por banda en lado balón o interiorizar (3-2) en lado opuesto
  if (mine && isFB) {
    const flankSide = (role === 'LB' || role === 'LWB') ? -1 : 1;
    const sameFlank = Math.sign(teamAI.ballV || flankSide) === flankSide;
    if (teamAI.ballU > 6 && sameFlank && player.stamina > 0.32) {
      return { du: 7.5, dv: flankSide * 2.8, tag: 'overlap' };
    }
    if (!sameFlank && teamAI.ballU > -8 && teamAI.attackness > 0.60 && ment >= 0) {
      // Lateral invertido formando doble pivote en carril interior (vigilancia ofensiva 3-2)
      return { du: 5.5, dv: -flankSide * 10.2, tag: 'inverted_pivot' };
    }
  }

  // 1c. Vigilancia ofensiva (rest defense): centrales cierran por dentro en campo rival
  if (mine && isCB && teamAI.ballU > 12) {
    const wSign = (player.slot?.w || 0) !== 0 ? Math.sign(player.slot.w) : (player.z >= 0 ? 1 : -1);
    return { du: 3.4, dv: -wSign * 1.4, tag: 'rest_defense' };
  }

  // 1d. Ocupación de carriles interiores (half-spaces) cuando el balón está abierto en banda
  if (mine && teamAI.ballU > 0 && Math.abs(teamAI.ballV || 0) > 13.5) {
    if (role === 'CAM' || role === 'CM') {
      const targetV = Math.sign(teamAI.ballV) * 9.5;
      return { du: 2.8, dv: clamp((targetV - (player.v || 0)) * 0.32, -4.2, 4.2), tag: 'half_space' };
    }
    if (role === 'LW' || role === 'RW') {
      const wingSide = role === 'LW' ? -1 : 1;
      if (wingSide !== Math.sign(teamAI.ballV)) {
        return { du: 4.0, dv: -wingSide * 7.8, tag: 'half_space' };
      }
    }
  }

  // 2. Mediocampistas temporizan y aseguran el pase si van ganando tarde
  if (mine && scoreDiff > 0 && min >= 68 && (role === 'CM' || role === 'CDM' || role === 'CAM')) {
    return { du: -4.2, dv: (teamAI.ballV - player.v) * 0.16, tag: 'tempo_hold' };
  }

  // 3. Defensas basculan en bloque compacto hacia la zona del balón
  if (!mine && (isCB || role === 'LB' || role === 'RB')) {
    const compactPull = clamp((teamAI.ballV - player.v) * 0.22, -4.5, 4.5);
    const depthDrop = (scoreDiff > 0 && min >= 75) ? -2.4 : 0;
    return { du: depthDrop, dv: compactPull, tag: 'compact_shift' };
  }

  return { du: 0, dv: 0, tag: 'normal' };
}

/**
 * Bono de disputa aérea realista: combina estatura/salto, anticipación a la caída
 * del balón y carga de hombro (fuerza física).
 */
export function computeAerialDuelMicroBonus(player, ball) {
  if (!player || !ball) return 0;
  const height = (player.data && player.data.height) || 1;
  const jump = (player.state === 'jump') ? 6.5 : 0;
  const str = ((player.a?.fuerza ?? 72) - 70) * 0.18;
  const phys = ((player.a?.fisico ?? 72) - 70) * 0.14;
  // Anticipación: si el jugador ya corre hacia la trayectoria del balón
  const dx = ball.x - player.x;
  const dz = ball.z - player.z;
  const d = Math.hypot(dx, dz) || 1;
  const closing = (player.vx * (dx / d) + player.vz * (dz / d)) * 0.55;
  return (height - 1) * 28 + jump + str + phys + clamp(closing, -2, 3.5);
}

/**
 * Detecta gestión de tiempo en los minutos finales cuando un equipo defiende ventaja.
 */
export function computeTimeWastingBehavior(match, team) {
  if (!match || !team || !team.opponent) return { active: false, delaySec: 0 };
  const min = match.minute ? match.minute() : 0;
  const lead = team.score - team.opponent.score;
  const active = match.half >= 2 && min >= 82 && lead > 0;
  return { active, delaySec: active ? 0.55 : 0 };
}

/**
 * IA adaptativa del entrenador en vivo según marcador, minuto y contexto:
 * - Si va perdiendo desde el 65'-70': adelanta líneas, sube presión y activa doble punta / extremos frescos.
 * - Si va ganando desde el 70': repliega bloque, temporiza y eleva sesgo de falta táctica para cortar contras.
 */
export function evaluateAdaptiveCoachPlan(teamAI) {
  if (!teamAI || !teamAI.team || !teamAI.team.opponent) {
    return {
      mode: 'balanced',
      label: '',
      lineShift: 0,
      pressShift: 0,
      tempoShift: 0,
      doubleStriker: false,
      tacticalFoulBias: 0,
      wantsFreshWinger: false,
    };
  }
  const m = teamAI.m;
  const min = m && m.minute ? m.minute() : 0;
  const half = m ? m.half : 1;
  const diff = teamAI.team.score - teamAI.team.opponent.score;
  const late = half >= 2 && min >= 68;
  const veryLate = half >= 2 && min >= 78;

  if (late && diff < 0) {
    return {
      mode: veryLate ? 'all_out_attack' : 'push_high',
      label: veryLate ? 'DOBLE PUNTA · VOLCADO' : 'ADELANTA LÍNEAS',
      lineShift: veryLate ? 0.24 : 0.16,
      pressShift: veryLate ? 0.26 : 0.18,
      tempoShift: veryLate ? 0.2 : 0.14,
      doubleStriker: true,
      tacticalFoulBias: 0,
      wantsFreshWinger: true,
    };
  }

  if (half >= 2 && min >= 70 && diff > 0) {
    return {
      mode: veryLate ? 'park_block' : 'protect_lead',
      label: veryLate ? 'CERROJO DEFENSIVO' : 'CERRAR ESPACIOS',
      lineShift: veryLate ? -0.22 : -0.14,
      pressShift: veryLate ? -0.14 : -0.06,
      tempoShift: veryLate ? -0.22 : -0.12,
      doubleStriker: false,
      tacticalFoulBias: veryLate ? 0.42 : 0.28,
      wantsFreshWinger: false,
    };
  }

  return {
    mode: 'balanced',
    label: '',
    lineShift: 0,
    pressShift: 0,
    tempoShift: 0,
    doubleStriker: false,
    tacticalFoulBias: 0,
    wantsFreshWinger: false,
  };
}

/**
 * Ejecuta una sustitución táctica automática para equipos dirigidos por la IA
 * (nunca reemplaza al jugador bloqueado en Modo Carrera de Jugador).
 */
export function tryAdaptiveCoachSubstitution(match, team, plan) {
  if (!match || !team || !plan || (!plan.wantsFreshWinger && !match.isFutsal)) return null;
  const maxSubs = match.isFutsal ? Infinity : (team.maxSubs || 5);
  if (!Array.isArray(team.bench) || !team.bench.length || (team.subsUsed || 0) >= maxSubs) return null;
  if (!match.isFutsal && team.players.length <= 7) return null;
  if (!team._adaptiveSubStage) team._adaptiveSubStage = {};
  if (!match.isFutsal && team._adaptiveSubStage[plan.mode]) return null;

  // Buscar el atacante/extremo/medio más cansado que no sea el pro ni el portero
  let outP = null;
  for (const p of team.players) {
    if (p.isGK || p.sentOff || (p.data && p.data.isCareerPro)) continue;
    const isFront = p.role === 'ST' || p.role === 'CF' || p.role === 'LW' || p.role === 'RW' || p.role === 'LM' || p.role === 'RM' || p.role === 'CAM';
    if (!isFront && (p.stamina ?? 1) > 0.45) continue;
    if (!outP || (p.stamina ?? 1) < (outP.stamina ?? 1)) outP = p;
  }
  if (!outP) return null;

  // Priorizar extremo o delantero fresco del banquillo
  const benchIdx = team.bench.findIndex((b) => {
    const pos = (b.pos || b.role || '').toUpperCase();
    return pos === 'ST' || pos === 'CF' || pos === 'LW' || pos === 'RW' || pos === 'LM' || pos === 'RM' || pos === 'CAM';
  });
  const inEntry = team.bench[benchIdx >= 0 ? benchIdx : 0];
  if (!inEntry) return null;

  team._adaptiveSubStage[plan.mode] = true;
  if (typeof match.substitute === 'function') {
    const ok = match.substitute(team.side, outP.data.id, inEntry.id);
    if (ok) return { side: team.side, outShort: outP.data.short || outP.role, inShort: inEntry.short || inEntry.name, reason: plan.label };
  }
  return null;
}


