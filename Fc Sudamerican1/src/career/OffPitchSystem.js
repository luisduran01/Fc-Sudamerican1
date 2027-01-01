// Módulo OffPitchSystem: finanzas personales, mejoras de estilo de vida,
// acuerdos con patrocinadores según fama y gestión de agente (primas, cláusula, bono por gol).

import { clamp } from '../core/MathUtils.js';
import { ensureNarrativeState, queueNarrativeMilestone } from './NarrativeSystem.js';
import { getWealthTrainingBonuses, tickWealthWeek } from './WealthSystem.js';
import { getCareerGearBonuses, ensureCareerGearState } from './CareerGearSystem.js';

export const LIFESTYLE_ITEMS = [
  {
    id: 'recovery_cryo',
    name: 'Cámara de Crioterapia',
    category: 'Recuperación',
    costK: 45,
    fitnessPerWeek: 6,
    moralePerWeek: 1,
    xpBonusPct: 0,
    fameBonus: 0,
    desc: '+6 energía extra cada semana y recuperación muscular acelerada.',
  },
  {
    id: 'nutrition_chef',
    name: 'Chef y Nutrición Deportiva',
    category: 'Salud',
    costK: 35,
    fitnessPerWeek: 4,
    moralePerWeek: 2,
    xpBonusPct: 5,
    fameBonus: 0,
    desc: '+4 energía semanal, +2 moral y +5% XP en entrenamientos.',
  },
  {
    id: 'personal_coach',
    name: 'Entrenador Personal',
    category: 'Rendimiento',
    costK: 65,
    fitnessPerWeek: 2,
    moralePerWeek: 2,
    xpBonusPct: 18,
    fameBonus: 2,
    desc: '+18% XP en partidos y drills de entrenamiento.',
  },
  {
    id: 'sport_car',
    name: 'Deportivo de Lujo',
    category: 'Estilo de vida',
    costK: 95,
    fitnessPerWeek: 0,
    moralePerWeek: 3,
    xpBonusPct: 0,
    fameBonus: 8,
    desc: '+8 Fama al instante y +3 moral semanal.',
  },
  {
    id: 'penthouse',
    name: 'Residencia VIP',
    category: 'Estilo de vida',
    costK: 160,
    fitnessPerWeek: 5,
    moralePerWeek: 4,
    xpBonusPct: 5,
    fameBonus: 12,
    desc: '+12 Fama, +5 energía y +4 moral semanal.',
  },
  {
    id: 'luxury_watch',
    name: 'Reloj Diamante VIP',
    category: 'Joyas',
    costK: 38,
    fitnessPerWeek: 0,
    moralePerWeek: 1,
    xpBonusPct: 0,
    fameBonus: 5,
    equipWatch: 'diamond',
    desc: '+5 Fama y se equipa automáticamente en tu muñeca (2D y 3D).',
  },
  {
    id: 'diamond_chain',
    name: 'Cadena de Diamantes',
    category: 'Joyas',
    costK: 48,
    fitnessPerWeek: 0,
    moralePerWeek: 1,
    xpBonusPct: 0,
    fameBonus: 6,
    equipChain: 'diamond_chain',
    desc: '+6 Fama y luce en tu cuello durante menús, cinemáticas y partidos.',
  },
  {
    id: 'media_team',
    name: 'Equipo de Prensa y Redes',
    category: 'Imagen',
    costK: 110,
    fitnessPerWeek: 0,
    moralePerWeek: 1,
    xpBonusPct: 0,
    fameBonus: 15,
    desc: '+15 Fama y multiplica tu atractivo para patrocinadores.',
  },
];

