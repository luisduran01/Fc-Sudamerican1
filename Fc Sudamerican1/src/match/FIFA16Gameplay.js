// Jugabilidad estilo FIFA 16: módulo central y autocontenido.
// Replica las sensaciones clave de FIFA 16 sin romper CareerLoop, cinemáticas,
// guardados JSON, multijugador ni los sistemas previos de realismo y locomoción:
//   - No-Touch Dribbling (amague sin tocar el balón con explosión de salida)
//   - Driven Ground Pass (pase fuerte raso 24.5–32 m/s con recepción exigente)
//   - Tactical Defending & Slide-Tackle Cancel (recuperación rápida tras barrida)
//   - Midfield Tempo & Proactive Interceptions ("Play Beautiful")
//   - Finishing (low-driven, finesse clínico en el área, chip sobre salida del GK)
//   - Sweeper Keeper / Parry tuning + telemetría y ayudas del entrenador

import { PITCH } from '../core/Config.js';
import { clamp, angDiff } from '../core/MathUtils.js';

const { HL, HW } = PITCH;

export const FIFA16_TUNING = {
  // Pase tenso raso (RB/R1 + Pase): láser plano que exige control alto
  drivenMinSpeed: 24.5,
  drivenMaxSpeed: 32.0,
  drivenHeavyControlThreshold: 76,
  drivenHeavyPressThreshold: 0.42,
  drivenBounceBonus: 0.16,

  // Regate sin balón (LB/L1 / Q manteniendo posesión)
  noTouchDuration: 0.56,
  noTouchStunRadius: 4.4,
  noTouchExitBurst: 0.46,
  noTouchExitSpeedMul: 1.16,
  noTouchCooldown: 0.85,

  // Defensa táctica y cancelación de barrida
  slideCancelMinProgress: 0.28,
  slideCancelMaxRemaining: 0.42,
  slideCancelCooldown: 0.48,
  jockeyTurnBonus: 1.18,

  // Mediocampo pausado e intercepciones proactivas
  midfieldTempoFactor: 0.94,
  interceptionRadius: 16.5,
  interceptionLookahead: 0.44,
  cutbackBonusDist: 16.0,

  // Definición clínica FIFA 16
  finesseBoxDist: 20.5,
  lowDrivenMaxDist: 18.0,
  chipMinGkDist: 7.0,
  weakFootPenalty: 0.09,

  // Portero FIFA 16 (salida achicando y despeje lateral de manos)
  gkRushDist: 11.5,
  gkParryWideBias: 0.82,
  gkLowDrivenVulnerability: 0.10,
};

/** Garantiza el almacén de telemetría FIFA 16 dentro del partido. */
export function ensureFIFA16Stats(match) {
  if (!match) {
    return {
      noTouchFeints: 0,
      noTouchBeats: 0,
      drivenPasses: 0,
      heavyDrivenTouches: 0,
      interceptions: 0,
      slideCancels: 0,
      clinicalFinishes: 0,
      chipShots: 0,
      chipGoals: 0,
    };
  }
  if (!match._fifa16Stats) {
    match._fifa16Stats = {
      noTouchFeints: 0,
      noTouchBeats: 0,
      drivenPasses: 0,
      heavyDrivenTouches: 0,
      interceptions: 0,
      slideCancels: 0,
      clinicalFinishes: 0,
      chipShots: 0,
      chipGoals: 0,
    };
  }
  return match._fifa16Stats;
}

/**
 * Ejecuta el No-Touch Dribbling (estilo Messi en FIFA 16):
 * el atacante separa el tren superior del balón para amagar al defensor cercano
 * y prepara una explosión de salida al soltar o acelerar.
 */
