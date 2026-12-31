// Módulo TransferMarket: solicitudes de cesión o traspaso, ventanas de fichajes,
// ofertas ponderadas por afinidad, relaciones/cooldowns con clubes, inflación por temporada,
// cláusulas de cesión (opción/obligación de compra y recall) y comparación de ofertas.

import { TEAMS, SA_TEAMS, EU_TEAMS, getTeam, getTeamRegion } from '../data/TeamsData.js';
import { clamp } from '../core/MathUtils.js';
import { calcWeeklyWage, getMarketInflationMult } from './PlayerCreator.js';
import { ensureNarrativeState, queueNarrativeMilestone } from './NarrativeSystem.js';
import { ensureContinentalState } from './ContinentalCups.js';
import { rebuildFixturesOnTransfer } from './CareerSave.js';

export function ensureClubRelations(career) {
  if (!career) return {};
  if (!career.clubRelations || typeof career.clubRelations !== 'object') {
    career.clubRelations = {};
  }
  return career.clubRelations;
}

export function getClubRelation(career, clubId) {
  const map = ensureClubRelations(career);
  if (!map[clubId]) map[clubId] = { rep: 0, cooldownWeek: 0, rejections: 0, blockedReason: '' };
  return map[clubId];
}

/** Estado de la ventana de transferencias según región y semana del calendario. */
export function getTransferWindowStatus(career) {
  const region = getTeamRegion(career?.clubId || '') || 'sa';
  const wk = Math.max(1, Number(career?.week || 1));
  const total = Math.max(10, Number(career?.fixtures?.length || 16));
  const midStart = Math.max(5, Math.floor(total * 0.48));
  const midEnd = midStart + 2;
  const openStart = wk >= 1 && wk <= 3;
  const openMid = wk >= midStart && wk <= midEnd;
  const isOpen = openStart || openMid;
  const label = region === 'eu'
    ? (openStart ? 'Ventana de Verano' : openMid ? 'Ventana de Invierno' : 'Mercado Cerrado')
    : (openStart ? 'Ventana Pretemporada' : openMid ? 'Ventana de Mitad de Año' : 'Mercado Cerrado');
  const nextWeek = wk < midStart ? midStart : (wk > midEnd ? total + 1 : wk);
  return {
    isOpen,
    region,
    week: wk,
    label,
    windowLabel: isOpen
      ? `${label} (abierta)`
      : `Cerrado · Próxima ventana: Sem. ${wk < midStart ? midStart : 1} (T${wk > midEnd ? (career?.season || 1) + 1 : (career?.season || 1)})`,
    ranges: [
      { label: region === 'eu' ? 'Verano' : 'Pretemporada', from: 1, to: 3 },
      { label: region === 'eu' ? 'Invierno' : 'Mitad de año', from: midStart, to: midEnd },
    ],
    nextWeek,
  };
}

export function createInitialContract(clubId, wageK, years = 3, season = 1) {
  const inf = getMarketInflationMult(season);
  return {
    clubId,
    wageK: Math.round(wageK * 10) / 10,
    yearsLeft: years,
    releaseClause: Math.round(Math.max(1.5 * inf, wageK * 0.42 * inf) * 10) / 10,
    onLoanFrom: null,
    loanWeeksLeft: 0,
    loanClause: 'simple', // 'simple' | 'buy_option' | 'buy_obligation'
    buyOptionM: 0,
    loanGames: 0,
    loanPoorStreak: 0,
    role: 'Promesa en rotación',
  };
}

export function requestTransfer(career) {
  if (career.transferStatus === 'transfer_listed') {
    return { ok: false, msg: 'Ya estás en lista de traspasos.' };
  }
  career.transferStatus = 'transfer_listed';
  career.player.morale = clamp(career.player.morale - 2, 10, 100);
  career.news.unshift({ week: career.week, text: 'Solicitaste ser declarado transferible.' });
  const spawned = generateMarketOffers(career, 'transfer', 2);
  return { ok: true, msg: `Solicitud aceptada. Llegaron ${spawned} oferta(s) de traspaso.` };
}

