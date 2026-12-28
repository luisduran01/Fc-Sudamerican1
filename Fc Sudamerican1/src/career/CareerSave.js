// Módulo CareerSave: persistencia local (localStorage + exportar/importar JSON),
// calendario de temporada, simulación rápida y avance semanal.

import { TEAMS, SA_TEAMS, EU_TEAMS, getTeam, getTeamRegion } from '../data/TeamsData.js';
import { clamp } from '../core/MathUtils.js';
import { createPlayerProfile } from './PlayerCreator.js';
import {
  generateSeasonObjectives, evaluateMatchPerformance, createMatchObjective, ensureMatchObjective, resolveMatchObjective,
} from './ProgressionSystem.js';
import { createInitialContract, tickMarketOffers, generateMarketOffers } from './TransferMarket.js';
import { ensureNarrativeState, recordMatchNarrative, evaluateSeasonEndMilestones, queueNarrativeMilestone } from './NarrativeSystem.js';
import { ensureOffPitchState, tickOffPitchWeek } from './OffPitchSystem.js';
import { ensureSkillTreeState } from './SkillTree.js';
import { ensureEcosystemState, syncEcosystemOnTransfer, updateEcosystemAfterMatch, updateEcosystemSeasonEnd } from './LeagueEcosystem.js';
import { ensureNationalTeamState, checkNationalCallup } from './NationalTeam.js';
import { ensureContinentalState, checkContinentalMatch } from './ContinentalCups.js';
import { computePlayerOvr, calcMarketValue } from './PlayerCreator.js';

const STORAGE_KEY = 'fc_sudamerican1_player_career_v1';
const SAVE_VERSION = 1;

