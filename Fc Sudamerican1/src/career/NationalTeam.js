// Módulo NationalTeam: convocatorias según media/forma física,
// amistosos, eliminatorias y torneos internacionales para el Modo Carrera de Jugador.

import { clamp } from '../core/MathUtils.js';
import { ensureNarrativeState, queueNarrativeMilestone } from './NarrativeSystem.js';
import { addPlayerXp } from './ProgressionSystem.js';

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
      suspensionMatches: 0,
      clubSuspensionMatches: 0,
      lastConflictNote: '',
    };
  }
  const nt = career.nationalTeam;
  if (!nt.country) nt.country = career.player?.nationality || 'Argentina';
  if (!Array.isArray(nt.trophies)) nt.trophies = [];
  if (!Array.isArray(nt.history)) nt.history = [];
  if (typeof nt.suspensionMatches !== 'number') nt.suspensionMatches = 0;
  if (typeof nt.clubSuspensionMatches !== 'number') nt.clubSuspensionMatches = 0;
  if (typeof nt.lastConflictNote !== 'string') nt.lastConflictNote = '';
  return nt;
}

/** Detecta conflictos de fechas FIFA con partidos o bajas del club. */
export function checkFifaCalendarConflict(career) {
  const nt = ensureNationalTeamState(career);
  const p = career.player;
  if (!nt.pendingEvent) return null;
  const clubFx = (career.fixtures || []).find((f) => !f.played && f.week === career.week);
  const issues = [];
  if (p.injuryWeeks > 0) issues.push(`lesión de club (${p.injuryName}, ${p.injuryWeeks} sem)`);
  if (nt.suspensionMatches > 0) issues.push(`suspensión internacional (${nt.suspensionMatches} PJ)`);
  if (clubFx) issues.push(`fecha de club vs ${clubFx.opponentShort} (posible fatiga)`);
  return issues.length ? { hasConflict: true, issues, clubFx: clubFx || null } : null;
}

/** Comprueba si el futbolista merece convocatoria internacional según media, forma, lesiones y suspensiones. */
export function checkNationalCallup(career) {
  const nt = ensureNationalTeamState(career);
  const p = career.player;
  if (p.injuryWeeks > 0) {
    if (nt.pendingEvent) {
      nt.lastConflictNote = `Baja en convocatoria FIFA por lesión en club (${p.injuryName}).`;
      career.news.unshift({ week: career.week, text: `📅 ${nt.lastConflictNote}` });
      nt.pendingEvent = null;
    }
    return null;
  }
  if (p.fitness < 45) return null;
  if (nt.suspensionMatches > 0) {
    nt.lastConflictNote = `Suspendido con ${nt.country} (${nt.suspensionMatches} fecha(s) pendiente(s)).`;
    return null;
  }
  const eligible = TOURNAMENTS.filter((t) => p.ovr >= t.minOvr && p.form >= 66);
  if (!eligible.length) {
    nt.calledUp = false;
    return null;
  }
  nt.calledUp = true;
  if (!nt.pendingEvent && (career.week % 4 === 0 || nt.caps === 0)) {
    const t = eligible[eligible.length - 1];
    const opp = INT_OPPONENTS.filter((c) => c !== nt.country)[Math.floor(Math.random() * (INT_OPPONENTS.length - 1))];
    const clubConflict = (career.fixtures || []).find((f) => !f.played && f.week === career.week);
    nt.pendingEvent = {
      id: t.id,
      label: t.label,
      opponent: opp,
      xp: t.xp,
      fame: t.fame,
      week: career.week,
      clubConflictShort: clubConflict?.opponentShort || '',
    };
    const conflictTag = clubConflict ? ` ⚠️ Cruza con fecha de club vs ${clubConflict.opponentShort}.` : '';
    nt.lastConflictNote = conflictTag.trim();
    career.news.unshift({
      week: career.week,
      text: `¡Convocado por ${nt.country}! ${t.label} vs ${opp}.${conflictTag}`,
    });
    const nar = ensureNarrativeState(career);
    if (!nar.firstCallupDone) {
      nar.firstCallupDone = true;
      queueNarrativeMilestone(career, { primeraConvocatoria: true });
    }
  }
  return nt.pendingEvent;
}

/** Simula y resuelve el partido o fase internacional convocada, incluyendo riesgo de lesión/tarjeta hacia el club. */
export function playNationalFixture(career) {
  const nt = ensureNationalTeamState(career);
  const nar = ensureNarrativeState(career);
  const ev = nt.pendingEvent;
  if (!ev) return { ok: false, msg: 'No hay convocatoria activa esta semana.' };
  const p = career.player;
  if (p.injuryWeeks > 0) {
    nt.pendingEvent = null;
    return { ok: false, msg: `Baja internacional por lesión (${p.injuryName}).` };
  }

  const myGoals = clamp(Math.round(Math.max(0, 1.15 + (p.ovr - 76) * 0.08 + (Math.random() - 0.3) * 2.1)), 0, 5);
  const oppGoals = clamp(Math.round(Math.max(0, 1.1 + (Math.random() - 0.38) * 2.0)), 0, 5);
  const pGoals = myGoals > 0 && Math.random() < 0.62 ? 1 + (myGoals >= 3 && Math.random() < 0.35 ? 1 : 0) : 0;
  const pAssists = myGoals - pGoals > 0 && Math.random() < 0.45 ? 1 : 0;
  const won = myGoals > oppGoals;

  nt.caps += 1;
  nt.goals += pGoals;
  nt.assists += pAssists;
  const extraJetlag = ev.clubConflictShort ? 5 : 0;
  p.fitness = clamp(p.fitness - (10 + extraJetlag), 18, 100);
  p.morale = clamp(p.morale + (won ? 8 : 2), 15, 100);
  nar.meters.fame = clamp(nar.meters.fame + ev.fame + (won ? 3 : 0), 0, 100);
  const leveled = addPlayerXp(p, ev.xp + pGoals * 40 + (won ? 30 : 0));

  // Riesgo cruzado de lesión o suspensión en fecha FIFA que afecta al club
  let incidentNote = '';
  if (p.fitness < 46 && Math.random() < 0.22) {
    p.injuryName = 'Fatiga muscular (Fecha FIFA)';
    p.injuryWeeks = 1;
    incidentNote = ' · 🚑 Regresas tocado al club (1 sem)';
    career.news.unshift({ week: career.week, text: `⚠️ ${p.injuryName} tras jugar con ${nt.country}.` });
  } else if (Math.random() < 0.08) {
    nt.suspensionMatches = 1;
    incidentNote = ' · 🟥 Tarjeta roja (1 fecha de sanción FIFA)';
    career.news.unshift({ week: career.week, text: `🟥 Expulsión con ${nt.country}: 1 partido de sanción internacional.` });
  }

  let trophyWon = '';
  if (won && (ev.id === 'copa_continental' || ev.id === 'copa_mundial')) {
    trophyWon = `${ev.label} (${nt.country})`;
    nt.trophies.push(trophyWon);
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
    trophyWon,
    leveled,
    msg: `${ev.label}: ${nt.country} ${myGoals}-${oppGoals} ${ev.opponent} · ${pGoals}G ${pAssists}A · +${ev.xp} XP${trophyWon ? ` · 🏆 ${trophyWon}` : ''}${incidentNote}`,
  };
}
