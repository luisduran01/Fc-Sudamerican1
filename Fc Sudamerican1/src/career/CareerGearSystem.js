// Sistema funcional de equipamiento especializado, tatuajes con presencia,
// ropa de presentación pre-partido, hitos de patrocinio/contrato,
// personalización de afición/estadio y ropa de prensa/gala para Modo Carrera.
// Todos los ítems afectan estadísticas efectivas, riesgo de lesión, energía,
// fama, afición, confianza del DT e ingresos semanales.

import { clamp } from '../core/MathUtils.js';

const BASE = './src/assets/career';

export const GK_SPECIALTY_ITEMS = [
  {
    id: 'gk_glove_coral',
    slot: 'gloves',
    name: 'Guantes Agarre Coral',
    category: 'Portero',
    costK: 12,
    img: `${BASE}/gk/gk_glove_coral.jpg`,
    attrBoost: { porteria: 3, control: 2 },
    gkSaveBonus: 0.04,
    injuryRiskDelta: -0.04,
    desc: '+3 Portería, +2 Control y +4% precisión en atajadas.',
  },
  {
    id: 'gk_glove_black',
    slot: 'gloves',
    name: 'Guantes Élite Negro',
    category: 'Portero',
    costK: 22,
    img: `${BASE}/gk/gk_glove_black.jpg`,
    attrBoost: { porteria: 4, fisico: 1 },
    gkSaveBonus: 0.06,
    injuryRiskDelta: -0.06,
    desc: '+4 Portería, +1 Físico y +6% efectividad en mano a mano.',
  },
  {
    id: 'gk_glove_green',
    slot: 'gloves',
    name: 'Guantes Reflejos Neón',
    category: 'Portero',
    costK: 28,
    img: `${BASE}/gk/gk_glove_green.jpg`,
    attrBoost: { porteria: 5, ritmo: 2 },
    gkSaveBonus: 0.08,
    xpBonusPct: 4,
    injuryRiskDelta: -0.05,
    desc: '+5 Portería, +2 Ritmo (reacción) y +4% XP en entrenos.',
  },
  {
    id: 'gk_inner_gloves',
    slot: 'innerGloves',
    name: 'Subguantes Térmicos Pro',
    category: 'Portero / Campo',
    costK: 9,
    img: `${BASE}/gk/gk_inner_gloves.jpg`,
    attrBoost: { control: 2 },
    coldResist: 0.08,
    injuryRiskDelta: -0.07,
    desc: '+2 Control en clima frío y -7% riesgo de lesión de mano.',
  },
  {
    id: 'gk_padded_shirt',
    slot: 'baseTop',
    name: 'Camiseta Acolchada Pro',
    category: 'Protección',
    costK: 18,
    img: `${BASE}/gk/gk_padded_shirt.jpg`,
    attrBoost: { fisico: 2 },
    injuryRiskDelta: -0.16,
    fitnessPerWeek: 2,
    desc: '+2 Físico, +2 energía/sem y -16% riesgo de lesión por impacto.',
  },
  {
    id: 'gk_padded_shorts',
    slot: 'baseShorts',
    name: 'Short Acolchado Pro',
    category: 'Protección',
    costK: 14,
    img: `${BASE}/gk/gk_padded_shorts.jpg`,
    attrBoost: { fisico: 2 },
    injuryRiskDelta: -0.12,
    desc: '+2 Físico y -12% riesgo de lesión en caídas y barridas.',
  },
  {
    id: 'gk_headgear',
    slot: 'headgear',
    name: 'Casco Protector Élite',
    category: 'Protección',
    costK: 25,
    img: `${BASE}/gk/gk_headgear.jpg`,
    attrBoost: { defensa: 2, porteria: 1 },
    injuryRiskDelta: -0.26,
    desc: '+2 Defensa aérea, +1 Portería y -26% riesgo de golpe grave.',
  },
];

