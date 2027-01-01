// Módulo ProgressionSystem: entrenamientos dinámicos por nivel/OVR, XP, rasgos de
// desarrollo, mentoría de veteranos, lesiones ligadas a carga física real (C++20/JS),
// objetivos de partido contextuales, moral y objetivos de temporada.

import { clamp } from '../core/MathUtils.js';
import { getTeam } from '../data/TeamsData.js';
import { computePlayerOvr, calcMarketValue, getDevTraitDef } from './PlayerCreator.js';
import { getOffPitchBonuses } from './OffPitchSystem.js';
import { evalFatigueStepArr, evalStaminaRecoveryBudgetArr } from '../match/PhysicsBridge.js';

export const TRAINING_DRILLS = [
  {
    id: 'shooting_drill',
    name: 'Definición al Ángulo',
    category: 'Tiro',
    attrs: ['tiro', 'control'],
    xpBase: 95,
    spReward: 1,
    fatigueCost: 9,
    baseRounds: 6,
    baseIntervalMs: 1150,
    desc: 'Haz clic rápido en la diana dorada de la portería.',
  },
  {
    id: 'dribble_drill',
    name: 'Slalom de Regate',
    category: 'Regate',
    attrs: ['regate', 'aceleracion'],
    xpBase: 90,
    spReward: 1,
    fatigueCost: 8,
    baseRounds: 6,
    baseIntervalMs: 1650,
    desc: 'Esquiva los conos eligiendo el carril libre en cada quiebre.',
  },
  {
    id: 'passing_drill',
    name: 'Rondo de Precisión',
    category: 'Pase',
    attrs: ['pase', 'control'],
    xpBase: 85,
    spReward: 1,
    fatigueCost: 7,
    baseRounds: 6,
    baseIntervalMs: 1550,
    desc: 'Pasa al primer toque al compañero libre en el rondo.',
  },
  {
    id: 'fitness_drill',
    name: 'Sprint y Recuperación',
    category: 'Físico',
    attrs: ['ritmo', 'resistencia', 'fuerza'],
    xpBase: 88,
    spReward: 1,
    fatigueCost: 11,
    baseRounds: 3,
    baseIntervalMs: 1200,
    desc: 'Marca el ritmo dentro de la zona verde en series atléticas.',
  },
  {
    id: 'aerial_control_drill',
    name: 'Control Aéreo',
    category: 'Control',
    attrs: ['control', 'fuerza', 'fisico'],
    xpBase: 92,
    spReward: 1,
    fatigueCost: 8,
    baseRounds: 6,
    baseIntervalMs: 1400,
    desc: 'Amortigua balones largos pulsando en la ventana óptima de caída.',
  },
  {
    id: 'defensive_anticipation_drill',
    name: 'Anticipación Defensiva',
    category: 'Defensa',
    attrs: ['defensa', 'fisico', 'ritmo'],
    xpBase: 94,
    spReward: 1,
    fatigueCost: 9,
    baseRounds: 6,
    baseIntervalMs: 1350,
    recommendedFor: ['CB', 'LB', 'RB', 'CDM', 'GK'],
    desc: 'Lee la línea de ataque rival e intercepta el pase antes de que llegue (ideal DEF/GK).',
  },
  {
    id: 'pressure_finishing_drill',
    name: 'Definición Bajo Presión',
    category: 'Tiro',
    attrs: ['tiro', 'aceleracion', 'control'],
    xpBase: 100,
    spReward: 1,
    fatigueCost: 10,
    baseRounds: 6,
    baseIntervalMs: 1050,
    recommendedFor: ['ST', 'LW', 'RW', 'CAM'],
    desc: 'Remata en una esquina antes de que el defensor cierre el espacio.',
  },
  {
    id: 'tactical_vision_drill',
    name: 'Lectura Táctica',
    category: 'Pase',
    attrs: ['pase', 'control', 'defensa'],
    xpBase: 90,
    spReward: 1,
    fatigueCost: 6,
    baseRounds: 6,
    baseIntervalMs: 1450,
    recommendedFor: ['CAM', 'CM', 'CDM', 'LB', 'RB'],
    desc: 'Detecta el receptor desmarcado bajo presión alta y libera la jugada.',
  },
  {
    id: 'recovery_session',
    name: 'Sesión de Fisioterapia',
    category: 'Descanso',
    attrs: [],
    xpBase: 25,
    spReward: 0,
    fatigueCost: -28,
    baseRounds: 1,
    baseIntervalMs: 0,
    desc: 'Recupera energía, descarga fatiga semanal, eleva moral y reduce lesión.',
  },
];

