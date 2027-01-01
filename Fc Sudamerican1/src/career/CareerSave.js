// Módulo CareerSave: persistencia local (localStorage + exportar/importar JSON),
// calendario ESTRICTAMENTE de tu propia liga (sin mezclar países), tabla de
// posiciones en vivo, clasificación Top 3 a copas regionales, ascensos/descensos
// con ligas reales de Segunda División y avance semanal.

import {
  TEAMS, FIRST_DIV_LEAGUES, getLeague, getParentLeague, getChildLeague,
  getTeam, getTeamRegion, getLeagueTier, teamsByLeague,
} from '../data/TeamsData.js';
import { clamp } from '../core/MathUtils.js';
import { createPlayerProfile, computePlayerOvr, calcMarketValue, defaultDevTraitForPos } from './PlayerCreator.js';
import {
  generateSeasonObjectives, evaluateMatchPerformance, createMatchObjective, ensureMatchObjective, resolveMatchObjective,
  ensureLoadState, decayWeeklyLoad, clearMentor,
} from './ProgressionSystem.js';
import { createInitialContract, tickMarketOffers, generateMarketOffers, tickLoanStatus, ensureClubRelations } from './TransferMarket.js';
import { ensureNarrativeState, recordMatchNarrative, evaluateSeasonEndMilestones, queueNarrativeMilestone, decayFameAndReputation } from './NarrativeSystem.js';
import { ensureOffPitchState, tickOffPitchWeek } from './OffPitchSystem.js';
import { getCareerGearBonuses } from './CareerGearSystem.js';
import { ensureSkillTreeState } from './SkillTree.js';
import { ensureEcosystemState, syncEcosystemOnTransfer, updateEcosystemAfterMatch, updateEcosystemSeasonEnd } from './LeagueEcosystem.js';
import { ensureNationalTeamState, checkNationalCallup, NATIONAL_WINDOW_WEEKS } from './NationalTeam.js';
import { ensureContinentalState, checkContinentalMatch, resolveCupByLeagueRank, getRegionalCupPair, getContinentalScheduleSlots } from './ContinentalCups.js';

export const LEAGUE_SEASON_MATCHDAYS = 40;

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

/** Inicializa o devuelve el mapa de planteles por división (Primera y Segunda) de un país. */
export function ensureLeagueRosters(career) {
  if (!career) return null;
  if (!career.leagueRosters) career.leagueRosters = {};
  if (!career.clubTierOverride) career.clubTierOverride = {};
  const assigned = new Set();
  for (const ids of Object.values(career.leagueRosters)) {
    if (Array.isArray(ids)) ids.forEach((id) => assigned.add(id));
  }
  for (const lg1 of FIRST_DIV_LEAGUES) {
    const lg2 = getChildLeague(lg1.id);
    if (!career.leagueRosters[lg1.id]) {
      career.leagueRosters[lg1.id] = teamsByLeague(lg1.id).map((t) => t.id);
      career.leagueRosters[lg1.id].forEach((id) => assigned.add(id));
    } else {
      for (const t of teamsByLeague(lg1.id)) {
        if (!assigned.has(t.id)) { career.leagueRosters[lg1.id].push(t.id); assigned.add(t.id); }
      }
    }
    if (lg2) {
      if (!career.leagueRosters[lg2.id]) {
        career.leagueRosters[lg2.id] = teamsByLeague(lg2.id).map((t) => t.id);
        career.leagueRosters[lg2.id].forEach((id) => assigned.add(id));
      } else {
        for (const t of teamsByLeague(lg2.id)) {
          if (!assigned.has(t.id)) { career.leagueRosters[lg2.id].push(t.id); assigned.add(t.id); }
        }
      }
    }
  }
  return career.leagueRosters;
}