export const PRO_TATTOO_ITEMS = [
  {
    id: 'tat_leg_compass',
    name: 'Brújula Tribal (Gemelo)',
    zone: 'leg',
    img: `${BASE}/tattoos/tat_leg_compass.jpg`,
    apply: { legTattooLeft: 'aztec_warrior', legTattoo: 'aztec_warrior', tattoo: 'tribal', tattooZone: 'legs' },
    fameBonus: 3,
    fansBonus: 2,
    desc: '+3 Fama y +2 Afición al lucirla. Se refleja en tu avatar.',
  },
  {
    id: 'tat_leg_lion',
    name: 'León Real (Muslo)',
    zone: 'leg',
    img: `${BASE}/tattoos/tat_leg_lion.jpg`,
    apply: { legTattooRight: 'tiger_bamboo', legTattoo: 'tiger_bamboo', tattoo: 'tribal', tattooZone: 'legs' },
    fameBonus: 4,
    moraleBonus: 3,
    desc: '+4 Fama y +3 Moral al aplicarlo. Se refleja en tu avatar.',
  },
  {
    id: 'tat_leg_sleeve',
    name: 'Manga Completa de Pierna',
    zone: 'leg',
    img: `${BASE}/tattoos/tat_leg_sleeve.jpg`,
    apply: { legTattooLeft: 'koi_lotus', legTattooRight: 'koi_lotus', legTattoo: 'koi_lotus', tattoo: 'japanese', tattooZone: 'legs' },
    fameBonus: 6,
    fansBonus: 4,
    desc: '+6 Fama y +4 Afición. Estilo ícono en ambas piernas.',
  },
  {
    id: 'tat_back_wings',
    name: 'Alas y Constelación (Espalda)',
    zone: 'back',
    img: `${BASE}/tattoos/tat_back_wings.jpg`,
    apply: { backTattoo: 'guardian_angel', tattoo: 'wings', tattooZone: 'back' },
    fameBonus: 5,
    trustBonus: 2,
    desc: '+5 Fama y +2 Confianza al aplicarlo. Visible en vista Espalda.',
  },
  {
    id: 'tat_leg_bands',
    name: 'Brazalete 18 (Tobillo)',
    zone: 'leg',
    img: `${BASE}/tattoos/tat_leg_bands.jpg`,
    apply: { legTattooLeft: 'aztec_warrior', legTattooRight: 'aztec_warrior', legTattoo: 'aztec_warrior', tattoo: 'tribal', tattooZone: 'legs' },
    fameBonus: 3,
    moraleBonus: 2,
    desc: '+3 Fama y +2 Moral. Sello personal de cancha.',
  },
];

export const WALKOUT_GEAR_ITEMS = [
  {
    id: 'wk_jacket',
    slot: 'walkoutTop',
    name: 'Chaqueta de Salida Oficial',
    costK: 10,
    img: `${BASE}/walkout/wk_jacket.jpg`,
    moralePerWeek: 2,
    coachTrustBonus: 2,
    fatigueMult: 0.96,
    desc: '+2 moral/sem, +2 Confianza del DT y -4% fatiga de partido.',
  },
  {
    id: 'wk_warmup',
    slot: 'walkoutTop',
    name: 'Camiseta de Calentamiento',
    costK: 12,
    img: `${BASE}/walkout/wk_warmup.jpg`,
    fitnessPerWeek: 4,
    xpBonusPct: 5,
    fatigueMult: 0.92,
    desc: '+4 energía/sem, +5% XP y -8% fatiga por activación previa.',
  },
  {
    id: 'wk_vest',
    slot: 'walkoutVest',
    name: 'Chaleco Térmico Acolchado',
    costK: 14,
    img: `${BASE}/walkout/wk_vest.jpg`,
    fitnessPerWeek: 3,
    coldResist: 0.14,
    fatigueMult: 0.94,
    desc: '+3 energía/sem y protección extra en partidos de invierno.',
  },
  {
    id: 'wk_gilet',
    slot: 'walkoutVest',
    name: 'Chaleco Ligero de Entreno',
    costK: 11,
    img: `${BASE}/walkout/wk_gilet.jpg`,
    fitnessPerWeek: 2,
    xpBonusPct: 4,
    fatigueMult: 0.95,
    desc: '+2 energía/sem, +4% XP en entrenos y -5% fatiga.',
  },
  {
    id: 'wk_pants',
    slot: 'walkoutPants',
    name: 'Pantalón Técnico de Viaje',
    costK: 9,
    img: `${BASE}/walkout/wk_pants.jpg`,
    fitnessPerWeek: 3,
    injuryRiskDelta: -0.05,
    desc: '+3 recuperación semanal y -5% riesgo muscular.',
  },
  {
    id: 'wk_beanie',
    slot: 'walkoutHat',
    name: 'Gorro Térmico Pre-Partido',
    costK: 6,
    img: `${BASE}/walkout/wk_beanie.jpg`,
    moralePerWeek: 2,
    coldResist: 0.10,
    desc: '+2 moral/sem y -10% desgaste térmico en climas fríos.',
  },
];