export const SPONSOR_DEALS = [
  {
    id: 'local_boots',
    brand: 'Botines Cóndor',
    category: 'Calzado',
    minFame: 20,
    weeklyK: 4.5,
    fameTick: 1,
    bonusClause: { type: 'rating', target: 7.4, amountK: 2.0, label: 'Bonus +$2k si nota ≥ 7.4' },
    penaltyClause: { type: 'rating_below', target: 5.9, amountK: 1.5, label: 'Multa -$1.5k si nota < 5.9' },
    desc: 'Contrato inicial de calzado deportivo.',
  },
  {
    id: 'energy_drink',
    brand: 'Pulso Sport',
    category: 'Hidratación',
    minFame: 40,
    weeklyK: 9.0,
    fameTick: 1,
    bonusClause: { type: 'goal_or_assist', target: 1, amountK: 4.0, label: 'Bonus +$4k por gol o asistencia' },
    penaltyClause: { type: 'rating_below', target: 6.0, amountK: 2.5, label: 'Multa -$2.5k si nota < 6.0' },
    desc: 'Campaña regional de bebida isotónica.',
  },
  {
    id: 'street_wear',
    brand: 'Norte Urbano',
    category: 'Moda',
    minFame: 58,
    weeklyK: 15.0,
    fameTick: 2,
    bonusClause: { type: 'dribbles', target: 3, amountK: 5.5, label: 'Bonus +$5.5k si 3+ regates' },
    penaltyClause: { type: 'rating_below', target: 6.2, amountK: 4.0, label: 'Multa -$4k si nota < 6.2' },
    desc: 'Imagen principal de colección urbana.',
  },
  {
    id: 'global_tech',
    brand: 'Vortex Audio',
    category: 'Tecnología',
    minFame: 74,
    weeklyK: 24.0,
    fameTick: 2,
    bonusClause: { type: 'rating', target: 7.8, amountK: 9.0, label: 'Bonus +$9k si nota ≥ 7.8' },
    penaltyClause: { type: 'rating_below', target: 6.3, amountK: 6.0, label: 'Multa -$6k si nota < 6.3' },
    desc: 'Patrocinio continental premium.',
  },
  {
    id: 'apex_global',
    brand: 'Aura Global',
    category: 'Élite Mundial',
    minFame: 88,
    weeklyK: 38.0,
    fameTick: 3,
    bonusClause: { type: 'goals', target: 1, amountK: 14.0, label: 'Bonus +$14k por marcar gol' },
    penaltyClause: { type: 'rating_below', target: 6.5, amountK: 9.5, label: 'Multa -$9.5k si nota < 6.5' },
    desc: 'Acuerdo mundial de superestrella.',
  },
];

export const AGENT_TIERS = [
  { id: 'standard', name: 'Agente Local', feePct: 5, wageBoostPct: 0, clauseMul: 1.5, hireCostK: 0, desc: 'Contratos básicos y negociación estándar.' },
  { id: 'elite', name: 'Agencia Continental', feePct: 8, wageBoostPct: 14, clauseMul: 1.8, hireCostK: 75, desc: '+14% en primas salariales y mejores ofertas de traspaso.' },
  { id: 'super_agent', name: 'Súper Agente Mundial', feePct: 11, wageBoostPct: 28, clauseMul: 2.2, hireCostK: 185, desc: '+28% en primas, bonos por gol altos y cláusulas élite.' },
];

export function ensureOffPitchState(career) {
  if (!career) return null;
  if (!career.offPitch) {
    career.offPitch = {
      balanceK: 60,
      ownedLifestyle: [],
      activeSponsors: [],
      sponsorLog: [],
      agentTier: 'standard',
      goalBonusK: 2.5,
      totalEarnedK: 60,
      signingBonusPaidK: 0,
    };
  }
  const op = career.offPitch;
  if (!Array.isArray(op.ownedLifestyle)) op.ownedLifestyle = [];
  if (!Array.isArray(op.activeSponsors)) op.activeSponsors = [];
  if (!Array.isArray(op.sponsorLog)) op.sponsorLog = [];
  if (!op.agentTier) op.agentTier = 'standard';
  if (typeof op.goalBonusK !== 'number') op.goalBonusK = 2.5;
  if (typeof op.balanceK !== 'number') op.balanceK = 60;
  return op;
}