/** Devuelve la liga activa actual (id, nombre, tier, clubIds) del club del usuario. */
export function getClubCurrentLeague(career, clubId = career?.clubId) {
  const club = getTeam(clubId);
  if (!club) return { id: 'arg', name: 'Liga Profesional', tier: 1, region: 'sa', clubIds: [], parentId: null, childId: 'arg2' };
  const rosters = career ? ensureLeagueRosters(career) : null;
  if (rosters) {
    for (const [lgId, ids] of Object.entries(rosters)) {
      if (ids.includes(clubId)) {
        const lg = getLeague(lgId);
        return {
          id: lgId,
          name: lg?.name || club.league,
          country: lg?.country || club.country,
          tier: lg?.tier || 1,
          region: lg?.region || getTeamRegion(club),
          clubIds: [...ids],
          parentId: lg?.parentLeagueId || null,
          childId: lg?.childLeagueId || null,
        };
      }
    }
  }
  const lg = getLeague(club.leagueId);
  return {
    id: club.leagueId,
    name: lg?.name || club.league,
    country: lg?.country || club.country,
    tier: getLeagueTier(club),
    region: getTeamRegion(club),
    clubIds: teamsByLeague(club.leagueId).map((t) => t.id),
    parentId: lg?.parentLeagueId || null,
    childId: lg?.childLeagueId || null,
  };
}