/** Calcula la variante de dificultad dinámica de un drill según nivel y OVR del jugador. */
export function getDrillVariant(drill, player = null) {
  if (!drill) return null;
  if (drill.id === 'recovery_session') {
    return {
      ...drill,
      tier: 1,
      tierLabel: 'Base',
      tierBadge: 'RECUPERACIÓN',
      rounds: 1,
      intervalMs: 0,
      xpRewardBase: drill.xpBase,
      bonusSp: 0,
      xpMult: 1,
      recommended: false,
      variantDesc: drill.desc,
    };
  }
  const level = Math.max(1, Number(player?.level) || 1);
  const ovr = Math.max(50, Number(player?.ovr) || 70);
  const pos = player?.pos || '';
  let tier = 1;
  if (level >= 15 || ovr >= 90) tier = 4;
  else if (level >= 10 || ovr >= 84) tier = 3;
  else if (level >= 5 || ovr >= 78) tier = 2;

  const tierLabels = ['', 'Básico', 'Intermedio', 'Avanzado', 'Élite'];
  const xpMults = [1, 1.0, 1.18, 1.36, 1.55];
  const speedMults = [1, 1.0, 0.84, 0.70, 0.58];
  const extraRounds = drill.id === 'fitness_drill'
    ? (tier >= 4 ? 2 : tier >= 2 ? 1 : 0)
    : (tier - 1) * 1 + (tier >= 3 ? 1 : 0);

  const rounds = (drill.baseRounds || 6) + extraRounds;
  const intervalMs = Math.max(580, Math.round((drill.baseIntervalMs || 1400) * speedMults[tier]));
  const xpMult = xpMults[tier];
  const xpRewardBase = Math.round(drill.xpBase * xpMult);
  const bonusSp = tier >= 3 ? 1 : 0;
  const unitName = drill.id === 'dribble_drill' ? 'conos'
    : drill.id === 'passing_drill' || drill.id === 'tactical_vision_drill' ? 'pases'
      : drill.id === 'fitness_drill' ? 'series'
        : drill.id === 'defensive_anticipation_drill' ? 'cortes'
          : drill.id === 'aerial_control_drill' ? 'balones'
            : 'rondas';
  const recommended = Array.isArray(drill.recommendedFor) && drill.recommendedFor.includes(pos);
  const timeTxt = drill.id === 'recovery_session' ? '' : ` · ${(intervalMs / 1000).toFixed(2)}s`;
  const tierBadge = tier >= 2
    ? `${tierLabels[tier]} (Nv.${level >= 10 ? '10+' : level >= 5 ? '5+' : level}) · ${rounds} ${unitName}${timeTxt} · ${xpMult.toFixed(2)}× XP`
    : `Básico · ${rounds} ${unitName}${timeTxt}`;

  return {
    ...drill,
    tier,
    tierLabel: tierLabels[tier],
    tierBadge,
    rounds,
    intervalMs,
    xpRewardBase,
    bonusSp,
    xpMult,
    fatigueCost: Math.max(4, drill.fatigueCost + (tier >= 3 ? 2 : tier === 2 ? 1 : 0)),
    recommended,
    variantDesc: `${drill.desc} (${rounds} ${unitName}${tier >= 2 ? `, ritmo ${tierLabels[tier].toLowerCase()}` : ''}).`,
  };
}

/** Devuelve el catálogo completo de drills escalados al nivel/OVR actual del jugador. */
export function getDynamicDrills(player = null) {
  return TRAINING_DRILLS.map((d) => getDrillVariant(d, player));
}

// ---------------------------------------------------------------------------
// Carga física acumulada y riesgo de lesión ligado a física real (C++20 / JS)
// ---------------------------------------------------------------------------

const _fatigueBuf = new Float64Array(4);
const _budgetBuf = new Float64Array(4);

const POSITION_INJURY_POOLS = {
  DEF: [
    ['Esguince de tobillo por duelo', 2],
    ['Sobrecarga de rodilla', 2],
    ['Distensión de ligamento lateral', 3],
    ['Contusión articular en cruce', 1],
  ],
  ATT: [
    ['Distensión de isquiotibiales', 3],
    ['Sobrecarga de gemelo por sprint', 1],
    ['Rotura fibrilar de isquios', 4],
    ['Contractura de cuádriceps', 2],
  ],
  MID: [
    ['Sobrecarga muscular acumulada', 1],
    ['Contractura de aductor', 2],
    ['Esguince de tobillo', 2],
    ['Tendinitis rotuliana leve', 2],
  ],
  GK: [
    ['Esguince de muñeca', 2],
    ['Sobrecarga lumbar', 1],
    ['Contusión de hombro en estirada', 2],
    ['Distensión de aductor en saque', 2],
  ],
};

function getPositionGroup(pos = 'CAM') {
  if (pos === 'GK') return 'GK';
  if (['CB', 'LB', 'RB'].includes(pos)) return 'DEF';
  if (['ST', 'LW', 'RW'].includes(pos)) return 'ATT';
  return 'MID';
}

export function ensureLoadState(player) {
  if (!player) return null;
  if (!player.loadState || typeof player.loadState !== 'object') {
    player.loadState = {
      weeklyLoad: 0,
      consecutiveMatches: 0,
      highIntensityMins: 0,
      tacklesReceived: 0,
      lastInjuryRisk: 0,
      lastRestWeek: 0,
      lastStaminaReserve: 1,
      lastFatigueIdx: 0,
      lastCrampRate: 0,
    };
  }
  const ls = player.loadState;
  ls.weeklyLoad = clamp(Number(ls.weeklyLoad) || 0, 0, 100);
  ls.consecutiveMatches = Math.max(0, Number(ls.consecutiveMatches) || 0);
  ls.highIntensityMins = Math.max(0, Number(ls.highIntensityMins) || 0);
  ls.tacklesReceived = Math.max(0, Number(ls.tacklesReceived) || 0);
  ls.lastInjuryRisk = clamp(Number(ls.lastInjuryRisk) || 0, 0, 1);
  ls.lastRestWeek = Math.max(0, Number(ls.lastRestWeek) || 0);
  return ls;
}

/** Reduce la carga semanal tras descanso, fisioterapia o semana sin partido. */
export function decayWeeklyLoad(player, rested = false, week = 0) {
  const ls = ensureLoadState(player);
  if (!ls) return null;
  const drop = rested ? 30 : 12;
  ls.weeklyLoad = clamp(Math.round(ls.weeklyLoad - drop), 0, 100);
  ls.highIntensityMins = Math.max(0, Math.round(ls.highIntensityMins * (rested ? 0.35 : 0.65)));
  ls.tacklesReceived = Math.max(0, Math.round(ls.tacklesReceived * (rested ? 0.25 : 0.55)));
  if (rested) {
    ls.consecutiveMatches = Math.max(0, ls.consecutiveMatches - 2);
    if (week) ls.lastRestWeek = week;
  }
  return ls;
}

