// Módulo CareerSave: persistencia local (localStorage + exportar/importar JSON),
// calendario de temporada, simulación rápida y avance semanal.

import { TEAMS, SA_TEAMS, EU_TEAMS, getTeam, getTeamRegion } from '../data/TeamsData.js';
import { clamp } from '../core/MathUtils.js';
import { createPlayerProfile, advanceScoutingReveal } from './PlayerCreator.js';
import {
  generateSeasonObjectives, evaluateMatchPerformance, createMatchObjective,
  createSubstituteObjective, ensureMatchObjective, resolveMatchObjective,
} from './ProgressionSystem.js';
import { createInitialContract, tickMarketOffers } from './TransferMarket.js';
import { ensureNarrativeState, recordMatchNarrative, evaluateSeasonEndMilestones, queueNarrativeMilestone } from './NarrativeSystem.js';
import { ensureOffPitchState, tickOffPitchWeek } from './OffPitchSystem.js';
import { ensureSkillTreeState } from './SkillTree.js';
import {
  ensureEcosystemState, updateEcosystemAfterMatch, updateEcosystemSeasonEnd,
  getRivalryInfo, getTeamChemistryBonus,
} from './LeagueEcosystem.js';
import { ensureNationalTeamState, checkNationalCallup } from './NationalTeam.js';
import { ensureContinentalState, checkContinentalMatch } from './ContinentalCups.js';
import { ensureLongTermGoals, updateLongTermGoals } from './CareerGoals.js';

const STORAGE_KEY = 'fc_sudamerican1_player_career_v1';
export const SAVE_VERSION = 2;

