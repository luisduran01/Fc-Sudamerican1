// Módulo TransferMarket: solicitudes de cesión o traspaso, ofertas entrantes,
// negociación salarial, contratos y cambios de club del jugador.

import { TEAMS, getTeam } from '../data/TeamsData.js';
import { clamp } from '../core/MathUtils.js';
import { calcWeeklyWage } from './PlayerCreator.js';
import { ensureNarrativeState } from './NarrativeSystem.js';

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

export function generateMarketOffers(career, forcedType = null, maxNew = 2) {
  const p = career.player;
  const curId = career.contract.clubId;
  const candidates = TEAMS.filter((t) => t.id !== curId);
  if (!candidates.length) return 0;

  // Priorizar clubes acordes al nivel actual del futbolista
  const sorted = candidates
    .map((t) => ({ t, score: Math.abs(t.ovr - (p.ovr + (Math.random() * 8 - 2))) + Math.random() * 12 }))
    .sort((a, b) => a.score - b.score)
    .slice(0, 8);

  let created = 0;
  for (let i = 0; i < maxNew && i < sorted.length; i++) {
    const club = sorted[Math.floor(Math.random() * sorted.length)].t;
    if (career.offers.some((o) => o.clubId === club.id)) continue;
    const isLoan = forcedType ? forcedType === 'loan' : (p.age <= 21 && Math.random() < 0.45);
    const baseWage = calcWeeklyWage(p.ovr, p.marketValue);
    const mult = isLoan ? 0.92 : clamp(1.06 + (p.form - 65) * 0.008 + Math.random() * 0.22, 0.95, 1.48);
    const offer = {
      id: `of_${career.week}_${club.id}_${Math.floor(Math.random() * 999)}`,
      clubId: club.id,
      clubName: club.name,
      country: club.country,
      clubOvr: club.ovr,
      type: isLoan ? 'loan' : 'transfer',
      feeM: isLoan ? 0 : Math.round(p.marketValue * (0.9 + Math.random() * 0.35) * 100) / 100,
      wageK: Math.round(baseWage * mult * 10) / 10,
      years: isLoan ? 1 : (2 + Math.floor(Math.random() * 3)),
      role: p.ovr >= club.ovr ? 'Titular indiscutible' : p.ovr >= club.ovr - 4 ? 'Jugador importante' : 'Rotación',
      expiresWeek: career.week + 3,
    };
    career.offers.push(offer);
    created++;
  }
  return created;
}

export function tickMarketOffers(career) {
  career.offers = (career.offers || []).filter((o) => o.expiresWeek >= career.week);
  const interestChance = career.transferStatus !== 'happy' ? 0.65 : career.player.form >= 76 ? 0.38 : 0.16;
  if (career.offers.length < 4 && Math.random() < interestChance) {
    generateMarketOffers(career, career.transferStatus === 'loan_listed' ? 'loan' : null, 1);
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
  career.transferStatus = 'happy';
  career.player.morale = clamp(career.player.morale + 14, 0, 100);
  career.offers = [];
  const nar = ensureNarrativeState(career);
  nar.pendingMilestones.push({ esFichaje: true });
  return { ok: true, msg: offer.type === 'loan' ? `Ahora estás cedido en ${offer.clubName}.` : `¡Bienvenido a ${offer.clubName}!` };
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
