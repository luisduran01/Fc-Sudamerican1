// Módulo ProgressionSystem: entrenamientos (drills/minijuegos), XP, subida de
// atributos, calificación de partido, lesiones/fatiga, moral y objetivos de temporada.

import { clamp } from '../core/MathUtils.js';
import { computePlayerOvr, calcMarketValue } from './PlayerCreator.js';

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

const SUB_OBJECTIVE_TEMPLATES = [
  { type: 'goal_or_assist', label: 'Marca o asiste', target: 1, rewardXp: 65, rewardSp: 1 },
  { type: 'goal', label: 'Marca un gol decisivo', target: 1, rewardXp: 75, rewardSp: 1 },
  { type: 'assist', label: 'Da una asistencia', target: 1, rewardXp: 65, rewardSp: 1 },
];

export function createSubstituteObjective(entryMinute = 65, seed = 0) {
  const min = [60, 65, 70].includes(Number(entryMinute)) ? Number(entryMinute) : 65;
  const tpl = SUB_OBJECTIVE_TEMPLATES[Math.abs(Math.trunc(seed)) % SUB_OBJECTIVE_TEMPLATES.length];
  return {
    type: tpl.type,
    label: `Entra al ${min}': ${tpl.label}`,
    target: tpl.target,
    rewardXp: tpl.rewardXp,
    rewardSp: tpl.rewardSp,
    isSubstitute: true,
    entryMinute: min,
    resolved: false,
    completed: false,
  };
}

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
    : objective.type === 'goals' || objective.type === 'goal' ? perf.goals
      : objective.type === 'assists' || objective.type === 'assist' ? perf.assists
        : objective.type === 'goal_or_assist' ? (perf.goals || 0) + (perf.assists || 0)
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

export const KEY_ATTRS = new Set(['ritmo', 'tiro', 'aceleracion', 'regate', 'pase']);

/** Costo progresivo en puntos de mejora según nivel actual y si es atributo clave. */
export function getAttrUpgradeCost(currentVal, attrKey = '') {
  const v = Math.round(currentVal || 60);
  const isKey = KEY_ATTRS.has(attrKey);
  if (v >= 92) return isKey ? 4 : 3;
  if (v >= 86) return isKey ? 3 : 2;
  if (v >= 80) return isKey ? 2 : 2;
  if (v >= 74 && isKey) return 2;
  return 1;
}

/** Calcula el techo real de crecimiento del jugador (respeta potencial oculto si existe). */
export function getEffectiveAttrCap(player, attrKey = '') {
  const pot = player?.potentialTrue ?? player?.potential ?? 95;
  const isKey = KEY_ATTRS.has(attrKey);
  return clamp(Math.round(pot + (isKey ? 2 : 0)), 70, 99);
}