/** Calcula el descuento de fama requerido por impacto positivo en redes sociales. */
export function getSocialSponsorDiscount(career) {
  const sentiment = career?.ecosystem?.socialSentiment ?? 0;
  const followers = career?.ecosystem?.followers ?? 0;
  let disc = 0;
  if (sentiment >= 35) disc += 6;
  else if (sentiment >= 15) disc += 3;
  if (followers >= 100000) disc += 4;
  return disc;
}

export function getOffPitchBonuses(career) {
  const op = ensureOffPitchState(career);
  let fitnessPerWeek = 0;
  let moralePerWeek = 0;
  let xpBonusPct = 0;
  for (const id of op.ownedLifestyle) {
    const it = LIFESTYLE_ITEMS.find((x) => x.id === id);
    if (!it) continue;
    fitnessPerWeek += it.fitnessPerWeek;
    moralePerWeek += it.moralePerWeek;
    xpBonusPct += it.xpBonusPct;
  }
  const wb = getWealthTrainingBonuses(career);
  const gb = getCareerGearBonuses(career);
  return {
    fitnessPerWeek: fitnessPerWeek + (wb.fitnessPerWeek || 0) + (gb.fitnessPerWeek || 0),
    moralePerWeek: moralePerWeek + (wb.moralePerWeek || 0) + (gb.moralePerWeek || 0),
    xpBonusPct: xpBonusPct + (wb.xpBonusPct || 0) + (gb.xpBonusPct || 0),
    injuryRecoveryBonus: wb.injuryRecoveryBonus || 0,
    injuryRiskMult: gb.injuryRiskMult,
    fatigueMult: gb.fatigueMult,
    homeBonus: gb.homeBonus,
    merchWeeklyK: gb.merchWeeklyK,
    sponsorMultPct: gb.sponsorMultPct,
    negotiationBonus: gb.negotiationBonus,
  };
}

export function buyLifestyleItem(career, itemId) {
  const op = ensureOffPitchState(career);
  const nar = ensureNarrativeState(career);
  const item = LIFESTYLE_ITEMS.find((x) => x.id === itemId);
  if (!item) return { ok: false, msg: 'Mejora no encontrada.' };
  if (op.ownedLifestyle.includes(itemId)) return { ok: false, msg: 'Ya tienes esta mejora.' };
  if (op.balanceK < item.costK) return { ok: false, msg: `Saldo insuficiente ($${item.costK}k requeridos).` };

  op.balanceK = Math.round((op.balanceK - item.costK) * 10) / 10;
  op.ownedLifestyle.push(itemId);
  if (item.equipWatch) {
    career.player.appearance = career.player.appearance || {};
    career.player.appearance.watch = item.equipWatch;
  }
  if (item.equipChain) {
    career.player.appearance = career.player.appearance || {};
    career.player.appearance.chain = item.equipChain;
  }
  if (item.fameBonus) nar.meters.fame = clamp(nar.meters.fame + item.fameBonus, 0, 100);
  if (item.moralePerWeek) career.player.morale = clamp(career.player.morale + 5, 0, 100);
  career.news.unshift({ week: career.week, text: `Adquiriste ${item.name} (-$${item.costK}k).` });
  queueNarrativeMilestone(career, { compraEstiloVida: true });
  return { ok: true, itemId, msg: `¡${item.name} adquirido!${item.equipWatch || item.equipChain ? ' Equipado en tu jugador.' : ' Bonos activos.'}` };
}

