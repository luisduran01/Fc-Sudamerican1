// Módulo ProgressionSystem: entrenamientos (drills/minijuegos), XP, subida de
// atributos, calificación de partido, lesiones/fatiga, moral y objetivos de temporada.

import { clamp } from '../core/MathUtils.js';
import { computePlayerOvr, calcMarketValue } from './PlayerCreator.js';
import { getOffPitchBonuses } from './OffPitchSystem.js';

export const TRAINING_DRILLS = [
  {
    id: 'shooting_drill',
    name: 'Definición al Ángulo',
    category: 'Tiro',
    attrs: ['tiro', 'control'],
    xpBase: 95,
    spReward: 1,
    fatigueCost: 9,
    desc: 'Haz clic rápido en la diana dorada de la portería (6 rondas).',
  },
  {
    id: 'dribble_drill',
    name: 'Slalom de Regate',
    category: 'Regate',
    attrs: ['regate', 'aceleracion'],
    xpBase: 90,
    spReward: 1,
    fatigueCost: 8,
    desc: 'Esquiva los conos eligiendo el carril libre en cada quiebre (6 conos).',
  },
  {
    id: 'passing_drill',
    name: 'Rondo de Precisión',
    category: 'Pase',
    attrs: ['pase', 'control'],
    xpBase: 85,
    spReward: 1,
    fatigueCost: 7,
    desc: 'Pasa al primer toque al compañero libre en el rondo (6 pases).',
  },
  {
    id: 'fitness_drill',
    name: 'Sprint y Recuperación',
    category: 'Físico',
    attrs: ['ritmo', 'resistencia', 'fuerza'],
    xpBase: 88,
    spReward: 1,
    fatigueCost: 11,
    desc: 'Marca el ritmo dentro de la zona verde durante 3 series atléticas.',
  },
  {
    id: 'recovery_session',
    name: 'Sesión de Fisioterapia',
    category: 'Descanso',
    attrs: [],
    xpBase: 25,
    spReward: 0,
    fatigueCost: -28,
    desc: 'Recupera energía, eleva tu moral y reduce el tiempo de lesión.',
  },
];

const MATCH_OBJECTIVE_TEMPLATES = [
  { type: 'rating', label: 'Alcanza una nota de 7.5', target: 7.5 },
  { type: 'goals', label: 'Marca al menos 1 gol', target: 1 },
  { type: 'passes', label: 'Completa 20 pases', target: 20 },
  { type: 'assists', label: 'Da al menos 1 asistencia', target: 1 },
  { type: 'dribbles', label: 'Completa 2 regates', target: 2 },
];

export function createMatchObjective(index = 0) {
  const template = MATCH_OBJECTIVE_TEMPLATES[Math.abs(Math.trunc(index)) % MATCH_OBJECTIVE_TEMPLATES.length];
  return { ...template, rewardXp: 45, rewardSp: 1, resolved: false, completed: false };
}

export function ensureMatchObjective(fixture, index = 0) {
  if (!fixture.matchObjective) fixture.matchObjective = createMatchObjective(index);
  return fixture.matchObjective;
}