export function triggerNoTouchDribble(match, p, dirx = 0, dirz = 0) {
  if (!match || !p || p.state !== 'free') return false;
  if (match.ball && match.ball.owner !== p) return false;
  if ((p._noTouchCd || 0) > 0 || (p._noTouchT || 0) > 0.12) return false;
  if (p.stamina < 0.14) return false;

  const moveAng = (dirx || dirz) ? Math.atan2(dirz, dirx) : p.facing;
  const rel = angDiff(p.facing, moveAng);
  const side = Math.abs(rel) > 0.15 ? Math.sign(rel) : ((match.tick & 1) ? 1 : -1);

  p._noTouchT = FIFA16_TUNING.noTouchDuration;
  p._noTouchSide = side;
  p._noTouchExitAng = moveAng;
  p._noTouchCd = FIFA16_TUNING.noTouchCooldown;
  p._noTouchBurstArmed = true;
  p.feintT = Math.max(p.feintT || 0, 0.34);
  p.stamina = Math.max(0, p.stamina - 0.012);

  const stats = ensureFIFA16Stats(match);
  stats.noTouchFeints++;

  // Descoloca la cadera de los defensores cercanos según regate vs defensa
  let beaten = 0;
  const opp = p.team && p.team.opponent ? p.team.opponent.players : [];
  for (let i = 0; i < opp.length; i++) {
    const d = opp[i];
    if (!d || d.isGK || d.state !== 'free') continue;
    const dist = Math.hypot(d.x - p.x, d.z - p.z);
    if (dist > FIFA16_TUNING.noTouchStunRadius) continue;
    const skillEdge = clamp(((p.a?.regate || 75) - (d.a?.defensa || 72) + 26) / 68, 0.22, 0.92);
    const prox = 1 - dist / (FIFA16_TUNING.noTouchStunRadius + 0.6);
    if (skillEdge * (0.55 + prox * 0.65) > 0.42) {
      // Desplaza el momento del defensor hacia el lado opuesto al amague
      const feintAng = p.facing + side * 1.15;
      const push = (1.1 + prox * 1.4) * skillEdge;
      d.impulseX = (d.impulseX || 0) + Math.cos(feintAng) * push;
      d.impulseZ = (d.impulseZ || 0) + Math.sin(feintAng) * push;
      d.balance = Math.max(0.25, (d.balance ?? 1) - 0.22 * skillEdge);
      d.cooldownControl = Math.max(d.cooldownControl || 0, 0.16 + 0.16 * skillEdge);
      d.cooldownTackle = Math.max(d.cooldownTackle || 0, 0.18 + 0.16 * skillEdge);
      beaten++;
    }
  }
  if (beaten > 0) stats.noTouchBeats += beaten;

  if (typeof match.emit === 'function') {
    match.emit('skill', { player: p, kind: 'noTouch', beaten, side });
  }
  return true;
}

/** Avanza el temporizador del No-Touch Dribble y aplica la explosión de salida. */
export function stepNoTouchDribble(match, p, dt) {
  if (!p) return;
  if (p._noTouchCd > 0) p._noTouchCd = Math.max(0, p._noTouchCd - dt);
  if (p._noTouchBurstT > 0) p._noTouchBurstT = Math.max(0, p._noTouchBurstT - dt);

  if (p._noTouchT > 0) {
    p._noTouchT = Math.max(0, p._noTouchT - dt);
    const hasBall = !!(match && match.ball && match.ball.owner === p);
    const wantsSprint = !!(p.intent && p.intent.sprint);
    const releaseNow = !hasBall || p._noTouchT <= 0.01 || (wantsSprint && p._noTouchT < FIFA16_TUNING.noTouchDuration - 0.16);
    if (releaseNow && p._noTouchBurstArmed && hasBall) {
      p._noTouchBurstArmed = false;
      p._noTouchT = 0;
      p._noTouchBurstT = FIFA16_TUNING.noTouchExitBurst;
      const exitAng = (p.intent && (p.intent.mx || p.intent.mz))
        ? Math.atan2(p.intent.mz, p.intent.mx)
        : (p._noTouchExitAng ?? p.facing);
      const burstSp = Math.min((p.topSpeed ? p.topSpeed() : 7.8) * FIFA16_TUNING.noTouchExitSpeedMul, 8.9);
      p.vx = Math.cos(exitAng) * burstSp;
      p.vz = Math.sin(exitAng) * burstSp;
      p.facing = exitAng;
    } else if (!hasBall) {
      p._noTouchT = 0;
      p._noTouchBurstArmed = false;
    }
  }
}

