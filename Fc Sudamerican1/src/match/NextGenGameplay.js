// Motor de jugabilidad híbrido eFootball 26 + EA Sports FC 26.
// Permite jugar con el preset combinado ("hybrid26") o alternar en vivo entre
// "efootball26", "eafc26" y "fifa16" sin romper CareerLoop, cinemáticas,
// guardados JSON, multijugador ni los sistemas previos de realismo y locomoción.
//
// eFootball 26:
//   - Match-Up (L2/C sin balón): auto-orientación y corte reactivo en línea de pase/tiro
//   - Stunning Kick / Pass: golpeo tenso con comba/caída violenta y preparación marcada
//   - Shoulder Charge físico con ventaja por fuerza/peso/balance
//   - Smart Assist opcional: asistencia sutil en dirección de pase y altura de tiro
//   - Dribbling con peso real e inercia de giro
//
// EA Sports FC 26:
//   - PlayStyles+ dinámicos (Quick Step+, First Touch+, Incisive Pass+, Finesse Shot+,
//     Power Shot+, Low Driven+, Whipped Pass+, Anticipate+, Technical+)
//   - FC IQ Player Roles (Shadow Striker, Half-Winger, Inside Forward, Box-to-Box,
//     Inverted Wingback, Ball-Playing Defender)
//   - Low-Driven Precision y Finesse Shot+ clínico

import { PITCH } from '../core/Config.js';
import { clamp, angDiff } from '../core/MathUtils.js';

const { HL, HW } = PITCH;

export const GAMEPLAY_MODE_ORDER = ['hybrid26', 'efootball26', 'eafc26', 'fifa16'];

export const GAMEPLAY_MODES = {
  hybrid26: {
    id: 'hybrid26',
    label: 'FC 26 + eF 26',
    shortLabel: 'FC26+eF26',
    tempoFactor: 0.96,
    inertiaWeight: 0.86,
    firstTouchTightness: 0.92,
    matchUpRadius: 5.8,
    stunningSpeedMul: 1.19,
    stunningSpinMul: 1.32,
    stunningLift: -0.26,
    finesseSpinMul: 1.26,
    finesseSigmaMul: 0.79,
    lowDrivenSpeedMul: 1.11,
    lowDrivenYCap: 0.30,
    quickStepMul: 1.15,
    smartAssistAngle: 0.24,
    gkLowDrivenVuln: 0.13,
    gkReactionBoost: 0.04,
  },
  efootball26: {
    id: 'efootball26',
    label: 'eFootball 26',
    shortLabel: 'eF 26',
    tempoFactor: 0.91,
    inertiaWeight: 1.0,
    firstTouchTightness: 0.88,
    matchUpRadius: 6.4,
    stunningSpeedMul: 1.24,
    stunningSpinMul: 1.38,
    stunningLift: -0.32,
    finesseSpinMul: 1.20,
    finesseSigmaMul: 0.84,
    lowDrivenSpeedMul: 1.08,
    lowDrivenYCap: 0.32,
    quickStepMul: 1.10,
    smartAssistAngle: 0.30,
    gkLowDrivenVuln: 0.09,
    gkReactionBoost: 0.05,
  },
  eafc26: {
    id: 'eafc26',
    label: 'EA Sports FC 26',
    shortLabel: 'EA FC 26',
    tempoFactor: 1.04,
    inertiaWeight: 0.74,
    firstTouchTightness: 0.97,
    matchUpRadius: 5.1,
    stunningSpeedMul: 1.16,
    stunningSpinMul: 1.28,
    stunningLift: -0.22,
    finesseSpinMul: 1.30,
    finesseSigmaMul: 0.76,
    lowDrivenSpeedMul: 1.14,
    lowDrivenYCap: 0.28,
    quickStepMul: 1.18,
    smartAssistAngle: 0.18,
    gkLowDrivenVuln: 0.15,
    gkReactionBoost: 0.02,
  },
  fifa16: {
    id: 'fifa16',
    label: 'FIFA 16 Clásico',
    shortLabel: 'FIFA 16',
    tempoFactor: 0.94,
    inertiaWeight: 0.88,
    firstTouchTightness: 0.84,
    matchUpRadius: 4.4,
    stunningSpeedMul: 1.10,
    stunningSpinMul: 1.18,
    stunningLift: -0.18,
    finesseSpinMul: 1.18,
    finesseSigmaMul: 0.84,
    lowDrivenSpeedMul: 1.07,
    lowDrivenYCap: 0.34,
    quickStepMul: 1.06,
    smartAssistAngle: 0.12,
    gkLowDrivenVuln: 0.10,
    gkReactionBoost: 0.0,
  },
};