const SA_MONTHS = ['Feb', 'Feb', 'Mar', 'Mar', 'Abr', 'May', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Sep', 'Oct', 'Nov', 'Nov', 'Dic'];
const EU_MONTHS = ['Ago', 'Ago', 'Sep', 'Sep', 'Oct', 'Oct', 'Nov', 'Dic', 'Ene', 'Feb', 'Feb', 'Mar', 'Abr', 'Abr', 'May', 'May'];

export const MAX_TRAININGS_PER_DAY = 2;

const MONTH_NAMES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MONTH_FULL_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DAY_NAMES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export function toISODate(d) {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseISODate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return new Date(Date.UTC(2026, 1, 2));
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

export function addDaysISO(iso, days = 1) {
  const d = parseISODate(iso);
  d.setUTCDate(d.getUTCDate() + Math.round(days));
  return toISODate(d);
}

export function daysBetweenISO(fromIso, toIso) {
  const a = parseISODate(fromIso).getTime();
  const b = parseISODate(toIso).getTime();
  return Math.round((b - a) / 86400000);
}

export function formatCareerDate(iso, withYear = false) {
  const d = parseISODate(iso);
  const dn = DAY_NAMES[d.getUTCDay()];
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mo = MONTH_NAMES[d.getUTCMonth()];
  return withYear ? `${dn} ${dd} ${mo} ${d.getUTCFullYear()}` : `${dn} ${dd} ${mo}`;
}

export function getMonthFullName(monthIdx0) {
  return MONTH_FULL_NAMES[((monthIdx0 % 12) + 12) % 12];
}

export function getSeasonStartISO(region, season = 1) {
  const year = 2025 + Math.max(1, season);
  // Arranca un lunes para que los partidos caigan en fin de semana (sáb/dom)
  const base = region === 'eu' ? new Date(Date.UTC(year, 7, 3)) : new Date(Date.UTC(year, 1, 2));
  while (base.getUTCDay() !== 1) base.setUTCDate(base.getUTCDate() + 1);
  return toISODate(base);
}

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

export function buildSeasonCalendar(clubId, season = 1, startWeek = 1, maxFixtures = null, baseDateISO = null) {
  const club = getTeam(clubId);
  const region = getTeamRegion(club);
  const pool = region === 'eu' ? EU_TEAMS : SA_TEAMS;
  const sameLeague = pool.filter((t) => t.id !== clubId && t.leagueId === club?.leagueId)
    .sort(() => Math.random() - 0.5);
  const otherRegion = pool.filter((t) => t.id !== clubId && t.leagueId !== club?.leagueId)
    .sort(() => Math.random() - 0.5);
  const targetCount = maxFixtures ?? (region === 'eu' ? Math.max(14, sameLeague.length) : 16);
  const baseList = region === 'eu'
    ? (sameLeague.length >= targetCount ? sameLeague : [...sameLeague, ...sameLeague])
    : [...sameLeague, ...otherRegion];
  const others = baseList.slice(0, targetCount);
  const leagueTitle = club?.league || (region === 'eu' ? 'Liga Europea' : 'Liga Sudamericana');
  const startIso = baseDateISO || getSeasonStartISO(region, season);

  return others.map((opp, idx) => {
    const week = startWeek + idx;
    // Espacia partidos reales cada 7 días (o 10 días ocasionalmente para fecha FIFA), siempre en fin de semana
    const rawDate = addDaysISO(startIso, 5 + idx * 7 + (idx % 4 === 3 ? 1 : 0));
    const dObj = parseISODate(rawDate);
    const dow = dObj.getUTCDay();
    if (dow !== 0 && dow !== 6) dObj.setUTCDate(dObj.getUTCDate() + (6 - dow));
    const dateISO = toISODate(dObj);
    const month = MONTH_NAMES[dObj.getUTCMonth()];
    const dateLabel = formatCareerDate(dateISO, true);
    return {
      week,
      month,
      dateISO,
      dateLabel,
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
      matchStatus: null,
      matchObjective: createMatchObjective(idx),
      label: `Fecha ${week} · ${dateLabel} · ${leagueTitle}${season > 1 ? ` · T${season}` : ''}`,
    };
  });
}

/** Estado del límite diario de entrenamientos (máximo 2 sesiones por día). */
export function getDailyTrainingState(career) {
  if (!career) return { used: 0, max: MAX_TRAININGS_PER_DAY, remaining: MAX_TRAININGS_PER_DAY, canTrain: false, dateISO: '' };
  if (!career.currentDateISO) {
    const club = getTeam(career.clubId);
    career.currentDateISO = getSeasonStartISO(getTeamRegion(club), career.season || 1);
  }
  if (career.trainingDateISO !== career.currentDateISO) {
    career.trainingDateISO = career.currentDateISO;
    career.trainingsToday = 0;
  }
  const used = clamp(Math.round(Number(career.trainingsToday || 0)), 0, MAX_TRAININGS_PER_DAY);
  const injured = (career.player?.injuryWeeks || 0) > 0;
  return {
    used,
    max: MAX_TRAININGS_PER_DAY,
    remaining: Math.max(0, MAX_TRAININGS_PER_DAY - used),
    canTrain: !injured && used < MAX_TRAININGS_PER_DAY,
    injured,
    dateISO: career.currentDateISO,
  };
}

/** Consume 1 sesión de entrenamiento diaria (bloquea al llegar a 2/2). */
export function consumeTrainingSlot(career) {
  const st = getDailyTrainingState(career);
  if (st.injured) return { ok: false, msg: 'Estás lesionado y no puedes entrenar hoy.' };
  if (st.used >= st.max) {
    return { ok: false, msg: `Límite diario alcanzado (${st.used}/${st.max}). Pasa al siguiente día para volver a entrenar.` };
  }
  career.trainingDateISO = st.dateISO;
  career.trainingsToday = st.used + 1;
  career.trainedThisWeek = true;
  return { ok: true, used: career.trainingsToday, remaining: Math.max(0, st.max - career.trainingsToday) };
}

/** Determina la convocatoria del próximo partido: Titular, Suplente o No citado. */
export function getMatchdayStatus(career, fx = null) {
  const p = career?.player;
  if (!p) return { code: 'suplente', label: 'Suplente', icon: '🟡', color: '#f59e0b', reason: 'En evaluación.' };
  const club = getTeam(career.clubId) || TEAMS[0];
  const nar = ensureNarrativeState(career);
  const nt = ensureNationalTeamState(career);
  const eco = ensureEcosystemState(career);
  const trust = nar?.meters?.coachTrust ?? 60;
  const form = p.form ?? 70;
  const fit = p.fitness ?? 100;

  if ((p.injuryWeeks || 0) > 0) {
    return {
      code: 'no_citado',
      label: 'No citado',
      icon: '🔴',
      color: '#ef4444',
      reason: `Lesión médica (${p.injuryName || 'molestia'}, ${p.injuryWeeks} sem)`,
      minutesExpect: 0,
    };
  }
  if ((nt?.clubSuspensionMatches || 0) > 0) {
    return {
      code: 'no_citado',
      label: 'No citado',
      icon: '🔴',
      color: '#ef4444',
      reason: `Suspendido (${nt.clubSuspensionMatches} fecha${nt.clubSuspensionMatches > 1 ? 's' : ''})`,
      minutesExpect: 0,
    };
  }
  if (fit < 30) {
    return {
      code: 'no_citado',
      label: 'No citado',
      icon: '🔴',
      color: '#ef4444',
      reason: `Baja condición física (${fit}%). Descansa para ser citado.`,
      minutesExpect: 0,
    };
  }

  const relOvr = p.ovr - (club.ovr || 74);
  const score = relOvr * 3.0 + trust * 0.55 + form * 0.3 + fit * 0.15 + (eco?.squadStatus === 'capitan' ? 14 : eco?.squadStatus === 'titular' ? 9 : 0);

  if (trust < 32 && relOvr < -3) {
    return {
      code: 'no_citado',
      label: 'No citado',
      icon: '🔴',
      color: '#ef4444',
      reason: 'Decisión técnica: recupera confianza del DT entrenando y rindiendo.',
      minutesExpect: 0,
    };
  }

  const oppNote = fx ? ` ante ${fx.opponentShort}` : '';
  if (fit >= 52 && (eco?.squadStatus === 'capitan' || eco?.squadStatus === 'titular' || score >= 68)) {
    return {
      code: 'titular',
      label: 'Titular',
      icon: '🟢',
      color: '#22c55e',
      reason: eco?.squadStatus === 'capitan'
        ? `Capitán y pieza fija del 11 inicial${oppNote}.`
        : `En el 11 inicial por nivel y confianza del DT${oppNote}.`,
      minutesExpect: 82,
    };
  }
  const entryMinute = fit < 42
    ? 70
    : [60, 65, 70][Math.abs(((career.season || 1) * 17 + (fx?.week || career.week || 1) * 7)) % 3];
  const subObjective = createSubstituteObjective(entryMinute, (career.season || 1) * 13 + (fx?.week || career.week || 1));
  return {
    code: 'suplente',
    label: 'Suplente',
    icon: '🟡',
    color: '#f59e0b',
    entryMinute,
    subObjective,
    reason: fit < 52
      ? `Entras al segundo tiempo (min ${entryMinute}') para dosificar cargas (${fit}% energía)${oppNote}.`
      : `Arrancas en el banco y entras al min ${entryMinute}'${oppNote}. Sube tu forma o confianza del DT para ser titular.`,
    minutesExpect: 90 - entryMinute,
  };
}

/** Genera un marcador realista en curso al minuto de ingreso del suplente (60'/65'/70'). */
export function buildSubstituteScoreline(career, fx, entryMinute = 65) {
  const club = getTeam(career?.clubId) || TEAMS[0];
  const opp = getTeam(fx?.opponentId) || TEAMS[1];
  const myPow = (club.ovr || 75) + (fx?.home ? 2 : 0);
  const oppPow = (opp.ovr || 75) + (fx?.home ? 0 : 2);
  const diff = myPow - oppPow;
  const r = Math.random();
  const minBoost = entryMinute >= 70 ? 0.14 : entryMinute >= 65 ? 0.08 : 0.02;
  let scoreFor = 0;
  let scoreAgainst = 0;
  if (diff >= 5) {
    if (r < 0.25) { scoreFor = 1; scoreAgainst = 0; }
    else if (r < 0.50) { scoreFor = 1; scoreAgainst = 1; }
    else if (r < 0.72) { scoreFor = 0; scoreAgainst = 0; }
    else if (r < 0.88) { scoreFor = 2; scoreAgainst = 1; }
    else { scoreFor = 0; scoreAgainst = 1; }
  } else if (diff <= -5) {
    if (r < 0.30) { scoreFor = 0; scoreAgainst = 1; }
    else if (r < 0.55) { scoreFor = 1; scoreAgainst = 1; }
    else if (r < 0.76) { scoreFor = 0; scoreAgainst = 2; }
    else if (r < 0.90) { scoreFor = 0; scoreAgainst = 0; }
    else { scoreFor = 1; scoreAgainst = 2; }
  } else {
    if (r < 0.26) { scoreFor = 0; scoreAgainst = 0; }
    else if (r < 0.50) { scoreFor = 0; scoreAgainst = 1; }
    else if (r < 0.72) { scoreFor = 1; scoreAgainst = 1; }
    else if (r < 0.90) { scoreFor = 1; scoreAgainst = 0; }
    else { scoreFor = 1; scoreAgainst = 2; }
  }
  if (Math.random() < minBoost && scoreFor + scoreAgainst < 3) {
    if (Math.random() < 0.5) scoreFor += 1;
    else scoreAgainst += 1;
  }
  return { scoreFor, scoreAgainst };
}

/** Construye la cuadrícula mensual del calendario (lunes a domingo) con fechas de partidos, hoy, copas y FIFA. */
export function getCalendarMonthGrid(career, year, month0) {
  const first = new Date(Date.UTC(year, month0, 1));
  const last = new Date(Date.UTC(year, month0 + 1, 0));
  const startOffset = (first.getUTCDay() + 6) % 7; // lunes = 0
  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push({ empty: true });
  const fixturesByDate = new Map();
  for (const fx of (career?.fixtures || [])) {
    if (fx.dateISO) fixturesByDate.set(fx.dateISO, fx);
  }
  const todayIso = career?.currentDateISO || '';
  const ntDate = career?.nationalTeam?.pendingEvent?.dateISO || null;
  for (let day = 1; day <= last.getUTCDate(); day++) {
    const iso = toISODate(new Date(Date.UTC(year, month0, day)));
    const fx = fixturesByDate.get(iso) || null;
    cells.push({
      empty: false,
      day,
      iso,
      isToday: iso === todayIso,
      fixture: fx,
      isRivalry: fx ? !!getRivalryInfo(career.clubId, fx.opponentId) : false,
      isFifa: !!ntDate && iso === ntDate,
    });
  }
  return {
    year,
    month0,
    title: `${getMonthFullName(month0)} ${year}`,
    cells,
  };
}

/** Avanza 1 día en el calendario: reinicia 0/2 entrenamientos y recupera energía. */
export function advanceCareerDay(career) {
  if (!career) return null;
  const p = career.player;
  const nextIso = addDaysISO(career.currentDateISO || getSeasonStartISO(getTeamRegion(getTeam(career.clubId)), career.season || 1), 1);
  career.currentDateISO = nextIso;
  career.trainingDateISO = nextIso;
  career.trainingsToday = 0;
  p.fitness = clamp((p.fitness ?? 100) + 5, 15, 100);

  const nextFx = getNextFixture(career);
  const reachedMatch = !!nextFx && nextFx.dateISO && nextIso >= nextFx.dateISO;
  if (reachedMatch) {
    career.currentDateISO = nextFx.dateISO;
    career.trainingDateISO = nextFx.dateISO;
    career.news.unshift({ week: career.week, text: `📅 Día de partido (${nextFx.dateLabel}): vs ${nextFx.opponentName}.` });
  }
  savePlayerCareer(career);
  return { dateISO: career.currentDateISO, dateLabel: formatCareerDate(career.currentDateISO, true), reachedMatch, nextFx };
}

/** Salta directamente a la fecha del próximo partido recuperando energía según los días descansados. */
export function advanceToNextMatchDay(career) {
  const nextFx = getNextFixture(career);
  if (!nextFx || !nextFx.dateISO) return advanceCareerDay(career);
  const cur = career.currentDateISO || nextFx.dateISO;
  const diff = Math.max(0, daysBetweenISO(cur, nextFx.dateISO));
  if (diff <= 0) return { dateISO: cur, dateLabel: formatCareerDate(cur, true), reachedMatch: true, nextFx, daysSkipped: 0 };
  career.currentDateISO = nextFx.dateISO;
  career.trainingDateISO = nextFx.dateISO;
  career.trainingsToday = 0;
  career.player.fitness = clamp((career.player.fitness ?? 100) + Math.min(24, diff * 4), 15, 100);
  savePlayerCareer(career);
  return { dateISO: nextFx.dateISO, dateLabel: formatCareerDate(nextFx.dateISO, true), reachedMatch: true, nextFx, daysSkipped: diff };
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
  return { crossRegion: false, fixtureCount: fresh.length, window: getSeasonWindowInfo(newRegion).windowLabel };
}

export function createNewPlayerCareer(draft) {
  const player = createPlayerProfile(draft);
  const club = getTeam(draft?.clubId) || TEAMS[0];
  const startIso = getSeasonStartISO(getTeamRegion(club), 1);
  const career = {
    version: SAVE_VERSION,
    season: 1,
    week: 1,
    currentDateISO: startIso,
    trainingDateISO: startIso,
    trainingsToday: 0,
    clubId: club.id,
    player,
    contract: createInitialContract(club.id, player.wageK, 3),
    transferStatus: 'happy',
    offers: [],
    trainedThisWeek: false,
    objectives: generateSeasonObjectives(player),
    fixtures: buildSeasonCalendar(club.id, 1, 1, null, startIso),
    history: [],
    news: [
      { week: 1, text: `¡Comienza tu carrera profesional en ${club.name} (${formatCareerDate(startIso, true)})!` },
    ],
  };
  ensureNarrativeState(career);
  ensureOffPitchState(career);
  ensureSkillTreeState(career);
  ensureEcosystemState(career);
  ensureNationalTeamState(career);
  ensureContinentalState(career, true);
  ensureLongTermGoals(career);
  savePlayerCareer(career);
  return career;
}

/** Migra automáticamente guardados antiguos (v0/v1) al esquema actual sin perder progreso. */
export function migrateCareerSave(data) {
  if (!data || typeof data !== 'object' || !data.player || !data.clubId || !Array.isArray(data.fixtures)) {
    return null;
  }
  const fromVersion = Number(data.version || 0);
  const p = data.player;

  if (!Array.isArray(data.history)) data.history = [];
  if (!Array.isArray(data.news)) data.news = [];
  if (!Array.isArray(data.offers)) data.offers = [];
  if (!Array.isArray(data.objectives)) data.objectives = generateSeasonObjectives(p);
  if (!data.contract) data.contract = createInitialContract(data.clubId, p.wageK || 12, 2);

  // Migración v0/v1 -> v2: potencial oculto, historial de patrocinio, respec, rivalidades, goals y epílogo
  if (typeof p.potentialTrue !== 'number') {
    const inferred = Math.max(p.ovr + 4, Math.min(98, Number(p.potential || p.ovr + 9)));
    p.potentialTrue = inferred;
  }
  if (typeof p.potentialRevealed !== 'boolean') {
    p.potentialRevealed = (data.season || 1) >= 3 || (p.careerStats?.apps || 0) >= 24;
  }
  if (typeof p.scoutProgress !== 'number') {
    p.scoutProgress = p.potentialRevealed ? 100 : clamp(12 + (p.careerStats?.apps || 0) * 4, 12, 95);
  }
  if (!p.seasonStats) {
    p.seasonStats = {
      apps: 0, goals: 0, assists: 0, passes: 0, passAttempts: 0, dribbles: 0,
      shots: 0, tackles: 0, saves: 0, turnovers: 0,
      yellows: 0, reds: 0, cleanSheets: 0, motm: 0, minutes: 0,
      ratingSum: 0, avgRating: 0,
    };
  } else {
    const ss = p.seasonStats;
    for (const k of ['apps', 'goals', 'assists', 'passes', 'passAttempts', 'dribbles', 'shots', 'tackles', 'saves', 'turnovers', 'yellows', 'reds', 'cleanSheets', 'motm', 'minutes', 'ratingSum', 'avgRating']) {
      if (typeof ss[k] !== 'number' || !Number.isFinite(ss[k])) ss[k] = k === 'passAttempts' ? (ss.passes || 0) : 0;
    }
  }
  if (!p.careerStats) {
    p.careerStats = {
      apps: 0, goals: 0, assists: 0, trophies: 0, bestRating: 0,
      shots: 0, tackles: 0, saves: 0, turnovers: 0,
      yellows: 0, reds: 0, cleanSheets: 0, motm: 0, minutes: 0,
    };
  } else {
    const cs = p.careerStats;
    for (const k of ['apps', 'goals', 'assists', 'trophies', 'bestRating', 'shots', 'tackles', 'saves', 'turnovers', 'yellows', 'reds', 'cleanSheets', 'motm', 'minutes']) {
      if (typeof cs[k] !== 'number' || !Number.isFinite(cs[k])) cs[k] = 0;
    }
  }
  if (typeof data.lastSeasonSummary === 'undefined') data.lastSeasonSummary = null;
  if (typeof data.coachMode === 'undefined') data.coachMode = null;

  // Asegurar fechas reales en calendario y contador diario de entrenamientos
  const club = getTeam(data.clubId);
  const startIso = getSeasonStartISO(getTeamRegion(club), data.season || 1);
  data.fixtures.forEach((fixture, index) => {
    ensureMatchObjective(fixture, index);
    if (!fixture.dateISO) {
      const rawDate = addDaysISO(startIso, 5 + index * 7 + (index % 4 === 3 ? 1 : 0));
      const dObj = parseISODate(rawDate);
      const dow = dObj.getUTCDay();
      if (dow !== 0 && dow !== 6) dObj.setUTCDate(dObj.getUTCDate() + (6 - dow));
      fixture.dateISO = toISODate(dObj);
      fixture.dateLabel = formatCareerDate(fixture.dateISO, true);
      fixture.month = MONTH_NAMES[dObj.getUTCMonth()];
    } else if (!fixture.dateLabel) {
      fixture.dateLabel = formatCareerDate(fixture.dateISO, true);
    }
  });
  if (!data.currentDateISO) {
    const nextFx = data.fixtures.find((f) => !f.played);
    data.currentDateISO = nextFx?.dateISO ? addDaysISO(nextFx.dateISO, -4) : startIso;
  }
  if (!data.trainingDateISO) data.trainingDateISO = data.currentDateISO;
  if (typeof data.trainingsToday !== 'number') data.trainingsToday = 0;

  ensureNarrativeState(data);
  ensureOffPitchState(data);
  ensureSkillTreeState(data);
  ensureEcosystemState(data);
  ensureNationalTeamState(data);
  ensureContinentalState(data);
  ensureLongTermGoals(data);

  if (fromVersion < SAVE_VERSION) {
    data.migratedFromVersion = fromVersion;
    data.news.unshift({
      week: data.week || 1,
      text: `Guardado migrado automáticamente de v${fromVersion} a v${SAVE_VERSION} (progreso intacto).`,
    });
  }
  data.version = SAVE_VERSION;
  return data;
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

export function loadPlayerCareer() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    const migrated = migrateCareerSave(data);
    if (!migrated) return null;
    if (migrated.migratedFromVersion !== undefined) {
      savePlayerCareer(migrated);
    }
    return migrated;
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
  const parsed = JSON.parse(String(rawText || '').trim());
  const migrated = migrateCareerSave(parsed);
  if (!migrated) {
    throw new Error('Archivo JSON de carrera no válido.');
  }
  savePlayerCareer(migrated);
  return migrated;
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

  const nt = ensureNationalTeamState(career);
  const rivalry = getRivalryInfo(career.clubId, opp.id);
  const chem = getTeamChemistryBonus(career);
  const suspended = (nt?.clubSuspensionMatches || 0) > 0;
  const callup = getMatchdayStatus(career, fx);

  const myPow = club.ovr
    + (fx.home ? 2.5 : 0)
    + chem.chemBonus
    + (callup.code === 'no_citado' ? -2.2 : callup.code === 'suplente' ? (p.ovr - club.ovr) * 0.12 : (p.ovr - club.ovr) * 0.28)
    + (rivalry ? (p.morale >= 72 ? 1.1 : -0.8) : 0);
  const oppPow = opp.ovr + (fx.home ? 0 : 2.5) + (rivalry?.tier === 'clasico' ? 0.9 : 0);
  const diff = (myPow - oppPow) * 0.08;

  const scoreFor = clamp(Math.round(Math.max(0, 1.35 + diff + (Math.random() - 0.35) * 2.4)), 0, 6);
  const scoreAgainst = clamp(Math.round(Math.max(0, 1.2 - diff + (Math.random() - 0.38) * 2.2)), 0, 6);
  const result = scoreFor > scoreAgainst ? 'win' : scoreFor < scoreAgainst ? 'loss' : 'draw';

  let perf = { rating: 0, goals: 0, assists: 0, passes: 0, dribbles: 0, xpGain: 0, injury: null };
  if (suspended) {
    nt.clubSuspensionMatches = Math.max(0, nt.clubSuspensionMatches - 1);
    career.news.unshift({ week: career.week, text: `No citado ante ${opp.short}: sanción federativa.` });
  } else if (callup.code === 'no_citado') {
    career.news.unshift({ week: career.week, text: `No citado ante ${opp.short}: ${callup.reason}` });
  } else {
    const isSub = callup.code === 'suplente';
    const isAtt = ['ST', 'LW', 'RW', 'CAM'].includes(p.pos);
    const isDef = ['CB', 'LB', 'RB', 'CDM'].includes(p.pos);
    const isGk = p.pos === 'GK';
    const minutes = isSub ? Math.max(15, 90 - (callup.entryMinute || 65)) : 90;
    const goalProb = (isAtt ? 0.58 : isGk ? 0 : 0.22) * (isSub ? 0.55 : 1.0);
    const goals = scoreFor > 0 && Math.random() < goalProb ? 1 + (!isSub && Math.random() < 0.22 && scoreFor >= 2 ? 1 : 0) : 0;
    const assists = !isGk && scoreFor - goals > 0 && Math.random() < (isSub ? 0.25 : 0.42) ? 1 : 0;
    const passes = Math.max(4, Math.round((14 + p.attrs.pase * 0.24 + (chem.avgBond - 55) * 0.08 + (Math.random() * 10 - 4)) * (isSub ? 0.52 : 1.0)));
    const passAttempts = passes + Math.max(1, Math.round(passes * (0.14 + Math.random() * 0.16)));
    const dribbles = isGk ? 0 : Math.max(0, Math.round((1 + (p.attrs.regate / 28) + Math.random() * 3.5) * (isSub ? 0.55 : 1.0)));
    const shots = isGk ? 0 : Math.max(goals, Math.round((isAtt ? 2.4 : 0.9) * (isSub ? 0.55 : 1.0) + Math.random() * 1.8));
    const tackles = isGk ? 0 : Math.max(0, Math.round((isDef ? 3.2 : 1.1) * (isSub ? 0.55 : 1.0) + Math.random() * 1.8));
    const saves = isGk ? Math.max(0, Math.round(2.5 + Math.random() * 4)) : 0;
    const turnovers = Math.max(0, passAttempts - passes);
    const yellows = !isGk && Math.random() < 0.13 ? 1 : 0;
    const cleanSheet = scoreAgainst === 0;
    const motm = result === 'win' && (goals >= 2 || (goals >= 1 && assists >= 1) || (isGk && cleanSheet && saves >= 4));
    perf = evaluateMatchPerformance(career, {
      goals: Math.min(goals, scoreFor),
      assists: Math.min(assists, Math.max(0, scoreFor - goals)),
      passes,
      passAttempts,
      dribbles,
      shots,
      tackles,
      saves,
      turnovers,
      yellows,
      reds: 0,
      cleanSheet,
      motm,
      minutes,
      result,
      simulated: true,
    });
    const justRevealed = advanceScoutingReveal(p, perf.rating >= 7.5 ? 11 : 7);
    if (justRevealed) {
      career.news.unshift({ week: career.week, text: `🔍 ¡Scouting completo! Potencial real revelado: ${p.potentialTrue}.` });
    }
  }

  if (callup.code === 'suplente' && callup.subObjective && (!fx.matchObjective || !fx.matchObjective.resolved)) {
    fx.matchObjective = { ...callup.subObjective };
  }
  const objective = resolveMatchObjective(career, fx, perf);
  fx.played = true;
  fx.scoreFor = scoreFor;
  fx.scoreAgainst = scoreAgainst;
  fx.goals = perf.goals;
  fx.assists = perf.assists;
  fx.rating = perf.rating || null;
  fx.shots = perf.shots || 0;
  fx.tackles = perf.tackles || 0;
  fx.saves = perf.saves || 0;
  fx.yellow = perf.yellows || 0;
  fx.red = perf.reds || 0;
  fx.motm = !!perf.motm;
  fx.minutes = perf.minutes || 0;
  fx.playerGoals = perf.goals;
  fx.playerAssists = perf.assists;
  fx.playerRating = perf.rating || null;
  fx.rivalryName = rivalry?.name || null;
  fx.matchStatus = callup.code;
  fx.entryMinute = callup.code === 'suplente' ? callup.entryMinute : 0;

  recordMatchNarrative(career, fx, perf, result);
  updateEcosystemAfterMatch(career, fx, perf, result);
  updateLongTermGoals(career);
  advanceCareerWeek(career, perf);
  savePlayerCareer(career);
  return { fx, perf, result, objective, rivalry, callup };
}

/** Avanza una semana: avanza la fecha real, reinicia entrenamientos diarios, recupera fatiga y mueve mercado. */
export function advanceCareerWeek(career, perf = null) {
  const p = career.player;
  career.week += 1;
  career.trainedThisWeek = false;
  const nextFx = getNextFixture(career);
  if (nextFx?.dateISO) {
    // Sitúa el calendario unos días antes del próximo partido para poder entrenar (2/día) antes de jugar
    career.currentDateISO = addDaysISO(nextFx.dateISO, -4);
  } else {
    career.currentDateISO = addDaysISO(career.currentDateISO || getSeasonStartISO(getTeamRegion(getTeam(career.clubId)), career.season || 1), 7);
  }
  career.trainingDateISO = career.currentDateISO;
  career.trainingsToday = 0;
  p.fitness = clamp(p.fitness + 9, 15, 100);
  tickOffPitchWeek(career, perf);
  if (p.injuryWeeks > 0) {
    const recStep = 1 + ((career.wealth?.staff?.includes('physio') && p.injuryWeeks >= 2) ? 1 : 0);
    p.injuryWeeks = Math.max(0, p.injuryWeeks - recStep);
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
  const prevHist = career.history.length ? career.history[career.history.length - 1] : null;
  const playedFx = (career.fixtures || []).filter((f) => f.played);
  const wins = playedFx.filter((f) => (f.scoreFor ?? 0) > (f.scoreAgainst ?? 0)).length;
  const draws = playedFx.filter((f) => (f.scoreFor ?? 0) === (f.scoreAgainst ?? 0)).length;
  const losses = playedFx.length - wins - draws;
  const bestMatch = playedFx.reduce((best, f) => (!best || (f.rating || 0) > (best.rating || 0) ? f : best), null);
  const highlights = [];
  if (bestMatch) highlights.push(`Mejor partido: ★${bestMatch.rating || '—'} vs ${bestMatch.opponentShort} (${bestMatch.scoreFor}-${bestMatch.scoreAgainst})`);
  if (p.seasonStats.goals >= 10) highlights.push(`Temporada goleadora: ${p.seasonStats.goals} tantos oficiales`);
  if (p.seasonStats.assists >= 6) highlights.push(`Cerebro del equipo: ${p.seasonStats.assists} asistencias`);
  if ((p.seasonStats.motm || 0) >= 2) highlights.push(`Estrella del equipo: ${p.seasonStats.motm} premios MVP`);
  if ((p.seasonStats.cleanSheets || 0) >= 4 && ['GK', 'CB', 'LB', 'RB'].includes(p.pos)) highlights.push(`Solidez defensiva: ${p.seasonStats.cleanSheets} vallas invictas`);
  if (wins >= Math.ceil((playedFx.length || 16) * 0.62)) highlights.push('Campaña de título / ascenso con el club');
  if (!highlights.length) highlights.push(`${wins}G ${draws}E ${losses}P en ${playedFx.length} partidos disputados`);

  const curEntry = {
    season: career.season,
    clubName: club.name,
    apps: p.seasonStats.apps,
    goals: p.seasonStats.goals,
    assists: p.seasonStats.assists,
    motm: p.seasonStats.motm || 0,
    cleanSheets: p.seasonStats.cleanSheets || 0,
    yellows: p.seasonStats.yellows || 0,
    reds: p.seasonStats.reds || 0,
    minutes: p.seasonStats.minutes || 0,
    avgRating: p.seasonStats.avgRating,
    ovrEnd: p.ovr,
    wins,
    draws,
    losses,
  };
  career.lastSeasonSummary = {
    ...curEntry,
    highlights,
    prevSeason: prevHist ? prevHist.season : null,
    deltas: prevHist ? {
      apps: curEntry.apps - (prevHist.apps || 0),
      goals: curEntry.goals - (prevHist.goals || 0),
      assists: curEntry.assists - (prevHist.assists || 0),
      avgRating: Number(((curEntry.avgRating || 0) - (prevHist.avgRating || 0)).toFixed(2)),
      ovr: curEntry.ovrEnd - (prevHist.ovrEnd || 0),
    } : null,
  };
  career.history.push(curEntry);
  updateLongTermGoals(career);
  career.season += 1;
  career.week = 1;
  const newStartIso = getSeasonStartISO(getTeamRegion(club), career.season);
  career.currentDateISO = newStartIso;
  career.trainingDateISO = newStartIso;
  career.trainingsToday = 0;
  career.trainedThisWeek = false;
  p.age += 1;
  p.fitness = 100;
  p.injuryWeeks = 0;
  p.injuryName = '';
  p.seasonStats = {
    apps: 0, goals: 0, assists: 0, passes: 0, passAttempts: 0, dribbles: 0,
    shots: 0, tackles: 0, saves: 0, turnovers: 0,
    yellows: 0, reds: 0, cleanSheets: 0, motm: 0, minutes: 0,
    ratingSum: 0, avgRating: 0,
  };
  career.contract.yearsLeft = Math.max(1, (career.contract.yearsLeft || 1) - 1);
  career.objectives = generateSeasonObjectives(p);
  career.fixtures = buildSeasonCalendar(career.clubId, career.season, 1, null, newStartIso);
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
  return career.lastSeasonSummary;
}