export const CONTRACT_MILESTONES = [
  {
    id: 'ms_contract',
    title: 'Firma Profesional',
    img: `${BASE}/milestones/ms_contract.jpg`,
    reqLabel: 'Juega 1 partido oficial',
    rewardLabel: '+$18k · +1 PT · +4 Fama',
    check: (c) => (c.player?.careerStats?.apps || 0) >= 1,
    reward: { cashK: 18, sp: 1, fame: 4, sponsorMultPct: 0 },
  },
  {
    id: 'ms_handshake',
    title: 'Alianza Comercial',
    img: `${BASE}/milestones/ms_handshake.jpg`,
    reqLabel: 'Firma 1 patrocinador',
    rewardLabel: '+$25k · +5 Fama · +10% patrocinios',
    check: (c) => (c.offPitch?.activeSponsors?.length || 0) >= 1,
    reward: { cashK: 25, sp: 0, fame: 5, sponsorMultPct: 10 },
  },
  {
    id: 'ms_media',
    title: 'Ícono de Medios',
    img: `${BASE}/milestones/ms_media.jpg`,
    reqLabel: 'Alcanza 45 de Fama',
    rewardLabel: '+$40k · +6 Afición · +10% patrocinios',
    check: (c) => (c.narrative?.meters?.fame || 0) >= 45,
    reward: { cashK: 40, sp: 0, fans: 6, sponsorMultPct: 10 },
  },
  {
    id: 'ms_boot_medal',
    title: 'Figura de Cancha',
    img: `${BASE}/milestones/ms_boot_medal.jpg`,
    reqLabel: '5 goles/asistencias o 15 atajadas',
    rewardLabel: '+$55k · +2 PTS · +6 Fama',
    check: (c) => {
      const cs = c.player?.careerStats || {};
      return ((cs.goals || 0) + (cs.assists || 0)) >= 5 || (cs.saves || 0) >= 15;
    },
    reward: { cashK: 55, sp: 2, fame: 6, sponsorMultPct: 0 },
  },
  {
    id: 'ms_boot_box',
    title: 'Edición Firma Exclusiva',
    img: `${BASE}/milestones/ms_boot_box.jpg`,
    reqLabel: '12 partidos o 1 trofeo ganado',
    rewardLabel: '+$90k · +3 PTS · +15% patrocinios',
    check: (c) => {
      const apps = c.player?.careerStats?.apps || 0;
      const tr = (c.narrative?.trophies?.length || 0) + (c.player?.careerStats?.trophies || 0);
      return apps >= 12 || tr >= 1;
    },
    reward: { cashK: 90, sp: 3, fame: 8, sponsorMultPct: 15 },
  },
];

export const SPONSOR_TIER_BADGES = [
  { id: 'star', label: 'PLATA', minClaims: 1, bonusPct: 10, img: `${BASE}/milestones/ms_tier_star.jpg`, color: '#cbd5e1' },
  { id: 'bolt', label: 'ORO', minClaims: 3, bonusPct: 20, img: `${BASE}/milestones/ms_tier_bolt.jpg`, color: '#facc15' },
  { id: 'wings', label: 'PLATINO', minClaims: 5, bonusPct: 35, img: `${BASE}/milestones/ms_tier_wings.jpg`, color: '#38bdf8' },
];