/** Elige una lesión realista diferenciada por posición y carga/duelos. */
export function pickPositionInjury(pos, tacklesReceived = 0, highIntensityMins = 0) {
  const grp = getPositionGroup(pos);
  const pool = POSITION_INJURY_POOLS[grp] || POSITION_INJURY_POOLS.MID;
  let idx = Math.floor(Math.random() * pool.length);
  if (grp === 'DEF' && tacklesReceived >= 4) idx = Math.random() < 0.65 ? 0 : 1;
  if (grp === 'ATT' && highIntensityMins >= 35) idx = Math.random() < 0.65 ? 0 : 2;
  const [name, weeks] = pool[idx];
  return { name, weeks, group: grp };
}

/**
 * Calcula la probabilidad de lesión alimentada por carga acumulada y el solver
 * fisiológico `evalFatigueStepArr` / `evalStaminaRecoveryBudgetArr` del motor C++20/JS.
 */
export function computeInjuryRisk(career, perf = {}) {
  const p = career.player;
  const ls = ensureLoadState(p);
  const minutes = clamp(Number(perf.minutes ?? 90), 10, 125);
  const isGK = p.pos === 'GK';
  const highIntMins = Math.max(
    0,
    Number(perf.highIntensityMins ?? (isGK ? minutes * 0.16 : minutes * (perf.simulated ? 0.28 : 0.38))),
  );
  const tacklesRecv = Math.max(
    0,
    Number(perf.tacklesReceived ?? (perf.simulated ? (['CB', 'LB', 'RB', 'CDM'].includes(p.pos) ? 2 : 1) : 0)),
  );
  const stamStat = clamp(Number(p.attrs?.resistencia ?? 70), 40, 99);
  const startStam = clamp((p.fitness ?? 100) / 100, 0.08, 1);
  let stam = startStam;
  let fat = clamp((ls.weeklyLoad / 120) + ls.consecutiveMatches * 0.06, 0, 0.9);

  // Avanzar eval_fatigue_step en bloques por intensidad del partido
  const steps = Math.max(3, Math.round(highIntMins / 8));
  const dt = (highIntMins / steps) * 2.2;
  let peakCramp = 0;
  for (let i = 0; i < steps; i++) {
    const sprinting = i % 2 === 0;
    evalFatigueStepArr(stam, fat, stamStat, sprinting ? 7.4 : 3.2, sprinting ? 0.9 : 0.3, sprinting, dt, _fatigueBuf);
    stam = _fatigueBuf[0];
    fat = _fatigueBuf[1];
    if (_fatigueBuf[2] > peakCramp) peakCramp = _fatigueBuf[2];
  }

  const scoreDiff = perf.result === 'win' ? 1 : perf.result === 'loss' ? -1 : 0;
  const teamStamAvg = clamp(stamStat / 100, 0.45, 0.95);
  evalStaminaRecoveryBudgetArr(
    stam,
    fat,
    clamp(minutes / 90, 0.2, 1.3),
    scoreDiff,
    teamStamAvg,
    perf.simulated ? 0.52 : 0.65,
    false,
    highIntMins >= 30,
    _budgetBuf,
  );
  const recoveryBudget = _budgetBuf[0];
  const budgetRisk = _budgetBuf[2];

  // Actualizar acumulador semanal de carga
  ls.consecutiveMatches += 1;
  ls.highIntensityMins = Math.round(ls.highIntensityMins + highIntMins);
  ls.tacklesReceived = Math.round(ls.tacklesReceived + tacklesRecv);
  const matchLoadAdd = Math.round(
    (minutes / 90) * 18
    + (highIntMins / 45) * 11
    + tacklesRecv * (['CB', 'LB', 'RB', 'CDM'].includes(p.pos) ? 3.8 : 2.6)
    + (ls.consecutiveMatches >= 4 ? (ls.consecutiveMatches - 3) * 5 : 0),
  );
  ls.weeklyLoad = clamp(ls.weeklyLoad + matchLoadAdd, 0, 100);
  ls.lastStaminaReserve = Math.round(stam * 100) / 100;
  ls.lastFatigueIdx = Math.round(fat * 100) / 100;
  ls.lastCrampRate = Math.round(peakCramp * 1000) / 1000;

  const ageRisk = (p.age || 19) >= 32 ? 0.08 : (p.age || 19) >= 29 ? 0.03 : 0;
  const loadFactor = Math.max(0, (ls.weeklyLoad - 48) / 100) * 0.42;
  const streakFactor = Math.max(0, ls.consecutiveMatches - 3) * 0.032;
  const duelFactor = clamp(tacklesRecv * 0.018, 0, 0.14);
  const physioFactor = clamp(budgetRisk * 0.24 + peakCramp * 1.4 - (recoveryBudget - 0.5) * 0.12, 0, 0.34);

  const rawRisk = loadFactor + streakFactor + duelFactor + physioFactor + ageRisk;
  const probability = clamp(
    (ls.weeklyLoad < 36 && (p.fitness ?? 100) > 74 && tacklesRecv < 5) ? rawRisk * 0.12 : rawRisk,
    0.005,
    0.68,
  );
  ls.lastInjuryRisk = Math.round(probability * 1000) / 1000;

  return {
    probability,
    weeklyLoad: ls.weeklyLoad,
    consecutiveMatches: ls.consecutiveMatches,
    highIntensityMins: Math.round(highIntMins),
    tacklesReceived: tacklesRecv,
    fatigueIdx: fat,
    staminaEnd: stam,
    recoveryBudget,
    budgetRisk,
    crampRate: peakCramp,
  };
}

