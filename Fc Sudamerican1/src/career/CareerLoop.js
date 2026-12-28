// Módulo CareerLoop: orquestador del ciclo semanal 100% interactivo del Modo Carrera de Jugador.
// Determina la próxima parada obligatoria/sugerida al pulsar "Avanzar Semana" y consolida
// resultados de partidos interactivos (momentos clave / simulación en vivo) en el guardado.

import { getNextFixture, advanceCareerWeek, savePlayerCareer, updatePlayerLeagueTableAfterMatch } from './CareerSave.js';
import { evaluateMatchPerformance, resolveMatchObjective } from './ProgressionSystem.js';
import { ensureNarrativeState, evaluateNarrativeTrigger, recordMatchNarrative } from './NarrativeSystem.js';
import { updateEcosystemAfterMatch } from './LeagueEcosystem.js';
import { ensureContinentalState } from './ContinentalCups.js';
import { ensureNationalTeamState } from './NationalTeam.js';

/**
 * Devuelve la siguiente parada interactiva del ciclo semanal:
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

  // 6. Sesión de entrenamiento interactiva semanal (solo si no está lesionado)
  if (!career.trainedThisWeek && p.injuryWeeks <= 0) {
    return { type: 'training', label: 'Entrenamiento Semanal' };
  }

  // 7. Previa / charla de vestuario o clásico antes de saltar al campo
  if (uiFlags.preSeenWeek !== career.week && p.injuryWeeks <= 0) {
    const preEv = evaluateNarrativeTrigger(career, 'pre', { fixture: nextFx, opponentId: nextFx.opponentId });
    if (preEv) {
      return { type: 'pre_interview', label: preEv.badge || 'Previa del Partido', event: preEv, extra: { fixture: nextFx, opponentId: nextFx.opponentId } };
    }
  }

  // 8. Día de partido (completo 3D, momentos clave o simulación interactiva)
  return { type: 'match_day', label: `Día de Partido vs ${nextFx.opponentShort}`, fixture: nextFx };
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

  const perf = evaluateMatchPerformance(career, {
    goals: Math.max(0, payload.goals || 0),
    assists: Math.max(0, payload.assists || 0),
    passes: Math.max(0, payload.passes || 0),
    dribbles: Math.max(0, payload.dribbles || 0),
    tackles: Math.max(0, payload.tackles || 0),
    shots: Math.max(0, payload.shots || 0),
    yellowCards: Math.max(0, payload.yellowCards || 0),
    redCards: Math.max(0, payload.redCards || 0),
    cleanSheet: scoreAgainst === 0,
    saves: Math.max(0, payload.saves || 0),
    result,
    simulated: !!payload.simulated,
  });
  const objective = resolveMatchObjective(career, fx, perf);

  fx.played = true;
  fx.scoreFor = scoreFor;
  fx.scoreAgainst = scoreAgainst;
  fx.goals = perf.goals;
  fx.assists = perf.assists;
  fx.rating = perf.rating;

  updatePlayerLeagueTableAfterMatch(career, fx, scoreFor, scoreAgainst);
  recordMatchNarrative(career, fx, perf, result);
  if (payload.missedPenalty) {
    ensureNarrativeState(career).pendingMilestones.push({ falloPenal: true, opponentId: fx.opponentId });
  }
  updateEcosystemAfterMatch(career, fx, perf, result);
  advanceCareerWeek(career, perf);
  savePlayerCareer(career);

  const postEvent = evaluateNarrativeTrigger(career, 'post', {
    opponentId: fx.opponentId,
    calificacion: perf.rating,
    golesPartido: perf.goals,
    falloPenal: !!payload.missedPenalty,
  });
  return { fx, perf, result, postEvent, objective };
}