export const FAN_CUSTOMIZATION_ITEMS = [
  {
    id: 'fan_flag',
    name: 'Bandera de Tribuna',
    costK: 12,
    weeklyK: 1.5,
    homeBonus: 0.4,
    fameBonus: 2,
    fansBonus: 4,
    img: `${BASE}/fans/fan_flag.jpg`,
    desc: '+$1.5k/sem en merch y +4 Afición. Más aliento en casa.',
  },
  {
    id: 'fan_scarf',
    name: 'Bufandas del Club',
    costK: 15,
    weeklyK: 2.0,
    homeBonus: 0.5,
    moralePerWeek: 1,
    fansBonus: 5,
    img: `${BASE}/fans/fan_scarf.jpg`,
    desc: '+$2.0k/sem, +1 moral/sem y mejor ambiente de local.',
  },
  {
    id: 'fan_banner',
    name: 'Pancarta Gigante #10',
    costK: 20,
    weeklyK: 2.5,
    homeBonus: 0.8,
    fameBonus: 3,
    fansBonus: 6,
    img: `${BASE}/fans/fan_banner.jpg`,
    desc: '+$2.5k/sem, +0.8 OVR de aliento local y +6 Afición.',
  },
  {
    id: 'fan_card',
    name: 'Carta Firmada Colección',
    costK: 28,
    weeklyK: 4.0,
    fameBonus: 5,
    fansBonus: 4,
    img: `${BASE}/fans/fan_card.jpg`,
    desc: '+$4.0k/sem por ventas de colección y +5 Fama.',
  },
  {
    id: 'fan_merch',
    name: 'Línea Oficial Mascota',
    costK: 45,
    weeklyK: 7.0,
    xpBonusPct: 3,
    fameBonus: 6,
    fansBonus: 7,
    img: `${BASE}/fans/fan_merch.jpg`,
    desc: '+$7.0k/sem en tienda oficial, +6 Fama y +3% XP.',
  },
];

export const PRESS_GALA_ITEMS = [
  {
    id: 'gala_hoodie',
    slot: 'pressOutfit',
    name: 'Sudadera Casual Prensa',
    costK: 10,
    img: `${BASE}/gala/gala_hoodie.jpg`,
    fansBonus: 3,
    interviewFansBonus: 3,
    moralePerWeek: 1,
    desc: '+3 Afición en ruedas de prensa y +1 moral semanal.',
  },
  {
    id: 'gala_blazer',
    slot: 'pressOutfit',
    name: 'Saco Ejecutivo Oscuro',
    costK: 14,
    img: `${BASE}/gala/gala_blazer.jpg`,
    coachTrustBonus: 2,
    interviewFameBonus: 2,
    negotiationBonus: 0.08,
    desc: '+2 Confianza en entrevistas y +8% éxito al negociar.',
  },
  {
    id: 'gala_navy_suit',
    slot: 'pressOutfit',
    name: 'Traje Clásico Azul',
    costK: 18,
    img: `${BASE}/gala/gala_navy_suit.jpg`,
    coachTrustBonus: 3,
    interviewFameBonus: 2,
    negotiationBonus: 0.15,
    desc: '+15% éxito en negociaciones de contrato y +3 Confianza.',
  },
  {
    id: 'gala_tuxedo',
    slot: 'pressOutfit',
    name: 'Esmoquin de Gala',
    costK: 35,
    img: `${BASE}/gala/gala_tuxedo.jpg`,
    interviewFameBonus: 5,
    sponsorMultPct: 8,
    fameBonus: 4,
    desc: '+5 Fama en prensa/galas y +8% ingresos de patrocinio.',
  },
  {
    id: 'gala_leather_bag',
    slot: 'pressBag',
    name: 'Set de Viaje de Cuero',
    costK: 16,
    img: `${BASE}/gala/gala_leather_bag.jpg`,
    fitnessPerWeek: 4,
    moralePerWeek: 1,
    desc: '+4 recuperación física/sem en viajes y concentraciones.',
  },
  {
    id: 'gala_sneakers',
    slot: 'pressShoes',
    name: 'Zapatillas Altas Urbanas',
    costK: 13,
    img: `${BASE}/gala/gala_sneakers.jpg`,
    sponsorMultPct: 5,
    fameBonus: 2,
    interviewFansBonus: 2,
    desc: '+2 Fama, +5% ingresos de patrocinio y +2 Afición en prensa.',
  },
];

export const ALL_CAREER_GEAR = [
  ...GK_SPECIALTY_ITEMS,
  ...WALKOUT_GEAR_ITEMS,
  ...PRESS_GALA_ITEMS,
];