export function signSponsorDeal(career, dealId) {
  const op = ensureOffPitchState(career);
  const nar = ensureNarrativeState(career);
  const deal = SPONSOR_DEALS.find((x) => x.id === dealId);
  if (!deal) return { ok: false, msg: 'Patrocinador no encontrado.' };
  if (op.activeSponsors.includes(dealId)) return { ok: false, msg: 'Acuerdo ya firmado.' };
  const fameReq = Math.max(10, deal.minFame - getSocialSponsorDiscount(career));
  if ((nar.meters.fame || 0) < fameReq) {
    return { ok: false, msg: `Necesitas ${fameReq} de fama (tienes ${nar.meters.fame}).` };
  }
  op.activeSponsors.push(dealId);
  const signBonus = Math.round(deal.weeklyK * 2.5 * 10) / 10;
  op.balanceK = Math.round((op.balanceK + signBonus) * 10) / 10;
  op.totalEarnedK = Math.round((op.totalEarnedK + signBonus) * 10) / 10;
  nar.meters.fame = clamp(nar.meters.fame + deal.fameTick + 2, 0, 100);
  career.news.unshift({ week: career.week, text: `Nuevo patrocinador: ${deal.brand} (+$${deal.weeklyK}k/sem, prima $${signBonus}k).` });
  queueNarrativeMilestone(career, { firmaPatrocinador: true });
  return { ok: true, msg: `¡Firmaste con ${deal.brand}! Prima +$${signBonus}k.` };
}

export function setAgentTier(career, tierId) {
  const op = ensureOffPitchState(career);
  const tier = AGENT_TIERS.find((t) => t.id === tierId);
  if (!tier) return { ok: false, msg: 'Agente inválido.' };
  if (op.agentTier === tierId) return { ok: false, msg: 'Ya trabajas con este agente.' };
  if (op.balanceK < tier.hireCostK) return { ok: false, msg: `Saldo insuficiente ($${tier.hireCostK}k requeridos).` };
  op.balanceK = Math.round((op.balanceK - tier.hireCostK) * 10) / 10;
  op.agentTier = tierId;
  career.contract.releaseClause = Math.round(career.player.marketValue * tier.clauseMul * 10) / 10;
  career.news.unshift({ week: career.week, text: `Contrataste a ${tier.name}.` });
  return { ok: true, msg: `Ahora te representa ${tier.name}.` };
}

export function negotiateGoalBonus(career) {
  const op = ensureOffPitchState(career);
  const tier = AGENT_TIERS.find((t) => t.id === op.agentTier) || AGENT_TIERS[0];
  const nar = ensureNarrativeState(career);
  const maxBonus = tier.id === 'super_agent' ? 14 : tier.id === 'elite' ? 8.5 : 5;
  if (op.goalBonusK >= maxBonus) return { ok: false, msg: `Tu agente ya alcanzó el tope de $${maxBonus}k por gol.` };
  const gb = getCareerGearBonuses(career);
  const chance = clamp(0.55 + (nar.meters.coachTrust - 50) * 0.008 + (tier.wageBoostPct * 0.01) + (gb.negotiationBonus || 0), 0.35, 0.96);
  if (Math.random() <= chance) {
    op.goalBonusK = Math.min(maxBonus, Math.round((op.goalBonusK + 1.5) * 10) / 10);
    const clause = Math.round(career.player.marketValue * tier.clauseMul * 10) / 10;
    career.contract.releaseClause = clause;
    queueNarrativeMilestone(career, { negociacionSalario: true });
    return { ok: true, msg: `¡Éxito! Bono por gol subido a $${op.goalBonusK}k (cláusula $${clause}M).` };
  }
  return { ok: false, msg: 'La directiva rechazó la mejora por ahora.' };
}

