// Módulo ContinentalCups: copas internacionales estrictamente por región y mérito deportivo.
// - Sudamérica: Top 2 -> Copa Libertadores · 3.º -> Copa Sudamericana (solo clubes SA de Primera de otros países).
// - Europa: Top 2 -> Champions League · 3.º -> Europa League (solo clubes EU de Primera de otros países).
// - 4.º o inferior, o Segunda División -> NO clasifica a copas internacionales.

import { getTeam, SA_TEAMS, EU_TEAMS, getTeamRegion, getLeagueTier, EU_LEAGUES } from '../data/TeamsData.js';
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
    minRank: 1,
    maxRank: 2,
    xpWin: 135,
    xpTitle: 270,
    fameTitle: 15,
  },
  sudamericana: {
    id: 'sudamericana',
    name: 'Copa Sudamericana',
    shortName: 'Sudamericana',
    region: 'sa',
    badge: '🥈',
    color: '#38bdf8',
    minRank: 3,
    maxRank: 3,
    xpWin: 100,
    xpTitle: 200,
    fameTitle: 10,
  },
  champions: {
    id: 'champions',
    name: 'Champions League',
    shortName: 'Champions',
    region: 'eu',
    badge: '⭐',
    color: '#818cf8',
    minRank: 1,
    maxRank: 2,
    xpWin: 180,
    xpTitle: 350,
    fameTitle: 18,
  },
  europa_league: {
    id: 'europa_league',
    name: 'Europa League',
    shortName: 'Europa League',
    region: 'eu',
    badge: '🟠',
    color: '#fb923c',
    minRank: 3,
    maxRank: 3,
    xpWin: 130,
    xpTitle: 255,
    fameTitle: 12,
  },
};

const ROUND_SCHEDULE = [
  { round: 0, name: 'Cuartos de Final', week: 10 },
  { round: 1, name: 'Semifinal', week: 20 },
  { round: 2, name: 'Gran Final', week: 32 },
];

export function getContinentalScheduleSlots() {
  return ROUND_SCHEDULE.map((s) => ({ ...s }));
}

export function getRegionalCupPair(region) {
  return region === 'eu'
    ? { topCup: CONTINENTAL_CUPS.champions, subCup: CONTINENTAL_CUPS.europa_league }
    : { topCup: CONTINENTAL_CUPS.libertadores, subCup: CONTINENTAL_CUPS.sudamericana };
}

/**
 * Clasificación estricta por posición en Primera División:
 * - 1.º y 2.º -> Copa principal regional (Libertadores / Champions).
 * - 3.º -> Segunda copa regional (Sudamericana / Europa League).
 * - 4.º+ o Segunda División -> NO clasificado.
 */
export function resolveCupByLeagueRank(clubId, rank, tier = 1) {
  const club = getTeam(clubId);
  const region = getTeamRegion(club);
  const { topCup, subCup } = getRegionalCupPair(region);
  if (tier === 2) {
    return {
      qualified: false,
      cup: null,
      rank: rank || null,
      reason: 'Los clubes de Segunda División compiten por el ascenso a Primera (no juegan copas internacionales).',
    };
  }
  if (rank === 1 || rank === 2) {
    return {
      qualified: true,
      cup: topCup,
      rank,
      reason: `Clasificado (${rank}.º en tu liga) a ${topCup.name}.`,
    };
  }
  if (rank === 3) {
    return {
      qualified: true,
      cup: subCup,
      rank,
      reason: `Clasificado (3.º en tu liga) a ${subCup.name}.`,
    };
  }
  return {
    qualified: false,
    cup: null,
    rank: rank || null,
    reason: `Terminaste ${rank || '?'} .º — clasifica en el Top 3 de Primera para entrar a ${topCup.shortName} o ${subCup.shortName}.`,
  };
}

export function resolveCupForClub(clubId, career = null) {
  const club = getTeam(clubId);
  if (!club) return CONTINENTAL_CUPS.sudamericana;
  const region = getTeamRegion(club);
  const { topCup, subCup } = getRegionalCupPair(region);
  // Si el club pertenece a una partida y ya hay clasificación oficial por tabla, respetarla.
  if (career?.nextCupQualification && career.nextCupQualification.season === career.season) {
    if (!career.nextCupQualification.qualified) return null;
    return getContinentalCupInfo(career.nextCupQualification.cupId);
  }
  // En Temporada 1: solo Primera División juega copa inicial según jerarquía local (clubes de Segunda NO).
  const tier = career?.clubTierOverride?.[clubId] || getLeagueTier(club);
  if (tier === 2) return null;
  const sameCountry = (region === 'eu' ? EU_TEAMS : SA_TEAMS)
    .filter((t) => t.country === club.country)
    .sort((a, b) => (b.ovr || 0) - (a.ovr || 0));
  const seedRank = sameCountry.findIndex((t) => t.id === club.id) + 1;
  if (seedRank === 1 || seedRank === 2) return topCup;
  if (seedRank === 3) return subCup;
  return null;
}