export function getGameplayTuning(mode) {
  return GAMEPLAY_MODES[mode] || GAMEPLAY_MODES.hybrid26;
}

export function cycleGameplayMode(current) {
  const idx = GAMEPLAY_MODE_ORDER.indexOf(current);
  return GAMEPLAY_MODE_ORDER[(idx + 1) % GAMEPLAY_MODE_ORDER.length];
}

/** Garantiza las estadísticas Next-Gen (eFootball 26 / EA FC 26) dentro del partido. */
export function ensureNextGenStats(match) {
  if (!match) {
    return {
      matchUpBlocks: 0,
      stunningPasses: 0,
      stunningShots: 0,
      stunningGoals: 0,
      quickSteps: 0,
      playStyleTriggers: 0,
      smartAssists: 0,
      lowDrivenShots: 0,
      shoulderDuelsWon: 0,
      fciqRuns: 0,
    };
  }
  if (!match._nextGenStats) {
    match._nextGenStats = {
      matchUpBlocks: 0,
      stunningPasses: 0,
      stunningShots: 0,
      stunningGoals: 0,
      quickSteps: 0,
      playStyleTriggers: 0,
      smartAssists: 0,
      lowDrivenShots: 0,
      shoulderDuelsWon: 0,
      fciqRuns: 0,
    };
  }
  return match._nextGenStats;
}

/**
 * Detecta PlayStyles+ dinámicos (estilo EA Sports FC 26) a partir de los
 * atributos reales del futbolista sin alterar el formato de guardado JSON.
 */
export function detectPlayStylesPlus(player) {
  const a = player?.a || {};
  const list = [];
  if ((a.aceleracion || a.ritmo || 0) >= 82) list.push('Quick Step+');
  if ((a.control || 0) >= 82) list.push('First Touch+');
  if ((a.pase || 0) >= 82) list.push('Incisive Pass+');
  if ((a.tiro || 0) >= 82 && (a.pase || 0) >= 75) list.push('Finesse Shot+');
  if ((a.tiro || 0) >= 84 && (a.fuerza || 0) >= 78) list.push('Power Shot+');
  if ((a.tiro || 0) >= 80 && (a.aceleracion || 0) >= 78) list.push('Low Driven+');
  if ((a.pase || 0) >= 79 && (a.regate || 0) >= 76) list.push('Whipped Pass+');
  if ((a.defensa || 0) >= 80) list.push('Anticipate+');
  if ((a.regate || 0) >= 83) list.push('Technical+');
  if ((a.fuerza || 0) >= 81) list.push('Bruiser+');
  return list;
}

export function getPrimaryPlayStyleLabel(player) {
  const ps = detectPlayStylesPlus(player);
  return ps.length ? ps[0] : '';
}

/**
 * FC IQ Player Roles++ (EA Sports FC 26):
 * devuelve un desplazamiento táctico y una tendencia de carrera según el rol,
 * fase del juego y zona del balón.
 */
