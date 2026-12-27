// Módulo NationalTeam: convocatorias según media/forma física,
// amistosos, eliminatorias y torneos internacionales para el Modo Carrera de Jugador.

import { clamp } from '../core/MathUtils.js';
import { ensureNarrativeState, queueNarrativeMilestone } from './NarrativeSystem.js';
import { addPlayerXp } from './ProgressionSystem.js';
import { getOffPitchBonuses } from './OffPitchSystem.js';

const INT_OPPONENTS = [
  'Brasil', 'Argentina', 'Uruguay', 'Colombia', 'Chile',
  'Perú', 'Ecuador', 'Paraguay', 'Bolivia', 'Venezuela',
  'España', 'Francia', 'Alemania', 'Portugal', 'Italia',
];

const TOURNAMENTS = [
  { id: 'amistoso', label: 'Amistoso Internacional', minOvr: 70, xp: 85, fame: 4 },
  { id: 'eliminatorias', label: 'Eliminatorias Sudamericanas', minOvr: 74, xp: 120, fame: 7 },
  { id: 'copa_continental', label: 'Copa Continental', minOvr: 78, xp: 165, fame: 11 },
  { id: 'copa_mundial', label: 'Torneo Mundial', minOvr: 82, xp: 220, fame: 16 },
];

export function ensureNationalTeamState(career) {
  if (!career) return null;
  if (!career.nationalTeam) {
    career.nationalTeam = {
      country: career.player?.nationality || 'Argentina',
      calledUp: false,
      caps: 0,
      goals: 0,
      assists: 0,
      trophies: [],
      pendingEvent: null,
      history: [],
    };
  }
  const nt = career.nationalTeam;
  if (!nt.country) nt.country = career.player?.nationality || 'Argentina';
  if (!Array.isArray(nt.trophies)) nt.trophies = [];
  if (!Array.isArray(nt.history)) nt.history = [];
  return nt;
}

/** Comprueba si el futbolista merece convocatoria internacional según media, forma y físico. */
export function checkNationalCallup(career) {
  const nt = ensureNationalTeamState(career);
  const p = career.player;
  if (p.injuryWeeks > 0 || p.fitness < 45) return null;
  const eligible = TOURNAMENTS.filter((t) => p.ovr >= t.minOvr && p.form >= 66);
  if (!eligible.length) {
    nt.calledUp = false;
    return null;
  }
  nt.calledUp = true;
  if (!nt.pendingEvent && (career.week % 4 === 0 || nt.caps === 0)) {
    const t = eligible[eligible.length - 1];
    const opp = INT_OPPONENTS.filter((c) => c !== nt.country)[Math.floor(Math.random() * (INT_OPPONENTS.length - 1))];
    nt.pendingEvent = {
      id: t.id,
      label: t.label,
      opponent: opp,
      xp: t.xp,
      fame: t.fame,
      week: career.week,
    };
    career.news.unshift({
      week: career.week,
      text: `¡Convocado por ${nt.country}! ${t.label} vs ${opp}.`,
    });
    const nar = ensureNarrativeState(career);
    if (!nar.firstCallupDone) {
      nar.firstCallupDone = true;
      queueNarrativeMilestone(career, { primeraConvocatoria: true });
    }
  }
  return nt.pendingEvent;
}

/** Simula y resuelve el partido o fase internacional convocada. */
export function playNationalFixture(career) {
  const nt = ensureNationalTeamState(career);
  const nar = ensureNarrativeState(career);
  const ev = nt.pendingEvent;
  if (!ev) return { ok: false, msg: 'No hay convocatoria activa esta semana.' };

  const p = career.player;
  const myGoals = clamp(Math.round(Math.max(0, 1.15 + (p.ovr - 76) * 0.08 + (Math.random() - 0.3) * 2.1)), 0, 5);
  const oppGoals = clamp(Math.round(Math.max(0, 1.1 + (Math.random() - 0.38) * 2.0)), 0, 5);
  const pGoals = myGoals > 0 && Math.random() < 0.62 ? 1 + (myGoals >= 3 && Math.random() < 0.35 ? 1 : 0) : 0;
  const pAssists = myGoals - pGoals > 0 && Math.random() < 0.45 ? 1 : 0;
  const won = myGoals > oppGoals;

  nt.caps += 1;
  nt.goals += pGoals;
  nt.assists += pAssists;
  p.fitness = clamp(p.fitness - 10, 20, 100);
  p.morale = clamp(p.morale + (won ? 8 : 2), 15, 100);
  nar.meters.fame = clamp(nar.meters.fame + ev.fame + (won ? 3 : 0), 0, 100);
  const xpMul = 1 + (getOffPitchBonuses(career).xpBonusPct || 0) / 100;
  const xpGain = Math.round(((ev.xp || 80) + pGoals * 40 + (won ? 30 : 0)) * xpMul);
  const leveled = addPlayerXp(p, xpGain);

  let trophyWon = '';
  if (won && (ev.id === 'copa_continental' || ev.id === 'copa_mundial')) {
    trophyWon = `${ev.label} (${nt.country})`;
    nt.trophies.push(trophyWon);
    nar.trophies.push(trophyWon);
    p.careerStats.trophies = (p.careerStats.trophies || 0) + 1;
    if (career.ecosystem?.records) career.ecosystem.records.titles += 1;
    career.news.unshift({ week: career.week, text: `¡CAMPEÓN INTERNACIONAL! Ganaste la ${ev.label} con ${nt.country}.` });
  }

  nt.history.unshift({
    season: career.season,
    week: career.week,
    label: ev.label,
    opponent: ev.opponent,
    score: `${myGoals}-${oppGoals}`,
    goals: pGoals,
    assists: pAssists,
  });
  if (nt.history.length > 12) nt.history.length = 12;
  nt.pendingEvent = null;

  return {
    ok: true,
    won,
    xpGain,
    trophyWon,
    leveled,
    msg: `${ev.label}: ${nt.country} ${myGoals}-${oppGoals} ${ev.opponent} · ${pGoals}G ${pAssists}A · +${xpGain} XP${trophyWon ? ` · 🏆 ${trophyWon}` : ''}`,
  };
}