/** Ajusta la velocidad y rasante del Driven Ground Pass al estilo FIFA 16. */
export function tuneFIFA16DrivenPass(player, dist, power, baseSpeed = 24) {
  const passStat = clamp((player?.a?.pase || 74) / 100, 0.55, 0.99);
  const p = clamp(power ?? 0.5, 0, 1);
  const distNorm = clamp((dist || 18) / 36, 0, 1);
  const raw = Math.max(baseSpeed, FIFA16_TUNING.drivenMinSpeed + (FIFA16_TUNING.drivenMaxSpeed - FIFA16_TUNING.drivenMinSpeed) * clamp(0.28 + p * 0.44 + distNorm * 0.28, 0, 1));
  const speed = clamp(raw * (0.94 + passStat * 0.09), FIFA16_TUNING.drivenMinSpeed, FIFA16_TUNING.drivenMaxSpeed + 1.2);
  return {
    speed,
    vy: 0,
    drivenFlag: true,
    sigmaMul: clamp(0.92 - (passStat - 0.7) * 0.22, 0.78, 0.96),
  };
}

/**
 * Penaliza recepciones bruscas de pases tensos (driven passes) cuando el receptor
 * tiene control bajo o marca encima, tal como ocurría en FIFA 16.
 */
export function evaluateFIFA16DrivenReception(receiver, ball, press = 0) {
  const neutral = { isDriven: false, heavy: false, diffAdd: 0, touchDistMul: 1, bounceVy: 0 };
  if (!receiver || !ball) return neutral;
  const sp = Math.hypot(ball.vx || 0, ball.vz || 0);
  const isDriven = !!ball.driven && ball.kickType === 'pass' && (ball.y || 0) < 0.72 && sp >= 19.0;
  if (!isDriven) return neutral;

  const ctrl = receiver.a?.control || 72;
  const speedNorm = clamp((sp - 19.0) / 13.0, 0, 1);
  const ctrlLack = clamp((FIFA16_TUNING.drivenHeavyControlThreshold + 10 - ctrl) / 28, 0, 1);
  const pressureNorm = clamp(press || 0, 0, 1);
  const risk = speedNorm * 0.45 + ctrlLack * 0.42 + pressureNorm * 0.36;
  const heavy = risk > 0.52 || (ctrl < FIFA16_TUNING.drivenHeavyControlThreshold && pressureNorm > FIFA16_TUNING.drivenHeavyPressThreshold);

  return {
    isDriven: true,
    heavy,
    diffAdd: heavy ? (0.34 + risk * 0.32) : (0.08 + risk * 0.14),
    touchDistMul: heavy ? (1.28 + risk * 0.26) : (1.04 + risk * 0.08),
    bounceVy: heavy ? clamp(FIFA16_TUNING.drivenBounceBonus + speedNorm * 0.9, 0.18, 1.05) : 0,
  };
}

/**
 * Slide-Tackle Cancel (FIFA 16): permite levantarse antes tras una barrida
 * fallida o ganada pulsando Sprint o Contención (jockey) durante la fase media/final.
 */
export function trySlideTackleCancel(match, p) {
  if (!match || !p) return false;
  const inSlide = p.state === 'slide' || (p.state === 'down' && p.aux === 1);
  if (!inSlide) return false;
  const rem = p.stateT ?? 0;
  if (rem > FIFA16_TUNING.slideCancelMaxRemaining || rem < 0.04) return false;
  const dur = p.stateDur || 0.68;
  const progress = 1 - rem / Math.max(0.1, dur);
  if (p.state === 'slide' && progress < FIFA16_TUNING.slideCancelMinProgress && !p.tackleResolved) return false;

  p.setState('free', 0, 0);
  p.cooldownTackle = Math.min(p.cooldownTackle || 0.5, FIFA16_TUNING.slideCancelCooldown);
  p.vx *= 0.42;
  p.vz *= 0.42;
  p.balance = Math.max(0.55, p.balance ?? 0.8);

  const stats = ensureFIFA16Stats(match);
  stats.slideCancels++;

  if (typeof match.emit === 'function') {
    match.emit('tacticalCall', { side: p.team?.side, team: p.team, kind: 'slideCancel', player: p });
  }
  return true;
}

/**
 * Calcula un punto proactivo de corte de línea de pase entre el balón y su destino.
 * Replica la lectura de mediocentros y defensas característica de FIFA 16.
 */
