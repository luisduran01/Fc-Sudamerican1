// Módulo ContinentalCups: copas continentales ligeras por región para el Modo Carrera de Jugador.
// Sudamérica: Copa Libertadores (élite SA) y Copa Sudamericana.
// Europa (5 grandes ligas): Liga de Campeones (torneo continental tipo Champions League).
// Simulación ligera: solo 3 fases eliminatorias por temporada (Cuartos, Semifinal, Final).

import { getTeam, SA_TEAMS, EU_TEAMS, getTeamRegion, EU_LEAGUES } from '../data/TeamsData.js';
import { clamp } from '../core/MathUtils.js';
import { addPlayerXp } from './ProgressionSystem.js';
import { ensureNarrativeState } from './NarrativeSystem.js';
import { ensureEcosystemState } from './LeagueEcosystem.js';
import { getOffPitchBonuses } from './OffPitchSystem.js';

export const CONTINENTAL_CUPS = {
  libertadores: {
    id: 'libertadores',
    name: 'Copa Libertadores',
    shortName: 'Libertadores',
    region: 'sa',
    badge: '🏆',
    color: '#f59e0b',
    minClubOvr: 80,
    xpWin: 130,
    xpTitle: 260,
    fameTitle: 14,
  },
  sudamericana: {
    id: 'sudamericana',
    name: 'Copa Sudamericana',
    shortName: 'Sudamericana',
    region: 'sa',
    badge: '🥈',
    color: '#38bdf8',
    minClubOvr: 0,
    xpWin: 95,
    xpTitle: 190,
    fameTitle: 10,
  },
  champions: {
    id: 'champions',
    name: 'Liga de Campeones',
    shortName: 'Champions',
    region: 'eu',
    badge: '⭐',
    color: '#818cf8',
    minClubOvr: 0,
    xpWin: 175,
    xpTitle: 340,
    fameTitle: 18,
  },
};

const ROUND_SCHEDULE = [
  { round: 0, name: 'Cuartos de Final', week: 5 },
  { round: 1, name: 'Semifinal', week: 10 },
  { round: 2, name: 'Gran Final', week: 15 },
];

export function resolveCupForClub(clubId) {
  const club = getTeam(clubId);
  if (!club) return CONTINENTAL_CUPS.sudamericana;
  if (getTeamRegion(club) === 'eu') return CONTINENTAL_CUPS.champions;
  return (club.ovr || 76) >= CONTINENTAL_CUPS.libertadores.minClubOvr
    ? CONTINENTAL_CUPS.libertadores
    : CONTINENTAL_CUPS.sudamericana;
}

export function getContinentalCupInfo(cupId) {
  return CONTINENTAL_CUPS[cupId] || CONTINENTAL_CUPS.sudamericana;
}

function pickContinentalOpponent(clubId, cupId) {
  const club = getTeam(clubId);
  const pool = cupId === 'champions'
    ? EU_TEAMS.filter((t) => t.id !== clubId && t.leagueId !== club?.leagueId)
    : SA_TEAMS.filter((t) => {
      if (t.id === clubId || t.country === club?.country) return false;
      return cupId === 'libertadores' ? (t.ovr || 0) >= 79 : (t.ovr || 0) <= 82;
    });
  const list = pool.length
    ? pool
    : (cupId === 'champions' ? EU_TEAMS : SA_TEAMS).filter((t) => t.id !== clubId);
  return list[Math.floor(Math.random() * list.length)] || club;
}

export function ensureContinentalState(career, forceReset = false) {
  if (!career) return null;
  const cup = resolveCupForClub(career.clubId);
  const club = getTeam(career.clubId);
  const region = getTeamRegion(club);

  if (!career.continental || forceReset || career.continental.region !== region || career.continental.season !== career.season) {
    const prevTrophies = Array.isArray(career.continental?.trophies) ? career.continental.trophies : [];
    const prevHistory = Array.isArray(career.continental?.history) ? career.continental.history : [];
    career.continental = {
      season: career.season || 1,
      region,
      cupId: cup.id,
      cupName: cup.name,
      round: 0,
      status: 'active', // active | eliminated | champion
      pendingTie: null,
      trophies: prevTrophies,
      history: prevHistory,
    };
  }
  return career.continental;
}

/** Activa la siguiente eliminatoria continental en las semanas 5, 10 y 15 sin recargar el calendario. */
export function checkContinentalMatch(career) {
  const ct = ensureContinentalState(career);
  if (!ct || ct.status !== 'active' || ct.pendingTie) return null;
  const slot = ROUND_SCHEDULE[ct.round];
  if (!slot || (career.week || 1) < slot.week) return null;

  const opp = pickContinentalOpponent(career.clubId, ct.cupId);
  ct.pendingTie = {
    cupId: ct.cupId,
    cupName: ct.cupName,
    round: slot.round,
    roundName: slot.name,
    opponentId: opp.id,
    opponentName: opp.name,
    opponentShort: opp.short,
    opponentCountry: opp.country,
    opponentOvr: opp.ovr,
  };
  career.news.unshift({
    week: career.week,
    text: `${getContinentalCupInfo(ct.cupId).badge} ${ct.cupName} (${slot.name}) vs ${opp.name}.`,
  });
  return ct.pendingTie;
}