export function ensureCareerGearState(career) {
  if (!career) return null;
  if (!career.gear || typeof career.gear !== 'object') {
    career.gear = {
      owned: [],
      equipped: {},
      appliedTattoos: [],
      claimedMilestones: [],
      sponsorMultPct: 0,
    };
  }
  const g = career.gear;
  if (!Array.isArray(g.owned)) g.owned = [];
  if (!g.equipped || typeof g.equipped !== 'object') g.equipped = {};
  if (!Array.isArray(g.appliedTattoos)) g.appliedTattoos = [];
  if (!Array.isArray(g.claimedMilestones)) g.claimedMilestones = [];
  if (typeof g.sponsorMultPct !== 'number') g.sponsorMultPct = 0;

  if (!career.fanShop || typeof career.fanShop !== 'object') {
    career.fanShop = { owned: [], totalMerchK: 0 };
  }
  if (!Array.isArray(career.fanShop.owned)) career.fanShop.owned = [];
  if (typeof career.fanShop.totalMerchK !== 'number') career.fanShop.totalMerchK = 0;
  return { gear: g, fanShop: career.fanShop };
}

export function getActiveSponsorTier(career) {
  const count = career?.gear?.claimedMilestones?.length || 0;
  let active = null;
  for (const b of SPONSOR_TIER_BADGES) {
    if (count >= b.minClaims) active = b;
  }
  return active;
}

/** Calcula todos los bonos reales activos del jugador (partidos, lesiones, XP, energía, ingresos y prensa). */
export function getCareerGearBonuses(career) {
  if (!career) {
    return {
      attrBoost: {},
      gkSaveBonus: 0,
      injuryRiskMult: 1,
      fatigueMult: 1,
      coldResist: 0,
      fitnessPerWeek: 0,
      moralePerWeek: 0,
      xpBonusPct: 0,
      homeBonus: 0,
      merchWeeklyK: 0,
      sponsorMultPct: 0,
      negotiationBonus: 0,
      interviewFameBonus: 0,
      interviewFansBonus: 0,
      coachTrustBonus: 0,
      activeTier: null,
    };
  }
  const { gear, fanShop } = ensureCareerGearState(career);
  const attrBoost = {};
  let gkSaveBonus = 0;
  let injuryRiskDelta = 0;
  let fatigueMult = 1;
  let coldResist = 0;
  let fitnessPerWeek = 0;
  let moralePerWeek = 0;
  let xpBonusPct = 0;
  let homeBonus = 0;
  let merchWeeklyK = 0;
  let sponsorMultPct = gear.sponsorMultPct || 0;
  let negotiationBonus = 0;
  let interviewFameBonus = 0;
  let interviewFansBonus = 0;
  let coachTrustBonus = 0;

  for (const itemId of Object.values(gear.equipped)) {
    const it = ALL_CAREER_GEAR.find((x) => x.id === itemId);
    if (!it) continue;
    if (it.attrBoost) {
      for (const [k, v] of Object.entries(it.attrBoost)) {
        attrBoost[k] = (attrBoost[k] || 0) + v;
      }
    }
    gkSaveBonus += it.gkSaveBonus || 0;
    injuryRiskDelta += it.injuryRiskDelta || 0;
    if (it.fatigueMult) fatigueMult *= it.fatigueMult;
    coldResist += it.coldResist || 0;
    fitnessPerWeek += it.fitnessPerWeek || 0;
    moralePerWeek += it.moralePerWeek || 0;
    xpBonusPct += it.xpBonusPct || 0;
    sponsorMultPct += it.sponsorMultPct || 0;
    negotiationBonus += it.negotiationBonus || 0;
    interviewFameBonus += it.interviewFameBonus || 0;
    interviewFansBonus += it.interviewFansBonus || 0;
    coachTrustBonus += it.coachTrustBonus || 0;
  }

  for (const fid of fanShop.owned) {
    const f = FAN_CUSTOMIZATION_ITEMS.find((x) => x.id === fid);
    if (!f) continue;
    merchWeeklyK += f.weeklyK || 0;
    homeBonus += f.homeBonus || 0;
    moralePerWeek += f.moralePerWeek || 0;
    xpBonusPct += f.xpBonusPct || 0;
  }

  const activeTier = getActiveSponsorTier(career);
  if (activeTier) sponsorMultPct += activeTier.bonusPct;

  return {
    attrBoost,
    gkSaveBonus: Math.round(gkSaveBonus * 100) / 100,
    injuryRiskMult: clamp(1 + injuryRiskDelta, 0.45, 1.0),
    fatigueMult: clamp(fatigueMult, 0.72, 1.0),
    coldResist: Math.min(0.45, coldResist),
    fitnessPerWeek,
    moralePerWeek,
    xpBonusPct,
    homeBonus: Math.round(homeBonus * 10) / 10,
    merchWeeklyK: Math.round(merchWeeklyK * 10) / 10,
    sponsorMultPct,
    negotiationBonus,
    interviewFameBonus,
    interviewFansBonus,
    coachTrustBonus,
    activeTier,
  };
}