// ---------------------------------------------------------------------------
// Objetivos de partido contextuales (rival OVR, clásico, racha/seasonStats)
// ---------------------------------------------------------------------------

const MATCH_OBJECTIVE_TEMPLATES = [
  { type: 'rating', label: 'Alcanza una nota de 7.5', target: 7.5 },
  { type: 'goals', label: 'Marca al menos 1 gol', target: 1 },
  { type: 'passes', label: 'Completa 20 pases', target: 20 },
  { type: 'assists', label: 'Da al menos 1 asistencia', target: 1 },
  { type: 'dribbles', label: 'Completa 2 regates', target: 2 },
];

export function createMatchObjective(indexOrContext = 0, career = null, fixture = null) {
  let ctxCareer = career;
  let ctxFixture = fixture;
  let index = 0;

  if (indexOrContext && typeof indexOrContext === 'object') {
    ctxCareer = indexOrContext.career || career;
    ctxFixture = indexOrContext.fixture || fixture;
    index = Number(indexOrContext.index ?? 0);
  } else {
    index = Math.abs(Math.trunc(Number(indexOrContext) || 0));
  }

  // Fallback compatible si no se pasa carrera
  if (!ctxCareer?.player) {
    const template = MATCH_OBJECTIVE_TEMPLATES[index % MATCH_OBJECTIVE_TEMPLATES.length];
    return { ...template, contextTag: 'General', rewardXp: 45, rewardSp: 1, resolved: false, completed: false };
  }

  const p = ctxCareer.player;
  const st = p.seasonStats || {};
  const club = getTeam(ctxCareer.clubId);
  const opp = ctxFixture?.opponentId ? getTeam(ctxFixture.opponentId) : null;
  const clubOvr = club?.ovr || 74;
  const oppOvr = Number(ctxFixture?.opponentOvr ?? opp?.ovr ?? clubOvr);
  const oppName = ctxFixture?.opponentShort || opp?.short || 'el rival';
  const isBigClub = oppOvr >= clubOvr + 3 || (oppOvr >= 85 && oppOvr > clubOvr);
  const isUnderdog = oppOvr <= clubOvr - 4;
  const isAtt = ['ST', 'LW', 'RW', 'CAM'].includes(p.pos);
  const isDef = ['CB', 'LB', 'RB', 'CDM'].includes(p.pos);
  const isGK = p.pos === 'GK';
  const apps = st.apps || 0;
  const goals = st.goals || 0;
  const avgR = st.avgRating || 0;
  const goalDrought = apps >= 3 && (goals === 0 || goals / apps < 0.2);
  const hotStreak = apps >= 2 && (avgR >= 7.7 || goals >= 3);

  let obj = null;
  if (isGK) {
    if (isBigClub) obj = { type: 'saves', label: `Realiza 4 atajadas clave ante ${oppName} (OVR ${oppOvr})`, target: 4, contextTag: 'Rival Grande', rewardXp: 70, rewardSp: 2 };
    else if (hotStreak) obj = { type: 'cleanSheet', label: `Mantén tu valla invicta ante ${oppName}`, target: 1, contextTag: 'En Racha', rewardXp: 65, rewardSp: 1 };
    else obj = { type: 'saves', label: 'Completa 3 atajadas seguras', target: 3, contextTag: 'Portero', rewardXp: 50, rewardSp: 1 };
  } else if (isDef) {
    if (isBigClub) obj = { type: 'tackles', label: `Gana 3 quites limpios ante el poderoso ${oppName}`, target: 3, contextTag: 'Rival Grande', rewardXp: 68, rewardSp: 2 };
    else if (hotStreak) obj = { type: 'cleanSheet', label: `Sostén la valla en cero frente a ${oppName}`, target: 1, contextTag: 'En Racha', rewardXp: 62, rewardSp: 1 };
    else if (index % 2 === 0) obj = { type: 'tackles', label: 'Completa 2 recuperaciones/quites', target: 2, contextTag: 'Solidez DEF', rewardXp: 48, rewardSp: 1 };
    else obj = { type: 'passes', label: 'Asegura 22 pases desde el fondo', target: 22, contextTag: 'Salida Limpia', rewardXp: 48, rewardSp: 1 };
  } else if (isBigClub && isAtt) {
    obj = { type: 'goals', label: `Anota contra un grande (${oppName}, OVR ${oppOvr})`, target: 1, contextTag: 'Rival Grande', rewardXp: 75, rewardSp: 2 };
  } else if (isBigClub) {
    obj = { type: 'rating', label: `Firma ★7.6+ frente al gigante ${oppName}`, target: 7.6, contextTag: 'Rival Grande', rewardXp: 70, rewardSp: 2 };
  } else if (goalDrought && isAtt) {
    obj = { type: 'goals', label: `Rompe la sequía goleadora ante ${oppName}`, target: 1, contextTag: 'Sequía', rewardXp: 68, rewardSp: 2 };
  } else if (hotStreak && isAtt) {
    obj = { type: 'goals', label: `Mantén la racha: marca ante ${oppName}`, target: 1, contextTag: 'Racha Caliente', rewardXp: 62, rewardSp: 1 };
  } else if (hotStreak) {
    obj = { type: 'assists', label: `Confirma tu gran momento: 1 asistencia vs ${oppName}`, target: 1, contextTag: 'Racha Caliente', rewardXp: 60, rewardSp: 1 };
  } else if (isUnderdog && isAtt) {
    obj = { type: 'dribbles', label: `Desequilibra con 3 regates ante ${oppName}`, target: 3, contextTag: 'Partido Favorable', rewardXp: 52, rewardSp: 1 };
  } else {
    const template = MATCH_OBJECTIVE_TEMPLATES[index % MATCH_OBJECTIVE_TEMPLATES.length];
    obj = { ...template, contextTag: 'Liga', rewardXp: 45, rewardSp: 1 };
  }

  return { ...obj, resolved: false, completed: false };
}