export function getContinentalCupInfo(cupId) {
  return CONTINENTAL_CUPS[cupId] || CONTINENTAL_CUPS.sudamericana;
}

/**
 * Elige rival internacional EXCLUSIVAMENTE del mismo continente (SA vs SA, EU vs EU),
 * de Primera División (tier 1) y de OTRO país/liga.
 */
function pickContinentalOpponent(clubId, cupId) {
  const club = getTeam(clubId);
  const region = (cupId === 'champions' || cupId === 'europa_league') ? 'eu' : 'sa';
  const continentalFirstDiv = region === 'eu' ? EU_TEAMS : SA_TEAMS;
  const pool = continentalFirstDiv.filter((t) => {
    if (t.id === clubId || t.country === club?.country || t.leagueId === club?.leagueId) return false;
    if ((t.tier || 1) !== 1) return false;
    if (cupId === 'libertadores') return (t.ovr || 0) >= 78;
    if (cupId === 'sudamericana') return (t.ovr || 0) <= 84;
    if (cupId === 'champions') return (t.ovr || 0) >= 82;
    return (t.ovr || 0) <= 86;
  });
  const list = pool.length
    ? pool
    : continentalFirstDiv.filter((t) => t.id !== clubId && t.country !== club?.country);
  return list[Math.floor(Math.random() * list.length)] || club;
}

export function ensureContinentalState(career, forceReset = false) {
  if (!career) return null;
  const club = getTeam(career.clubId);
  const region = getTeamRegion(club);
  const cup = resolveCupForClub(career.clubId, career);
  const qualified = !!cup;

  if (!career.continental || forceReset || career.continental.region !== region || career.continental.season !== career.season) {
    const prevTrophies = Array.isArray(career.continental?.trophies) ? career.continental.trophies : [];
    const prevHistory = Array.isArray(career.continental?.history) ? career.continental.history : [];
    const { topCup, subCup } = getRegionalCupPair(region);
    career.continental = {
      season: career.season || 1,
      region,
      qualified,
      cupId: cup?.id || null,
      cupName: cup?.name || `Sin copa (Top 3 -> ${topCup.shortName} / ${subCup.shortName})`,
      round: 0,
      status: qualified ? 'active' : 'not_qualified', // active | eliminated | champion | not_qualified
      pendingTie: null,
      trophies: prevTrophies,
      history: prevHistory,
      note: career?.nextCupQualification?.reason
        || (qualified
          ? `Compites en ${cup.name} contra clubes de ${region === 'eu' ? 'Europa' : 'Sudamérica'}.`
          : `Solo los 3 primeros de Primera clasifican a ${topCup.shortName} (1.º–2.º) y ${subCup.shortName} (3.º).`),
    };
  }
  return career.continental;
}

/** Activa la siguiente eliminatoria continental en semanas clave (solo si el club está clasificado). */
export function checkContinentalMatch(career) {
  const ct = ensureContinentalState(career);
  if (!ct || !ct.qualified || ct.status !== 'active' || ct.pendingTie) return null;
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
    text: `${getContinentalCupInfo(ct.cupId).badge} ${ct.cupName} (${slot.name}) vs ${opp.name} (${opp.country}).`,
  });
  return ct.pendingTie;
}

/** Resuelve la eliminatoria continental pendiente y otorga premios, fama, trofeos y reacciones. */
export function playContinentalTie(career) {
  const ct = ensureContinentalState(career);
  const tie = ct?.pendingTie;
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
        text: `¡CAMPEÓN! ${club?.name || 'Tu club'} levanta la ${cup.name} venciendo a ${tie.opponentName} (${tie.opponentCountry}).`,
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
        text: `${cup.badge} Clasificaste en ${cup.name}: ${scoreFor}-${scoreAgainst} ante ${tie.opponentShort} (${tie.opponentCountry}).`,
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
    opponent: `${tie.opponentShort} (${tie.opponentCountry})`,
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
    msg: `${cup.shortName} · ${tie.roundName}: ${scoreFor}-${scoreAgainst}${viaPens ? ' (pen.)' : ''} vs ${tie.opponentName} (${tie.opponentCountry}) · ${pGoals}G ${pAssists}A${trophyWon ? ` · ${cup.badge} ¡${trophyWon}!` : ''}`,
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
      ? 'Compites en Europa: Top 2 -> Champions League · 3.º -> Europa League.'
      : eligible
        ? '¡Clubes de las 5 grandes ligas europeas siguen tu progreso!'
        : 'Alcanza Media 78+ (o 76+ con Fama 55%) para atraer ofertas de Europa.',
  };
}