const SA_MONTHS = ['Feb', 'Feb', 'Mar', 'Mar', 'Abr', 'May', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Sep', 'Oct', 'Nov', 'Nov', 'Dic'];
const EU_MONTHS = ['Ago', 'Ago', 'Sep', 'Sep', 'Oct', 'Oct', 'Nov', 'Dic', 'Ene', 'Feb', 'Feb', 'Mar', 'Abr', 'Abr', 'May', 'May'];

export function getSeasonWindowInfo(region) {
  return region === 'eu'
    ? { region: 'eu', windowLabel: 'Ago – May', months: EU_MONTHS }
    : { region: 'sa', windowLabel: 'Feb – Dic', months: SA_MONTHS };
}

export function getFixtureMonth(region, idx, total = 16) {
  const arr = region === 'eu' ? EU_MONTHS : SA_MONTHS;
  const pos = Math.round((idx / Math.max(1, total - 1)) * (arr.length - 1));
  return arr[clamp(pos, 0, arr.length - 1)];
}

export function buildSeasonCalendar(clubId, season = 1, startWeek = 1, maxFixtures = null) {
  const club = getTeam(clubId);
  const region = getTeamRegion(club);
  const pool = region === 'eu' ? EU_TEAMS : SA_TEAMS;
  const sameLeague = pool.filter((t) => t.id !== clubId && t.leagueId === club?.leagueId)
    .sort(() => Math.random() - 0.5);
  const otherRegion = pool.filter((t) => t.id !== clubId && t.leagueId !== club?.leagueId)
    .sort(() => Math.random() - 0.5);
  // En Europa: usa los 14 rivales reales de tu misma liga (siempre hay calendario propio completo).
  // En Sudamérica: prioriza tu liga local y completa hasta 16 fechas regionales.
  const targetCount = maxFixtures ?? (region === 'eu' ? Math.max(14, sameLeague.length) : 16);
  const baseList = region === 'eu'
    ? (sameLeague.length >= targetCount ? sameLeague : [...sameLeague, ...sameLeague])
    : [...sameLeague, ...otherRegion];
  const others = baseList.slice(0, targetCount);
  const leagueTitle = club?.league || (region === 'eu' ? 'Liga Europea' : 'Liga Sudamericana');

  return others.map((opp, idx) => {
    const month = getFixtureMonth(region, idx, others.length);
    const week = startWeek + idx;
    return {
      week,
      month,
      region,
      opponentId: opp.id,
      opponentName: opp.name,
      opponentShort: opp.short,
      opponentOvr: opp.ovr,
      home: idx % 2 === 0,
      played: false,
      scoreFor: null,
      scoreAgainst: null,
      rating: null,
      goals: 0,
      assists: 0,
      matchObjective: createMatchObjective(idx),
      label: `Fecha ${week} · ${month} · ${leagueTitle}${season > 1 ? ` · T${season}` : ''}`,
    };
  });
}

/**
 * Reconstruye el calendario al aceptar un traspaso o finalizar una cesión.
 * Evita quedarse sin partidos y gestiona la transición de mitad de temporada
 * entre Sudamérica (Feb–Dic) y Europa (Ago–May) sin perder el año ni estadísticas.
 */
export function rebuildFixturesOnTransfer(career, prevClubId, newClubId) {
  const prevRegion = getTeamRegion(prevClubId);
  const newClub = getTeam(newClubId);
  const newRegion = getTeamRegion(newClub);
  const played = (career.fixtures || []).filter((f) => f.played);

  if (prevRegion !== newRegion) {
    // Transición intercontinental: abre el nuevo calendario completo (Ago–May o Feb–Dic)
    // preservando edad, estadísticas, XP y nivel de la temporada en curso.
    career.week = 1;
    career.fixtures = buildSeasonCalendar(newClubId, career.season, 1, null);
    const fromWin = getSeasonWindowInfo(prevRegion).windowLabel;
    const toWin = getSeasonWindowInfo(newRegion).windowLabel;
    career.calendarTransition = { from: fromWin, to: toWin, clubName: newClub?.name || '' };
    career.news.unshift({
      week: 1,
      text: `Ventana internacional: transición ${fromWin} → ${toWin} al fichar por ${newClub?.name || 'tu nuevo club'} (${career.fixtures.length} fechas en ${newClub?.league || ''}).`,
    });
    syncEcosystemOnTransfer(career, prevClubId, newClubId);
    return { crossRegion: true, fixtureCount: career.fixtures.length, window: toWin };
  }

  // Mismo continente: mantiene los partidos ya jugados y genera el resto con rivales del nuevo club.
  const remainingCount = Math.max(6, (career.fixtures?.length || 14) - played.length);
  const startWeek = (played.length ? played[played.length - 1].week : 0) + 1;
  const fresh = buildSeasonCalendar(newClubId, career.season, startWeek, remainingCount);
  career.fixtures = [...played, ...fresh];
  career.week = startWeek;
  career.calendarTransition = null;
  career.news.unshift({
    week: career.week,
    text: `Calendario actualizado en ${newClub?.league || 'tu nueva liga'}: ${fresh.length} fechas por disputar.`,
  });
  syncEcosystemOnTransfer(career, prevClubId, newClubId);
  return { crossRegion: false, fixtureCount: fresh.length, window: getSeasonWindowInfo(newRegion).windowLabel };
}

export function createNewPlayerCareer(draft) {
  const player = createPlayerProfile(draft);
  const club = getTeam(draft?.clubId) || TEAMS[0];
  const career = {
    version: SAVE_VERSION,
    season: 1,
    week: 1,
    clubId: club.id,
    player,
    contract: createInitialContract(club.id, player.wageK, 3),
    transferStatus: 'happy',
    offers: [],
    trainedThisWeek: false,
    objectives: generateSeasonObjectives(player),
    fixtures: buildSeasonCalendar(club.id, 1),
    history: [],
    news: [
      { week: 1, text: `¡Comienza tu carrera profesional en ${club.name}!` },
    ],
  };
  ensureNarrativeState(career);
  ensureOffPitchState(career);
  ensureSkillTreeState(career);
  ensureEcosystemState(career);
  ensureNationalTeamState(career);
  ensureContinentalState(career, true);
  savePlayerCareer(career);
  return career;
}

export function savePlayerCareer(career) {
  try {
    if (!career) return false;
    career.version = SAVE_VERSION;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(career));
    return true;
  } catch {
    return false;
  }
}