export function ensureMatchObjective(fixture, index = 0, career = null) {
  if (!fixture) return null;
  if (!fixture.matchObjective || (career && !fixture.matchObjective.contextTag)) {
    fixture.matchObjective = createMatchObjective(index, career, fixture);
  }
  return fixture.matchObjective;
}

export function resolveMatchObjective(career, fixture, perf) {
  if (!career || !fixture || !perf) return null;
  const objective = ensureMatchObjective(fixture, Math.max(0, (fixture.week || 1) - 1), career);
  if (!objective || objective.resolved) return objective;

  const actual = objective.type === 'rating' ? perf.rating
    : objective.type === 'goals' ? perf.goals
      : objective.type === 'assists' ? perf.assists
        : objective.type === 'passes' ? perf.passes
          : objective.type === 'tackles' ? perf.tackles
            : objective.type === 'saves' ? perf.saves
              : objective.type === 'cleanSheet' ? (perf.cleanSheet ? 1 : 0)
                : perf.dribbles;
  objective.completed = actual >= objective.target;
  objective.resolved = true;

  if (objective.completed) {
    const player = career.player;
    player.skillPoints += objective.rewardSp;
    player.morale = clamp(player.morale + 4, 0, 100);
    const leveled = addPlayerXp(player, objective.rewardXp);
    perf.xpGain += objective.rewardXp;
    perf.leveled = perf.leveled || leveled;
    career.news.unshift({
      week: career.week,
      text: `Objetivo del partido cumplido: ${objective.label} (+${objective.rewardSp} punto de mejora, +${objective.rewardXp} XP).`,
    });
  }

  return objective;
}

// ---------------------------------------------------------------------------
// Academia / Mentoría de veteranos del club (bonus + trade-off real)
// ---------------------------------------------------------------------------

const MENTOR_PROFILES = {
  DEF: {
    specialty: 'Defensa y Marca',
    bonusAttrs: ['defensa', 'fuerza', 'fisico'],
    bonusMult: 1.24,
    penaltyLabel: 'Regate',
    penaltyAttrs: ['regate'],
    penaltyMult: 0.90,
  },
  ATT: {
    specialty: 'Definición y Área',
    bonusAttrs: ['tiro', 'control'],
    bonusMult: 1.24,
    penaltyLabel: 'Defensa',
    penaltyAttrs: ['defensa'],
    penaltyMult: 0.90,
  },
  MID: {
    specialty: 'Visión y Ritmo',
    bonusAttrs: ['pase', 'resistencia', 'control'],
    bonusMult: 1.24,
    penaltyLabel: 'Fuerza',
    penaltyAttrs: ['fuerza'],
    penaltyMult: 0.91,
  },
  GK: {
    specialty: 'Seguridad y Salidas',
    bonusAttrs: ['defensa', 'fuerza', 'control'],
    bonusMult: 1.25,
    penaltyLabel: 'Regate',
    penaltyAttrs: ['regate'],
    penaltyMult: 0.88,
  },
};

export function getAvailableMentors(career) {
  if (!career?.clubId) return [];
  const club = getTeam(career.clubId);
  const squad = club?.squad || [];
  const selfId = 'career_pro_user';
  const others = squad.filter((pl) => pl && pl.id !== selfId && !pl.isCareerPro);
  const veterans = others.filter((pl) => (pl.age || 25) >= 27);
  const pool = (veterans.length >= 2 ? veterans : others)
    .slice()
    .sort((a, b) => ((b.age || 25) - (a.age || 25)) || ((b.ovr || 70) - (a.ovr || 70)))
    .slice(0, 6);

  return pool.map((pl) => {
    const grp = getPositionGroup(pl.pos || 'CM');
    const prof = MENTOR_PROFILES[grp] || MENTOR_PROFILES.MID;
    return {
      playerId: pl.id || `${club.id}_${pl.number}_${pl.short}`,
      name: pl.name || pl.short || 'Veterano',
      short: pl.short || pl.name || 'Veterano',
      pos: pl.pos || 'CM',
      age: pl.age || 29,
      ovr: pl.ovr || 76,
      clubId: club.id,
      group: grp,
      specialty: prof.specialty,
      bonusAttrs: [...prof.bonusAttrs],
      bonusMult: prof.bonusMult,
      penaltyLabel: prof.penaltyLabel,
      penaltyAttrs: [...prof.penaltyAttrs],
      penaltyMult: prof.penaltyMult,
      summary: `+${Math.round((prof.bonusMult - 1) * 100)}% ${prof.specialty} · -${Math.round((1 - prof.penaltyMult) * 100)}% ${prof.penaltyLabel}`,
    };
  });
}