export function resolveMatchObjective(career, fixture, perf) {
  if (!career || !fixture || !perf) return null;
  const objective = ensureMatchObjective(fixture, Math.max(0, (fixture.week || 1) - 1));
  if (objective.resolved) return objective;

  const actual = objective.type === 'rating' ? perf.rating
    : objective.type === 'goals' ? perf.goals
      : objective.type === 'assists' ? perf.assists
        : objective.type === 'passes' ? perf.passes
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

export function xpNeededForLevel(level) {
  return Math.round(200 + (Math.max(1, level) - 1) * 95 + Math.pow(Math.max(0, level - 1), 1.35) * 28);
}

/** Aplica el resultado (score 0..100) de un minijuego/drill de entrenamiento. */
export function applyTrainingResult(career, drillId, score = 75) {
  const p = career.player;
  const drill = TRAINING_DRILLS.find((d) => d.id === drillId) || TRAINING_DRILLS[0];
  const s = clamp(Math.round(score), 0, 100);

  if (drill.id === 'recovery_session') {
    p.fitness = clamp(p.fitness + 28, 0, 100);
    p.morale = clamp(p.morale + 5, 0, 100);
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
      message: 'Energía +28% y moral +5%.',
    };
  }

  const xpBonusPct = getOffPitchBonuses(career).xpBonusPct || 0;
  const grade = s >= 85 ? 'ORO' : s >= 60 ? 'PLATA' : 'BRONCE';
  const mult = grade === 'ORO' ? 1.35 : grade === 'PLATA' ? 1.0 : 0.72;
  const xpGain = Math.round(drill.xpBase * mult * (1 + xpBonusPct / 100));
  const spGain = grade === 'ORO' ? drill.spReward + 1 : grade === 'PLATA' ? drill.spReward : 0;

  p.fitness = clamp(p.fitness - drill.fatigueCost, 15, 100);
  p.morale = clamp(p.morale + (grade === 'ORO' ? 4 : grade === 'PLATA' ? 2 : -1), 10, 100);
  p.skillPoints += spGain;

  const attrGains = [];
  if (grade === 'ORO' || (grade === 'PLATA' && Math.random() < 0.65)) {
    const key = drill.attrs[Math.floor(Math.random() * drill.attrs.length)];
    if (key && p.attrs[key] < 98) {
      p.attrs[key] += 1;
      attrGains.push(key);
    }
  }

  const leveled = addPlayerXp(p, xpGain);
  p.ovr = computePlayerOvr(p.attrs, p.pos);
  p.marketValue = calcMarketValue(p.ovr, p.age, p.form);

  return {
    drillName: drill.name,
    grade,
    score: s,
    xpGain,
    spGain: spGain + (leveled ? 2 : 0),
    leveled,
    attrGains,
    message: grade === 'ORO' ? '¡Sesión impecable! Gran salto de forma.' : grade === 'PLATA' ? 'Buen entrenamiento, progreso constante.' : 'Sesión completada. Intenta mejorar tu precisión.',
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

/** Evalúa el rendimiento de un partido (real 3D o simulado) y actualiza XP, atributos, fatiga y valor. */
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

  const xpBonusPct = getOffPitchBonuses(career).xpBonusPct || 0;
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

  // Forma física, moral y riesgo de lesión
  const fatigueHit = perf.simulated ? 10 : 14;
  p.fitness = clamp(p.fitness - fatigueHit, 12, 100);
  p.form = Math.round(clamp(p.form * 0.72 + rating * 10 * 0.28, 35, 99));
  p.morale = clamp(p.morale + (result === 'win' ? 4 : result === 'loss' ? -4 : 1) + (rating >= 7.8 ? 4 : 0) - (redCards ? 5 : 0), 15, 100);

  let injury = null;
  const ageRisk = (p.age || 19) >= 32 ? 0.08 : 0;
  if (p.fitness < 38 && Math.random() < (0.24 + ageRisk)) {
    const types = [
      ['Sobrecarga muscular', 1],
      ['Esguince de tobillo', 2],
      ['Distensión de isquiotibiales', 3],
    ];
    const [name, weeks] = types[Math.floor(Math.random() * types.length)];
    p.injuryName = name;
    p.injuryWeeks = weeks;
    injury = { name, weeks };
  }

  // Subida orgánica de un atributo si tuvo gran partido
  const autoUp = [];
  if (rating >= 8.2 && Math.random() < 0.65) {
    const focus = goals >= 1 ? 'tiro' : assists >= 1 ? 'pase' : tackles >= 3 && isDef ? 'defensa' : dribbles >= 3 ? 'regate' : 'control';
    if (p.attrs[focus] < 99) {
      p.attrs[focus] += 1;
      autoUp.push(focus);
    }
  }

  const leveled = addPlayerXp(p, xpGain);
  p.ovr = computePlayerOvr(p.attrs, p.pos);
  const oldVal = p.marketValue;
  p.marketValue = calcMarketValue(p.ovr, p.age, p.form);
  const valDelta = Math.round((p.marketValue - oldVal) * 100) / 100;

  updateSeasonObjectives(career);

  return {
    rating, goals, assists, passes, dribbles, tackles, shots,
    yellowCards, redCards, cleanSheet, saves,
    xpGain, leveled, autoUp, valDelta, injury,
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
