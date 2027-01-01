// Módulo NationalTeam: Eliminatorias Sudamericanas (10 países: 6 clasifican + 7° repechaje),
// Repechaje Intercontinental y Copa del Mundo (16 selecciones en 4 grupos de 4 con Sudamérica + Europa).
// Soporta partidos 3D jugables y simulación coherente con el mismo estado persistente.

import { clamp } from '../core/MathUtils.js';
import { ensureNarrativeState, queueNarrativeMilestone } from './NarrativeSystem.js';
import { addPlayerXp } from './ProgressionSystem.js';
import { getOffPitchBonuses } from './OffPitchSystem.js';
import {
  CONMEBOL_NATIONS,
  UEFA_NATIONS,
  PLAYOFF_NATIONS,
  getNationalTeam,
  getNationalTeamByCountry,
} from '../data/NationalTeamsData.js';

const QUALIFIER_ROUNDS = 18; // Ida y vuelta entre 10 selecciones CONMEBOL (9 + 9 fechas)
export const NATIONAL_WINDOW_WEEKS = [6, 13, 18, 25, 30, 36];
const MIN_OVR_CALLUP = 68;
const MIN_FORM_CALLUP = 58;

function shuffle(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function makeTableRow(team) {
  return {
    id: team.id,
    name: team.name,
    short: team.short,
    flag: team.flag,
    confed: team.confed,
    p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0,
  };
}

function applyMatchToTable(table, homeId, awayId, hg, ag) {
  const h = table[homeId];
  const a = table[awayId];
  if (!h || !a) return;
  h.p += 1; a.p += 1;
  h.gf += hg; h.ga += ag;
  a.gf += ag; a.ga += hg;
  if (hg > ag) {
    h.w += 1; h.pts += 3;
    a.l += 1;
  } else if (hg < ag) {
    a.w += 1; a.pts += 3;
    h.l += 1;
  } else {
    h.d += 1; h.pts += 1;
    a.d += 1; a.pts += 1;
  }
}

function sortTableRows(table) {
  return Object.values(table || {}).map((r) => ({
    ...r,
    gd: (r.gf || 0) - (r.ga || 0),
  })).sort((a, b) => (b.pts - a.pts) || (b.gd - a.gd) || (b.gf - a.gf) || a.name.localeCompare(b.name));
}

function simScore(homeTeam, awayTeam) {
  const hOvr = homeTeam?.ovr || 78;
  const aOvr = awayTeam?.ovr || 78;
  const altBonus = (homeTeam?.altitudeM || 0) >= 2400 ? 3.2 : (homeTeam?.altitudeM || 0) >= 1500 ? 1.4 : 0;
  const diff = (hOvr + 2.4 + altBonus - aOvr) / 10;
  const lamH = clamp(1.38 + diff * 0.45, 0.35, 3.8);
  const lamA = clamp(1.06 - diff * 0.36, 0.25, 3.3);
  const sample = (lam) => {
    // Poisson simple para marcadores realistas
    const L = Math.exp(-lam);
    let k = 0;
    let p = 1;
    do { k++; p *= Math.random(); } while (p > L && k < 7);
    return Math.min(6, k - 1);
  };
  return [sample(lamH), sample(lamA)];
}

/** Genera calendario todos-contra-todos (ida y vuelta, 18 fechas) para 10 selecciones CONMEBOL. */
function buildRoundRobinFixtures(ids) {
  const n = ids.length; // 10
  const rot = [...ids];
  const firstLeg = [];
  for (let r = 0; r < n - 1; r++) {
    const round = r + 1;
    for (let i = 0; i < n / 2; i++) {
      const t1 = rot[i];
      const t2 = rot[n - 1 - i];
      const flip = (r + i) % 2 === 1;
      firstLeg.push({
        round,
        homeId: flip ? t2 : t1,
        awayId: flip ? t1 : t2,
        played: false,
        homeGoals: null,
        awayGoals: null,
      });
    }
    const last = rot.pop();
    rot.splice(1, 0, last);
  }
  const secondLeg = firstLeg.map((f) => ({
    round: f.round + (n - 1),
    homeId: f.awayId,
    awayId: f.homeId,
    played: false,
    homeGoals: null,
    awayGoals: null,
  }));
  return [...firstLeg, ...secondLeg];
}

/** Genera los 6 partidos (3 fechas de 2 partidos) para un grupo de 4 selecciones. */
function buildGroupFixtures(teamIds) {
  const [a, b, c, d] = teamIds;
  return [
    { round: 1, homeId: a, awayId: b, played: false, homeGoals: null, awayGoals: null },
    { round: 1, homeId: c, awayId: d, played: false, homeGoals: null, awayGoals: null },
    { round: 2, homeId: a, awayId: c, played: false, homeGoals: null, awayGoals: null },
    { round: 2, homeId: d, awayId: b, played: false, homeGoals: null, awayGoals: null },
    { round: 3, homeId: d, awayId: a, played: false, homeGoals: null, awayGoals: null },
    { round: 3, homeId: b, awayId: c, played: false, homeGoals: null, awayGoals: null },
  ];
}

/** Inicializa un nuevo ciclo de Eliminatorias Sudamericanas (10 países, 18 fechas). */
export function createQualifiersCycle(cycle = 1) {
  const ids = CONMEBOL_NATIONS.map((n) => n.id);
  const table = {};
  for (const nat of CONMEBOL_NATIONS) table[nat.id] = makeTableRow(nat);
  return {
    cycle,
    round: 0,
    totalRounds: QUALIFIER_ROUNDS,
    fixtures: buildRoundRobinFixtures(ids),
    table,
    status: 'active', // active | finished
    qualifiedIds: [],
    repechajeId: null,
    eliminatedIds: [],
    userResult: null, // qualified | repechaje | eliminated
    repechaje: null,
  };
}

function createEmptyWorldCup(cycle = 1) {
  return {
    cycle,
    status: 'idle', // idle | draw_ready | groups | knockout | champion | eliminated | missed
    drawSeen: false,
    pots: [],
    groups: [],
    groupRound: 0,
    knockout: { stage: null, ties: [] },
    championId: null,
    userInTournament: false,
    history: [],
  };
}

export function ensureNationalTeamState(career) {
  if (!career) return null;
  if (!career.nationalTeam) {
    const nation = getNationalTeamByCountry(career.player?.nationality || 'Argentina');
    career.nationalTeam = {
      country: nation.country,
      teamId: nation.id,
      calledUp: false,
      caps: 0,
      goals: 0,
      assists: 0,
      trophies: [],
      pendingEvent: null,
      history: [],
      qualifiers: createQualifiersCycle(1),
      worldCup: createEmptyWorldCup(1),
    };
  }
  const nt = career.nationalTeam;
  if (!nt.country) nt.country = career.player?.nationality || 'Argentina';
  const nation = getNationalTeamByCountry(nt.country);
  nt.country = nation.country;
  nt.teamId = nation.id;
  if (!Array.isArray(nt.trophies)) nt.trophies = [];
  if (!Array.isArray(nt.history)) nt.history = [];
  if (!nt.qualifiers || !nt.qualifiers.table || Object.keys(nt.qualifiers.table).length < 10) {
    nt.qualifiers = createQualifiersCycle(1);
  }
  if (!nt.worldCup || typeof nt.worldCup !== 'object') {
    nt.worldCup = createEmptyWorldCup(nt.qualifiers.cycle || 1);
  }
  if (!Array.isArray(nt.worldCup.history)) nt.worldCup.history = [];
  if (!Array.isArray(nt.worldCup.groups)) nt.worldCup.groups = [];
  if (!Array.isArray(nt.worldCup.pots)) nt.worldCup.pots = [];
  if (!nt.worldCup.knockout) nt.worldCup.knockout = { stage: null, ties: [] };
  // Si el usuario viene de un save viejo con pendingEvent sin myTeamId/opponentId, normalizarlo
  if (nt.pendingEvent && (!nt.pendingEvent.myTeamId || !nt.pendingEvent.opponentId)) {
    const opp = getNationalTeam(nt.pendingEvent.opponentId || nt.pendingEvent.opponent);
    nt.pendingEvent.myTeamId = nation.id;
    nt.pendingEvent.opponentId = opp.id;
    nt.pendingEvent.opponent = opp.name;
    nt.pendingEvent.home = nt.pendingEvent.home !== false;
  }
  return nt;
}

/** Tabla de Eliminatorias Sudamericanas (10 países): 1°-6° Mundial, 7° Repechaje, 8°-10° afuera. */
export function getSortedQualifiersTable(career) {
  const nt = ensureNationalTeamState(career);
  if (!nt) return [];
  return sortTableRows(nt.qualifiers.table).map((row, i) => {
    const pos = i + 1;
    const zone = pos <= 6 ? 'wc' : pos === 7 ? 'playoff' : 'out';
    const zoneLabel = pos <= 6 ? 'MUNDIAL' : pos === 7 ? 'REPECHAJE' : '';
    return {
      ...row,
      pos,
      zone,
      zoneLabel,
      isSelf: row.id === nt.teamId,
    };
  });
}

/** Tabla de un grupo del Mundial (4 selecciones): 1°-2° clasifican a Cuartos de Final. */
export function getSortedWorldCupGroupTable(group, userTeamId = null) {
  if (!group || !group.table) return [];
  return sortTableRows(group.table).map((row, i) => {
    const pos = i + 1;
    return {
      ...row,
      pos,
      advances: pos <= 2,
      isSelf: !!userTeamId && row.id === userTeamId,
    };
  });
}

function finalizeQualifiersIfComplete(career) {
  const nt = ensureNationalTeamState(career);
  const q = nt.qualifiers;
  if (q.status === 'finished') return false;
  const remaining = q.fixtures.some((f) => !f.played);
  if (remaining) return false;

  const sorted = getSortedQualifiersTable(career);
  q.status = 'finished';
  q.round = QUALIFIER_ROUNDS;
  q.qualifiedIds = sorted.slice(0, 6).map((r) => r.id);
  q.repechajeId = sorted[6]?.id || null;
  q.eliminatedIds = sorted.slice(7).map((r) => r.id);

  if (q.qualifiedIds.includes(nt.teamId)) {
    q.userResult = 'qualified';
    career.news.unshift({
      week: career.week,
      text: `¡${nt.country} CLASIFICÓ DIRECTO AL MUNDIAL entre los 6 mejores de Sudamérica!`,
    });
    generateWorldCupDraw(career);
  } else if (q.repechajeId === nt.teamId) {
    q.userResult = 'repechaje';
    const opp = PLAYOFF_NATIONS[Math.floor(Math.random() * PLAYOFF_NATIONS.length)];
    q.repechaje = {
      played: false,
      myId: nt.teamId,
      oppId: opp.id,
      oppName: opp.name,
      myGoals: null,
      oppGoals: null,
      won: null,
    };
    nt.pendingEvent = buildEventFromMeta(nt, {
      id: 'repechaje',
      label: 'Repechaje Mundialista',
      opponentId: opp.id,
      home: true,
      xp: 220,
      fame: 14,
      week: career.week,
    });
    career.news.unshift({
      week: career.week,
      text: `${nt.country} terminó 7.º en Eliminatorias y jugará el Repechaje ante ${opp.name}.`,
    });
  } else {
    q.userResult = 'eliminated';
    const opp = PLAYOFF_NATIONS[Math.floor(Math.random() * PLAYOFF_NATIONS.length)];
    const repTeam = getNationalTeam(q.repechajeId);
    const [hg, ag] = simScore(repTeam, opp);
    const won = hg > ag || (hg === ag && Math.random() < 0.5);
    q.repechaje = {
      played: true,
      myId: repTeam.id,
      oppId: opp.id,
      oppName: opp.name,
      myGoals: hg,
      oppGoals: ag,
      won,
    };
    career.news.unshift({
      week: career.week,
      text: `${nt.country} quedó eliminado de las Eliminatorias Sudamericanas. El Mundial igualmente se disputará con SA + Europa.`,
    });
    generateWorldCupDraw(career);
  }
  return true;
}

function buildEventFromMeta(nt, meta) {
  const opp = getNationalTeam(meta.opponentId);
  return {
    id: meta.id,
    label: meta.label,
    myTeamId: nt.teamId,
    opponentId: opp.id,
    opponent: opp.name,
    opponentFlag: opp.flag,
    opponentShort: opp.short,
    opponentConfed: opp.confed,
    round: meta.round || 0,
    stage: meta.stage || null,
    groupId: meta.groupId || null,
    home: meta.home !== false,
    knockout: !!meta.knockout,
    xp: meta.xp || 120,
    fame: meta.fame || 7,
    week: meta.week || 1,
  };
}

function queueNextQualifierEvent(career) {
  const nt = ensureNationalTeamState(career);
  const q = nt.qualifiers;
  if (q.status !== 'active') return null;
  const nextFx = q.fixtures.find((f) => !f.played && (f.homeId === nt.teamId || f.awayId === nt.teamId));
  if (!nextFx) {
    finalizeQualifiersIfComplete(career);
    return nt.pendingEvent;
  }
  const home = nextFx.homeId === nt.teamId;
  const oppId = home ? nextFx.awayId : nextFx.homeId;
  nt.pendingEvent = buildEventFromMeta(nt, {
    id: 'eliminatorias',
    label: `Eliminatorias · Fecha ${nextFx.round}/${QUALIFIER_ROUNDS}`,
    opponentId: oppId,
    round: nextFx.round,
    home,
    xp: 140,
    fame: 8,
    week: career.week,
  });
  return nt.pendingEvent;
}

/** Construye los 4 bombos y el sorteo de 4 grupos de 4 selecciones (Sudamérica + Europa + Invitado). */
export function generateWorldCupDraw(career) {
  const nt = ensureNationalTeamState(career);
  const q = nt.qualifiers;

  // 6 clasificados directos de CONMEBOL
  const saDirect = (q.qualifiedIds && q.qualifiedIds.length === 6)
    ? [...q.qualifiedIds]
    : getSortedQualifiersTable(career).slice(0, 6).map((r) => r.id);

  // Ganador del repechaje (7° CONMEBOL vs intercontinental)
  let repWinnerId = null;
  if (q.repechaje && q.repechaje.played) {
    repWinnerId = q.repechaje.won ? q.repechaje.myId : q.repechaje.oppId;
  } else {
    repWinnerId = q.repechajeId || PLAYOFF_NATIONS[0].id;
  }

  // 8 potencias europeas (UEFA) + 1 invitado intercontinental si ganó SA el repechaje (o +1 europea)
  const uefaPool = [...UEFA_NATIONS].sort((a, b) => b.ovr - a.ovr);
  const uefaChosen = uefaPool.slice(0, 8).map((t) => t.id);
  const guestCandidates = PLAYOFF_NATIONS.filter((t) => t.id !== repWinnerId).map((t) => t.id);
  const extraId = guestCandidates[Math.floor(Math.random() * guestCandidates.length)] || uefaPool[8]?.id;

  const qualified16 = [...new Set([...saDirect, repWinnerId, ...uefaChosen, extraId])].slice(0, 16);
  // Seguridad: si por alguna razón faltara alguno, completar con europeos
  for (const u of uefaPool) {
    if (qualified16.length >= 16) break;
    if (!qualified16.includes(u.id)) qualified16.push(u.id);
  }

  // Dividir en 4 bombos de 4 equipos ordenados por nivel (mezclando SA y Europa en cada grupo!)
  const ranked = qualified16.map((id) => getNationalTeam(id)).sort((a, b) => b.ovr - a.ovr);
  const pots = [
    ranked.slice(0, 4).map((t) => t.id),
    ranked.slice(4, 8).map((t) => t.id),
    ranked.slice(8, 12).map((t) => t.id),
    ranked.slice(12, 16).map((t) => t.id),
  ];

  // Sortear 1 equipo de cada bombo por grupo A..D, favoreciendo mezcla Sudamérica + Europa
  const groupIds = ['A', 'B', 'C', 'D'];
  const groupBuckets = [[], [], [], []];
  for (const pot of pots) {
    const pickOrder = shuffle(pot);
    // Intentar evitar que se junten 3 de la misma confederación en un grupo
    for (let gi = 0; gi < 4; gi++) {
      let idx = 0;
      const gConfeds = groupBuckets[gi].map((id) => getNationalTeam(id).confed);
      const betterIdx = pickOrder.findIndex((candId) => {
        const conf = getNationalTeam(candId).confed;
        return gConfeds.filter((c) => c === conf).length < 2;
      });
      if (betterIdx >= 0) idx = betterIdx;
      const [chosen] = pickOrder.splice(idx, 1);
      groupBuckets[gi].push(chosen);
    }
  }

  const groups = groupIds.map((gid, gi) => {
    const teams = groupBuckets[gi];
    const table = {};
    for (const id of teams) table[id] = makeTableRow(getNationalTeam(id));
    return {
      id: gid,
      name: `Grupo ${gid}`,
      teams,
      fixtures: buildGroupFixtures(teams),
      table,
    };
  });

  const userInTournament = qualified16.includes(nt.teamId);
  const prevHistory = nt.worldCup?.history || [];
  nt.worldCup = {
    cycle: q.cycle || 1,
    status: 'draw_ready',
    drawSeen: false,
    pots,
    groups,
    groupRound: 0,
    knockout: { stage: null, ties: [] },
    championId: null,
    userInTournament,
    history: prevHistory,
  };
  nt.pendingEvent = null;
  career.news.unshift({
    week: career.week,
    text: `¡Listo el sorteo del Mundial! 4 grupos de 4 selecciones (Sudamérica + Europa).`,
  });
  return nt.worldCup;
}

/** Confirma que el usuario vio el sorteo animado y activa la Fase de Grupos del Mundial. */
export function confirmWorldCupDrawSeen(career) {
  const nt = ensureNationalTeamState(career);
  const wc = nt.worldCup;
  if (!wc || !wc.groups.length) return null;
  wc.drawSeen = true;
  if (wc.status === 'draw_ready') {
    wc.status = 'groups';
    if (wc.userInTournament) {
      queueNextWorldCupMatch(career);
    } else {
      simulateEntireWorldCup(career);
    }
  }
  return wc;
}

function findUserGroup(nt) {
  return (nt.worldCup?.groups || []).find((g) => g.teams.includes(nt.teamId)) || null;
}

function queueNextWorldCupMatch(career) {
  const nt = ensureNationalTeamState(career);
  const wc = nt.worldCup;
  if (!wc || !wc.userInTournament) return null;

  if (wc.status === 'groups') {
    const grp = findUserGroup(nt);
    if (!grp) return null;
    const fx = grp.fixtures.find((f) => !f.played && (f.homeId === nt.teamId || f.awayId === nt.teamId));
    if (!fx) {
      advanceWorldCupGroupsToKnockout(career);
      return queueNextWorldCupMatch(career);
    }
    const home = fx.homeId === nt.teamId;
    const oppId = home ? fx.awayId : fx.homeId;
    nt.pendingEvent = buildEventFromMeta(nt, {
      id: 'mundial_grupos',
      label: `Mundial ${grp.name} · Fecha ${fx.round}/3`,
      opponentId: oppId,
      round: fx.round,
      groupId: grp.id,
      home,
      knockout: false,
      xp: 185,
      fame: 11,
      week: career.week,
    });
    return nt.pendingEvent;
  }

  if (wc.status === 'knockout' && wc.knockout?.ties?.length) {
    const tie = wc.knockout.ties.find((t) => !t.played && (t.homeId === nt.teamId || t.awayId === nt.teamId));
    if (!tie) return null;
    const home = tie.homeId === nt.teamId;
    const oppId = home ? tie.awayId : tie.homeId;
    const stageLabels = { qf: 'Cuartos de Final', sf: 'Semifinal', final: 'Gran Final' };
    const stageIds = { qf: 'mundial_qf', sf: 'mundial_sf', final: 'mundial_final' };
    nt.pendingEvent = buildEventFromMeta(nt, {
      id: stageIds[tie.stage] || 'mundial_qf',
      label: `Mundial · ${stageLabels[tie.stage] || 'Eliminación'}`,
      opponentId: oppId,
      stage: tie.stage,
      home,
      knockout: true,
      xp: tie.stage === 'final' ? 350 : tie.stage === 'sf' ? 260 : 210,
      fame: tie.stage === 'final' ? 24 : tie.stage === 'sf' ? 16 : 12,
      week: career.week,
    });
    return nt.pendingEvent;
  }
  return null;
}

function advanceWorldCupGroupsToKnockout(career) {
  const nt = ensureNationalTeamState(career);
  const wc = nt.worldCup;
  // Simular partidos restantes de grupos
  for (const grp of wc.groups) {
    for (const f of grp.fixtures) {
      if (f.played) continue;
      const [hg, ag] = simScore(getNationalTeam(f.homeId), getNationalTeam(f.awayId));
      f.played = true; f.homeGoals = hg; f.awayGoals = ag;
      applyMatchToTable(grp.table, f.homeId, f.awayId, hg, ag);
    }
  }
  const tables = wc.groups.map((g) => getSortedWorldCupGroupTable(g, nt.teamId));
  const A = tables[0], B = tables[1], C = tables[2], D = tables[3];
  const pairs = [
    [A[0].id, B[1].id],
    [C[0].id, D[1].id],
    [B[0].id, A[1].id],
    [D[0].id, C[1].id],
  ];
  wc.groupRound = 3;
  wc.status = 'knockout';
  wc.knockout = {
    stage: 'qf',
    ties: pairs.map(([homeId, awayId], i) => ({
      id: `qf_${i}`,
      stage: 'qf',
      homeId,
      awayId,
      played: false,
      homeGoals: null,
      awayGoals: null,
      penHome: null,
      penAway: null,
      winnerId: null,
    })),
  };

  const alive = pairs.flat().includes(nt.teamId);
  if (!alive && wc.userInTournament) {
    wc.userInTournament = false;
    career.news.unshift({
      week: career.week,
      text: `${nt.country} quedó eliminado en fase de grupos del Mundial.`,
    });
    simulateRemainingKnockout(career);
    wc.status = 'eliminated';
  } else if (alive) {
    career.news.unshift({
      week: career.week,
      text: `¡${nt.country} avanzó a Cuartos de Final del Mundial!`,
    });
  }
}

function simKnockoutTie(tie) {
  const [hg, ag] = simScore(getNationalTeam(tie.homeId), getNationalTeam(tie.awayId));
  tie.played = true;
  tie.homeGoals = hg;
  tie.awayGoals = ag;
  if (hg === ag) {
    const hOvr = getNationalTeam(tie.homeId).ovr || 80;
    const aOvr = getNationalTeam(tie.awayId).ovr || 80;
    const hWin = Math.random() < clamp(0.5 + (hOvr - aOvr) * 0.015, 0.3, 0.7);
    tie.penHome = hWin ? 5 : 4;
    tie.penAway = hWin ? 4 : 5;
    tie.winnerId = hWin ? tie.homeId : tie.awayId;
  } else {
    tie.winnerId = hg > ag ? tie.homeId : tie.awayId;
  }
}

function advanceKnockoutStageIfReady(career) {
  const nt = ensureNationalTeamState(career);
  const wc = nt.worldCup;
  const ko = wc.knockout;
  if (!ko || !ko.ties.length) return;
  const allPlayed = ko.ties.every((t) => t.played);
  if (!allPlayed) return;

  if (ko.stage === 'qf') {
    const w = ko.ties.map((t) => t.winnerId);
    ko.stage = 'sf';
    ko.ties = [
      { id: 'sf_0', stage: 'sf', homeId: w[0], awayId: w[1], played: false, homeGoals: null, awayGoals: null, penHome: null, penAway: null, winnerId: null },
      { id: 'sf_1', stage: 'sf', homeId: w[2], awayId: w[3], played: false, homeGoals: null, awayGoals: null, penHome: null, penAway: null, winnerId: null },
    ];
    if (!w.includes(nt.teamId) && wc.userInTournament) {
      wc.userInTournament = false;
      simulateRemainingKnockout(career);
      wc.status = 'eliminated';
    }
  } else if (ko.stage === 'sf') {
    const w = ko.ties.map((t) => t.winnerId);
    ko.stage = 'final';
    ko.ties = [
      { id: 'final_0', stage: 'final', homeId: w[0], awayId: w[1], played: false, homeGoals: null, awayGoals: null, penHome: null, penAway: null, winnerId: null },
    ];
    if (!w.includes(nt.teamId) && wc.userInTournament) {
      wc.userInTournament = false;
      simulateRemainingKnockout(career);
      wc.status = 'eliminated';
    }
  } else if (ko.stage === 'final') {
    const champId = ko.ties[0].winnerId;
    wc.championId = champId;
    const champ = getNationalTeam(champId);
    const wonByUser = champId === nt.teamId;
    wc.status = wonByUser ? 'champion' : wc.userInTournament ? 'eliminated' : 'missed';
    wc.history.unshift({
      cycle: wc.cycle,
      season: career.season,
      championId: champId,
      championName: champ.name,
      championFlag: champ.flag,
      userWon: wonByUser,
    });
    if (wonByUser) {
      const trophy = `Copa del Mundo (${nt.country})`;
      nt.trophies.push(trophy);
      const nar = ensureNarrativeState(career);
      nar.trophies.push(trophy);
      career.player.careerStats.trophies = (career.player.careerStats.trophies || 0) + 1;
      if (career.ecosystem?.records) career.ecosystem.records.titles += 1;
      career.news.unshift({
        week: career.week,
        text: `🏆 ¡CAMPEÓN DEL MUNDO! ${nt.country} levantó la Copa del Mundo en una final histórica.`,
      });
    } else {
      career.news.unshift({
        week: career.week,
        text: `${champ.flag} ${champ.name} se coronó Campeón del Mundo.`,
      });
    }
  }
}

function simulateRemainingKnockout(career) {
  const nt = ensureNationalTeamState(career);
  const wc = nt.worldCup;
  let guard = 0;
  while (wc.knockout?.stage && !wc.championId && guard < 12) {
    guard++;
    for (const t of wc.knockout.ties) {
      if (!t.played) simKnockoutTie(t);
    }
    advanceKnockoutStageIfReady(career);
  }
}

function simulateEntireWorldCup(career) {
  const nt = ensureNationalTeamState(career);
  const wc = nt.worldCup;
  if (!wc.groups.length) return;
  advanceWorldCupGroupsToKnockout(career);
  simulateRemainingKnockout(career);
}

/** Simula los demás partidos de una fecha de Eliminatorias Sudamericanas. */
function simulateOtherQualifierMatches(nt, round, skipHomeId = null, skipAwayId = null) {
  for (const f of nt.qualifiers.fixtures) {
    if (f.round !== round || f.played) continue;
    if (skipHomeId && f.homeId === skipHomeId && f.awayId === skipAwayId) continue;
    const [hg, ag] = simScore(getNationalTeam(f.homeId), getNationalTeam(f.awayId));
    f.played = true;
    f.homeGoals = hg;
    f.awayGoals = ag;
    applyMatchToTable(nt.qualifiers.table, f.homeId, f.awayId, hg, ag);
  }
}

/** Simula una fecha completa de Eliminatorias (útil para avanzar rápido). */
export function simulateQualifiersRound(career) {
  const nt = ensureNationalTeamState(career);
  const q = nt.qualifiers;
  if (q.status !== 'active') return { ok: false, msg: 'Las Eliminatorias ya finalizaron.' };
  const nextFx = q.fixtures.find((f) => !f.played);
  if (!nextFx) {
    finalizeQualifiersIfComplete(career);
    return { ok: true, msg: 'Eliminatorias finalizadas.' };
  }
  const r = nextFx.round;
  simulateOtherQualifierMatches(nt, r);
  q.round = Math.max(q.round, r);
  if (nt.pendingEvent?.id === 'eliminatorias' && nt.pendingEvent.round === r) {
    nt.pendingEvent = null;
  }
  const finished = finalizeQualifiersIfComplete(career);
  if (!finished) queueNextQualifierEvent(career);
  return {
    ok: true,
    finished,
    msg: finished
      ? `¡Eliminatorias completadas! Revisa la tabla de 10 países.`
      : `Fecha ${r}/${QUALIFIER_ROUNDS} simulada. Próxima fecha lista.`,
  };
}

/** Avanza todas las fechas restantes de Eliminatorias hasta llegar a Repechaje o Sorteo del Mundial. */
export function advanceQualifiersToWorldCup(career) {
  const nt = ensureNationalTeamState(career);
  const q = nt.qualifiers;
  let guard = 0;
  while (q.status === 'active' && guard < 25) {
    guard++;
    const nextFx = q.fixtures.find((f) => !f.played);
    if (!nextFx) break;
    simulateOtherQualifierMatches(nt, nextFx.round);
    q.round = Math.max(q.round, nextFx.round);
  }
  nt.pendingEvent = null;
  finalizeQualifiersIfComplete(career);
  return {
    ok: true,
    userResult: q.userResult,
    worldCupStatus: nt.worldCup.status,
    msg: q.userResult === 'qualified'
      ? `¡${nt.country} clasificó al Mundial! Ya puedes ver el sorteo de grupos.`
      : q.userResult === 'repechaje'
        ? `¡${nt.country} terminó 7.º y va a Repechaje contra ${q.repechaje?.oppName}!`
        : `Eliminatorias completadas. Ya puedes ver el sorteo del Mundial.`,
  };
}

/** Reinicia un nuevo ciclo de Eliminatorias y Mundial después de terminar una Copa del Mundo. */
export function startNewQualifierCycle(career) {
  const nt = ensureNationalTeamState(career);
  const nextCycle = (nt.qualifiers?.cycle || 1) + 1;
  const prevHistory = nt.worldCup?.history || [];
  nt.qualifiers = createQualifiersCycle(nextCycle);
  nt.worldCup = { ...createEmptyWorldCup(nextCycle), history: prevHistory };
  nt.pendingEvent = null;
  if (nt.calledUp) queueNextQualifierEvent(career);
  return { ok: true, msg: `¡Comenzaron las Eliminatorias Ciclo #${nextCycle}!` };
}

/** Comprueba si el futbolista merece convocatoria internacional y activa el próximo partido jugable. */
export function checkNationalCallup(career) {
  const nt = ensureNationalTeamState(career);
  const p = career.player;
  if (p.injuryWeeks > 0 || p.fitness < 42) return nt.pendingEvent;

  const eligible = p.ovr >= MIN_OVR_CALLUP && p.form >= MIN_FORM_CALLUP;
  nt.calledUp = eligible;
  if (!eligible) return nt.pendingEvent;

  if (nt.pendingEvent) return nt.pendingEvent;

  // Prioridad 1: Repechaje pendiente
  if (nt.qualifiers.status === 'finished' && nt.qualifiers.userResult === 'repechaje' && nt.qualifiers.repechaje && !nt.qualifiers.repechaje.played) {
    const rep = nt.qualifiers.repechaje;
    nt.pendingEvent = buildEventFromMeta(nt, {
      id: 'repechaje',
      label: 'Repechaje Mundialista',
      opponentId: rep.oppId,
      home: true,
      knockout: true,
      xp: 220,
      fame: 14,
      week: career.week,
    });
    return nt.pendingEvent;
  }

  // Prioridad 2: Partido del Mundial en curso
  if ((nt.worldCup.status === 'groups' || nt.worldCup.status === 'knockout') && nt.worldCup.userInTournament) {
    return queueNextWorldCupMatch(career);
  }

  // Prioridad 3: Eliminatorias Sudamericanas en ventanas internacionales ordenadas
  if (nt.qualifiers.status === 'active' && NATIONAL_WINDOW_WEEKS.includes(career.week || 1)) {
    const ev = queueNextQualifierEvent(career);
    if (ev) {
      career.news.unshift({
        week: career.week,
        text: `¡Convocado por ${nt.country}! ${ev.label} vs ${ev.opponent}.`,
      });
      const nar = ensureNarrativeState(career);
      if (!nar.firstCallupDone) {
        nar.firstCallupDone = true;
        queueNarrativeMilestone(career, { primeraConvocatoria: true });
      }
    }
    return ev;
  }

  return null;
}

/** Registra el resultado de un partido de selección (jugado en 3D o simulado). */
export function recordPlayedNationalMatch(career, payload = {}) {
  const nt = ensureNationalTeamState(career);
  const nar = ensureNarrativeState(career);
  const ev = payload.event || nt.pendingEvent;
  if (!ev) return { ok: false, msg: 'No hay convocatoria activa.' };

  const p = career.player;
  const scoreFor = Number(payload.scoreFor ?? 0);
  const scoreAgainst = Number(payload.scoreAgainst ?? 0);
  const proGoals = Number(payload.proGoals ?? 0);
  const proAssists = Number(payload.proAssists ?? 0);
  const penWin = !!payload.penWin;
  const isDraw = scoreFor === scoreAgainst;
  const won = ev.knockout ? (scoreFor > scoreAgainst || (isDraw && penWin)) : (scoreFor > scoreAgainst);

  nt.caps += 1;
  nt.goals += proGoals;
  nt.assists += proAssists;
  p.fitness = clamp(p.fitness - 8, 20, 100);
  p.morale = clamp(p.morale + (won ? 8 : isDraw ? 3 : -2), 15, 100);
  nar.meters.fame = clamp(nar.meters.fame + (ev.fame || 7) + (won ? 3 : 0), 0, 100);
  const xpMul = 1 + (getOffPitchBonuses(career).xpBonusPct || 0) / 100;
  const xpGain = Math.round(((ev.xp || 110) + proGoals * 42 + proAssists * 20 + (won ? 35 : 0)) * xpMul);
  const leveled = addPlayerXp(p, xpGain);

  let trophyWon = '';
  let extraMsg = '';

  // 1. Eliminatorias CONMEBOL
  if (ev.id === 'eliminatorias') {
    const q = nt.qualifiers;
    const fx = q.fixtures.find((f) => f.round === ev.round && (f.homeId === nt.teamId || f.awayId === nt.teamId) && !f.played);
    if (fx) {
      const hg = fx.homeId === nt.teamId ? scoreFor : scoreAgainst;
      const ag = fx.homeId === nt.teamId ? scoreAgainst : scoreFor;
      fx.played = true;
      fx.homeGoals = hg;
      fx.awayGoals = ag;
      applyMatchToTable(q.table, fx.homeId, fx.awayId, hg, ag);
      simulateOtherQualifierMatches(nt, fx.round, fx.homeId, fx.awayId);
      q.round = Math.max(q.round, fx.round);
    }
    nt.pendingEvent = null;
    const finished = finalizeQualifiersIfComplete(career);
    if (finished) {
      if (q.userResult === 'qualified') extraMsg = ' · 🎉 ¡CLASIFICADOS AL MUNDIAL!';
      else if (q.userResult === 'repechaje') extraMsg = ' · ⚔ 7.º puesto: ¡A REPECHAJE!';
      else extraMsg = ' · Eliminados de Eliminatorias.';
    }
  } else if (ev.id === 'repechaje') {
    // 2. Repechaje Intercontinental (7° CONMEBOL)
    const rep = nt.qualifiers.repechaje;
    if (rep) {
      rep.played = true;
      rep.myGoals = scoreFor;
      rep.oppGoals = scoreAgainst;
      rep.won = won;
    }
    nt.pendingEvent = null;
    if (won) {
      career.news.unshift({ week: career.week, text: `¡${nt.country} GANÓ EL REPECHAJE Y CLASIFICÓ AL MUNDIAL!` });
      extraMsg = ' · 🎉 ¡CLASIFICADOS AL MUNDIAL!';
    } else {
      career.news.unshift({ week: career.week, text: `${nt.country} cayó en el Repechaje Mundialista.` });
      extraMsg = ' · Eliminados en Repechaje.';
    }
    generateWorldCupDraw(career);
  } else if (ev.id === 'mundial_grupos') {
    // 3. Mundial — Fase de Grupos
    const grp = findUserGroup(nt);
    if (grp) {
      const fx = grp.fixtures.find((f) => f.round === ev.round && (f.homeId === nt.teamId || f.awayId === nt.teamId) && !f.played);
      if (fx) {
        const hg = fx.homeId === nt.teamId ? scoreFor : scoreAgainst;
        const ag = fx.homeId === nt.teamId ? scoreAgainst : scoreFor;
        fx.played = true;
        fx.homeGoals = hg;
        fx.awayGoals = ag;
        applyMatchToTable(grp.table, fx.homeId, fx.awayId, hg, ag);
      }
      // Simular el otro partido del mismo grupo y la misma fecha en todos los grupos
      for (const g of nt.worldCup.groups) {
        for (const f of g.fixtures) {
          if (f.round !== ev.round || f.played) continue;
          const [hg, ag] = simScore(getNationalTeam(f.homeId), getNationalTeam(f.awayId));
          f.played = true; f.homeGoals = hg; f.awayGoals = ag;
          applyMatchToTable(g.table, f.homeId, f.awayId, hg, ag);
        }
      }
      nt.worldCup.groupRound = Math.max(nt.worldCup.groupRound || 0, ev.round);
    }
    nt.pendingEvent = null;
    const moreGroupFx = grp && grp.fixtures.some((f) => !f.played && (f.homeId === nt.teamId || f.awayId === nt.teamId));
    if (moreGroupFx) {
      queueNextWorldCupMatch(career);
    } else {
      advanceWorldCupGroupsToKnockout(career);
      if (nt.worldCup.status === 'knockout' && nt.worldCup.userInTournament) {
        queueNextWorldCupMatch(career);
        extraMsg = ' · ¡Avanzas a Cuartos!';
      } else {
        extraMsg = ' · Eliminados en grupos.';
      }
    }
  } else if (ev.id === 'mundial_qf' || ev.id === 'mundial_sf' || ev.id === 'mundial_final') {
    // 4. Mundial — Fase Eliminatoria
    const ko = nt.worldCup.knockout;
    const tie = ko?.ties?.find((t) => !t.played && (t.homeId === nt.teamId || t.awayId === nt.teamId));
    if (tie) {
      const hg = tie.homeId === nt.teamId ? scoreFor : scoreAgainst;
      const ag = tie.homeId === nt.teamId ? scoreAgainst : scoreFor;
      tie.played = true;
      tie.homeGoals = hg;
      tie.awayGoals = ag;
      if (isDraw) {
        tie.penHome = (tie.homeId === nt.teamId) === won ? 5 : 4;
        tie.penAway = (tie.awayId === nt.teamId) === won ? 5 : 4;
      }
      tie.winnerId = won ? nt.teamId : ev.opponentId;
    }
    // Simular los otros cruces de la ronda
    for (const t of (ko?.ties || [])) {
      if (!t.played) simKnockoutTie(t);
    }
    nt.pendingEvent = null;
    advanceKnockoutStageIfReady(career);
    if (nt.worldCup.status === 'champion') {
      trophyWon = `Copa del Mundo (${nt.country})`;
      extraMsg = ` · 🏆 ¡CAMPEÓN DEL MUNDO!`;
    } else if (nt.worldCup.status === 'knockout' && nt.worldCup.userInTournament) {
      queueNextWorldCupMatch(career);
      extraMsg = ' · ¡Avanzas de ronda!';
    } else {
      extraMsg = ' · Eliminados del Mundial.';
    }
  } else {
    nt.pendingEvent = null;
  }

  nt.history.unshift({
    season: career.season,
    week: career.week,
    label: ev.label,
    opponent: ev.opponent,
    score: `${scoreFor}-${scoreAgainst}${isDraw && ev.knockout ? (won ? ' (PEN ✓)' : ' (PEN ✕)') : ''}`,
    goals: proGoals,
    assists: proAssists,
  });
  if (nt.history.length > 20) nt.history.length = 20;

  const scoreStr = `${scoreFor}-${scoreAgainst}${isDraw && ev.knockout ? (won ? ' (PEN)' : ' (PEN)') : ''}`;
  return {
    ok: true,
    won,
    xpGain,
    trophyWon,
    leveled,
    msg: `${ev.label}: ${nt.country} ${scoreStr} ${ev.opponent} · ${proGoals}G ${proAssists}A · +${xpGain} XP${extraMsg}`,
  };
}

/** Simula y resuelve el partido internacional convocado (misma lógica que jugarlo en 3D). */
export function playNationalFixture(career) {
  const nt = ensureNationalTeamState(career);
  const ev = nt.pendingEvent;
  if (!ev) return { ok: false, msg: 'No hay convocatoria activa esta semana.' };
  const p = career.player;
  const myTeam = getNationalTeam(ev.myTeamId || nt.teamId);
  const oppTeam = getNationalTeam(ev.opponentId || ev.opponent);
  const [gA, gB] = simScore(myTeam, oppTeam);
  const scoreFor = clamp(Math.round(gA + (p.ovr - 78) * 0.04), 0, 6);
  const scoreAgainst = gB;
  const proGoals = scoreFor > 0 && Math.random() < 0.62 ? 1 + (scoreFor >= 3 && Math.random() < 0.3 ? 1 : 0) : 0;
  const proAssists = scoreFor - proGoals > 0 && Math.random() < 0.45 ? 1 : 0;
  const penWin = ev.knockout && scoreFor === scoreAgainst ? Math.random() < 0.56 : false;
  return recordPlayedNationalMatch(career, {
    event: ev,
    scoreFor,
    scoreAgainst,
    proGoals,
    proAssists,
    penWin,
    result: scoreFor > scoreAgainst || penWin ? 'win' : scoreFor < scoreAgainst ? 'loss' : 'draw',
  });
}