/** Devuelve una copia de los atributos del jugador con los bonos reales de equipamiento aplicados. */
export function getBoostedAttrs(career) {
  const base = { ...(career?.player?.attrs || {}) };
  const bon = getCareerGearBonuses(career);
  for (const [k, v] of Object.entries(bon.attrBoost)) {
    if (typeof base[k] === 'number') {
      base[k] = clamp(base[k] + v, 1, 99);
    }
  }
  return base;
}

/** Compra (si no lo tienes) y equipa/desequipa un ítem de portero, presentación o prensa/gala. */
export function buyOrEquipGear(career, itemId) {
  const item = ALL_CAREER_GEAR.find((x) => x.id === itemId);
  if (!item) return { ok: false, msg: 'Artículo no encontrado.' };
  const { gear } = ensureCareerGearState(career);
  const owned = gear.owned.includes(itemId);

  if (!owned) {
    const bal = career.offPitch?.balanceK ?? 0;
    if (bal < item.costK) {
      return { ok: false, msg: `Saldo insuficiente ($${item.costK}k requeridos).` };
    }
    career.offPitch.balanceK = Math.round((bal - item.costK) * 10) / 10;
    gear.owned.push(itemId);
    if (item.fameBonus && career.narrative?.meters) {
      career.narrative.meters.fame = clamp((career.narrative.meters.fame || 0) + item.fameBonus, 0, 100);
    }
    if (item.fansBonus && career.narrative?.meters) {
      career.narrative.meters.fans = clamp((career.narrative.meters.fans || 0) + item.fansBonus, 0, 100);
    }
    if (item.coachTrustBonus && career.narrative?.meters) {
      career.narrative.meters.coachTrust = clamp((career.narrative.meters.coachTrust || 0) + item.coachTrustBonus, 0, 100);
    }
    gear.equipped[item.slot] = itemId;
    career.news?.unshift({ week: career.week, text: `Equipaste ${item.name} (-$${item.costK}k). Bonos activos.` });
    return { ok: true, bought: true, equipped: true, msg: `¡${item.name} comprado y equipado! Bonos activos.` };
  }

  if (gear.equipped[item.slot] === itemId) {
    delete gear.equipped[item.slot];
    return { ok: true, bought: false, equipped: false, msg: `${item.name} desequipado.` };
  }
  gear.equipped[item.slot] = itemId;
  return { ok: true, bought: false, equipped: true, msg: `${item.name} equipado. Bonos activos.` };
}

/** Aplica un tatuaje funcional de piernas o espalda y otorga sus bonos de presencia la primera vez. */
export function applyProTattoo(career, tattooId) {
  const item = PRO_TATTOO_ITEMS.find((x) => x.id === tattooId);
  if (!item) return { ok: false, msg: 'Tatuaje no encontrado.' };
  const { gear } = ensureCareerGearState(career);
  career.player.appearance = { ...(career.player.appearance || {}), ...item.apply };
  let bonusTxt = '';
  if (!gear.appliedTattoos.includes(tattooId)) {
    gear.appliedTattoos.push(tattooId);
    const nar = career.narrative?.meters;
    if (nar) {
      if (item.fameBonus) nar.fame = clamp((nar.fame || 0) + item.fameBonus, 0, 100);
      if (item.fansBonus) nar.fans = clamp((nar.fans || 0) + item.fansBonus, 0, 100);
      if (item.trustBonus) nar.coachTrust = clamp((nar.coachTrust || 0) + item.trustBonus, 0, 100);
    }
    if (item.moraleBonus) career.player.morale = clamp((career.player.morale || 50) + item.moraleBonus, 15, 100);
    bonusTxt = ` (+${item.fameBonus || 0} Fama${item.fansBonus ? `, +${item.fansBonus} Afición` : ''}${item.moraleBonus ? `, +${item.moraleBonus} Moral` : ''})`;
    career.news?.unshift({ week: career.week, text: `Nuevo tatuaje: ${item.name}${bonusTxt}.` });
  }
  return { ok: true, msg: `Tatuaje aplicado: ${item.name}${bonusTxt}.` };
}