export function assignMentor(career, mentorId) {
  if (!career?.player) return { ok: false, msg: 'Carrera inválida.' };
  const list = getAvailableMentors(career);
  const chosen = list.find((m) => m.playerId === mentorId);
  if (!chosen) return { ok: false, msg: 'Mentor no disponible en este club.' };
  career.player.mentor = { ...chosen };
  career.player.morale = clamp((career.player.morale || 75) + 2, 0, 100);
  career.news.unshift({
    week: career.week,
    text: `Mentoría activa: ${chosen.name} (${chosen.pos}, ${chosen.age} años) te guía en ${chosen.specialty}.`,
  });
  return { ok: true, mentor: career.player.mentor, msg: `Mentor asignado: ${chosen.short} (${chosen.summary}).` };
}

export function clearMentor(career, reason = '') {
  if (!career?.player) return { ok: false };
  const prev = career.player.mentor;
  career.player.mentor = null;
  if (prev && reason) {
    career.news.unshift({ week: career.week, text: `Finalizó tu mentoría con ${prev.name} (${reason}).` });
  }
  return { ok: true, msg: prev ? `Mentoría con ${prev.short} finalizada.` : 'Sin mentor activo.' };
}

export function getMentorModifiers(player) {
  const m = player?.mentor;
  if (!m) return { hasMentor: false, xpMultForAttr: () => 1, sessionXpBonusPct: 0 };
  return {
    hasMentor: true,
    mentor: m,
    sessionXpBonusPct: 5,
    xpMultForAttr: (attrKey) => {
      if (Array.isArray(m.bonusAttrs) && m.bonusAttrs.includes(attrKey)) return m.bonusMult || 1.24;
      if (Array.isArray(m.penaltyAttrs) && m.penaltyAttrs.includes(attrKey)) return m.penaltyMult || 0.90;
      return 1;
    },
  };
}

/** Acumula progreso fraccional ponderado por rasgo de desarrollo y mentoría; sube +1 al cruzar 1.0. */
function applyWeightedAttrGrowth(player, baseWeights, scale = 1) {
  if (!player?.attrs) return [];
  if (!player.attrProgress || typeof player.attrProgress !== 'object') player.attrProgress = {};
  const trait = getDevTraitDef(player.devTrait, player.pos);
  const mentorMods = getMentorModifiers(player);
  const gained = [];

  for (const [k, raw] of Object.entries(baseWeights)) {
    if (!(k in player.attrs) || player.attrs[k] >= 99) continue;
    const traitMul = trait?.boostAttrs?.[k] || 1;
    const mentorMul = mentorMods.xpMultForAttr(k);
    const delta = Math.max(0, raw * scale * traitMul * mentorMul);
    const cur = (Number(player.attrProgress[k]) || 0) + delta;
    if (cur >= 1) {
      const steps = Math.min(2, Math.floor(cur));
      const room = 99 - player.attrs[k];
      const up = Math.min(steps, room);
      if (up > 0) {
        player.attrs[k] += up;
        gained.push(k);
      }
      player.attrProgress[k] = Math.round((cur - steps) * 100) / 100;
    } else {
      player.attrProgress[k] = Math.round(cur * 100) / 100;
    }
  }
  return gained;
}

// ---------------------------------------------------------------------------
// XP, entrenamientos y evaluación de partido
// ---------------------------------------------------------------------------

export function xpNeededForLevel(level) {
  return Math.round(200 + (Math.max(1, level) - 1) * 95 + Math.pow(Math.max(0, level - 1), 1.35) * 28);
}

/** Aplica el resultado (score 0..100) de un minijuego/drill dinámico de entrenamiento. */
export function applyTrainingResult(career, drillId, score = 75) {
  const p = career.player;
  const baseDrill = TRAINING_DRILLS.find((d) => d.id === drillId) || TRAINING_DRILLS[0];
  const drill = getDrillVariant(baseDrill, p);
  const s = clamp(Math.round(score), 0, 100);

  if (drill.id === 'recovery_session') {
    p.fitness = clamp(p.fitness + 28, 0, 100);
    p.morale = clamp(p.morale + 5, 0, 100);
    decayWeeklyLoad(p, true, career.week || 0);
    if (p.injuryWeeks > 0) {
      p.injuryWeeks = Math.max(0, p.injuryWeeks - 1);
      if (p.injuryWeeks === 0) p.injuryName = '';
    }
    return {
      drillName: drill.name,
      grade: 'RECUPERADO',
      xpGain: drill.xpBase,
      spGain: 0,
      attrGains: [],
      message: 'Energía +28%, carga semanal reducida y moral +5%.',
    };
  }

  const offPitchPct = getOffPitchBonuses(career).xpBonusPct || 0;
  const mentorMods = getMentorModifiers(p);
  const hasMentorMatch = mentorMods.hasMentor && drill.attrs.some((a) => (p.mentor?.bonusAttrs || []).includes(a));
  const xpBonusPct = offPitchPct + (hasMentorMatch ? 8 : mentorMods.sessionXpBonusPct);

  const grade = s >= 85 ? 'ORO' : s >= 60 ? 'PLATA' : 'BRONCE';
  const mult = grade === 'ORO' ? 1.35 : grade === 'PLATA' ? 1.0 : 0.72;
  const xpGain = Math.round(drill.xpRewardBase * mult * (1 + xpBonusPct / 100));
  const spGain = grade === 'ORO' ? drill.spReward + 1 + drill.bonusSp : grade === 'PLATA' ? drill.spReward + (drill.tier >= 4 ? 1 : 0) : 0;

  p.fitness = clamp(p.fitness - drill.fatigueCost, 15, 100);
  const ls = ensureLoadState(p);
  if (ls) ls.weeklyLoad = clamp(ls.weeklyLoad + Math.round(drill.fatigueCost * 0.8), 0, 100);
  p.morale = clamp(p.morale + (grade === 'ORO' ? 4 : grade === 'PLATA' ? 2 : -1), 10, 100);
  p.skillPoints += spGain;

  const baseWeights = {};
  const perAttr = grade === 'ORO' ? 0.56 : grade === 'PLATA' ? 0.34 : 0.16;
  for (const k of drill.attrs) baseWeights[k] = perAttr;
  const attrGains = applyWeightedAttrGrowth(p, baseWeights, 1 + (drill.tier - 1) * 0.12);

  const leveled = addPlayerXp(p, xpGain);
  p.ovr = computePlayerOvr(p.attrs, p.pos);
  p.marketValue = calcMarketValue(p.ovr, p.age, p.form, career.season || 1);

  return {
    drillName: drill.name,
    tierLabel: drill.tierLabel,
    grade,
    score: s,
    xpGain,
    spGain: spGain + (leveled ? 2 : 0),
    leveled,
    attrGains,
    message: grade === 'ORO' ? `¡Sesión ${drill.tierLabel} impecable! Gran salto de forma.` : grade === 'PLATA' ? 'Buen entrenamiento, progreso constante.' : 'Sesión completada. Intenta mejorar tu precisión.',
  };
}