export function evaluateFCIQRoleBias(player, isAttacking, ballU, ballV) {
  const role = player?.role || 'CM';
  if (!player) return { roleName: 'Equilibrado', du: 0, dv: 0, runBoost: false };
  const side = Math.sign(player.slot?.w || player.v || 1) || 1;
  const possHigh = ballU > 8;

  if (isAttacking) {
    if (role === 'CAM') {
      return { roleName: 'Shadow Striker++', du: possHigh ? 9.5 : 4.5, dv: -Math.sign(ballV || 1) * 2.5, runBoost: possHigh };
    }
    if (role === 'LW' || role === 'RW' || role === 'LM' || role === 'RM') {
      return { roleName: 'Inside Forward++', du: possHigh ? 8.0 : 3.5, dv: -side * (possHigh ? 7.0 : 2.8), runBoost: possHigh };
    }
    if (role === 'CM' || role === 'CDM') {
      return role === 'CM'
        ? { roleName: 'Box-to-Box++', du: possHigh ? 6.5 : 1.5, dv: -Math.sign(ballV || 0) * 1.8, runBoost: possHigh }
        : { roleName: 'Deep-Lying Playmaker++', du: -2.0, dv: clamp(ballV * 0.25, -6, 6), runBoost: false };
    }
    if (role === 'LB' || role === 'RB' || role === 'LWB' || role === 'RWB') {
      return { roleName: 'Inverted Wingback++', du: possHigh ? 6.0 : 2.0, dv: -side * 4.2, runBoost: possHigh && Math.abs(ballV) < 14 };
    }
    if (role === 'ST' || role === 'CF') {
      return { roleName: 'Advanced Forward++', du: 5.5, dv: clamp(-ballV * 0.16, -5, 5), runBoost: true };
    }
    if (role === 'CB') {
      return { roleName: 'Ball-Playing Def++', du: 1.8, dv: 0, runBoost: false };
    }
  } else {
    if (role === 'CDM' || role === 'CM') {
      return { roleName: 'Holding++', du: -3.2, dv: clamp(ballV * 0.35, -8, 8), runBoost: false };
    }
    if (role === 'CB') {
      return { roleName: 'Stopper++', du: ballU < -8 ? -1.4 : -2.2, dv: clamp(ballV * 0.18, -5, 5), runBoost: false };
    }
  }
  return { roleName: 'Equilibrado', du: 0, dv: 0, runBoost: false };
}

/**
 * eFootball 26 Match-Up (defensa táctica con auto-orientación hacia la línea
 * de pase o disparo y preparación para corte automático).
 */
export function computeMatchUpTarget(ball, defender, carrier, mode = 'hybrid26') {
  if (!ball || !defender || defender.isGK) return null;
  const tune = getGameplayTuning(mode);
  const goalDir = defender.team ? defender.team.dir : 1;
  const ownGoalX = -HL * goalDir;

  // Si el balón va en pase rival, prioriza cortar la línea
  if (!ball.owner && ball.passTarget && ball.passTarget.team !== defender.team) {
    const pt = ball.passTarget;
    const tx = (ball.x + pt.x) * 0.5;
    const tz = (ball.z + pt.z) * 0.5;
    const d = Math.hypot(tx - defender.x, tz - defender.z);
    if (d <= tune.matchUpRadius * 1.45) {
      return {
        x: clamp(tx, -HL + 1.4, HL - 1.4),
        z: clamp(tz, -HW + 1.4, HW - 1.4),
        face: Math.atan2(ball.z - defender.z, ball.x - defender.x),
        kind: 'interceptLane',
        sprint: d > 3.2,
      };
    }
  }

  const ref = carrier || ball;
  const dxG = ownGoalX - ref.x;
  const dzG = -ref.z;
  const lenG = Math.hypot(dxG, dzG) || 1;
  const dRef = Math.hypot(ref.x - defender.x, ref.z - defender.z);
  if (dRef > tune.matchUpRadius + 3.2) return null;

  const holdDist = clamp(2.1 + (defender.a?.defensa || 72) * 0.008, 2.0, 2.9);
  return {
    x: clamp(ref.x + (dxG / lenG) * holdDist + (ref.vx || 0) * 0.16, -HL + 1.4, HL - 1.4),
    z: clamp(ref.z + (dzG / lenG) * holdDist + (ref.vz || 0) * 0.16, -HW + 1.4, HW - 1.4),
    face: Math.atan2(ref.z - defender.z, ref.x - defender.x),
    kind: 'shadowBlock',
    sprint: dRef > 4.2,
  };
}

/**
 * Carga de hombro física estilo eFootball 26 (fuerza + masa + balance).
 */