export function computeFIFA16InterceptionTarget(ball, defender) {
  if (!ball || !defender || ball.owner || !ball.passTarget) return null;
  const target = ball.passTarget;
  if (target.team === defender.team) return null;

  const dx = target.x - ball.x;
  const dz = target.z - ball.z;
  const segLenSq = dx * dx + dz * dz;
  if (segLenSq < 9) return null;

  const segLen = Math.sqrt(segLenSq);
  const tProj = clamp(((defender.x - ball.x) * dx + (defender.z - ball.z) * dz) / segLenSq, 0.18, 0.88);
  const cx = ball.x + dx * tProj;
  const cz = ball.z + dz * tProj;
  const distToLine = Math.hypot(cx - defender.x, cz - defender.z);
  const defSkill = clamp((defender.a?.defensa || 72) / 100, 0.5, 0.99);
  const maxReach = FIFA16_TUNING.interceptionRadius * (0.68 + defSkill * 0.42);
  if (distToLine > maxReach) return null;

  const ballSp = Math.max(6, Math.hypot(ball.vx || 0, ball.vz || 0));
  const distBallToCut = tProj * segLen;
  const ballEta = distBallToCut / ballSp;
  const defSp = Math.max(4.6, (defender.maxSpeed || 7.2) * 0.92);
  const defEta = distToLine / defSp;
  if (defEta > ballEta + FIFA16_TUNING.interceptionLookahead) return null;

  return {
    x: clamp(cx, -HL + 1.4, HL - 1.4),
    z: clamp(cz, -HW + 1.4, HW - 1.4),
    urgency: clamp(1 - distToLine / Math.max(1, maxReach), 0.35, 1),
    sprint: defEta > ballEta - 0.12,
  };
}

/**
 * Afinación de definición FIFA 16:
 *   - Finesse clínico dentro del área con rosca pronunciada
 *   - Low-driven (raso tenso) letal cruzado
 *   - Vaselina/chip calibrada cuando el portero adelanta >= 7m
 *   - Sensibilidad realista a pierna mala y perfil desequilibrado
 */
export function tuneFIFA16Finishing(player, kind, distToGoal, bodyOffAxis = 0, gkDist = 0) {
  const shootStat = clamp((player?.a?.tiro || 74) / 100, 0.5, 0.99);
  const offAxis = clamp(Math.abs(bodyOffAxis || 0) / Math.PI, 0, 1);
  let speedMul = 1;
  let sigmaMul = 1;
  let spinMul = 1;
  let yCap = null;
  let chipBonus = false;
  let clinical = false;

  if (kind === 'finesse' && distToGoal <= FIFA16_TUNING.finesseBoxDist) {
    sigmaMul = 0.84 - (shootStat - 0.72) * 0.18;
    spinMul = 1.18;
    speedMul = 0.96;
    clinical = true;
  } else if (kind === 'driven' && distToGoal <= FIFA16_TUNING.lowDrivenMaxDist) {
    speedMul = 1.07;
    sigmaMul = 0.88;
    yCap = 0.34;
    clinical = true;
  } else if (kind === 'chip') {
    if (gkDist >= FIFA16_TUNING.chipMinGkDist) {
      sigmaMul = 0.80;
      chipBonus = true;
      clinical = true;
    } else {
      sigmaMul = 1.18;
    }
  } else if (distToGoal < 14.5) {
    sigmaMul = 0.91;
    clinical = shootStat >= 0.78;
  }

  // Penalización suave si el tiro sale demasiado forzado de perfil
  if (offAxis > 0.36) {
    const pen = (offAxis - 0.36) * FIFA16_TUNING.weakFootPenalty * 2.2;
    sigmaMul += pen;
    speedMul *= clamp(1 - pen * 0.5, 0.88, 1);
  }

  return {
    speedMul: clamp(speedMul, 0.84, 1.16),
    sigmaMul: clamp(sigmaMul, 0.72, 1.32),
    spinMul: clamp(spinMul, 0.85, 1.32),
    yCap,
    chipBonus,
    clinical,
  };
}

/** Construye un resumen compacto de métricas FIFA 16 para el informe post-partido. */
export function buildFIFA16Report(match) {
  const s = ensureFIFA16Stats(match);
  return {
    preset: 'FIFA 16 · Play Beautiful',
    noTouchFeints: s.noTouchFeints,
    noTouchBeats: s.noTouchBeats,
    drivenPasses: s.drivenPasses,
    heavyDrivenTouches: s.heavyDrivenTouches,
    interceptions: s.interceptions,
    slideCancels: s.slideCancels,
    clinicalFinishes: s.clinicalFinishes,
    chipShots: s.chipShots,
    chipGoals: s.chipGoals,
  };
}