export function addPlayerXp(player, amount) {
  player.xp += Math.max(0, Math.round(amount));
  let leveledUp = false;
  while (player.xp >= player.xpNeed) {
    player.xp -= player.xpNeed;
    player.level += 1;
    player.xpNeed = xpNeededForLevel(player.level);
    player.skillPoints += 2;
    leveledUp = true;
  }
  return leveledUp;
}

/** Invierte 1 punto de mejora en un atributo concreto. */
export function spendSkillPoint(player, attrKey) {
  if (!player || player.skillPoints <= 0) return false;
  if (!(attrKey in player.attrs) || player.attrs[attrKey] >= 99) return false;
  player.attrs[attrKey] += 1;
  player.skillPoints -= 1;
  player.ovr = computePlayerOvr(player.attrs, player.pos);
  player.marketValue = calcMarketValue(player.ovr, player.age, player.form);
  return true;
}

/** Evalúa el rendimiento de un partido (real 3D o simulado) y actualiza XP, atributos por rasgo/mentor, carga y lesiones. */
export function evaluateMatchPerformance(career, perf) {
  const p = career.player;
  const goals = Math.max(0, perf.goals || 0);
  const assists = Math.max(0, perf.assists || 0);
  const passes = Math.max(0, perf.passes || 0);
  const dribbles = Math.max(0, perf.dribbles || 0);
  const tackles = Math.max(0, perf.tackles || 0);
  const shots = Math.max(0, perf.shots || 0);
  const yellowCards = Math.max(0, perf.yellowCards || 0);
  const redCards = Math.max(0, perf.redCards || 0);
  const cleanSheet = !!perf.cleanSheet;
  const saves = Math.max(0, Math.round(perf.saves || 0));
  const isDef = ['CB', 'LB', 'RB', 'CDM'].includes(p.pos);
  const isGK = p.pos === 'GK';
  const result = perf.result || 'draw'; // 'win' | 'draw' | 'loss'

  const rawRating = 6.0
    + (result === 'win' ? 0.55 : result === 'draw' ? 0.15 : -0.3)
    + goals * 0.95
    + assists * 0.65
    + Math.min(1.1, passes * 0.04)
    + Math.min(0.95, dribbles * 0.14)
    + Math.min(0.65, tackles * (isDef ? 0.18 : 0.1))
    + (isGK ? Math.min(2.2, saves * 0.34) : 0)
    + (cleanSheet && (isDef || isGK) ? (isGK ? 0.85 : 0.55) : cleanSheet ? 0.15 : 0)
    - yellowCards * 0.25
    - redCards * 1.15
    + (Math.random() - 0.5) * 0.3;
  const rating = Math.round(clamp(rawRating, 4.2, 10.0) * 10) / 10;

  const xpBonusPct = (getOffPitchBonuses(career).xpBonusPct || 0) + getMentorModifiers(p).sessionXpBonusPct;
  const baseXp = 55
    + (result === 'win' ? 40 : result === 'draw' ? 18 : 8)
    + goals * 65
    + assists * 45
    + passes * 3
    + dribbles * 14
    + tackles * 10
    + (isGK ? saves * 22 : 0)
    + (cleanSheet && (isDef || isGK) ? 35 : 0)
    + Math.max(0, (rating - 6.0) * 28);
  const xpGain = Math.round(baseXp * (1 + xpBonusPct / 100));

  // Actualizar estadísticas acumuladas
  const st = p.seasonStats;
  st.apps += 1;
  st.goals += goals;
  st.assists += assists;
  st.passes += passes;
  st.dribbles += dribbles;
  st.tackles = (st.tackles || 0) + tackles;
  st.shots = (st.shots || 0) + shots;
  st.yellowCards = (st.yellowCards || 0) + yellowCards;
  st.redCards = (st.redCards || 0) + redCards;
  st.cleanSheets = (st.cleanSheets || 0) + (cleanSheet ? 1 : 0);
  st.saves = (st.saves || 0) + saves;
  st.ratingSum += rating;
  st.avgRating = Math.round((st.ratingSum / st.apps) * 100) / 100;

  p.careerStats.apps += 1;
  p.careerStats.goals += goals;
  p.careerStats.assists += assists;
  p.careerStats.yellowCards = (p.careerStats.yellowCards || 0) + yellowCards;
  p.careerStats.redCards = (p.careerStats.redCards || 0) + redCards;
  p.careerStats.cleanSheets = (p.careerStats.cleanSheets || 0) + (cleanSheet ? 1 : 0);
  p.careerStats.saves = (p.careerStats.saves || 0) + saves;
  p.careerStats.bestRating = Math.max(p.careerStats.bestRating, rating);

  // Forma física, moral y riesgo de lesión ligado a carga real + equipamiento protector
  const offBonGear = getOffPitchBonuses(career);
  const baseFatigue = perf.simulated ? 10 : 14;
  const fatigueHit = Math.max(5, Math.round(baseFatigue * (offBonGear.fatigueMult ?? 1)));
  p.fitness = clamp(p.fitness - fatigueHit, 12, 100);
  p.form = Math.round(clamp(p.form * 0.72 + rating * 10 * 0.28, 35, 99));
  p.morale = clamp(p.morale + (result === 'win' ? 4 : result === 'loss' ? -4 : 1) + (rating >= 7.8 ? 4 : 0) - (redCards ? 5 : 0), 15, 100);

  const loadReport = computeInjuryRisk(career, perf);
  const effectiveInjProb = clamp(loadReport.probability * (offBonGear.injuryRiskMult ?? 1), 0.005, 0.95);
  let injury = null;
  if (Math.random() < effectiveInjProb) {
    const picked = pickPositionInjury(p.pos, loadReport.tacklesReceived, loadReport.highIntensityMins);
    p.injuryName = picked.name;
    p.injuryWeeks = picked.weeks;
    injury = { name: picked.name, weeks: picked.weeks, risk: Math.round(effectiveInjProb * 100), group: picked.group };
  }

  // Desarrollo orgánico guiado por rasgo de desarrollo (devTrait) y mentoría
  const trait = getDevTraitDef(p.devTrait, p.pos);
  const perfScale = clamp((rating - 5.2) / 3.2, 0.25, 1.65);
  const matchWeights = {
    tiro: goals * 0.22 + shots * 0.03,
    pase: assists * 0.18 + Math.min(0.24, passes * 0.008),
    regate: Math.min(0.26, dribbles * 0.06),
    defensa: Math.min(0.28, tackles * (isDef ? 0.09 : 0.04)) + (cleanSheet && (isDef || isGK) ? 0.14 : 0),
    control: 0.08 + Math.min(0.14, passes * 0.004),
    resistencia: (loadReport.highIntensityMins / 90) * 0.14,
    ritmo: (loadReport.highIntensityMins / 120) * 0.08,
    aceleracion: Math.min(0.12, dribbles * 0.025),
    fuerza: Math.min(0.12, loadReport.tacklesReceived * 0.025),
    fisico: 0.06 + (isDef ? 0.06 : 0),
  };
  // Pequeño sesgo continuo del rasgo de desarrollo aunque no haya pico en el último partido
  for (const k of Object.keys(trait?.boostAttrs || {})) {
    matchWeights[k] = (matchWeights[k] || 0) + 0.09;
  }
  const autoUp = applyWeightedAttrGrowth(p, matchWeights, perfScale * 0.72);

  const leveled = addPlayerXp(p, xpGain);
  p.ovr = computePlayerOvr(p.attrs, p.pos);
  const oldVal = p.marketValue;
  p.marketValue = calcMarketValue(p.ovr, p.age, p.form, career.season || 1);
  const valDelta = Math.round((p.marketValue - oldVal) * 100) / 100;

  updateSeasonObjectives(career);

  return {
    rating, goals, assists, passes, dribbles, tackles, shots,
    yellowCards, redCards, cleanSheet, saves,
    xpGain, leveled, autoUp, valDelta, injury,
    loadReport,
  };
}