export function evaluateShoulderCharge(defender, carrier) {
  if (!defender || !carrier) return { success: false, pushImpulse: 0, foulRisk: 0 };
  const dF = (defender.a?.fuerza || 72) * 0.65 + (defender.mass || 74) * 0.35;
  const cF = (carrier.a?.fuerza || 72) * 0.65 + (carrier.mass || 72) * 0.35;
  const edge = clamp((dF - cF + 24) / 54, 0.2, 0.92);
  const ps = detectPlayStylesPlus(defender);
  const bruiserBonus = ps.includes('Bruiser+') ? 0.14 : 0;
  const chance = clamp(edge + bruiserBonus, 0.22, 0.95);
  return {
    success: chance >= 0.48,
    chance,
    pushImpulse: 2.0 + edge * 2.4 + bruiserBonus * 2.2,
    foulRisk: clamp(0.18 - edge * 0.08 - bruiserBonus * 0.1, 0.04, 0.24),
  };
}

/**
 * eFootball 26 Stunning Kick / Pass:
 * disparo o pase sobrecargado ultra-tenso con curva/caída violenta.
 */
export function tuneStunningAction(match, player, kind, power, mode = 'hybrid26') {
  const tune = getGameplayTuning(mode);
  const isStunning = power >= 0.86 || !!player?._stunningArmed;
  if (!isStunning) return { isStunning: false, speedMul: 1, spinMul: 1, liftAdd: 0, sigmaMul: 1, windupAdd: 0 };

  const ps = detectPlayStylesPlus(player);
  const hasPower = ps.includes('Power Shot+');
  const hasIncisive = ps.includes('Incisive Pass+');
  const stats = ensureNextGenStats(match);

  if (kind === 'pass') {
    stats.stunningPasses++;
    if (hasIncisive) stats.playStyleTriggers++;
    return {
      isStunning: true,
      speedMul: clamp(tune.stunningSpeedMul * (hasIncisive ? 1.05 : 1), 1.08, 1.32),
      spinMul: hasIncisive ? tune.stunningSpinMul * 1.1 : tune.stunningSpinMul,
      liftAdd: -0.05,
      sigmaMul: hasIncisive ? 0.78 : 0.88,
      windupAdd: 0.035,
    };
  }
  stats.stunningShots++;
  if (hasPower) stats.playStyleTriggers++;
  return {
    isStunning: true,
    speedMul: clamp(tune.stunningSpeedMul * (hasPower ? 1.06 : 1), 1.10, 1.34),
    spinMul: tune.stunningSpinMul,
    liftAdd: tune.stunningLift,
    sigmaMul: hasPower ? 0.82 : 0.90,
    windupAdd: 0.045,
  };
}

/**
 * EA Sports FC 26 Quick Step+:
 * aceleración explosiva en los primeros 0.55 s al arrancar sprint o salir del regate.
 */
export function triggerQuickStepBurst(match, player, dirx = 0, dirz = 0, mode = 'hybrid26') {
  if (!player || player.state !== 'free') return false;
  if ((player._quickStepCd || 0) > 0 || player.stamina < 0.16) return false;
  const ps = detectPlayStylesPlus(player);
  const hasQS = ps.includes('Quick Step+');
  if (!hasQS && (player.a?.aceleracion || 0) < 76) return false;

  const tune = getGameplayTuning(mode);
  const ang = (dirx || dirz) ? Math.atan2(dirz, dirx) : player.facing;
  const mul = hasQS ? tune.quickStepMul : lerpSafe(1.04, tune.quickStepMul, 0.5);
  player._quickStepT = 0.52;
  player._quickStepCd = 2.4;
  player._quickStepMul = mul;
  player.vx = Math.cos(ang) * Math.min((player.topSpeed ? player.topSpeed() : 8.0) * mul, 9.5);
  player.vz = Math.sin(ang) * Math.min((player.topSpeed ? player.topSpeed() : 8.0) * mul, 9.5);
  player.facing = ang;

  const stats = ensureNextGenStats(match);
  stats.quickSteps++;
  if (hasQS) stats.playStyleTriggers++;
  return true;
}

function lerpSafe(a, b, t) { return a + (b - a) * t; }

export function stepQuickStepBurst(player, dt) {
  if (!player) return;
  if (player._quickStepCd > 0) player._quickStepCd = Math.max(0, player._quickStepCd - dt);
  if (player._quickStepT > 0) player._quickStepT = Math.max(0, player._quickStepT - dt);
}

/**
 * Smart Assist estilo eFootball 26: ajusta suavemente la dirección del pase
 * hacia el compañero mejor perfilado en el cono del stick sin robar control.
 */