/** Evalúa automáticamente las cláusulas de rendimiento (bonus / penalización) de cada patrocinador tras un partido. */
export function evaluateSponsorClauses(career, perf) {
  const op = ensureOffPitchState(career);
  if (!perf || !perf.rating || !op.activeSponsors.length) return { netK: 0, events: [] };
  let netK = 0;
  const events = [];
  for (const id of op.activeSponsors) {
    const d = SPONSOR_DEALS.find((x) => x.id === id);
    if (!d) continue;
    const bc = d.bonusClause;
    const pc = d.penaltyClause;
    let delta = 0;
    let note = '';
    if (bc) {
      const hit = (bc.type === 'rating' && perf.rating >= bc.target)
        || (bc.type === 'goal_or_assist' && ((perf.goals || 0) + (perf.assists || 0)) >= bc.target)
        || (bc.type === 'goals' && (perf.goals || 0) >= bc.target)
        || (bc.type === 'dribbles' && (perf.dribbles || 0) >= bc.target);
      if (hit) {
        delta += bc.amountK;
        note = `${d.brand}: +$${bc.amountK}k (${bc.label})`;
      }
    }
    if (!delta && pc && pc.type === 'rating_below' && perf.rating < pc.target) {
      delta -= pc.amountK;
      note = `${d.brand}: -$${pc.amountK}k (${pc.label})`;
    }
    if (delta !== 0) {
      netK = Math.round((netK + delta) * 10) / 10;
      events.push({ brand: d.brand, deltaK: delta, note });
      op.sponsorLog.unshift({ week: career.week, brand: d.brand, deltaK: delta, note });
    }
  }
  if (op.sponsorLog.length > 12) op.sponsorLog.length = 12;
  if (events.length) {
    career.news.unshift({
      week: career.week,
      text: `Cláusulas de patrocinio: ${events.map((e) => `${e.brand} ${e.deltaK > 0 ? '+' : ''}$${e.deltaK}k`).join(' · ')}.`,
    });
  }
  return { netK, events };
}

/** Cobra salario, patrocinios, bonos por gol, cláusulas de rendimiento y aplica beneficios de estilo de vida cada semana. */
export function tickOffPitchWeek(career, perf = null) {
  const op = ensureOffPitchState(career);
  const nar = ensureNarrativeState(career);
  const bonuses = getOffPitchBonuses(career);
  const agent = AGENT_TIERS.find((t) => t.id === op.agentTier) || AGENT_TIERS[0];

  const { fanShop } = ensureCareerGearState(career);
  const gb = getCareerGearBonuses(career);
  const wageNet = (career.contract?.wageK || 5) * (1 - agent.feePct / 100);
  const sponsorBase = op.activeSponsors.reduce((acc, id) => {
    const s = SPONSOR_DEALS.find((x) => x.id === id);
    return acc + (s ? s.weeklyK : 0);
  }, 0);
  const sponsorIncome = Math.round(sponsorBase * (1 + (gb.sponsorMultPct || 0) / 100) * 10) / 10;
  const merchIncome = gb.merchWeeklyK || 0;
  if (merchIncome > 0 && fanShop) {
    fanShop.totalMerchK = Math.round(((fanShop.totalMerchK || 0) + merchIncome) * 10) / 10;
  }
  const perfObj = (perf && typeof perf === 'object') ? perf : null;
  const clauseRes = evaluateSponsorClauses(career, perfObj);
  const socialSentimentBonus = (career.ecosystem?.socialSentiment || 0) >= 35 ? op.activeSponsors.length * 1.2 : 0;
  const goalBonus = (perfObj?.goals ?? (typeof perf === 'number' ? perf : 0)) * op.goalBonusK;
  const totalIn = Math.round((wageNet + sponsorIncome + merchIncome + socialSentimentBonus + clauseRes.netK + goalBonus) * 10) / 10;

  op.balanceK = Math.max(0, Math.round((op.balanceK + totalIn) * 10) / 10);
  if (totalIn > 0) op.totalEarnedK = Math.round((op.totalEarnedK + totalIn) * 10) / 10;

  career.player.fitness = clamp(career.player.fitness + bonuses.fitnessPerWeek, 15, 100);
  career.player.morale = clamp(career.player.morale + bonuses.moralePerWeek, 15, 100);

  if (op.activeSponsors.length > 0 && Math.random() < 0.35) {
    nar.meters.fame = clamp(nar.meters.fame + 1, 0, 100);
  }
  if (gb.activeTier?.id === 'wings') {
    nar.meters.fame = clamp(nar.meters.fame + 1, 0, 100);
  }
  const wealthRes = tickWealthWeek(career, perfObj);
  return { totalIn, goalBonus, sponsorIncome, merchIncome, clauseNetK: clauseRes.netK, clauseEvents: clauseRes.events, wealthRes };
}