/** Inicializa o normaliza la tabla de posiciones de la liga actual. */
export function ensurePlayerLeagueTable(career, forceReset = false) {
  if (!career) return {};
  const lgInfo = getClubCurrentLeague(career);
  if (!career.leagueTable || forceReset || career.leagueTableLeagueId !== lgInfo.id || career.leagueTableSeason !== career.season) {
    career.leagueTable = {};
    career.leagueTableLeagueId = lgInfo.id;
    career.leagueTableSeason = career.season || 1;
    for (const id of lgInfo.clubIds) {
      career.leagueTable[id] = { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
    }
  } else {
    for (const id of lgInfo.clubIds) {
      if (!career.leagueTable[id]) career.leagueTable[id] = { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
    }
  }
  return career.leagueTable;
}

function addTableResult(row, gf, ga) {
  row.p += 1;
  row.gf += gf;
  row.ga += ga;
  if (gf > ga) { row.w += 1; row.pts += 3; }
  else if (gf < ga) { row.l += 1; }
  else { row.d += 1; row.pts += 1; }
}

/** Actualiza la tabla de posiciones tras jugar/simular un partido y simula la fecha del resto de tu liga. */
export function updatePlayerLeagueTableAfterMatch(career, fx, scoreFor, scoreAgainst) {
  const table = ensurePlayerLeagueTable(career);
  const lgInfo = getClubCurrentLeague(career);
  if (table[career.clubId]) addTableResult(table[career.clubId], scoreFor, scoreAgainst);
  if (fx?.opponentId && table[fx.opponentId]) addTableResult(table[fx.opponentId], scoreAgainst, scoreFor);

  // Simular partidos entre los demás clubes de TU MISMA liga esta fecha
  const others = lgInfo.clubIds.filter((id) => id !== career.clubId && id !== fx?.opponentId)
    .sort(() => Math.random() - 0.5);
  for (let i = 0; i + 1 < others.length; i += 2) {
    const a = getTeam(others[i]);
    const b = getTeam(others[i + 1]);
    if (!a || !b) continue;
    const diff = ((a.ovr || 75) - (b.ovr || 75)) * 0.08 + 0.25;
    const ga = clamp(Math.round(Math.max(0, 1.25 + diff + (Math.random() - 0.38) * 2.1)), 0, 5);
    const gb = clamp(Math.round(Math.max(0, 1.15 - diff + (Math.random() - 0.38) * 2.1)), 0, 5);
    addTableResult(table[a.id], ga, gb);
    addTableResult(table[b.id], gb, ga);
  }
}

/** Devuelve la tabla ordenada con zonas de Copa Internacional, Ascenso y Descenso. */
export function getSortedPlayerLeagueTable(career) {
  const table = ensurePlayerLeagueTable(career);
  const lgInfo = getClubCurrentLeague(career);
  const rows = lgInfo.clubIds
    .map((id) => table[id] || { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 })
    .sort((a, b) => (b.pts - a.pts) || ((b.gf - b.ga) - (a.gf - a.ga)) || (b.gf - a.gf) || ((getTeam(b.id)?.ovr || 0) - (getTeam(a.id)?.ovr || 0)));
  const n = rows.length;
  const { topCup, subCup } = getRegionalCupPair(lgInfo.region);
  return rows.map((r, i) => {
    const pos = i + 1;
    const t = getTeam(r.id);
    let zone = '';
    let zoneLabel = '';
    if (lgInfo.tier === 1) {
      if (pos <= 2) { zone = 'top_cup'; zoneLabel = topCup.shortName; }
      else if (pos === 3) { zone = 'sub_cup'; zoneLabel = subCup.shortName; }
      else if (n >= 5 && pos > n - 2) { zone = 'relegation'; zoneLabel = 'Descenso'; }
    } else if (pos <= 2) {
      zone = 'promotion';
      zoneLabel = 'Ascenso';
    }
    return {
      ...r,
      pos,
      gd: r.gf - r.ga,
      name: t?.name || r.id,
      short: t?.short || r.id.toUpperCase(),
      isSelf: r.id === career.clubId,
      zone,
      zoneLabel,
    };
  });
}

/**
 * Construye el calendario jugando EXCLUSIVAMENTE contra rivales de TU MISMA LIGA/DIVISIÓN.
 * Si la liga tiene menos de 10 equipos, juega ida y vuelta (local y visitante).
 */
export function buildSeasonCalendar(clubId, season = 1, startWeek = 1, maxFixtures = null, career = null) {
  const club = getTeam(clubId);
  const lgInfo = getClubCurrentLeague(career, clubId);
  const region = lgInfo.region;
  const leagueIds = lgInfo.clubIds.length ? lgInfo.clubIds : teamsByLeague(club?.leagueId).map((t) => t.id);
  const sameLeague = leagueIds
    .filter((id) => id !== clubId)
    .map((id) => getTeam(id))
    .filter(Boolean);

  const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
  const firstLegBase = shuffle(sameLeague);
  // Temporada oficial de 40 fechas: ida y vuelta completa (38 fechas con 20 clubes) + 2 jornadas especiales
  const firstLeg = firstLegBase.map((t, i) => ({ opp: t, home: i % 2 === 0 }));
  const secondLeg = shuffle(firstLeg).map((m) => ({ opp: m.opp, home: !m.home }));
  let schedule = [...firstLeg, ...secondLeg];

  const targetLen = maxFixtures || LEAGUE_SEASON_MATCHDAYS;
  let extraIdx = 0;
  const rivalsPool = [...sameLeague].sort((a, b) => (b.ovr || 0) - (a.ovr || 0));
  while (schedule.length < targetLen && rivalsPool.length > 0) {
    const opp = rivalsPool[extraIdx % rivalsPool.length];
    schedule.push({ opp, home: extraIdx % 2 === 0, special: true });
    extraIdx += 1;
  }
  if (schedule.length > targetLen) {
    schedule = schedule.slice(0, targetLen);
  }
  const tierTag = lgInfo.tier === 2 ? '2.ª Div.' : '1.ª Div.';

  return schedule.map(({ opp, home, special }, idx) => {
    const month = getFixtureMonth(region, idx, schedule.length);
    const week = startWeek + idx;
    const tag = special ? ' · Jornada Especial' : '';
    return {
      week,
      month,
      region,
      leagueId: lgInfo.id,
      opponentId: opp.id,
      opponentName: opp.name,
      opponentShort: opp.short,
      opponentOvr: opp.ovr,
      home,
      special: !!special,
      played: false,
      scoreFor: null,
      scoreAgainst: null,
      rating: null,
      goals: 0,
      assists: 0,
      matchObjective: createMatchObjective(idx, career, { opponentId: opp.id, opponentShort: opp.short, opponentOvr: opp.ovr }),
      label: `Fecha ${idx + 1}/${schedule.length} · ${month} · ${lgInfo.name} (${tierTag})${tag}${season > 1 ? ` · T${season}` : ''}`,
    };
  });
}

/**
 * Reconstruye el calendario al aceptar un traspaso o finalizar una cesión,
 * siempre jugando contra los clubes de la nueva liga.
 */
export function rebuildFixturesOnTransfer(career, prevClubId, newClubId) {
  const prevRegion = getTeamRegion(prevClubId);
  const newClub = getTeam(newClubId);
  const newRegion = getTeamRegion(newClub);
  const played = (career.fixtures || []).filter((f) => f.played);
  const lgInfo = getClubCurrentLeague(career, newClubId);

  if (prevRegion !== newRegion || lgInfo.id !== career.leagueTableLeagueId) {
    career.week = 1;
    career.nextCupQualification = null;
    career.fixtures = buildSeasonCalendar(newClubId, career.season, 1, null, career);
    ensurePlayerLeagueTable(career, true);
    ensureContinentalState(career, true);
    const fromWin = getSeasonWindowInfo(prevRegion).windowLabel;
    const toWin = getSeasonWindowInfo(newRegion).windowLabel;
    career.calendarTransition = prevRegion !== newRegion
      ? { from: fromWin, to: toWin, clubName: newClub?.name || '' }
      : null;
    career.news.unshift({
      week: 1,
      text: `Nuevo desafío en ${lgInfo.name} (${lgInfo.tier === 2 ? '2.ª Div.' : '1.ª Div.'}) con ${newClub?.name || ''} (${career.fixtures.length} fechas).`,
    });
    syncEcosystemOnTransfer(career, prevClubId, newClubId);
    return { crossRegion: prevRegion !== newRegion, fixtureCount: career.fixtures.length, window: toWin };
  }

  const remainingCount = Math.max(6, (career.fixtures?.length || 14) - played.length);
  const startWeek = (played.length ? played[played.length - 1].week : 0) + 1;
  const fresh = buildSeasonCalendar(newClubId, career.season, startWeek, remainingCount, career);
  career.fixtures = [...played, ...fresh];
  career.week = startWeek;
  career.calendarTransition = null;
  career.news.unshift({
    week: career.week,
    text: `Calendario actualizado en ${lgInfo.name}: ${fresh.length} fechas por disputar.`,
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
    fixtures: [],
    history: [],
    news: [
      { week: 1, text: `¡Comienza tu carrera profesional en ${club.name} (${club.league})!` },
    ],
  };
  ensureLeagueRosters(career);
  career.fixtures = buildSeasonCalendar(club.id, 1, 1, null, career);
  ensurePlayerLeagueTable(career, true);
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
  if (!data.player.devTrait) data.player.devTrait = defaultDevTraitForPos(data.player.pos || 'CAM');
  if (!data.player.attrProgress || typeof data.player.attrProgress !== 'object') data.player.attrProgress = {};
  ensureLoadState(data.player);
  if (data.player.mentor && data.player.mentor.clubId !== data.clubId) data.player.mentor = null;
  data.fixtures.forEach((fixture, index) => ensureMatchObjective(fixture, index, data));
  if (!Array.isArray(data.news)) data.news = [];
  if (!Array.isArray(data.history)) data.history = [];
  if (!Array.isArray(data.offers)) data.offers = [];
  if (!Array.isArray(data.transferHistory)) data.transferHistory = [];
  if (!data.contract) data.contract = createInitialContract(data.clubId, data.player.wageK || 5, 2, data.season || 1);
  ensureClubRelations(data);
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
  ensureLeagueRosters(data);
  ensurePlayerLeagueTable(data);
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
  } catch { /* ignorar */ }
}

export function exportCareerJSON(career) {
  return JSON.stringify(career, null, 2);
}

export function importCareerJSON(jsonStr) {
  try {
    const parsed = JSON.parse(jsonStr);
    const ok = normalizeLoadedCareer(parsed);
    if (!ok) return { ok: false, msg: 'El archivo JSON no contiene una carrera válida.' };
    savePlayerCareer(ok);
    return { ok: true, career: ok, msg: 'Carrera importada correctamente.' };
  } catch {
    return { ok: false, msg: 'Error al leer el archivo JSON.' };
  }
}

export function getNextFixture(career) {
  return (career?.fixtures || []).find((f) => !f.played) || null;
}

/**
 * Construye la agenda cronológica unificada mezclando en orden exacto:
 * Copa Continental (semanas 10/20/32) -> Selección Nacional (ventanas 6/13/18/25/30/36) -> Liga (40 fechas).
 */
export function getUnifiedMatchSchedule(career) {
  if (!career) return [];
  const items = [];
  const club = getTeam(career.clubId) || TEAMS[0];
  const region = getTeamRegion(club);
  const totalFx = (career.fixtures || []).length || LEAGUE_SEASON_MATCHDAYS;

  // 1. Partidos de Liga (40 fechas)
  (career.fixtures || []).forEach((f, idx) => {
    const mo = f.month || getFixtureMonth(region, idx, totalFx);
    items.push({
      uid: `lg-${f.week}-${idx}`,
      type: 'league',
      badge: 'LIGA',
      priority: 3,
      week: f.week,
      month: mo,
      home: f.home,
      opponentShort: f.opponentShort,
      opponentName: f.opponentName,
      title: `Fecha ${idx + 1}/${totalFx} vs ${f.opponentShort}`,
      played: !!f.played,
      resultText: f.played ? `${f.scoreFor}-${f.scoreAgainst}${f.rating ? ` · ★${f.rating}` : ' · LES'}` : 'Pendiente',
      fixture: f,
    });
  });

  // 2. Eliminatorias de Copa Continental (si está clasificado)
  const ct = ensureContinentalState(career);
  if (ct?.qualified) {
    const slots = getContinentalScheduleSlots();
    const cupHist = (ct.history || []).filter((h) => h.season === career.season);
    slots.forEach((slot) => {
      const done = cupHist.find((h) => h.roundName === slot.name);
      const isPending = ct.pendingTie && ct.pendingTie.round === slot.round;
      const mo = getFixtureMonth(region, Math.min(totalFx - 1, Math.max(0, slot.week - 1)), totalFx);
      items.push({
        uid: `cup-${slot.round}`,
        type: 'cup',
        badge: 'COPA',
        priority: 1,
        week: slot.week,
        month: mo,
        home: true,
        opponentShort: isPending ? ct.pendingTie.opponentShort : (done ? done.opponent : 'Por definir'),
        opponentName: isPending ? ct.pendingTie.opponentName : (done ? done.opponent : slot.name),
        title: `${ct.cupName} · ${slot.name}`,
        played: !!done,
        isPending: !!isPending,
        resultText: done ? `${done.score} (${done.won ? 'PASS' : 'ELIM'})` : (isPending ? '¡JUGAR AHORA!' : 'Programado'),
        tie: isPending ? ct.pendingTie : null,
      });
    });
  }

  // 3. Ventanas de Selección Nacional
  const nt = ensureNationalTeamState(career);
  if (nt) {
    const pendingEv = nt.pendingEvent;
    const natWeekPending = pendingEv ? Math.max(career.week || 1, pendingEv.week || career.week || 1) : null;
    if (pendingEv) {
      const mo = getFixtureMonth(region, Math.min(totalFx - 1, Math.max(0, natWeekPending - 1)), totalFx);
      items.push({
        uid: `nat-pending`,
        type: 'national',
        badge: 'SELECCIÓN',
        priority: 2,
        week: natWeekPending,
        month: mo,
        home: pendingEv.home !== false,
        opponentShort: pendingEv.opponentShort || pendingEv.opponent,
        opponentName: pendingEv.opponent,
        title: `${nt.country} · ${pendingEv.label}`,
        played: false,
        isPending: true,
        resultText: '¡CONVOCADO!',
        event: pendingEv,
      });
    }
    const qualPlayed = new Set((nt.qualifiers?.fixtures || []).filter((f) => f.played && (f.homeId === nt.teamId || f.awayId === nt.teamId)).map((f) => f.round));
    NATIONAL_WINDOW_WEEKS.forEach((wk, i) => {
      if (pendingEv && Math.abs(wk - natWeekPending) <= 1) return;
      const past = wk < (career.week || 1);
      if (past && qualPlayed.size <= i) return;
      const mo = getFixtureMonth(region, Math.min(totalFx - 1, Math.max(0, wk - 1)), totalFx);
      items.push({
        uid: `nat-win-${wk}`,
        type: 'national',
        badge: 'SELECCIÓN',
        priority: 2,
        week: wk,
        month: mo,
        home: i % 2 === 0,
        opponentShort: past ? 'DISPUTADA' : 'Fecha Int.',
        opponentName: `Ventana Selección ${i + 1}`,
        title: `${nt.country} · Ventana Internacional ${i + 1}`,
        played: past,
        isPending: false,
        resultText: past ? 'Completada' : 'Programada',
      });
    });
  }

  items.sort((a, b) => (a.week - b.week) || (a.priority - b.priority));

  // Marcar exactamente el primer compromiso pendiente como SIGUIENTE
  let markedNext = false;
  for (const it of items) {
    it.isNext = false;
    if (!it.played && !markedNext && (it.isPending || it.type === 'league')) {
      it.isNext = true;
      markedNext = true;
    }
  }
  return items;
}

/** Devuelve el próximo partido exacto (Copa > Selección > Liga) en orden cronológico. */
export function getNextOrderedMatch(career) {
  const list = getUnifiedMatchSchedule(career);
  return list.find((it) => it.isNext) || null;
}

/** Simulación rápida de un partido del calendario con rendimiento coherente al jugador y club. */
export function simulateNextFixture(career) {
  const fx = getNextFixture(career);
  if (!fx) return null;
  const p = career.player;
  const club = getTeam(career.clubId) || TEAMS[0];
  const opp = getTeam(fx.opponentId) || TEAMS[1];

  const gearBon = getCareerGearBonuses(career);
  const myPow = club.ovr + (fx.home ? 2.5 + (gearBon.homeBonus || 0) : 0) + (p.injuryWeeks > 0 ? -2.2 : (p.ovr - club.ovr) * 0.25);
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
      ? clamp(Math.round(((cleanSheet ? 3 : 2) + Math.random() * 4.5 + (p.ovr - 72) * 0.08 - scoreAgainst * 0.45) * (1 + (gearBon.gkSaveBonus || 0))), 1, 12)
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
      minutes: 90,
      tacklesReceived: Math.round((isDef ? 1.5 : 0.8) + Math.random() * (isDef ? 3 : 2)),
      opponentOvr: opp.ovr,
      opponentId: opp.id,
      result,
      simulated: true,
    });
  } else {
    decayWeeklyLoad(p, true, career.week);
    career.news.unshift({ week: career.week, text: `Te perdiste el partido ante ${opp.short} por lesión (${p.injuryName}).` });
  }

  const objective = resolveMatchObjective(career, fx, perf);
  fx.played = true;
  fx.scoreFor = scoreFor;
  fx.scoreAgainst = scoreAgainst;
  fx.goals = perf.goals;
  fx.assists = perf.assists;
  fx.rating = perf.rating || null;

  updatePlayerLeagueTableAfterMatch(career, fx, scoreFor, scoreAgainst);
  recordMatchNarrative(career, fx, perf, result);
  updateEcosystemAfterMatch(career, fx, perf, result);
  advanceCareerWeek(career, perf);
  savePlayerCareer(career);
  return { fx, perf, result, objective };
}