export function applySmartAssistPass(match, player, dirx, dirz, mode = 'hybrid26', opts = {}) {
  const assist = opts.passAssist || (match && match.passAssist) || 'assisted';
  if (assist === 'manual' || !match || !match.smartAssist || !player || (!dirx && !dirz)) {
    return { dirx, dirz, assisted: false };
  }
  const strongDir = !!opts.strongDir;
  const tune = getGameplayTuning(mode);
  const baseAng = Math.atan2(dirz, dirx);
  const mates = player.team ? player.team.players : [];
  const maxCone = assist === 'semi' ? (strongDir ? 0.42 : 0.56) : (strongDir ? 0.55 : 0.86);
  let best = null, bestScore = -1e9;

  for (let i = 0; i < mates.length; i++) {
    const m = mates[i];
    if (!m || m === player || m.isGK) continue;
    const dx = m.x - player.x, dz = m.z - player.z;
    const d = Math.hypot(dx, dz);
    if (d < 2.2 || d > 44) continue;
    const ang = Math.atan2(dz, dx);
    const diff = Math.abs(angDiff(baseAng, ang));
    if (diff > maxCone) continue;
    const sc = strongDir
      ? (maxCone - diff) * 3.1 - d * 0.022
      : (0.9 - diff) * 1.9 - d * 0.055;
    if (sc > bestScore) { bestScore = sc; best = { ang, diff }; }
  }
  if (!best) return { dirx, dirz, assisted: false };
  const delta = angDiff(baseAng, best.ang);
  let assistStrength = clamp(Math.max(tune.smartAssistAngle, 0.56), 0.2, 0.72);
  if (assist === 'semi') assistStrength *= strongDir ? 0.32 : 0.52;
  else if (strongDir) assistStrength *= 0.45;
  const newAng = baseAng + delta * assistStrength;
  ensureNextGenStats(match).smartAssists++;
  return { dirx: Math.cos(newAng), dirz: Math.sin(newAng), assisted: true };
}

/**
 * Primer toque Next-Gen: combina amortiguación First Touch+ (EA FC 26)
 * con sensibilidad a inercia y presión (eFootball 26).
 */
export function evaluateNextGenFirstTouch(player, ball, press = 0, mode = 'hybrid26') {
  if (!player || !ball) return { diffAdd: 0, touchDistMul: 1, playStyle: '' };
  const tune = getGameplayTuning(mode);
  const ps = detectPlayStylesPlus(player);
  const hasFT = ps.includes('First Touch+');
  const sp = Math.hypot(ball.vx || 0, ball.vz || 0);
  const inertiaPen = clamp((player.speed || 0) / 8.5, 0, 1) * (1 - tune.firstTouchTightness) * 0.45 * tune.inertiaWeight;
  const pressPen = clamp(press || 0, 0, 1) * (hasFT ? 0.05 : 0.14);
  const ftBonus = hasFT && sp > 12 ? -0.22 : 0;
  return {
    diffAdd: inertiaPen + pressPen + ftBonus,
    touchDistMul: hasFT ? 0.86 : clamp(1.0 + inertiaPen * 0.55, 0.92, 1.24),
    playStyle: hasFT ? 'First Touch+' : '',
  };
}

/**
 * Definición combinada EA FC 26 + eFootball 26:
 * - Finesse Shot+ letal con rosca desde frontal/pico del área
 * - Low Driven+ raso y tenso cruzado al segundo palo
 * - Power Shot+ con velocidad máxima y trayectoria limpia
 */