export function generateSeasonObjectives(player) {
  const isAtt = ['ST', 'LW', 'RW', 'CAM'].includes(player.pos);
  return [
    { id: 'apps', label: 'Disputar 12 partidos oficiales', target: 12, progress: 0, rewardSp: 2, done: false },
    isAtt
      ? { id: 'goals', label: 'Marcar 8 goles en la temporada', target: 8, progress: 0, rewardSp: 3, done: false }
      : { id: 'passes', label: 'Completar 140 pases clave', target: 140, progress: 0, rewardSp: 3, done: false },
    { id: 'assists', label: 'Repartir 5 asistencias', target: 5, progress: 0, rewardSp: 2, done: false },
    { id: 'rating', label: 'Mantener calificación media ≥ 7.2', target: 7.2, progress: 0, rewardSp: 3, done: false, isAvg: true },
  ];
}

export function updateSeasonObjectives(career) {
  const p = career.player;
  const st = p.seasonStats;
  for (const obj of (career.objectives || [])) {
    if (obj.done) continue;
    if (obj.id === 'apps') obj.progress = st.apps;
    else if (obj.id === 'goals') obj.progress = st.goals;
    else if (obj.id === 'assists') obj.progress = st.assists;
    else if (obj.id === 'passes') obj.progress = st.passes;
    else if (obj.id === 'rating') obj.progress = st.avgRating;

    if (obj.isAvg ? (st.apps >= 3 && obj.progress >= obj.target) : obj.progress >= obj.target) {
      obj.done = true;
      p.skillPoints += obj.rewardSp;
      p.morale = clamp(p.morale + 8, 0, 100);
      career.news.unshift({
        week: career.week,
        text: `Objetivo cumplido: ${obj.label} (+${obj.rewardSp} pts de mejora).`,
      });
    }
  }
}