/** Avanza 1 semana tras jugar o simular un partido. */
export function advanceCareerWeek(career, perf = null) {
  const p = career.player;
  career.week += 1;
  career.trainedThisWeek = false;
  tickOffPitchWeek(career, perf);
  if (p.injuryWeeks > 0) {
    decayWeeklyLoad(p, true, career.week);
    decayFameAndReputation(career, null);
    p.injuryWeeks -= 1;
    if (p.injuryWeeks === 0) {
      p.injuryName = '';
      p.fitness = Math.max(p.fitness, 72);
      career.news.unshift({ week: career.week, text: '¡Alta médica! Estás listo para volver a jugar.' });
    }
  } else {
    p.fitness = clamp(p.fitness + 8, 12, 100);
    decayWeeklyLoad(p, false, career.week);
    if (!perf || !perf.rating) decayFameAndReputation(career, null);
  }
  tickLoanStatus(career, perf);
  tickMarketOffers(career);
  checkNationalCallup(career);
  checkContinentalMatch(career);
}

/**
 * Resuelve ascensos y descensos entre Primera y Segunda División del mismo país
 * y define clasificación estricta Top 3 a copas internacionales.
 */
function resolveLeagueMovementsAndQualification(career) {
  const rosters = ensureLeagueRosters(career);
  const lgInfo = getClubCurrentLeague(career);
  const tableRows = getSortedPlayerLeagueTable(career);
  const myRow = tableRows.find((r) => r.isSelf);
  const myRank = myRow?.pos || tableRows.length || 1;
  const champion = tableRows[0] || null;
  const top3 = tableRows.slice(0, 3);
  const pairedLg = lgInfo.tier === 1 ? getChildLeague(lgInfo.id) : getParentLeague(lgInfo.id);

  let relegatedIds = [];
  let promotedIds = [];
  let userMoved = null; // 'promoted' | 'relegated' | null

  if (pairedLg && rosters[lgInfo.id] && rosters[pairedLg.id]) {
    const swapCount = Math.min(2, Math.floor(rosters[lgInfo.id].length / 2), Math.floor(rosters[pairedLg.id].length / 2));
    if (swapCount > 0) {
      if (lgInfo.tier === 1) {
        // Primera División: últimos 2 descienden, top 2 de Segunda ascienden
        relegatedIds = tableRows.slice(-swapCount).map((r) => r.id);
        promotedIds = [...rosters[pairedLg.id]]
          .sort((a, b) => ((getTeam(b)?.ovr || 0) - (getTeam(a)?.ovr || 0)) + (Math.random() - 0.5) * 6)
          .slice(0, swapCount);
        rosters[lgInfo.id] = rosters[lgInfo.id].filter((id) => !relegatedIds.includes(id)).concat(promotedIds);
        rosters[pairedLg.id] = rosters[pairedLg.id].filter((id) => !promotedIds.includes(id)).concat(relegatedIds);
        if (relegatedIds.includes(career.clubId)) userMoved = 'relegated';
      } else {
        // Segunda División: top 2 ascienden, últimos 2 de Primera descienden
        promotedIds = tableRows.slice(0, swapCount).map((r) => r.id);
        relegatedIds = [...rosters[pairedLg.id]]
          .sort((a, b) => ((getTeam(a)?.ovr || 0) - (getTeam(b)?.ovr || 0)) + (Math.random() - 0.5) * 6)
          .slice(0, swapCount);
        rosters[lgInfo.id] = rosters[lgInfo.id].filter((id) => !promotedIds.includes(id)).concat(relegatedIds);
        rosters[pairedLg.id] = rosters[pairedLg.id].filter((id) => !relegatedIds.includes(id)).concat(promotedIds);
        if (promotedIds.includes(career.clubId)) userMoved = 'promoted';
      }
      for (const id of promotedIds) career.clubTierOverride[id] = 1;
      for (const id of relegatedIds) career.clubTierOverride[id] = 2;
    }
  }

  // Clasificación a copa internacional para la PRÓXIMA temporada (Top 3 de Primera exclusivamente)
  const nextTier = userMoved === 'promoted' ? 1 : userMoved === 'relegated' ? 2 : lgInfo.tier;
  const qual = (lgInfo.tier === 1 && userMoved !== 'relegated')
    ? resolveCupByLeagueRank(career.clubId, myRank, 1)
    : {
      qualified: false,
      cup: null,
      rank: myRank,
      reason: userMoved === 'promoted'
        ? `¡Ascendiste a Primera! Termina en el Top 3 la próxima temporada para clasificar a copa internacional.`
        : userMoved === 'relegated'
          ? `Descendiste a ${pairedLg?.name || 'Segunda División'}. Lucha por el ascenso a Primera.`
          : `Juegas en ${lgInfo.name} (${nextTier === 2 ? 'Segunda' : 'Primera'}). Top 3 de Primera clasifica a copas.`,
    };

  return {
    season: career.season,
    leagueName: lgInfo.name,
    tier: lgInfo.tier,
    myRank,
    champion: champion ? { id: champion.id, name: champion.name, pts: champion.pts } : null,
    top3: top3.map((r) => ({ id: r.id, name: r.name, pos: r.pos, pts: r.pts })),
    relegated: relegatedIds.map((id) => getTeam(id)?.name || id),
    promoted: promotedIds.map((id) => getTeam(id)?.name || id),
    userMoved,
    qualification: qual,
  };
}