export function requestLoan(career) {
  if (career.contract.onLoanFrom) {
    return { ok: false, msg: 'Ya te encuentras jugando a préstamo.' };
  }
  career.transferStatus = 'loan_listed';
  career.news.unshift({ week: career.week, text: 'Solicitaste salir cedido para sumar minutos.' });
  const spawned = generateMarketOffers(career, 'loan', 2);
  return { ok: true, msg: `Solicitud de cesión activa. ${spawned} club(es) interesados.` };
}

export function cancelMarketRequest(career) {
  career.transferStatus = 'happy';
  career.player.morale = clamp(career.player.morale + 4, 10, 100);
  return { ok: true, msg: 'Retiraste tu solicitud y reafirmaste tu compromiso.' };
}

/** Calcula la forma reciente del jugador usando los últimos 5 partidos jugados (rating + goles/asistencias). */
export function getRecentFormAverage(career) {
  const p = career?.player;
  const fallback = clamp(Number(p?.form ?? 70), 30, 100);
  const recent = (career?.fixtures || [])
    .filter((f) => f.played && typeof (f.rating ?? f.playerRating) === 'number' && (f.rating ?? f.playerRating) > 0)
    .slice(-5);
  if (!recent.length) {
    return {
      score: Math.round(fallback),
      avgRating: Number((p?.seasonStats?.avgRating || 6.8).toFixed(2)),
      goals5: 0,
      assists5: 0,
      sample: 0,
      label: fallback >= 80 ? 'Encendido' : fallback >= 68 ? 'Sólida' : fallback >= 55 ? 'Irregular' : 'Baja',
    };
  }
  const avgRating = recent.reduce((acc, f) => acc + (f.rating ?? f.playerRating ?? 6.5), 0) / recent.length;
  const goals5 = recent.reduce((acc, f) => acc + (f.goals ?? f.playerGoals ?? 0), 0);
  const assists5 = recent.reduce((acc, f) => acc + (f.assists ?? f.playerAssists ?? 0), 0);
  const perfScore = clamp(Math.round((avgRating - 5.2) * 22 + goals5 * 6 + assists5 * 4 + fallback * 0.28), 25, 100);
  const label = perfScore >= 82 ? 'En llamas' : perfScore >= 70 ? 'Muy buena' : perfScore >= 56 ? 'Regular' : 'En crisis';
  return {
    score: perfScore,
    avgRating: Number(avgRating.toFixed(2)),
    goals5,
    assists5,
    sample: recent.length,
    label,
  };
}