function normalizeLoadedCareer(data) {
  if (!data || !data.player || !data.clubId || !Array.isArray(data.fixtures)) return null;
  data.fixtures.forEach((fixture, index) => ensureMatchObjective(fixture, index));
  if (!Array.isArray(data.news)) data.news = [];
  if (!Array.isArray(data.history)) data.history = [];
  if (!Array.isArray(data.offers)) data.offers = [];
  if (!Array.isArray(data.transferHistory)) data.transferHistory = [];
  if (!data.contract) data.contract = createInitialContract(data.clubId, data.player.wageK || 5, 2);
  if (!data.player.seasonStats) {
    data.player.seasonStats = { apps: 0, goals: 0, assists: 0, passes: 0, dribbles: 0, tackles: 0, shots: 0, yellowCards: 0, redCards: 0, cleanSheets: 0, saves: 0, ratingSum: 0, avgRating: 0 };
  } else {
    const st = data.player.seasonStats;
    st.tackles = st.tackles || 0;
    st.shots = st.shots || 0;
    st.yellowCards = st.yellowCards || 0;
    st.redCards = st.redCards || 0;
    st.cleanSheets = st.cleanSheets || 0;
    st.saves = st.saves || 0;
  }
  if (!data.player.careerStats) {
    data.player.careerStats = { apps: 0, goals: 0, assists: 0, trophies: 0, yellowCards: 0, redCards: 0, cleanSheets: 0, saves: 0, bestRating: 0 };
  } else {
    const cs = data.player.careerStats;
    cs.trophies = cs.trophies || 0;
    cs.yellowCards = cs.yellowCards || 0;
    cs.redCards = cs.redCards || 0;
    cs.cleanSheets = cs.cleanSheets || 0;
    cs.saves = cs.saves || 0;
  }
  if (!data.player.appearance) data.player.appearance = {};
  if (!data.player.appearance.watch) data.player.appearance.watch = 'none';
  if (!data.player.appearance.chain) data.player.appearance.chain = 'none';
  ensureNarrativeState(data);
  ensureOffPitchState(data);
  ensureSkillTreeState(data);
  ensureEcosystemState(data);
  ensureNationalTeamState(data);
  ensureContinentalState(data);
  return data;
}