/** Reclama la recompensa real de un hito de patrocinio o contrato. */
export function claimContractMilestone(career, msId) {
  const ms = CONTRACT_MILESTONES.find((m) => m.id === msId);
  if (!ms) return { ok: false, msg: 'Hito no encontrado.' };
  const { gear } = ensureCareerGearState(career);
  if (gear.claimedMilestones.includes(msId)) return { ok: false, msg: 'Hito ya reclamado.' };
  if (!ms.check(career)) return { ok: false, msg: `Aún no cumples el requisito: ${ms.reqLabel}.` };

  gear.claimedMilestones.push(msId);
  const rw = ms.reward;
  if (rw.cashK && career.offPitch) {
    career.offPitch.balanceK = Math.round(((career.offPitch.balanceK || 0) + rw.cashK) * 10) / 10;
    career.offPitch.totalEarnedK = Math.round(((career.offPitch.totalEarnedK || 0) + rw.cashK) * 10) / 10;
  }
  if (rw.sp) career.player.skillPoints = (career.player.skillPoints || 0) + rw.sp;
  if (rw.fame && career.narrative?.meters) {
    career.narrative.meters.fame = clamp((career.narrative.meters.fame || 0) + rw.fame, 0, 100);
  }
  if (rw.fans && career.narrative?.meters) {
    career.narrative.meters.fans = clamp((career.narrative.meters.fans || 0) + rw.fans, 0, 100);
  }
  if (rw.sponsorMultPct) gear.sponsorMultPct += rw.sponsorMultPct;
  const tier = getActiveSponsorTier(career);
  career.news?.unshift({ week: career.week, text: `¡Hito reclamado! ${ms.title}: ${ms.rewardLabel}.` });
  return { ok: true, msg: `¡${ms.title} reclamado! (${ms.rewardLabel})${tier ? ` · Rango ${tier.label}` : ''}` };
}

/** Desbloquea un artículo oficial de afición/estadio que genera ingresos semanales y apoyo en casa. */
export function buyFanItem(career, fanId) {
  const item = FAN_CUSTOMIZATION_ITEMS.find((x) => x.id === fanId);
  if (!item) return { ok: false, msg: 'Artículo de afición no encontrado.' };
  const { fanShop } = ensureCareerGearState(career);
  if (fanShop.owned.includes(fanId)) return { ok: false, msg: 'Ya está activo en tu estadio.' };
  const bal = career.offPitch?.balanceK ?? 0;
  if (bal < item.costK) return { ok: false, msg: `Saldo insuficiente ($${item.costK}k requeridos).` };

  career.offPitch.balanceK = Math.round((bal - item.costK) * 10) / 10;
  fanShop.owned.push(fanId);
  if (career.narrative?.meters) {
    if (item.fameBonus) career.narrative.meters.fame = clamp((career.narrative.meters.fame || 0) + item.fameBonus, 0, 100);
    if (item.fansBonus) career.narrative.meters.fans = clamp((career.narrative.meters.fans || 0) + item.fansBonus, 0, 100);
  }
  career.news?.unshift({ week: career.week, text: `Afición: activaste ${item.name} (+$${item.weeklyK}k/sem en tienda).` });
  return { ok: true, msg: `¡${item.name} activo! Genera +$${item.weeklyK}k cada semana.` };
}

/** Aplica beneficios de ropa de prensa/gala al realizar una rueda de prensa o entrevista. */
export function applyPressWearBonus(career) {
  const bon = getCareerGearBonuses(career);
  const nar = career.narrative?.meters;
  if (nar) {
    if (bon.interviewFameBonus) nar.fame = clamp((nar.fame || 0) + bon.interviewFameBonus, 0, 100);
    if (bon.interviewFansBonus) nar.fans = clamp((nar.fans || 0) + bon.interviewFansBonus, 0, 100);
    if (bon.coachTrustBonus) nar.coachTrust = clamp((nar.coachTrust || 0) + Math.min(2, bon.coachTrustBonus), 0, 100);
  }
  const parts = [];
  if (bon.interviewFameBonus) parts.push(`+${bon.interviewFameBonus} Fama`);
  if (bon.interviewFansBonus) parts.push(`+${bon.interviewFansBonus} Afición`);
  if (bon.coachTrustBonus) parts.push(`+${Math.min(2, bon.coachTrustBonus)} Confianza`);
  return parts.length ? ` (Prensa: ${parts.join(', ')})` : '';
}