export function evaluateNextGenFinishing(match, player, kind, distToGoal, mode = 'hybrid26') {
  const tune = getGameplayTuning(mode);
  const ps = detectPlayStylesPlus(player);
  let speedMul = 1;
  let sigmaMul = 1;
  let spinMul = 1;
  let yCap = null;
  let playStyle = '';

  if (kind === 'finesse' && distToGoal <= 24.5) {
    const hasFin = ps.includes('Finesse Shot+');
    speedMul = hasFin ? 1.03 : 0.99;
    sigmaMul = hasFin ? tune.finesseSigmaMul * 0.92 : tune.finesseSigmaMul;
    spinMul = hasFin ? tune.finesseSpinMul * 1.12 : tune.finesseSpinMul;
    if (hasFin) playStyle = 'Finesse Shot+';
  } else if (kind === 'driven' && distToGoal <= 21.0) {
    const hasLD = ps.includes('Low Driven+');
    speedMul = hasLD ? tune.lowDrivenSpeedMul * 1.04 : tune.lowDrivenSpeedMul;
    sigmaMul = hasLD ? 0.82 : 0.90;
    yCap = tune.lowDrivenYCap;
    ensureNextGenStats(match).lowDrivenShots++;
    if (hasLD) playStyle = 'Low Driven+';
  } else if (kind === 'power' && distToGoal <= 30.0) {
    const hasPow = ps.includes('Power Shot+');
    speedMul = hasPow ? 1.10 : 1.04;
    sigmaMul = hasPow ? 0.86 : 0.95;
    if (hasPow) playStyle = 'Power Shot+';
  }

  if (playStyle) ensureNextGenStats(match).playStyleTriggers++;
  return { speedMul, sigmaMul, spinMul, yCap, playStyle };
}

/**
 * Calcula un desplazamiento lateral suave para abrir líneas de pase en triángulo
 * y evitar quedarse escondido detrás de la sombra de marca del rival.
 */
export function computeSupportTriangleOffset(player, carrier, opponents) {
  if (!player || !carrier || player === carrier || player.isGK) return { du: 0, dv: 0 };
  const dir = player.team ? player.team.dir : 1;
  const dx = player.x - carrier.x;
  const dz = player.z - carrier.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 6 || dist > 26) return { du: 0, dv: 0 };

  const segLenSq = dx * dx + dz * dz || 1;
  let blockSide = 0;
  let minPerp = 3.2;

  for (let i = 0; i < opponents.length; i++) {
    const o = opponents[i];
    if (!o || o.isGK) continue;
    const t = ((o.x - carrier.x) * dx + (o.z - carrier.z) * dz) / segLenSq;
    if (t < 0.18 || t > 0.88) continue;
    const px = carrier.x + dx * t;
    const pz = carrier.z + dz * t;
    const perp = Math.hypot(o.x - px, o.z - pz);
    if (perp < minPerp) {
      minPerp = perp;
      // Determina de qué lado respecto al eje está el rival que tapa el pase
      const cross = dx * (o.z - carrier.z) - dz * (o.x - carrier.x);
      blockSide = cross >= 0 ? -1 : 1;
    }
  }
  if (!blockSide) return { du: 0, dv: 0 };
  const shift = clamp((3.2 - minPerp) * 1.45, 1.2, 4.4);
  return {
    du: clamp(blockSide * (-dz / dist) * shift * dir, -3.6, 3.6),
    dv: clamp(blockSide * (dx / dist) * shift * dir, -4.6, 4.6),
  };
}

/**
 * Curva incisiva sutil en pases rasos y filtrados: desvía ligeramente la trayectoria
 * para esquivar al defensor más cercano que tapa el carril sin salirse de la recepción.
 */
export function computeIncisivePassCurve(passer, target, opponents, speed = 18) {
  if (!passer || !target || !Array.isArray(opponents) || !opponents.length) {
    return { spinDelta: 0, angOffset: 0, laneClear: true };
  }
  const bx = passer.x, bz = passer.z;
  const dx = target.x - bx, dz = target.z - bz;
  const d = Math.hypot(dx, dz);
  if (d < 6 || d > 44) return { spinDelta: 0, angOffset: 0, laneClear: true };

  const segLenSq = dx * dx + dz * dz || 1;
  let closestPerp = 2.85;
  let blockCross = 0;
  let blockT = 0.5;

  for (let i = 0; i < opponents.length; i++) {
    const o = opponents[i];
    if (!o || o.isGK || o.sentOff) continue;
    const t = ((o.x - bx) * dx + (o.z - bz) * dz) / segLenSq;
    if (t < 0.14 || t > 0.86) continue;
    const px = bx + dx * t;
    const pz = bz + dz * t;
    const perp = Math.hypot(o.x - px, o.z - pz);
    if (perp < closestPerp) {
      closestPerp = perp;
      blockCross = dx * (o.z - bz) - dz * (o.x - bx);
      blockT = t;
    }
  }
  if (!blockCross) return { spinDelta: 0, angOffset: 0, laneClear: true };

  const skill = clamp(((passer.a?.pase || 74) - 60) / 36, 0.25, 1.0);
  const ps = detectPlayStylesPlus(passer);
  const incisiveBoost = ps.includes('Incisive Pass+') ? 1.24 : 1.0;
  // Si el defensor está a la izquierda (cross > 0), curvamos hacia la derecha (side = -1)
  const side = blockCross >= 0 ? -1 : 1;
  const urgency = clamp((2.85 - closestPerp) / 2.2, 0.22, 1.0);
  const spinMag = clamp((0.16 + urgency * 0.28) * skill * incisiveBoost * clamp(speed / 19, 0.72, 1.22), 0.1, 0.52);
  const midWeight = 1 - Math.abs(blockT - 0.5) * 0.7;
  // Ángulo inicial opuesto a la comba para que el balón bordee y cierre al receptor
  const angOffset = -side * spinMag * 0.085 * clamp(d / 18, 0.65, 1.35) * midWeight;
  return {
    spinDelta: side * spinMag,
    angOffset,
    laneClear: false,
  };
}