/** Selección ponderada por rango: favorece fuertemente los mejores candidatos del orden `sorted`. */
function pickWeightedIndex(length, decay = 0.62) {
  if (length <= 1) return 0;
  let total = 0;
  const weights = new Array(length);
  for (let i = 0; i < length; i++) {
    const w = Math.pow(decay, i);
    weights[i] = w;
    total += w;
  }
  let r = Math.random() * total;
  for (let i = 0; i < length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return 0;
}

export function generateMarketOffers(career, forcedType = null, maxNew = 2, preferEurope = false) {
  const p = career.player;
  const curId = career.contract.clubId;
  const curSeason = career.season || 1;
  const nar = ensureNarrativeState(career);
  const fame = nar.meters?.fame ?? 0;
  const recentForm = getRecentFormAverage(career);
  const formDelta = recentForm.score - 68;
  const rels = ensureClubRelations(career);
  const winStatus = getTransferWindowStatus(career);
  const euUnlocked = getTeamRegion(curId) === 'eu'
    || p.ovr >= 78
    || (p.ovr >= 76 && (fame >= 55 || recentForm.score >= 82))
    || (p.ovr >= 74 && recentForm.score >= 88 && recentForm.sample >= 3);

  const isCoolingDown = (id) => {
    const rel = rels[id];
    return !!(rel && rel.cooldownWeek > (career.week || 1));
  };

  const saPool = SA_TEAMS.filter((t) => t.id !== curId && !isCoolingDown(t.id));
  const euPool = EU_TEAMS.filter((t) => t.id !== curId && !isCoolingDown(t.id));
  let candidates = saPool;
  if (preferEurope && euUnlocked && euPool.length) {
    candidates = euPool;
  } else if (euUnlocked && euPool.length && winStatus.isOpen) {
    candidates = getTeamRegion(curId) === 'eu'
      ? [...euPool, ...saPool.slice(0, 6)]
      : [...saPool, ...euPool];
  }
  if (!candidates.length) return 0;

  const perceivedOvr = p.ovr + clamp(formDelta * 0.16, -6, 6);
  const sorted = candidates
    .map((t) => {
      const rel = rels[t.id];
      const repBonus = clamp((rel?.rep || 0) * -0.14, -4, 6);
      const euBoost = preferEurope && t.region === 'eu' ? -10 : 0;
      return { t, score: Math.abs(t.ovr - (perceivedOvr + (Math.random() * 5 - 1.5))) + Math.random() * 7 + repBonus + euBoost };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 8);

  const formFeeMult = clamp(1 + formDelta * 0.011, 0.72, 1.38);
  const formWageMult = clamp(1 + formDelta * 0.0085, 0.78, 1.32);
  const inf = getMarketInflationMult(curSeason);

  const pool = [...sorted];
  let created = 0;
  for (let i = 0; i < maxNew && pool.length > 0; i++) {
    const pickIdx = pickWeightedIndex(pool.length, 0.60);
    const { t: club, score } = pool.splice(pickIdx, 1)[0];
    if (career.offers.some((o) => o.clubId === club.id)) continue;

    const isEU = club.region === 'eu';
    const isLoan = forcedType
      ? forcedType === 'loan'
      : (!isEU && ((p.age <= 21 && Math.random() < 0.42) || (recentForm.score < 54 && Math.random() < 0.48)));

    const baseWage = calcWeeklyWage(p.ovr, p.marketValue, curSeason);
    const rel = rels[club.id];
    const relWageMod = clamp(1 + (rel?.rep || 0) * 0.0025, 0.88, 1.12);
    const euMult = isEU ? 1.38 : 1.0;
    const mult = (isLoan ? 0.90 : clamp((1.04 + Math.random() * 0.18) * formWageMult * relWageMod, 0.80, 1.62)) * euMult;

    let loanClause = 'simple';
    let buyOptionM = 0;
    let loanWeeks = 0;
    if (isLoan) {
      loanWeeks = 10 + Math.floor(Math.random() * 7); // 10..16 semanas
      const roll = Math.random();
      if (roll < 0.36) {
        loanClause = 'buy_option';
        buyOptionM = Math.round(p.marketValue * (0.95 + Math.random() * 0.25) * 100) / 100;
      } else if (roll < 0.56) {
        loanClause = 'buy_obligation';
        buyOptionM = Math.round(p.marketValue * (1.02 + Math.random() * 0.22) * 100) / 100;
      }
    }

    const offer = {
      id: `of_${career.week}_${club.id}_${Math.floor(Math.random() * 999)}`,
      clubId: club.id,
      clubName: club.name,
      country: club.country,
      league: club.league,
      region: club.region || 'sa',
      isEliteEurope: isEU,
      clubOvr: club.ovr,
      fitScore: Math.round(clamp(100 - Math.max(0, score) * 3.5, 45, 99)),
      type: isLoan ? 'loan' : 'transfer',
      loanClause,
      buyOptionM,
      loanWeeks,
      feeM: isLoan ? 0 : Math.round(p.marketValue * (isEU ? 1.24 : 0.92 + Math.random() * 0.28) * formFeeMult * 100) / 100,
      wageK: Math.round(baseWage * mult * 10) / 10,
      inflationMult: inf,
      years: isLoan ? 1 : (2 + Math.floor(Math.random() * 3)),
      role: perceivedOvr >= club.ovr ? 'Titular indiscutible' : perceivedOvr >= club.ovr - 4 ? 'Jugador importante' : 'Rotación',
      formTag: recentForm.label,
      formScore: recentForm.score,
      expiresWeek: career.week + 3,
      counterCount: 0,
    };
    if (offer.isEliteEurope && preferEurope) career.offers.unshift(offer);
    else career.offers.push(offer);
    created++;
  }
  return created;
}

/** Pide al agente sondear únicamente las 5 grandes ligas europeas (requiere ventana abierta). */
export function requestEuropeanTransfer(career) {
  const winStatus = getTransferWindowStatus(career);
  if (!winStatus.isOpen) {
    return {
      ok: false,
      windowClosed: true,
      msg: `Ventana europea cerrada (Sem. ${career.week}). ${winStatus.windowLabel}.`,
    };
  }
  const p = career.player;
  const fame = ensureNarrativeState(career).meters?.fame ?? 0;
  const recentForm = getRecentFormAverage(career);
  const eligible = getTeamRegion(career.clubId) === 'eu'
    || p.ovr >= 78
    || (p.ovr >= 76 && (fame >= 55 || recentForm.score >= 82))
    || (p.ovr >= 74 && recentForm.score >= 88 && recentForm.sample >= 3);
  if (!eligible) {
    return { ok: false, msg: 'Europa pide Media 78+, 76+ con Fama 55%/forma 82, o racha de forma 88+.' };
  }
  const spawned = generateMarketOffers(career, 'transfer', 2, true);
  if (!spawned) return { ok: false, msg: 'No hay nuevas ofertas europeas esta semana.' };
  career.news.unshift({ week: career.week, text: `Tu agente abrió conversaciones con ${spawned} club(es) de la élite europea (forma: ${recentForm.label}).` });
  queueNarrativeMilestone(career, { ofertaEuropa: true });
  return { ok: true, msg: `¡Llegaron ${spawned} oferta(s) de las 5 grandes ligas europeas!` };
}

export function tickMarketOffers(career) {
  career.offers = (career.offers || []).filter((o) => o.expiresWeek >= career.week);
  const recentForm = getRecentFormAverage(career);
  const winStatus = getTransferWindowStatus(career);
  const windowMod = winStatus.isOpen ? 1.25 : 0.45;
  const baseChance = (career.transferStatus !== 'happy' ? 0.65 : recentForm.score >= 80 ? 0.50 : recentForm.score >= 68 ? 0.30 : 0.12) * windowMod;
  const extraOffer = recentForm.score >= 84 ? 2 : 1;
  if (career.offers.length < 4 && Math.random() < clamp(baseChance, 0.08, 0.9)) {
    generateMarketOffers(career, career.transferStatus === 'loan_listed' ? 'loan' : null, extraOffer);
  }
}

/** Devuelve una comparación estructurada entre dos o más ofertas activas. */
export function compareOffers(career, offerIds = []) {
  const pool = (career?.offers || []).filter((o) => !offerIds.length || offerIds.includes(o.id));
  if (!pool.length) return [];
  const maxWage = Math.max(...pool.map((o) => o.wageK || 0), 1);
  const maxOvr = Math.max(...pool.map((o) => o.clubOvr || 0), 1);
  return pool.map((o) => ({
    ...o,
    estClauseM: o.type === 'loan' ? (o.buyOptionM || 0) : Math.round(Math.max((o.feeM || 0) * 1.4, (career.player?.marketValue || 1) * 1.5) * 10) / 10,
    isTopWage: o.wageK === maxWage,
    isTopClub: o.clubOvr === maxOvr,
  }));
}

/** Evalúa el progreso de una cesión: posible devolución anticipada, recall o compra al cierre. */
export function tickLoanStatus(career, perf = null) {
  const c = career?.contract;
  if (!c?.onLoanFrom) return null;
  if (perf && perf.rating > 0) {
    c.loanGames = (c.loanGames || 0) + 1;
    if (perf.rating < 6.1) c.loanPoorStreak = (c.loanPoorStreak || 0) + 1;
    else c.loanPoorStreak = 0;

    // Devolución anticipada por bajo rendimiento prolongado
    if (c.loanGames >= 4 && c.loanPoorStreak >= 3 && Math.random() < 0.55) {
      return finishLoanAndReturn(career, 'devolución anticipada por bajo rendimiento');
    }
    // Recall del club propietario si el jugador explota a préstamo
    const avg = career.player?.seasonStats?.avgRating || 0;
    if (c.loanClause === 'simple' && c.loanGames >= 5 && avg >= 7.8 && c.loanWeeksLeft <= 7 && Math.random() < 0.35) {
      return finishLoanAndReturn(career, 'tu club propietario te repescó por tu gran nivel');
    }
  }
  c.loanWeeksLeft = Math.max(0, (c.loanWeeksLeft || 0) - 1);
  if (c.loanWeeksLeft === 0) {
    if (c.loanClause === 'buy_obligation') {
      return exerciseLoanBuyOption(career, true);
    }
    if (c.loanClause === 'buy_option') {
      c.loanBuyPending = true;
      career.news.unshift({
        week: career.week,
        text: `Finalizó tu cesión: ${getTeam(career.clubId)?.name || 'tu club'} activó tu opción de compra ($${c.buyOptionM}M). Decide en Mercado.`,
      });
      return { event: 'buy_option_ready', buyOptionM: c.buyOptionM };
    }
    return finishLoanAndReturn(career, 'fin de cesión');
  }
  return null;
}

export function finishLoanAndReturn(career, reason = 'fin de cesión') {
  const c = career?.contract;
  if (!c?.onLoanFrom) return { ok: false, msg: 'No estás a préstamo.' };
  const prevId = career.clubId;
  const parentId = c.onLoanFrom;
  const parent = getTeam(parentId);
  career.clubId = parentId;
  c.clubId = parentId;
  c.onLoanFrom = null;
  c.loanWeeksLeft = 0;
  c.loanClause = 'simple';
  c.buyOptionM = 0;
  c.loanBuyPending = false;
  c.loanGames = 0;
  c.loanPoorStreak = 0;
  if (career.player?.mentor && career.player.mentor.clubId !== parentId) {
    career.player.mentor = null;
  }
  rebuildFixturesOnTransfer(career, prevId, parentId);
  career.news.unshift({ week: career.week, text: `Fin de préstamo (${reason}). Regresas a ${parent?.name || 'tu club'}.` });
  return { ok: true, event: 'returned', parentId, msg: `Regresas a ${parent?.name || 'tu club'} (${reason}).` };
}

export function exerciseLoanBuyOption(career, mandatory = false) {
  const c = career?.contract;
  if (!c?.onLoanFrom) return { ok: false, msg: 'No hay opción de compra activa.' };
  const club = getTeam(career.clubId);
  const feeM = c.buyOptionM || career.player?.marketValue || 2;
  const newWage = Math.round(Math.max(c.wageK * 1.12, calcWeeklyWage(career.player.ovr, career.player.marketValue, career.season || 1)) * 10) / 10;
  career.contract = createInitialContract(career.clubId, newWage, 3, career.season || 1);
  career.contract.releaseClause = Math.round(Math.max(feeM * 1.45, career.player.marketValue * 1.6) * 10) / 10;
  career.contract.role = 'Jugador importante';
  career.player.morale = clamp(career.player.morale + 10, 0, 100);
  career.news.unshift({
    week: career.week,
    text: `${mandatory ? 'Obligación' : 'Opción'} de compra ejecutada: ¡ahora eres jugador de ${club?.name || 'tu club'} ($${feeM}M)!`,
  });
  return { ok: true, event: 'bought', feeM, msg: `¡${club?.name || 'El club'} ejecutó la compra por $${feeM}M!` };
}

export function acceptMarketOffer(career, offerId, opts = {}) {
  const idx = career.offers.findIndex((o) => o.id === offerId);
  if (idx < 0) return { ok: false, msg: 'Oferta no disponible.' };
  const offer = career.offers[idx];
  const prevClub = getTeam(career.contract.clubId);
  const competing = career.offers.filter((o) => o.id !== offerId);

  // Guardar las ofertas competidoras descartadas para transparencia y comparación posterior
  career.passedOffers = competing.slice(0, 4).map((o) => ({
    clubName: o.clubName,
    league: o.league || o.country,
    wageK: o.wageK,
    clubOvr: o.clubOvr,
    type: o.type,
    isEliteEurope: !!o.isEliteEurope,
    season: career.season || 1,
    week: career.week || 1,
  }));

  if (offer.type === 'loan') {
    const loanWks = offer.loanWeeks || 14;
    career.contract.onLoanFrom = prevClub?.id || career.contract.clubId;
    career.contract.loanWeeksLeft = loanWks;
    career.contract.loanClause = offer.loanClause || 'simple';
    career.contract.buyOptionM = offer.buyOptionM || 0;
    career.contract.loanBuyPending = false;
    career.contract.loanGames = 0;
    career.contract.loanPoorStreak = 0;
    career.contract.clubId = offer.clubId;
    career.contract.wageK = offer.wageK;
    career.contract.role = offer.role;
    const clTxt = offer.loanClause === 'buy_obligation'
      ? ` con obligación de compra ($${offer.buyOptionM}M)`
      : offer.loanClause === 'buy_option'
        ? ` con opción de compra ($${offer.buyOptionM}M)`
        : '';
    career.news.unshift({
      week: career.week,
      text: `¡Cesión cerrada! Jugarás ${loanWks} sem. a préstamo en ${offer.clubName}${clTxt} ($${offer.wageK}k/sem).`,
    });
  } else {
    career.contract = createInitialContract(offer.clubId, offer.wageK, offer.years, career.season || 1);
    career.contract.role = offer.role;
    const inf = getMarketInflationMult(career.season || 1);
    career.contract.releaseClause = Math.round(Math.max(offer.feeM * 1.4, career.player.marketValue * 1.5 * Math.min(1.2, inf)) * 10) / 10;
    career.news.unshift({
      week: career.week,
      text: `¡Fichaje oficial! Firmaste por ${offer.years} temporadas con ${offer.clubName} ($${offer.wageK}k/sem).`,
    });
  }

  const rel = getClubRelation(career, offer.clubId);
  rel.rep = clamp(rel.rep + 12, -50, 50);

  career.clubId = offer.clubId;
  if (career.player?.mentor && career.player.mentor.clubId !== offer.clubId) {
    const prevM = career.player.mentor.short || career.player.mentor.name;
    career.player.mentor = null;
    career.news.unshift({ week: career.week, text: `Finalizó tu mentoría con ${prevM} tras cambiar de club.` });
  }
  career.transferStatus = 'happy';
  career.player.morale = clamp(career.player.morale + 14, 0, 100);
  // Conservar opcionalmente otras ofertas activas si el caller lo pide explícitamente
  career.offers = opts.keepCompeting ? competing : [];
  if (!Array.isArray(career.transferHistory)) career.transferHistory = [];
  career.transferHistory.unshift({
    season: career.season,
    week: career.week,
    type: offer.type,
    loanClause: offer.loanClause || 'simple',
    fromClub: prevClub?.name || 'Club anterior',
    toClub: offer.clubName,
    feeM: offer.feeM || 0,
    wageK: offer.wageK,
    league: offer.league || '',
  });
  if (career.transferHistory.length > 20) career.transferHistory.length = 20;
  const calInfo = rebuildFixturesOnTransfer(career, prevClub?.id, offer.clubId);
  ensureContinentalState(career, prevClub?.region !== offer.region);
  const nar = ensureNarrativeState(career);
  nar.pendingMilestones.push({ esFichaje: true });
  const winNote = calInfo.crossRegion ? ` · Calendario ajustado a ${calInfo.window} (${calInfo.fixtureCount} fechas)` : ` · ${calInfo.fixtureCount} fechas en ${offer.league || 'tu nueva liga'}`;
  const passedNote = competing.length ? ` (descartaste ${competing.length} oferta(s) en paralelo)` : '';
  return {
    ok: true,
    passedCount: competing.length,
    msg: offer.type === 'loan'
      ? `Ahora estás cedido en ${offer.clubName}${winNote}${passedNote}.`
      : `¡Bienvenido a ${offer.clubName}${offer.isEliteEurope ? ' (Élite Europea)' : ''}!${winNote}${passedNote}.`,
  };
}

export function rejectMarketOffer(career, offerId) {
  const offer = (career.offers || []).find((o) => o.id === offerId);
  if (offer) {
    const rel = getClubRelation(career, offer.clubId);
    rel.rep = clamp(rel.rep - 6, -50, 50);
    rel.cooldownWeek = Math.max(rel.cooldownWeek || 0, (career.week || 1) + 4);
  }
  career.offers = (career.offers || []).filter((o) => o.id !== offerId);
  return { ok: true, msg: 'Oferta rechazada.' };
}

export function counterOfferWage(career, offerId, raisePct = 15) {
  const offer = (career.offers || []).find((o) => o.id === offerId);
  if (!offer) return { ok: false, msg: 'Oferta no encontrada.' };
  const rel = getClubRelation(career, offer.clubId);
  offer.counterCount = (offer.counterCount || 0) + 1;
  const repAdj = clamp((rel.rep || 0) * 0.005, -0.18, 0.14);
  const repeatPenalty = Math.max(0, offer.counterCount - 1) * 0.22;
  const acceptChance = clamp(0.84 - (raisePct / 45) + (career.player.form - 70) * 0.01 + repAdj - repeatPenalty, 0.12, 0.92);

  if (Math.random() <= acceptChance) {
    offer.wageK = Math.round(offer.wageK * (1 + raisePct / 100) * 10) / 10;
    rel.rep = clamp(rel.rep + 8, -50, 50);
    return { ok: true, rep: rel.rep, msg: `${offer.clubName} aceptó tu contraoferta: $${offer.wageK}k/sem.` };
  }

  // Penalizar relación y bloquear al club durante varias semanas para evitar ofertas repetidas
  rel.rejections = (rel.rejections || 0) + 1;
  rel.rep = clamp(rel.rep - 18, -50, 50);
  rel.cooldownWeek = (career.week || 1) + 6 + rel.rejections * 2;
  rel.blockedReason = 'Ruptura de negociación salarial';
  const nar = ensureNarrativeState(career);
  if (rel.rejections >= 2) nar.meters.fame = clamp((nar.meters.fame || 0) - 2, 0, 100);
  career.news.unshift({
    week: career.week,
    text: `${offer.clubName} rompió negociaciones tras tu contraoferta (veto temporal hasta S${rel.cooldownWeek}).`,
  });
  career.offers = career.offers.filter((o) => o.id !== offerId);
  return {
    ok: false,
    cooldownWeek: rel.cooldownWeek,
    rep: rel.rep,
    msg: `${offer.clubName} se retiró y pausó contactos hasta la semana ${rel.cooldownWeek} (relación ${rel.rep}).`,
  };
}

export function renewCurrentContract(career) {
  const p = career.player;
  const curSeason = career.season || 1;
  const inf = getMarketInflationMult(curSeason);
  const newWage = Math.round(Math.max(career.contract.wageK * 1.12, calcWeeklyWage(p.ovr, p.marketValue, curSeason)) * 10) / 10;
  career.contract.wageK = newWage;
  career.contract.yearsLeft = 3;
  career.contract.releaseClause = Math.round(p.marketValue * 1.65 * Math.min(1.3, inf) * 10) / 10;
  p.morale = clamp(p.morale + 10, 0, 100);
  career.news.unshift({ week: career.week, text: `Renovaste tu contrato hasta por 3 años ($${newWage}k/sem · cláusula $${career.contract.releaseClause}M).` });
  return { ok: true, msg: `Contrato renovado por 3 años ($${newWage}k/sem · cláusula $${career.contract.releaseClause}M).` };
}