export function loadPlayerCareer() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return normalizeLoadedCareer(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function deletePlayerCareer() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function exportCareerJSON(career) {
  return JSON.stringify({ ...career, version: SAVE_VERSION, exportedAt: new Date().toISOString() }, null, 2);
}

export function importCareerJSON(rawText) {
  const parsed = normalizeLoadedCareer(JSON.parse(String(rawText || '').trim()));
  if (!parsed) {
    throw new Error('Archivo JSON de carrera no válido.');
  }
  savePlayerCareer(parsed);
  return parsed;
}

export function getNextFixture(career) {
  return (career?.fixtures || []).find((f) => !f.played) || null;
}

/** Simulación rápida de un partido del calendario con rendimiento coherente al jugador y club. */
export function simulateNextFixture(career) {
  const fx = getNextFixture(career);
  if (!fx) return null;
  const p = career.player;
  const club = getTeam(career.clubId) || TEAMS[0];
  const opp = getTeam(fx.opponentId) || TEAMS[1];

  const myPow = club.ovr + (fx.home ? 2.5 : 0) + (p.injuryWeeks > 0 ? -2.2 : (p.ovr - club.ovr) * 0.25);
  const oppPow = opp.ovr + (fx.home ? 0 : 2.5);
  const diff = (myPow - oppPow) * 0.08;

  const scoreFor = clamp(Math.round(Math.max(0, 1.35 + diff + (Math.random() - 0.35) * 2.4)), 0, 6);
  const scoreAgainst = clamp(Math.round(Math.max(0, 1.2 - diff + (Math.random() - 0.38) * 2.2)), 0, 6);
  const result = scoreFor > scoreAgainst ? 'win' : scoreFor < scoreAgainst ? 'loss' : 'draw';

  let perf = { rating: 0, goals: 0, assists: 0, passes: 0, dribbles: 0, xpGain: 0, injury: null };
  if (p.injuryWeeks <= 0) {
    const isAtt = ['ST', 'LW', 'RW', 'CAM'].includes(p.pos);
    const isDef = ['CB', 'LB', 'RB', 'CDM'].includes(p.pos);
    const goals = scoreFor > 0 && Math.random() < (isAtt ? 0.58 : 0.22) ? 1 + (Math.random() < 0.22 && scoreFor >= 2 ? 1 : 0) : 0;
    const assists = scoreFor - goals > 0 && Math.random() < 0.42 ? 1 : 0;
    const passes = Math.round(14 + p.attrs.pase * 0.24 + (Math.random() * 10 - 4));
    const dribbles = Math.round(1 + (p.attrs.regate / 28) + Math.random() * 3.5);
    const tackles = Math.round((isDef ? 2 : 0.4) + Math.random() * (isDef ? 3 : 1.5));
    const shots = Math.max(goals, Math.round((isAtt ? 2 : 0.5) + Math.random() * 2.5));
    const yellowCards = Math.random() < (isDef ? 0.22 : 0.1) ? 1 : 0;
    const redCards = yellowCards && Math.random() < 0.06 ? 1 : 0;
    const cleanSheet = scoreAgainst === 0;
    const isGK = p.pos === 'GK';
    const saves = isGK
      ? clamp(Math.round((cleanSheet ? 3 : 2) + Math.random() * 4.5 + (p.ovr - 72) * 0.08 - scoreAgainst * 0.45), 1, 11)
      : 0;
    perf = evaluateMatchPerformance(career, {
      goals: Math.min(goals, scoreFor),
      assists: Math.min(assists, Math.max(0, scoreFor - goals)),
      passes,
      dribbles,
      tackles,
      shots,
      yellowCards,
      redCards,
      cleanSheet,
      saves,
      result,
      simulated: true,
    });
  } else {
    career.news.unshift({ week: career.week, text: `Te perdiste el partido ante ${opp.short} por lesión (${p.injuryName}).` });
  }

  const objective = resolveMatchObjective(career, fx, perf);
  fx.played = true;
  fx.scoreFor = scoreFor;
  fx.scoreAgainst = scoreAgainst;
  fx.goals = perf.goals;
  fx.assists = perf.assists;
  fx.rating = perf.rating || null;

  recordMatchNarrative(career, fx, perf, result);
  updateEcosystemAfterMatch(career, fx, perf, result);
  advanceCareerWeek(career, perf);
  savePlayerCareer(career);
  return { fx, perf, result, objective };
}

/** Avanza una semana: recupera algo de fatiga, cobra finanzas/patrocinios, revisa selección y mueve el mercado. */
export function advanceCareerWeek(career, perf = null) {
  const p = career.player;
  career.week += 1;
  career.trainedThisWeek = false;
  p.fitness = clamp(p.fitness + 9, 15, 100);
  tickOffPitchWeek(career, perf);
  if (p.injuryWeeks > 0) {
    p.injuryWeeks = Math.max(0, p.injuryWeeks - 1);
    if (p.injuryWeeks === 0) {
      career.news.unshift({ week: career.week, text: '¡Alta médica! Estás listo para volver a competir.' });
      p.injuryName = '';
      if (career.narrative?.hadInjuryOut) {
        career.narrative.hadInjuryOut = false;
        queueNarrativeMilestone(career, { regresoLesion: true });
      }
    }
  }
  if (career.contract.onLoanFrom && career.contract.loanWeeksLeft > 0) {
    career.contract.loanWeeksLeft -= 1;
    if (career.contract.loanWeeksLeft === 0) {
      const prevId = career.clubId;
      const parentId = career.contract.onLoanFrom;
      const parent = getTeam(parentId);
      career.clubId = parentId;
      career.contract.clubId = parentId;
      career.contract.onLoanFrom = null;
      rebuildFixturesOnTransfer(career, prevId, parentId);
      career.news.unshift({ week: career.week, text: `Finalizó tu cesión. Regresas a ${parent?.name || 'tu club'}.` });
    }
  }
  tickMarketOffers(career);
  checkNationalCallup(career);
  checkContinentalMatch(career);
}

/** Cierra la temporada y genera la siguiente preservando progresión, contrato e historial. */
export function startNextPlayerSeason(career) {
  const p = career.player;
  const club = getTeam(career.clubId) || TEAMS[0];
  evaluateSeasonEndMilestones(career);
  updateEcosystemSeasonEnd(career);
  career.history.push({
    season: career.season,
    clubName: club.name,
    apps: p.seasonStats.apps,
    goals: p.seasonStats.goals,
    assists: p.seasonStats.assists,
    avgRating: p.seasonStats.avgRating,
    ovrEnd: p.ovr,
  });
  career.season += 1;
  career.week = 1;
  career.trainedThisWeek = false;
  career.calendarTransition = null;
  p.age += 1;
  p.fitness = 100;
  p.injuryWeeks = 0;
  p.injuryName = '';
  if (p.age >= 32) {
    if (p.attrs.ritmo > 42 && Math.random() < 0.7) p.attrs.ritmo -= 1;
    if (p.attrs.aceleracion > 42 && Math.random() < 0.65) p.attrs.aceleracion -= 1;
    if (p.attrs.resistencia > 45 && p.age >= 33 && Math.random() < 0.7) p.attrs.resistencia -= 1;
    p.ovr = computePlayerOvr(p.attrs, p.pos);
    p.marketValue = calcMarketValue(p.ovr, p.age, p.form);
  }
  p.seasonStats = {
    apps: 0, goals: 0, assists: 0, passes: 0, dribbles: 0,
    tackles: 0, shots: 0, yellowCards: 0, redCards: 0, cleanSheets: 0, saves: 0,
    ratingSum: 0, avgRating: 0,
  };
  career.contract.yearsLeft = Math.max(0, (career.contract.yearsLeft ?? 1) - 1);
  if (career.contract.yearsLeft === 1) {
    career.news.unshift({ week: 1, text: `⚠ Entras en el último año de contrato con ${club.name}. Renueva o escucha ofertas en Mercado.` });
  } else if (career.contract.yearsLeft === 0) {
    career.news.unshift({ week: 1, text: `📋 ¡Tu contrato venció! Puedes renovar con ${club.name} o aceptar una oferta libre en Mercado.` });
    generateMarketOffers(career, 'transfer', 2);
  }
  career.offers = (career.offers || []).filter((o) => o.expiresWeek >= 1);
  career.objectives = generateSeasonObjectives(p);
  career.fixtures = buildSeasonCalendar(career.clubId, career.season);
  ensureContinentalState(career, true);
  career.news.unshift({ week: 1, text: `Inicio de la Temporada ${career.season} con ${club.name}.` });
  if (p.age >= 34) {
    queueNarrativeMilestone(career, { edadRetiroMin: p.age });
  }
  if (p.age >= 36) {
    career.news.unshift({
      week: 1,
      text: `🏁 Con ${p.age} años entras en la recta final de tu carrera. Puedes anunciar tu retiro y ver tu Pantalla de Legado cuando quieras.`,
    });
  }
  savePlayerCareer(career);
}

/** Estado de sesiones de entrenamiento disponibles en la semana actual (máx. 2 por día/semana). */
export function getDailyTrainingState(career) {
  const max = 2;
  const injured = (career?.player?.injuryWeeks || 0) > 0;
  const week = career?.week || 1;
  if (!career._trainState || career._trainState.week !== week) {
    career._trainState = { week, used: 0 };
  }
  const used = Math.max(0, Number(career._trainState.used) || 0);
  const remaining = Math.max(0, max - used);
  return {
    used,
    max,
    remaining,
    injured,
    canTrain: !injured && remaining > 0,
  };
}

/** Consume un cupo de entrenamiento de la semana actual. */
export function consumeTrainingSlot(career) {
  const st = getDailyTrainingState(career);
  if (st.injured) return { ok: false, used: st.used, remaining: 0, msg: 'Estás lesionado y no puedes entrenar hoy.' };
  if (st.remaining <= 0) {
    return { ok: false, used: st.used, remaining: 0, msg: `Límite diario alcanzado (${st.used}/${st.max}).` };
  }
  career._trainState.used = st.used + 1;
  const used = career._trainState.used;
  return { ok: true, used, remaining: Math.max(0, st.max - used), msg: '' };
}

/** Determina si el jugador es titular o suplente según confianza del DT y forma física. */
export function getMatchdayStatus(career, _fx) {
  const trust = career?.narrative?.meters?.coachTrust ?? 64;
  const fitness = career?.player?.fitness ?? 80;
  const isSub = trust < 48 || fitness < 48;
  if (!isSub) {
    return { code: 'titular', label: 'TITULAR', entryMinute: 0, subObjective: null };
  }
  return {
    code: 'suplente',
    label: 'SUPLENTE',
    entryMinute: 62,
    subObjective: 'Cambia el partido entrando desde el banco',
  };
}

/** Marcador inicial realista cuando el jugador entra como suplente en el segundo tiempo. */
export function buildSubstituteScoreline(career, fx, _entryMinute = 62) {
  const seed = Math.abs(((career?.week || 1) * 13 + (fx?.week || 1) * 7) % 100);
  if (seed < 30) return { scoreFor: 0, scoreAgainst: 1 };
  if (seed < 58) return { scoreFor: 1, scoreAgainst: 1 };
  if (seed < 80) return { scoreFor: 0, scoreAgainst: 0 };
  return { scoreFor: 1, scoreAgainst: 0 };
}