/**
 * Primer toque orientado en carrera: amortigua y adelanta el balón hacia el espacio
 * libre en la dirección elegida por el jugador para encadenar pase o conducción fluida.
 */
export function computeOrientedFirstTouch(player, ball, moveAng, mode = 'hybrid26') {
  if (!player || !ball) {
    return { touchDist: 0.45, carryVx: 0, carryVz: 0, cushionRatio: 0.52, crisp: false };
  }
  const tune = getGameplayTuning(mode);
  const ps = detectPlayStylesPlus(player);
  const hasFT = ps.includes('First Touch+');
  const ctrl = clamp((player.a?.control || 74) / 100, 0.55, 0.99);
  const targetAng = Number.isFinite(moveAng) ? moveAng : (player.facing || 0);
  const ballSp = Math.hypot(ball.vx || 0, ball.vz || 0);
  const ballAng = ballSp > 0.5 ? Math.atan2(ball.vz || 0, ball.vx || 0) : targetAng;
  const turn = Math.abs(angDiff(ballAng, targetAng));
  const running = (player.speed || 0) > 1.8;

  // Amortiguación progresiva: cuanto mejor control y menor giro, más pegado y veloz sale el control
  const tight = clamp(tune.firstTouchTightness * (0.76 + ctrl * 0.28) + (hasFT ? 0.08 : 0), 0.65, 1.0);
  const touchDist = clamp(
    (running ? 0.52 : 0.34) + turn * 0.14 * (1 - tight * 0.45) + clamp(ballSp - 14, 0, 12) * 0.015 * (1 - tight * 0.5),
    0.28,
    0.92,
  );
  const carrySp = running
    ? clamp((player.speed || 0) * (0.72 + tight * 0.24) + (hasFT ? 0.45 : 0), 1.4, 7.6)
    : clamp(ballSp * 0.14 * (1.1 - tight * 0.4), 0, 1.8);
  const cushionRatio = clamp(0.46 + tight * 0.36 - turn * 0.08, 0.42, 0.88);
  return {
    touchDist,
    carryVx: Math.cos(targetAng) * carrySp,
    carryVz: Math.sin(targetAng) * carrySp,
    cushionRatio,
    crisp: hasFT || (ctrl >= 0.8 && turn < 0.9),
  };
}

/** Construye el informe compacto de rendimiento técnico para el resumen final. */
export function buildNextGenReport(match) {
  const mode = (match && match.gameplayMode) || 'hybrid26';
  const tune = getGameplayTuning(mode);
  const s = ensureNextGenStats(match);
  return {
    modeId: tune.id,
    modeLabel: tune.label,
    smartAssist: !!(match && match.smartAssist),
    matchUpBlocks: s.matchUpBlocks,
    stunningPasses: s.stunningPasses,
    stunningShots: s.stunningShots,
    stunningGoals: s.stunningGoals,
    quickSteps: s.quickSteps,
    lowDrivenShots: s.lowDrivenShots,
    playStyleTriggers: s.playStyleTriggers,
    smartAssists: s.smartAssists,
    shoulderDuelsWon: s.shoulderDuelsWon,
    fciqRuns: s.fciqRuns,
  };
}
