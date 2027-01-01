// Interfaz del Modo Carrera de Jugador: Creador visual con vista previa SVG en vivo,
// entrenamientos interactivos (drills), progresión de atributos, mercado de traspasos
// y cesiones, contrato, estado físico/moral/lesiones, calendario y guardado JSON.

import { TEAMS, getTeam, getLeague, getLeagueTier, getPairedLeague, getTeamRegion, ATTR_KEYS, ATTR_LABELS } from '../data/TeamsData.js';
import { crestURL } from '../render/Crests.js';
import {
  PLAYER_CAREER_ASSETS, CAREER_POSITIONS, FOOT_OPTIONS, FACE_PRESETS,
  SKIN_TONES, HAIR_STYLES, HAIR_COLORS, HIGHLIGHT_COLORS, EYE_COLORS,
  FACIAL_HAIR_OPTIONS, BROW_STYLES, FACE_DETAIL_OPTIONS, FACE_ACC_OPTIONS,
  BUILD_OPTIONS, HEADBAND_OPTIONS, SLEEVE_STYLES, WRIST_ACC_OPTIONS, WRIST_COLORS,
  WATCH_OPTIONS, CHAIN_OPTIONS, RING_OPTIONS,
  TATTOO_OPTIONS, TATTOO_INK_COLORS, TATTOO_ZONES, CHEST_TATTOO_OPTIONS, BACK_TATTOO_OPTIONS,
  ARM_TATTOO_OPTIONS, LEG_TATTOO_OPTIONS, TATTOO_LIMB_SIDES,
  ARM_SLEEVE_OPTIONS, ARM_SLEEVE_COLORS, KNEE_BRACE_OPTIONS, ANKLE_TAPE_OPTIONS,
  JERSEY_COLLAR_OPTIONS, UNDERSHIRT_COLORS, CAPTAIN_BAND_OPTIONS,
  EARRING_OPTIONS, MOUTHGUARD_OPTIONS, FIELD_GLOVES_OPTIONS,
  SHIN_GUARD_OPTIONS, SHIRT_HEM_OPTIONS, COMPRESSION_SHORTS_OPTIONS,
  STUD_COLOR_OPTIONS, EYE_BLACK_OPTIONS, NECK_TAPE_OPTIONS,
  NOSE_STRIP_OPTIONS, NECK_SCARF_OPTIONS, BOOT_COLLAR_OPTIONS, NUMBER_STYLE_OPTIONS,
  BOOT_COLORS, BOOT_SOLE_OPTIONS,
  BOOT_DESIGNS, BOOT_LACE_COLORS, BOOT_EDITIONS,
  SOCK_STYLES, SOCK_COLORS, SHIRT_FITS, CELEBRATION_OPTIONS, ROLE_STYLE_MAP, CREATOR_PRESETS,
  DEV_TRAITS, defaultDevTraitForPos, getDevTraitDef, getMarketInflationMult,
  defaultCreatorDraft, computePlayerOvr, calcMarketValue, injectPlayerIntoTeam, randomizeCreatorDraft,
} from '../career/PlayerCreator.js';
import {
  TRAINING_DRILLS, getDynamicDrills, ensureLoadState,
  getAvailableMentors, assignMentor, clearMentor,
  spendSkillPoint, ensureMatchObjective,
} from '../career/ProgressionSystem.js';
import {
  requestTransfer, requestLoan, requestEuropeanTransfer, cancelMarketRequest, acceptMarketOffer,
  rejectMarketOffer, counterOfferWage, renewCurrentContract, getTransferWindowStatus,
  compareOffers, exerciseLoanBuyOption, finishLoanAndReturn,
} from '../career/TransferMarket.js';
import {
  createNewPlayerCareer, loadPlayerCareer, savePlayerCareer, deletePlayerCareer,
  exportCareerJSON, importCareerJSON, getNextFixture, simulateNextFixture,
  startNextPlayerSeason, getSeasonWindowInfo, getFixtureMonth,
  getClubCurrentLeague, getSortedPlayerLeagueTable, getMatchdayStatus, buildSubstituteScoreline,
  getUnifiedMatchSchedule, getNextOrderedMatch,
} from '../career/CareerSave.js';
import {
  NARRATIVE_METERS, ensureNarrativeState, evaluateNarrativeTrigger,
  popPendingMilestone, retirePlayerCareer, isClassicMatch, getRivalriesList,
  resolveLockerConflict,
} from '../career/NarrativeSystem.js';
import {
  playCinematic, renderLegacyScreen, playCarArrivalAnimation,
  SPECIAL_CINEMATICS, playAnySpecialCinematic, playPressInterviewCinematic,
} from './CinematicEngine.js';
import { playSeasonAwardsCeremony } from './SeasonAwardsCinematic.js';
import {
  LIFESTYLE_ITEMS, SPONSOR_DEALS, AGENT_TIERS,
  ensureOffPitchState, getOffPitchBonuses, buyLifestyleItem,
  signSponsorDeal, setAgentTier, negotiateGoalBonus,
} from '../career/OffPitchSystem.js';
import {
  SKILL_ARCHETYPES, ensureSkillTreeState, unlockSkillNode, changeTacticalRole,
} from '../career/SkillTree.js';
import {
  ensureEcosystemState, getSquadStatusLabel, getLeagueLeaderboards,
  computePlayerCareerSeasonAwards,
} from '../career/LeagueEcosystem.js';
import {
  ensureNationalTeamState, playNationalFixture,
  getSortedQualifiersTable, getSortedWorldCupGroupTable,
  generateWorldCupDraw, confirmWorldCupDrawSeen,
  simulateQualifiersRound, advanceQualifiersToWorldCup, startNewQualifierCycle,
} from '../career/NationalTeam.js';
import { CONMEBOL_NATIONS, getNationalTeam, getNationalTeamByCountry } from '../data/NationalTeamsData.js';
import { playWorldCupDrawCinematic } from './WorldCupDrawCinematic.js';
import {
  ensureContinentalState, getContinentalCupInfo, playContinentalTie, getEuropeanEliteStatus,
} from '../career/ContinentalCups.js';
import { getNextWeeklyStop } from '../career/CareerLoop.js';
import { openTrainingMinigame } from './InteractiveTraining.js';
import { openKeyMomentsMatch, openInteractiveSimMatch } from './InteractiveMatchDay.js';
import { renderWealthTabHTML, bindWealthLiveInputs, createWealthActions } from './WealthUI.js';
import {
  CAREER_BOOTS_GALLERY, CAREER_HAIR_GALLERY, CAREER_KIT_SHOWCASE,
  CAREER_BUILD_GALLERY, CAREER_TATTOO_SHOWCASE, CAREER_CASUAL_WEAR,
  CAREER_ACCESSORIES_SHOWCASE, CAREER_PITCH_GEAR, CAREER_PERSONAL_EQUIPMENT,
  CAREER_CELEBRATION_GALLERY, CAREER_REPUTATION_BADGES, CAREER_TRAINING_EQUIPMENT_LIST,
  CAREER_MEDIA_ITEMS, CAREER_BALLS, CAREER_TROPHIES,
  getReputationBadge, getMatchBallForFixture, getTrainingGearImg,
  getTraitBadgeImg, getLifestyleImg, getTrophyImg,
} from '../career/CareerVisualAssets.js';
import {
  GK_SPECIALTY_ITEMS, PRO_TATTOO_ITEMS, WALKOUT_GEAR_ITEMS,
  CONTRACT_MILESTONES, SPONSOR_TIER_BADGES, FAN_CUSTOMIZATION_ITEMS,
  PRESS_GALA_ITEMS, ensureCareerGearState, getCareerGearBonuses,
  buyOrEquipGear, applyProTattoo, claimContractMilestone,
  buyFanItem, applyPressWearBonus,
} from '../career/CareerGearSystem.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Ajusta claridad de un color hex (amount entre -1 y 1) para sombras/brillos realistas. */
function shadeHex(hex, amount) {
  const clean = String(hex || '#888888').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '8');
  const num = parseInt(full, 16);
  let r = (num >> 16) & 255;
  let g = (num >> 8) & 255;
  let b = num & 255;
  if (amount >= 0) {
    r = Math.round(r + (255 - r) * amount);
    g = Math.round(g + (255 - g) * amount);
    b = Math.round(b + (255 - b) * amount);
  } else {
    const f = 1 + amount;
    r = Math.round(r * f);
    g = Math.round(g * f);
    b = Math.round(b * f);
  }
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/** Genera motivos vectoriales nítidos de tatuaje para brazo, cuello, pecho o gemelo. */
function renderTattooMotif(tat, ink, x, y, w, h, idPrefix) {
  if (tat === 'japanese') {
    return `<g stroke="${ink}" fill="none" stroke-linecap="round" opacity="0.82">
      <path d="M${x} ${y + h * 0.2} q${w * 0.5} ${-h * 0.14} ${w} 0 q${-w * 0.45} ${h * 0.16} ${-w} ${h * 0.24} q${w * 0.6} ${h * 0.06} ${w} ${h * 0.22}" stroke-width="2.1"/>
      <path d="M${x + w * 0.12} ${y + h * 0.34} q${w * 0.4} ${-h * 0.08} ${w * 0.76} ${h * 0.1}" stroke-width="1.3" opacity="0.72"/>
      <circle cx="${x + w * 0.5}" cy="${y + h * 0.16}" r="${w * 0.18}" fill="${ink}" opacity="0.24"/>
      <path d="M${x + w * 0.22} ${y + h * 0.72} c${w * 0.2} ${-h * 0.14} ${w * 0.46} ${-h * 0.06} ${w * 0.56} ${h * 0.14}" stroke-width="1.9"/>
      <path d="M${x + w * 0.16} ${y + h * 0.84} l${w * 0.68} ${-h * 0.14}" stroke-width="1.2" opacity="0.65"/>
      <circle cx="${x + w * 0.72}" cy="${y + h * 0.52}" r="2.2" fill="${ink}" opacity="0.55"/>
    </g>`;
  }
  if (tat === 'tribal') {
    return `<g fill="${ink}" opacity="0.80">
      <path d="M${x} ${y + h * 0.08} l${w} ${h * 0.14} l${-w * 0.55} ${h * 0.09} l${w * 0.55} ${h * 0.12} l${-w} ${h * 0.12} l${w * 0.62} ${h * 0.12} l${-w * 0.62} ${h * 0.14} l${w} ${h * 0.1} l${-w} ${h * 0.12} z"/>
      <path d="M${x + w * 0.1} ${y + h * 0.04} h${w * 0.8} v3 h${-w * 0.8} z" opacity="0.65"/>
      <path d="M${x + w * 0.1} ${y + h * 0.94} h${w * 0.8} v3 h${-w * 0.8} z" opacity="0.65"/>
    </g>`;
  }
  if (tat === 'lion_crown') {
    const cx = x + w * 0.5;
    return `<g stroke="${ink}" fill="none" opacity="0.84" stroke-linejoin="round">
      <path d="M${x + w * 0.22} ${y + h * 0.22} l${w * 0.12} ${-h * 0.12} l${w * 0.16} ${h * 0.1} l${w * 0.16} ${-h * 0.1} l${w * 0.12} ${h * 0.12} z" fill="${ink}" fill-opacity="0.38" stroke-width="1.3"/>
      <ellipse cx="${cx}" cy="${y + h * 0.5}" rx="${w * 0.36}" ry="${h * 0.24}" stroke-width="1.8"/>
      <path d="M${cx - w * 0.18} ${y + h * 0.44} h${w * 0.1} M${cx + w * 0.08} ${y + h * 0.44} h${w * 0.1}" stroke-width="1.6"/>
      <path d="M${cx} ${y + h * 0.48} l-2 5 h4 z" fill="${ink}"/>
      <path d="M${cx - w * 0.2} ${y + h * 0.62} q${w * 0.2} ${h * 0.12} ${w * 0.4} 0" stroke-width="1.4"/>
      <path d="M${x + w * 0.15} ${y + h * 0.84} h${w * 0.7}" stroke-width="2" stroke-dasharray="3 2"/>
    </g>`;
  }
  if (tat === 'wolf_geo') {
    const cx = x + w * 0.5;
    return `<g stroke="${ink}" fill="${ink}" fill-opacity="0.16" stroke-width="1.3" opacity="0.86">
      <polygon points="${cx},${y + h * 0.12} ${x + w * 0.15},${y + h * 0.32} ${x + w * 0.25},${y + h * 0.72} ${cx},${y + h * 0.88} ${x + w * 0.75},${y + h * 0.72} ${x + w * 0.85},${y + h * 0.32}"/>
      <line x1="${cx}" y1="${y + h * 0.12}" x2="${cx}" y2="${y + h * 0.88}"/>
      <line x1="${x + w * 0.15}" y1="${y + h * 0.32}" x2="${cx}" y2="${y + h * 0.56}"/>
      <line x1="${x + w * 0.85}" y1="${y + h * 0.32}" x2="${cx}" y2="${y + h * 0.56}"/>
      <line x1="${x + w * 0.25}" y1="${y + h * 0.72}" x2="${x + w * 0.75}" y2="${y + h * 0.72}" opacity="0.65"/>
    </g>`;
  }
  if (tat === 'wings') {
    const cx = x + w * 0.5;
    return `<g stroke="${ink}" fill="none" stroke-width="1.6" stroke-linecap="round" opacity="0.82">
      <path d="M${cx} ${y + h * 0.28} c${-w * 0.45} ${-h * 0.12} ${-w * 0.52} ${h * 0.22} ${-w * 0.12} ${h * 0.56}"/>
      <path d="M${cx} ${y + h * 0.28} c${w * 0.45} ${-h * 0.12} ${w * 0.52} ${h * 0.22} ${w * 0.12} ${h * 0.56}"/>
      <path d="M${cx - w * 0.08} ${y + h * 0.38} l${-w * 0.28} ${h * 0.06} M${cx + w * 0.08} ${y + h * 0.38} l${w * 0.28} ${h * 0.06}" stroke-width="1.2"/>
      <path d="M${cx - w * 0.06} ${y + h * 0.52} l${-w * 0.24} ${h * 0.08} M${cx + w * 0.06} ${y + h * 0.52} l${w * 0.24} ${h * 0.08}" stroke-width="1.2"/>
    </g>`;
  }
  // Sleeve geométrico/clásico por defecto
  return `<g id="${idPrefix}_sl" stroke="${ink}" fill="none" stroke-linecap="round" opacity="0.78">
    <path d="M${x + w * 0.1} ${y + h * 0.12} q${w * 0.4} ${h * 0.12} ${w * 0.8} 0" stroke-width="2"/>
    <path d="M${x + w * 0.12} ${y + h * 0.3} l${w * 0.76} ${h * 0.12} l${-w * 0.76} ${h * 0.12} l${w * 0.76} ${h * 0.12}" stroke-width="1.9"/>
    <circle cx="${x + w * 0.5}" cy="${y + h * 0.42}" r="${w * 0.2}" fill="${ink}" fill-opacity="0.18" stroke-width="1.2"/>
    <path d="M${x + w * 0.16} ${y + h * 0.78} q${w * 0.34} ${-h * 0.08} ${w * 0.68} 0 M${x + w * 0.16} ${y + h * 0.88} h${w * 0.68}" stroke-width="1.8"/>
  </g>`;
}

