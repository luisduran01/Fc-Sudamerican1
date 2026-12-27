// Módulo CareerLoop: orquestador del ciclo semanal 100% interactivo del Modo Carrera de Jugador.
// Determina la próxima parada obligatoria/sugerida al pulsar "Avanzar Semana" y consolida
// resultados de partidos interactivos (momentos clave / simulación en vivo) en el guardado.

import {
  getNextFixture, advanceCareerWeek, savePlayerCareer,
  getDailyTrainingState, getMatchdayStatus, formatCareerDate,
} from './CareerSave.js';
import { evaluateMatchPerformance, resolveMatchObjective } from './ProgressionSystem.js';
import { ensureNarrativeState, evaluateNarrativeTrigger, recordMatchNarrative } from './NarrativeSystem.js';
import { ensureEcosystemState, updateEcosystemAfterMatch, getRivalryInfo } from './LeagueEcosystem.js';
import { ensureContinentalState } from './ContinentalCups.js';
import { ensureNationalTeamState } from './NationalTeam.js';
import { advanceScoutingReveal } from './PlayerCreator.js';
import { updateLongTermGoals } from './CareerGoals.js';

/**
 * Devuelve la siguiente parada interactiva del ciclo diario/semanal:
 * milestone -> season_end -> cup_tie -> national_callup -> market_offer -> training -> pre_interview -> match_day.
 */
export function getNextWeeklyStop(career, uiFlags = {}) {
  if (!career) return { type: 'none', label: 'Sin carrera' };
  const p = career.player;
  const nar = ensureNarrativeState(career);

  // 1. Hitos / cinemáticas pendientes (lesión, fichaje, premio, capitanía, Europa, retiro, etc.)
  if (Array.isArray(nar.pendingMilestones) && nar.pendingMilestones.length > 0) {
    const peek = nar.pendingMilestones[0];
    const ev = evaluateNarrativeTrigger(career, 'milestone', peek);
    if (ev) {
      return { type: 'milestone', label: ev.badge || 'Evento de Carrera', event: ev, extra: peek };
    }
  }

  // 2. Fin de temporada si no quedan partidos
  const nextFx = getNextFixture(career);
  if (!nextFx) {
    return { type: 'season_end', label: 'Cierre de Temporada' };
  }

  // 3. Eliminatoria continental pendiente (Libertadores / Sudamericana / Liga de Campeones)
  const ct = ensureContinentalState(career);
  if (ct?.pendingTie) {
    return { type: 'cup_tie', label: `${ct.cupName} (${ct.pendingTie.roundName})`, tie: ct.pendingTie };
  }

  // 4. Convocatoria de selección nacional pendiente
  const nt = ensureNationalTeamState(career);
  if (nt?.pendingEvent) {
    return { type: 'national_callup', label: `Selección: ${nt.pendingEvent.label}`, event: nt.pendingEvent };
  }

  // 5. Oferta de mercado activa sin revisar esta semana
  if ((career.offers || []).length > 0 && uiFlags.offersSeenWeek !== career.week) {
    return { type: 'market_offer', label: `Oferta de Mercado (${career.offers.length})` };
  }

  // 6. Sesión de entrenamiento interactiva diaria (máximo 2 por día)
  const daily = getDailyTrainingState(career);
  if (daily.canTrain && daily.used === 0) {
    return { type: 'training', label: `Entrenar hoy (${daily.used}/${daily.max})` };
  }

  // 7. Previa / charla de vestuario o clásico antes de saltar al campo
  if (uiFlags.preSeenWeek !== career.week && p.injuryWeeks <= 0) {
    const preEv = evaluateNarrativeTrigger(career, 'pre', { fixture: nextFx, opponentId: nextFx.opponentId });
    if (preEv) {
      return { type: 'pre_interview', label: preEv.badge || 'Previa del Partido', event: preEv, extra: { fixture: nextFx, opponentId: nextFx.opponentId } };
    }
  }

  // 8. Día de partido con estado de convocatoria real (Titular / Suplente / No citado)
  const callup = getMatchdayStatus(career, nextFx);
  const dateShort = nextFx.dateISO ? formatCareerDate(nextFx.dateISO) : '';
  return {
    type: 'match_day',
    label: `${callup.label} vs ${nextFx.opponentShort}${dateShort ? ` (${dateShort})` : ''}`,
    fixture: nextFx,
    callup,
  };
}

