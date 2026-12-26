// Sistema de objetivos de carrera a largo plazo definidos por el jugador.
// Persiste dentro de career.longTermGoals con seguimiento automático y recompensas narrativas.

import { clamp } from '../core/MathUtils.js';
import { ensureNarrativeState } from './NarrativeSystem.js';
import { ensureEcosystemState } from './LeagueEcosystem.js';

export const GOAL_TEMPLATES = [
  { type: 'country_top_scorer', label: 'Máximo goleador histórico de mi país', defaultTarget: 35, unit: 'goles', rewardSp: 4, rewardFame: 18 },
  { type: 'career_goals', label: 'Alcanzar cuota de goles oficiales', defaultTarget: 50, unit: 'goles', rewardSp: 3, rewardFame: 14 },
  { type: 'career_assists', label: 'Convertirme en gran asistidor histórico', defaultTarget: 30, unit: 'asistencias', rewardSp: 3, rewardFame: 12 },
  { type: 'career_apps', label: 'Superar 100 partidos oficiales', defaultTarget: 100, unit: 'partidos', rewardSp: 3, rewardFame: 15 },
  { type: 'ovr_target', label: 'Llegar a la élite mundial (Media)', defaultTarget: 88, unit: 'OVR', rewardSp: 4, rewardFame: 20 },
  { type: 'trophies', label: 'Conquistar títulos colectivos', defaultTarget: 3, unit: 'títulos', rewardSp: 4, rewardFame: 22 },
  { type: 'golden_boot', label: 'Ganar la Bota de Oro', defaultTarget: 1, unit: 'premio', rewardSp: 3, rewardFame: 16 },
];

export function ensureLongTermGoals(career) {
  if (!career) return [];
  if (!Array.isArray(career.longTermGoals)) {
    const nat = career.player?.nationality || 'tu país';
    career.longTermGoals = [
      {
        id: 'ltg_default_scorer',
        type: 'country_top_scorer',
        label: `Ser el máximo goleador histórico de ${nat}`,
        target: 35,
        progress: 0,
        unit: 'goles',
        rewardSp: 4,
        rewardFame: 18,
        done: false,
        completedSeason: null,
        custom: false,
      },
      {
        id: 'ltg_default_ovr',
        type: 'ovr_target',
        label: 'Alcanzar 88 de Media y la élite mundial',
        target: 88,
        progress: career.player?.ovr || 65,
        unit: 'OVR',
        rewardSp: 4,
        rewardFame: 20,
        done: false,
        completedSeason: null,
        custom: false,
      },
    ];
  }
  return career.longTermGoals;
}

export function addCustomCareerGoal(career, type, target, customLabel = '') {
  const goals = ensureLongTermGoals(career);
  if (goals.length >= 6) {
    return { ok: false, msg: 'Puedes seguir hasta 6 objetivos a largo plazo simultáneamente.' };
  }
  const tpl = GOAL_TEMPLATES.find((t) => t.type === type) || GOAL_TEMPLATES[1];
  const cleanTarget = clamp(Math.round(Number(target) || tpl.defaultTarget), 1, 500);
  const label = String(customLabel || '').trim().slice(0, 72) || `${tpl.label} (${cleanTarget} ${tpl.unit})`;
  const goal = {
    id: `ltg_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    type: tpl.type,
    label,
    target: cleanTarget,
    progress: 0,
    unit: tpl.unit,
    rewardSp: tpl.rewardSp,
    rewardFame: tpl.rewardFame,
    done: false,
    completedSeason: null,
    custom: true,
  };
  goals.push(goal);
  updateLongTermGoals(career);
  career.news.unshift({ week: career.week, text: `Nuevo objetivo de carrera: "${label}".` });
  return { ok: true, msg: `Objetivo agregado: ${label}`, goal };
}

export function removeCareerGoal(career, goalId) {
  const goals = ensureLongTermGoals(career);
  const idx = goals.findIndex((g) => g.id === goalId);
  if (idx < 0) return { ok: false, msg: 'Objetivo no encontrado.' };
  goals.splice(idx, 1);
  return { ok: true, msg: 'Objetivo eliminado.' };
}

function measureGoalProgress(career, goal) {
  const p = career?.player || {};
  const cs = p.careerStats || {};
  const ntGoals = career?.nationalTeam?.goals || 0;
  const nar = ensureNarrativeState(career);
  const eco = ensureEcosystemState(career);
  switch (goal.type) {
    case 'country_top_scorer': return ntGoals + Math.floor((cs.goals || 0) * 0.5);
    case 'career_goals': return cs.goals || 0;
    case 'career_assists': return cs.assists || 0;
    case 'career_apps': return cs.apps || 0;
    case 'ovr_target': return p.ovr || 0;
    case 'trophies': return Math.max(nar?.trophies?.length || 0, eco?.records?.titles || 0);
    case 'golden_boot': return eco?.records?.goldenBoots || 0;
    default: return goal.progress || 0;
  }
}

export function updateLongTermGoals(career) {
  const goals = ensureLongTermGoals(career);
  const nar = ensureNarrativeState(career);
  const unlocked = [];
  for (const g of goals) {
    g.progress = measureGoalProgress(career, g);
    if (!g.done && g.progress >= g.target) {
      g.done = true;
      g.completedSeason = career.season || 1;
      career.player.skillPoints = (career.player.skillPoints || 0) + (g.rewardSp || 3);
      nar.meters.fame = clamp((nar.meters.fame ?? 30) + (g.rewardFame || 15), 0, 100);
      nar.meters.fanSupport = clamp((nar.meters.fanSupport ?? 50) + 10, 0, 100);
      career.player.morale = clamp((career.player.morale ?? 70) + 12, 0, 100);
      nar.journal.unshift({
        week: career.week,
        season: career.season,
        title: 'Objetivo de Carrera Cumplido',
        tone: 'Histórico',
        choice: g.label,
      });
      if (nar.journal.length > 24) nar.journal.length = 24;
      career.news.unshift({
        week: career.week,
        text: `🏆 ¡OBJETIVO HISTÓRICO CUMPLIDO! "${g.label}" (+${g.rewardSp || 3} pts mejora, +${g.rewardFame || 15} Fama).`,
      });
      unlocked.push(g);
    }
  }
  return unlocked;
}