/** Renderiza un avatar/retrato SVG realista en vivo con pelo multicapa, rostro esculpido y tatuajes (incluye dibujados por el usuario). */
export function renderPlayerAvatarSVG(draftOrPlayer, club, opts = {}) {
  const ap = draftOrPlayer.appearance || {};
  const kit = club?.home || { shirt: '#0ea5e9', accent: '#f8fafc', shorts: '#0f172a', socks: '#0ea5e9' };
  const skin = ap.skin || '#cc9268';
  const skinLit = shadeHex(skin, 0.18);
  const skinShade = shadeHex(skin, -0.22);
  const skinDeep = shadeHex(skin, -0.34);
  const hairBase = ap.hairColor || '#161311';
  const hairGrad = ap.hairGradient || shadeHex(hairBase, 0.18);
  const hairSheen = shadeHex(hairBase, 0.38);
  const hairHi = ap.hairHighlight || '#e2c275';
  const hasHi = !!ap.hasHighlights;
  const fadeAmt = Math.max(0, Math.min(1, Number(ap.hairFade ?? 0.45)));
  const hairStyle = ap.hairStyle ?? 1;
  const eyes = ap.eyeColor || '#3b2416';
  const eyeDark = shadeHex(eyes, -0.45);
  const facialHair = ap.facialHair || (FACE_PRESETS[ap.facePreset ?? 1]?.beard === 'full' ? 'full' : FACE_PRESETS[ap.facePreset ?? 1]?.beard === 'stubble' ? 'stubble' : FACE_PRESETS[ap.facePreset ?? 1]?.beard === 'goatee' ? 'goatee' : 'clean');
  const browStyle = ap.browStyle || 'natural';
  const faceDetail = ap.faceDetail || 'none';
  const faceAcc = ap.faceAccessory || 'none';
  const build = ap.build || 'athletic';
  const headband = ap.headband || 'none';
  const sleeveStyle = ap.sleeveStyle || 'short';
  const wristAcc = ap.wristAcc || 'none';
  const wristCol = ap.wristColor || '#f8fafc';
  const watchId = ap.watch || 'none';
  const chainId = ap.chain || 'none';
  const tat = ap.tattoo || 'none';
  const tatInk = ap.tattooInk || '#111827';
  const tatZone = ap.tattooZone || 'arm_l';
  const customTat = ap.customTattoo || '';
  const customHair = ap.customHair || '';
  const bootP = ap.bootPrimary || '#06b6d4';
  const bootA = ap.bootAccent || '#f8fafc';
  const bootSole = ap.bootSole || 'chrome';
  const bootDesign = ap.bootDesign || 'speed_stripes';
  const bootLaces = ap.bootLaces || '#f8fafc';
  const customBoot = ap.customBoot || '';
  const sockStyle = ap.sockStyle || 'high';
  const sockFillCol = ap.sockColor && ap.sockColor !== 'team' ? ap.sockColor : (kit.socks || kit.shirt);
  const fitted = ap.shirtFit === 'fitted';
  const face = FACE_PRESETS[ap.facePreset ?? 1] || FACE_PRESETS[0];
  const number = draftOrPlayer.number || 10;
  const hScale = 0.95 + (((draftOrPlayer.heightCm || 178) - 162) / 40) * 0.10;
  const gid = `hg_${Math.random().toString(36).slice(2, 7)}`;

  const zoom = opts.zoom || 'body';
  if (zoom === 'chest' || zoom === 'back') {
    const isBack = zoom === 'back';
    const tatId = isBack ? (ap.backTattoo || 'none') : (ap.chestTattoo || 'none');
    const tatOpt = (isBack ? BACK_TATTOO_OPTIONS : CHEST_TATTOO_OPTIONS).find((o) => o.id === tatId);
    const tatImg = tatId === 'custom' ? (ap.customTattoo || '') : (tatOpt?.img || '');
    const tatOpacity = Math.max(0.35, Math.min(0.98, Number(isBack ? (ap.backTattooOpacity ?? 0.86) : (ap.chestTattooOpacity ?? 0.86)) || 0.86));
    const bMul = build === 'lean' ? 0.93 : build === 'muscular' ? 1.07 : build === 'stocky' ? 1.11 : 1.0;
    const shHalf = Math.round(62 * bMul);
    const waHalf = Math.round(42 * bMul);
    const neckHalf = Math.round(13 * bMul);
    const shortCol = kit.shorts || '#0f172a';
    const shortAcc = kit.accent || '#e2e8f0';
    const armL = 110 - shHalf - 16;
    const armR = 110 + shHalf - 4;
    const inkOp = isBack ? tatOpacity : tatOpacity;
    const armTatBoth = tat === 'both_arms' || tat === 'full_tribal' || (tatZone === 'both_arms' && tat !== 'none');
    const showL = armTatBoth || tat === 'arm_l' || (tatZone === 'arm_l' && tat !== 'none');
    const showR = armTatBoth || tat === 'arm_r' || (tatZone === 'arm_r' && tat !== 'none');
    return `
      <div class="pc-torso-tat-stage is-${isBack ? 'back' : 'chest'}" aria-label="Vista previa de tatuaje en ${isBack ? 'espalda' : 'pecho'}">
        <span class="pc-torso-side-pill">${isBack ? 'ESPALDA' : 'PECHO'}</span>
        <svg class="pc-torso-tat-svg" viewBox="0 0 220 262">
          <defs>
            <linearGradient id="ts_${gid}" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="${skinDeep}"/>
              <stop offset="22%" stop-color="${skinShade}"/>
              <stop offset="48%" stop-color="${skinLit}"/>
              <stop offset="76%" stop-color="${skin}"/>
              <stop offset="100%" stop-color="${skinDeep}"/>
            </linearGradient>
            <linearGradient id="tsV_${gid}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="rgba(255,255,255,0.12)"/>
              <stop offset="55%" stop-color="rgba(0,0,0,0)"/>
              <stop offset="100%" stop-color="rgba(0,0,0,0.22)"/>
            </linearGradient>
            <radialGradient id="tsGlow_${gid}" cx="50%" cy="42%" r="54%">
              <stop offset="0%" stop-color="rgba(255,255,255,0.16)"/>
              <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
            </radialGradient>
          </defs>
          <!-- Cabeza posterior / cuello -->
          <rect x="${110 - neckHalf}" y="22" width="${neckHalf * 2}" height="34" rx="8" fill="url(#ts_${gid})"/>
          <ellipse cx="110" cy="22" rx="${neckHalf + 8}" ry="16" fill="${isBack ? hairBase : skinShade}" opacity="${isBack ? 0.96 : 0.72}"/>
          ${!isBack ? `<ellipse cx="110" cy="21" rx="${neckHalf + 7}" ry="12" fill="${skinShade}"/>` : `<ellipse cx="110" cy="18" rx="${neckHalf + 8}" ry="13" fill="${hairBase}"/>`}
          <!-- Brazos -->
          <path d="M${110 - shHalf + 4} 58 Q${armL - 5} 78 ${armL + 2} 198 L${armL + 24} 198 Q${armL + 28} 126 ${110 - shHalf + 18} 92 Z" fill="url(#ts_${gid})"/>
          <path d="M${110 + shHalf - 4} 58 Q${armR + 25} 78 ${armR + 18} 198 L${armR - 4} 198 Q${armR - 8} 126 ${110 + shHalf - 18} 92 Z" fill="url(#ts_${gid})"/>
          ${showL ? renderTattooMotif(tat, tatInk, armL + 4, 118, 17, 62, `${gid}tl`) : ''}
          ${showR ? renderTattooMotif(tat, tatInk, armR - 1, 118, 17, 62, `${gid}tr`) : ''}
          <!-- Torso anatómico -->
          <path d="M${110 - neckHalf} 48 Q${110 - shHalf * 0.56} 50 ${110 - shHalf} 68 Q${110 - shHalf - 8} 102 ${110 - shHalf + 14} 126 Q${110 - waHalf - 6} 168 ${110 - waHalf} 222 L${110 + waHalf} 222 Q${110 + waHalf + 6} 168 ${110 + shHalf - 14} 126 Q${110 + shHalf + 8} 102 ${110 + shHalf} 68 Q${110 + shHalf * 0.56} 50 ${110 + neckHalf} 48 Z" fill="url(#ts_${gid})"/>
          <path d="M${110 - neckHalf} 48 Q${110 - shHalf * 0.56} 50 ${110 - shHalf} 68 Q${110 - shHalf - 8} 102 ${110 - shHalf + 14} 126 Q${110 - waHalf - 6} 168 ${110 - waHalf} 222 L${110 + waHalf} 222 Q${110 + waHalf + 6} 168 ${110 + shHalf - 14} 126 Q${110 + shHalf + 8} 102 ${110 + shHalf} 68 Q${110 + shHalf * 0.56} 50 ${110 + neckHalf} 48 Z" fill="url(#tsV_${gid})"/>
          <ellipse cx="110" cy="108" rx="48" ry="42" fill="url(#tsGlow_${gid})"/>
          ${isBack ? `
            <!-- Relieve anatómico de espalda: trapecios, omóplatos y columna -->
            <path d="M110 56 L110 206" stroke="${skinDeep}" stroke-width="2.6" stroke-linecap="round" opacity="0.34"/>
            <path d="M${110 - shHalf * 0.52} 84 Q${110 - shHalf * 0.28} 112 ${110 - shHalf * 0.16} 138" stroke="${skinDeep}" stroke-width="2" fill="none" opacity="0.28"/>
            <path d="M${110 + shHalf * 0.52} 84 Q${110 + shHalf * 0.28} 112 ${110 + shHalf * 0.16} 138" stroke="${skinDeep}" stroke-width="2" fill="none" opacity="0.28"/>
            <path d="M${110 - shHalf * 0.62} 128 Q${110 - waHalf * 0.85} 152 ${110 - waHalf * 0.72} 198" stroke="${skinDeep}" stroke-width="1.8" fill="none" opacity="0.24"/>
            <path d="M${110 + shHalf * 0.62} 128 Q${110 + waHalf * 0.85} 152 ${110 + waHalf * 0.72} 198" stroke="${skinDeep}" stroke-width="1.8" fill="none" opacity="0.24"/>
          ` : `
            <!-- Relieve anatómico frontal: clavículas, pectorales y abdominales -->
            <path d="M${110 - shHalf * 0.52} 66 Q${110 - 16} 73 106 70 M${110 + shHalf * 0.52} 66 Q${110 + 16} 73 114 70" stroke="${skinDeep}" stroke-width="1.6" fill="none" opacity="0.36"/>
            <path d="M${110 - shHalf * 0.62} 102 Q${110 - 24} 114 108 106 M${110 + shHalf * 0.62} 102 Q${110 + 24} 114 112 106" stroke="${skinDeep}" stroke-width="2.2" fill="none" opacity="0.34"/>
            <path d="M110 74 L110 202" stroke="${skinDeep}" stroke-width="1.4" opacity="0.24"/>
            <path d="M93 136 h34 M93 158 h34 M94 180 h32" stroke="${skinDeep}" stroke-width="1.2" opacity="0.2"/>
            <circle cx="${110 - shHalf * 0.38}" cy="100" r="2.2" fill="${skinDeep}" opacity="0.45"/>
            <circle cx="${110 + shHalf * 0.38}" cy="100" r="2.2" fill="${skinDeep}" opacity="0.45"/>
          `}
          <!-- Cintura del short -->
          <rect x="${110 - waHalf - 2}" y="218" width="${(waHalf + 2) * 2}" height="44" rx="5" fill="${shortCol}"/>
          <rect x="${110 - waHalf - 2}" y="218" width="${(waHalf + 2) * 2}" height="7" fill="${shortAcc}" opacity="0.72"/>
          <line x1="110" y1="226" x2="110" y2="262" stroke="rgba(0,0,0,0.3)" stroke-width="2.4"/>
        </svg>
        ${tatImg ? `<div class="pc-torso-tat-clip ${isBack ? 'is-back' : 'is-chest'}">
          <img src="${esc(tatImg)}" alt="Tatuaje realista de ${isBack ? 'espalda' : 'pecho'}" class="pc-torso-tat-img" style="opacity:${inkOp.toFixed(2)}" referrerpolicy="no-referrer"/>
        </div>` : `<div class="pc-torso-empty-hint">${isBack ? 'Elige un tatuaje de espalda' : 'Elige un tatuaje de pecho'}</div>`}
      </div>
    `;
  }
  if (zoom === 'tattoo' || zoom === 'legs') {
    const isLegs = zoom === 'legs';
    const optsList = isLegs ? LEG_TATTOO_OPTIONS : ARM_TATTOO_OPTIONS;
    const legacyId = isLegs ? (ap.legTattoo || 'none') : (ap.armTattoo || 'none');
    const legacySide = isLegs ? (ap.legTattooSide || 'both') : (ap.armTattooSide || 'both');
    const idL = isLegs
      ? (ap.legTattooLeft !== undefined ? ap.legTattooLeft : (legacyId !== 'none' && legacySide !== 'right' ? legacyId : 'none'))
      : (ap.armTattooLeft !== undefined ? ap.armTattooLeft : (legacyId !== 'none' && legacySide !== 'right' ? legacyId : 'none'));
    const idR = isLegs
      ? (ap.legTattooRight !== undefined ? ap.legTattooRight : (legacyId !== 'none' && legacySide !== 'left' ? legacyId : 'none'))
      : (ap.armTattooRight !== undefined ? ap.armTattooRight : (legacyId !== 'none' && legacySide !== 'left' ? legacyId : 'none'));
    const imgFor = (id) => (id === 'custom' ? (ap.customTattoo || '') : (optsList.find((o) => o.id === id)?.img || ''));
    const imgL = imgFor(idL);
    const imgR = imgFor(idR);
    const tatOpacity = Math.max(0.35, Math.min(0.98, Number(isLegs ? (ap.legTattooOpacity ?? 0.88) : (ap.armTattooOpacity ?? 0.88)) || 0.88));
    const shortCol = kit.shorts || '#0f172a';
    const shortAcc = kit.accent || '#e2e8f0';
    return `
      <div class="pc-torso-tat-stage is-${isLegs ? 'legs' : 'arms'}" aria-label="Vista previa de tatuaje en ${isLegs ? 'piernas' : 'brazos'}">
        <span class="pc-torso-side-pill">${isLegs ? 'PIERNAS' : 'BRAZOS'}</span>
        <svg class="pc-torso-tat-svg" viewBox="0 0 220 262">
          <defs>
            <linearGradient id="ls_${gid}" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="${skinDeep}"/>
              <stop offset="28%" stop-color="${skinLit}"/>
              <stop offset="68%" stop-color="${skin}"/>
              <stop offset="100%" stop-color="${skinDeep}"/>
            </linearGradient>
          </defs>
          ${isLegs ? `
            <!-- Short superior -->
            <rect x="44" y="2" width="132" height="36" rx="6" fill="${shortCol}"/>
            <rect x="44" y="32" width="132" height="6" fill="${shortAcc}" opacity="0.8"/>
            <line x1="110" y1="10" x2="110" y2="38" stroke="rgba(0,0,0,0.34)" stroke-width="3"/>
            <!-- Piernas anatómicas -->
            <path d="M56 36 Q52 104 59 156 Q62 192 64 222 L92 222 Q95 190 98 156 Q102 102 99 36 Z" fill="url(#ls_${gid})"/>
            <path d="M121 36 Q118 102 122 156 Q125 190 128 222 L156 222 Q158 192 161 156 Q168 104 164 36 Z" fill="url(#ls_${gid})"/>
            <!-- Relieve de gemelos y rodillas -->
            <ellipse cx="78" cy="112" rx="11" ry="8" fill="${skinDeep}" opacity="0.18"/>
            <ellipse cx="142" cy="112" rx="11" ry="8" fill="${skinDeep}" opacity="0.18"/>
            <!-- Medias bajas / tobillos -->
            <rect x="61" y="218" width="33" height="24" rx="4" fill="${kit.socks || '#f8fafc'}"/>
            <rect x="126" y="218" width="33" height="24" rx="4" fill="${kit.socks || '#f8fafc'}"/>
            <rect x="57" y="240" width="41" height="14" rx="5" fill="${bootP}"/>
            <rect x="122" y="240" width="41" height="14" rx="5" fill="${bootP}"/>
          ` : `
            <!-- Manga corta superior -->
            <rect x="48" y="20" width="48" height="36" rx="10" fill="${kit.shirt}"/>
            <rect x="124" y="20" width="48" height="36" rx="10" fill="${kit.shirt}"/>
            <rect x="48" y="48" width="48" height="7" fill="${kit.accent}" opacity="0.88"/>
            <rect x="124" y="48" width="48" height="7" fill="${kit.accent}" opacity="0.88"/>
            <!-- Brazos anatómicos -->
            <path d="M56 54 Q52 96 56 140 Q60 184 62 222 L88 222 Q92 184 94 140 Q96 96 92 54 Z" fill="url(#ls_${gid})"/>
            <path d="M128 54 Q124 96 126 140 Q128 184 132 222 L158 222 Q160 184 164 140 Q168 96 164 54 Z" fill="url(#ls_${gid})"/>
            <ellipse cx="75" cy="134" rx="12" ry="6" fill="${skinDeep}" opacity="0.18"/>
            <ellipse cx="145" cy="134" rx="12" ry="6" fill="${skinDeep}" opacity="0.18"/>
            <!-- Manos / puños -->
            <rect x="61" y="220" width="28" height="26" rx="10" fill="url(#ls_${gid})"/>
            <rect x="131" y="220" width="28" height="26" rx="10" fill="url(#ls_${gid})"/>
          `}
        </svg>
        ${imgL ? `<div class="pc-limb-tat-clip ${isLegs ? 'is-leg-l' : 'is-arm-l'}"><img src="${esc(imgL)}" alt="Tatuaje ${isLegs ? 'pierna' : 'brazo'} izquierdo" class="pc-limb-tat-img" style="opacity:${tatOpacity.toFixed(2)}" referrerpolicy="no-referrer"/></div>` : ''}
        ${imgR ? `<div class="pc-limb-tat-clip ${isLegs ? 'is-leg-r' : 'is-arm-r'}"><img src="${esc(imgR)}" alt="Tatuaje ${isLegs ? 'pierna' : 'brazo'} derecho" class="pc-limb-tat-img" style="opacity:${tatOpacity.toFixed(2)}" referrerpolicy="no-referrer"/></div>` : ''}
        ${!imgL && !imgR ? `<div class="pc-torso-empty-hint">${isLegs ? 'Elige un tatuaje de pierna' : 'Elige un tatuaje de brazo'}</div>` : ''}
      </div>
    `;
  }
  const viewBox = zoom === 'face' ? '66 20 88 94' : zoom === 'tattoo' ? '44 92 92 100' : zoom === 'boots' ? '64 234 92 54' : zoom === 'hand' ? '34 150 62 46' : zoom === 'bling' ? '46 46 112 136' : '0 0 220 302';

  const buildW = build === 'lean' ? -4 : build === 'muscular' ? 7 : build === 'stocky' ? 10 : 0;
  const armW = build === 'lean' ? 16 : build === 'muscular' ? 21 : build === 'stocky' ? 22 : 18;
  const torsoW = (fitted ? 56 : 64) + buildW;
  const torsoX = 110 - torsoW / 2;
  const jawW = 48 + face.jaw * 0.8;
  const faceX = 110 - jawW / 2;

  const armTatL = (tat === 'arm_l' || tat === 'both_arms' || tat === 'full_tribal'
    || (['japanese', 'tribal', 'lion_crown', 'wolf_geo', 'wings', 'custom'].includes(tat) && (tatZone === 'arm_l' || tatZone === 'both_arms')));
  const armTatR = (tat === 'arm_r' || tat === 'both_arms' || tat === 'full_tribal'
    || (['japanese', 'tribal', 'lion_crown', 'wolf_geo', 'wings', 'custom'].includes(tat) && (tatZone === 'arm_r' || tatZone === 'both_arms')));
  const neckTat = tat === 'neck' || tat === 'full_tribal' || (['japanese', 'tribal', 'lion_crown', 'wolf_geo', 'wings', 'custom'].includes(tat) && tatZone === 'neck');
  const chestTat = (ap.chestTattoo && ap.chestTattoo !== 'none') || tat === 'full_tribal' || (['japanese', 'tribal', 'lion_crown', 'wolf_geo', 'wings', 'custom'].includes(tat) && tatZone === 'chest');
  const calfTat = tat === 'calf' || tat === 'full_tribal' || (['japanese', 'tribal', 'lion_crown', 'wolf_geo', 'wings', 'custom'].includes(tat) && tatZone === 'calf');

  const sockTopY = sockStyle === 'high' ? 212 : sockStyle === 'low' ? 245 : 228;
  const soleCol = bootSole === 'iridescent' ? `url(#irid_${gid})` : bootSole === 'rose_gold' ? '#e8a598' : bootSole === 'gold' ? '#facc15' : bootSole === 'neon' ? '#22c55e' : bootSole === 'chrome' ? '#cbd5e1' : '#334155';
  const hbColors = { white: '#f8fafc', black: '#111827', gold: '#eab308', red: '#dc2626', club: kit.accent || '#38bdf8' };
  const hbColor = headband !== 'none' ? (hbColors[headband] || kit.accent || '#f8fafc') : null;

  // Cabello multicapa realista con hebras, volumen, degradado lateral y brillo especular
  const hairStrands = (color, opacity = 0.45) => `
    <path d="M90 46 Q99 36 108 42 M100 44 Q112 31 124 41 M112 45 Q123 36 131 46 M95 39 Q106 28 119 37" stroke="${color}" stroke-width="1.35" fill="none" stroke-linecap="round" opacity="${opacity}"/>`;
  const hiStreaks = hasHi ? `
    <path d="M96 42 Q105 31 114 38 M112 40 Q120 31 127 41 M102 35 Q110 29 118 35" stroke="${hairHi}" stroke-width="2.1" fill="none" stroke-linecap="round" opacity="0.82"/>` : '';
  const fadeSides = fadeAmt > 0.08 ? `
    <rect x="${faceX - 1}" y="53" width="6.5" height="17" rx="3" fill="url(#fade_${gid})" opacity="${(0.32 + fadeAmt * 0.56).toFixed(2)}"/>
    <rect x="${faceX + jawW - 5.5}" y="53" width="6.5" height="17" rx="3" fill="url(#fade_${gid})" opacity="${(0.32 + fadeAmt * 0.56).toFixed(2)}"/>` : '';

  let hairSVG = '';
  if (hairStyle === 0) {
    // Corto Deportivo
    hairSVG = `<path d="M84 62 Q82 34 110 32 Q138 34 136 62 Q132 50 110 47 Q88 50 84 62 Z" fill="url(#${gid})"/>
      <path d="M86 52 Q110 44 134 52 Q125 36 110 35 Q95 36 86 52 Z" fill="${hairSheen}" opacity="0.24"/>
      ${hairStrands(hairSheen, 0.55)}${hiStreaks}${fadeSides}`;
  } else if (hairStyle === 1) {
    // Degradado Urbano (Low/Mid Fade texturizado)
    hairSVG = `<path d="M85 60 Q82 30 110 28 Q138 30 135 60 Q131 48 110 46 Q89 48 85 60 Z" fill="url(#${gid})"/>
      <path d="M88 46 Q94 27 104 32 Q110 24 117 31 Q126 26 132 45 Q120 42 110 42 Q100 42 88 46 Z" fill="${hairBase}"/>
      <path d="M93 36 Q110 28 127 36" stroke="${hairSheen}" stroke-width="2.2" fill="none" stroke-linecap="round" opacity="0.35"/>
      ${hairStrands(hairSheen, 0.62)}${hiStreaks}${fadeSides}`;
  } else if (hairStyle === 2) {
    // Rizado Volumen
    hairSVG = `<path d="M78 65 Q75 27 110 24 Q145 27 142 65 Q132 49 110 49 Q88 49 78 65 Z" fill="url(#${gid})"/>
      <g fill="${hairBase}">
        <circle cx="88" cy="44" r="8"/><circle cx="96" cy="33" r="8.5"/><circle cx="109" cy="29" r="9.5"/>
        <circle cx="123" cy="33" r="8.5"/><circle cx="132" cy="44" r="8"/><circle cx="85" cy="54" r="5.5"/><circle cx="135" cy="54" r="5.5"/>
      </g>
      <g fill="${hairSheen}" opacity="0.22">
        <circle cx="97" cy="31" r="4"/><circle cx="110" cy="27" r="4.5"/><circle cx="122" cy="32" r="3.8"/>
      </g>${hiStreaks}`;
  } else if (hairStyle === 3) {
    // Melena / Flujo largo
    hairSVG = `<path d="M80 65 Q76 28 110 27 Q144 28 140 65 L145 92 Q137 94 134 86 L133 56 Q110 47 87 56 L86 86 Q83 94 75 92 Z" fill="url(#${gid})"/>
      <path d="M84 52 Q80 80 79 90 M136 52 Q140 80 141 90 M90 42 Q110 29 130 42" stroke="${hairSheen}" stroke-width="1.6" fill="none" opacity="0.45"/>
      ${hairStrands(hairSheen, 0.52)}${hiStreaks}`;
  } else if (hairStyle === 4) {
    // Rapado Clásico
    hairSVG = `<path d="M86 58 Q88 38 110 38 Q132 38 134 58 Q123 48 110 48 Q97 48 86 58 Z" fill="url(#fade_${gid})" opacity="0.44"/>
      <path d="M90 50 Q110 41 130 50" stroke="${hairSheen}" stroke-width="1" fill="none" opacity="0.22" stroke-dasharray="1.5 2"/>`;
  } else if (hairStyle === 5) {
    // Tupé Texturizado
    hairSVG = `${fadeSides}
      <path d="M84 58 Q84 36 110 34 Q136 36 136 58 Q130 48 110 46 Q90 48 84 58 Z" fill="url(#fade_${gid})"/>
      <path d="M88 46 Q92 18 114 19 Q136 22 132 45 Q116 40 88 46 Z" fill="url(#${gid})"/>
      <path d="M93 34 Q108 18 126 28 M99 40 Q112 24 128 34 M96 29 Q110 20 121 25" stroke="${hairSheen}" stroke-width="1.8" fill="none" stroke-linecap="round" opacity="0.58"/>
      ${hiStreaks}`;
  } else if (hairStyle === 6) {
    // Trenzas / Rastitas
    hairSVG = `<path d="M83 62 Q82 32 110 30 Q138 32 137 62 Q128 49 110 49 Q92 49 83 62 Z" fill="${hairBase}"/>
      <g stroke="${hairBase}" stroke-width="4.4" stroke-linecap="round">
        <path d="M85 48 Q79 68 80 88"/><path d="M91 41 Q84 62 85 84"/><path d="M135 48 Q141 68 140 88"/><path d="M129 41 Q136 62 135 84"/>
      </g>
      <g stroke="${hasHi ? hairHi : hairSheen}" stroke-width="1.3" stroke-dasharray="3 3" opacity="0.62">
        <path d="M85 48 Q79 68 80 88"/><path d="M135 48 Q141 68 140 88"/><path d="M94 35 Q110 30 126 35"/>
      </g>
      <rect x="78" y="80" width="5" height="3" rx="1" fill="#eab308"/>
      <rect x="137" y="80" width="5" height="3" rx="1" fill="#eab308"/>`;
  } else if (hairStyle === 7) {
    // Moño Samurái
    hairSVG = `<circle cx="110" cy="27" r="10.5" fill="${hairBase}"/>
      <circle cx="107" cy="24" r="3.6" fill="${hairSheen}" opacity="0.34"/>
      <rect x="103" y="32" width="14" height="3.2" rx="1.5" fill="${kit.accent || '#e2e8f0'}"/>
      ${fadeSides}
      <path d="M84 60 Q84 34 110 32 Q136 34 136 60 Q128 48 110 47 Q92 48 84 60 Z" fill="url(#${gid})"/>
      <path d="M93 48 Q103 34 110 32 M127 48 Q117 34 110 32 M100 47 Q107 36 110 32 M120 47 Q113 36 110 32" stroke="${hairSheen}" stroke-width="1.25" fill="none" opacity="0.52"/>
      ${hiStreaks}`;
  } else if (hairStyle === 8) {
    // Undercut con raya lateral marcada
    hairSVG = `${fadeSides}
      <path d="M84 60 Q84 31 110 30 Q136 31 136 60 Q131 48 110 46 Q89 48 84 60 Z" fill="url(#${gid})"/>
      <path d="M95 45 L103 32" stroke="${skinLit}" stroke-width="2" stroke-linecap="round" opacity="0.88"/>
      <path d="M104 32 Q122 25 135 45 Q122 41 102 45 Z" fill="${hairBase}"/>
      ${hairStrands(hairSheen, 0.56)}${hiStreaks}`;
  } else {
    // Peinado dibujado a mano por el usuario
    hairSVG = customHair
      ? `<image href="${customHair}" x="66" y="18" width="88" height="88" preserveAspectRatio="xMidYMid meet"/>`
      : `<path d="M84 60 Q84 34 110 32 Q136 34 136 60 Q128 48 110 47 Q92 48 84 60 Z" fill="url(#${gid})" opacity="0.45"/>`;
  }

  const headbandSVG = hbColor ? `
    <path d="M83 49 Q110 44 137 49 L137 54.5 Q110 49.5 83 54.5 Z" fill="${hbColor}" stroke="rgba(0,0,0,0.22)" stroke-width="0.6"/>
    <path d="M86 50.6 Q110 46 134 50.6" stroke="rgba(255,255,255,0.38)" stroke-width="0.9" fill="none"/>` : '';

  // Barba / vello facial detallado
  const beardCol = shadeHex(hairBase, -0.05);
  let beardSVG = '';
  if (facialHair === 'full') {
    beardSVG = `<path d="M${faceX + 1.5} 75 Q110 99 ${faceX + jawW - 1.5} 75 Q${faceX + jawW - 3} 94 110 97 Q${faceX + 3} 94 ${faceX + 1.5} 75 Z" fill="${beardCol}" opacity="0.78"/>
      <path d="M100 77 Q110 74 120 77 Q117 82 110 83 Q103 82 100 77 Z" fill="${skinShade}" opacity="0.32"/>
      <path d="M98 76 Q110 73.5 122 76" stroke="${beardCol}" stroke-width="2.6" fill="none" stroke-linecap="round" opacity="0.82"/>`;
  } else if (facialHair === 'profiled') {
    beardSVG = `<path d="M${faceX + 2} 76 Q110 95 ${faceX + jawW - 2} 76 Q${faceX + jawW - 5} 91 110 94 Q${faceX + 5} 91 ${faceX + 2} 76 Z" fill="${beardCol}" opacity="0.56"/>
      <path d="M100 77 Q110 74.5 120 77" stroke="${beardCol}" stroke-width="2.1" fill="none" stroke-linecap="round"/>
      <path d="M106 84 h8 v6 q-4 3 -8 0 z" fill="${beardCol}" opacity="0.62"/>`;
  } else if (facialHair === 'stubble') {
    beardSVG = `<path d="M${faceX + 3} 79 Q110 95 ${faceX + jawW - 3} 79 Q${faceX + jawW - 6} 92 110 94 Q${faceX + 6} 92 ${faceX + 3} 79 Z" fill="${beardCol}" opacity="0.26"/>
      <path d="M99 78 Q110 75.5 121 78" stroke="${beardCol}" stroke-width="1.2" fill="none" stroke-dasharray="1 1.4" opacity="0.48"/>`;
  } else if (facialHair === 'goatee') {
    beardSVG = `<path d="M102 82 Q110 95 118 82 L116 92 Q110 96 104 92 Z" fill="${beardCol}" opacity="0.74"/>
      <path d="M100 76.5 Q110 74 120 76.5" stroke="${beardCol}" stroke-width="2.2" fill="none" stroke-linecap="round" opacity="0.78"/>`;
  } else if (facialHair === 'mustache') {
    beardSVG = `<path d="M97 77 Q103 73.5 110 75.8 Q117 73.5 123 77 Q117 78 110 77.2 Q103 78 97 77 Z" fill="${beardCol}" opacity="0.82"/>`;
  }

  // Cejas realistas
  const bw = browStyle === 'thick' ? 3.2 : browStyle === 'sharp' ? 1.9 : 2.3;
  const browTilt = browStyle === 'sharp' ? 2.1 : browStyle === 'arched' ? -1.4 : 0.4;
  const browSVG = `
    <path d="M92 ${61.5 - (browStyle === 'arched' ? 0.5 : 0)} Q98.5 ${58.5 - (browStyle === 'arched' ? 2 : 0)} 105 ${61 + browTilt}" stroke="${hairBase}" stroke-width="${bw}" fill="none" stroke-linecap="round"/>
    <path d="M115 ${61 + browTilt} Q121.5 ${58.5 - (browStyle === 'arched' ? 2 : 0)} 128 ${61.5 - (browStyle === 'arched' ? 0.5 : 0)}" stroke="${hairBase}" stroke-width="${bw}" fill="none" stroke-linecap="round"/>
    ${browStyle === 'slit' ? `<line x1="124.5" y1="57.5" x2="123" y2="63.5" stroke="${skin}" stroke-width="2.1"/>` : ''}`;

  // Detalles faciales
  const detailSVG = faceDetail === 'scar_brow'
    ? `<path d="M122 56 l-3.2 10" stroke="${skinDeep}" stroke-width="1.35" stroke-linecap="round" opacity="0.8"/>`
    : faceDetail === 'scar_cheek'
      ? `<path d="M91 71 l7.5 3.5" stroke="${skinDeep}" stroke-width="1.3" stroke-linecap="round" opacity="0.78"/>`
      : faceDetail === 'freckles'
        ? `<g fill="${skinDeep}" opacity="0.62"><circle cx="94" cy="72" r="0.9"/><circle cx="97" cy="73.5" r="0.8"/><circle cx="100" cy="71.8" r="0.9"/><circle cx="120" cy="71.8" r="0.9"/><circle cx="123" cy="73.5" r="0.8"/><circle cx="126" cy="72" r="0.9"/></g>`
        : faceDetail === 'band_nose'
          ? `<rect x="102.5" y="69.5" width="15" height="3.8" rx="1.6" fill="#f8fafc" stroke="rgba(0,0,0,0.2)" stroke-width="0.6"/>`
          : '';

  // Accesorios faciales
  const faceAccSVG = faceAcc === 'visor_mask'
    ? `<path d="M86 60 Q110 56 134 60 L132 71 Q121 75 110 70 Q99 75 88 71 Z" fill="rgba(15,23,42,0.88)" stroke="rgba(148,163,184,0.45)" stroke-width="0.9"/>
       <ellipse cx="99" cy="65.5" rx="6.5" ry="4" fill="${skinLit}" opacity="0.22"/>
       <ellipse cx="121" cy="65.5" rx="6.5" ry="4" fill="${skinLit}" opacity="0.22"/>`
    : faceAcc === 'sports_glasses'
      ? `<g><path d="M89 63.5 Q110 60 131 63.5 L129 69.5 Q120 71 113 67.5 L107 67.5 Q100 71 91 69.5 Z" fill="rgba(14,165,233,0.44)" stroke="#0f172a" stroke-width="1.6"/>
         <line x1="94" y1="64.5" x2="103" y2="68" stroke="rgba(255,255,255,0.55)" stroke-width="1"/></g>`
      : faceAcc === 'stud_earring'
        ? `<circle cx="${faceX - 3.5}" cy="71" r="1.8" fill="#fef08a" stroke="#ca8a04" stroke-width="0.6"/><circle cx="${faceX + jawW + 3.5}" cy="71" r="1.8" fill="#fef08a" stroke="#ca8a04" stroke-width="0.6"/>`
        : '';

  // Mangas
  const isLong = sleeveStyle === 'long';
  const isThermal = sleeveStyle === 'thermal';
  const armBaseL = isLong ? kit.shirt : (isThermal ? '#0f172a' : skin);
  const armFillL = isLong ? kit.shirt : (isThermal ? '#1e293b' : `url(#skin_${gid})`);
  const armX_L = torsoX - armW + 1;
  const armX_R = torsoX + torsoW - 1;
  const showArmTatL = armTatL && !isLong && !isThermal;
  const showArmTatR = armTatR && !isLong && !isThermal;

  const customImg = (x, y, w, h) => customTat
    ? `<image href="${customTat}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" opacity="0.88"/>`
    : '';

  // Muñequeras / vendajes
  const wLeft = wristAcc === 'left' || wristAcc === 'both' || wristAcc === 'pro_tape' || wristAcc === 'band';
  const wRight = wristAcc === 'right' || wristAcc === 'both' || wristAcc === 'pro_tape';
  const wH = wristAcc === 'pro_tape' ? 14 : wristAcc === 'band' ? 7 : 10;

  // Reloj equipado en muñeca izquierda (custom boutique o preset)
  const cw = ap.customWatchCfg || null;
  const watchDef = cw
    ? { strap: cw.strapColor || cw.caseColor || '#eab308', caseCol: cw.caseColor || '#f5c542', dial: cw.dialColor || '#0f172a', shape: cw.shape || 'redondo', iced: cw.bezel === 'diamantes' || cw.shape === 'diamond_crown' }
    : WATCH_OPTIONS.find((x) => x.id === watchId && x.id !== 'none');
  const wCx = armX_L + armW / 2;
  const wCaseRx = cw && ['rectangular', 'oval_dress'].includes(cw.shape) ? 1.8 : cw && ['cuadrado', 'skeleton_hex', 'octagonal'].includes(cw.shape) ? 1.2 : 4.2;
  const watchSVG = watchDef ? `
    <g class="av-watch">
      <rect x="${armX_L - 1.2}" y="162" width="${armW + 2.4}" height="5.4" rx="1.6" fill="${esc(watchDef.strap)}" stroke="rgba(0,0,0,0.45)" stroke-width="0.6"/>
      ${cw && cw.shape === 'oval_dress'
        ? `<ellipse cx="${wCx}" cy="164.7" rx="5.2" ry="4.4" fill="${esc(watchDef.caseCol)}" stroke="rgba(0,0,0,0.45)" stroke-width="0.7"/>`
        : `<rect x="${wCx - 4.7}" y="${cw && cw.shape === 'rectangular' ? 158.2 : 159.4}" width="9.4" height="${cw && cw.shape === 'rectangular' ? 13.0 : 10.6}" rx="${wCaseRx}" fill="${esc(watchDef.caseCol)}" stroke="rgba(0,0,0,0.45)" stroke-width="0.7"/>`}
      ${cw && cw.shape === 'futurista_led'
        ? `<rect x="${wCx - 3.3}" y="161.6" width="6.6" height="6.2" rx="1.4" fill="${esc(watchDef.dial)}" stroke="#22d3ee" stroke-width="0.7"/><line x1="${wCx - 2}" y1="164.7" x2="${wCx + 2}" y2="164.7" stroke="#22d3ee" stroke-width="1.1" stroke-dasharray="1.4 0.8"/>`
        : `<circle cx="${wCx}" cy="164.7" r="3.4" fill="${esc(watchDef.dial)}"/>
           <line x1="${wCx}" y1="164.7" x2="${wCx}" y2="162.5" stroke="#f8fafc" stroke-width="0.7" stroke-linecap="round"/>
           <line x1="${wCx}" y1="164.7" x2="${wCx + 1.8}" y2="164.7" stroke="#f8fafc" stroke-width="0.6" stroke-linecap="round"/>`}
      ${(watchId === 'diamond' || watchDef.iced) ? `<circle cx="${wCx - 3.6}" cy="161" r="1.2" fill="#e0f2fe"/><circle cx="${wCx + 3.6}" cy="168.4" r="1.1" fill="#e0f2fe"/><circle cx="${wCx + 3.6}" cy="161" r="0.9" fill="#bae6fd"/>` : ''}
      <circle cx="${wCx - 1.5}" cy="162.8" r="0.9" fill="#ffffff" opacity="0.72"/>
    </g>` : '';

  // Cadenas apiladas estéticamente alrededor del cuello y sobre la camiseta (custom boutique + presets)
  const gothicCrossSvg = (cx, cy, sc, fill, stroke = 'rgba(0,0,0,0.52)') => `<g transform="translate(${cx} ${cy}) scale(${sc})">
    <path d="M-3.1 -10 Q0 -7.2 3.1 -10 L1.9 -3.2 L9.8 -3.2 Q7.1 0 9.8 3.2 L1.9 3.2 L3.1 10 Q0 7.2 -3.1 10 L-1.9 3.2 L-9.8 3.2 Q-7.1 0 -9.8 -3.2 L-1.9 -3.2 Z" fill="${esc(fill)}" stroke="${stroke}" stroke-width="0.9" stroke-linejoin="round"/>
    <circle cx="0" cy="0" r="1.4" fill="${stroke}"/>
  </g>`;

  const chainLayers = [];
  if (Array.isArray(ap.customChains) && ap.customChains.length) {
    for (const c of ap.customChains) {
      chainLayers.push({
        color: c.color || '#f5c542',
        accent: c.iced ? '#e0f2fe' : (c.hi || '#fff3b0'),
        pendant: c.pendantType || 'initials',
        text: c.pendantText || 'FC',
        iced: !!c.iced,
        thick: c.thickness === 3 ? 4.4 : c.thickness === 1 ? 2.2 : 3.2,
        isCustom: true,
      });
    }
  } else if (ap.customChainCfg) {
    const c = ap.customChainCfg;
    chainLayers.push({
      color: c.color || '#f5c542',
      accent: c.iced ? '#e0f2fe' : (c.hi || '#fff3b0'),
      pendant: c.pendantType || 'initials',
      text: c.pendantText || 'FC',
      iced: !!c.iced,
      thick: c.thickness === 3 ? 4.4 : c.thickness === 1 ? 2.2 : 3.2,
      isCustom: true,
    });
  }
  const presetChainIds = Array.isArray(ap.chains) && ap.chains.length
    ? ap.chains.filter((id) => id && id !== 'none')
    : (!chainLayers.length && chainId && chainId !== 'none' ? [chainId] : []);
  for (const cid of presetChainIds) {
    const def = CHAIN_OPTIONS.find((x) => x.id === cid && x.id !== 'none');
    if (!def) continue;
    chainLayers.push({
      color: def.color,
      accent: def.accent,
      pendant: def.pendant,
      text: '',
      iced: cid === 'diamond_chain',
      thick: cid === 'cuban_gold' ? 4.1 : cid === 'diamond_chain' ? 3.4 : 2.6,
      isCustom: false,
    });
  }

  const chainSVG = chainLayers.slice(0, 6).map((ch, idx) => {
    const dropCtrl = 117 + idx * 9.5;
    const pY = 94 + (dropCtrl - 94) * 0.50 + 2.8;
    const xPad = Math.min(4, idx * 0.7);
    const sw = Math.max(1.9, ch.thick - Math.min(1.0, idx * 0.14));
    const pSvg = ch.pendant === 'diamond'
      ? `<polygon points="110,${pY - 5.2} 115.2,${pY} 110,${pY + 5.2} 104.8,${pY}" fill="#cffafe" stroke="#22d3ee" stroke-width="0.85"/><circle cx="109" cy="${pY - 1.6}" r="1.1" fill="#ffffff"/>`
      : ch.pendant === 'crown'
        ? `<polygon points="104.8,${pY + 2.6} 106,${pY - 2.2} 108.5,${pY + 0.3} 110,${pY - 4.2} 111.5,${pY + 0.3} 114,${pY - 2.2} 115.2,${pY + 2.6}" fill="${esc(ch.color)}" stroke="rgba(0,0,0,0.45)" stroke-width="0.65"/>`
        : ch.pendant === 'lightning'
          ? `<polygon points="111,${pY - 5.5} 106.5,${pY + 0.5} 109.5,${pY + 0.5} 108.6,${pY + 5.8} 113.5,${pY - 0.5} 110.3,${pY - 0.5}" fill="${esc(ch.color)}" stroke="rgba(0,0,0,0.4)" stroke-width="0.55"/>`
          : ch.pendant === 'star'
            ? `<polygon points="110,${pY - 5.4} 111.5,${pY - 1.6} 115.6,${pY - 1.4} 112.5,${pY + 1.2} 113.5,${pY + 5.2} 110,${pY + 3.0} 106.5,${pY + 5.2} 107.5,${pY + 1.2} 104.4,${pY - 1.4} 108.5,${pY - 1.6}" fill="${esc(ch.color)}" stroke="rgba(0,0,0,0.4)" stroke-width="0.55"/>`
            : ch.pendant === 'globe'
              ? `<circle cx="110" cy="${pY}" r="4.8" fill="#0ea5e9" stroke="${esc(ch.color)}" stroke-width="1.1"/>`
              : ch.pendant === 'gothic_cross'
                ? gothicCrossSvg(110, pY + 0.6, 0.56, ch.color)
                : ch.pendant === 'cross'
                  ? `<g stroke="rgba(0,0,0,0.38)" stroke-width="0.6"><rect x="108.5" y="${pY - 5.2}" width="3.0" height="10.8" rx="0.7" fill="${esc(ch.color)}"/><rect x="105.0" y="${pY - 2.0}" width="10.0" height="2.8" rx="0.7" fill="${esc(ch.color)}"/></g>`
                  : ch.pendant === 'medallion'
                    ? `<circle cx="110" cy="${pY}" r="4.6" fill="${esc(ch.color)}" stroke="rgba(0,0,0,0.42)" stroke-width="0.65"/><circle cx="110" cy="${pY}" r="2.6" fill="${esc(ch.accent)}" opacity="0.82"/>`
                    : ch.isCustom
                      ? `<circle cx="110" cy="${pY}" r="4.9" fill="${esc(ch.color)}" stroke="rgba(0,0,0,0.48)" stroke-width="0.75"/><text x="110" y="${pY + 1.8}" text-anchor="middle" font-size="3.9" font-weight="900" fill="${ch.iced ? '#0c4a6e' : '#0f172a'}">${esc(String(ch.text || 'FC').slice(0, 4))}</text>`
                      : '';
    return `<g class="av-chain">
      <path d="M${97 - xPad} 94 Q110 ${dropCtrl} ${123 + xPad} 94" stroke="rgba(0,0,0,0.42)" stroke-width="${(sw + 1.2).toFixed(2)}" fill="none" stroke-linecap="round"/>
      <path d="M${97 - xPad} 94 Q110 ${dropCtrl} ${123 + xPad} 94" stroke="${esc(ch.color)}" stroke-width="${sw.toFixed(2)}" fill="none" stroke-linecap="round"/>
      <path d="M${98 - xPad} 94.4 Q110 ${dropCtrl - 1} ${122 + xPad} 94.4" stroke="${esc(ch.accent)}" stroke-width="${(sw * 0.42).toFixed(2)}" fill="none" stroke-dasharray="2.1 2.2" stroke-linecap="round" opacity="0.9"/>
      ${pSvg}
      ${ch.iced ? `<g fill="#ffffff"><circle cx="${102 - xPad * 0.5}" cy="${102 + idx * 3.5}" r="0.9"/><circle cx="${118 + xPad * 0.5}" cy="${102 + idx * 3.5}" r="0.9"/></g>` : ''}
    </g>`;
  }).join('');

  // Manos anatómicas con 5 dedos + anillos equipados
  const presetRingLoc = {
    gold_band: { hand: 'left', finger: 'ring', metalColor: '#facc15', gemColor: null, shape: 'band' },
    silver_band: { hand: 'left', finger: 'middle', metalColor: '#cbd5e1', gemColor: null, shape: 'band' },
    diamond_ring: { hand: 'right', finger: 'ring', metalColor: '#e2e8f0', gemColor: '#bae6fd', shape: 'solitaire' },
    ruby_signet: { hand: 'right', finger: 'index', metalColor: '#eab308', gemColor: '#ef4444', shape: 'signet' },
    chrome_ring: { hand: 'left', finger: 'index', metalColor: '#e2e8f0', gemColor: '#0f172a', shape: 'gothic_cross' },
    champ_ring: { hand: 'right', finger: 'pinky', metalColor: '#f59e0b', gemColor: '#38bdf8', shape: 'champ' },
  };
  const allRings = [];
  if (Array.isArray(ap.customRings)) {
    for (const r of ap.customRings) allRings.push(r);
  }
  if (Array.isArray(ap.rings)) {
    for (const rid of ap.rings) {
      if (presetRingLoc[rid]) allRings.push(presetRingLoc[rid]);
    }
  }
  const renderHandSVG = (cx, handSide) => {
    const isLeft = handSide === 'left';
    const dir = isLeft ? 1 : -1;
    const hw = Math.max(12, armW * 0.72);
    const palmX = cx - hw / 2;
    const fingers = isLeft
      ? [
        { id: 'pinky', x: palmX + hw * 0.08, y: 177.5, w: 2.3, h: 6.8, rot: 8 },
        { id: 'ring', x: palmX + hw * 0.30, y: 178.0, w: 2.5, h: 8.4, rot: 2 },
        { id: 'middle', x: palmX + hw * 0.54, y: 178.2, w: 2.6, h: 9.2, rot: -1 },
        { id: 'index', x: palmX + hw * 0.77, y: 177.8, w: 2.5, h: 8.2, rot: -4 },
        { id: 'thumb', x: palmX + hw * 0.96, y: 173.4, w: 2.8, h: 6.6, rot: -32 },
      ]
      : [
        { id: 'thumb', x: palmX - hw * 0.06, y: 173.4, w: 2.8, h: 6.6, rot: 32 },
        { id: 'index', x: palmX + hw * 0.06, y: 177.8, w: 2.5, h: 8.2, rot: 4 },
        { id: 'middle', x: palmX + hw * 0.30, y: 178.2, w: 2.6, h: 9.2, rot: 1 },
        { id: 'ring', x: palmX + hw * 0.54, y: 178.0, w: 2.5, h: 8.4, rot: -2 },
        { id: 'pinky', x: palmX + hw * 0.78, y: 177.5, w: 2.3, h: 6.8, rot: -8 },
      ];
    const handRings = allRings.filter((r) => (r.hand === 'right' ? 'right' : 'left') === handSide);
    const glovesCol = ap.glovesField && ap.glovesField !== 'none' ? ap.glovesField : null;
    const hFill = glovesCol || skin;
    const hStroke = glovesCol ? 'rgba(0,0,0,0.45)' : skinShade;
    const fSvg = fingers.map((f) => {
      const rg = handRings.find((r) => r.finger === f.id);
      const rSvg = rg ? `
        <g>
          <rect x="${(f.x - 0.5).toFixed(1)}" y="${(f.y + 2.1).toFixed(1)}" width="${(f.w + 1.0).toFixed(1)}" height="${rg.bandWidth === 3 ? 2.4 : 1.7}" rx="0.6" fill="${esc(rg.metalColor || '#cbd5e1')}" stroke="rgba(0,0,0,0.45)" stroke-width="0.35"/>
          ${rg.shape === 'gothic_cross'
            ? `<path d="M${(f.x + f.w * 0.5).toFixed(1)} ${(f.y + 1.4).toFixed(1)} v2.6 M${(f.x + f.w * 0.5 - 1.3).toFixed(1)} ${(f.y + 2.7).toFixed(1)} h2.6" stroke="#f8fafc" stroke-width="0.65" stroke-linecap="round"/>`
            : rg.gemColor
              ? `<circle cx="${(f.x + f.w * 0.5).toFixed(1)}" cy="${(f.y + 2.8).toFixed(1)}" r="1.25" fill="${esc(rg.gemColor)}" stroke="rgba(0,0,0,0.35)" stroke-width="0.3"/><circle cx="${(f.x + f.w * 0.5 - 0.35).toFixed(1)}" cy="${(f.y + 2.45).toFixed(1)}" r="0.38" fill="#ffffff"/>`
              : ''}
        </g>` : '';
      return `<g transform="rotate(${f.rot} ${(f.x + f.w / 2).toFixed(1)} ${f.y.toFixed(1)})">
        <rect x="${f.x.toFixed(1)}" y="${f.y.toFixed(1)}" width="${f.w.toFixed(1)}" height="${f.h.toFixed(1)}" rx="1.2" fill="${hFill}" stroke="${hStroke}" stroke-width="0.35"/>
        <line x1="${(f.x + 0.4).toFixed(1)}" y1="${(f.y + f.h * 0.48).toFixed(1)}" x2="${(f.x + f.w - 0.4).toFixed(1)}" y2="${(f.y + f.h * 0.48).toFixed(1)}" stroke="${glovesCol ? 'rgba(255,255,255,0.22)' : skinDeep}" stroke-width="0.3" opacity="0.5"/>
        ${rSvg}
      </g>`;
    }).join('');
    const pTopL = palmX + 1.1;
    const pTopR = palmX + hw - 1.1;
    const pBotL = palmX - 0.4 + dir * 0.2;
    const pBotR = palmX + hw + 0.4 + dir * 0.2;
    return `<g class="av-hand av-hand-${handSide}">
      <path d="M${pTopL.toFixed(1)} 169.8 L${pTopR.toFixed(1)} 169.8 Q${(pBotR + 0.8).toFixed(1)} 174.0 ${pBotR.toFixed(1)} 178.4 Q${cx.toFixed(1)} 179.8 ${pBotL.toFixed(1)} 178.4 Q${(pBotL - 0.8).toFixed(1)} 174.0 ${pTopL.toFixed(1)} 169.8 Z" fill="${hFill}" stroke="${hStroke}" stroke-width="0.35"/>
      <rect x="${palmX.toFixed(1)}" y="170.5" width="${hw.toFixed(1)}" height="8.5" rx="3.4" fill="${glovesCol ? hFill : `url(#skin_${gid})`}" stroke="${hStroke}" stroke-width="0.4"/>
      ${glovesCol ? `<rect x="${(palmX + 0.6).toFixed(1)}" y="170.2" width="${(hw - 1.2).toFixed(1)}" height="2.2" rx="1" fill="rgba(255,255,255,0.25)"/>` : ''}
      ${fSvg}
    </g>`;
  };

  return `
    <svg class="pc-avatar-svg${zoom === 'face' ? ' is-face' : zoom === 'tattoo' ? ' is-tattoo' : zoom === 'boots' ? ' is-boots' : zoom === 'hand' ? ' is-hand' : ''}" viewBox="${viewBox}" aria-label="Vista previa del jugador">
      <defs>
        <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${hairBase}"/>
          <stop offset="68%" stop-color="${hairBase}"/>
          <stop offset="100%" stop-color="${hairGrad}"/>
        </linearGradient>
        <linearGradient id="fade_${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${hairBase}"/>
          <stop offset="100%" stop-color="${skin}" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="skin_${gid}" x1="0" y1="0" x2="1" y2="0.8">
          <stop offset="0%" stop-color="${skinShade}"/>
          <stop offset="35%" stop-color="${skin}"/>
          <stop offset="62%" stop-color="${skinLit}"/>
          <stop offset="100%" stop-color="${skinShade}"/>
        </linearGradient>
        <radialGradient id="face_${gid}" cx="45%" cy="38%" r="64%">
          <stop offset="0%" stop-color="${skinLit}"/>
          <stop offset="56%" stop-color="${skin}"/>
          <stop offset="100%" stop-color="${skinShade}"/>
        </radialGradient>
        <linearGradient id="kit_${gid}" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="${shadeHex(kit.shirt, -0.2)}"/>
          <stop offset="48%" stop-color="${kit.shirt}"/>
          <stop offset="100%" stop-color="${shadeHex(kit.shirt, -0.26)}"/>
        </linearGradient>
        <radialGradient id="spot_${gid}" cx="50%" cy="84%" r="50%">
          <stop offset="0%" stop-color="rgba(56,189,248,0.36)"/>
          <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
        </radialGradient>
        <radialGradient id="rim_${gid}" cx="50%" cy="32%" r="52%">
          <stop offset="0%" stop-color="rgba(125,211,252,0.18)"/>
          <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
        </radialGradient>
        <clipPath id="bl_${gid}"><path d="M81 262 h27 v10 q0 5 -6 5 h-22 q-6 0 -4 -6 z"/></clipPath>
        <clipPath id="br_${gid}"><path d="M112 262 h27 q6 0 4 6 q-2 9 -8 9 h-23 z"/></clipPath>
        <linearGradient id="irid_${gid}" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#f472b6"/>
          <stop offset="35%" stop-color="#bae6fd"/>
          <stop offset="68%" stop-color="#a855f7"/>
          <stop offset="100%" stop-color="#2dd4bf"/>
        </linearGradient>
      </defs>
      ${zoom === 'body' ? `<ellipse cx="110" cy="276" rx="78" ry="15" fill="url(#spot_${gid})"/>` : ''}
      <ellipse cx="110" cy="82" rx="68" ry="62" fill="url(#rim_${gid})"/>
      <g transform="${zoom === 'body' ? `translate(110 274) scale(${hScale.toFixed(3)}) translate(-110 -274)` : ''}">
        <!-- Brazos y tatuajes -->
        <rect x="${armX_L}" y="106" width="${armW}" height="68" rx="${armW * 0.45}" fill="${armFillL}"/>
        <rect x="${armX_R}" y="106" width="${armW}" height="68" rx="${armW * 0.45}" fill="${armFillL}"/>
        ${ap.undershirtColor && ap.undershirtColor !== 'none' && !isLong ? `
          <rect x="${armX_L}" y="106" width="${armW}" height="46" rx="4" fill="${esc(ap.undershirtColor)}" opacity="0.96"/>
          <rect x="${armX_R}" y="106" width="${armW}" height="46" rx="4" fill="${esc(ap.undershirtColor)}" opacity="0.96"/>` : ''}
        ${showArmTatL ? (tat === 'custom' && customTat ? customImg(armX_L + 1, 122, armW - 2, 42) : renderTattooMotif(tat, tatInk, armX_L + 1, 122, armW - 2, 40, `${gid}l`) + (tat !== 'custom' && customTat && (tatZone === 'arm_l' || tatZone === 'both_arms') ? customImg(armX_L + 1, 122, armW - 2, 40) : '')) : ''}
        ${showArmTatR ? (tat === 'custom' && customTat ? customImg(armX_R + 1, 122, armW - 2, 42) : renderTattooMotif(tat, tatInk, armX_R + 1, 122, armW - 2, 40, `${gid}r`) + (tat !== 'custom' && customTat && (tatZone === 'arm_r' || tatZone === 'both_arms') ? customImg(armX_R + 1, 122, armW - 2, 40) : '')) : ''}
        ${(() => {
          if (isLong) return '';
          const aLeg = ap.armTattoo || 'none';
          const aLegSide = ap.armTattooSide || 'both';
          const aL = ap.armTattooLeft !== undefined ? ap.armTattooLeft : (aLeg !== 'none' && aLegSide !== 'right' ? aLeg : 'none');
          const aR = ap.armTattooRight !== undefined ? ap.armTattooRight : (aLeg !== 'none' && aLegSide !== 'left' ? aLeg : 'none');
          const imgFor = (id) => (id === 'custom' ? (ap.customTattoo || '') : (ARM_TATTOO_OPTIONS.find((o) => o.id === id)?.img || ''));
          const iL = imgFor(aL);
          const iR = imgFor(aR);
          if (!iL && !iR) return '';
          const aOp = Math.max(0.35, Math.min(0.98, Number(ap.armTattooOpacity ?? 0.88) || 0.88));
          return `${iL ? `<image href="${esc(iL)}" x="${armX_L + 0.5}" y="122" width="${armW - 1}" height="46" preserveAspectRatio="xMidYMid slice" style="mix-blend-mode:multiply;opacity:${aOp.toFixed(2)}"/>` : ''}
            ${iR ? `<image href="${esc(iR)}" x="${armX_R + 0.5}" y="122" width="${armW - 1}" height="46" preserveAspectRatio="xMidYMid slice" style="mix-blend-mode:multiply;opacity:${aOp.toFixed(2)}"/>` : ''}`;
        })()}
        ${(() => {
          const slv = ap.armSleeve || 'none';
          if (slv === 'none') return '';
          const sc = ap.armSleeveColor && ap.armSleeveColor !== 'team' ? ap.armSleeveColor : (kit.accent || '#111827');
          const dL = slv === 'left' || slv === 'both';
          const dR = slv === 'right' || slv === 'both';
          return `${dL ? `<rect x="${armX_L - 0.5}" y="120" width="${armW + 1}" height="46" rx="4" fill="${esc(sc)}" opacity="0.92"/><rect x="${armX_L - 0.5}" y="122" width="${armW + 1}" height="2.2" fill="rgba(255,255,255,0.4)"/>` : ''}
            ${dR ? `<rect x="${armX_R - 0.5}" y="120" width="${armW + 1}" height="46" rx="4" fill="${esc(sc)}" opacity="0.92"/><rect x="${armX_R - 0.5}" y="122" width="${armW + 1}" height="2.2" fill="rgba(255,255,255,0.4)"/>` : ''}`;
        })()}
        ${wLeft ? `<rect x="${armX_L - 0.5}" y="${168 - wH}" width="${armW + 1}" height="${wH}" rx="2.5" fill="${wristCol}" stroke="rgba(0,0,0,0.22)" stroke-width="0.6"/>` : ''}
        ${wRight ? `<rect x="${armX_R - 0.5}" y="${168 - wH}" width="${armW + 1}" height="${wH}" rx="2.5" fill="${wristCol}" stroke="rgba(0,0,0,0.22)" stroke-width="0.6"/>` : ''}
        <!-- Manos con 5 dedos y anillos -->
        ${renderHandSVG(armX_L + armW / 2, 'left')}
        ${renderHandSVG(armX_R + armW / 2, 'right')}
        <!-- Mangas -->
        <rect x="${armX_L - 1.5}" y="98" width="${armW + 3}" height="${isLong ? 62 : sleeveStyle === 'fitted_short' ? 24 : 29}" rx="6" fill="${kit.shirt}"/>
        <rect x="${armX_R - 1.5}" y="98" width="${armW + 3}" height="${isLong ? 62 : sleeveStyle === 'fitted_short' ? 24 : 29}" rx="6" fill="${kit.shirt}"/>
        ${!isLong ? `<rect x="${armX_L - 1.5}" y="${sleeveStyle === 'fitted_short' ? 119 : 124}" width="${armW + 3}" height="3" fill="${kit.accent}" opacity="0.88"/>
        <rect x="${armX_R - 1.5}" y="${sleeveStyle === 'fitted_short' ? 119 : 124}" width="${armW + 3}" height="3" fill="${kit.accent}" opacity="0.88"/>` : ''}
        ${(() => {
          const cb = ap.captainBand || 'none';
          if (cb === 'none') return '';
          const cbFill = cb === 'gold' ? '#eab308' : cb === 'black' ? '#111827' : cb === 'blue' ? '#0284c7' : cb === 'red' ? '#dc2626' : `url(#irid_${gid})`;
          return `<rect x="${armX_L - 2}" y="114" width="${armW + 4}" height="8.5" rx="1.8" fill="${cbFill}" stroke="rgba(0,0,0,0.45)" stroke-width="0.5"/>
            <text x="${armX_L + armW / 2}" y="120.5" text-anchor="middle" font-size="6.4" font-weight="900" fill="${cb === 'gold' ? '#09090b' : '#f8fafc'}" font-family="system-ui,sans-serif">C</text>`;
        })()}
        ${watchSVG}
        <!-- Piernas -->
        <rect x="85" y="198" width="21" height="66" rx="7" fill="url(#skin_${gid})"/>
        <rect x="114" y="198" width="21" height="66" rx="7" fill="url(#skin_${gid})"/>
        ${calfTat ? (tat === 'custom' && customTat ? `${customImg(86, 212, 19, 30)}${customImg(115, 212, 19, 30)}` : `${renderTattooMotif(tat, tatInk, 87, 212, 17, 28, `${gid}cl`)}${renderTattooMotif(tat, tatInk, 116, 212, 17, 28, `${gid}cr`)}`) : ''}
        ${(() => {
          const lLeg = ap.legTattoo || 'none';
          const lLegSide = ap.legTattooSide || 'both';
          const lL = ap.legTattooLeft !== undefined ? ap.legTattooLeft : (lLeg !== 'none' && lLegSide !== 'right' ? lLeg : 'none');
          const lR = ap.legTattooRight !== undefined ? ap.legTattooRight : (lLeg !== 'none' && lLegSide !== 'left' ? lLeg : 'none');
          const imgFor = (id) => (id === 'custom' ? (ap.customTattoo || '') : (LEG_TATTOO_OPTIONS.find((o) => o.id === id)?.img || ''));
          const iL = imgFor(lL);
          const iR = imgFor(lR);
          if (!iL && !iR) return '';
          const lOp = Math.max(0.35, Math.min(0.98, Number(ap.legTattooOpacity ?? 0.88) || 0.88));
          return `${iL ? `<image href="${esc(iL)}" x="86" y="204" width="19" height="44" preserveAspectRatio="xMidYMid slice" style="mix-blend-mode:multiply;opacity:${lOp.toFixed(2)}"/>` : ''}
            ${iR ? `<image href="${esc(iR)}" x="115" y="204" width="19" height="44" preserveAspectRatio="xMidYMid slice" style="mix-blend-mode:multiply;opacity:${lOp.toFixed(2)}"/>` : ''}`;
        })()}
        ${(() => {
          const kb = ap.kneeBrace || 'none';
          if (kb === 'none') return '';
          return `${(kb === 'left' || kb === 'both') ? `<rect x="83.5" y="210" width="24" height="12" rx="3" fill="#0f172a" stroke="#64748b" stroke-width="0.7"/><line x1="85" y1="216" x2="106" y2="216" stroke="#38bdf8" stroke-width="1" opacity="0.65"/>` : ''}
            ${(kb === 'right' || kb === 'both') ? `<rect x="112.5" y="210" width="24" height="12" rx="3" fill="#0f172a" stroke="#64748b" stroke-width="0.7"/><line x1="114" y1="216" x2="135" y2="216" stroke="#38bdf8" stroke-width="1" opacity="0.65"/>` : ''}`;
        })()}
        <!-- Medias y espinilleras -->
        <rect x="84" y="${sockTopY}" width="23" height="${264 - sockTopY}" rx="4" fill="${esc(sockFillCol)}"/>
        <rect x="113" y="${sockTopY}" width="23" height="${264 - sockTopY}" rx="4" fill="${esc(sockFillCol)}"/>
        <rect x="84" y="${sockTopY}" width="23" height="3.5" fill="${kit.accent}" opacity="0.85"/>
        <rect x="113" y="${sockTopY}" width="23" height="3.5" fill="${kit.accent}" opacity="0.85"/>
        ${(() => {
          const sg = ap.shinGuards || 'none';
          if (sg === 'none') return '';
          const sgH = sg === 'low' ? 14 : 23;
          const sgY = sg === 'low' ? 236 : 226;
          const sgFill = sg === 'carbon' ? '#1e293b' : '#e2e8f0';
          const sgStr = sg === 'carbon' ? '#38bdf8' : 'rgba(0,0,0,0.28)';
          return `<rect x="88" y="${sgY}" width="15" height="${sgH}" rx="4" fill="${sgFill}" stroke="${sgStr}" stroke-width="0.7" opacity="0.85"/>
            <rect x="117" y="${sgY}" width="15" height="${sgH}" rx="4" fill="${sgFill}" stroke="${sgStr}" stroke-width="0.7" opacity="0.85"/>
            ${sg === 'carbon' ? `<line x1="90" y1="${sgY + 5}" x2="101" y2="${sgY + 9}" stroke="#38bdf8" stroke-width="0.6" opacity="0.6"/><line x1="119" y1="${sgY + 5}" x2="130" y2="${sgY + 9}" stroke="#38bdf8" stroke-width="0.6" opacity="0.6"/>` : ''}`;
        })()}
        ${sockStyle === 'taped' ? `<rect x="83" y="246" width="25" height="6" fill="#f8fafc"/><rect x="112" y="246" width="25" height="6" fill="#f8fafc"/>` : ''}
        ${ap.ankleTape && ap.ankleTape !== 'none' ? `<rect x="83" y="253" width="25" height="7.5" rx="1.6" fill="${esc(ap.ankleTape)}" stroke="rgba(0,0,0,0.32)" stroke-width="0.5"/><rect x="112" y="253" width="25" height="7.5" rx="1.6" fill="${esc(ap.ankleTape)}" stroke="rgba(0,0,0,0.32)" stroke-width="0.5"/>` : ''}
        ${(() => {
          const bc = ap.bootAnkleCollar || 'none';
          if (bc === 'none') return '';
          const bh = bc === 'high' ? 12 : bc === 'split' ? 9 : 7;
          const by = 263 - bh;
          return `<rect x="83.5" y="${by}" width="24" height="${bh}" rx="${bc === 'split' ? 1 : 2.5}" fill="${bootA}" stroke="rgba(0,0,0,0.28)" stroke-width="0.6"/>
            <rect x="112.5" y="${by}" width="24" height="${bh}" rx="${bc === 'split' ? 1 : 2.5}" fill="${bootA}" stroke="rgba(0,0,0,0.28)" stroke-width="0.6"/>`;
        })()}
        <!-- Botas personalizables con diseños, cordones, dibujo y suela metálica -->
        <path d="M81 262 h27 v10 q0 5 -6 5 h-22 q-6 0 -4 -6 z" fill="${bootP}"/>
        <path d="M112 262 h27 q6 0 4 6 q-2 9 -8 9 h-23 z" fill="${bootP}"/>
        <g clip-path="url(#bl_${gid})">
          ${bootDesign === 'diamond' ? `<polygon points="75,274 84,262 94,269 83,277" fill="${bootA}" opacity="0.72"/><polygon points="84,262 98,262 94,269" fill="#ffffff" opacity="0.62"/><polygon points="94,269 108,263 108,274 96,277" fill="${bootA}" opacity="0.54"/><line x1="84" y1="262" x2="96" y2="277" stroke="#ffffff" stroke-width="0.9" opacity="0.78"/><line x1="94" y1="269" x2="77" y2="272" stroke="#ffffff" stroke-width="0.7" opacity="0.65"/>`
    : bootDesign === 'venom_hex' ? `<g stroke="${bootA}" stroke-width="1.05" fill="none" opacity="0.88"><polygon points="79,266 83,263 87,266 85,271 80,271"/><polygon points="87,266 91,263 95,266 93,271 88,271"/><polygon points="95,266 99,263 103,266 101,271 96,271"/><path d="M76 270 h32" stroke-width="1.3" opacity="0.65"/></g>`
      : bootDesign === 'skull_street' ? `<path d="M76 264 l8 6 l-5 6 M88 262 l4 12 M96 263 l9 9 M101 262 l-6 13" stroke="${bootA}" stroke-width="2.1" stroke-linecap="round" opacity="0.9"/><circle cx="84" cy="266" r="1.8" fill="${bootA}"/>`
        : bootDesign === 'galaxy' ? `<path d="M74 274 q14 -12 34 -10" stroke="${bootA}" stroke-width="4.2" fill="none" opacity="0.72"/><circle cx="82" cy="266" r="1.1" fill="#f8fafc"/><circle cx="94" cy="269" r="0.9" fill="#bae6fd"/><circle cx="101" cy="265" r="1.2" fill="#f8fafc"/>`
          : bootDesign === 'speed_stripes' ? `<path d="M76 266 l14 -4 h6 l-14 14 z M88 266 l12 -4 h5 l-12 14 z" fill="${bootA}" opacity="0.92"/>`
            : bootDesign === 'flame' ? `<path d="M75 274 q10 -12 18 -4 q5 -8 14 -6 v14 h-32 z" fill="${bootA}" opacity="0.88"/>`
              : bootDesign === 'lightning' ? `<path d="M82 263 l10 2 l-5 4 l11 3 l-14 4 l5 -5 z" fill="${bootA}"/>`
                : bootDesign === 'gold_collar' ? `<rect x="78" y="261.5" width="31" height="4.5" fill="${bootA}"/><path d="M80 270 h24" stroke="${bootA}" stroke-width="1.6"/>`
                  : bootDesign === 'custom' && customBoot ? `<image href="${customBoot}" x="74" y="260" width="35" height="19" preserveAspectRatio="none"/>`
                    : `<rect x="80" y="266" width="22" height="3.2" rx="1.5" fill="${bootA}"/>`}
          ${bootDesign !== 'custom' && customBoot ? `<image href="${customBoot}" x="74" y="260" width="35" height="19" preserveAspectRatio="none" opacity="0.9"/>` : ''}
        </g>
        <g clip-path="url(#br_${gid})">
          ${bootDesign === 'diamond' ? `<polygon points="145,274 136,262 126,269 137,277" fill="${bootA}" opacity="0.72"/><polygon points="136,262 122,262 126,269" fill="#ffffff" opacity="0.62"/><polygon points="126,269 112,263 112,274 124,277" fill="${bootA}" opacity="0.54"/><line x1="136" y1="262" x2="124" y2="277" stroke="#ffffff" stroke-width="0.9" opacity="0.78"/><line x1="126" y1="269" x2="143" y2="272" stroke="#ffffff" stroke-width="0.7" opacity="0.65"/>`
    : bootDesign === 'venom_hex' ? `<g stroke="${bootA}" stroke-width="1.05" fill="none" opacity="0.88"><polygon points="117,266 121,263 125,266 123,271 118,271"/><polygon points="125,266 129,263 133,266 131,271 126,271"/><polygon points="133,266 137,263 141,266 139,271 134,271"/><path d="M112 270 h32" stroke-width="1.3" opacity="0.65"/></g>`
      : bootDesign === 'skull_street' ? `<path d="M144 264 l-8 6 l5 6 M132 262 l-4 12 M124 263 l-9 9 M119 262 l6 13" stroke="${bootA}" stroke-width="2.1" stroke-linecap="round" opacity="0.9"/><circle cx="136" cy="266" r="1.8" fill="${bootA}"/>`
        : bootDesign === 'galaxy' ? `<path d="M146 274 q-14 -12 -34 -10" stroke="${bootA}" stroke-width="4.2" fill="none" opacity="0.72"/><circle cx="138" cy="266" r="1.1" fill="#f8fafc"/><circle cx="126" cy="269" r="0.9" fill="#bae6fd"/><circle cx="119" cy="265" r="1.2" fill="#f8fafc"/>`
          : bootDesign === 'speed_stripes' ? `<path d="M113 262 l14 4 l14 10 h-6 l-14 -14 z M123 262 l12 4 l10 10 h-5 l-12 -14 z" fill="${bootA}" opacity="0.92"/>`
            : bootDesign === 'flame' ? `<path d="M112 264 q9 -2 14 6 q8 -8 18 4 v4 h-32 z" fill="${bootA}" opacity="0.88"/>`
              : bootDesign === 'lightning' ? `<path d="M138 263 l-10 2 l5 4 l-11 3 l14 4 l-5 -5 z" fill="${bootA}"/>`
                : bootDesign === 'gold_collar' ? `<rect x="111" y="261.5" width="31" height="4.5" fill="${bootA}"/><path d="M116 270 h24" stroke="${bootA}" stroke-width="1.6"/>`
                  : bootDesign === 'custom' && customBoot ? `<image href="${customBoot}" x="111" y="260" width="35" height="19" preserveAspectRatio="none"/>`
                    : `<rect x="118" y="266" width="22" height="3.2" rx="1.5" fill="${bootA}"/>`}
          ${bootDesign !== 'custom' && customBoot ? `<image href="${customBoot}" x="111" y="260" width="35" height="19" preserveAspectRatio="none" opacity="0.9"/>` : ''}
        </g>
        <!-- Cordones -->
        <path d="M88 263.5 l5 2 M92 262.8 l5 2 M127 262.8 l-5 2 M131 263.5 l-5 2" stroke="${bootLaces}" stroke-width="1.4" stroke-linecap="round"/>
        <!-- Suela y tacos/tapones -->
        <path d="M77 272 h31 v3.5 q0 2.5 -4 2.5 h-25 q-3 0 -2 -6 z" fill="${soleCol}"/>
        <path d="M112 272 h31 q-1 6 -4 6 h-25 q-2 0 -2 -6 z" fill="${soleCol}"/>
        ${(() => {
          const stMap = { silver: '#cbd5e1', gold: '#facc15', black: '#09090b', red: '#dc2626', cyan: '#06b6d4', lime: '#a3e635' };
          const stCol = stMap[ap.studColor || 'silver'] || '#cbd5e1';
          return [82, 91, 100, 118, 127, 136].map((sx) => `<rect x="${sx}" y="276.5" width="3.2" height="3.2" rx="0.8" fill="${stCol}" stroke="rgba(0,0,0,0.35)" stroke-width="0.4"/>`).join('');
        })()}
        <!-- Licra térmica bajo pantalón -->
        ${ap.compressionShorts && ap.compressionShorts !== 'none' ? `
          <rect x="82.5" y="196" width="24.5" height="16" rx="3" fill="${esc(ap.compressionShorts === 'team' ? kit.shorts : ap.compressionShorts)}" opacity="0.95"/>
          <rect x="113" y="196" width="24.5" height="16" rx="3" fill="${esc(ap.compressionShorts === 'team' ? kit.shorts : ap.compressionShorts)}" opacity="0.95"/>` : ''}
        <!-- Pantalón -->
        <rect x="79" y="168" width="62" height="38" rx="6" fill="${kit.shorts}"/>
        <line x1="110" y1="184" x2="110" y2="206" stroke="rgba(0,0,0,0.34)" stroke-width="3"/>
        <rect x="79" y="168" width="62" height="4" fill="${kit.accent}" opacity="0.45"/>
        <!-- Camiseta con sombreado realista, largo y tipo de cuello -->
        ${ap.shirtUntuck === 'cropped' ? `<rect x="${torsoX + 5}" y="162" width="${torsoW - 10}" height="10" fill="${ap.undershirtColor && ap.undershirtColor !== 'none' ? esc(ap.undershirtColor) : `url(#skin_${gid})`}"/>` : ''}
        <path d="M${torsoX} 96 h${torsoW} l-3.5 ${ap.shirtUntuck === 'tucked' ? 68 : ap.shirtUntuck === 'cropped' ? 66 : 76} h-${torsoW - 7} z" fill="url(#kit_${gid})"/>
        ${ap.shirtUntuck === 'untucked' ? `<path d="M${torsoX + 3.5} 171 q${(torsoW - 7) / 2} 5 ${torsoW - 7} 0" stroke="rgba(0,0,0,0.22)" stroke-width="1.2" fill="none"/>` : ''}
        <path d="M${torsoX + 8} 102 Q110 116 ${torsoX + torsoW - 8} 102" stroke="rgba(255,255,255,0.12)" stroke-width="2.5" fill="none"/>
        <rect x="${torsoX + 4}" y="96" width="${torsoW - 8}" height="8" rx="3" fill="${kit.accent}" opacity="0.88"/>
        ${(() => {
          const jc = ap.jerseyCollar || 'crew';
          const uCol = ap.undershirtColor && ap.undershirtColor !== 'none' ? ap.undershirtColor : null;
          const baseNeck = uCol || (armBaseL === skin ? skin : kit.shirt);
          if (jc === 'vneck') {
            return `<polygon points="97,96 110,115 123,96" fill="${kit.accent}"/><polygon points="99.5,96 110,111.5 120.5,96" fill="${baseNeck}"/>`;
          }
          if (jc === 'polo') {
            return `<polygon points="94,95 108,103 101,109 89,99" fill="${kit.accent}" stroke="rgba(0,0,0,0.22)" stroke-width="0.6"/>
              <polygon points="126,95 112,103 119,109 131,99" fill="${kit.accent}" stroke="rgba(0,0,0,0.22)" stroke-width="0.6"/>
              <path d="M99 96 q11 10 22 0" fill="${baseNeck}" opacity="0.95"/>`;
          }
          if (jc === 'raised') {
            return `<rect x="97" y="90" width="26" height="9" rx="3" fill="${uCol || kit.accent}" stroke="rgba(0,0,0,0.24)" stroke-width="0.6"/>`;
          }
          return `<path d="M98 96 q12 12 24 0" fill="${baseNeck}" opacity="0.92"/>`;
        })()}
        ${chestTat ? (tat === 'custom' && customTat ? customImg(96, 100, 28, 20) : renderTattooMotif(tat, tatInk, 98, 99, 24, 15, `${gid}ch`)) : ''}
        ${(() => {
          const ns = ap.numberStyle || 'classic';
          const nFill = ns === 'gold' ? '#facc15' : (kit.accent || '#ffffff');
          const nStroke = ns === 'outline' ? (kit.accent || '#ffffff') : (ns === 'retro' || ns === 'gold' ? '#09090b' : 'none');
          const nSW = ns === 'outline' ? 1.8 : ns === 'retro' ? 1.2 : ns === 'gold' ? 0.9 : 0;
          const nFam = ns === 'retro' ? 'Georgia,serif' : ns === 'sharp' ? 'Impact,system-ui,sans-serif' : 'system-ui,sans-serif';
          const nStyle = ns === 'sharp' ? 'font-style:italic;' : '';
          return `<text x="110" y="149" text-anchor="middle" fill="${ns === 'outline' ? 'none' : nFill}" stroke="${nStroke}" stroke-width="${nSW}" font-size="${ns === 'retro' ? 27 : 29}" font-weight="900" font-family="${nFam}" opacity="0.95" style="${nStyle}filter:drop-shadow(0 1px 2px rgba(0,0,0,0.45))">${number}</text>`;
        })()}
        <!-- Cuello esculpido, tatuaje, cinta kinesio y cuello térmico -->
        <rect x="99" y="82" width="22" height="17" rx="5" fill="url(#skin_${gid})"/>
        <path d="M99 88 q11 8 22 0 v-6 h-22 z" fill="${skinDeep}" opacity="0.34"/>
        ${neckTat ? (tat === 'custom' && customTat ? customImg(99, 85, 22, 11) : renderTattooMotif(tat, tatInk, 99, 86, 22, 10, `${gid}nk`)) : ''}
        ${ap.neckTape && ap.neckTape !== 'none' ? `<path d="M96 97 l6 -11 l3.5 1.5 l-5 11 z" fill="${esc(ap.neckTape)}" opacity="0.9"/><path d="M124 97 l-6 -11 l-3.5 1.5 l5 11 z" fill="${esc(ap.neckTape)}" opacity="0.9"/>` : ''}
        ${ap.neckScarf && ap.neckScarf !== 'none' ? `<rect x="94" y="83" width="32" height="16" rx="6" fill="${esc(ap.neckScarf === 'team' ? kit.shirt : ap.neckScarf)}" stroke="rgba(0,0,0,0.32)" stroke-width="0.7"/><line x1="96" y1="90" x2="124" y2="90" stroke="rgba(255,255,255,0.22)" stroke-width="1"/>` : ''}
        ${chainSVG}
        <!-- Orejas y aretes -->
        <ellipse cx="${faceX - 2.2}" cy="66.5" rx="3.8" ry="6.2" fill="${skinShade}"/>
        <ellipse cx="${faceX - 2.2}" cy="66.5" rx="1.9" ry="3.6" fill="${skinDeep}" opacity="0.45"/>
        <ellipse cx="${faceX + jawW + 2.2}" cy="66.5" rx="3.8" ry="6.2" fill="${skinShade}"/>
        <ellipse cx="${faceX + jawW + 2.2}" cy="66.5" rx="1.9" ry="3.6" fill="${skinDeep}" opacity="0.45"/>
        ${(() => {
          const er = ap.earrings || 'none';
          if (er === 'none') return '';
          const lx = faceX - 2.8, rx = faceX + jawW + 2.8, ey = 71.2;
          if (er === 'diamond_stud') return `<circle cx="${lx}" cy="${ey}" r="1.9" fill="#e0f2fe" stroke="#38bdf8" stroke-width="0.6"/><circle cx="${rx}" cy="${ey}" r="1.9" fill="#e0f2fe" stroke="#38bdf8" stroke-width="0.6"/>`;
          if (er === 'gold_stud') return `<circle cx="${lx}" cy="${ey}" r="1.8" fill="#facc15" stroke="#92400e" stroke-width="0.5"/><circle cx="${rx}" cy="${ey}" r="1.8" fill="#facc15" stroke="#92400e" stroke-width="0.5"/>`;
          if (er === 'gold_hoop') return `<circle cx="${lx}" cy="${ey + 2}" r="2.7" fill="none" stroke="#facc15" stroke-width="1.2"/><circle cx="${rx}" cy="${ey + 2}" r="2.7" fill="none" stroke="#facc15" stroke-width="1.2"/>`;
          if (er === 'silver_hoop') return `<circle cx="${lx}" cy="${ey + 2}" r="2.7" fill="none" stroke="#e2e8f0" stroke-width="1.2"/><circle cx="${rx}" cy="${ey + 2}" r="2.7" fill="none" stroke="#e2e8f0" stroke-width="1.2"/>`;
          return `<line x1="${lx}" y1="${ey}" x2="${lx}" y2="${ey + 6}" stroke="#e2e8f0" stroke-width="1"/><line x1="${lx - 2}" y1="${ey + 2.6}" x2="${lx + 2}" y2="${ey + 2.6}" stroke="#e2e8f0" stroke-width="1"/>
            <line x1="${rx}" y1="${ey}" x2="${rx}" y2="${ey + 6}" stroke="#e2e8f0" stroke-width="1"/><line x1="${rx - 2}" y1="${ey + 2.6}" x2="${rx + 2}" y2="${ey + 2.6}" stroke="#e2e8f0" stroke-width="1"/>`;
        })()}
        <!-- Cabeza esculpida -->
        <rect x="${faceX}" y="40" width="${jawW}" height="55" rx="22" fill="url(#face_${gid})"/>
        <path d="M${faceX + 4} 66 q0 22 ${jawW * 0.42} 28" stroke="${skinDeep}" stroke-width="1.4" fill="none" opacity="0.22"/>
        <path d="M${faceX + jawW - 4} 66 q0 22 ${-jawW * 0.42} 28" stroke="${skinDeep}" stroke-width="1.4" fill="none" opacity="0.22"/>
        ${beardSVG}
        <!-- Ojos realistas (esclerótica, iris, pupila, brillo) -->
        <ellipse cx="99" cy="66.5" rx="4.4" ry="3.1" fill="#f8fafc"/>
        <ellipse cx="121" cy="66.5" rx="4.4" ry="3.1" fill="#f8fafc"/>
        <circle cx="99" cy="66.6" r="2.4" fill="${eyes}" stroke="${eyeDark}" stroke-width="0.6"/>
        <circle cx="121" cy="66.6" r="2.4" fill="${eyes}" stroke="${eyeDark}" stroke-width="0.6"/>
        <circle cx="99" cy="66.6" r="1.1" fill="#09090b"/>
        <circle cx="121" cy="66.6" r="1.1" fill="#09090b"/>
        <circle cx="100.1" cy="65.6" r="0.8" fill="#ffffff"/>
        <circle cx="122.1" cy="65.6" r="0.8" fill="#ffffff"/>
        <path d="M94.2 64.8 q4.8 -2.8 9.6 0 M116.2 64.8 q4.8 -2.8 9.6 0" stroke="${skinDeep}" stroke-width="0.95" fill="none" stroke-linecap="round"/>
        ${(() => {
          const eb = ap.eyeBlack || 'none';
          if (eb === 'none') return '';
          if (eb === 'classic') return `<rect x="93" y="71.2" width="10.5" height="2.6" rx="1" fill="#09090b" opacity="0.86"/><rect x="116.5" y="71.2" width="10.5" height="2.6" rx="1" fill="#09090b" opacity="0.86"/>`;
          if (eb === 'double') return `<rect x="93" y="70.8" width="10.5" height="1.8" rx="0.8" fill="#09090b" opacity="0.86"/><rect x="93.5" y="73.5" width="9.5" height="1.6" rx="0.7" fill="#09090b" opacity="0.78"/><rect x="116.5" y="70.8" width="10.5" height="1.8" rx="0.8" fill="#09090b" opacity="0.86"/><rect x="117" y="73.5" width="9.5" height="1.6" rx="0.7" fill="#09090b" opacity="0.78"/>`;
          if (eb === 'cross') return `<g stroke="#09090b" stroke-width="1.6" opacity="0.86"><line x1="96" y1="71" x2="101" y2="75.5"/><line x1="101" y1="71" x2="96" y2="75.5"/><line x1="119" y1="71" x2="124" y2="75.5"/><line x1="124" y1="71" x2="119" y2="75.5"/></g>`;
          return `<polygon points="90,71.5 104,70.8 103,75 91,74.2" fill="#09090b" opacity="0.88"/><polygon points="130,71.5 116,70.8 117,75 129,74.2" fill="#09090b" opacity="0.88"/>`;
        })()}
        <!-- Nariz esculpida y tira nasal -->
        <path d="M109.5 64.5 l-1.5 9.2 q2 1.6 4.2 0" stroke="${skinDeep}" stroke-width="1.15" fill="none" stroke-linecap="round" opacity="0.65"/>
        <line x1="110.2" y1="64" x2="110" y2="71.5" stroke="${skinLit}" stroke-width="1.4" opacity="0.55"/>
        ${ap.noseBridgeStrip && ap.noseBridgeStrip !== 'none' ? `<rect x="104.5" y="68.8" width="11" height="3.1" rx="1.1" fill="${esc(ap.noseBridgeStrip)}" stroke="rgba(0,0,0,0.32)" stroke-width="0.45"/>` : ''}
        <!-- Labios y protector bucal -->
        <path d="M103 80.5 q7 -1.8 14 0 q-7 4.4 -14 0 z" fill="${shadeHex(skin, -0.28)}" opacity="0.76"/>
        <path d="M104 80.6 q6 1.2 12 0" stroke="${shadeHex(skin, -0.45)}" stroke-width="0.9" fill="none"/>
        ${ap.mouthguard && ap.mouthguard !== 'none' ? `<rect x="105.5" y="79.8" width="9" height="3.2" rx="1.2" fill="${esc(ap.mouthguard)}" stroke="rgba(0,0,0,0.4)" stroke-width="0.45"/>` : ''}
        ${browSVG}
        ${detailSVG}
        ${faceAccSVG}
        ${hairSVG}
        ${headbandSVG}
      </g>
    </svg>
  `;
}

function colorSwatches(list, activeVal, actName) {
  return `<div class="pc-swatches">${list.map((c) => `
    <button type="button" class="pc-swatch${activeVal === c.id ? ' on' : ''}" data-act="${actName}" data-arg="${esc(c.id)}" title="${esc(c.label)}" style="background:${c.id}"></button>
  `).join('')}</div>`;
}

function optionChips(list, activeVal, actName) {
  return `<div class="pc-chips">${list.map((o) => `
    <button type="button" class="pc-chip${String(activeVal) === String(o.id) ? ' on' : ''}" data-act="${actName}" data-arg="${esc(o.id)}">${esc(o.label)}</button>
  `).join('')}</div>`;
}

/** Lienzo HTML5 reutilizable para dibujar tatuajes, peinados o botas personalizadas con vista previa instantánea. */
function bindDrawCanvas({ canvasId, stateObj, getUrl, onSave, ui, draft, club }) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const existing = getUrl();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (existing) {
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.src = existing;
  }

  const pushHistory = () => {
    try {
      stateObj.history.push(canvas.toDataURL('image/png'));
      if (stateObj.history.length > 16) stateObj.history.shift();
    } catch { /* sin soporte */ }
  };

  const syncPreview = () => {
    try {
      onSave(canvas.toDataURL('image/png'));
    } catch { return; }
    const stage = document.getElementById('pc-preview-stage');
    if (stage) {
      stage.innerHTML = renderPlayerAvatarSVG(draft, club, { zoom: ui.state.pcZoom || 'body' });
    }
  };

  const getPos = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / (r.width || 1)) * canvas.width,
      y: ((e.clientY - r.top) / (r.height || 1)) * canvas.height,
    };
  };

  let drawing = false;
  let last = null;
  canvas.onpointerdown = (e) => {
    e.preventDefault();
    pushHistory();
    drawing = true;
    last = getPos(e);
    canvas.setPointerCapture?.(e.pointerId);
    ctx.save();
    ctx.globalCompositeOperation = stateObj.eraser ? 'destination-out' : 'source-over';
    ctx.fillStyle = stateObj.color;
    ctx.beginPath();
    ctx.arc(last.x, last.y, stateObj.size * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  canvas.onpointermove = (e) => {
    if (!drawing) return;
    e.preventDefault();
    const cur = getPos(e);
    ctx.save();
    ctx.globalCompositeOperation = stateObj.eraser ? 'destination-out' : 'source-over';
    ctx.strokeStyle = stateObj.color;
    ctx.lineWidth = stateObj.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(cur.x, cur.y);
    ctx.stroke();
    ctx.restore();
    last = cur;
  };
  const endStroke = () => {
    if (!drawing) return;
    drawing = false;
    last = null;
    syncPreview();
  };
  canvas.onpointerup = endStroke;
  canvas.onpointercancel = endStroke;
  canvas.onpointerleave = endStroke;
}

/** Pantalla Estudio de Creador de Jugador (inicio o edición en carrera). */
export function renderPlayerCreator(ui, editingCareer = null) {
  const g = ui.game;
  const draft = ui.state.pcDraft || (ui.state.pcDraft = editingCareer
    ? {
      name: editingCareer.player.name,
      age: editingCareer.player.age,
      nationality: editingCareer.player.nationality,
      number: editingCareer.player.number,
      clubId: editingCareer.clubId,
      pos: editingCareer.player.pos,
      roleStyle: editingCareer.player.roleStyle,
      foot: editingCareer.player.foot,
      heightCm: editingCareer.player.heightCm,
      appearance: { ...defaultCreatorDraft(editingCareer.clubId).appearance, ...editingCareer.player.appearance },
    }
    : defaultCreatorDraft(g.save.data.last.home));

  const tab = ui.state.pcCreatorTab || 'identidad';
  const zoom = ui.state.pcZoom || 'body';
  const tatSt = ui.state.pcTatStudio || (ui.state.pcTatStudio = { color: draft.appearance.tattooInk || '#111827', size: 4, eraser: false, history: [] });
  const hairSt = ui.state.pcHairStudio || (ui.state.pcHairStudio = { color: draft.appearance.hairColor || '#161311', size: 9, eraser: false, history: [] });
  const bootSt = ui.state.pcBootStudio || (ui.state.pcBootStudio = { color: draft.appearance.bootAccent || '#f8fafc', size: 7, eraser: false, history: [] });

  const clubPoolMode = ui.state.pcClubTierFilter || 'all';
  const clubPool = clubPoolMode === 'all'
    ? TEAMS
    : TEAMS.filter((t) => String(getLeagueTier(t)) === clubPoolMode);
  const safePool = clubPool.length ? clubPool : TEAMS;
  const club = safePool.find((t) => t.id === draft.clubId) || getTeam(draft.clubId) || safePool[0];
  if (club && draft.clubId !== club.id) draft.clubId = club.id;
  const clubTier = getLeagueTier(club);
  const clubLg = getLeague(club.leagueId);
  const posDef = CAREER_POSITIONS.find((p) => p.id === draft.pos) || CAREER_POSITIONS[0];
  const roles = ROLE_STYLE_MAP[draft.pos] || ROLE_STYLE_MAP.CAM;
  const previewOvr = editingCareer ? editingCareer.player.ovr : computePlayerOvr(posDef.base, posDef.id);
  const clubIdx = Math.max(0, safePool.findIndex((t) => t.id === draft.clubId));

  const tabHtml = tab === 'identidad' ? `
    <div class="pc-grid2">
      <label class="cr-field">NOMBRE DEL JUGADOR
        <input type="text" maxlength="24" value="${esc(draft.name)}" data-input="setName">
      </label>
      <label class="cr-field">DORSAL (1–99)
        <input type="number" min="1" max="99" value="${draft.number}" data-input="setNumber">
      </label>
    </div>
    <div class="pc-sec">
      <h4>PAÍS / SELECCIÓN NACIONAL</h4>
      ${optionChips(CONMEBOL_NATIONS.map((n) => ({ id: n.country, label: `${n.flag} ${n.country}` })), draft.nationality, 'setNationality')}
    </div>
    ${!editingCareer ? `
    <div class="pc-sec">
      <h4>EQUIPO INICIAL LIBRE (1.ª Y 2.ª DIVISIÓN)</h4>
      <div class="pc-chips" style="margin-bottom:6px">
        <button type="button" class="pc-chip${clubPoolMode === 'all' ? ' on' : ''}" data-act="setClubTier" data-arg="all">Todas (${TEAMS.length})</button>
        <button type="button" class="pc-chip${clubPoolMode === '1' ? ' on' : ''}" data-act="setClubTier" data-arg="1">1.ª División</button>
        <button type="button" class="pc-chip${clubPoolMode === '2' ? ' on' : ''}" data-act="setClubTier" data-arg="2">2.ª División</button>
      </div>
      <div class="row">
        <span class="row-l">CLUB (${clubIdx + 1}/${safePool.length}) · ${clubTier === 2 ? '2.ª DIV' : '1.ª DIV'}</span>
        <span class="row-v">
          <button type="button" class="arrow sm" data-act="cycleClub" data-arg="-1">◀</button>
          <b>${esc(club.name)} (${esc(club.country)} · ${esc(clubLg?.name || club.league || '')})</b>
          <button type="button" class="arrow sm" data-act="cycleClub" data-arg="1">▶</button>
        </span>
      </div>
    </div>` : ''}
    <div class="pc-sec">
      <h4>POSICIÓN Y ROL EN EL CAMPO</h4>
      ${optionChips(CAREER_POSITIONS.map((p) => ({ id: p.id, label: p.id })), draft.pos, 'setPos')}
      ${optionChips(roles.map((r) => ({ id: r, label: r })), draft.roleStyle, 'setRole')}
    </div>
    <div class="pc-sec">
      <h4>RASGO DE DESARROLLO (CRECIMIENTO A LARGO PLAZO)</h4>
      ${optionChips(DEV_TRAITS.map((t) => ({ id: t.id, label: t.short })), draft.devTrait || defaultDevTraitForPos(draft.pos), 'setDevTrait')}
      <p class="pc-muted" style="margin:6px 0 0;font-size:11px">${esc(getDevTraitDef(draft.devTrait, draft.pos).desc)}</p>
    </div>
    <div class="pc-sec">
      <h4>PIE HÁBIL Y ESTATURA (${draft.heightCm} cm)</h4>
      <div class="pc-grid2">
        <div><span class="pc-sub">PIE HÁBIL</span>${optionChips(FOOT_OPTIONS, draft.foot, 'setFoot')}</div>
        <label class="cr-field">ESTATURA: ${draft.heightCm} CM
          <input type="range" min="162" max="202" value="${draft.heightCm}" data-input="setHeight">
        </label>
      </div>
    </div>
  ` : tab === 'rostro' ? `
    <div class="pc-sec">
      <h4>ESTRUCTURA FACIAL, PIEL Y OJOS</h4>
      ${optionChips(FACE_PRESETS.map((f) => ({ id: f.id, label: f.label })), draft.appearance.facePreset, 'setFace')}
      <div class="pc-grid2">
        <div><span class="pc-sub">TONO DE PIEL</span>${colorSwatches(SKIN_TONES, draft.appearance.skin, 'setSkin')}</div>
        <div><span class="pc-sub">COLOR DE OJOS</span>${colorSwatches(EYE_COLORS, draft.appearance.eyeColor, 'setEye')}</div>
      </div>
    </div>
    <div class="pc-sec">
      <h4>PEINADO REALISTA (9 ESTILOS)</h4>
      <div class="pc-vis-grid pc-vis-4">
        ${CAREER_HAIR_GALLERY.map((h) => {
          const on = Number(draft.appearance.hairStyle) === Number(h.id) && String(draft.appearance.hairColor || '').toLowerCase() === h.hairColor.toLowerCase();
          return `<button type="button" class="pc-vis-card${on ? ' on' : ''}" data-act="applyHairRef" data-arg="${h.id}">
            <img src="${esc(h.img)}" alt="${esc(h.label)}" class="pc-vis-img is-cover" loading="lazy">
            <b>${esc(h.label)}</b>
          </button>`;
        }).join('')}
      </div>
      ${optionChips(HAIR_STYLES, draft.appearance.hairStyle, 'setHairStyle')}
      <div class="pc-grid2">
        <div><span class="pc-sub">COLOR BASE</span>${colorSwatches(HAIR_COLORS, draft.appearance.hairColor, 'setHairColor')}</div>
        <div><span class="pc-sub">DEGRADADO</span>${colorSwatches(HAIR_COLORS, draft.appearance.hairGradient, 'setHairGrad')}</div>
      </div>
      <div class="pc-grid2">
        <label class="cr-field">INTENSIDAD FADE: ${Math.round((draft.appearance.hairFade ?? 0.45) * 100)}%
          <input type="range" min="0" max="100" value="${Math.round((draft.appearance.hairFade ?? 0.45) * 100)}" data-input="setFade">
        </label>
        <div>
          <span class="pc-sub">MECHAS / REFLEJOS</span>
          <div class="pc-chips">
            <button type="button" class="pc-chip${draft.appearance.hasHighlights ? ' on' : ''}" data-act="toggleHi">${draft.appearance.hasHighlights ? 'Activadas ✓' : 'Activar'}</button>
          </div>
          ${draft.appearance.hasHighlights ? colorSwatches(HIGHLIGHT_COLORS, draft.appearance.hairHighlight, 'setHiColor') : ''}
        </div>
      </div>
    </div>
    <div class="pc-sec">
      <h4>ESTUDIO DE PEINADO — DIBUJA TU PROPIO PELO</h4>
      <p class="pc-studio-hint">Dibuja el corte, volumen, flequillo, degradado o líneas que quieras alrededor de la silueta del rostro.</p>
      <div class="pc-tat-studio">
        <div class="pc-tat-pad-wrap pc-hair-pad-wrap">
          <svg class="pc-pad-guide" viewBox="0 0 88 88" aria-hidden="true">
            <rect x="20" y="22" width="48" height="55" rx="22" fill="${draft.appearance.skin || '#cc9268'}" opacity="0.52"/>
            <ellipse cx="33" cy="48.5" rx="4" ry="2.6" fill="#f8fafc" opacity="0.55"/>
            <ellipse cx="55" cy="48.5" rx="4" ry="2.6" fill="#f8fafc" opacity="0.55"/>
            <path d="M37 62 q7 3.5 14 0" stroke="#451a03" stroke-width="1.3" fill="none" opacity="0.45"/>
          </svg>
          <canvas id="pc-hair-canvas" width="180" height="180"></canvas>
        </div>
        <div class="pc-tat-tools">
          <div><span class="pc-sub">COLOR DEL PINCEL</span>${colorSwatches([...HAIR_COLORS, ...HIGHLIGHT_COLORS], hairSt.color, 'hairPadColor')}</div>
          <label class="cr-field">GROSOR: ${hairSt.size} px
            <input type="range" min="2" max="24" value="${hairSt.size}" data-input="hairPadSize">
          </label>
          <div class="pc-chips">
            <button type="button" class="pc-chip${hairSt.eraser ? ' on' : ''}" data-act="hairPadEraser">${hairSt.eraser ? 'Borrador ON' : 'Borrador'}</button>
            <button type="button" class="pc-chip" data-act="hairPadUndo">Deshacer</button>
            <button type="button" class="pc-chip" data-act="hairPadClear">Limpiar</button>
            <button type="button" class="pc-chip on" data-act="setZoom" data-arg="face">Ver rostro</button>
          </div>
        </div>
      </div>
    </div>
    <div class="pc-sec">
      <h4>BARBA, CEJAS Y DETALLES</h4>
      <div class="pc-grid2">
        <div><span class="pc-sub">VELLO FACIAL</span>${optionChips(FACIAL_HAIR_OPTIONS, draft.appearance.facialHair, 'setFacialHair')}</div>
        <div><span class="pc-sub">ESTILO DE CEJAS</span>${optionChips(BROW_STYLES, draft.appearance.browStyle, 'setBrow')}</div>
      </div>
      <div class="pc-grid2">
        <div><span class="pc-sub">DETALLE / CICATRIZ</span>${optionChips(FACE_DETAIL_OPTIONS, draft.appearance.faceDetail, 'setDetail')}</div>
        <div><span class="pc-sub">ACCESORIO FACIAL</span>${optionChips(FACE_ACC_OPTIONS, draft.appearance.faceAccessory, 'setFaceAcc')}</div>
      </div>
    </div>
  ` : tab === 'tatuajes' ? `
    <div class="pc-sec">
      <div class="pc-tat-sec-head">
        <h4>TATUAJES REALISTAS — PECHO</h4>
        <button type="button" class="pc-chip${zoom === 'chest' ? ' on' : ''}" data-act="setZoom" data-arg="chest">Ver Pecho Sin Camiseta</button>
      </div>
      <div class="pc-tat-grid">
        ${CHEST_TATTOO_OPTIONS.map((o) => `
          <button type="button" class="pc-tat-card${(draft.appearance.chestTattoo || 'none') === o.id ? ' on' : ''}" data-act="setChestTat" data-arg="${esc(o.id)}">
            ${o.img ? `<img src="${esc(o.img)}" alt="${esc(o.label)}" class="pc-tat-thumb" referrerpolicy="no-referrer">` : `<span class="pc-tat-thumb pc-tat-thumb-empty">${o.id === 'custom' ? '✏️' : '∅'}</span>`}
            <b>${esc(o.label)}</b>
          </button>
        `).join('')}
      </div>
      <label class="cr-field">INTENSIDAD PECHO: ${Math.round((draft.appearance.chestTattooOpacity ?? 0.86) * 100)}%
        <input type="range" min="35" max="98" value="${Math.round((draft.appearance.chestTattooOpacity ?? 0.86) * 100)}" data-input="chestTatOpacity">
      </label>
    </div>
    <div class="pc-sec">
      <div class="pc-tat-sec-head">
        <h4>TATUAJES REALISTAS — ESPALDA</h4>
        <button type="button" class="pc-chip${zoom === 'back' ? ' on' : ''}" data-act="setZoom" data-arg="back">Ver Espalda Sin Camiseta</button>
      </div>
      <div class="pc-tat-grid">
        ${BACK_TATTOO_OPTIONS.map((o) => `
          <button type="button" class="pc-tat-card${(draft.appearance.backTattoo || 'none') === o.id ? ' on' : ''}" data-act="setBackTat" data-arg="${esc(o.id)}">
            ${o.img ? `<img src="${esc(o.img)}" alt="${esc(o.label)}" class="pc-tat-thumb" referrerpolicy="no-referrer">` : `<span class="pc-tat-thumb pc-tat-thumb-empty">${o.id === 'custom' ? '✏️' : '∅'}</span>`}
            <b>${esc(o.label)}</b>
          </button>
        `).join('')}
      </div>
      <label class="cr-field">INTENSIDAD ESPALDA: ${Math.round((draft.appearance.backTattooOpacity ?? 0.86) * 100)}%
        <input type="range" min="35" max="98" value="${Math.round((draft.appearance.backTattooOpacity ?? 0.86) * 100)}" data-input="backTatOpacity">
      </label>
    </div>
    <div class="pc-sec">
      <div class="pc-tat-sec-head">
        <h4>TATUAJES REALISTAS — BRAZOS (MANGA)</h4>
        <button type="button" class="pc-chip${zoom === 'tattoo' ? ' on' : ''}" data-act="setZoom" data-arg="tattoo">Ver Brazos</button>
      </div>
      ${(() => {
        const aEdit = ui.state.armTatEditSide || 'left';
        const aLeg = draft.appearance.armTattoo || 'none';
        const aLegS = draft.appearance.armTattooSide || 'both';
        const aL = draft.appearance.armTattooLeft !== undefined ? draft.appearance.armTattooLeft : (aLeg !== 'none' && aLegS !== 'right' ? aLeg : 'none');
        const aR = draft.appearance.armTattooRight !== undefined ? draft.appearance.armTattooRight : (aLeg !== 'none' && aLegS !== 'left' ? aLeg : 'none');
        const curA = aEdit === 'right' ? aR : aEdit === 'left' ? aL : (aL === aR ? aL : '');
        const lbl = (id) => (ARM_TATTOO_OPTIONS.find((o) => o.id === id)?.label || 'Ninguno');
        return `
          <div style="margin-bottom:6px">
            <span class="pc-sub">APLICAR EN (PUEDES COMBINAR DIFERENTES):</span>
            ${optionChips(TATTOO_LIMB_SIDES, aEdit, 'setArmTatSide')}
            <div style="font-size:0.7em;color:#cbd5e1;margin-top:4px">IZQ: <b>${esc(lbl(aL))}</b> · DER: <b>${esc(lbl(aR))}</b></div>
          </div>
          <div class="pc-tat-grid">
            ${ARM_TATTOO_OPTIONS.map((o) => `
              <button type="button" class="pc-tat-card${curA === o.id ? ' on' : ''}" data-act="setArmTat" data-arg="${esc(o.id)}">
                ${o.img ? `<img src="${esc(o.img)}" alt="${esc(o.label)}" class="pc-tat-thumb" referrerpolicy="no-referrer">` : `<span class="pc-tat-thumb pc-tat-thumb-empty">${o.id === 'custom' ? '✏️' : '∅'}</span>`}
                <b>${esc(o.label)}</b>
              </button>
            `).join('')}
          </div>`;
      })()}
      <label class="cr-field" style="margin-top:6px">INTENSIDAD BRAZOS: ${Math.round((draft.appearance.armTattooOpacity ?? 0.88) * 100)}%
        <input type="range" min="35" max="98" value="${Math.round((draft.appearance.armTattooOpacity ?? 0.88) * 100)}" data-input="armTatOpacity">
      </label>
    </div>
    <div class="pc-sec">
      <div class="pc-tat-sec-head">
        <h4>TATUAJES REALISTAS — PIERNAS / GEMELOS</h4>
        <button type="button" class="pc-chip${zoom === 'legs' ? ' on' : ''}" data-act="setZoom" data-arg="legs">Ver Piernas</button>
      </div>
      ${(() => {
        const lEdit = ui.state.legTatEditSide || 'left';
        const lLeg = draft.appearance.legTattoo || 'none';
        const lLegS = draft.appearance.legTattooSide || 'both';
        const lL = draft.appearance.legTattooLeft !== undefined ? draft.appearance.legTattooLeft : (lLeg !== 'none' && lLegS !== 'right' ? lLeg : 'none');
        const lR = draft.appearance.legTattooRight !== undefined ? draft.appearance.legTattooRight : (lLeg !== 'none' && lLegS !== 'left' ? lLeg : 'none');
        const curL = lEdit === 'right' ? lR : lEdit === 'left' ? lL : (lL === lR ? lL : '');
        const lbl = (id) => (LEG_TATTOO_OPTIONS.find((o) => o.id === id)?.label || 'Ninguno');
        return `
          <div style="margin-bottom:6px">
            <span class="pc-sub">APLICAR EN (PUEDES COMBINAR DIFERENTES):</span>
            ${optionChips(TATTOO_LIMB_SIDES, lEdit, 'setLegTatSide')}
            <div style="font-size:0.7em;color:#cbd5e1;margin-top:4px">IZQ: <b>${esc(lbl(lL))}</b> · DER: <b>${esc(lbl(lR))}</b></div>
          </div>
          <div class="pc-tat-grid">
            ${LEG_TATTOO_OPTIONS.map((o) => `
              <button type="button" class="pc-tat-card${curL === o.id ? ' on' : ''}" data-act="setLegTat" data-arg="${esc(o.id)}">
                ${o.img ? `<img src="${esc(o.img)}" alt="${esc(o.label)}" class="pc-tat-thumb" referrerpolicy="no-referrer">` : `<span class="pc-tat-thumb pc-tat-thumb-empty">${o.id === 'custom' ? '✏️' : '∅'}</span>`}
                <b>${esc(o.label)}</b>
              </button>
            `).join('')}
          </div>`;
      })()}
      <label class="cr-field" style="margin-top:6px">INTENSIDAD PIERNAS: ${Math.round((draft.appearance.legTattooOpacity ?? 0.88) * 100)}%
        <input type="range" min="35" max="98" value="${Math.round((draft.appearance.legTattooOpacity ?? 0.88) * 100)}" data-input="legTatOpacity">
      </label>
    </div>
    <div class="pc-sec">
      <h4>MANGAS, CUELLO Y GEMELOS (TRAZOS RÁPIDOS)</h4>
      <div class="pc-vis-grid pc-vis-4">
        ${CAREER_TATTOO_SHOWCASE.map((t) => {
          const on = draft.appearance.tattoo === t.id && draft.appearance.tattooZone === t.zone;
          return `<button type="button" class="pc-vis-card${on ? ' on' : ''}" data-act="applyTatRef" data-arg="${esc(t.id)}">
            <img src="${esc(t.img)}" alt="${esc(t.label)}" class="pc-vis-img is-cover" loading="lazy">
            <b>${esc(t.label)}</b>
          </button>`;
        }).join('')}
      </div>
      ${optionChips(TATTOO_OPTIONS, draft.appearance.tattoo, 'setTattoo')}
      <div class="pc-grid2">
        <div><span class="pc-sub">ZONA DEL CUERPO</span>${optionChips(TATTOO_ZONES, draft.appearance.tattooZone, 'setTatZone')}</div>
        <div><span class="pc-sub">COLOR DE TINTA</span>${colorSwatches(TATTOO_INK_COLORS, draft.appearance.tattooInk, 'setTatInk')}</div>
      </div>
      <span class="pc-sub" style="margin-top:8px">TATUAJES PRO DE PIERNAS Y ESPALDA (FAMA Y PRESENCIA)</span>
      <div class="pc-vis-grid pc-vis-5">
        ${PRO_TATTOO_ITEMS.map((pt) => {
          const on = (pt.zone === 'back' ? draft.appearance.backTattoo === pt.apply.backTattoo : (draft.appearance.legTattoo === pt.apply.legTattoo && draft.appearance.tattoo === pt.apply.tattoo));
          return `<button type="button" class="pc-vis-card${on ? ' on' : ''}" data-act="applyProTatCreator" data-arg="${esc(pt.id)}" title="${esc(pt.desc)}">
            <img src="${esc(pt.img)}" alt="${esc(pt.name)}" class="pc-vis-img is-cover" loading="lazy">
            <b>${esc(pt.name)}</b>
            <small>+${pt.fameBonus} FAMA</small>
          </button>`;
        }).join('')}
      </div>
    </div>
    <div class="pc-sec">
      <h4>ESTUDIO DE DIBUJO — DIBUJA TU PROPIO TATUAJE</h4>
      <p class="pc-studio-hint">Traza con el ratón o el dedo sobre la piel. Elige "Tu dibujo" en pecho, espalda o brazo para aplicarlo donde quieras.</p>
      <div class="pc-tat-studio">
        <div class="pc-tat-pad-wrap" style="background:linear-gradient(135deg, ${shadeHex(draft.appearance.skin || '#cc9268', -0.15)}, ${draft.appearance.skin || '#cc9268'} 48%, ${shadeHex(draft.appearance.skin || '#cc9268', 0.14)})">
          <canvas id="pc-tat-canvas" width="180" height="180"></canvas>
        </div>
        <div class="pc-tat-tools">
          <div><span class="pc-sub">TINTA DEL PINCEL</span>${colorSwatches(TATTOO_INK_COLORS, tatSt.color, 'tatColor')}</div>
          <label class="cr-field">GROSOR: ${tatSt.size} px
            <input type="range" min="1" max="14" value="${tatSt.size}" data-input="tatSize">
          </label>
          <div class="pc-chips">
            <button type="button" class="pc-chip${tatSt.eraser ? ' on' : ''}" data-act="tatEraser">${tatSt.eraser ? 'Borrador ON' : 'Borrador'}</button>
            <button type="button" class="pc-chip" data-act="tatUndo">Deshacer</button>
            <button type="button" class="pc-chip" data-act="tatClear">Limpiar</button>
            <button type="button" class="pc-chip on" data-act="tatZoomArm">Ver brazo</button>
          </div>
        </div>
      </div>
    </div>
  ` : tab === 'cuerpo' ? `
    <div class="pc-sec">
      <h4>COMPLEXIÓN FÍSICA Y MANGAS</h4>
      <div class="pc-vis-grid pc-vis-4">
        ${CAREER_BUILD_GALLERY.map((b) => `
          <button type="button" class="pc-vis-card${draft.appearance.build === b.id ? ' on' : ''}" data-act="setBuild" data-arg="${esc(b.id)}">
            <img src="${esc(b.img)}" alt="${esc(b.label)}" class="pc-vis-img is-contain" loading="lazy">
            <b>${esc(b.label)}</b>
            <small>${esc(b.desc)}</small>
          </button>
        `).join('')}
      </div>
      <div class="pc-grid2">
        <div><span class="pc-sub">TIPO FÍSICO</span>${optionChips(BUILD_OPTIONS, draft.appearance.build, 'setBuild')}</div>
        <div><span class="pc-sub">ESTILO DE MANGA</span>${optionChips(SLEEVE_STYLES, draft.appearance.sleeveStyle, 'setSleeve')}</div>
      </div>
      <div class="pc-grid2">
        <div><span class="pc-sub">AJUSTE CAMISETA</span>${optionChips(SHIRT_FITS, draft.appearance.shirtFit, 'setFit')}</div>
        <div><span class="pc-sub">ESTILO DE MEDIAS</span>${optionChips(SOCK_STYLES, draft.appearance.sockStyle, 'setSock')}</div>
      </div>
      <div>
        <span class="pc-sub">COLOR DE MEDIAS (${SOCK_COLORS.length} OPCIONES)</span>
        <div class="pc-swatches">
          <button type="button" class="pc-chip${(!draft.appearance.sockColor || draft.appearance.sockColor === 'team') ? ' on' : ''}" data-act="setSockColor" data-arg="team">Del club</button>
          ${SOCK_COLORS.filter((c) => c.id !== 'team').map((c) => `<button type="button" class="pc-swatch${draft.appearance.sockColor === c.id ? ' on' : ''}" data-act="setSockColor" data-arg="${c.id}" style="background:${c.id}" title="${esc(c.label)}" aria-label="${esc(c.label)}"></button>`).join('')}
        </div>
      </div>
      <span class="pc-sub" style="margin-top:8px">REFERENCIA DE EQUIPACIONES Y CORTE</span>
      <div class="pc-vis-grid pc-vis-4">
        ${CAREER_KIT_SHOWCASE.map((k) => {
          const on = draft.appearance.shirtFit === k.shirtFit && (draft.appearance.jerseyCollar || 'crew') === k.jerseyCollar;
          return `<button type="button" class="pc-vis-card${on ? ' on' : ''}" data-act="applyKitRef" data-arg="${esc(k.id)}">
            <img src="${esc(k.img)}" alt="${esc(k.label)}" class="pc-vis-img is-contain" loading="lazy">
            <b>${esc(k.label)}</b>
          </button>`;
        }).join('')}
      </div>
    </div>
    <div class="pc-sec">
      <h4>COLECCIÓN AGILIDAD &amp; DIAMANTE (12 EDICIONES)</h4>
      <div class="pc-vis-grid pc-vis-4">
        ${CAREER_BOOTS_GALLERY.map((bt) => {
          const isOn = draft.appearance.bootPrimary === bt.bootPrimary && draft.appearance.bootAccent === bt.bootAccent && draft.appearance.bootDesign === bt.bootDesign;
          return `<button type="button" class="pc-vis-card${isOn ? ' on' : ''}" data-act="applyBootGallery" data-arg="${esc(bt.id)}">
            <img src="${esc(bt.img)}" alt="${esc(bt.label)}" class="pc-vis-img is-contain" loading="lazy">
            <b>${esc(bt.label)}</b>
            <small>${esc(bt.tag)}</small>
          </button>`;
        }).join('')}
      </div>
      <div class="pc-boot-editions">
        ${BOOT_EDITIONS.map((ed) => {
          const isOn = draft.appearance.bootPrimary === ed.bootPrimary && draft.appearance.bootAccent === ed.bootAccent && draft.appearance.bootDesign === ed.bootDesign;
          return `<button type="button" class="pc-boot-ed${isOn ? ' on' : ''}" data-act="applyBootEdition" data-arg="${esc(ed.id)}">
            <span class="pc-boot-ed-swatch" style="background:linear-gradient(125deg, ${ed.bootPrimary} 52%, ${ed.bootAccent} 54%)"></span>
            <span class="pc-boot-ed-info"><b>${esc(ed.label)}</b><em>${esc(ed.tag)}</em></span>
          </button>`;
        }).join('')}
      </div>
    </div>
    <div class="pc-sec">
      <h4>ROPA DE CONCENTRACIÓN Y VIAJE</h4>
      <div class="pc-vis-grid pc-vis-4">
        ${CAREER_CASUAL_WEAR.map((cw) => `
          <div class="pc-vis-card is-display">
            <img src="${esc(cw.img)}" alt="${esc(cw.label)}" class="pc-vis-img is-contain" loading="lazy">
            <b>${esc(cw.label)}</b>
            <small>${esc(cw.tag)}</small>
          </div>
        `).join('')}
      </div>
    </div>
    <div class="pc-sec">
      <h4>ESTUDIO DE BOTAS — DISEÑA Y DIBUJA TUS BOTAS</h4>
      ${optionChips(BOOT_DESIGNS, draft.appearance.bootDesign, 'setBootDesign')}
      <div class="pc-grid2">
        <div><span class="pc-sub">COLOR BASE (${BOOT_COLORS.length} TONOS)</span>${colorSwatches(BOOT_COLORS, draft.appearance.bootPrimary, 'setBootP')}</div>
        <div><span class="pc-sub">COLOR DETALLE</span>${colorSwatches(BOOT_COLORS, draft.appearance.bootAccent, 'setBootA')}</div>
      </div>
      <div class="pc-grid2">
        <div><span class="pc-sub">CORDONES</span>${colorSwatches(BOOT_LACE_COLORS, draft.appearance.bootLaces, 'setBootLaces')}</div>
        <div><span class="pc-sub">ACABADO DE SUELA</span>${optionChips(BOOT_SOLE_OPTIONS, draft.appearance.bootSole, 'setBootSole')}</div>
      </div>
      <p class="pc-studio-hint">Pinta franjas, llamas, iniciales o el diseño que quieras directamente sobre la silueta de tu bota.</p>
      <div class="pc-boot-studio">
        <div class="pc-boot-pad-wrap">
          <svg class="pc-pad-guide" viewBox="0 0 220 120" aria-hidden="true">
            <path d="M24 38 h58 q8 32 54 36 l58 8 q14 2 14 14 q0 10 -12 10 h-168 q-12 0 -10 -14 l6 -54 z" fill="${draft.appearance.bootPrimary || '#06b6d4'}" stroke="rgba(255,255,255,0.45)" stroke-width="2"/>
            <path d="M18 96 h188 v9 q0 5 -8 5 h-174 q-8 0 -6 -14 z" fill="${draft.appearance.bootSole === 'gold' ? '#facc15' : draft.appearance.bootSole === 'neon' ? '#22c55e' : draft.appearance.bootSole === 'chrome' ? '#cbd5e1' : '#334155'}"/>
            <path d="M74 44 l18 14 M82 40 l18 14 M90 36 l18 14" stroke="${draft.appearance.bootLaces || '#f8fafc'}" stroke-width="3" stroke-linecap="round" opacity="0.72"/>
          </svg>
          <canvas id="pc-boot-canvas" width="220" height="120"></canvas>
        </div>
        <div class="pc-tat-tools">
          <div><span class="pc-sub">COLOR DEL PINCEL</span>${colorSwatches(BOOT_COLORS, bootSt.color, 'bootPadColor')}</div>
          <label class="cr-field">GROSOR: ${bootSt.size} px
            <input type="range" min="1" max="20" value="${bootSt.size}" data-input="bootPadSize">
          </label>
          <div class="pc-chips">
            <button type="button" class="pc-chip${bootSt.eraser ? ' on' : ''}" data-act="bootPadEraser">${bootSt.eraser ? 'Borrador ON' : 'Borrador'}</button>
            <button type="button" class="pc-chip" data-act="bootPadUndo">Deshacer</button>
            <button type="button" class="pc-chip" data-act="bootPadClear">Limpiar</button>
            <button type="button" class="pc-chip on" data-act="setZoom" data-arg="boots">Ver botas</button>
          </div>
        </div>
      </div>
    </div>
  ` : `
    <div class="pc-sec">
      <h4>CINTA / VINCHA Y MUÑECAS</h4>
      <div><span class="pc-sub">CINTA DE PELO</span>${optionChips(HEADBAND_OPTIONS, draft.appearance.headband, 'setHeadband')}</div>
      <div class="pc-grid2">
        <div><span class="pc-sub">MUÑEQUERAS / VENDAJE</span>${optionChips(WRIST_ACC_OPTIONS, draft.appearance.wristAcc, 'setWristAcc')}</div>
        <div><span class="pc-sub">COLOR VENDAJE</span>${colorSwatches(WRIST_COLORS, draft.appearance.wristColor, 'setWristCol')}</div>
      </div>
    </div>
    <div class="pc-sec">
      <h4>JOYAS: RELOJ, MÚLTIPLES CADENAS Y ANILLOS</h4>
      <div><span class="pc-sub">RELOJ (MUÑECA IZQ.)</span>${optionChips(WATCH_OPTIONS, draft.appearance.watch || 'none', 'setWatch')}</div>
      <div>
        <span class="pc-sub">CADENAS EN EL CUELLO (ELIGE TODAS LAS QUE QUIERAS)</span>
        <div class="pc-chips">${CHAIN_OPTIONS.map((ch) => {
          const curChains = Array.isArray(draft.appearance.chains) ? draft.appearance.chains : (draft.appearance.chain && draft.appearance.chain !== 'none' ? [draft.appearance.chain] : []);
          const on = ch.id === 'none' ? curChains.length === 0 : curChains.includes(ch.id);
          return `<button type="button" class="pc-chip${on ? ' on' : ''}" data-act="toggleChain" data-arg="${ch.id}">${esc(ch.label)}</button>`;
        }).join('')}</div>
      </div>
      <div>
        <span class="pc-sub">ANILLOS EN MANOS (5 DEDOS)</span>
        <div class="pc-chips">${RING_OPTIONS.map((rg) => {
          const curRings = Array.isArray(draft.appearance.rings) ? draft.appearance.rings : [];
          const on = rg.id === 'none' ? curRings.length === 0 : curRings.includes(rg.id);
          return `<button type="button" class="pc-chip${on ? ' on' : ''}" data-act="toggleRing" data-arg="${rg.id}">${esc(rg.label)}</button>`;
        }).join('')}</div>
      </div>
    </div>
    <div class="pc-sec">
      <h4>EQUIPAMIENTO PRO Y NUEVOS ACCESORIOS (10 OPCIONES)</h4>
      <div class="pc-grid2">
        <div><span class="pc-sub">1. MANGA DE COMPRESIÓN</span>${optionChips(ARM_SLEEVE_OPTIONS, draft.appearance.armSleeve || 'none', 'setArmSleeve')}</div>
        <div><span class="pc-sub">2. COLOR DE MANGA</span>${colorSwatches(ARM_SLEEVE_COLORS.filter((c) => c.id !== 'team'), draft.appearance.armSleeveColor || '#111827', 'setArmSleeveCol')}
          <button type="button" class="pc-chip${draft.appearance.armSleeveColor === 'team' ? ' on' : ''}" data-act="setArmSleeveCol" data-arg="team" style="margin-top:4px">Del club</button>
        </div>
      </div>
      <div class="pc-grid2">
        <div><span class="pc-sub">3. RODILLERAS</span>${optionChips(KNEE_BRACE_OPTIONS, draft.appearance.kneeBrace || 'none', 'setKneeBrace')}</div>
        <div><span class="pc-sub">4. TOBILLERAS / VENDAJE</span>${optionChips(ANKLE_TAPE_OPTIONS, draft.appearance.ankleTape || 'none', 'setAnkleTape')}</div>
      </div>
      <div class="pc-grid2">
        <div><span class="pc-sub">5. CUELLO DE CAMISETA</span>${optionChips(JERSEY_COLLAR_OPTIONS, draft.appearance.jerseyCollar || 'crew', 'setJerseyCollar')}</div>
        <div><span class="pc-sub">6. CAMISETA TÉRMICA</span>${optionChips(UNDERSHIRT_COLORS, draft.appearance.undershirtColor || 'none', 'setUndershirtCol')}</div>
      </div>
      <div class="pc-grid2">
        <div><span class="pc-sub">7. BRAZALETE DE CAPITÁN</span>${optionChips(CAPTAIN_BAND_OPTIONS, draft.appearance.captainBand || 'none', 'setCaptainBand')}</div>
        <div><span class="pc-sub">8. ARETES / PENDIENTES</span>${optionChips(EARRING_OPTIONS, draft.appearance.earrings || 'none', 'setEarrings')}</div>
      </div>
      <div class="pc-grid2">
        <div><span class="pc-sub">9. PROTECTOR BUCAL</span>${optionChips(MOUTHGUARD_OPTIONS, draft.appearance.mouthguard || 'none', 'setMouthguard')}</div>
        <div><span class="pc-sub">10. GUANTES DE CAMPO</span>${optionChips(FIELD_GLOVES_OPTIONS, draft.appearance.glovesField || 'none', 'setGlovesField')}</div>
      </div>
    </div>
    <div class="pc-sec">
      <h4>DETALLES ÉLITE Y EXTRAS (10 NUEVAS OPCIONES)</h4>
      <div class="pc-grid2">
        <div><span class="pc-sub">11. ESPINILLERAS</span>${optionChips(SHIN_GUARD_OPTIONS, draft.appearance.shinGuards || 'none', 'setShinGuards')}</div>
        <div><span class="pc-sub">12. ESTILO DE CAMISETA</span>${optionChips(SHIRT_HEM_OPTIONS, draft.appearance.shirtUntuck || 'untucked', 'setShirtUntuck')}</div>
      </div>
      <div class="pc-grid2">
        <div><span class="pc-sub">13. LICRA TÉRMICA</span>${optionChips(COMPRESSION_SHORTS_OPTIONS, draft.appearance.compressionShorts || 'none', 'setCompShorts')}</div>
        <div><span class="pc-sub">14. COLOR DE TACOS</span>${optionChips(STUD_COLOR_OPTIONS, draft.appearance.studColor || 'silver', 'setStudColor')}</div>
      </div>
      <div class="pc-grid2">
        <div><span class="pc-sub">15. PINTURA ANTIREFLEJO</span>${optionChips(EYE_BLACK_OPTIONS, draft.appearance.eyeBlack || 'none', 'setEyeBlack')}</div>
        <div><span class="pc-sub">16. CINTA KINESIO CUELLO</span>${optionChips(NECK_TAPE_OPTIONS, draft.appearance.neckTape || 'none', 'setNeckTape')}</div>
      </div>
      <div class="pc-grid2">
        <div><span class="pc-sub">17. TIRA NASAL PRO</span>${optionChips(NOSE_STRIP_OPTIONS, draft.appearance.noseBridgeStrip || 'none', 'setNoseStrip')}</div>
        <div><span class="pc-sub">18. CUELLO TÉRMICO / SNOOD</span>${optionChips(NECK_SCARF_OPTIONS, draft.appearance.neckScarf || 'none', 'setNeckScarf')}</div>
      </div>
      <div class="pc-grid2">
        <div><span class="pc-sub">19. TOBILLERA DE BOTA</span>${optionChips(BOOT_COLLAR_OPTIONS, draft.appearance.bootAnkleCollar || 'none', 'setBootCollar')}</div>
        <div><span class="pc-sub">20. ESTILO DE DORSAL</span>${optionChips(NUMBER_STYLE_OPTIONS, draft.appearance.numberStyle || 'classic', 'setNumberStyle')}</div>
      </div>
    </div>
    <div class="pc-sec">
      <h4>ACCESORIOS DE PARTIDO (SELECCIÓN RÁPIDA)</h4>
      <div class="pc-vis-grid pc-vis-3">
        ${CAREER_ACCESSORIES_SHOWCASE.map((ac) => {
          const isOn = Object.entries(ac.apply || {}).every(([k, v]) => draft.appearance[k] === v);
          return `<button type="button" class="pc-vis-card${isOn ? ' on' : ''}" data-act="applyGearRef" data-arg="acc:${esc(ac.id)}">
            <img src="${esc(ac.img)}" alt="${esc(ac.label)}" class="pc-vis-img is-contain" loading="lazy">
            <b>${esc(ac.label)}</b>
          </button>`;
        }).join('')}
      </div>
      <span class="pc-sub" style="margin-top:8px">EQUIPAMIENTO DE CAMPO</span>
      <div class="pc-vis-grid pc-vis-3">
        ${CAREER_PITCH_GEAR.map((pg) => {
          const isOn = Object.entries(pg.apply || {}).every(([k, v]) => draft.appearance[k] === v);
          return `<button type="button" class="pc-vis-card${isOn ? ' on' : ''}" data-act="applyGearRef" data-arg="pitch:${esc(pg.id)}">
            <img src="${esc(pg.img)}" alt="${esc(pg.label)}" class="pc-vis-img is-contain" loading="lazy">
            <b>${esc(pg.label)}</b>
          </button>`;
        }).join('')}
      </div>
      <span class="pc-sub" style="margin-top:8px">EQUIPO PERSONAL Y VESTUARIO</span>
      <div class="pc-vis-grid pc-vis-3">
        ${CAREER_PERSONAL_EQUIPMENT.map((pe) => {
          if (pe.apply) {
            const isOn = Object.entries(pe.apply).every(([k, v]) => draft.appearance[k] === v);
            return `<button type="button" class="pc-vis-card${isOn ? ' on' : ''}" data-act="applyGearRef" data-arg="eq:${esc(pe.id)}">
              <img src="${esc(pe.img)}" alt="${esc(pe.label)}" class="pc-vis-img is-contain" loading="lazy">
              <b>${esc(pe.label)}</b>
            </button>`;
          }
          return `<div class="pc-vis-card is-display">
            <img src="${esc(pe.img)}" alt="${esc(pe.label)}" class="pc-vis-img is-contain" loading="lazy">
            <b>${esc(pe.label)}</b>
          </div>`;
        }).join('')}
      </div>
    </div>
    <div class="pc-sec">
      <h4>FIRMA DE CELEBRACIÓN DE GOL</h4>
      <div class="pc-vis-grid pc-vis-3">
        ${CAREER_CELEBRATION_GALLERY.map((c) => `
          <button type="button" class="pc-vis-card${Number(draft.appearance.celebration) === c.id ? ' on' : ''}" data-act="setCeleb" data-arg="${c.id}">
            <img src="${esc(c.img)}" alt="${esc(c.label)}" class="pc-vis-img is-contain" loading="lazy">
            <b>${esc(c.label)}</b>
          </button>
        `).join('')}
      </div>
      ${optionChips(CELEBRATION_OPTIONS, draft.appearance.celebration, 'setCeleb')}
    </div>
  `;

  ui.render('player-creator', `
    <div class="pc-bg" style="background-image:url('${PLAYER_CAREER_ASSETS.creatorBackdrop}')"></div>
    <header class="head pc-head">
      <span class="head-step">${editingCareer ? 'ESTUDIO DE PERSONALIZACIÓN' : 'MODO CARRERA DE JUGADOR'}</span>
      <h1>${editingCareer ? 'EDITAR FUTBOLISTA' : 'CREADOR DE JUGADOR'}</h1>
    </header>
    <div class="pc-layout pc-studio-layout">
      <section class="pc-preview-card">
        <div class="pc-club-strip">
          <img src="${crestURL(club, 64)}" alt="" class="pc-mini-crest">
          <div>
            <b>${esc(club.name)}</b>
            <span>${esc(posDef.label)} · ${esc(draft.roleStyle || roles[0])}</span>
          </div>
          <em class="pc-ovr">${previewOvr}</em>
        </div>
        <div class="pc-zoom-bar">
          <button type="button" class="pc-zoom-btn${zoom === 'body' ? ' on' : ''}" data-act="setZoom" data-arg="body">Cuerpo</button>
          <button type="button" class="pc-zoom-btn${zoom === 'face' ? ' on' : ''}" data-act="setZoom" data-arg="face">Rostro</button>
          <button type="button" class="pc-zoom-btn${zoom === 'chest' ? ' on' : ''}" data-act="setZoom" data-arg="chest">Pecho</button>
          <button type="button" class="pc-zoom-btn${zoom === 'back' ? ' on' : ''}" data-act="setZoom" data-arg="back">Espalda</button>
          <button type="button" class="pc-zoom-btn${zoom === 'bling' ? ' on' : ''}" data-act="setZoom" data-arg="bling">Joyas</button>
          <button type="button" class="pc-zoom-btn${zoom === 'hand' ? ' on' : ''}" data-act="setZoom" data-arg="hand">Mano</button>
          <button type="button" class="pc-zoom-btn${zoom === 'tattoo' ? ' on' : ''}" data-act="setZoom" data-arg="tattoo">Brazo</button>
          <button type="button" class="pc-zoom-btn${zoom === 'legs' ? ' on' : ''}" data-act="setZoom" data-arg="legs">Piernas</button>
          <button type="button" class="pc-zoom-btn${zoom === 'boots' ? ' on' : ''}" data-act="setZoom" data-arg="boots">Botas</button>
        </div>
        <div id="pc-preview-stage" class="pc-preview-stage">
          ${renderPlayerAvatarSVG(draft, club, { zoom })}
        </div>
        <div class="pc-meta-row">
          <span><b>${draft.heightCm}</b> cm</span>
          <span><b>#${draft.number}</b></span>
          <span>${draft.foot === 'left' ? 'Zurdo' : draft.foot === 'both' ? 'Ambidiestro' : 'Diestro'}</span>
          <span><b>${esc(BUILD_OPTIONS.find((b) => b.id === draft.appearance.build)?.label || 'Atlético')}</b></span>
        </div>
        <button type="button" class="btn pc-rand-btn" data-act="randomize">Aleatorio Pro</button>
        <button class="btn go big pc-cta" data-nav data-act="confirm">${editingCareer ? 'GUARDAR CAMBIOS ✓' : 'INICIAR CARRERA ▶'}</button>
        <button class="btn" data-nav data-act="back">VOLVER</button>
      </section>

      <section class="pc-form-card">
        <div class="pc-preset-strip">
          ${CREATOR_PRESETS.map((pr) => `
            <button type="button" class="pc-preset-card" data-act="applyPreset" data-arg="${esc(pr.id)}">
              <b>${esc(pr.label)}</b>
              <span>${esc(pr.desc)}</span>
            </button>
          `).join('')}
        </div>
        <div class="pc-studio-tabs">
          <button type="button" class="pc-tab${tab === 'identidad' ? ' on' : ''}" data-act="setTab" data-arg="identidad">Identidad</button>
          <button type="button" class="pc-tab${tab === 'rostro' ? ' on' : ''}" data-act="setTab" data-arg="rostro">Rostro y Pelo</button>
          <button type="button" class="pc-tab${tab === 'tatuajes' ? ' on' : ''}" data-act="setTab" data-arg="tatuajes">Estudio Tatuajes</button>
          <button type="button" class="pc-tab${tab === 'cuerpo' ? ' on' : ''}" data-act="setTab" data-arg="cuerpo">Cuerpo y Ropa</button>
          <button type="button" class="pc-tab${tab === 'estilo' ? ' on' : ''}" data-act="setTab" data-arg="estilo">Estilo Pro</button>
        </div>
        <div class="pc-studio-body">
          ${tabHtml}
        </div>
      </section>
    </div>
  `, {
    setTab: (v) => { ui.state.pcCreatorTab = v; if (v === 'tatuajes') ui.state.pcZoom = 'chest'; else if (v === 'rostro') ui.state.pcZoom = 'face'; else if (v === 'cuerpo') ui.state.pcZoom = 'boots'; renderPlayerCreator(ui, editingCareer); },
    setZoom: (v) => { ui.state.pcZoom = v; renderPlayerCreator(ui, editingCareer); },
    applyPreset: (id) => {
      const pr = CREATOR_PRESETS.find((p) => p.id === id);
      if (!pr) return;
      draft.pos = pr.pos;
      draft.roleStyle = (ROLE_STYLE_MAP[pr.pos] || ['Equilibrado'])[0];
      draft.heightCm = pr.heightCm;
      draft.appearance = { ...draft.appearance, ...pr.appearance };
      renderPlayerCreator(ui, editingCareer);
    },
    randomize: () => {
      randomizeCreatorDraft(draft);
      renderPlayerCreator(ui, editingCareer);
    },
    setName: (v) => { draft.name = v; },
    setNumber: (v) => { draft.number = Math.max(1, Math.min(99, Number(v) || 10)); renderPlayerCreator(ui, editingCareer); },
    setNationality: (v) => {
      draft.nationality = v;
      draft._natLocked = true;
      renderPlayerCreator(ui, editingCareer);
    },
    setClubTier: (v) => {
      ui.state.pcClubTierFilter = v;
      const filtered = v === 'all' ? TEAMS : TEAMS.filter((t) => String(getLeagueTier(t)) === v);
      if (filtered.length && !filtered.some((t) => t.id === draft.clubId)) {
        draft.clubId = filtered[0].id;
        if (!draft._natLocked) draft.nationality = filtered[0].country;
      }
      renderPlayerCreator(ui, editingCareer);
    },
    cycleClub: (dir) => {
      const i = (clubIdx + Number(dir) + safePool.length) % safePool.length;
      draft.clubId = safePool[i].id;
      if (!draft._natLocked) draft.nationality = safePool[i].country;
      renderPlayerCreator(ui, editingCareer);
    },
    setPos: (v) => {
      draft.pos = v;
      draft.roleStyle = (ROLE_STYLE_MAP[v] || ['Equilibrado'])[0];
      if (!draft._traitLocked) draft.devTrait = defaultDevTraitForPos(v);
      renderPlayerCreator(ui, editingCareer);
    },
    setRole: (v) => { draft.roleStyle = v; renderPlayerCreator(ui, editingCareer); },
    setDevTrait: (v) => { draft.devTrait = v; draft._traitLocked = true; renderPlayerCreator(ui, editingCareer); },
    setFoot: (v) => { draft.foot = v; renderPlayerCreator(ui, editingCareer); },
    setHeight: (v) => { draft.heightCm = Number(v) || 178; renderPlayerCreator(ui, editingCareer); },
    setFace: (v) => { draft.appearance.facePreset = Number(v); renderPlayerCreator(ui, editingCareer); },
    setSkin: (v) => { draft.appearance.skin = v; renderPlayerCreator(ui, editingCareer); },
    setEye: (v) => { draft.appearance.eyeColor = v; renderPlayerCreator(ui, editingCareer); },
    setHairStyle: (v) => { draft.appearance.hairStyle = Number(v); renderPlayerCreator(ui, editingCareer); },
    setHairColor: (v) => { draft.appearance.hairColor = v; renderPlayerCreator(ui, editingCareer); },
    setHairGrad: (v) => { draft.appearance.hairGradient = v; renderPlayerCreator(ui, editingCareer); },
    setFade: (v) => { draft.appearance.hairFade = Math.max(0, Math.min(1, Number(v) / 100)); renderPlayerCreator(ui, editingCareer); },
    toggleHi: () => { draft.appearance.hasHighlights = !draft.appearance.hasHighlights; renderPlayerCreator(ui, editingCareer); },
    setHiColor: (v) => { draft.appearance.hairHighlight = v; renderPlayerCreator(ui, editingCareer); },
    setFacialHair: (v) => { draft.appearance.facialHair = v; renderPlayerCreator(ui, editingCareer); },
    setBrow: (v) => { draft.appearance.browStyle = v; renderPlayerCreator(ui, editingCareer); },
    setDetail: (v) => { draft.appearance.faceDetail = v; renderPlayerCreator(ui, editingCareer); },
    setFaceAcc: (v) => { draft.appearance.faceAccessory = v; renderPlayerCreator(ui, editingCareer); },
    setBuild: (v) => { draft.appearance.build = v; renderPlayerCreator(ui, editingCareer); },
    setSleeve: (v) => { draft.appearance.sleeveStyle = v; renderPlayerCreator(ui, editingCareer); },
    setHeadband: (v) => { draft.appearance.headband = v; renderPlayerCreator(ui, editingCareer); },
    setWristAcc: (v) => { draft.appearance.wristAcc = v; renderPlayerCreator(ui, editingCareer); },
    setWristCol: (v) => { draft.appearance.wristColor = v; renderPlayerCreator(ui, editingCareer); },
    setWatch: (v) => { draft.appearance.watch = v; ui.state.pcZoom = 'bling'; renderPlayerCreator(ui, editingCareer); },
    setChain: (v) => { draft.appearance.chain = v; draft.appearance.chains = v === 'none' ? [] : [v]; ui.state.pcZoom = 'bling'; renderPlayerCreator(ui, editingCareer); },
    toggleChain: (v) => {
      if (v === 'none') {
        draft.appearance.chains = [];
        draft.appearance.chain = 'none';
      } else {
        const cur = Array.isArray(draft.appearance.chains) ? [...draft.appearance.chains] : (draft.appearance.chain && draft.appearance.chain !== 'none' ? [draft.appearance.chain] : []);
        const idx = cur.indexOf(v);
        if (idx >= 0) cur.splice(idx, 1);
        else cur.push(v);
        draft.appearance.chains = cur;
        draft.appearance.chain = cur[0] || 'none';
      }
      ui.state.pcZoom = 'bling';
      renderPlayerCreator(ui, editingCareer);
    },
    toggleRing: (v) => {
      if (v === 'none') {
        draft.appearance.rings = [];
      } else {
        const cur = Array.isArray(draft.appearance.rings) ? [...draft.appearance.rings] : [];
        const idx = cur.indexOf(v);
        if (idx >= 0) cur.splice(idx, 1);
        else cur.push(v);
        draft.appearance.rings = cur;
      }
      ui.state.pcZoom = 'hand';
      renderPlayerCreator(ui, editingCareer);
    },
    setTattoo: (v) => { draft.appearance.tattoo = v; renderPlayerCreator(ui, editingCareer); },
    setTatZone: (v) => {
      draft.appearance.tattooZone = v;
      if (v === 'chest' || v === 'back') ui.state.pcZoom = v;
      renderPlayerCreator(ui, editingCareer);
    },
    setChestTat: (v) => { draft.appearance.chestTattoo = v; ui.state.pcZoom = 'chest'; renderPlayerCreator(ui, editingCareer); },
    setBackTat: (v) => { draft.appearance.backTattoo = v; ui.state.pcZoom = 'back'; renderPlayerCreator(ui, editingCareer); },
    chestTatOpacity: (v) => {
      draft.appearance.chestTattooOpacity = Math.max(0.35, Math.min(0.98, Number(v) / 100));
      const stage = document.getElementById('pc-preview-stage');
      if (stage && ui.state.pcZoom === 'chest') stage.innerHTML = renderPlayerAvatarSVG(draft, club, { zoom: 'chest' });
    },
    backTatOpacity: (v) => {
      draft.appearance.backTattooOpacity = Math.max(0.35, Math.min(0.98, Number(v) / 100));
      const stage = document.getElementById('pc-preview-stage');
      if (stage && ui.state.pcZoom === 'back') stage.innerHTML = renderPlayerAvatarSVG(draft, club, { zoom: 'back' });
    },
    setArmTat: (v) => {
      const target = ui.state.armTatEditSide || 'left';
      if (target === 'left' || target === 'both') draft.appearance.armTattooLeft = v;
      if (target === 'right' || target === 'both') draft.appearance.armTattooRight = v;
      draft.appearance.armTattoo = (draft.appearance.armTattooLeft && draft.appearance.armTattooLeft !== 'none') ? draft.appearance.armTattooLeft : (draft.appearance.armTattooRight || 'none');
      ui.state.pcZoom = 'tattoo';
      renderPlayerCreator(ui, editingCareer);
    },
    setArmTatSide: (v) => { ui.state.armTatEditSide = v; ui.state.pcZoom = 'tattoo'; renderPlayerCreator(ui, editingCareer); },
    armTatOpacity: (v) => {
      draft.appearance.armTattooOpacity = Math.max(0.35, Math.min(0.98, Number(v) / 100));
      const stage = document.getElementById('pc-preview-stage');
      if (stage && ui.state.pcZoom === 'tattoo') stage.innerHTML = renderPlayerAvatarSVG(draft, club, { zoom: 'tattoo' });
    },
    setLegTat: (v) => {
      const target = ui.state.legTatEditSide || 'left';
      if (target === 'left' || target === 'both') draft.appearance.legTattooLeft = v;
      if (target === 'right' || target === 'both') draft.appearance.legTattooRight = v;
      draft.appearance.legTattoo = (draft.appearance.legTattooLeft && draft.appearance.legTattooLeft !== 'none') ? draft.appearance.legTattooLeft : (draft.appearance.legTattooRight || 'none');
      ui.state.pcZoom = 'legs';
      renderPlayerCreator(ui, editingCareer);
    },
    setLegTatSide: (v) => { ui.state.legTatEditSide = v; ui.state.pcZoom = 'legs'; renderPlayerCreator(ui, editingCareer); },
    legTatOpacity: (v) => {
      draft.appearance.legTattooOpacity = Math.max(0.35, Math.min(0.98, Number(v) / 100));
      const stage = document.getElementById('pc-preview-stage');
      if (stage && ui.state.pcZoom === 'legs') stage.innerHTML = renderPlayerAvatarSVG(draft, club, { zoom: 'legs' });
    },
    setTatInk: (v) => { draft.appearance.tattooInk = v; tatSt.color = v; renderPlayerCreator(ui, editingCareer); },
    setArmSleeve: (v) => { draft.appearance.armSleeve = v; ui.state.pcZoom = 'body'; renderPlayerCreator(ui, editingCareer); },
    setArmSleeveCol: (v) => { draft.appearance.armSleeveColor = v; ui.state.pcZoom = 'body'; renderPlayerCreator(ui, editingCareer); },
    setKneeBrace: (v) => { draft.appearance.kneeBrace = v; ui.state.pcZoom = 'body'; renderPlayerCreator(ui, editingCareer); },
    setAnkleTape: (v) => { draft.appearance.ankleTape = v; ui.state.pcZoom = 'boots'; renderPlayerCreator(ui, editingCareer); },
    setJerseyCollar: (v) => { draft.appearance.jerseyCollar = v; ui.state.pcZoom = 'bling'; renderPlayerCreator(ui, editingCareer); },
    setUndershirtCol: (v) => { draft.appearance.undershirtColor = v; ui.state.pcZoom = 'body'; renderPlayerCreator(ui, editingCareer); },
    setCaptainBand: (v) => { draft.appearance.captainBand = v; ui.state.pcZoom = 'body'; renderPlayerCreator(ui, editingCareer); },
    setEarrings: (v) => { draft.appearance.earrings = v; ui.state.pcZoom = 'face'; renderPlayerCreator(ui, editingCareer); },
    setMouthguard: (v) => { draft.appearance.mouthguard = v; ui.state.pcZoom = 'face'; renderPlayerCreator(ui, editingCareer); },
    setGlovesField: (v) => { draft.appearance.glovesField = v; ui.state.pcZoom = 'hand'; renderPlayerCreator(ui, editingCareer); },
    setShinGuards: (v) => { draft.appearance.shinGuards = v; ui.state.pcZoom = 'boots'; renderPlayerCreator(ui, editingCareer); },
    setShirtUntuck: (v) => { draft.appearance.shirtUntuck = v; ui.state.pcZoom = 'body'; renderPlayerCreator(ui, editingCareer); },
    setCompShorts: (v) => { draft.appearance.compressionShorts = v; ui.state.pcZoom = 'body'; renderPlayerCreator(ui, editingCareer); },
    setStudColor: (v) => { draft.appearance.studColor = v; ui.state.pcZoom = 'boots'; renderPlayerCreator(ui, editingCareer); },
    setEyeBlack: (v) => { draft.appearance.eyeBlack = v; ui.state.pcZoom = 'face'; renderPlayerCreator(ui, editingCareer); },
    setNeckTape: (v) => { draft.appearance.neckTape = v; ui.state.pcZoom = 'bling'; renderPlayerCreator(ui, editingCareer); },
    setNoseStrip: (v) => { draft.appearance.noseBridgeStrip = v; ui.state.pcZoom = 'face'; renderPlayerCreator(ui, editingCareer); },
    setNeckScarf: (v) => { draft.appearance.neckScarf = v; ui.state.pcZoom = 'bling'; renderPlayerCreator(ui, editingCareer); },
    setBootCollar: (v) => { draft.appearance.bootAnkleCollar = v; ui.state.pcZoom = 'boots'; renderPlayerCreator(ui, editingCareer); },
    setNumberStyle: (v) => { draft.appearance.numberStyle = v; ui.state.pcZoom = 'body'; renderPlayerCreator(ui, editingCareer); },
    tatColor: (v) => { tatSt.color = v; tatSt.eraser = false; renderPlayerCreator(ui, editingCareer); },
    tatSize: (v) => { tatSt.size = Math.max(1, Math.min(14, Number(v) || 4)); },
    tatEraser: () => { tatSt.eraser = !tatSt.eraser; renderPlayerCreator(ui, editingCareer); },
    tatUndo: () => {
      const prev = tatSt.history.pop();
      draft.appearance.customTattoo = prev || '';
      if (!prev && draft.appearance.tattoo === 'custom') draft.appearance.tattoo = 'none';
      renderPlayerCreator(ui, editingCareer);
    },
    tatClear: () => {
      tatSt.history.push(draft.appearance.customTattoo || '');
      draft.appearance.customTattoo = '';
      if (draft.appearance.tattoo === 'custom') draft.appearance.tattoo = 'none';
      renderPlayerCreator(ui, editingCareer);
    },
    tatZoomArm: () => { ui.state.pcZoom = ui.state.pcZoom === 'tattoo' ? 'body' : 'tattoo'; renderPlayerCreator(ui, editingCareer); },
    setBootP: (v) => { draft.appearance.bootPrimary = v; renderPlayerCreator(ui, editingCareer); },
    setBootA: (v) => { draft.appearance.bootAccent = v; renderPlayerCreator(ui, editingCareer); },
    setBootSole: (v) => { draft.appearance.bootSole = v; renderPlayerCreator(ui, editingCareer); },
    setBootDesign: (v) => { draft.appearance.bootDesign = v; renderPlayerCreator(ui, editingCareer); },
    applyBootEdition: (id) => {
      const ed = BOOT_EDITIONS.find((e) => e.id === id);
      if (!ed) return;
      draft.appearance.bootPrimary = ed.bootPrimary;
      draft.appearance.bootAccent = ed.bootAccent;
      draft.appearance.bootLaces = ed.bootLaces;
      draft.appearance.bootSole = ed.bootSole;
      draft.appearance.bootDesign = ed.bootDesign;
      draft.appearance.customBoot = '';
      bootSt.color = ed.bootAccent;
      ui.state.pcZoom = 'boots';
      renderPlayerCreator(ui, editingCareer);
    },
    applyBootGallery: (id) => {
      const bt = CAREER_BOOTS_GALLERY.find((e) => e.id === id);
      if (!bt) return;
      draft.appearance.bootPrimary = bt.bootPrimary;
      draft.appearance.bootAccent = bt.bootAccent;
      draft.appearance.bootLaces = bt.bootLaces;
      draft.appearance.bootSole = bt.bootSole;
      draft.appearance.bootDesign = bt.bootDesign;
      draft.appearance.customBoot = '';
      bootSt.color = bt.bootAccent;
      ui.state.pcZoom = 'boots';
      renderPlayerCreator(ui, editingCareer);
    },
    setBootLaces: (v) => { draft.appearance.bootLaces = v; renderPlayerCreator(ui, editingCareer); },
    hairPadColor: (v) => { hairSt.color = v; hairSt.eraser = false; renderPlayerCreator(ui, editingCareer); },
    hairPadSize: (v) => { hairSt.size = Math.max(2, Math.min(24, Number(v) || 9)); },
    hairPadEraser: () => { hairSt.eraser = !hairSt.eraser; renderPlayerCreator(ui, editingCareer); },
    hairPadUndo: () => {
      const prev = hairSt.history.pop();
      draft.appearance.customHair = prev || '';
      if (!prev && draft.appearance.hairStyle === 9) draft.appearance.hairStyle = 1;
      renderPlayerCreator(ui, editingCareer);
    },
    hairPadClear: () => {
      hairSt.history.push(draft.appearance.customHair || '');
      draft.appearance.customHair = '';
      if (draft.appearance.hairStyle === 9) draft.appearance.hairStyle = 1;
      renderPlayerCreator(ui, editingCareer);
    },
    bootPadColor: (v) => { bootSt.color = v; bootSt.eraser = false; renderPlayerCreator(ui, editingCareer); },
    bootPadSize: (v) => { bootSt.size = Math.max(1, Math.min(20, Number(v) || 7)); },
    bootPadEraser: () => { bootSt.eraser = !bootSt.eraser; renderPlayerCreator(ui, editingCareer); },
    bootPadUndo: () => {
      const prev = bootSt.history.pop();
      draft.appearance.customBoot = prev || '';
      if (!prev && draft.appearance.bootDesign === 'custom') draft.appearance.bootDesign = 'classic';
      renderPlayerCreator(ui, editingCareer);
    },
    bootPadClear: () => {
      bootSt.history.push(draft.appearance.customBoot || '');
      draft.appearance.customBoot = '';
      if (draft.appearance.bootDesign === 'custom') draft.appearance.bootDesign = 'classic';
      renderPlayerCreator(ui, editingCareer);
    },
    setSock: (v) => { draft.appearance.sockStyle = v; renderPlayerCreator(ui, editingCareer); },
    setSockColor: (v) => { draft.appearance.sockColor = v; ui.state.pcZoom = 'body'; renderPlayerCreator(ui, editingCareer); },
    setFit: (v) => { draft.appearance.shirtFit = v; renderPlayerCreator(ui, editingCareer); },
    setCeleb: (v) => { draft.appearance.celebration = Number(v); renderPlayerCreator(ui, editingCareer); },
    applyHairRef: (id) => {
      const ref = CAREER_HAIR_GALLERY.find((h) => h.id === Number(id));
      if (!ref) return;
      draft.appearance.hairStyle = ref.id;
      draft.appearance.hairColor = ref.hairColor;
      draft.appearance.hairFade = ref.hairFade;
      ui.state.pcZoom = 'face';
      renderPlayerCreator(ui, editingCareer);
    },
    applyTatRef: (id) => {
      const ref = CAREER_TATTOO_SHOWCASE.find((t) => t.id === id);
      if (!ref) return;
      draft.appearance.tattoo = ref.id;
      draft.appearance.tattooZone = ref.zone;
      ui.state.pcZoom = ref.zone === 'neck' ? 'face' : 'tattoo';
      renderPlayerCreator(ui, editingCareer);
    },
    applyProTatCreator: (id) => {
      const pt = PRO_TATTOO_ITEMS.find((t) => t.id === id);
      if (!pt) return;
      Object.assign(draft.appearance, pt.apply);
      ui.state.pcZoom = pt.zone === 'back' ? 'back' : 'legs';
      renderPlayerCreator(ui, editingCareer);
    },
    applyKitRef: (id) => {
      const ref = CAREER_KIT_SHOWCASE.find((k) => k.id === id);
      if (!ref) return;
      draft.appearance.shirtFit = ref.shirtFit;
      draft.appearance.jerseyCollar = ref.jerseyCollar;
      ui.state.pcZoom = 'body';
      renderPlayerCreator(ui, editingCareer);
    },
    applyGearRef: (arg) => {
      const [kind, id] = String(arg || '').split(':');
      const pool = kind === 'acc' ? CAREER_ACCESSORIES_SHOWCASE : kind === 'pitch' ? CAREER_PITCH_GEAR : CAREER_PERSONAL_EQUIPMENT;
      const item = pool.find((x) => x.id === id);
      if (!item?.apply) return;
      Object.assign(draft.appearance, item.apply);
      ui.state.pcZoom = item.apply.faceAccessory ? 'face'
        : (item.apply.neckScarf || item.apply.watch || item.apply.headband) ? 'bling'
        : (item.apply.ankleTape || item.apply.shinGuards) ? 'boots'
        : item.apply.glovesField ? 'hand'
        : 'body';
      renderPlayerCreator(ui, editingCareer);
    },
    confirm: () => {
      g.audio.ui('ok');
      if (editingCareer) {
        editingCareer.player.name = draft.name.trim() || editingCareer.player.name;
        const pts = editingCareer.player.name.split(/\s+/);
        editingCareer.player.short = pts.length > 1 ? `${pts[0][0]}. ${pts[pts.length - 1]}`.slice(0, 14) : editingCareer.player.name.slice(0, 14);
        editingCareer.player.number = draft.number;
        editingCareer.player.nationality = draft.nationality;
        if (editingCareer.nationalTeam) {
          editingCareer.nationalTeam.country = draft.nationality;
          ensureNationalTeamState(editingCareer);
        }
        editingCareer.player.pos = draft.pos;
        editingCareer.player.roleStyle = draft.roleStyle;
        editingCareer.player.devTrait = draft.devTrait || defaultDevTraitForPos(draft.pos);
        editingCareer.player.foot = draft.foot;
        editingCareer.player.heightCm = draft.heightCm;
        editingCareer.player.appearance = { ...draft.appearance };
        editingCareer.player.ovr = computePlayerOvr(editingCareer.player.attrs, editingCareer.player.pos);
        editingCareer.player.marketValue = calcMarketValue(editingCareer.player.ovr, editingCareer.player.age, editingCareer.player.form);
        savePlayerCareer(editingCareer);
        ui.state.pcDraft = null;
        renderPlayerCareerHub(ui, 'resumen', '¡Perfil del futbolista actualizado!');
      } else {
        const career = createNewPlayerCareer(draft);
        ui.state.pcDraft = null;
        renderPlayerCareerHub(ui, 'resumen', `¡Bienvenido a tu carrera en ${getTeam(career.clubId)?.name}!`);
      }
    },
    back: () => {
      ui.state.pcDraft = null;
      if (editingCareer) renderPlayerCareerHub(ui, 'resumen');
      else ui.main();
    },
  }, () => {
    ui.state.pcDraft = null;
    if (editingCareer) renderPlayerCareerHub(ui, 'resumen');
    else ui.main();
  });

  if (tab === 'tatuajes') {
    bindDrawCanvas({
      canvasId: 'pc-tat-canvas',
      stateObj: tatSt,
      getUrl: () => draft.appearance.customTattoo,
      onSave: (url) => { draft.appearance.customTattoo = url; draft.appearance.tattoo = 'custom'; },
      ui, draft, club,
    });
  } else if (tab === 'rostro') {
    bindDrawCanvas({
      canvasId: 'pc-hair-canvas',
      stateObj: hairSt,
      getUrl: () => draft.appearance.customHair,
      onSave: (url) => { draft.appearance.customHair = url; draft.appearance.hairStyle = 9; },
      ui, draft, club,
    });
  } else if (tab === 'cuerpo') {
    bindDrawCanvas({
      canvasId: 'pc-boot-canvas',
      stateObj: bootSt,
      getUrl: () => draft.appearance.customBoot,
      onSave: (url) => { draft.appearance.customBoot = url; draft.appearance.bootDesign = 'custom'; },
      ui, draft, club,
    });
  }
}

export function renderPlayerCareerHub(ui, tab = 'resumen', notice = '', skipMilestone = false) {
  const g = ui.game;
  const career = loadPlayerCareer();
  if (!career) {
    renderPlayerCreator(ui, null);
    return;
  }
  const nar = ensureNarrativeState(career);
  if (nar.retired && nar.legacy) {
    renderLegacyScreen(ui, career, () => {
      deletePlayerCareer();
      renderPlayerCreator(ui, null);
    }, () => ui.main());
    return;
  }
  if (!skipMilestone) {
    const ms = popPendingMilestone(career);
    if (ms) {
      savePlayerCareer(career);
      playCinematic(ui, career, ms.event, ms.extra, () => renderPlayerCareerHub(ui, tab, notice, false));
      return;
    }
  }
  const p = career.player;
  const club = getTeam(career.clubId) || TEAMS[0];
  const nextFx = getNextFixture(career);
  const callup = nextFx ? getMatchdayStatus(career, nextFx) : null;
  const nextObjective = nextFx ? ensureMatchObjective(nextFx, nextFx.week - 1, career) : null;
  const xpPct = Math.round((p.xp / Math.max(1, p.xpNeed)) * 100);
  const seasonDone = !nextFx;
  const nextIsClassic = nextFx ? isClassicMatch(career.clubId, nextFx.opponentId) : false;

  let bodyHtml = '';

  const region = club.region || 'sa';
  const winInfo = getSeasonWindowInfo(region);
  const canSuggestRetire = p.age >= 36;
  const opHud = ensureOffPitchState(career);
  const offBon = getOffPitchBonuses(career);
  const ctHud = ensureContinentalState(career);
  const ntHud = ensureNationalTeamState(career);
  const loopFlags = (ui.state.loopFlags ||= { offersSeenWeek: -1, preSeenWeek: -1 });
  const nextStop = getNextWeeklyStop(career, loopFlags);
  const st = p.seasonStats || {};
  const cs = p.careerStats || {};
  const contractUrgent = (career.contract?.yearsLeft ?? 1) <= 1;

  if (tab === 'resumen') {
    const eqWatch = p.appearance?.watch && p.appearance.watch !== 'none';
    const eqChain = p.appearance?.chain && p.appearance.chain !== 'none';
    const eqFace = p.appearance?.faceAccessory && p.appearance.faceAccessory !== 'none';
    const repBadge = getReputationBadge(career);
    const nextMonth = nextFx ? (nextFx.month || getFixtureMonth(region, Math.max(0, career.fixtures.indexOf(nextFx)), career.fixtures.length)) : '';
    const matchBall = getMatchBallForFixture(nextFx, nextMonth);
    const earnedAll = [...(nar.trophies || []), ...(nar.awards || [])].map((x) => String(x).toLowerCase());
    const unifiedSchedule = getUnifiedMatchSchedule(career);
    const nextOrdered = getNextOrderedMatch(career);
    const playedLeagueCount = (career.fixtures || []).filter((f) => f.played).length;
    const totalLeagueCount = (career.fixtures || []).length || 40;
    bodyHtml = `
      <div class="pc-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.92), rgba(6,10,18,0.55)), url('${PLAYER_CAREER_ASSETS.lockerBanner}')">
        <div class="pc-banner-left">
          <div class="pc-banner-avatar" title="Ver boutique y joyas" data-act="tab" data-arg="boutique">${renderPlayerAvatarSVG(p, club, { zoom: 'bling' })}</div>
          <img src="${crestURL(club, 96)}" alt="" class="pc-club-logo">
          <div>
            <h2>${esc(p.name)} <span>#${p.number} · ${p.pos}</span></h2>
            <p>${esc(club.name)} (${esc(club.league || '')}) · Temp. ${career.season} · Calendario <b>${winInfo.windowLabel}</b> · Sem. ${career.week}${career.contract.onLoanFrom ? ` · Cedido (${career.contract.loanWeeksLeft} sem)` : ''}</p>
            ${(eqWatch || eqChain || eqFace || p.appearance?.customCarCfg) ? `<div class="pc-eq-badges">${eqWatch ? `<span>⌚ ${esc(p.appearance.customWatchCfg?.label || WATCH_OPTIONS.find((w) => w.id === p.appearance.watch)?.label || 'Reloj')}</span>` : ''}${eqChain ? `<span>📿 ${esc(p.appearance.customChainCfg?.label || CHAIN_OPTIONS.find((c) => c.id === p.appearance.chain)?.label || 'Cadena')}</span>` : ''}${p.appearance?.customCarCfg ? `<span>🏎️ ${esc(p.appearance.customCarCfg.label)}</span>` : ''}${eqFace ? `<span>${p.appearance.faceAccessory === 'sports_glasses' ? '🕶 Gafas' : p.appearance.faceAccessory === 'visor_mask' ? '😷 Máscara' : '✨ Aretes'}</span>` : ''}</div>` : ''}
          </div>
          <div class="pc-rep-badge" style="--rep-col:${repBadge.color}" title="Rango de reputación actual">
            <img src="${esc(repBadge.img)}" alt="${esc(repBadge.label)}" loading="lazy">
            <span>${esc(repBadge.label)}</span>
          </div>
        </div>
        <div class="pc-banner-kpis">
          <div><b>${p.ovr}</b><span>MEDIA</span></div>
          <div><b>$${p.marketValue.toFixed(1)}M</b><span>VALOR</span></div>
          <div><b>$${career.contract.wageK}k</b><span>SALARIO/S</span></div>
          <div><b>NV ${p.level}</b><span>${xpPct}% XP</span></div>
        </div>
      </div>

      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>ESTADO Y PRÓXIMO PARTIDO</h3>
          <div class="pc-status-bars">
            <div class="pc-sbar"><span>MORAL</span><i style="width:${p.morale}%;background:#38bdf8"></i><b>${p.morale}%</b></div>
            <div class="pc-sbar"><span>FORMA FÍSICA</span><i style="width:${p.fitness}%;background:${p.fitness < 40 ? '#ef4444' : '#22c55e'}"></i><b>${p.fitness}%</b></div>
            ${(() => {
              const ls = ensureLoadState(p);
              const load = ls?.weeklyLoad || 0;
              const riskPct = Math.round((ls?.lastInjuryRisk || 0) * 100);
              return `<div class="pc-sbar"><span>CARGA SEMANAL (${ls?.consecutiveMatches || 0} PJ)</span><i style="width:${load}%;background:${load >= 70 ? '#ef4444' : load >= 48 ? '#f59e0b' : '#22c55e'}"></i><b>${load}% · ${riskPct}% riesgo</b></div>`;
            })()}
          </div>
          ${(() => {
            const gb = getCareerGearBonuses(career);
            const chips = [];
            for (const [k, v] of Object.entries(gb.attrBoost || {})) chips.push(`+${v} ${ATTR_LABELS[k] || k}`);
            if (gb.injuryRiskMult < 1) chips.push(`🛡 -${Math.round((1 - gb.injuryRiskMult) * 100)}% lesión`);
            if (gb.fatigueMult < 1) chips.push(`⚡ -${Math.round((1 - gb.fatigueMult) * 100)}% fatiga`);
            if (gb.homeBonus > 0) chips.push(`🏟 +${gb.homeBonus} Local`);
            if (gb.merchWeeklyK > 0) chips.push(`🛍 +$${gb.merchWeeklyK}k/sem`);
            if (gb.sponsorMultPct > 0) chips.push(`🤝 +${gb.sponsorMultPct}% Patroc.`);
            if (gb.activeTier) chips.push(`★ Rango ${gb.activeTier.label}`);
            return chips.length
              ? `<div class="pc-active-bonuses">${chips.map((c) => `<span>${esc(c)}</span>`).join('')}</div>`
              : '';
          })()}
          ${canSuggestRetire ? `
            <div class="pc-injury" style="border-color:rgba(245,158,11,0.55);background:rgba(120,53,15,0.28);color:#fde68a;display:flex;justify-content:space-between;align-items:center;gap:10px">
              <span>🏁 ${p.age >= 38 ? 'Tu leyenda ha llegado a la cima' : 'Recta final de carrera'} (${p.age} años). ¿Anunciar retiro?</span>
              <button class="btn warn" data-act="retirePlayer">VER LEGADO</button>
            </div>
          ` : ''}
          ${contractUrgent ? `
            <div class="pc-injury" style="border-color:rgba(251,191,36,0.55);background:rgba(120,53,15,0.24);color:#fde68a;display:flex;justify-content:space-between;align-items:center;gap:10px">
              <span>${career.contract.yearsLeft === 0 ? '📋 ¡Contrato vencido! Renueva o acepta un nuevo club.' : '⚠ Último año de contrato. Decide tu futuro.'}</span>
              <button class="btn" data-act="tab" data-arg="mercado">MERCADO</button>
            </div>
          ` : ''}
          ${ctHud.pendingTie ? `
            <div class="pc-injury" style="border-color:rgba(129,140,248,0.6);background:rgba(49,46,129,0.28);color:#e0e7ff;display:flex;justify-content:space-between;align-items:center;gap:10px">
              <span>🏆 ${esc(ctHud.cupName)} · ${esc(ctHud.pendingTie.roundName)} vs ${esc(ctHud.pendingTie.opponentShort)}</span>
              <button class="btn go" data-act="playCup">JUGAR</button>
            </div>
          ` : ''}
          ${ntHud.pendingEvent ? `
            <div class="pc-injury" style="border-color:rgba(56,189,248,0.6);background:rgba(12,74,110,0.28);color:#e0f2fe;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <span>🌎 Selección ${esc(ntHud.country)}: ${esc(ntHud.pendingEvent.label)} vs ${esc(ntHud.pendingEvent.opponent)}</span>
              <div style="display:flex;gap:6px">
                <button class="btn go" data-act="playNational">JUGAR ▶</button>
                <button class="btn" data-act="simNational">SIM</button>
              </div>
            </div>
          ` : ''}
          ${ntHud.worldCup?.status === 'draw_ready' ? `
            <div class="pc-injury" style="border-color:rgba(250,204,21,0.7);background:rgba(113,63,18,0.34);color:#fef9c3;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <span>🏆 ¡SORTEO DEL MUNDIAL LISTO! 4 grupos de 4 selecciones (Sudamérica + Europa).</span>
              <button class="btn go" data-act="openWorldCupDraw">🎲 VER SORTEO ▶</button>
            </div>
          ` : ''}
          ${p.injuryWeeks > 0 ? `<div class="pc-injury">🚑 LESIONADO: ${esc(p.injuryName)} (${p.injuryWeeks} sem) · Usa Fisioterapia en Entrenamiento para acelerar tu alta.</div>` : ''}
          ${nextOrdered && nextOrdered.type !== 'league' ? `
            <div class="pc-order-banner is-${esc(nextOrdered.type)}">
              <span><b>SIGUIENTE EN ORDEN · ${esc(nextOrdered.badge)} (S${nextOrdered.week}):</b> ${esc(nextOrdered.title)} vs ${esc(nextOrdered.opponentShort)}</span>
              ${nextOrdered.type === 'cup' && nextOrdered.isPending
                ? `<button class="btn go" data-act="playCup">JUGAR COPA ▶</button>`
                : nextOrdered.type === 'national' && nextOrdered.isPending
                  ? `<button class="btn go" data-act="playNational">JUGAR SELECCIÓN ▶</button>`
                  : ''}
            </div>
          ` : ''}
          ${nextFx ? `
            <div class="pc-next-match">
              <div class="pc-next-match-info">
                <div class="pc-ball-chip" title="Balón oficial del encuentro">
                  <img src="${esc(matchBall.img)}" alt="${esc(matchBall.label)}" loading="lazy">
                  <span>${esc(matchBall.label)}</span>
                </div>
                <div>
                  <strong>${esc(nextFx.label)}${nextIsClassic ? ' · 🔥 CLÁSICO' : ''}${callup ? ` <span class="lg-pill ${callup.code === 'titular' ? 'lg-zone-top_cup' : 'lg-zone-sub_cup'}">${esc(callup.label)}</span>` : ''}</strong>
                  <p>${nextFx.home ? 'LOCAL' : 'VISITA'} vs <b>${esc(nextFx.opponentName)}</b> (${nextFx.opponentOvr})${callup && callup.code === 'suplente' ? ` · Entras al min. ${callup.entryMinute}'` : ''}</p>
                </div>
              </div>
              <div class="pc-next-btns">
                ${p.injuryWeeks <= 0 ? `
                  <button class="btn go" data-act="playMatch">${callup && callup.code === 'suplente' ? `ENTRAR MIN. ${callup.entryMinute}' ▶` : 'JUGAR 3D COMPLETO ▶'}</button>
                  <button class="btn eu-btn" data-act="playMoments">MOMENTOS CLAVE ⚡</button>
                  <button class="btn" data-act="playLiveSim">SIM EN VIVO 📺</button>
                  <button class="btn" data-act="triggerInterview">🎙️ PRENSA</button>
                ` : `
                  <button class="btn warn" data-act="simMatch">AVANZAR SEMANA (LESIÓN)</button>
                `}
              </div>
            </div>
            <div class="pc-match-objective">
              🎯 OBJETIVO DEL DT${nextObjective.contextTag ? ` <span class="lg-pill lg-zone-sub_cup">${esc(nextObjective.contextTag)}</span>` : ''}: <b>${esc(nextObjective.label)}</b> · Recompensa: +${nextObjective.rewardSp} punto de mejora y +${nextObjective.rewardXp} XP
            </div>
          ` : `
            <div class="pc-next-match">
              <div>
                <strong>🏁 ¡Temporada ${career.season} finalizada!</strong>
                <p>${st.apps || 0} PJ · ${st.goals || 0}G · ${st.assists || 0}A (${(st.goals || 0) + (st.assists || 0)} G+A) · ${p.pos === 'GK' ? `${st.cleanSheets || 0} vallas · ${st.saves || 0} ataj. · ` : ''}Media ★${st.avgRating || '-'}</p>
                <p class="pc-muted">Mira la gala de premios reales: Balón de Oro, Bota de Oro y Mejor Arquero.</p>
              </div>
              <div class="pc-next-btns">
                <button class="btn" data-act="previewAwards">🏆 GALA DE PREMIOS</button>
                <button class="btn go" data-act="nextSeason">SIGUIENTE TEMPORADA ▶</button>
              </div>
            </div>
          `}
          <div class="pc-mini-stats">
            <span>PJ <b>${st.apps || 0}</b></span>
            <span>GOLES <b>${st.goals || 0}</b></span>
            <span>ASIST. <b>${st.assists || 0}</b></span>
            <span>PASES <b>${st.passes || 0}</b></span>
            <span>REGATES <b>${st.dribbles || 0}</b></span>
            <span>MEDIA <b>${st.avgRating || '—'}</b></span>
          </div>
          <div class="pc-mini-stats" style="margin-top:6px">
            <span>QUITES <b>${st.tackles || 0}</b></span>
            <span>TIROS <b>${st.shots || 0}</b></span>
            <span>VALLA 0 <b>${st.cleanSheets || 0}</b></span>
            ${p.pos === 'GK' ? `<span>ATAJ. <b>${st.saves || 0}</b></span>` : `<span>G+A <b>${(st.goals || 0) + (st.assists || 0)}</b></span>`}
            <span>🟨 <b>${st.yellowCards || 0}</b></span>
            <span>🟥 <b>${st.redCards || 0}</b></span>
            <span>CARRERA <b>${cs.apps || 0}PJ · ${cs.goals || 0}G</b></span>
          </div>
          <h4>OBJETIVOS DE TEMPORADA</h4>
          <div class="pc-objs">
            ${(career.objectives || []).map((o) => `
              <div class="pc-obj${o.done ? ' done' : ''}">
                <span>${o.done ? '✓' : '○'} ${esc(o.label)}</span>
                <b>${o.isAvg ? o.progress.toFixed(1) : o.progress} / ${o.target}</b>
              </div>
            `).join('')}
          </div>
        </section>

        <section class="pc-card">
          <h3>AGENDA ORDENADA (${playedLeagueCount}/${totalLeagueCount} FECHAS · ${winInfo.windowLabel})</h3>
          <div class="pc-sched-legend">
            <span class="pc-sched-pill is-cup">COPA</span>
            <span class="pc-sched-pill is-national">SELECCIÓN</span>
            <span class="pc-sched-pill is-league">LIGA (${totalLeagueCount})</span>
          </div>
          <div class="pc-cal-list">
            ${unifiedSchedule.map((it) => `
              <div class="pc-cal-row${it.played ? ' played' : ''}${it.isNext ? ' next is-next-match' : ''} is-type-${esc(it.type)}">
                <span class="pc-sched-main">
                  <em class="pc-sched-pill is-${esc(it.type)}">${esc(it.badge)}</em>
                  <span>S${it.week} · ${esc(it.month)} · ${it.home ? 'L' : 'V'} vs <b>${esc(it.opponentShort)}</b></span>
                </span>
                <span class="pc-sched-right">
                  ${it.isNext ? `<b class="pc-next-tag">SIGUIENTE</b>` : ''}
                  ${it.isPending && it.type === 'cup'
                    ? `<button type="button" class="btn go pc-mini-btn" data-act="playCup">JUGAR</button>`
                    : it.isPending && it.type === 'national'
                      ? `<button type="button" class="btn go pc-mini-btn" data-act="playNational">JUGAR</button><button type="button" class="btn pc-mini-btn" data-act="simNational">SIM</button>`
                      : `<b>${esc(it.resultText)}</b>`}
                </span>
              </div>
            `).join('')}
          </div>
          <h4>ÚLTIMAS NOTICIAS</h4>
          <div class="pc-news">${(career.news || []).slice(0, 5).map((n) => `<p><b>S${n.week}:</b> ${esc(n.text)}</p>`).join('')}</div>
          <div class="pc-next-btns" style="margin-top:8px">
            <button class="btn warn" data-act="retirePlayer">🏁 RETIRAR Y VER LEGADO</button>
          </div>
          <h4>VITRINA DE TROFEOS Y BALONES</h4>
          <div class="pc-vis-grid pc-vis-4">
            ${CAREER_TROPHIES.map((tr) => {
              const unlocked = (tr.id === 'golden_ball' && earnedAll.some((x) => x.includes('balón de oro') || x.includes('balon de oro')))
                || (tr.id === 'golden_boot' && earnedAll.some((x) => x.includes('bota de oro') || x.includes('goleador')))
                || (tr.id === 'potm' && earnedAll.some((x) => x.includes('mes')))
                || (tr.id === 'motm' && ((st.motm || 0) > 0 || earnedAll.some((x) => x.includes('partido') || x.includes('mvp'))));
              return `<div class="pc-vis-card is-display${unlocked ? ' is-unlocked' : ' is-locked'}">
                <img src="${esc(tr.img)}" alt="${esc(tr.label)}" class="pc-vis-img is-contain" loading="lazy">
                <b>${esc(tr.label)}</b>
                <small>${unlocked ? 'GANADO' : 'PENDIENTE'}</small>
              </div>`;
            }).join('')}
          </div>
          <div class="pc-vis-grid pc-vis-4" style="margin-top:6px">
            ${Object.values(CAREER_BALLS).map((bl) => `
              <div class="pc-vis-card is-display${matchBall.id === bl.id ? ' on' : ''}">
                <img src="${esc(bl.img)}" alt="${esc(bl.label)}" class="pc-vis-img is-contain" loading="lazy">
                <b>${esc(bl.label)}</b>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
  } else if (tab === 'entrenamiento') {
    const dynDrills = getDynamicDrills(p);
    const devDef = getDevTraitDef(p.devTrait, p.pos);
    const mentors = getAvailableMentors(career);
    const activeMentor = p.mentor || null;
    bodyHtml = `
      <div class="pc-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.92), rgba(6,10,18,0.48)), url('${PLAYER_CAREER_ASSETS.trainingBanner}')">
        <div class="pc-banner-left">
          <div>
            <h2>CENTRO DE ENTRENAMIENTO</h2>
            <p>Drills dinámicos según tu nivel/OVR · Rasgo: <b>${esc(devDef.label)}</b>${activeMentor ? ` · Mentor: <b>${esc(activeMentor.short)}</b>` : ''}${offBon.xpBonusPct ? ` · <b style="color:#86efac">+${offBon.xpBonusPct}% XP BONUS</b>` : ''}</p>
          </div>
        </div>
        <div class="pc-banner-kpis">
          <div><b>${p.skillPoints}</b><span>PTS MEJORA</span></div>
          <div><b>${p.fitness}%</b><span>ENERGÍA</span></div>
          <div><b>NV ${p.level}</b><span>${dynDrills[0]?.tierLabel || 'Básico'}</span></div>
        </div>
      </div>

      ${p.fitness < 45 ? `<div class="pc-injury" style="margin-bottom:8px">⚠ Energía baja (${p.fitness}%). Entrenar fuerte aumenta el riesgo de lesión. Recomendamos <b>Sesión de Fisioterapia</b>.</div>` : ''}

      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>DRILLS DINÁMICOS (${dynDrills.length})</h3>
          <div class="pc-drill-list">
            ${dynDrills.map((d) => `
              <div class="pc-drill-row">
                <img src="${esc(getTrainingGearImg(d.id))}" alt="${esc(d.name)}" class="pc-row-thumb" loading="lazy">
                <div class="pc-row-main">
                  <b>${esc(d.name)}</b> <em>${esc(d.category)}</em>
                  ${d.recommended ? ' <span class="lg-pill lg-zone-top_cup">Ideal para tu rol</span>' : ''}
                  ${d.id !== 'recovery_session' ? ` <small style="color:#93c5fd;font-size:10px">${esc(d.tierBadge)}</small>` : ''}
                  <p>${esc(d.variantDesc || d.desc)}</p>
                </div>
                <button class="btn${d.id === 'recovery_session' ? '' : ' go'}" data-act="startDrill" data-arg="${d.id}">${d.id === 'recovery_session' ? 'DESCANSAR' : 'JUGAR DRILL'}</button>
              </div>
            `).join('')}
          </div>
          <h4 style="margin-top:12px">EQUIPAMIENTO DEL CENTRO DE ENTRENAMIENTO</h4>
          <div class="pc-equip-strip">
            ${CAREER_TRAINING_EQUIPMENT_LIST.map((eq) => `
              <div class="pc-equip-tile">
                <img src="${esc(eq.img)}" alt="${esc(eq.label)}" loading="lazy">
                <span>${esc(eq.label)}</span>
              </div>
            `).join('')}
          </div>
          ${(() => {
            const { gear } = ensureCareerGearState(career);
            const bal = opHud.balanceK ?? 0;
            const renderGearList = (items, title, badge) => `
              <h4 style="margin-top:12px">${title} <small style="color:#86efac;font-weight:700">(SALDO $${bal.toFixed(1)}k)</small></h4>
              <div class="pc-gear-grid">
                ${items.map((it) => {
                  const owned = gear.owned.includes(it.id);
                  const equipped = gear.equipped[it.slot] === it.id;
                  const canAfford = bal >= it.costK;
                  return `
                    <div class="pc-gear-card${equipped ? ' is-eq' : owned ? ' is-owned' : ''}">
                      <img src="${esc(it.img)}" alt="${esc(it.name)}" loading="lazy">
                      <div class="pc-gear-info">
                        <b>${esc(it.name)}</b>
                        <small>${esc(it.desc)}</small>
                      </div>
                      <button type="button" class="btn ${equipped ? 'go' : owned ? '' : canAfford ? 'go' : ''}" data-act="toggleGear" data-arg="${esc(it.id)}" ${!owned && !canAfford ? 'disabled' : ''}>
                        ${equipped ? 'EQUIPADO ✓' : owned ? 'EQUIPAR' : `$${it.costK}k`}
                      </button>
                    </div>
                  `;
                }).join('')}
              </div>`;
            return renderGearList(GK_SPECIALTY_ITEMS, 'ESPECIALIDAD DE PORTERO Y PROTECCIÓN (BONOS REALES)')
              + renderGearList(WALKOUT_GEAR_ITEMS, 'ROPA PRE-PARTIDO Y PRESENTACIÓN (ENERGÍA Y MORAL)');
          })()}
        </section>

        <section class="pc-card">
          <h3>ATRIBUTOS (${p.skillPoints} PTS DISPONIBLES)</h3>
          <p class="pc-muted" style="font-size:11px;margin:0 0 8px">Rasgo <b>${esc(devDef.label)}</b>: ${esc(devDef.desc)}</p>
          <div class="pc-attrs">
            ${ATTR_KEYS.map((k) => {
              const progPct = Math.round(Math.min(0.99, Number(p.attrProgress?.[k]) || 0) * 100);
              const boosted = !!devDef.boostAttrs?.[k];
              return `
              <div class="pc-attr-row">
                <span${boosted ? ' style="color:#7dd3fc"' : ''}>${esc(ATTR_LABELS[k])}${boosted ? ' ▲' : ''}</span>
                <div class="pc-attr-bar" title="Progreso orgánico: ${progPct}%"><i style="width:${p.attrs[k]}%"></i></div>
                <b>${p.attrs[k]}</b>
                <button type="button" class="pc-plus" data-act="upAttr" data-arg="${k}" ${p.skillPoints <= 0 || p.attrs[k] >= 99 ? 'disabled' : ''}>+</button>
              </div>`;
            }).join('')}
          </div>
          <h4 style="margin-top:14px">ACADEMIA / MENTORÍA DE VETERANOS</h4>
          ${activeMentor ? `
            <div class="pc-next-match" style="margin-bottom:8px">
              <div>
                <strong>🤝 ${esc(activeMentor.name)} (${esc(activeMentor.pos)} · ${activeMentor.age} años)</strong>
                <p style="font-size:11px;margin:2px 0 0">${esc(activeMentor.summary)}</p>
              </div>
              <button type="button" class="btn warn" data-act="clearMentor">QUITAR</button>
            </div>
          ` : `<p class="pc-muted" style="font-size:11px;margin:0 0 6px">Elige un compañero veterano para acelerar una categoría a cambio de un ligero ajuste en otra.</p>`}
          <div class="pc-cal-list" style="max-height:190px">
            ${mentors.map((m) => `
              <div class="pc-cal-row${activeMentor?.playerId === m.playerId ? ' next' : ''}">
                <span style="font-size:11px"><b>${esc(m.short)}</b> (${esc(m.pos)} · ${m.age}a · OVR ${m.ovr})<br><small style="color:#94a3b8">${esc(m.summary)}</small></span>
                <button type="button" class="btn${activeMentor?.playerId === m.playerId ? '' : ' go'}" style="padding:4px 8px;font-size:11px" data-act="assignMentor" data-arg="${esc(m.playerId)}" ${activeMentor?.playerId === m.playerId ? 'disabled' : ''}>${activeMentor?.playerId === m.playerId ? 'ACTIVO' : 'ELEGIR'}</button>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
  } else if (tab === 'mercado') {
    const statusMap = { happy: 'Comprometido con el club', transfer_listed: 'Transferible (solicitado)', loan_listed: 'Disponible para cesión' };
    const winStatus = getTransferWindowStatus(career);
    const infPct = Math.round((getMarketInflationMult(career.season || 1) - 1) * 100);
    const cmpOffers = compareOffers(career);
    const rels = Object.entries(career.clubRelations || {})
      .filter(([, r]) => r && (r.cooldownWeek > career.week || r.rep <= -10))
      .slice(0, 4);
    bodyHtml = `
      <div class="pc-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.92), rgba(6,10,18,0.45)), url('${PLAYER_CAREER_ASSETS.transferBanner}')">
        <div class="pc-banner-left">
          <div>
            <h2>MERCADO Y CONTRATO</h2>
            <p>${esc(club.name)} · Estado: <b>${esc(statusMap[career.transferStatus] || 'Normal')}</b> · <span class="lg-pill ${winStatus.isOpen ? 'lg-zone-top_cup' : 'lg-zone-relegation'}">${esc(winStatus.windowLabel)}</span></p>
          </div>
        </div>
        <div class="pc-banner-kpis">
          <div><b>$${p.marketValue.toFixed(1)}M</b><span>VALOR</span></div>
          <div><b>$${career.contract.wageK}k</b><span>SALARIO/S</span></div>
          <div><b>+${infPct}%</b><span>INFLACIÓN T${career.season}</span></div>
          <div><b>${career.contract.yearsLeft} AÑO(S)</b><span>CONTRATO</span></div>
        </div>
      </div>

      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>GESTIÓN DE CARRERA</h3>
          <div class="pc-contract-box">
            <p><b>Club actual:</b> ${esc(club.name)}</p>
            <p><b>Rol en plantilla:</b> ${esc(career.contract.role)}</p>
            <p><b>Cláusula de rescisión:</b> $${career.contract.releaseClause}M</p>
            ${career.contract.onLoanFrom ? `<p><b>Club propietario:</b> ${esc(getTeam(career.contract.onLoanFrom)?.name || '')} (${career.contract.loanWeeksLeft} sem)${career.contract.loanClause === 'buy_option' ? ` · <b>Opción compra $${career.contract.buyOptionM}M</b>` : career.contract.loanClause === 'buy_obligation' ? ` · <b>Obligación compra $${career.contract.buyOptionM}M</b>` : ' · Simple'}</p>` : ''}
          </div>
          ${career.contract.loanBuyPending ? `
            <div class="pc-injury" style="border-color:rgba(34,197,94,0.6);background:rgba(20,83,45,0.3);color:#dcfce7;margin-bottom:8px">
              <b>🎉 Opción de compra disponible ($${career.contract.buyOptionM}M)</b>
              <div class="pc-next-btns" style="margin-top:6px">
                <button class="btn go" data-act="loanBuyAccept">FICHAR DEFINITIVO</button>
                <button class="btn" data-act="loanBuyDecline">VOLVER AL CLUB</button>
              </div>
            </div>
          ` : ''}
          <div class="pc-action-stack">
            <button class="btn go" data-act="reqLoan">SOLICITAR CESIÓN / PRÉSTAMO</button>
            <button class="btn warn" data-act="reqTransfer">SOLICITAR TRASPASO</button>
            <button class="btn eu-btn" data-act="reqEurope" ${winStatus.isOpen ? '' : 'title="Ventana europea cerrada"'}>${winStatus.isOpen ? '⭐ EXPLORAR 5 LIGAS EUROPEAS' : '🔒 EUROPA (VENTANA CERRADA)'}</button>
            <button class="btn" data-act="renewContract">RENOVAR CONTRATO (+12%)</button>
            ${career.transferStatus !== 'happy' ? `<button class="btn" data-act="cancelReq">RETIRAR SOLICITUD</button>` : ''}
          </div>
          ${rels.length ? `
            <h4>RELACIONES / VETOS</h4>
            <div class="pc-cal-list" style="max-height:110px">
              ${rels.map(([cid, r]) => `<div class="pc-cal-row"><span>${esc(getTeam(cid)?.short || cid)} · Rel. <b>${r.rep}</b></span><b>${r.cooldownWeek > career.week ? `Veto hasta S${r.cooldownWeek}` : 'Frío'}</b></div>`).join('')}
            </div>
          ` : ''}
          <h4>GUARDADO LOCAL (JSON)</h4>
          <div class="pc-next-btns">
            <button class="btn" data-act="exportJson">EXPORTAR JSON</button>
            <button class="btn" data-act="importJson">IMPORTAR JSON</button>
            <button class="btn" data-act="resetCareer">NUEVA CARRERA</button>
          </div>
        </section>

        <section class="pc-card">
          <h3>OFERTAS ACTIVAS (${career.offers.length})</h3>
          ${cmpOffers.length >= 2 ? `
            <div class="pc-contract-box" style="margin-bottom:8px;padding:8px">
              <strong style="font-size:11px;color:#93c5fd">⚖ COMPARADOR CARA A CARA</strong>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:6px;margin-top:6px">
                ${cmpOffers.slice(0, 3).map((co) => `
                  <div style="background:rgba(15,23,42,0.7);border:1px solid rgba(148,163,184,0.2);border-radius:8px;padding:6px;font-size:10px">
                    <b>${esc(co.clubName)}</b>${co.isTopClub ? ' 🏆' : ''}<br>
                    OVR ${co.clubOvr} · Afinidad ${co.fitScore || 75}%<br>
                    <b style="color:${co.isTopWage ? '#86efac' : '#e2e8f0'}">$${co.wageK}k/s</b> · ${co.years}a<br>
                    Cláusula est. $${co.estClauseM}M
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
          ${career.offers.length ? career.offers.map((o) => {
            const loanTag = o.type === 'loan'
              ? (o.loanClause === 'buy_obligation' ? ` · Oblig. $${o.buyOptionM}M` : o.loanClause === 'buy_option' ? ` · Opción $${o.buyOptionM}M` : ' · Simple')
              : '';
            return `
            <div class="pc-offer-card${o.isEliteEurope ? ' eu-elite' : ''}">
              <div>
                <strong>${esc(o.clubName)} <em>${o.type === 'loan' ? `CESIÓN ${o.loanWeeks || 14}s` : 'TRASPASO'}</em>${o.isEliteEurope ? ` <b class="eco-badge eu">⭐ ÉLITE EUROPA</b>` : ''}</strong>
                <p>${esc(o.country)}${o.league ? ` · ${esc(o.league)}` : ''} · Media ${o.clubOvr} · Afinidad ${o.fitScore || 75}% · ${esc(o.role)}</p>
                <p>Salario: <b>$${o.wageK}k/sem</b> · ${o.years} año(s)${o.feeM ? ` · Fee $${o.feeM}M` : ''}${esc(loanTag)}</p>
              </div>
              <div class="pc-offer-btns">
                <button class="btn go" data-act="acceptOffer" data-arg="${o.id}">ACEPTAR</button>
                <button class="btn" data-act="counterOffer" data-arg="${o.id}">PEDIR +15%</button>
                <button class="btn" data-act="rejectOffer" data-arg="${o.id}">RECHAZAR</button>
              </div>
            </div>`;
          }).join('') : `<p class="pc-muted">Aún no hay ofertas formales. Solicita una cesión, traspaso o explora las 5 grandes ligas europeas en ventana abierta.</p>`}
          ${(career.passedOffers || []).length ? `
            <h4>OFERTAS DESCARTADAS RECIENTES</h4>
            <div class="pc-cal-list" style="max-height:95px">
              ${career.passedOffers.map((po) => `<div class="pc-cal-row"><span>${esc(po.clubName)} (${esc(po.league || '')})</span><b>$${po.wageK}k/s · OVR ${po.clubOvr}</b></div>`).join('')}
            </div>
          ` : ''}
          <h4>HISTORIAL DE TRASPASOS</h4>
          <div class="pc-cal-list">
            ${(career.transferHistory || []).length ? career.transferHistory.map((tr) => `
              <div class="pc-cal-row">
                <span>T${tr.season}·S${tr.week} · ${tr.type === 'loan' ? 'Cesión' : 'Traspaso'}: <b>${esc(tr.fromClub)} → ${esc(tr.toClub)}</b></span>
                <b>${tr.feeM ? `$${tr.feeM}M` : `$${tr.wageK}k/s`}</b>
              </div>
            `).join('') : `<p class="pc-muted">Aún no has cambiado de club en tu carrera.</p>`}
          </div>
          ${(() => {
            const { gear } = ensureCareerGearState(career);
            const gb = getCareerGearBonuses(career);
            const claimed = gear.claimedMilestones;
            return `
              <h4 style="margin-top:12px">HITOS DE PATROCINIO Y CONTRATO (${claimed.length}/${CONTRACT_MILESTONES.length})</h4>
              <div class="pc-tier-strip">
                ${SPONSOR_TIER_BADGES.map((b) => {
                  const active = claimed.length >= b.minClaims;
                  return `<div class="pc-tier-pill${active ? ' on' : ''}" style="--tier-col:${b.color}">
                    <img src="${esc(b.img)}" alt="${esc(b.label)}" loading="lazy">
                    <b>${esc(b.label)}</b>
                    <small>+${b.bonusPct}% patroc. (${b.minClaims}+ hitos)</small>
                  </div>`;
                }).join('')}
              </div>
              ${gb.sponsorMultPct > 0 ? `<p class="pc-muted" style="font-size:11px;margin:4px 0 6px;color:#86efac">Multiplicador activo de patrocinios: <b>+${gb.sponsorMultPct}% semanal</b></p>` : ''}
              <div class="pc-gear-grid">
                ${CONTRACT_MILESTONES.map((ms) => {
                  const isDone = claimed.includes(ms.id);
                  const canClaim = !isDone && ms.check(career);
                  return `
                    <div class="pc-gear-card${isDone ? ' is-eq' : canClaim ? ' is-claim' : ''}">
                      <img src="${esc(ms.img)}" alt="${esc(ms.title)}" loading="lazy">
                      <div class="pc-gear-info">
                        <b>${esc(ms.title)}</b>
                        <small>${esc(ms.reqLabel)} · ${esc(ms.rewardLabel)}</small>
                      </div>
                      ${isDone
                        ? `<b class="eco-badge ok">RECLAMADO</b>`
                        : `<button type="button" class="btn${canClaim ? ' go' : ''}" data-act="claimMilestone" data-arg="${esc(ms.id)}" ${canClaim ? '' : 'disabled'}>${canClaim ? 'RECLAMAR' : 'BLOQUEADO'}</button>`}
                    </div>
                  `;
                }).join('')}
              </div>
            `;
          })()}
        </section>
      </div>
    `;
  } else if (tab === 'historia') {
    const riv = nar.rival;
    const repBadge = getReputationBadge(career);
    bodyHtml = `
      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>MEDIDORES DE CARRERA Y REPUTACIÓN</h3>
          <div class="pc-rep-strip">
            ${Object.values(CAREER_REPUTATION_BADGES).map((rb) => `
              <div class="pc-rep-tier${repBadge.id === rb.id ? ' on' : ''}" style="--rep-col:${rb.color}">
                <img src="${esc(rb.img)}" alt="${esc(rb.label)}" loading="lazy">
                <span>${esc(rb.label)}</span>
              </div>
            `).join('')}
          </div>
          <div class="pc-status-bars">
            ${NARRATIVE_METERS.map((m) => `
              <div class="pc-sbar">
                <span>${esc(m.label)}</span>
                <i style="width:${nar.meters[m.key] ?? 50}%;background:${m.color}"></i>
                <b>${nar.meters[m.key] ?? 50}%</b>
              </div>
            `).join('')}
            <div class="pc-sbar">
              <span>Vestuario / Liderazgo${nar.isCaptain ? ' ©' : ''}</span>
              <i style="width:${nar.lockerRoom ?? 68}%;background:${(nar.lockerRoom ?? 68) < 48 ? '#ef4444' : nar.isCaptain ? '#facc15' : '#10b981'}"></i>
              <b>${nar.lockerRoom ?? 68}%${nar.isCaptain ? ' CAPITÁN' : ''}</b>
            </div>
          </div>
          ${nar.lockerConflict ? `
            <div class="pc-injury" style="border-color:rgba(245,158,11,0.65);background:rgba(120,53,15,0.28);color:#fef3c7;margin-top:8px">
              <b>⚠ ${esc(nar.lockerConflict.title)}</b>
              <p style="font-size:11px;margin:4px 0">${esc(nar.lockerConflict.desc)}</p>
              <div class="pc-next-btns">
                <button class="btn go" data-act="resolveConflict" data-arg="mediate">MEDIAR</button>
                <button class="btn" data-act="resolveConflict" data-arg="back_veteran">APOYAR DT</button>
                <button class="btn" data-act="resolveConflict" data-arg="team_meeting">REUNIÓN GRUPAL</button>
              </div>
            </div>
          ` : ''}
          ${Object.keys(nar.storyFlags || {}).length ? `<p class="pc-muted" style="font-size:11px;margin:6px 0 0">Ramas activas: ${Object.keys(nar.storyFlags).map((f) => esc(f.replaceAll('_', ' '))).join(' · ')}${(nar.dynamicClassics || []).length ? ` · 🔥 ${nar.dynamicClassics.length} clásico(s) dinámico(s)` : ''}</p>` : ''}
          <h4>🔥 RIVALIDAD ACTIVA</h4>
          <div class="pc-next-match">
            <div class="pc-next-match-info">
              <img src="${esc(CAREER_MEDIA_ITEMS[0].img)}" alt="Rueda de Prensa" class="pc-row-thumb" loading="lazy">
              <div>
                <strong>${esc(riv.name)} (${esc(riv.clubName)})</strong>
                <p>Intensidad: <b>${riv.intensity}%</b> · Duelos: <b>${riv.duelsWon}G - ${riv.duelsLost}P</b></p>
              </div>
            </div>
            <div class="pc-next-btns">
              <button class="btn go" data-act="triggerInterview">RUEDA DE PRENSA ▶</button>
              <button class="btn" data-act="triggerRivalry">CAREO CON RIVAL</button>
            </div>
          </div>
          <h4>OBJETIVOS DE RIVALIDAD Y EXTRA</h4>
          <div class="pc-objs">
            ${nar.bonusObjectives.length ? nar.bonusObjectives.map((bo) => `
              <div class="pc-obj${bo.done ? ' done' : ''}">
                <span>${bo.done ? '✓' : '🎯'} ${esc(bo.label)}</span>
                <b>+${bo.rewardSp} PTS</b>
              </div>
            `).join('') : `<p class="pc-muted">Responde con carácter en clásicos o duelos directos para desbloquear objetivos extra.</p>`}
          </div>
          <h4>RIVALIDADES PERSONALES (H2H)</h4>
          <div class="pc-cal-list" style="max-height:170px">
            ${(() => {
              const rList = getRivalriesList(career).slice(0, 6);
              return rList.length ? rList.map((r) => `
                <div class="pc-cal-row">
                  <span style="font-size:11px"><b>${esc(r.short)}</b> (${esc(r.clubShort)}${r.isClassic ? ' · Clásico' : ''})<br><small style="color:#94a3b8">${r.meetings} PJ · ${r.wins}G-${r.draws}E-${r.losses}P · ${r.goals}G</small></span>
                  <b style="color:${r.intensity >= 65 ? '#f97316' : '#93c5fd'}">${r.intensity}%</b>
                </div>
              `).join('') : `<p class="pc-muted">Juega partidos para construir tu historial personal frente a otros cracks.</p>`;
            })()}
          </div>
        </section>
        <section class="pc-card">
          <h3>DIARIO, PREMIOS Y LEGADO</h3>
          <div class="pc-mini-stats">
            <span>RACHA V <b>${nar.winStreak || 0}</b></span>
            <span>TROFEOS <b>${nar.trophies.length}</b></span>
            <span>PREMIOS <b>${nar.awards.length}</b></span>
          </div>
          <div class="pc-cal-list">
            ${nar.journal.length ? nar.journal.map((j) => `
              <div class="pc-cal-row">
                <span>T${j.season}·S${j.week} · <b>${esc(j.title)}</b></span>
                <b>${esc(j.tone)}</b>
              </div>
            `).join('') : `<p class="pc-muted">Aún no hay entrevistas ni eventos registrados.</p>`}
          </div>
          <h4>TROFEOS Y PREMIOS</h4>
          <div class="pc-cal-list">
            ${[...nar.trophies.map((t) => ({ txt: t })), ...nar.awards.map((a) => ({ txt: a }))].length
              ? [...nar.trophies.map((t) => ({ txt: t })), ...nar.awards.map((a) => ({ txt: a }))].map((x) => `
                <div class="pc-cal-row pc-trophy-row">
                  <img src="${esc(getTrophyImg(x.txt))}" alt="${esc(x.txt)}" class="pc-mini-trophy" loading="lazy">
                  <span>${esc(x.txt)}</span>
                  <b>OFICIAL</b>
                </div>
              `).join('')
              : `<p class="pc-muted">Gana ligas, copas continentales o premios individuales para llenar tu vitrina.</p>`}
          </div>
          <div class="pc-vis-grid pc-vis-4" style="margin-top:8px">
            ${CAREER_TROPHIES.map((tr) => `
              <div class="pc-vis-card is-display">
                <img src="${esc(tr.img)}" alt="${esc(tr.label)}" class="pc-vis-img is-contain" loading="lazy">
                <b>${esc(tr.label)}</b>
              </div>
            `).join('')}
          </div>
          <h4>CIERRE DE CARRERA</h4>
          <div class="pc-next-btns">
            <button class="btn warn" data-act="retirePlayer">RETIRAR JUGADOR Y VER LEGADO</button>
          </div>
        </section>
      </div>
    `;
  } else if (tab === 'vida') {
    const op = ensureOffPitchState(career);
    const bon = getOffPitchBonuses(career);
    const fame = nar.meters?.fame ?? 0;
    bodyHtml = `
      <div class="pc-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.92), rgba(6,10,18,0.55)), url('${PLAYER_CAREER_ASSETS.lockerBanner}')">
        <div class="pc-banner-left">
          <div>
            <h2>VIDA FUERA DE CANCHA Y AGENTE</h2>
            <p>Invierte tu salario en recuperación, imagen, patrocinadores y negociación de contrato.</p>
          </div>
        </div>
        <div class="pc-banner-kpis">
          <div><b>$${op.balanceK.toFixed(1)}k</b><span>SALDO</span></div>
          <div><b>${fame}%</b><span>FAMA</span></div>
          <div><b>+${bon.fitnessPerWeek}</b><span>ENERGÍA/S</span></div>
          <div><b>+${bon.xpBonusPct}%</b><span>XP BONUS</span></div>
        </div>
      </div>
      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>JOYAS Y ACCESORIOS EQUIPADOS</h3>
          <div class="pc-bling-panel">
            <div class="pc-bling-stage">${renderPlayerAvatarSVG(p, club, { zoom: 'bling' })}</div>
            <div class="pc-bling-controls">
              <div><span class="pc-sub">RELOJ (MUÑECA IZQ.)</span>${optionChips(WATCH_OPTIONS, p.appearance?.watch || 'none', 'equipWatch')}</div>
              <div>
                <span class="pc-sub">CADENAS EN EL CUELLO (APILABLES)</span>
                <div class="pc-chips">${CHAIN_OPTIONS.map((ch) => {
                  const curC = Array.isArray(p.appearance?.chains) ? p.appearance.chains : (p.appearance?.chain && p.appearance.chain !== 'none' ? [p.appearance.chain] : []);
                  const on = ch.id === 'none' ? curC.length === 0 && !(p.appearance?.customChains?.length) : curC.includes(ch.id);
                  return `<button type="button" class="pc-chip${on ? ' on' : ''}" data-act="equipChain" data-arg="${ch.id}">${esc(ch.label)}</button>`;
                }).join('')}</div>
              </div>
              <div>
                <span class="pc-sub">ANILLOS EN MANOS (5 DEDOS)</span>
                <div class="pc-chips">${RING_OPTIONS.map((rg) => {
                  const curR = Array.isArray(p.appearance?.rings) ? p.appearance.rings : [];
                  const on = rg.id === 'none' ? curR.length === 0 && !(p.appearance?.customRings?.length) : curR.includes(rg.id);
                  return `<button type="button" class="pc-chip${on ? ' on' : ''}" data-act="equipRing" data-arg="${rg.id}">${esc(rg.label)}</button>`;
                }).join('')}</div>
              </div>
              <button type="button" class="btn go" data-act="openBoutique">💎 BOUTIQUE (RELOJES, ANILLOS, AUTOS Y CADENAS)</button>
              <p class="pc-muted" style="font-size:11px;margin:0">Todo lo que compres y equipes aparece en el avatar, cinemáticas, llegada en bus/auto y partidos 3D.</p>
            </div>
          </div>
          <h4>🎬 GALERÍA DE CINEMÁTICAS (${SPECIAL_CINEMATICS.length})</h4>
          <div class="vcine-gallery">
            ${SPECIAL_CINEMATICS.map((c) => `
              <button type="button" class="vcine-gal-card" data-act="playCinema" data-arg="${c.id}">
                <span class="vcine-gal-ico">${c.ico}</span>
                <strong>${esc(c.title)}</strong>
                <small>${esc(c.tag)}</small>
              </button>
            `).join('')}
          </div>
          <h4>ESTILO DE VIDA Y MEJORAS</h4>
          <div class="pc-cal-list lf-list">
            ${LIFESTYLE_ITEMS.map((it) => {
              const owned = op.ownedLifestyle.includes(it.id);
              const afford = op.balanceK >= it.costK;
              return `
                <div class="lf-row${owned ? ' owned' : ''}">
                  <img src="${esc(getLifestyleImg(it.id))}" alt="${esc(it.name)}" class="pc-row-thumb" loading="lazy">
                  <div class="pc-row-main">
                    <strong>${esc(it.name)} <span>${esc(it.category)}</span></strong>
                    <p>${esc(it.desc)}</p>
                  </div>
                  ${owned
                    ? `<div class="lf-actions">${it.id === 'sport_car' ? `<button class="btn go" data-act="watchCarArrival">VER LLEGADA 🚗</button>` : ''}<b class="eco-badge ok">ACTIVO</b></div>`
                    : `<button class="btn${afford ? ' go' : ''}" data-act="buyLifestyle" data-arg="${it.id}" ${afford ? '' : 'disabled'}>$${it.costK}k</button>`}
                </div>
              `;
            }).join('')}
          </div>
          <h4>PRENSA, VIAJES Y CONCENTRACIÓN</h4>
          <div class="pc-equip-strip">
            ${CAREER_MEDIA_ITEMS.map((md) => `
              <div class="pc-equip-tile">
                <img src="${esc(md.img)}" alt="${esc(md.label)}" loading="lazy">
                <span>${esc(md.label)}</span>
              </div>
            `).join('')}
            ${CAREER_CASUAL_WEAR.map((cw) => `
              <div class="pc-equip-tile">
                <img src="${esc(cw.img)}" alt="${esc(cw.label)}" loading="lazy">
                <span>${esc(cw.label)}</span>
              </div>
            `).join('')}
          </div>
        </section>
        <section class="pc-card">
          <h3>PATROCINADORES (FAMA ${fame}%)</h3>
          <div class="pc-cal-list lf-list">
            ${SPONSOR_DEALS.map((d) => {
              const active = op.activeSponsors.includes(d.id);
              const locked = fame < d.minFame;
              return `
                <div class="lf-row${active ? ' owned' : ''}">
                  <img src="${esc(getLifestyleImg(d.id))}" alt="${esc(d.brand)}" class="pc-row-thumb" loading="lazy">
                  <div class="pc-row-main">
                    <strong>${esc(d.brand)} <span>+$${d.weeklyK}k/sem</span></strong>
                    <p>${esc(d.desc)} · Req. Fama ${d.minFame}%</p>
                  </div>
                  ${active
                    ? `<b class="eco-badge ok">FIRMADO</b>`
                    : `<button class="btn${!locked ? ' go' : ''}" data-act="signSponsor" data-arg="${d.id}" ${locked ? 'disabled' : ''}>${locked ? `FAMA ${d.minFame}` : 'FIRMAR'}</button>`}
                </div>
              `;
            }).join('')}
          </div>
          <h4>GESTIÓN DE AGENTE · BONO POR GOL $${op.goalBonusK}k</h4>
          <div class="pc-chips">
            ${AGENT_TIERS.map((t) => `
              <button class="pc-chip${op.agentTier === t.id ? ' on' : ''}" data-act="setAgent" data-arg="${t.id}" ${op.agentTier === t.id ? 'disabled' : ''}>
                ${esc(t.name)}${t.hireCostK ? ` ($${t.hireCostK}k)` : ''}
              </button>
            `).join('')}
          </div>
          <div class="pc-next-btns">
            <button class="btn" data-act="negGoalBonus">NEGOCIAR BONO POR GOL</button>
          </div>
          ${(() => {
            const { gear, fanShop } = ensureCareerGearState(career);
            const bal = op.balanceK ?? 0;
            const totalMerch = fanShop.totalMerchK || 0;
            const gb = getCareerGearBonuses(career);
            return `
              <h4 style="margin-top:12px">PRENSA Y GALA (EFECTO EN ENTREVISTAS Y CONTRATOS)</h4>
              <div class="pc-gear-grid">
                ${PRESS_GALA_ITEMS.map((it) => {
                  const owned = gear.owned.includes(it.id);
                  const equipped = gear.equipped[it.slot] === it.id;
                  const canAfford = bal >= it.costK;
                  return `
                    <div class="pc-gear-card${equipped ? ' is-eq' : owned ? ' is-owned' : ''}">
                      <img src="${esc(it.img)}" alt="${esc(it.name)}" loading="lazy">
                      <div class="pc-gear-info">
                        <b>${esc(it.name)}</b>
                        <small>${esc(it.desc)}</small>
                      </div>
                      <button type="button" class="btn ${equipped ? 'go' : ''}" data-act="toggleGearVida" data-arg="${esc(it.id)}" ${!owned && !canAfford ? 'disabled' : ''}>
                        ${equipped ? 'PUESTO ✓' : owned ? 'USAR' : `$${it.costK}k`}
                      </button>
                    </div>
                  `;
                }).join('')}
              </div>
              <h4 style="margin-top:12px">AFICIÓN Y ESTADIO · +$${gb.merchWeeklyK}k/SEM (TOTAL $${totalMerch.toFixed(1)}k)</h4>
              <div class="pc-gear-grid">
                ${FAN_CUSTOMIZATION_ITEMS.map((fi) => {
                  const owned = fanShop.owned.includes(fi.id);
                  const canAfford = bal >= fi.costK;
                  return `
                    <div class="pc-gear-card${owned ? ' is-eq' : ''}">
                      <img src="${esc(fi.img)}" alt="${esc(fi.name)}" loading="lazy">
                      <div class="pc-gear-info">
                        <b>${esc(fi.name)}</b>
                        <small>${esc(fi.desc)}</small>
                      </div>
                      ${owned
                        ? `<b class="eco-badge ok">ACTIVO</b>`
                        : `<button type="button" class="btn${canAfford ? ' go' : ''}" data-act="buyFanItem" data-arg="${esc(fi.id)}" ${canAfford ? '' : 'disabled'}>$${fi.costK}k</button>`}
                    </div>
                  `;
                }).join('')}
              </div>
              <h4 style="margin-top:12px">TATUAJES PRO (PRESENCIA, FAMA Y AVATAR)</h4>
              <div class="pc-vis-grid pc-vis-5">
                ${PRO_TATTOO_ITEMS.map((pt) => {
                  const applied = gear.appliedTattoos.includes(pt.id);
                  return `<button type="button" class="pc-vis-card${applied ? ' on' : ''}" data-act="applyProTatHub" data-arg="${esc(pt.id)}" title="${esc(pt.desc)}">
                    <img src="${esc(pt.img)}" alt="${esc(pt.name)}" class="pc-vis-img is-cover" loading="lazy">
                    <b>${esc(pt.name)}</b>
                    <small>${applied ? 'APLICADO ✓' : `+${pt.fameBonus} FAMA`}</small>
                  </button>`;
                }).join('')}
              </div>
            `;
          })()}
        </section>
      </div>
    `;
  } else if (tab === 'habilidades') {
    const st = ensureSkillTreeState(career);
    const roles = ROLE_STYLE_MAP[p.pos] || ROLE_STYLE_MAP.CAM;
    const devDef = getDevTraitDef(p.devTrait, p.pos);
    bodyHtml = `
      <div class="pc-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.92), rgba(6,10,18,0.48)), url('${PLAYER_CAREER_ASSETS.trainingBanner}')">
        <div class="pc-banner-left">
          <img src="${esc(getTraitBadgeImg(p.devTrait))}" alt="${esc(devDef.label)}" class="pc-trait-hero" loading="lazy">
          <div>
            <h2>ÁRBOL DE HABILIDADES Y ARQUETIPOS</h2>
            <p>Desbloquea rasgos únicos con tus puntos de mejora · Rol: <b>${esc(p.roleStyle || roles[0])}</b> · Rasgo: <b>${esc(devDef.label)}</b></p>
          </div>
        </div>
        <div class="pc-banner-kpis">
          <div><b>${p.skillPoints}</b><span>PTS MEJORA</span></div>
          <div><b>${st.traits.length}</b><span>RASGOS</span></div>
          <div><b>${p.ovr}</b><span>MEDIA</span></div>
        </div>
      </div>
      <section class="pc-card">
        <h3>RASGOS ACTIVOS Y ROL TÁCTICO (${p.pos})</h3>
        <div class="pc-chips">
          ${roles.map((r) => `<button class="pc-chip${p.roleStyle === r ? ' on' : ''}" data-act="setRole" data-arg="${esc(r)}">${esc(r)}</button>`).join('')}
        </div>
        <div class="pc-chips eco-traits">
          ${st.traits.length
            ? st.traits.map((tr) => `<span class="eco-badge ok">★ ${esc(tr)}</span>`).join('')
            : `<p class="pc-muted">Aún no desbloqueas rasgos especiales. Elige un nodo abajo.</p>`}
        </div>
        <div class="pc-trait-showcase">
          ${[
            { k: 'finalizador_nato', lbl: 'Tiro Potente' },
            { k: 'velocista', lbl: 'Velocista' },
            { k: 'tirador_faltas', lbl: 'Balón Parado' },
            { k: 'regateador', lbl: 'Regate' },
            { k: 'motor_mediocampo', lbl: 'Resistencia' },
            { k: 'acrobatico', lbl: 'Acrobático' },
            { k: 'trickster', lbl: 'Regateador Pro' },
            { k: 'muro_defensivo', lbl: 'Defensor Hierro' },
          ].map((tb) => `
            <div class="pc-trait-mini${p.devTrait === tb.k ? ' on' : ''}">
              <img src="${esc(getTraitBadgeImg(tb.k))}" alt="${esc(tb.lbl)}" loading="lazy">
              <span>${esc(tb.lbl)}</span>
            </div>
          `).join('')}
        </div>
      </section>
      <div class="st-grid">
        ${SKILL_ARCHETYPES.map((arch) => `
          <section class="pc-card st-arch" style="border-top:3px solid ${arch.color}">
            <div class="pc-arch-head">
              <img src="${esc(getTraitBadgeImg(arch.id))}" alt="${esc(arch.name)}" class="pc-arch-badge" loading="lazy">
              <div>
                <h3 style="color:${arch.color};margin:0">${esc(arch.name)}</h3>
                <p class="pc-muted" style="margin:2px 0 0">${esc(arch.desc)}</p>
              </div>
            </div>
            <div class="st-nodes">
              ${arch.nodes.map((node) => {
                const done = st.unlocked.includes(node.id);
                const reqOk = !node.req || st.unlocked.includes(node.req);
                const canBuy = !done && reqOk && p.skillPoints >= node.cost;
                const bonusTxt = Object.entries(node.attrs || {}).map(([k, v]) => `+${v} ${ATTR_LABELS[k] || k}`).join(', ');
                return `
                  <div class="st-node${done ? ' done' : reqOk ? '' : ' locked'}">
                    <div>
                      <strong>${esc(node.name)}</strong>
                      <p>${esc(bonusTxt)} · Rasgo: <b>${esc(node.trait)}</b></p>
                    </div>
                    ${done
                      ? `<b class="eco-badge ok">✓</b>`
                      : `<button class="btn${canBuy ? ' go' : ''}" data-act="unlockSkill" data-arg="${node.id}" ${canBuy ? '' : 'disabled'}>${node.cost} PTS</button>`}
                  </div>
                `;
              }).join('')}
            </div>
          </section>
        `).join('')}
      </div>
    `;
  } else if (tab === 'liga') {
    const eco = ensureEcosystemState(career);
    const nt = ensureNationalTeamState(career);
    const ct = ensureContinentalState(career);
    const lgInfo = getClubCurrentLeague(career);
    const pairedLg = getPairedLeague(lgInfo.id);
    const lgTable = getSortedPlayerLeagueTable(career);
    const cupInfo = getContinentalCupInfo(ct.cupId || (lgInfo.region === 'eu' ? 'champions' : 'libertadores'));
    const euStatus = getEuropeanEliteStatus(career);
    const boards = getLeagueLeaderboards(career);
    const rec = eco.records;
    const outcome = career.lastSeasonOutcome;
    const roundLbl = ct.status === 'not_qualified'
      ? 'No clasificado'
      : ct.status === 'champion'
        ? '¡CAMPEÓN!'
        : ct.status === 'eliminated'
          ? 'Eliminado'
          : ['Cuartos de Final', 'Semifinal', 'Gran Final'][ct.round] || 'En juego';
    const topCupName = lgInfo.region === 'eu' ? 'Champions League' : 'Copa Libertadores';
    const subCupName = lgInfo.region === 'eu' ? 'Europa League' : 'Copa Sudamericana';
    bodyHtml = `
      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <div class="pc-league-head">
            <img src="${esc(getMatchBallForFixture(nextFx, nextFx?.month || '').img)}" alt="Balón Oficial" class="pc-row-thumb" loading="lazy">
            <div>
              <h3 style="margin:0">TABLA DE POSICIONES · ${esc(lgInfo.name.toUpperCase())} (${lgInfo.tier === 2 ? '2.ª DIV' : '1.ª DIV'})</h3>
              <p class="pc-muted" style="margin:2px 0 0"><span class="lg-pill lg-zone-sub_cup">${lgTable.length} CLUBES · ${(career.fixtures || []).length || 40} FECHAS</span> ${lgInfo.tier === 1
            ? `1.º–2.º ${topCupName} · 3.º ${subCupName} · Últimos 2 descienden a ${esc(pairedLg?.name || 'Segunda División')}.`
            : `Top 2 ascienden a ${esc(pairedLg?.name || 'Primera División')}.`} Jugadas: <b>${(career.fixtures || []).filter((f) => f.played).length}/${(career.fixtures || []).length || 40}</b>.</p>
            </div>
          </div>
          ${outcome ? `
            <div class="pc-outcome-banner${outcome.userMoved === 'promoted' ? ' prom' : outcome.userMoved === 'relegated' ? ' rel' : ''}">
              <strong>Cierre T${outcome.season}: ${outcome.userRank}.º en ${esc(outcome.leagueName)}</strong>
              <span>${outcome.userMoved === 'promoted' ? '⬆ ¡ASCENDIDO A PRIMERA!' : outcome.userMoved === 'relegated' ? '⬇ DESCENDIDO A SEGUNDA' : ''} ${outcome.nextCupQualification?.qualified ? `· 🏆 Clasificado a ${esc(outcome.nextCupQualification.cupName)}` : '· Sin copa internacional'}</span>
              ${(outcome.promoted?.length || outcome.relegated?.length) ? `<small>${outcome.promoted?.length ? `⬆ ${esc(outcome.promoted.join(', '))}` : ''}${outcome.promoted?.length && outcome.relegated?.length ? ' · ' : ''}${outcome.relegated?.length ? `⬇ ${esc(outcome.relegated.join(', '))}` : ''}</small>` : ''}
            </div>
          ` : ''}
          <div class="lg-table-wrap">
            <table class="lg-table">
              <thead><tr><th>#</th><th>CLUB</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>DG</th><th>PTS</th><th>ZONA</th></tr></thead>
              <tbody>
                ${lgTable.map((row) => `
                  <tr class="${row.isSelf ? 'mine-row ' : ''}${row.zone ? `lg-zone-${row.zone}` : ''}">
                    <td><b>${row.pos}</b></td>
                    <td><b>${esc(row.short)}</b> ${row.isSelf ? '★' : ''}</td>
                    <td>${row.p}</td><td>${row.w}</td><td>${row.d}</td><td>${row.l}</td>
                    <td>${row.gd >= 0 ? '+' + row.gd : row.gd}</td>
                    <td><b>${row.pts}</b></td>
                    <td>${row.zoneLabel ? `<span class="lg-pill lg-zone-${row.zone}">${esc(row.zoneLabel)}</span>` : '—'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <h3 style="margin-top:12px">CLUB, COPA CONTINENTAL Y SELECCIÓN</h3>
          <div class="cup-card" style="border-left:4px solid ${ct.qualified ? cupInfo.color : '#64748b'}">
            <div>
              <strong>${ct.qualified ? cupInfo.badge : '🔒'} ${esc(ct.cupName || (lgInfo.region === 'eu' ? 'Champions / Europa League' : 'Libertadores / Sudamericana'))}</strong>
              <p>Fase: <b>${esc(roundLbl)}</b> · Copas ganadas: <b>${ct.trophies.length}</b>${ct.note ? `<br><small>${esc(ct.note)}</small>` : ''}</p>
            </div>
            ${ct.pendingTie
              ? `<button class="btn go" data-act="playCup">JUGAR vs ${esc(ct.pendingTie.opponentShort)} ▶</button>`
              : `<span class="eco-badge${ct.status === 'champion' ? ' ok' : ''}">${lgInfo.region === 'eu' ? 'EUROPA' : 'SUDAMÉRICA'}</span>`}
          </div>
          <div class="eu-strip">
            <p><strong>🌍 Destino Élite Europa (5 ligas):</strong> ${esc(euStatus.hint)}</p>
            <div class="eu-leagues-strip">
              ${euStatus.leagues.map((l) => `<span class="eu-pill${euStatus.eligible ? ' on' : ''}">${l.flag} ${esc(l.country)}</span>`).join('')}
            </div>
          </div>
          <div class="nt-card">
            <div>
              <strong>Estatus en ${esc(club.short)}</strong>
              <p><span class="eco-badge status-${eco.squadStatus}">${esc(getSquadStatusLabel(eco.squadStatus))}</span></p>
            </div>
            <div>
              <strong>Selección de ${esc(nt.country)}</strong>
              <p>${nt.caps} PJ · ${nt.goals}G ${nt.assists}A · ${nt.trophies.length} 🏆</p>
            </div>
          </div>
          ${(() => {
            const q = nt.qualifiers;
            const qTable = getSortedQualifiersTable(career);
            const wc = nt.worldCup;
            const ko = wc.knockout || { stage: null, ties: [] };
            const stageNames = { qf: 'CUARTOS DE FINAL', sf: 'SEMIFINALES', final: 'GRAN FINAL' };
            const myNat = getNationalTeamByCountry(nt.country);
            const rep = q.repechaje;
            return `
              <div class="nt-section">
                <div class="nt-sec-hd">
                  <h4>🌎 ELIMINATORIAS SUDAMERICANAS (CONMEBOL · ${q.round}/${q.totalRounds} FECHAS)</h4>
                  <span class="nt-sec-sub">1.º–6.º Mundial · 7.º Repechaje · 10 países</span>
                </div>
                <div class="lg-table-wrap">
                  <table class="lg-table nt-qual-table">
                    <thead><tr><th>#</th><th>PAÍS</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>DG</th><th>PTS</th><th>ZONA</th></tr></thead>
                    <tbody>
                      ${qTable.map((row) => `
                        <tr class="${row.isSelf ? 'mine-row ' : ''}${row.zone === 'wc' ? 'lg-zone-top_cup' : row.zone === 'playoff' ? 'lg-zone-sub_cup' : ''}">
                          <td><b>${row.pos}</b></td>
                          <td>${row.flag} <b>${esc(row.name)}</b> ${row.isSelf ? '★' : ''}</td>
                          <td>${row.p}</td><td>${row.w}</td><td>${row.d}</td><td>${row.l}</td>
                          <td>${row.gd >= 0 ? '+' + row.gd : row.gd}</td>
                          <td><b>${row.pts}</b></td>
                          <td>${row.zoneLabel ? `<span class="lg-pill ${row.zone === 'wc' ? 'nt-zone-wc' : 'nt-zone-playoff'}">${esc(row.zoneLabel)}</span>` : '—'}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
                ${q.status === 'active' ? `
                  <div class="nt-actions">
                    <button class="btn" data-act="simQualRound">SIMULAR FECHA</button>
                    <button class="btn eu-btn" data-act="fastQualToWC">AVANZAR A MUNDIAL / REPECHAJE ⏭</button>
                  </div>
                ` : ''}
                ${rep ? `
                  <div class="nt-rep-card${rep.won === true ? ' ok' : rep.won === false ? ' bad' : ''}">
                    <strong>⚔ REPECHAJE INTERCONTINENTAL:</strong>
                    <span>${getNationalTeam(rep.myId).flag} ${esc(getNationalTeam(rep.myId).name)} vs ${getNationalTeam(rep.oppId).flag} ${esc(rep.oppName || getNationalTeam(rep.oppId).name)}</span>
                    <b>${rep.played ? `${rep.myGoals}-${rep.oppGoals} · ${rep.won ? '¡CLASIFICADO!' : 'ELIMINADO'}` : 'PENDIENTE'}</b>
                  </div>
                ` : ''}
              </div>

              ${nt.pendingEvent ? `
                <div class="pc-next-match">
                  <div>
                    <strong>${myNat.flag} ¡CONVOCATORIA! ${esc(nt.pendingEvent.label)}</strong>
                    <p>${esc(nt.country)} vs <b>${esc(nt.pendingEvent.opponentFlag || '')} ${esc(nt.pendingEvent.opponent)}</b> · +${nt.pendingEvent.xp} XP${nt.pendingEvent.knockout ? ' · Eliminación directa' : ''}</p>
                  </div>
                  <div class="pc-next-btns">
                    <button class="btn go" data-act="playNational">JUGAR PARTIDO 3D ▶</button>
                    <button class="btn" data-act="simNational">SIMULAR</button>
                  </div>
                </div>
              ` : `<p class="pc-muted">${nt.calledUp ? 'Próxima convocatoria disponible en la siguiente fecha internacional.' : 'Sube tu media (68+) y forma (58+) para ser citado a las Eliminatorias.'}</p>`}

              <div class="nt-section wc-section">
                <div class="nt-sec-hd">
                  <h4>🏆 COPA DEL MUNDO (16 SELECCIONES · 4 GRUPOS DE 4 · SA + EUROPA)</h4>
                  <div class="nt-wc-btns">
                    ${wc.groups.length === 4 ? `<button class="btn ${wc.status === 'draw_ready' ? 'go' : ''}" data-act="openWorldCupDraw">🎲 ${wc.status === 'draw_ready' ? 'VER SORTEO ▶' : 'REPETIR ANIMACIÓN SORTEO'}</button>` : ''}
                    ${(wc.status === 'champion' || wc.status === 'eliminated' || wc.status === 'missed') ? `<button class="btn eu-btn" data-act="newQualCycle">NUEVAS ELIMINATORIAS</button>` : ''}
                  </div>
                </div>
                ${wc.championId ? (() => {
                  const ch = getNationalTeam(wc.championId);
                  return `<div class="wc-champ-banner">${ch.flag} <strong>CAMPEÓN DEL MUNDO: ${esc(ch.name.toUpperCase())}</strong> ${wc.championId === nt.teamId ? '· ¡HICISTE HISTORIA!' : ''}</div>`;
                })() : ''}
                ${wc.groups.length === 4 ? `
                  <div class="wc-groups-grid">
                    ${wc.groups.map((grp) => {
                      const rows = getSortedWorldCupGroupTable(grp, nt.teamId);
                      const hasMine = rows.some((r) => r.isSelf);
                      return `
                        <div class="wc-group-card${hasMine ? ' has-mine' : ''}">
                          <div class="wc-group-title">${esc(grp.name.toUpperCase())}</div>
                          <table class="wc-gtable">
                            <thead><tr><th>SEL.</th><th>CF</th><th>PJ</th><th>DG</th><th>PTS</th></tr></thead>
                            <tbody>
                              ${rows.map((r) => `
                                <tr class="${r.isSelf ? 'mine-row ' : ''}${r.advances ? 'wc-adv' : ''}">
                                  <td>${r.flag} <b>${esc(r.short)}</b></td>
                                  <td><i class="wcd-cf ${r.confed === 'CONMEBOL' ? 'sa' : r.confed === 'UEFA' ? 'eu' : 'in'}">${r.confed === 'CONMEBOL' ? 'SA' : r.confed === 'UEFA' ? 'EU' : 'INT'}</i></td>
                                  <td>${r.p}</td>
                                  <td>${r.gd >= 0 ? '+' + r.gd : r.gd}</td>
                                  <td><b>${r.pts}</b></td>
                                </tr>
                              `).join('')}
                            </tbody>
                          </table>
                        </div>
                      `;
                    }).join('')}
                  </div>
                ` : `<p class="pc-muted">Al concluir las 18 fechas de Eliminatorias (y el Repechaje del 7.º), se abrirá el sorteo animado de 4 grupos de 4 selecciones con Sudamérica y Europa.</p>`}
                ${ko.stage && ko.ties?.length ? `
                  <div class="wc-bracket">
                    <strong>${esc(stageNames[ko.stage] || 'FASE FINAL')}</strong>
                    <div class="wc-ties">
                      ${ko.ties.map((t) => {
                        const ht = getNationalTeam(t.homeId);
                        const at = getNationalTeam(t.awayId);
                        const isMine = t.homeId === nt.teamId || t.awayId === nt.teamId;
                        return `<div class="wc-tie${isMine ? ' mine' : ''}">
                          <span>${ht.flag} ${esc(ht.short)} vs ${at.flag} ${esc(at.short)}</span>
                          <b>${t.played ? `${t.homeGoals}-${t.awayGoals}${t.penHome != null ? ` (${t.penHome}-${t.penAway}p)` : ''}` : 'Pend.'}</b>
                        </div>`;
                      }).join('')}
                    </div>
                  </div>
                ` : ''}
              </div>
            `;
          })()}
          <h4>QUÍMICA CON COMPAÑEROS</h4>
          <div class="pc-status-bars">
            ${(eco.teammates || []).map((tm) => `
              <div class="pc-sbar"><span>${esc(tm.name)} (${esc(tm.pos)})</span><i style="width:${tm.bond}%;background:#38bdf8"></i><b>${tm.bond}%</b></div>
            `).join('')}
          </div>
          <h4>RÉCORDS PERSONALES</h4>
          <div class="pc-mini-stats">
            <span>TÍTULOS <b>${rec.titles}</b></span>
            <span>MVP <b>${rec.mvpAwards}</b></span>
            <span>BOTA ORO <b>${rec.goldenBoots}</b></span>
            <span>BALÓN ORO <b>${rec.goldenBalls}</b></span>
            <span>GUANTE ORO <b>${rec.bestKeepers || 0}</b></span>
            <span>HAT-TRICKS <b>${rec.hatTricks}</b></span>
            <span>RÉC. GOLES <b>${rec.bestSeasonGoals}</b></span>
          </div>
          ${career.lastSeasonAwards ? `<div class="pc-next-btns" style="margin-top:8px"><button class="btn go" data-act="replayAwards">🏆 VER GALA PREMIOS T${career.lastSeasonAwards.season}</button></div>` : ''}
          <h4>HISTORIAL POR TEMPORADA</h4>
          <div class="pc-cal-list">
            ${(career.history || []).length ? career.history.map((h) => `
              <div class="pc-cal-row">
                <span>T${h.season} · ${esc(h.clubName)} (Media ${h.ovrEnd})</span>
                <b>${h.apps}PJ · ${h.goals}G ${h.assists}A · ★${h.avgRating || '-'}</b>
              </div>
            `).join('') : `<p class="pc-muted">Completa tu primera temporada para registrar estadísticas históricas.</p>`}
          </div>
          <h4>RESULTADOS COPA CONTINENTAL</h4>
          <div class="pc-cal-list">
            ${(ct.history || []).length ? ct.history.map((c) => `
              <div class="pc-cal-row">
                <span>T${c.season} · ${esc(c.cupName)} ${esc(c.roundName)} vs <b>${esc(c.opponent)}</b></span>
                <b>${esc(c.score)} · ${c.won ? '✓' : '✕'}${c.goals ? ` · ${c.goals}G` : ''}</b>
              </div>
            `).join('') : `<p class="pc-muted">Sin eliminatorias continentales disputadas todavía.</p>`}
          </div>
          <h4>PARTIDOS CON SELECCIÓN (${esc(nt.country)})</h4>
          <div class="pc-cal-list">
            ${(nt.history || []).length ? nt.history.map((m) => `
              <div class="pc-cal-row">
                <span>T${m.season}·S${m.week} · ${esc(m.label)} vs <b>${esc(m.opponent)}</b></span>
                <b>${esc(m.score)} · ${m.goals}G ${m.assists}A</b>
              </div>
            `).join('') : `<p class="pc-muted">Aún no disputas partidos internacionales.</p>`}
          </div>
        </section>
        <section class="pc-card">
          <h3>TABLA DE GOLEADORES</h3>
          <div class="pc-cal-list">
            ${boards.scorers.map((r, i) => `
              <div class="lb-row${r.isSelf ? ' self' : ''}">
                <span>${i + 1}. <b>${esc(r.name)}</b> (${esc(r.clubShort)})</span>
                <b>${r.goals} G</b>
              </div>
            `).join('')}
          </div>
          <h4>TABLA DE ASISTENCIAS</h4>
          <div class="pc-cal-list">
            ${boards.assists.map((r, i) => `
              <div class="lb-row${r.isSelf ? ' self' : ''}">
                <span>${i + 1}. <b>${esc(r.name)}</b> (${esc(r.clubShort)})</span>
                <b>${r.assists} A</b>
              </div>
            `).join('')}
          </div>
          <h4>PARTICIPACIONES (G+A)</h4>
          <div class="pc-cal-list">
            ${(boards.contributions || []).map((r, i) => `
              <div class="lb-row${r.isSelf ? ' self' : ''}">
                <span>${i + 1}. <b>${esc(r.name)}</b> (${esc(r.clubShort)})</span>
                <b>${r.contributions} (${r.goals}G+${r.assists}A)</b>
              </div>
            `).join('')}
          </div>
          <h4>ARQUEROS (ARCOS EN 0 · ATAJADAS)</h4>
          <div class="pc-cal-list">
            ${(boards.keepers || []).map((k, i) => `
              <div class="lb-row${k.isSelf ? ' self' : ''}">
                <span>${i + 1}. <b>${esc(k.name)}</b> (${esc(k.clubShort)})</span>
                <b>${k.cleanSheets || 0} V0 · ${k.saves || 0} AT</b>
              </div>
            `).join('')}
          </div>
          <h4>PRENSA Y REDES SOCIALES</h4>
          <div class="soc-list">
            ${(eco.socialFeed || []).slice(0, 6).map((post) => `
              <div class="soc-post">
                <div><b>${esc(post.author)}</b> <span>S${post.week} · ❤ ${post.likes}</span></div>
                <p>${esc(post.text)}</p>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
  } else if (tab === 'boutique') {
    bodyHtml = renderWealthTabHTML(ui, career, {
      renderAvatar: (pl, o) => renderPlayerAvatarSVG(pl, club, o),
    });
  }

  ui.render('player-career', `
    <header class="head pc-head">
      <span class="head-step">MODO CARRERA DE JUGADOR</span>
      <h1>${esc(p.name)} · ${esc(club.short)}</h1>
    </header>
    <div class="pc-tabs">
      <button class="pc-tab${tab === 'resumen' ? ' on' : ''}" data-act="tab" data-arg="resumen">RESUMEN Y CALENDARIO</button>
      <button class="pc-tab${tab === 'entrenamiento' ? ' on' : ''}" data-act="tab" data-arg="entrenamiento">ENTRENAMIENTO (${p.skillPoints})</button>
      <button class="pc-tab${tab === 'habilidades' ? ' on' : ''}" data-act="tab" data-arg="habilidades">HABILIDADES</button>
      <button class="pc-tab${tab === 'boutique' ? ' on' : ''}" data-act="tab" data-arg="boutique">💎 BOUTIQUE (15 RELOJES)</button>
      <button class="pc-tab${tab === 'vida' ? ' on' : ''}" data-act="tab" data-arg="vida">VIDA Y AGENTE</button>
      <button class="pc-tab${tab === 'liga' ? ' on' : ''}" data-act="tab" data-arg="liga">LIGA Y SELECCIÓN</button>
      <button class="pc-tab${tab === 'historia' ? ' on' : ''}" data-act="tab" data-arg="historia">HISTORIA Y PRENSA</button>
      <button class="pc-tab${tab === 'mercado' ? ' on' : ''}" data-act="tab" data-arg="mercado">MERCADO (${career.offers.length})</button>
      <button class="pc-tab" data-act="editPlayer">EDITAR JUGADOR</button>
      <button class="pc-tab" data-act="back">MENÚ PRINCIPAL</button>
    </div>
    <div class="pc-live-hud">
      <div class="pc-hud-stats">
        <span class="pc-hud-stat">DT <b>${nar.meters.coachTrust ?? 64}%</b></span>
        <span class="pc-hud-stat">PLANTEL <b>${nar.meters.teamChem ?? 66}%</b></span>
        <span class="pc-hud-stat">HINCHADA <b>${nar.meters.fanSupport ?? 58}%</b></span>
        <span class="pc-hud-stat">FAMA <b>${nar.meters.fame ?? 34}%</b></span>
        <span class="pc-hud-stat">MORAL <b>${p.morale}%</b></span>
        <span class="pc-hud-stat">SALDO <b>$${Math.round(opHud.balanceK || 0)}k</b></span>
        <span class="pc-hud-stat">VALOR <b>$${p.marketValue.toFixed(1)}M</b></span>
        <span class="pc-hud-stat">PTS <b>${p.skillPoints}</b></span>
      </div>
      <button class="btn go pc-advance-btn" data-act="advanceLoop">AVANZAR: ${esc(nextStop.label)} ▶</button>
    </div>
    ${notice ? `<div class="mp-notice">${esc(notice)}</div>` : ''}
    ${bodyHtml}
  `, {
    tab: (t) => {
      stopDrillTimer(ui);
      renderPlayerCareerHub(ui, t);
    },
    editPlayer: () => {
      stopDrillTimer(ui);
      renderPlayerCreator(ui, career);
    },
    back: () => {
      stopDrillTimer(ui);
      ui.main();
    },
    playMatch: () => {
      if (!nextFx || p.injuryWeeks > 0) return;
      stopDrillTimer(ui);
      const launch = () => {
        const freshCareer = loadPlayerCareer() || career;
        const baseHome = getTeam(freshCareer.clubId) || TEAMS[0];
        const gearBoost = getCareerGearBonuses(freshCareer).attrBoost;
        const homeTeam = injectPlayerIntoTeam(baseHome, freshCareer.player, gearBoost);
        const awayTeam = getTeam(nextFx.opponentId) || TEAMS[1];
        const s = g.save.settings;
        const mdStatus = getMatchdayStatus(freshCareer, nextFx);
        let subEntry = null;
        if (mdStatus.code === 'suplente') {
          const line = buildSubstituteScoreline(freshCareer, nextFx, 0, 0);
          subEntry = {
            entryMinute: mdStatus.entryMinute,
            scoreFor: line.scoreFor,
            scoreAgainst: line.scoreAgainst,
            objective: mdStatus.subObjective,
          };
        }
        g.activePlayerCareer = { fxWeek: nextFx.week, home: nextFx.home, clubId: freshCareer.clubId };
        g.audio.ui('ok');
        g.startMatch({
          home: nextFx.home ? homeTeam : awayTeam,
          away: nextFx.home ? awayTeam : homeTeam,
          userSide: nextFx.home ? 0 : 1,
          difficulty: s.difficulty,
          halfMinutes: s.halfMinutes,
          stadiumWeather: s.stadiumWeather || 'soleado',
          turfCondition: s.turfCondition || 'auto',
          ballStyle: g.save.data?.meta?.equippedBall || 'clasico',
          playerCareerMode: true,
          subEntry,
        });
      };
      const startWithArrival = () => {
        playAnySpecialCinematic(ui, career, 'bus_team_arrival', launch, { ctaLabel: 'JUGAR PARTIDO ▶' });
      };
      const preEvent = evaluateNarrativeTrigger(career, 'pre', { fixture: nextFx, opponentId: nextFx.opponentId });
      if (preEvent) {
        playCinematic(ui, career, preEvent, { fixture: nextFx, opponentId: nextFx.opponentId }, startWithArrival);
      } else {
        startWithArrival();
      }
    },
    simMatch: () => {
      const res = simulateNextFixture(career);
      if (!res) return;
      g.audio.ui('ok');
      const rTxt = res.perf.rating
        ? `Resultado ${res.fx.scoreFor}-${res.fx.scoreAgainst} · ★${res.perf.rating} · +${res.perf.xpGain} XP · ${res.objective?.completed ? '🎯 Objetivo cumplido' : 'Objetivo no cumplido'}${res.perf.injury ? ` · 🚑 ${res.perf.injury.name}` : ''}`
        : `Resultado ${res.fx.scoreFor}-${res.fx.scoreAgainst} (baja por lesión)`;
      const postEvent = res.perf.rating
        ? evaluateNarrativeTrigger(career, 'post', { opponentId: res.fx.opponentId, calificacion: res.perf.rating })
        : null;
      if (postEvent) {
        playCinematic(ui, career, postEvent, { opponentId: res.fx.opponentId, calificacion: res.perf.rating }, () => {
          renderPlayerCareerHub(ui, 'resumen', rTxt);
        });
      } else {
        renderPlayerCareerHub(ui, 'resumen', rTxt);
      }
    },
    advanceLoop: () => {
      stopDrillTimer(ui);
      const stop = getNextWeeklyStop(career, loopFlags);
      if (stop.type === 'milestone') {
        const ms = popPendingMilestone(career);
        if (ms) {
          savePlayerCareer(career);
          playCinematic(ui, career, ms.event, ms.extra, () => renderPlayerCareerHub(ui, 'resumen', 'Evento resuelto.', true));
          return;
        }
        renderPlayerCareerHub(ui, 'resumen', 'Sin eventos pendientes.', true);
      } else if (stop.type === 'season_end') {
        startNextPlayerSeason(career);
        g.audio.ui('ok');
        const aw = career.lastSeasonAwards;
        if (aw) {
          playSeasonAwardsCeremony(ui, aw, {
            renderUserAvatar: () => renderPlayerAvatarSVG(career.player, getTeam(career.clubId) || TEAMS[0], { zoom: 'body' }),
            onDone: () => renderPlayerCareerHub(ui, 'resumen', `¡Temporada ${career.season} iniciada!`),
          });
          return;
        }
        renderPlayerCareerHub(ui, 'resumen', `¡Temporada ${career.season} iniciada!`);
      } else if (stop.type === 'cup_tie') {
        const r = playContinentalTie(career);
        savePlayerCareer(career);
        if (r.ok) g.audio.ui('ok');
        renderPlayerCareerHub(ui, 'liga', r.msg, true);
      } else if (stop.type === 'national_callup') {
        const r = playNationalFixture(career);
        savePlayerCareer(career);
        if (r.ok) g.audio.ui('ok');
        renderPlayerCareerHub(ui, 'liga', r.msg, true);
      } else if (stop.type === 'market_offer') {
        loopFlags.offersSeenWeek = career.week;
        renderPlayerCareerHub(ui, 'mercado', `Tienes ${career.offers.length} oferta(s) de mercado para decidir.`, true);
      } else if (stop.type === 'training') {
        renderPlayerCareerHub(ui, 'entrenamiento', 'Elige un minijuego de entrenamiento para sumar XP y puntos de mejora.', true);
      } else if (stop.type === 'pre_interview') {
        loopFlags.preSeenWeek = career.week;
        playCinematic(ui, career, stop.event, stop.extra || {}, () => {
          renderPlayerCareerHub(ui, 'resumen', '¡Declaraciones listas! Elige cómo jugar el partido.', true);
        });
      } else if (stop.type === 'match_day' && nextFx) {
        if (p.injuryWeeks > 0) {
          const res = simulateNextFixture(career);
          if (res) renderPlayerCareerHub(ui, 'resumen', `Resultado ${res.fx.scoreFor}-${res.fx.scoreAgainst} (baja por lesión).`);
          return;
        }
        openKeyMomentsMatch(ui, career, nextFx, (committed) => {
          if (!committed) { renderPlayerCareerHub(ui, 'resumen'); return; }
          const rTxt = `Final ${committed.fx.scoreFor}-${committed.fx.scoreAgainst} · ★${committed.perf.rating} · +${committed.perf.xpGain} XP · ${committed.objective?.completed ? '🎯 Objetivo cumplido' : 'Objetivo no cumplido'}${committed.perf.injury ? ` · 🚑 ${committed.perf.injury.name}` : ''}`;
          if (committed.postEvent) {
            playCinematic(ui, career, committed.postEvent, { opponentId: committed.fx.opponentId, calificacion: committed.perf.rating }, () => {
              renderPlayerCareerHub(ui, 'resumen', rTxt);
            });
          } else {
            renderPlayerCareerHub(ui, 'resumen', rTxt);
          }
        });
      }
    },
    playMoments: () => {
      if (!nextFx || p.injuryWeeks > 0) return;
      stopDrillTimer(ui);
      const launchMoments = () => {
        openKeyMomentsMatch(ui, career, nextFx, (committed) => {
          if (!committed) { renderPlayerCareerHub(ui, 'resumen'); return; }
          const rTxt = `Final ${committed.fx.scoreFor}-${committed.fx.scoreAgainst} · ★${committed.perf.rating} · +${committed.perf.xpGain} XP · ${committed.objective?.completed ? '🎯 Objetivo cumplido' : 'Objetivo no cumplido'}${committed.perf.injury ? ` · 🚑 ${committed.perf.injury.name}` : ''}`;
          if (committed.postEvent) {
            playCinematic(ui, career, committed.postEvent, { opponentId: committed.fx.opponentId, calificacion: committed.perf.rating }, () => {
              renderPlayerCareerHub(ui, 'resumen', rTxt);
            });
          } else {
            renderPlayerCareerHub(ui, 'resumen', rTxt);
          }
        });
      };
      if (loopFlags.preSeenWeek !== career.week) {
        const preEvent = evaluateNarrativeTrigger(career, 'pre', { fixture: nextFx, opponentId: nextFx.opponentId });
        if (preEvent) {
          loopFlags.preSeenWeek = career.week;
          playCinematic(ui, career, preEvent, { fixture: nextFx, opponentId: nextFx.opponentId }, launchMoments);
          return;
        }
      }
      launchMoments();
    },
    playLiveSim: () => {
      if (!nextFx || p.injuryWeeks > 0) return;
      stopDrillTimer(ui);
      openInteractiveSimMatch(ui, career, nextFx, (committed) => {
        if (!committed) { renderPlayerCareerHub(ui, 'resumen'); return; }
        const rTxt = `Final ${committed.fx.scoreFor}-${committed.fx.scoreAgainst} · ★${committed.perf.rating} · +${committed.perf.xpGain} XP · ${committed.objective?.completed ? '🎯 Objetivo cumplido' : 'Objetivo no cumplido'}${committed.perf.injury ? ` · 🚑 ${committed.perf.injury.name}` : ''}`;
        if (committed.postEvent) {
          playCinematic(ui, career, committed.postEvent, { opponentId: committed.fx.opponentId, calificacion: committed.perf.rating }, () => {
            renderPlayerCareerHub(ui, 'resumen', rTxt);
          });
        } else {
          renderPlayerCareerHub(ui, 'resumen', rTxt);
        }
      });
    },
    triggerInterview: () => {
      stopDrillTimer(ui);
      g?.audio?.ui?.('ok');
      playPressInterviewCinematic(ui, career, {}, (res) => {
        const extraMsg = res?.headlines?.length
          ? `Rueda de prensa finalizada.${res.wearBonusTxt || ''}`
          : 'Rueda de prensa cerrada.';
        renderPlayerCareerHub(ui, 'historia', extraMsg, true);
      });
    },
    triggerRivalry: () => {
      const ev = evaluateNarrativeTrigger(career, 'pre', { rivalidad: true, opponentId: nar.rival.clubId });
      if (ev) playCinematic(ui, career, ev, { opponentId: nar.rival.clubId }, () => renderPlayerCareerHub(ui, 'historia', '¡Tensión al máximo con tu rival!', true));
    },
    retirePlayer: () => {
      retirePlayerCareer(career);
      savePlayerCareer(career);
      g.audio.ui('ok');
      renderLegacyScreen(ui, career, () => {
        deletePlayerCareer();
        renderPlayerCreator(ui, null);
      }, () => renderPlayerCareerHub(ui, 'historia', '', true));
    },
    previewAwards: () => {
      g.audio.ui('ok');
      const aw = computePlayerCareerSeasonAwards(career);
      playSeasonAwardsCeremony(ui, aw, {
        renderUserAvatar: () => renderPlayerAvatarSVG(p, club, { zoom: 'body' }),
        onDone: () => renderPlayerCareerHub(ui, 'resumen', '', true),
      });
    },
    replayAwards: () => {
      if (!career.lastSeasonAwards) return;
      g.audio.ui('ok');
      playSeasonAwardsCeremony(ui, career.lastSeasonAwards, {
        renderUserAvatar: () => renderPlayerAvatarSVG(p, club, { zoom: 'body' }),
        onDone: () => renderPlayerCareerHub(ui, 'liga', '', true),
      });
    },
    nextSeason: () => {
      startNextPlayerSeason(career);
      g.audio.ui('ok');
      const aw = career.lastSeasonAwards;
      if (aw) {
        playSeasonAwardsCeremony(ui, aw, {
          renderUserAvatar: () => renderPlayerAvatarSVG(career.player, getTeam(career.clubId) || TEAMS[0], { zoom: 'body' }),
          onDone: () => renderPlayerCareerHub(ui, 'resumen', `¡Temporada ${career.season} iniciada!`),
        });
        return;
      }
      renderPlayerCareerHub(ui, 'resumen', `¡Temporada ${career.season} iniciada!`);
    },
    upAttr: (k) => {
      if (spendSkillPoint(p, k)) {
        savePlayerCareer(career);
        g.audio.ui('ok');
        renderPlayerCareerHub(ui, 'entrenamiento', `+1 en ${ATTR_LABELS[k]} (Media ${p.ovr}).`);
      }
    },
    startDrill: (drillId) => {
      stopDrillTimer(ui);
      openTrainingMinigame(ui, career, drillId, (res) => {
        if (!res) {
          renderPlayerCareerHub(ui, 'entrenamiento', 'Sesión cancelada.', true);
          return;
        }
        const msg = res.grade === 'RECUPERADO'
          ? `${res.drillName}: ${res.message}`
          : `${res.drillName}: ${res.grade} (${res.score} pts) · +${res.xpGain} XP · +${res.spGain} pts mejora${res.attrGains.length ? ` · +1 ${ATTR_LABELS[res.attrGains[0]]}` : ''}`;
        renderPlayerCareerHub(ui, 'entrenamiento', msg, true);
      });
    },
    assignMentor: (mentorId) => {
      const r = assignMentor(career, mentorId);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'entrenamiento', r.msg, true);
    },
    clearMentor: () => {
      const r = clearMentor(career, 'decisión del jugador');
      savePlayerCareer(career);
      renderPlayerCareerHub(ui, 'entrenamiento', r.msg, true);
    },
    reqLoan: () => {
      const r = requestLoan(career);
      savePlayerCareer(career);
      renderPlayerCareerHub(ui, 'mercado', r.msg);
    },
    reqTransfer: () => {
      const r = requestTransfer(career);
      savePlayerCareer(career);
      renderPlayerCareerHub(ui, 'mercado', r.msg);
    },
    cancelReq: () => {
      const r = cancelMarketRequest(career);
      savePlayerCareer(career);
      renderPlayerCareerHub(ui, 'mercado', r.msg);
    },
    renewContract: () => {
      const r = renewCurrentContract(career);
      savePlayerCareer(career);
      renderPlayerCareerHub(ui, 'mercado', r.msg);
    },
    acceptOffer: (id) => {
      const r = acceptMarketOffer(career, id);
      savePlayerCareer(career);
      g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'mercado', r.msg);
    },
    counterOffer: (id) => {
      const r = counterOfferWage(career, id, 15);
      savePlayerCareer(career);
      renderPlayerCareerHub(ui, 'mercado', r.msg);
    },
    rejectOffer: (id) => {
      const r = rejectMarketOffer(career, id);
      savePlayerCareer(career);
      renderPlayerCareerHub(ui, 'mercado', r.msg);
    },
    loanBuyAccept: () => {
      const r = exerciseLoanBuyOption(career, false);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'mercado', r.msg);
    },
    loanBuyDecline: () => {
      const r = finishLoanAndReturn(career, 'rechazaste la compra');
      savePlayerCareer(career);
      renderPlayerCareerHub(ui, 'mercado', r.msg);
    },
    resolveConflict: (action) => {
      const r = resolveLockerConflict(career, action);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'historia', r.msg, true);
    },
    buyLifestyle: (id) => {
      const r = buyLifestyleItem(career, id);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      if (r.ok && id === 'sport_car') {
        playCarArrivalAnimation(ui, career, () => renderPlayerCareerHub(ui, 'vida', r.msg, true));
        return;
      }
      renderPlayerCareerHub(ui, 'vida', r.msg, true);
    },
    watchCarArrival: () => {
      g.audio.ui('ok');
      playCarArrivalAnimation(ui, career, () => renderPlayerCareerHub(ui, 'vida', '¡Gran entrada al estadio!', true));
    },
    playCinema: (cinemaId) => {
      g.audio.ui('ok');
      playAnySpecialCinematic(ui, career, cinemaId, () => renderPlayerCareerHub(ui, 'vida', 'Cinemática finalizada.', true));
    },
    openBoutique: () => {
      ui.state.wlSub = 'estudio';
      ui.state.wlKind = 'watch';
      g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'boutique');
    },
    equipWatch: (val) => {
      career.player.appearance = career.player.appearance || {};
      career.player.appearance.watch = val;
      career.player.appearance.customWatchCfg = null;
      savePlayerCareer(career);
      g.audio.ui('ok');
      const label = WATCH_OPTIONS.find((w) => w.id === val)?.label || 'Reloj';
      renderPlayerCareerHub(ui, 'vida', val === 'none' ? 'Reloj quitado.' : `${label} equipado en tu jugador.`, true);
    },
    equipChain: (val) => {
      const ap = (career.player.appearance ||= {});
      if (val === 'none') {
        ap.chains = [];
        ap.chain = 'none';
      } else {
        const cur = Array.isArray(ap.chains) ? [...ap.chains] : (ap.chain && ap.chain !== 'none' ? [ap.chain] : []);
        const idx = cur.indexOf(val);
        if (idx >= 0) cur.splice(idx, 1);
        else cur.push(val);
        ap.chains = cur;
        ap.chain = cur[0] || (ap.customChainCfg ? 'gold_chain' : 'none');
      }
      savePlayerCareer(career);
      g.audio.ui('ok');
      const label = CHAIN_OPTIONS.find((c) => c.id === val)?.label || 'Cadena';
      renderPlayerCareerHub(ui, 'vida', val === 'none' ? 'Cadenas preset quitadas.' : `${label} actualizada (${ap.chains.length} activa(s)).`, true);
    },
    equipRing: (val) => {
      const ap = (career.player.appearance ||= {});
      if (val === 'none') {
        ap.rings = [];
      } else {
        const cur = Array.isArray(ap.rings) ? [...ap.rings] : [];
        const idx = cur.indexOf(val);
        if (idx >= 0) cur.splice(idx, 1);
        else cur.push(val);
        ap.rings = cur;
      }
      savePlayerCareer(career);
      g.audio.ui('ok');
      const label = RING_OPTIONS.find((r) => r.id === val)?.label || 'Anillo';
      renderPlayerCareerHub(ui, 'vida', val === 'none' ? 'Anillos preset quitados.' : `${label} actualizado (${ap.rings.length} activo(s)).`, true);
    },
    signSponsor: (id) => {
      const r = signSponsorDeal(career, id);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'vida', r.msg, true);
    },
    setAgent: (id) => {
      const r = setAgentTier(career, id);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'vida', r.msg, true);
    },
    negGoalBonus: () => {
      const r = negotiateGoalBonus(career);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'vida', r.msg, true);
    },
    toggleGear: (id) => {
      const r = buyOrEquipGear(career, id);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'entrenamiento', r.msg, true);
    },
    toggleGearVida: (id) => {
      const r = buyOrEquipGear(career, id);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'vida', r.msg, true);
    },
    claimMilestone: (id) => {
      const r = claimContractMilestone(career, id);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'mercado', r.msg, true);
    },
    buyFanItem: (id) => {
      const r = buyFanItem(career, id);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'vida', r.msg, true);
    },
    applyProTatHub: (id) => {
      const r = applyProTattoo(career, id);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'vida', r.msg, true);
    },
    unlockSkill: (id) => {
      const r = unlockSkillNode(career, id);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'habilidades', r.msg, true);
    },
    setRole: (roleName) => {
      const r = changeTacticalRole(career, roleName);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'habilidades', r.msg, true);
    },
    playNational: () => {
      const freshCareer = loadPlayerCareer() || career;
      const nt = ensureNationalTeamState(freshCareer);
      const ev = nt.pendingEvent;
      if (!ev) return;
      if (p.injuryWeeks > 0) {
        renderPlayerCareerHub(ui, 'liga', 'Estás lesionado y no puedes jugar con tu selección.', true);
        return;
      }
      stopDrillTimer(ui);
      const launch = () => {
        const latest = loadPlayerCareer() || freshCareer;
        const lnt = ensureNationalTeamState(latest);
        const myBase = getNationalTeam(ev.myTeamId || lnt.teamId || lnt.country);
        const oppBase = getNationalTeam(ev.opponentId || ev.opponent);
        const myTeam = injectPlayerIntoTeam(myBase, latest.player);
        const s = g.save.settings;
        g.activePlayerCareer = { isNational: true, nationalEvent: ev, clubId: latest.clubId };
        g.audio.ui('ok');
        g.startMatch({
          home: ev.home !== false ? myTeam : oppBase,
          away: ev.home !== false ? oppBase : myTeam,
          userSide: ev.home !== false ? 0 : 1,
          difficulty: s.difficulty,
          halfMinutes: s.halfMinutes,
          stadiumWeather: s.stadiumWeather || 'soleado',
          turfCondition: s.turfCondition || 'auto',
          ballStyle: g.save.data?.meta?.equippedBall || 'clasico',
          playerCareerMode: true,
          knockout: !!ev.knockout,
          tiebreaker: ev.knockout ? 'extra_penalties' : 'none',
        });
      };
      const myNatTeam = getNationalTeam(ev.myTeamId || nt.teamId || nt.country);
      playAnySpecialCinematic(ui, freshCareer, 'bus_team_arrival', launch, {
        ctaLabel: 'JUGAR SELECCIÓN ▶',
        teamOverride: myNatTeam,
      });
    },
    simNational: () => {
      const r = playNationalFixture(career);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'liga', r.msg, true);
    },
    simQualRound: () => {
      const r = simulateQualifiersRound(career);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'liga', r.msg, true);
    },
    fastQualToWC: () => {
      const r = advanceQualifiersToWorldCup(career);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      if (career.nationalTeam?.worldCup?.status === 'draw_ready') {
        playWorldCupDrawCinematic(ui, career, {
          onDone: () => {
            confirmWorldCupDrawSeen(career);
            savePlayerCareer(career);
            renderPlayerCareerHub(ui, 'liga', r.msg, true);
          },
        });
        return;
      }
      renderPlayerCareerHub(ui, 'liga', r.msg, true);
    },
    openWorldCupDraw: () => {
      const nt = ensureNationalTeamState(career);
      if (!nt.worldCup?.groups?.length) generateWorldCupDraw(career);
      savePlayerCareer(career);
      playWorldCupDrawCinematic(ui, career, {
        onDone: () => {
          confirmWorldCupDrawSeen(career);
          savePlayerCareer(career);
          renderPlayerCareerHub(ui, 'liga', '¡Grupos confirmados! Revisa tus partidos del Mundial.', true);
        },
      });
    },
    newQualCycle: () => {
      const r = startNewQualifierCycle(career);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'liga', r.msg, true);
    },
    playCup: () => {
      const r = playContinentalTie(career);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'liga', r.msg, true);
    },
    reqEurope: () => {
      const r = requestEuropeanTransfer(career);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'mercado', r.msg, true);
    },
    exportJson: () => {
      try {
        const blob = new Blob([exportCareerJSON(career)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `carrera_${career.player.short.replace(/\W+/g, '_')}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        renderPlayerCareerHub(ui, 'mercado', 'Guardado exportado en formato JSON.');
      } catch {
        renderPlayerCareerHub(ui, 'mercado', 'No se pudo exportar el archivo.');
      }
    },
    importJson: () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.onchange = () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            importCareerJSON(String(reader.result || ''));
            renderPlayerCareerHub(ui, 'resumen', '¡Carrera importada correctamente!');
          } catch {
            renderPlayerCareerHub(ui, 'mercado', 'Archivo JSON inválido.');
          }
        };
        reader.readAsText(file);
      };
      input.click();
    },
    resetCareer: () => {
      stopDrillTimer(ui);
      deletePlayerCareer();
      renderPlayerCreator(ui, null);
    },
    ...createWealthActions(
      ui,
      career,
      g,
      (msg) => renderPlayerCareerHub(ui, 'boutique', msg, true),
      (msg, cinemaId = 'car_arrival') => playAnySpecialCinematic(ui, career, cinemaId, () => renderPlayerCareerHub(ui, 'boutique', msg, true)),
    ),
  }, () => {
    stopDrillTimer(ui);
    ui.main();
  });
  if (tab === 'boutique') {
    bindWealthLiveInputs(ui, career);
  }
}

function stopDrillTimer(ui) {
  if (ui.state.drillTimer) {
    clearInterval(ui.state.drillTimer);
    ui.state.drillTimer = null;
  }
  ui.state.activeDrill = null;
}