/** Cierra la temporada y genera la siguiente preservando progresión, contrato, descensos/ascensos e historial. */
export function startNextPlayerSeason(career) {
  const p = career.player;
  const club = getTeam(career.clubId) || TEAMS[0];
  const outcome = resolveLeagueMovementsAndQualification(career);
  career.lastSeasonOutcome = outcome;

  evaluateSeasonEndMilestones(career);
  updateEcosystemSeasonEnd(career);
  career.history.push({
    season: career.season,
    clubName: club.name,
    leagueName: outcome.leagueName,
    rank: outcome.myRank,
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
  career.nextCupQualification = {
    season: career.season,
    qualified: !!outcome.qualification.qualified,
    cupId: outcome.qualification.cup?.id || null,
    rank: outcome.myRank,
    reason: outcome.qualification.reason,
  };

  p.age += 1;
  p.fitness = 100;
  p.injuryWeeks = 0;
  p.injuryName = '';
  p.loadState = { weeklyLoad: 0, consecutiveMatches: 0, highIntensityMins: 0, tacklesReceived: 0, lastInjuryRisk: 0, lastRestWeek: 0 };
  if (p.age >= 32) {
    if (p.attrs.ritmo > 42 && Math.random() < 0.7) p.attrs.ritmo -= 1;
    if (p.attrs.aceleracion > 42 && Math.random() < 0.65) p.attrs.aceleracion -= 1;
    if (p.attrs.resistencia > 45 && p.age >= 33 && Math.random() < 0.7) p.attrs.resistencia -= 1;
    p.ovr = computePlayerOvr(p.attrs, p.pos);
    p.marketValue = calcMarketValue(p.ovr, p.age, p.form, career.season || 1);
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

  const nextLg = getClubCurrentLeague(career);
  career.offers = (career.offers || []).filter((o) => o.expiresWeek >= 1);
  career.objectives = generateSeasonObjectives(p);
  career.fixtures = buildSeasonCalendar(career.clubId, career.season, 1, null, career);
  ensurePlayerLeagueTable(career, true);
  ensureContinentalState(career, true);

  if (outcome.userMoved === 'promoted') {
    career.news.unshift({ week: 1, text: `🎉 ¡ASCENSO! ${club.name} sube a ${nextLg.name} (Primera División).` });
  } else if (outcome.userMoved === 'relegated') {
    career.news.unshift({ week: 1, text: `🔻 DESCENSO: ${club.name} bajó a ${nextLg.name} (Segunda División). ¡A volver a Primera!` });
  }
  career.news.unshift({ week: 1, text: `T${career.season} · ${nextLg.name}: ${outcome.qualification.reason}` });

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

/** Estado real de convocatoria (titular / suplente / no convocado) para el día de partido. */
export function getMatchdayStatus(career, fx = null) {
  const nextFx = fx || getNextFixture(career);
  const injured = (career?.player?.injuryWeeks || 0) > 0;
  const fitness = Number(career?.player?.fitness ?? 100);
  const status = career?.ecosystem?.squadStatus || 'titular';
  const wk = Number(nextFx?.week || career?.week || 1);
  const sn = Number(career?.season || 1);
  const roll = Math.abs((sn * 31 + wk * 17) % 100);

  if (!nextFx || injured) {
    return {
      hasFixture: !!nextFx,
      fixture: nextFx,
      injured,
      fitness,
      canPlay: false,
      fatigueWarning: fitness < 45,
      code: injured ? 'lesionado' : 'sin_partido',
      label: injured ? 'LESIONADO' : 'SIN PARTIDO',
      entryMinute: 0,
      subObjective: null,
    };
  }

  let code = 'titular';
  if (status === 'banquillo') code = 'suplente';
  else if (status === 'rotacion') code = (fitness < 58 || roll >= 62) ? 'suplente' : 'titular';
  else if (status === 'estrella' || status === 'titular') code = fitness < 36 ? 'suplente' : 'titular';

  const entryMinute = code === 'suplente' ? (58 + (roll % 17)) : 0;
  const subObjective = code === 'suplente'
    ? { label: 'Entra e impacta: gol o asistencia', target: 'ga' }
    : null;

  return {
    hasFixture: true,
    fixture: nextFx,
    injured: false,
    fitness,
    canPlay: true,
    fatigueWarning: fitness < 45,
    code,
    label: code === 'suplente' ? `SUPLENTE (min. ${entryMinute}')` : 'TITULAR',
    entryMinute,
    subObjective,
  };
}

/** Construye un marcador coherente al simular en vivo o ser suplente. */
export function buildSubstituteScoreline(career, fx, playerGoals = 0, playerAssists = 0) {
  const club = getTeam(career?.clubId) || TEAMS[0];
  const opp = getTeam(fx?.opponentId) || TEAMS[1];
  const myPow = (club.ovr || 76) + (fx?.home ? 2.2 : 0);
  const oppPow = (opp.ovr || 76) + (fx?.home ? 0 : 2.2);
  const diff = (myPow - oppPow) * 0.08;
  const baseFor = clamp(Math.round(Math.max(0, 1.2 + diff + (Math.random() - 0.35) * 2.2)), 0, 5);
  const scoreFor = Math.max(baseFor, (playerGoals || 0) + (playerAssists || 0) > 0 ? Math.max(playerGoals || 0, (playerAssists || 0) + 1) : 0);
  const scoreAgainst = clamp(Math.round(Math.max(0, 1.15 - diff + (Math.random() - 0.38) * 2.1)), 0, 5);
  return { scoreFor, scoreAgainst };
}