/**
 * Registra el resultado de un partido jugado mediante Momentos Clave o Simulación Interactiva
 * conectándolo con XP, atributos, valor de mercado, narrativa, ecosistema y calendario semanal.
 */
export function commitInteractiveMatchResult(career, fx, payload) {
  if (!career || !fx) return null;
  const scoreFor = Math.max(0, Math.round(payload.scoreFor ?? 0));
  const scoreAgainst = Math.max(0, Math.round(payload.scoreAgainst ?? 0));
  const result = scoreFor > scoreAgainst ? 'win' : scoreFor < scoreAgainst ? 'loss' : 'draw';
  const callup = getMatchdayStatus(career, fx);

  const perf = evaluateMatchPerformance(career, {
    rating: typeof payload.rating === 'number' ? payload.rating : undefined,
    goals: Math.max(0, payload.goals || 0),
    assists: Math.max(0, payload.assists || 0),
    passes: Math.max(0, payload.passes || 0),
    passAttempts: Math.max(0, payload.passAttempts ?? (payload.passes || 0)),
    dribbles: Math.max(0, payload.dribbles || 0),
    shots: Math.max(0, payload.shots || 0),
    tackles: Math.max(0, payload.tackles || 0),
    saves: Math.max(0, payload.saves || 0),
    turnovers: Math.max(0, payload.turnovers || 0),
    yellows: Math.max(0, payload.yellows || 0),
    reds: Math.max(0, payload.reds || 0),
    cleanSheet: scoreAgainst === 0,
    motm: !!payload.motm,
    minutes: Math.max(0, payload.minutes ?? (payload.matchStatus === 'suplente' ? 90 - (payload.entryMinute || 65) : 90)),
    result,
    simulated: !!payload.simulated,
  });
  const isSub = payload.matchStatus === 'suplente' || callup.code === 'suplente';
  const entryMin = isSub ? (payload.entryMinute || callup.entryMinute || 65) : 0;
  const subObj = isSub ? (payload.subObjective || callup.subObjective) : null;
  if (isSub && subObj && (!fx.matchObjective || !fx.matchObjective.resolved)) {
    fx.matchObjective = { ...subObj };
  }
  const objective = resolveMatchObjective(career, fx, perf);

  fx.played = true;
  fx.scoreFor = scoreFor;
  fx.scoreAgainst = scoreAgainst;
  fx.goals = perf.goals;
  fx.assists = perf.assists;
  fx.rating = perf.rating;
  fx.shots = perf.shots || 0;
  fx.tackles = perf.tackles || 0;
  fx.saves = perf.saves || 0;
  fx.yellow = perf.yellows || 0;
  fx.red = perf.reds || 0;
  fx.motm = !!perf.motm;
  fx.minutes = perf.minutes || 0;
  fx.playerGoals = perf.goals;
  fx.playerAssists = perf.assists;
  fx.playerRating = perf.rating;
  fx.matchStatus = isSub ? 'suplente' : callup.code;
  fx.entryMinute = entryMin;
  const rivalry = getRivalryInfo(career.clubId, fx.opponentId);
  fx.rivalryName = rivalry?.name || null;

  const justRevealed = advanceScoutingReveal(career.player, perf.rating >= 7.5 ? 12 : 8);
  if (justRevealed) {
    career.news.unshift({ week: career.week, text: `🔍 ¡Scouting completo! Potencial real revelado: ${career.player.potentialTrue}.` });
  }

  recordMatchNarrative(career, fx, perf, result);
  if (payload.missedPenalty) {
    ensureNarrativeState(career).pendingMilestones.push({ falloPenal: true, opponentId: fx.opponentId });
  }
  updateEcosystemAfterMatch(career, fx, perf, result);
  updateLongTermGoals(career);
  advanceCareerWeek(career, perf);
  savePlayerCareer(career);

  const postEvent = evaluateNarrativeTrigger(career, 'post', {
    opponentId: fx.opponentId,
    calificacion: perf.rating,
    golesPartido: perf.goals,
    falloPenal: !!payload.missedPenalty,
  });
  return { fx, perf, result, postEvent, objective, rivalry };
}