export function xpNeededForLevel(level) {
  const lv = Math.max(1, level);
  return Math.round(220 + (lv - 1) * 115 + Math.pow(lv - 1, 1.48) * 36);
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

  const grade = s >= 85 ? 'ORO' : s >= 60 ? 'PLATA' : 'BRONCE';
  const mult = grade === 'ORO' ? 1.35 : grade === 'PLATA' ? 1.0 : 0.72;
  const xpGain = Math.round(drill.xpBase * mult);
  const spGain = grade === 'ORO' ? drill.spReward + 1 : grade === 'PLATA' ? drill.spReward : 0;

  p.fitness = clamp(p.fitness - drill.fatigueCost, 15, 100);
  p.morale = clamp(p.morale + (grade === 'ORO' ? 4 : grade === 'PLATA' ? 2 : -1), 10, 100);
  p.skillPoints += spGain;

  const attrGains = [];
  if (grade === 'ORO' || (grade === 'PLATA' && Math.random() < 0.65)) {
    const key = drill.attrs[Math.floor(Math.random() * drill.attrs.length)];
    const cap = getEffectiveAttrCap(p, key);
    if (key && p.attrs[key] < cap) {
      p.attrs[key] += 1;
      attrGains.push(key);
    }
  }
  // El entrenamiento constante ayuda a revelar el potencial oculto del futbolista
  if (typeof p.scoutProgress === 'number') {
    p.scoutProgress = Math.min(100, p.scoutProgress + (grade === 'ORO' ? 14 : grade === 'PLATA' ? 9 : 4));
    if (p.scoutProgress >= 100) p.potentialRevealed = true;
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

/** Invierte puntos de mejora en un atributo (costo progresivo en niveles altos y atributos clave). */
export function spendSkillPoint(player, attrKey) {
  if (!player || !(attrKey in player.attrs)) return false;
  const cur = player.attrs[attrKey];
  const cap = getEffectiveAttrCap(player, attrKey);
  if (cur >= cap) return false;
  const cost = getAttrUpgradeCost(cur, attrKey);
  if (player.skillPoints < cost) return false;
  player.attrs[attrKey] += 1;
  player.skillPoints -= cost;
  player.ovr = computePlayerOvr(player.attrs, player.pos);
  player.marketValue = calcMarketValue(player.ovr, player.age, player.form);
  return true;
}

/** Evalúa el rendimiento de un partido (real 3D o simulado) y actualiza XP, atributos, fatiga y valor. */
export function evaluateMatchPerformance(career, perf) {
  const p = career.player;
  const goals = Math.max(0, Math.round(perf.goals || 0));
  const assists = Math.max(0, Math.round(perf.assists || 0));
  const passes = Math.max(0, Math.round(perf.passes || 0));
  const passAttempts = Math.max(passes, Math.round(perf.passAttempts ?? passes));
  const dribbles = Math.max(0, Math.round(perf.dribbles || 0));
  const shots = Math.max(0, Math.round(perf.shots || 0));
  const tackles = Math.max(0, Math.round(perf.tackles || 0));
  const saves = Math.max(0, Math.round(perf.saves || 0));
  const turnovers = Math.max(0, Math.round(perf.turnovers || 0));
  const yellows = Math.max(0, Math.round(perf.yellows || 0));
  const reds = Math.max(0, Math.round(perf.reds || 0));
  const cleanSheet = !!perf.cleanSheet;
  const motm = !!perf.motm;
  const minutes = Math.max(0, Math.round(perf.minutes ?? (perf.simulated ? 90 : 0)));
  const result = perf.result || 'draw'; // 'win' | 'draw' | 'loss'

  let rating;
  if (typeof perf.rating === 'number' && Number.isFinite(perf.rating) && !perf.simulated) {
    rating = Math.round(clamp(perf.rating, 3.0, 10.0) * 10) / 10;
  } else {
    const rawRating = 6.0
      + (result === 'win' ? 0.55 : result === 'draw' ? 0.15 : -0.3)
      + goals * 0.95
      + assists * 0.65
      + Math.min(1.1, passes * 0.04)
      + Math.min(0.95, dribbles * 0.14)
      + Math.min(0.45, tackles * 0.12)
      + Math.min(0.8, saves * 0.22)
      + (cleanSheet && ['GK', 'CB', 'LB', 'RB'].includes(p.pos) ? 0.35 : 0)
      - Math.min(0.7, turnovers * 0.08)
      - yellows * 0.2
      - reds * 0.9
      + (Math.random() - 0.5) * 0.3;
    rating = Math.round(clamp(rawRating, 4.2, 10.0) * 10) / 10;
  }

  const xpGain = Math.max(20, Math.round(
    55
    + (result === 'win' ? 40 : result === 'draw' ? 18 : 8)
    + goals * 65
    + assists * 45
    + passes * 3
    + dribbles * 14
    + tackles * 16
    + saves * 22
    + (cleanSheet && ['GK', 'CB', 'LB', 'RB'].includes(p.pos) ? 28 : 0)
    + (motm ? 45 : 0)
    + Math.max(0, (rating - 6.0) * 28)
    - reds * 35,
  ));

  // Actualizar estadísticas acumuladas (compatibles con guardados antiguos)
  const st = p.seasonStats;
  st.apps = (st.apps || 0) + 1;
  st.goals = (st.goals || 0) + goals;
  st.assists = (st.assists || 0) + assists;
  st.passes = (st.passes || 0) + passes;
  st.passAttempts = (st.passAttempts || 0) + passAttempts;
  st.dribbles = (st.dribbles || 0) + dribbles;
  st.shots = (st.shots || 0) + shots;
  st.tackles = (st.tackles || 0) + tackles;
  st.saves = (st.saves || 0) + saves;
  st.turnovers = (st.turnovers || 0) + turnovers;
  st.yellows = (st.yellows || 0) + yellows;
  st.reds = (st.reds || 0) + reds;
  if (cleanSheet) st.cleanSheets = (st.cleanSheets || 0) + 1;
  if (motm) st.motm = (st.motm || 0) + 1;
  st.minutes = (st.minutes || 0) + minutes;
  st.ratingSum = (st.ratingSum || 0) + rating;
  st.avgRating = Math.round((st.ratingSum / st.apps) * 100) / 100;

  const cs = p.careerStats;
  cs.apps = (cs.apps || 0) + 1;
  cs.goals = (cs.goals || 0) + goals;
  cs.assists = (cs.assists || 0) + assists;
  cs.shots = (cs.shots || 0) + shots;
  cs.tackles = (cs.tackles || 0) + tackles;
  cs.saves = (cs.saves || 0) + saves;
  cs.turnovers = (cs.turnovers || 0) + turnovers;
  cs.yellows = (cs.yellows || 0) + yellows;
  cs.reds = (cs.reds || 0) + reds;
  if (cleanSheet) cs.cleanSheets = (cs.cleanSheets || 0) + 1;
  if (motm) cs.motm = (cs.motm || 0) + 1;
  cs.minutes = (cs.minutes || 0) + minutes;
  cs.bestRating = Math.max(cs.bestRating || 0, rating);

  // Forma física, moral y riesgo de lesión
  const fatigueHit = perf.simulated ? 10 : (minutes >= 60 ? 14 : Math.max(6, Math.round(minutes * 0.2)));
  p.fitness = clamp(p.fitness - fatigueHit, 12, 100);
  p.form = Math.round(clamp(p.form * 0.72 + rating * 10 * 0.28, 35, 99));
  const moraleDelta = (result === 'win' ? 4 : result === 'loss' ? -4 : 1)
    + (rating >= 7.8 ? 4 : rating < 5.2 ? -4 : 0)
    + (motm ? 3 : 0)
    - reds * 6;
  p.morale = clamp(p.morale + moraleDelta, 15, 100);

  let injury = null;
  if (p.fitness < 38 && Math.random() < 0.24) {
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

  // Subida orgánica de un atributo si tuvo gran partido (respeta el techo de potencial)
  const autoUp = [];
  if (rating >= 8.2 && Math.random() < 0.65) {
    const focus = goals >= 1 ? 'tiro'
      : assists >= 1 ? 'pase'
        : tackles >= 3 ? 'defensa'
          : dribbles >= 3 ? 'regate'
            : 'control';
    const cap = getEffectiveAttrCap(p, focus);
    if (p.attrs[focus] !== undefined && p.attrs[focus] < cap) {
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
    rating, goals, assists, passes, passAttempts, dribbles,
    shots, tackles, saves, turnovers, yellows, reds, cleanSheet, motm, minutes,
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
