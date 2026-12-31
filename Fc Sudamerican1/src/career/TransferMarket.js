// Módulo TransferMarket: solicitudes de cesión o traspaso, ofertas entrantes,
// negociación salarial, contratos y cambios de club del jugador.

import { TEAMS, SA_TEAMS, EU_TEAMS, getTeam, getTeamRegion } from '../data/TeamsData.js';
import { clamp } from '../core/MathUtils.js';
import { calcWeeklyWage } from './PlayerCreator.js';
import { ensureNarrativeState, queueNarrativeMilestone } from './NarrativeSystem.js';
import { ensureContinentalState } from './ContinentalCups.js';
import { rebuildFixturesOnTransfer } from './CareerSave.js';

export function createInitialContract(clubId, wageK, years = 3) {
  return {
    clubId,
    wageK: Math.round(wageK * 10) / 10,
    yearsLeft: years,
    releaseClause: Math.round(Math.max(1.5, wageK * 0.42) * 10) / 10,
    onLoanFrom: null,
    loanWeeksLeft: 0,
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
    .filter((f) => f.played && typeof f.playerRating === 'number' && f.playerRating > 0)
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
  const avgRating = recent.reduce((acc, f) => acc + (f.playerRating || 6.5), 0) / recent.length;
  const goals5 = recent.reduce((acc, f) => acc + (f.playerGoals || 0), 0);
  const assists5 = recent.reduce((acc, f) => acc + (f.playerAssists || 0), 0);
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

export function generateMarketOffers(career, forcedType = null, maxNew = 2, preferEurope = false) {
  const p = career.player;
  const curId = career.contract.clubId;
  const nar = ensureNarrativeState(career);
  const fame = nar.meters?.fame ?? 0;
  const recentForm = getRecentFormAverage(career);
  const formDelta = recentForm.score - 68; // positivo si está en racha, negativo si está en baja
  const euUnlocked = getTeamRegion(curId) === 'eu'
    || p.ovr >= 78
    || (p.ovr >= 76 && (fame >= 55 || recentForm.score >= 82))
    || (p.ovr >= 74 && recentForm.score >= 88 && recentForm.sample >= 3);

  const saPool = SA_TEAMS.filter((t) => t.id !== curId);
  const euPool = EU_TEAMS.filter((t) => t.id !== curId);
  let candidates = saPool;
  if (preferEurope && euUnlocked && euPool.length) {
    candidates = euPool;
  } else if (euUnlocked && euPool.length) {
    // Mezcla ligera: conserva base sudamericana y abre las 5 ligas europeas de élite
    candidates = getTeamRegion(curId) === 'eu'
      ? [...euPool, ...saPool.slice(0, 6)]
      : [...saPool, ...euPool];
  }
  if (!candidates.length) return 0;

  // La forma reciente desplaza el nivel de clubes interesados hasta ±6 puntos de Media
  const perceivedOvr = p.ovr + clamp(formDelta * 0.16, -6, 6);
  const sorted = candidates
    .map((t) => {
      const euBoost = preferEurope && t.region === 'eu' ? -10 : 0;
      return { t, score: Math.abs(t.ovr - (perceivedOvr + (Math.random() * 6 - 2))) + Math.random() * 10 + euBoost };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 8);

  const formFeeMult = clamp(1 + formDelta * 0.011, 0.72, 1.38);
  const formWageMult = clamp(1 + formDelta * 0.0085, 0.78, 1.32);

  let created = 0;
  for (let i = 0; i < maxNew && i < sorted.length; i++) {
    const club = sorted[Math.floor(Math.random() * sorted.length)].t;
    if (career.offers.some((o) => o.clubId === club.id)) continue;
    const isEU = club.region === 'eu';
    const isLoan = forcedType
      ? forcedType === 'loan'
      : (!isEU && ((p.age <= 21 && Math.random() < 0.42) || (recentForm.score < 54 && Math.random() < 0.48)));
    const baseWage = calcWeeklyWage(p.ovr, p.marketValue);
    const euMult = isEU ? 1.38 : 1.0;
    const mult = (isLoan ? 0.90 : clamp((1.04 + Math.random() * 0.18) * formWageMult, 0.80, 1.56)) * euMult;
    const offer = {
      id: `of_${career.week}_${club.id}_${Math.floor(Math.random() * 999)}`,
      clubId: club.id,
      clubName: club.name,
      country: club.country,
      league: club.league,
      region: club.region || 'sa',
      isEliteEurope: isEU,
      clubOvr: club.ovr,
      type: isLoan ? 'loan' : 'transfer',
      feeM: isLoan ? 0 : Math.round(p.marketValue * (isEU ? 1.24 : 0.92 + Math.random() * 0.28) * formFeeMult * 100) / 100,
      wageK: Math.round(baseWage * mult * 10) / 10,
      years: isLoan ? 1 : (2 + Math.floor(Math.random() * 3)),
      role: perceivedOvr >= club.ovr ? 'Titular indiscutible' : perceivedOvr >= club.ovr - 4 ? 'Jugador importante' : 'Rotación',
      formTag: recentForm.label,
      formScore: recentForm.score,
      expiresWeek: career.week + 3,
    };
    if (offer.isEliteEurope && preferEurope) career.offers.unshift(offer);
    else career.offers.push(offer);
    created++;
  }
  return created;
}

/** Pide al agente sondear únicamente las 5 grandes ligas europeas como destino de élite. */
export function requestEuropeanTransfer(career) {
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
  const baseChance = career.transferStatus !== 'happy' ? 0.65 : recentForm.score >= 80 ? 0.50 : recentForm.score >= 68 ? 0.30 : 0.12;
  const extraOffer = recentForm.score >= 84 ? 2 : 1;
  if (career.offers.length < 4 && Math.random() < baseChance) {
    generateMarketOffers(career, career.transferStatus === 'loan_listed' ? 'loan' : null, extraOffer);
  }
}

export function acceptMarketOffer(career, offerId) {
  const idx = career.offers.findIndex((o) => o.id === offerId);
  if (idx < 0) return { ok: false, msg: 'Oferta no disponible.' };
  const offer = career.offers[idx];
  const prevClub = getTeam(career.contract.clubId);

  if (offer.type === 'loan') {
    career.contract.onLoanFrom = prevClub?.id || career.contract.clubId;
    career.contract.loanWeeksLeft = 14;
    career.contract.clubId = offer.clubId;
    career.contract.wageK = offer.wageK;
    career.contract.role = offer.role;
    career.news.unshift({
      week: career.week,
      text: `¡Cesión cerrada! Jugarás a préstamo en ${offer.clubName} ($${offer.wageK}k/sem).`,
    });
  } else {
    career.contract = createInitialContract(offer.clubId, offer.wageK, offer.years);
    career.contract.role = offer.role;
    career.contract.releaseClause = Math.round(Math.max(offer.feeM * 1.4, career.player.marketValue * 1.5) * 10) / 10;
    career.news.unshift({
      week: career.week,
      text: `¡Fichaje oficial! Firmaste por ${offer.years} temporadas con ${offer.clubName} ($${offer.wageK}k/sem).`,
    });
  }

  career.clubId = offer.clubId;
  if (career.player?.mentor && career.player.mentor.clubId !== offer.clubId) {
    const prevM = career.player.mentor.short || career.player.mentor.name;
    career.player.mentor = null;
    career.news.unshift({ week: career.week, text: `Finalizó tu mentoría con ${prevM} tras cambiar de club.` });
  }
  career.transferStatus = 'happy';
  career.player.morale = clamp(career.player.morale + 14, 0, 100);
  career.offers = [];
  if (!Array.isArray(career.transferHistory)) career.transferHistory = [];
  career.transferHistory.unshift({
    season: career.season,
    week: career.week,
    type: offer.type,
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
  return {
    ok: true,
    msg: offer.type === 'loan'
      ? `Ahora estás cedido en ${offer.clubName}${winNote}.`
      : `¡Bienvenido a ${offer.clubName}${offer.isEliteEurope ? ' (Élite Europea)' : ''}!${winNote}.`,
  };
}

export function rejectMarketOffer(career, offerId) {
  career.offers = (career.offers || []).filter((o) => o.id !== offerId);
  return { ok: true, msg: 'Oferta rechazada.' };
}

export function counterOfferWage(career, offerId, raisePct = 15) {
  const offer = (career.offers || []).find((o) => o.id === offerId);
  if (!offer) return { ok: false, msg: 'Oferta no encontrada.' };
  const acceptChance = clamp(0.86 - (raisePct / 45) + (career.player.form - 70) * 0.01, 0.2, 0.92);
  if (Math.random() <= acceptChance) {
    offer.wageK = Math.round(offer.wageK * (1 + raisePct / 100) * 10) / 10;
    return { ok: true, msg: `${offer.clubName} aceptó tu contraoferta: $${offer.wageK}k/sem.` };
  }
  career.offers = career.offers.filter((o) => o.id !== offerId);
  return { ok: false, msg: `${offer.clubName} se retiró de la negociación.` };
}

export function renewCurrentContract(career) {
  const p = career.player;
  const newWage = Math.round(Math.max(career.contract.wageK * 1.12, calcWeeklyWage(p.ovr, p.marketValue)) * 10) / 10;
  career.contract.wageK = newWage;
  career.contract.yearsLeft = 3;
  career.contract.releaseClause = Math.round(p.marketValue * 1.65 * 10) / 10;
  p.morale = clamp(p.morale + 10, 0, 100);
  career.news.unshift({ week: career.week, text: `Renovaste tu contrato hasta por 3 años ($${newWage}k/sem).` });
  return { ok: true, msg: `Contrato renovado por 3 años ($${newWage}k/sem).` };
}