/** Resuelve la eliminatoria continental pendiente y otorga premios, fama, trofeos y reacciones. */
export function playContinentalTie(career) {
  const ct = ensureContinentalState(career);
  const tie = ct.pendingTie;
  if (!tie) return { ok: false, msg: 'No hay eliminatoria continental pendiente.' };

  const p = career.player;
  const club = getTeam(career.clubId);
  const cup = getContinentalCupInfo(ct.cupId);
  const eco = ensureEcosystemState(career);
  const nar = ensureNarrativeState(career);

  const powDiff = ((club?.ovr || 78) + (p.ovr - 76) * 0.35 + (p.form - 70) * 0.08 - (tie.opponentOvr || 78)) * 0.09;
  let scoreFor = clamp(Math.round(Math.max(0, 1.35 + powDiff + (Math.random() - 0.34) * 2.3)), 0, 5);
  let scoreAgainst = clamp(Math.round(Math.max(0, 1.2 - powDiff + (Math.random() - 0.38) * 2.1)), 0, 5);
  let viaPens = false;
  if (scoreFor === scoreAgainst) {
    viaPens = true;
    const penWin = Math.random() < clamp(0.5 + powDiff * 0.08, 0.3, 0.72);
    if (penWin) scoreFor += 1;
    else scoreAgainst += 1;
  }

  const won = scoreFor > scoreAgainst;
  const pGoals = p.injuryWeeks <= 0 && scoreFor > 0 && Math.random() < 0.6
    ? 1 + (scoreFor >= 3 && Math.random() < 0.28 ? 1 : 0)
    : 0;
  const pAssists = p.injuryWeeks <= 0 && scoreFor - pGoals > 0 && Math.random() < 0.42 ? 1 : 0;

  p.fitness = clamp(p.fitness - 9, 20, 100);
  p.morale = clamp(p.morale + (won ? 9 : -5), 15, 100);

  const xpMul = 1 + (getOffPitchBonuses(career).xpBonusPct || 0) / 100;
  if (p.injuryWeeks <= 0) {
    p.careerStats.apps += 1;
    p.careerStats.goals += pGoals;
    p.careerStats.assists += pAssists;
  }

  let trophyWon = '';
  if (won) {
    if (tie.round >= ROUND_SCHEDULE.length - 1) {
      ct.status = 'champion';
      trophyWon = `${cup.name} (T${career.season})`;
      ct.trophies.push({ name: cup.name, season: career.season, clubName: club?.name || '' });
      eco.records.titles += 1;
      p.careerStats.trophies = (p.careerStats.trophies || 0) + 1;
      nar.trophies.push(trophyWon);
      nar.meters.fame = clamp(nar.meters.fame + cup.fameTitle, 0, 100);
      addPlayerXp(p, Math.round((cup.xpTitle + pGoals * 45) * xpMul));
      eco.socialFeed.unshift({
        week: career.week,
        author: '@FutbolContinental',
        text: `¡CAMPEÓN! ${club?.name || 'Tu club'} levanta la ${cup.name} con ${p.short} como figura.`,
        likes: 6400 + Math.floor(Math.random() * 4200),
      });
      career.news.unshift({
        week: career.week,
        text: `${cup.badge} ¡CAMPEÓN DE LA ${cup.name.toUpperCase()} con ${club?.name || ''}!`,
      });
    } else {
      ct.round += 1;
      nar.meters.fame = clamp(nar.meters.fame + 4, 0, 100);
      addPlayerXp(p, Math.round((cup.xpWin + pGoals * 35) * xpMul));
      career.news.unshift({
        week: career.week,
        text: `${cup.badge} Clasificaste en ${cup.name}: ${scoreFor}-${scoreAgainst} ante ${tie.opponentShort}.`,
      });
    }
  } else {
    ct.status = 'eliminated';
    addPlayerXp(p, Math.round((55 + pGoals * 25) * xpMul));
    career.news.unshift({
      week: career.week,
      text: `Eliminados en ${tie.roundName} de ${cup.name} (${scoreFor}-${scoreAgainst} vs ${tie.opponentShort}).`,
    });
  }

  ct.history.unshift({
    season: career.season,
    cupName: cup.shortName,
    roundName: tie.roundName,
    opponent: tie.opponentShort,
    score: `${scoreFor}-${scoreAgainst}${viaPens ? ' (pen)' : ''}`,
    won,
    goals: pGoals,
  });
  if (ct.history.length > 12) ct.history.length = 12;
  ct.pendingTie = null;

  return {
    ok: true,
    won,
    trophyWon,
    msg: `${cup.shortName} · ${tie.roundName}: ${scoreFor}-${scoreAgainst}${viaPens ? ' (pen.)' : ''} vs ${tie.opponentName} · ${pGoals}G ${pAssists}A${trophyWon ? ` · ${cup.badge} ¡${trophyWon}!` : ''}`,
  };
}

export function getEuropeanEliteStatus(career) {
  const p = career.player;
  const nar = ensureNarrativeState(career);
  const fame = nar.meters?.fame ?? 0;
  const inEurope = getTeamRegion(career.clubId) === 'eu';
  const eligible = inEurope || p.ovr >= 78 || (p.ovr >= 76 && fame >= 55);
  return {
    inEurope,
    eligible,
    fame,
    leagues: EU_LEAGUES,
    hint: inEurope
      ? 'Compites en la élite europea con acceso a la Liga de Campeones.'
      : eligible
        ? '¡Clubes de las 5 grandes ligas europeas siguen tu progreso!'
        : 'Alcanza Media 78+ (o 76+ con Fama 55%) para atraer ofertas de Europa.',
  };
}
