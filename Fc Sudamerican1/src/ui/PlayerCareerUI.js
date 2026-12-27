// Interfaz del Modo Carrera de Jugador: Creador visual con vista previa SVG en vivo,
// entrenamientos interactivos (drills), progresión de atributos, mercado de traspasos
// y cesiones, contrato, estado físico/moral/lesiones, calendario y guardado JSON.

import { TEAMS, getTeam, ATTR_KEYS, ATTR_LABELS } from '../data/TeamsData.js';
import { crestURL } from '../render/Crests.js';
import {
  PLAYER_CAREER_ASSETS, CAREER_POSITIONS, FOOT_OPTIONS, FACE_PRESETS,
  SKIN_TONES, HAIR_STYLES, HAIR_COLORS, HIGHLIGHT_COLORS, EYE_COLORS,
  FACIAL_HAIR_OPTIONS, BROW_STYLES, FACE_DETAIL_OPTIONS, FACE_ACC_OPTIONS,
  BUILD_OPTIONS, HEADBAND_OPTIONS, SLEEVE_STYLES, WRIST_ACC_OPTIONS, WRIST_COLORS,
  TATTOO_OPTIONS, TATTOO_INK_COLORS, TATTOO_ZONES, BOOT_COLORS, BOOT_SOLE_OPTIONS,
  BOOT_DESIGNS, BOOT_LACE_COLORS, BOOT_EDITIONS,
  SOCK_STYLES, SHIRT_FITS, CELEBRATION_OPTIONS, ROLE_STYLE_MAP, CREATOR_PRESETS,
  defaultCreatorDraft, computePlayerOvr, injectPlayerIntoTeam, injectCoopPlayers,
  randomizeCreatorDraft, getPotentialDisplay,
} from '../career/PlayerCreator.js';
import {
  TRAINING_DRILLS, spendSkillPoint, ensureMatchObjective, getAttrUpgradeCost, getEffectiveAttrCap,
} from '../career/ProgressionSystem.js';
import {
  requestTransfer, requestLoan, requestEuropeanTransfer, cancelMarketRequest, acceptMarketOffer,
  rejectMarketOffer, counterOfferWage, renewCurrentContract, getRecentFormAverage,
} from '../career/TransferMarket.js';
import {
  MAX_TRAININGS_PER_DAY, createNewPlayerCareer, loadPlayerCareer, savePlayerCareer, deletePlayerCareer,
  exportCareerJSON, importCareerJSON, getNextFixture, simulateNextFixture,
  startNextPlayerSeason, getSeasonWindowInfo, getFixtureMonth,
  parseISODate, formatCareerDate, daysBetweenISO, getDailyTrainingState,
  getMatchdayStatus, buildSubstituteScoreline, getCalendarMonthGrid, advanceCareerDay, advanceToNextMatchDay,
} from '../career/CareerSave.js';
import {
  NARRATIVE_METERS, ensureNarrativeState, evaluateNarrativeTrigger,
  popPendingMilestone, retirePlayerCareer, isClassicMatch, getCareerPhase,
  enterCoachEpilogue, applyCoachTactics, simulateCoachFixture, advanceCoachSeason,
} from '../career/NarrativeSystem.js';
import { playCinematic, renderLegacyScreen } from './CinematicEngine.js';
import {
  LIFESTYLE_ITEMS, SPONSOR_DEALS, AGENT_TIERS,
  ensureOffPitchState, getOffPitchBonuses, buyLifestyleItem,
  signSponsorDeal, setAgentTier, negotiateGoalBonus, getSocialSponsorDiscount,
} from '../career/OffPitchSystem.js';
import {
  SKILL_ARCHETYPES, MAX_SKILL_RESPECS, ensureSkillTreeState,
  unlockSkillNode, changeTacticalRole, getRespecCostK, respecSkillTree,
} from '../career/SkillTree.js';
import {
  ensureEcosystemState, getSquadStatusLabel, getLeagueLeaderboards,
  getRivalryInfo, getTeamChemistryBonus, trainWithTeammate, assignMentor,
} from '../career/LeagueEcosystem.js';
import {
  ensureNationalTeamState, playNationalFixture, checkFifaCalendarConflict,
} from '../career/NationalTeam.js';
import {
  ensureContinentalState, getContinentalCupInfo, playContinentalTie, getEuropeanEliteStatus,
} from '../career/ContinentalCups.js';
import {
  GOAL_TEMPLATES, ensureLongTermGoals, addCustomCareerGoal, removeCareerGoal,
} from '../career/CareerGoals.js';
import { coopCareerClient } from '../career/CoopCareerClient.js';
import { getNextWeeklyStop } from '../career/CareerLoop.js';
import { openTrainingMinigame } from './InteractiveTraining.js';
import { openKeyMomentsMatch, openInteractiveSimMatch } from './InteractiveMatchDay.js';
import { renderWealthTabHTML, bindWealthLiveInputs, createWealthActions } from './WealthUI.js';
import { wrapTurntableHTML, bindAllTurntables, updateTurntableFaces } from './Turntable.js';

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
  const fitted = ap.shirtFit === 'fitted';
  const face = FACE_PRESETS[ap.facePreset ?? 1] || FACE_PRESETS[0];
  const number = draftOrPlayer.number || 10;
  const hScale = 0.95 + (((draftOrPlayer.heightCm || 178) - 162) / 40) * 0.10;
  const gid = `hg_${Math.random().toString(36).slice(2, 7)}`;

  const zoom = opts.zoom || 'body';
  const viewBox = zoom === 'face' ? '66 20 88 94' : zoom === 'tattoo' ? '44 92 92 100' : zoom === 'boots' ? '64 234 92 54' : '0 0 220 302';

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
  const chestTat = tat === 'full_tribal' || (['japanese', 'tribal', 'lion_crown', 'wolf_geo', 'wings', 'custom'].includes(tat) && tatZone === 'chest');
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
  } else if (hairStyle === 10) {
    // Cresta Media Alta (Mohawk con laterales degradados)
    hairSVG = `${fadeSides}
      <path d="M85 60 Q84 38 110 36 Q136 38 135 60 Q130 49 110 48 Q90 49 85 60 Z" fill="url(#fade_${gid})" opacity="0.62"/>
      <path d="M98 46 Q99 21 106 16 Q110 25 113 13 Q118 24 123 19 Q124 34 122 46 Z" fill="url(#${gid})"/>
      <path d="M104 42 Q108 24 114 20 M113 42 Q117 27 121 24" stroke="${hairSheen}" stroke-width="1.6" fill="none" stroke-linecap="round" opacity="0.58"/>
      ${hiStreaks}`;
  } else if (hairStyle === 11) {
    // Rizos Textura Fade
    hairSVG = `${fadeSides}
      <path d="M85 60 Q85 38 110 36 Q135 38 135 60 Q130 49 110 47 Q90 49 85 60 Z" fill="url(#fade_${gid})" opacity="0.55"/>
      <g fill="${hairBase}">
        <circle cx="94" cy="36" r="7"/><circle cx="103" cy="29" r="7.5"/><circle cx="113" cy="28" r="8"/>
        <circle cx="123" cy="32" r="7.2"/><circle cx="128" cy="40" r="6"/><circle cx="90" cy="42" r="5.5"/>
        <circle cx="108" cy="37" r="6.8"/><circle cx="119" cy="39" r="6.4"/>
      </g>
      <g fill="${hasHi ? hairHi : hairSheen}" opacity="${hasHi ? '0.68' : '0.26'}">
        <circle cx="102" cy="28" r="3.4"/><circle cx="114" cy="26" r="3.8"/><circle cx="123" cy="31" r="3.2"/>
      </g>`;
  } else if (hairStyle === 12) {
    // Buzz Cut Naval (al ras con línea frontal cuadrada)
    hairSVG = `<path d="M86 58 Q85 36 110 35 Q135 36 134 58 L131 46 L89 46 Z" fill="url(#fade_${gid})" opacity="0.72"/>
      <path d="M88 46 L132 46" stroke="${hairBase}" stroke-width="1.6" opacity="0.55"/>
      <path d="M90 52 Q110 44 130 52" stroke="${hairSheen}" stroke-width="0.9" fill="none" stroke-dasharray="1.2 2" opacity="0.28"/>`;
  } else if (hairStyle === 13) {
    // Afro Redondo Clásico
    hairSVG = `<circle cx="110" cy="43" r="34" fill="${hairBase}"/>
      <g fill="${hairBase}">
        <circle cx="80" cy="48" r="10"/><circle cx="86" cy="29" r="10"/><circle cx="102" cy="19" r="10.5"/>
        <circle cx="119" cy="19" r="10.5"/><circle cx="134" cy="29" r="10"/><circle cx="140" cy="48" r="10"/>
      </g>
      <g fill="${hairSheen}" opacity="0.2">
        <circle cx="96" cy="24" r="5"/><circle cx="111" cy="20" r="5.8"/><circle cx="126" cy="25" r="4.8"/>
      </g>${hiStreaks}`;
  } else if (hairStyle === 14) {
    // Locs Cortos Caídos
    hairSVG = `${fadeSides}
      <path d="M85 56 Q85 32 110 30 Q135 32 135 56 Q128 46 110 46 Q92 46 85 56 Z" fill="${hairBase}"/>
      <g stroke="${hairBase}" stroke-width="5" stroke-linecap="round">
        <path d="M89 42 Q84 52 84 61"/><path d="M96 36 Q93 48 93 58"/><path d="M104 34 Q103 45 103 55"/>
        <path d="M111 33 Q111 45 110 56"/><path d="M118 34 Q119 46 119 56"/><path d="M125 36 Q128 48 128 58"/><path d="M131 42 Q136 52 136 61"/>
      </g>
      <g stroke="${hasHi ? hairHi : hairSheen}" stroke-width="1.4" stroke-dasharray="2 4" opacity="0.62">
        <path d="M96 38 L94 55"/><path d="M111 36 L110 54"/><path d="M125 38 L127 55"/>
      </g>`;
  } else if (hairStyle === 15) {
    // Coleta Alta Nórdica
    hairSVG = `<path d="M112 29 Q138 24 147 52 Q149 70 142 82 Q138 66 135 50 Q129 36 110 33 Z" fill="url(#${gid})"/>
      <rect x="106" y="29" width="12" height="4.5" rx="2" fill="${kit.accent || '#eab308'}"/>
      <path d="M84 60 Q83 32 110 30 Q137 32 136 60 Q130 47 110 46 Q90 47 84 60 Z" fill="url(#${gid})"/>
      <path d="M90 46 Q104 31 112 31 M130 46 Q116 31 112 31 M100 45 Q107 34 112 31 M120 45 Q113 34 112 31" stroke="${hairSheen}" stroke-width="1.4" fill="none" opacity="0.52"/>
      ${hiStreaks}`;
  } else if (hairStyle === 16) {
    // Raya Media Cortina (Curtains 90s)
    hairSVG = `<path d="M84 62 Q82 32 110 29 Q138 32 136 62 Q131 49 110 48 Q89 49 84 62 Z" fill="url(#${gid})"/>
      <path d="M110 29 Q94 27 83 54 Q93 47 109 49 Z" fill="${hairBase}"/>
      <path d="M110 29 Q126 27 137 54 Q127 47 111 49 Z" fill="${hairBase}"/>
      <path d="M110 30 L110 48" stroke="${skinLit}" stroke-width="1.8" stroke-linecap="round" opacity="0.82"/>
      <path d="M105 33 Q92 36 86 50 M115 33 Q128 36 134 50" stroke="${hairSheen}" stroke-width="1.6" fill="none" opacity="0.5"/>
      ${hiStreaks}`;
  } else if (hairStyle === 17) {
    // Mullet Deportivo
    hairSVG = `<path d="M80 62 L75 88 Q82 91 88 80 L88 58 Z M140 62 L145 88 Q138 91 132 80 L132 58 Z" fill="url(#${gid})"/>
      ${fadeSides}
      <path d="M86 52 Q84 28 110 26 Q136 28 134 52 Q122 44 110 44 Q98 44 86 52 Z" fill="${hairBase}"/>
      <path d="M92 39 Q104 26 118 33 Q126 30 132 42" stroke="${hairSheen}" stroke-width="1.8" fill="none" stroke-linecap="round" opacity="0.52"/>
      ${hiStreaks}`;
  } else if (hairStyle === 18) {
    // Corte Retro Clásico (redondeado con flequillo parejo)
    hairSVG = `<path d="M81 60 Q79 26 110 25 Q141 26 139 60 L136 53 Q110 48 84 53 Z" fill="url(#${gid})"/>
      <path d="M85 45 Q110 38 135 45" stroke="${hairSheen}" stroke-width="2" fill="none" opacity="0.36"/>
      <path d="M85 52 L135 52" stroke="${hairBase}" stroke-width="1.2" opacity="0.45"/>
      ${hairStrands(hairSheen, 0.42)}`;
  } else if (hairStyle === 19) {
    // Largo con Cinta
    hairSVG = `<path d="M77 68 Q73 28 110 26 Q147 28 143 68 L149 98 Q138 99 133 88 L134 56 Q110 46 86 56 L87 88 Q82 99 71 98 Z" fill="url(#${gid})"/>
      <path d="M82 54 Q77 80 76 95 M138 54 Q143 80 144 95" stroke="${hairSheen}" stroke-width="1.7" fill="none" opacity="0.46"/>
      <path d="M83 47 Q110 41 137 47 L137 52.5 Q110 46.5 83 52.5 Z" fill="${hbColor || kit.accent || '#f8fafc'}" stroke="rgba(0,0,0,0.22)" stroke-width="0.6"/>
      ${hiStreaks}`;
  } else if (hairStyle === 20) {
    // Fade Alto Perfilado
    hairSVG = `<path d="M86 58 Q85 40 110 38 Q135 40 134 58 Q129 48 110 47 Q91 48 86 58 Z" fill="url(#fade_${gid})" opacity="0.34"/>
      <path d="M89 45 L91 27 Q110 21 129 27 L131 45 Q110 41 89 45 Z" fill="${hairBase}"/>
      <path d="M90 45 L130 45" stroke="${skinLit}" stroke-width="1.2" opacity="0.42"/>
      <path d="M95 34 Q110 26 125 34" stroke="${hairSheen}" stroke-width="1.8" fill="none" opacity="0.44"/>
      ${hiStreaks}`;
  } else if (hairStyle === 21) {
    // Trenzas Pegadas (Cornrows)
    hairSVG = `<path d="M84 58 Q83 32 110 30 Q137 32 136 58 Q130 46 110 46 Q90 46 84 58 Z" fill="${skinShade}" opacity="0.42"/>
      <g stroke="${hairBase}" stroke-width="4.2" stroke-linecap="round">
        <path d="M89 51 Q90 36 96 31"/><path d="M96 47 Q98 33 102 29"/><path d="M103 46 Q104 32 106 29"/>
        <path d="M110 46 Q110 32 110 28"/><path d="M117 46 Q116 32 114 29"/><path d="M124 47 Q122 33 118 29"/><path d="M131 51 Q130 36 124 31"/>
      </g>
      <g stroke="${hasHi ? hairHi : hairSheen}" stroke-width="1.15" stroke-dasharray="2 2.5" opacity="0.65">
        <path d="M96 46 Q98 33 102 29"/><path d="M110 46 L110 28"/><path d="M124 47 Q122 33 118 29"/>
      </g>`;
  } else if (hairStyle === 22) {
    // Peinado Hacia Atrás (Slick back)
    hairSVG = `${fadeSides}
      <path d="M84 60 Q82 32 110 25 Q138 32 136 60 Q130 47 110 45 Q90 47 84 60 Z" fill="url(#${gid})"/>
      <path d="M90 44 Q110 22 130 44" stroke="${hairSheen}" stroke-width="2.4" fill="none" stroke-linecap="round" opacity="0.45"/>
      <path d="M96 42 Q105 29 112 28 M124 42 Q115 29 112 28 M103 43 Q108 32 112 31 M117 43 Q112 32 112 31" stroke="${hairSheen}" stroke-width="1.25" fill="none" opacity="0.42"/>
      ${hiStreaks}`;
  } else if (hairStyle === 23) {
    // Copete Lateral Clásico
    hairSVG = `${fadeSides}
      <path d="M85 60 Q83 34 110 32 Q137 34 135 60 Q130 48 110 46 Q90 48 85 60 Z" fill="url(#${gid})"/>
      <path d="M88 47 Q94 21 124 22 Q135 28 134 45 Q116 39 88 47 Z" fill="${hairBase}"/>
      <path d="M92 38 Q106 23 128 31 M98 42 Q112 29 130 37" stroke="${hairSheen}" stroke-width="1.65" fill="none" stroke-linecap="round" opacity="0.52"/>
      ${hiStreaks}`;
  } else if (hairStyle === 24) {
    // Flequillo Texturizado (French Crop)
    hairSVG = `${fadeSides}
      <path d="M85 58 Q85 33 110 31 Q135 33 135 58 Q131 48 110 46 Q89 48 85 58 Z" fill="url(#fade_${gid})" opacity="0.55"/>
      <path d="M87 48 L91 31 Q110 26 129 31 L133 48 L127 52 L122 47 L116 53 L110 48 L104 53 L98 47 L93 52 Z" fill="${hairBase}"/>
      <path d="M94 35 Q109 30 126 35 M98 41 Q110 37 122 41" stroke="${hairSheen}" stroke-width="1.4" fill="none" opacity="0.48"/>
      ${hiStreaks}`;
  } else if (hairStyle === 25) {
    // Dreads Largos Caídos
    hairSVG = `<path d="M83 58 Q82 28 110 26 Q138 28 137 58 Z" fill="${hairBase}"/>
      <g stroke="${hairBase}" stroke-width="5.2" stroke-linecap="round">
        <path d="M84 44 Q74 68 74 96"/><path d="M91 36 Q81 62 82 94"/><path d="M98 32 Q90 54 89 72"/>
        <path d="M136 44 Q146 68 146 96"/><path d="M129 36 Q139 62 138 94"/><path d="M122 32 Q130 54 131 72"/>
      </g>
      <g stroke="${hasHi ? hairHi : hairSheen}" stroke-width="1.35" stroke-dasharray="3 3.5" opacity="0.6">
        <path d="M84 46 Q74 70 74 94"/><path d="M136 46 Q146 70 146 94"/>
      </g>
      <rect x="72" y="84" width="5.5" height="3.2" rx="1" fill="#eab308"/>
      <rect x="142.5" y="84" width="5.5" height="3.2" rx="1" fill="#eab308"/>`;
  } else if (hairStyle === 26) {
    // Rapado Frontal Triángulo (icónico 2002)
    hairSVG = `<path d="M86 56 Q87 38 110 38 Q133 38 134 56 Q123 48 110 48 Q97 48 86 56 Z" fill="url(#fade_${gid})" opacity="0.18"/>
      <path d="M97 50 Q110 37 123 50 Z" fill="${hairBase}"/>
      <path d="M100 48 Q110 41 120 48" stroke="${hairSheen}" stroke-width="1.3" fill="none" opacity="0.34"/>`;
  } else if (hairStyle === 27) {
    // Rizos con Flequillo
    hairSVG = `${fadeSides}
      <path d="M84 58 Q84 36 110 34 Q136 36 136 58 Q130 48 110 47 Q90 48 84 58 Z" fill="url(#fade_${gid})" opacity="0.48"/>
      <g fill="${hairBase}">
        <circle cx="91" cy="48" r="5.5"/><circle cx="99" cy="46" r="6"/><circle cx="109" cy="47" r="6.2"/>
        <circle cx="119" cy="46" r="6"/><circle cx="128" cy="48" r="5.5"/>
        <circle cx="95" cy="36" r="7"/><circle cx="106" cy="31" r="8"/><circle cx="118" cy="33" r="7.5"/><circle cx="127" cy="39" r="6.2"/>
      </g>
      <g fill="${hasHi ? hairHi : hairSheen}" opacity="${hasHi ? '0.72' : '0.26'}">
        <circle cx="99" cy="45" r="2.8"/><circle cx="110" cy="46" r="3"/><circle cx="118" cy="33" r="3.4"/>
      </g>`;
  } else if (hairStyle === 28) {
    // Militar Degradado (High & Tight)
    hairSVG = `<path d="M86 58 Q86 38 110 36 Q134 38 134 58 Q130 48 110 47 Q90 48 86 58 Z" fill="url(#fade_${gid})" opacity="0.28"/>
      <rect x="93" y="30" width="34" height="16" rx="4" fill="${hairBase}"/>
      <path d="M95 34 L125 34" stroke="${hairSheen}" stroke-width="1.6" opacity="0.32"/>
      <path d="M93 45 L127 45" stroke="${skinLit}" stroke-width="1.1" opacity="0.35"/>`;
  } else if (hairStyle === 29) {
    // Melena Ondulada
    hairSVG = `<path d="M77 66 Q72 24 110 22 Q148 24 143 66 Q149 78 143 90 Q147 97 137 98 Q133 88 135 76 Q137 62 132 52 Q110 45 88 52 Q83 62 85 76 Q87 88 83 98 Q73 97 77 90 Q71 78 77 66 Z" fill="url(#${gid})"/>
      <path d="M82 54 Q76 68 81 80 Q76 89 80 95 M138 54 Q144 68 139 80 Q144 89 140 95" stroke="${hairSheen}" stroke-width="1.6" fill="none" opacity="0.48"/>
      <path d="M88 38 Q99 27 110 31 Q121 27 132 38" stroke="${hairSheen}" stroke-width="1.5" fill="none" opacity="0.44"/>
      ${hiStreaks}`;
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

  return `
    <svg class="pc-avatar-svg${zoom === 'face' ? ' is-face' : zoom === 'tattoo' ? ' is-tattoo' : zoom === 'boots' ? ' is-boots' : ''}" viewBox="${viewBox}" aria-label="Vista previa del jugador">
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
        ${showArmTatL ? (tat === 'custom' && customTat ? customImg(armX_L + 1, 122, armW - 2, 42) : renderTattooMotif(tat, tatInk, armX_L + 1, 122, armW - 2, 40, `${gid}l`) + (tat !== 'custom' && customTat && (tatZone === 'arm_l' || tatZone === 'both_arms') ? customImg(armX_L + 1, 122, armW - 2, 40) : '')) : ''}
        ${showArmTatR ? (tat === 'custom' && customTat ? customImg(armX_R + 1, 122, armW - 2, 42) : renderTattooMotif(tat, tatInk, armX_R + 1, 122, armW - 2, 40, `${gid}r`) + (tat !== 'custom' && customTat && (tatZone === 'arm_r' || tatZone === 'both_arms') ? customImg(armX_R + 1, 122, armW - 2, 40) : '')) : ''}
        ${wLeft ? `<rect x="${armX_L - 0.5}" y="${168 - wH}" width="${armW + 1}" height="${wH}" rx="2.5" fill="${wristCol}" stroke="rgba(0,0,0,0.22)" stroke-width="0.6"/>` : ''}
        ${wRight ? `<rect x="${armX_R - 0.5}" y="${168 - wH}" width="${armW + 1}" height="${wH}" rx="2.5" fill="${wristCol}" stroke="rgba(0,0,0,0.22)" stroke-width="0.6"/>` : ''}
        <!-- Manos -->
        <ellipse cx="${armX_L + armW / 2}" cy="176" rx="${armW * 0.36}" ry="6.5" fill="${skin}"/>
        <ellipse cx="${armX_R + armW / 2}" cy="176" rx="${armW * 0.36}" ry="6.5" fill="${skin}"/>
        <!-- Mangas -->
        <rect x="${armX_L - 1.5}" y="98" width="${armW + 3}" height="${isLong ? 62 : sleeveStyle === 'fitted_short' ? 24 : 29}" rx="6" fill="${kit.shirt}"/>
        <rect x="${armX_R - 1.5}" y="98" width="${armW + 3}" height="${isLong ? 62 : sleeveStyle === 'fitted_short' ? 24 : 29}" rx="6" fill="${kit.shirt}"/>
        ${!isLong ? `<rect x="${armX_L - 1.5}" y="${sleeveStyle === 'fitted_short' ? 119 : 124}" width="${armW + 3}" height="3" fill="${kit.accent}" opacity="0.88"/>
        <rect x="${armX_R - 1.5}" y="${sleeveStyle === 'fitted_short' ? 119 : 124}" width="${armW + 3}" height="3" fill="${kit.accent}" opacity="0.88"/>` : ''}
        <!-- Piernas -->
        <rect x="85" y="198" width="21" height="66" rx="7" fill="url(#skin_${gid})"/>
        <rect x="114" y="198" width="21" height="66" rx="7" fill="url(#skin_${gid})"/>
        ${calfTat ? (tat === 'custom' && customTat ? `${customImg(86, 212, 19, 30)}${customImg(115, 212, 19, 30)}` : `${renderTattooMotif(tat, tatInk, 87, 212, 17, 28, `${gid}cl`)}${renderTattooMotif(tat, tatInk, 116, 212, 17, 28, `${gid}cr`)}`) : ''}
        <!-- Medias -->
        <rect x="84" y="${sockTopY}" width="23" height="${264 - sockTopY}" rx="4" fill="${kit.socks || kit.shirt}"/>
        <rect x="113" y="${sockTopY}" width="23" height="${264 - sockTopY}" rx="4" fill="${kit.socks || kit.shirt}"/>
        <rect x="84" y="${sockTopY}" width="23" height="3.5" fill="${kit.accent}" opacity="0.85"/>
        <rect x="113" y="${sockTopY}" width="23" height="3.5" fill="${kit.accent}" opacity="0.85"/>
        ${sockStyle === 'taped' ? `<rect x="83" y="246" width="25" height="6" fill="#f8fafc"/><rect x="112" y="246" width="25" height="6" fill="#f8fafc"/>` : ''}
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
        <!-- Suela -->
        <path d="M77 272 h31 v3.5 q0 2.5 -4 2.5 h-25 q-3 0 -2 -6 z" fill="${soleCol}"/>
        <path d="M112 272 h31 q-1 6 -4 6 h-25 q-2 0 -2 -6 z" fill="${soleCol}"/>
        <!-- Pantalón -->
        <rect x="79" y="168" width="62" height="38" rx="6" fill="${kit.shorts}"/>
        <line x1="110" y1="184" x2="110" y2="206" stroke="rgba(0,0,0,0.34)" stroke-width="3"/>
        <rect x="79" y="168" width="62" height="4" fill="${kit.accent}" opacity="0.45"/>
        <!-- Camiseta con sombreado realista -->
        <path d="M${torsoX} 96 h${torsoW} l-3.5 76 h-${torsoW - 7} z" fill="url(#kit_${gid})"/>
        <path d="M${torsoX + 8} 102 Q110 116 ${torsoX + torsoW - 8} 102" stroke="rgba(255,255,255,0.12)" stroke-width="2.5" fill="none"/>
        <rect x="${torsoX + 4}" y="96" width="${torsoW - 8}" height="8" rx="3" fill="${kit.accent}" opacity="0.88"/>
        <path d="M98 96 q12 12 24 0" fill="${armBaseL === skin ? skin : kit.shirt}" opacity="0.92"/>
        ${chestTat ? (tat === 'custom' && customTat ? customImg(96, 100, 28, 20) : renderTattooMotif(tat, tatInk, 98, 99, 24, 15, `${gid}ch`)) : ''}
        <text x="110" y="149" text-anchor="middle" fill="${kit.accent || '#ffffff'}" font-size="29" font-weight="900" font-family="system-ui,sans-serif" opacity="0.94" style="filter:drop-shadow(0 1px 2px rgba(0,0,0,0.45))">${number}</text>
        <!-- Cuello esculpido y tatuaje -->
        <rect x="99" y="82" width="22" height="17" rx="5" fill="url(#skin_${gid})"/>
        <path d="M99 88 q11 8 22 0 v-6 h-22 z" fill="${skinDeep}" opacity="0.34"/>
        ${neckTat ? (tat === 'custom' && customTat ? customImg(99, 85, 22, 11) : renderTattooMotif(tat, tatInk, 99, 86, 22, 10, `${gid}nk`)) : ''}
        <!-- Orejas -->
        <ellipse cx="${faceX - 2.2}" cy="66.5" rx="3.8" ry="6.2" fill="${skinShade}"/>
        <ellipse cx="${faceX - 2.2}" cy="66.5" rx="1.9" ry="3.6" fill="${skinDeep}" opacity="0.45"/>
        <ellipse cx="${faceX + jawW + 2.2}" cy="66.5" rx="3.8" ry="6.2" fill="${skinShade}"/>
        <ellipse cx="${faceX + jawW + 2.2}" cy="66.5" rx="1.9" ry="3.6" fill="${skinDeep}" opacity="0.45"/>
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
        <!-- Nariz esculpida -->
        <path d="M109.5 64.5 l-1.5 9.2 q2 1.6 4.2 0" stroke="${skinDeep}" stroke-width="1.15" fill="none" stroke-linecap="round" opacity="0.65"/>
        <line x1="110.2" y1="64" x2="110" y2="71.5" stroke="${skinLit}" stroke-width="1.4" opacity="0.55"/>
        <!-- Labios -->
        <path d="M103 80.5 q7 -1.8 14 0 q-7 4.4 -14 0 z" fill="${shadeHex(skin, -0.28)}" opacity="0.76"/>
        <path d="M104 80.6 q6 1.2 12 0" stroke="${shadeHex(skin, -0.45)}" stroke-width="0.9" fill="none"/>
        ${browSVG}
        ${detailSVG}
        ${faceAccSVG}
        ${hairSVG}
        ${headbandSVG}
      </g>
    </svg>
  `;
}

/** Vista trasera realista del futbolista (espalda con nombre, dorsal, peinado trasero, gemelos y botas). */
export function renderPlayerBackSVG(draftOrPlayer, club, opts = {}) {
  const ap = draftOrPlayer?.appearance || {};
  const kit = club?.home || { shirt: '#0ea5e9', accent: '#f8fafc', shorts: '#0f172a', socks: '#0ea5e9' };
  const skin = ap.skin || '#d4a373';
  const skinShade = shadeHex(skin, -0.22);
  const hairBase = ap.hairColor || '#161311';
  const hairHi = shadeHex(hairBase, 0.25);
  const hairStyle = ap.hairStyle ?? 1;
  const bootP = ap.bootPrimary || '#06b6d4';
  const bootA = ap.bootAccent || '#f8fafc';
  const build = ap.build || 'athletic';
  const sx = build === 'lean' ? 0.94 : build === 'strong' ? 1.07 : build === 'stocky' ? 1.13 : 1.0;
  const number = esc(draftOrPlayer?.shirtNumber ?? draftOrPlayer?.number ?? 10);
  const rawName = String(draftOrPlayer?.short || draftOrPlayer?.name || 'JUGADOR').trim().split(/\s+/).pop() || 'JUGADOR';
  const backName = esc(rawName.toUpperCase().slice(0, 12));
  const tat = ap.tattoo || 'none';
  const tatInk = ap.tattooInk || '#111827';
  const tatZone = ap.tattooZone || 'arm_l';
  const customTat = ap.customTattoo || '';
  const hasCalfTat = tat === 'calf' || tat === 'full_tribal' || (tatZone === 'calf' && tat !== 'none');
  const zoom = opts.zoom || 'body';
  const viewBox = zoom === 'face' ? '66 20 88 94' : zoom === 'tattoo' ? '44 92 92 100' : zoom === 'boots' ? '64 234 92 54' : '0 0 220 302';
  const isLong = [3, 13, 15, 19, 20, 24, 27].includes(hairStyle);
  const hasBun = hairStyle === 7 || hairStyle === 23;
  const hasBackFade = (ap.hairFade ?? 0.45) > 0.2 && !isLong;
  return `
    <svg class="pc-avatar-svg${zoom === 'face' ? ' is-face' : zoom === 'tattoo' ? ' is-tattoo' : zoom === 'boots' ? ' is-boots' : ''}" viewBox="${viewBox}" aria-label="Vista trasera del jugador">
      <ellipse cx="110" cy="285" rx="46" ry="8" fill="rgba(0,0,0,0.42)"/>
      <g transform="translate(110 282) scale(${sx} 1) translate(-110 -282)">
        <!-- Piernas y gemelos -->
        <rect x="83" y="200" width="21" height="58" rx="6" fill="${skin}"/>
        <rect x="116" y="200" width="21" height="58" rx="6" fill="${skin}"/>
        ${hasCalfTat ? (tat === 'custom' && customTat
          ? `<image href="${customTat}" x="116" y="210" width="20" height="24" preserveAspectRatio="xMidYMid slice" opacity="0.88"/>`
          : `<path d="M120 212 q6 8 0 16 q6 6 12 0 q-4 -10 0 -16 z" fill="${tatInk}" opacity="0.62"/>`) : ''}
        <!-- Medias -->
        <rect x="82" y="228" width="23" height="36" rx="4" fill="${kit.socks}"/>
        <rect x="115" y="228" width="23" height="36" rx="4" fill="${kit.socks}"/>
        <rect x="82" y="232" width="23" height="4" fill="${kit.accent}" opacity="0.85"/>
        <rect x="115" y="232" width="23" height="4" fill="${kit.accent}" opacity="0.85"/>
        <!-- Talones botas -->
        <rect x="81" y="260" width="25" height="16" rx="6" fill="${bootP}"/>
        <rect x="114" y="260" width="25" height="16" rx="6" fill="${bootP}"/>
        <rect x="89" y="262" width="9" height="10" rx="2" fill="${bootA}" opacity="0.9"/>
        <rect x="122" y="262" width="9" height="10" rx="2" fill="${bootA}" opacity="0.9"/>
        <!-- Shorts trasero -->
        <rect x="78" y="168" width="64" height="39" rx="6" fill="${kit.shorts}"/>
        <line x1="110" y1="184" x2="110" y2="207" stroke="rgba(0,0,0,0.34)" stroke-width="3"/>
        <rect x="78" y="168" width="64" height="4" fill="${kit.accent}" opacity="0.5"/>
        <!-- Brazos traseros -->
        <rect x="59" y="102" width="18" height="62" rx="8" fill="${skin}"/>
        <rect x="143" y="102" width="18" height="62" rx="8" fill="${skin}"/>
        <rect x="57" y="96" width="22" height="28" rx="6" fill="${kit.shirt}"/>
        <rect x="141" y="96" width="22" height="28" rx="6" fill="${kit.shirt}"/>
        <!-- Camiseta espalda con NOMBRE + DORSAL -->
        <path d="M74 96 h72 l-4 76 h-64 z" fill="${kit.shirt}" stroke="rgba(0,0,0,0.22)" stroke-width="1"/>
        <rect x="76" y="96" width="68" height="6" rx="2" fill="${kit.accent}" opacity="0.88"/>
        <text x="110" y="118" text-anchor="middle" fill="${kit.accent || '#ffffff'}" font-size="9.5" font-weight="900" font-family="Barlow Condensed, system-ui, sans-serif" letter-spacing="0.8">${backName}</text>
        <text x="110" y="156" text-anchor="middle" fill="${kit.accent || '#ffffff'}" font-size="40" font-weight="900" font-family="Barlow Condensed, system-ui, sans-serif">${number}</text>
        <!-- Cuello trasero -->
        <rect x="98" y="80" width="24" height="19" rx="5" fill="${skinShade}"/>
        <!-- Orejas -->
        <ellipse cx="83" cy="66" rx="3.8" ry="6" fill="${skinShade}"/>
        <ellipse cx="137" cy="66" rx="3.8" ry="6" fill="${skinShade}"/>
        <!-- Nuca / cabeza trasera -->
        <rect x="85" y="37" width="50" height="53" rx="22" fill="${skin}"/>
        <!-- Cabello trasero -->
        <path d="M84 62 Q82 32 110 30 Q138 32 136 62 Q132 76 110 78 Q88 76 84 62 Z" fill="${hairBase}"/>
        ${hasBackFade ? `<path d="M87 68 Q110 82 133 68 L131 78 Q110 86 89 78 Z" fill="${skin}" opacity="0.48"/>` : ''}
        <path d="M92 44 Q110 34 128 44" stroke="${hairHi}" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.42"/>
        ${isLong ? `<path d="M84 58 L80 96 Q110 104 140 96 L136 58 Z" fill="${hairBase}"/><path d="M92 64 L90 92 M110 62 L110 96 M128 64 L130 92" stroke="${hairHi}" stroke-width="1.4" opacity="0.35"/>` : ''}
        ${hasBun ? `<circle cx="110" cy="54" r="10.5" fill="${hairBase}" stroke="${hairHi}" stroke-width="1.2"/>` : ''}
        <text x="110" y="297" text-anchor="middle" font-size="8.5" font-weight="800" fill="rgba(226,232,240,0.72)">ESPALDA · #${number}</text>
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
    const z = ui.state.pcZoom || 'body';
    updateTurntableFaces(
      document.getElementById('pc-preview-stage'),
      'pc_player',
      renderPlayerAvatarSVG(draft, club, { zoom: z }),
      renderPlayerBackSVG(draft, club, { zoom: z }),
    );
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

  const club = getTeam(draft.clubId) || TEAMS[0];
  const posDef = CAREER_POSITIONS.find((p) => p.id === draft.pos) || CAREER_POSITIONS[0];
  const roles = ROLE_STYLE_MAP[draft.pos] || ROLE_STYLE_MAP.CAM;
  const previewOvr = editingCareer ? editingCareer.player.ovr : computePlayerOvr(posDef.base, posDef.id);
  const clubIdx = Math.max(0, TEAMS.findIndex((t) => t.id === draft.clubId));

  const tabHtml = tab === 'identidad' ? `
    <div class="pc-grid2">
      <label class="cr-field">NOMBRE DEL JUGADOR
        <input type="text" maxlength="24" value="${esc(draft.name)}" data-input="setName">
      </label>
      <label class="cr-field">DORSAL (1–99)
        <input type="number" min="1" max="99" value="${draft.number}" data-input="setNumber">
      </label>
    </div>
    ${!editingCareer ? `
    <div class="pc-sec">
      <h4>EQUIPO INICIAL LIBRE</h4>
      <div class="row">
        <span class="row-l">CLUB (${clubIdx + 1}/${TEAMS.length})</span>
        <span class="row-v">
          <button type="button" class="arrow sm" data-act="cycleClub" data-arg="-1">◀</button>
          <b>${esc(club.name)} (${esc(club.country)})</b>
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
      <h4>DISEÑOS DE TATUAJE</h4>
      ${optionChips(TATTOO_OPTIONS, draft.appearance.tattoo, 'setTattoo')}
      <div class="pc-grid2">
        <div><span class="pc-sub">ZONA DEL CUERPO</span>${optionChips(TATTOO_ZONES, draft.appearance.tattooZone, 'setTatZone')}</div>
        <div><span class="pc-sub">COLOR DE TINTA</span>${colorSwatches(TATTOO_INK_COLORS, draft.appearance.tattooInk, 'setTatInk')}</div>
      </div>
    </div>
    <div class="pc-sec">
      <h4>ESTUDIO DE DIBUJO — DIBUJA TU PROPIO TATUAJE</h4>
      <p class="pc-studio-hint">Traza con el ratón o el dedo sobre la piel. Se aplica automáticamente al jugador y se guarda en tu carrera.</p>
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
      <div class="pc-grid2">
        <div><span class="pc-sub">TIPO FÍSICO</span>${optionChips(BUILD_OPTIONS, draft.appearance.build, 'setBuild')}</div>
        <div><span class="pc-sub">ESTILO DE MANGA</span>${optionChips(SLEEVE_STYLES, draft.appearance.sleeveStyle, 'setSleeve')}</div>
      </div>
      <div class="pc-grid2">
        <div><span class="pc-sub">AJUSTE CAMISETA</span>${optionChips(SHIRT_FITS, draft.appearance.shirtFit, 'setFit')}</div>
        <div><span class="pc-sub">ESTILO DE MEDIAS</span>${optionChips(SOCK_STYLES, draft.appearance.sockStyle, 'setSock')}</div>
      </div>
    </div>
    <div class="pc-sec">
      <h4>COLECCIÓN AGILIDAD &amp; DIAMANTE (12 EDICIONES)</h4>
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
      <h4>FIRMA DE CELEBRACIÓN DE GOL</h4>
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
          <button type="button" class="pc-zoom-btn${zoom === 'tattoo' ? ' on' : ''}" data-act="setZoom" data-arg="tattoo">Tatuaje</button>
          <button type="button" class="pc-zoom-btn${zoom === 'boots' ? ' on' : ''}" data-act="setZoom" data-arg="boots">Botas</button>
        </div>
        <div id="pc-preview-stage" class="pc-preview-stage pc-preview-tt">
          ${wrapTurntableHTML('pc_player', renderPlayerAvatarSVG(draft, club, { zoom }), renderPlayerBackSVG(draft, club, { zoom }))}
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
    setTab: (v) => { ui.state.pcCreatorTab = v; if (v === 'tatuajes') ui.state.pcZoom = 'tattoo'; else if (v === 'rostro') ui.state.pcZoom = 'face'; else if (v === 'cuerpo') ui.state.pcZoom = 'boots'; renderPlayerCreator(ui, editingCareer); },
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
    cycleClub: (dir) => {
      const i = (clubIdx + Number(dir) + TEAMS.length) % TEAMS.length;
      draft.clubId = TEAMS[i].id;
      draft.nationality = TEAMS[i].country;
      renderPlayerCreator(ui, editingCareer);
    },
    setPos: (v) => {
      draft.pos = v;
      draft.roleStyle = (ROLE_STYLE_MAP[v] || ['Equilibrado'])[0];
      renderPlayerCreator(ui, editingCareer);
    },
    setRole: (v) => { draft.roleStyle = v; renderPlayerCreator(ui, editingCareer); },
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
    setTattoo: (v) => { draft.appearance.tattoo = v; renderPlayerCreator(ui, editingCareer); },
    setTatZone: (v) => { draft.appearance.tattooZone = v; renderPlayerCreator(ui, editingCareer); },
    setTatInk: (v) => { draft.appearance.tattooInk = v; tatSt.color = v; renderPlayerCreator(ui, editingCareer); },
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
    setFit: (v) => { draft.appearance.shirtFit = v; renderPlayerCreator(ui, editingCareer); },
    setCeleb: (v) => { draft.appearance.celebration = Number(v); renderPlayerCreator(ui, editingCareer); },
    confirm: () => {
      g.audio.ui('ok');
      if (editingCareer) {
        editingCareer.player.name = draft.name.trim() || editingCareer.player.name;
        const pts = editingCareer.player.name.split(/\s+/);
        editingCareer.player.short = pts.length > 1 ? `${pts[0][0]}. ${pts[pts.length - 1]}`.slice(0, 14) : editingCareer.player.name.slice(0, 14);
        editingCareer.player.number = draft.number;
        editingCareer.player.pos = draft.pos;
        editingCareer.player.roleStyle = draft.roleStyle;
        editingCareer.player.foot = draft.foot;
        editingCareer.player.heightCm = draft.heightCm;
        editingCareer.player.appearance = { ...draft.appearance };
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
  bindAllTurntables(document.getElementById('ui'));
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
  const nextObjective = nextFx ? ensureMatchObjective(nextFx, nextFx.week - 1) : null;
  const xpPct = Math.round((p.xp / Math.max(1, p.xpNeed)) * 100);
  const seasonDone = !nextFx;
  const nextIsClassic = nextFx ? isClassicMatch(career.clubId, nextFx.opponentId) : false;

  let bodyHtml = '';

  const region = club.region || 'sa';
  const winInfo = getSeasonWindowInfo(region);
  const canSuggestRetire = p.age >= 36;
  const opHud = ensureOffPitchState(career);
  const loopFlags = (ui.state.loopFlags ||= { offersSeenWeek: -1, preSeenWeek: -1 });
  const nextStop = getNextWeeklyStop(career, loopFlags);
  const dailyTrain = getDailyTrainingState(career);
  const callup = getMatchdayStatus(career, nextFx);
  const curDateLabel = formatCareerDate(career.currentDateISO, true);
  const daysToMatch = nextFx?.dateISO ? Math.max(0, daysBetweenISO(career.currentDateISO, nextFx.dateISO)) : null;
  const matchCountdown = daysToMatch === null ? '' : daysToMatch === 0 ? 'HOY' : daysToMatch === 1 ? 'Mañana' : `En ${daysToMatch} días`;
  const callupTagShort = (st) => (st === 'titular' ? 'T' : st === 'suplente' ? 'S' : st === 'no_citado' ? 'NC' : '');

  if (tab === 'resumen') {
    const pot = getPotentialDisplay(p);
    const nextRivalry = nextFx ? getRivalryInfo(career.clubId, nextFx.opponentId) : null;
    const sum = career.lastSeasonSummary;
    const longGoals = ensureLongTermGoals(career);
    const chem = getTeamChemistryBonus(career);
    bodyHtml = `
      <div class="pc-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.92), rgba(6,10,18,0.55)), url('${PLAYER_CAREER_ASSETS.lockerBanner}')">
        <div class="pc-banner-left">
          <img src="${crestURL(club, 96)}" alt="" class="pc-club-logo">
          <div>
            <h2>${esc(p.name)} <span>#${p.number} · ${p.pos}</span></h2>
            <p>${esc(club.name)} (${esc(club.league || '')}) · Temp. ${career.season} · 📅 <b>${esc(curDateLabel)}</b> · Sem. ${career.week}${career.contract.onLoanFrom ? ` · Cedido (${career.contract.loanWeeksLeft} sem)` : ''} · Química <b>${chem.avgBond}%</b></p>
          </div>
        </div>
        <div class="pc-banner-kpis">
          <div><b>${p.ovr}</b><span>MEDIA</span></div>
          <div><b>${esc(pot.revealed ? pot.value : `${pot.lo}-${pot.hi}`)}</b><span>POT. ${pot.progress}%</span></div>
          <div><b>$${p.marketValue.toFixed(1)}M</b><span>VALOR</span></div>
          <div><b>$${career.contract.wageK}k</b><span>SALARIO/S</span></div>
          <div><b>NV ${p.level}</b><span>${xpPct}% XP</span></div>
        </div>
      </div>

      ${career.coachMode?.active ? `
        <div class="pc-injury" style="border-color:rgba(56,189,248,0.55);background:rgba(12,74,110,0.30);color:#bae6fd;display:flex;justify-content:space-between;align-items:center;gap:10px">
          <span>🎓 Epílogo activo: <b>${career.coachMode.role === 'director' ? 'Director Deportivo' : 'DT'}</b> de ${esc(career.coachMode.clubName)} (Temp. ${career.coachMode.season})</span>
          <button class="btn go" data-act="tab" data-arg="epilogo">ABRIR EPÍLOGO ▶</button>
        </div>
      ` : ''}

      ${sum ? `
        <section class="pc-card" style="margin-bottom:10px;border-left:4px solid #22c55e">
          <h3>RESUMEN TEMP. ${sum.season} (${esc(sum.clubName)})${sum.prevSeason ? ` vs T${sum.prevSeason}` : ''}</h3>
          <div class="pc-mini-stats">
            <span>PJ <b>${sum.apps}${sum.deltas ? ` (${sum.deltas.apps >= 0 ? '+' : ''}${sum.deltas.apps})` : ''}</b></span>
            <span>GOLES <b>${sum.goals}${sum.deltas ? ` (${sum.deltas.goals >= 0 ? '+' : ''}${sum.deltas.goals})` : ''}</b></span>
            <span>ASIST. <b>${sum.assists}${sum.deltas ? ` (${sum.deltas.assists >= 0 ? '+' : ''}${sum.deltas.assists})` : ''}</b></span>
            <span>NOTA <b>★${sum.avgRating || '—'}${sum.deltas ? ` (${sum.deltas.avgRating >= 0 ? '+' : ''}${sum.deltas.avgRating})` : ''}</b></span>
            <span>MEDIA <b>${sum.ovrEnd}${sum.deltas ? ` (${sum.deltas.ovr >= 0 ? '+' : ''}${sum.deltas.ovr})` : ''}</b></span>
          </div>
          <div class="pc-news">${(sum.highlights || []).map((h) => `<p>• ${esc(h)}</p>`).join('')}</div>
        </section>
      ` : ''}

      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>ESTADO Y PRÓXIMO PARTIDO</h3>
          <div class="pc-status-bars">
            <div class="pc-sbar"><span>MORAL</span><i style="width:${p.morale}%;background:#38bdf8"></i><b>${p.morale}%</b></div>
            <div class="pc-sbar"><span>FORMA FÍSICA</span><i style="width:${p.fitness}%;background:${p.fitness < 40 ? '#ef4444' : '#22c55e'}"></i><b>${p.fitness}%</b></div>
          </div>
          <div class="pc-injury" style="border-color:${callup.color};background:rgba(15,23,42,0.72);color:#f8fafc;display:flex;justify-content:space-between;align-items:center;gap:10px;margin:8px 0">
            <div>
              <strong style="color:${callup.color};font-size:13px">${callup.icon} CONVOCATORIA: ${esc(callup.label.toUpperCase())}${callup.code === 'suplente' ? ` · ENTRA AL MIN ${callup.entryMinute}'` : ''}</strong>
              <div style="font-size:12px;color:#cbd5e1;margin-top:2px">${esc(callup.reason)}${callup.minutesExpect > 0 ? ` · ~${callup.minutesExpect} min previstos` : ''}</div>
            </div>
            <span style="font-size:11px;font-weight:700;padding:4px 8px;border:1px solid ${callup.color};color:${callup.color};border-radius:6px;white-space:nowrap">${dailyTrain.used}/${dailyTrain.max} ENTREN. HOY</span>
          </div>
          ${canSuggestRetire ? `
            <div class="pc-injury" style="border-color:rgba(245,158,11,0.55);background:rgba(120,53,15,0.28);color:#fde68a;display:flex;justify-content:space-between;align-items:center;gap:10px">
              <span>🏁 ${p.age >= 38 ? 'Tu leyenda ha llegado a la cima' : 'Recta final de carrera'} (${p.age} años). ¿Anunciar retiro?</span>
              <button class="btn warn" data-act="retirePlayer">VER LEGADO</button>
            </div>
          ` : ''}
          ${p.injuryWeeks > 0 ? `<div class="pc-injury">🚑 LESIONADO: ${esc(p.injuryName)} (${p.injuryWeeks} sem)</div>` : ''}
          ${nextFx ? `
            <div class="pc-next-match">
              <div>
                <strong>${esc(nextFx.dateLabel || formatCareerDate(nextFx.dateISO, true))} · ${matchCountdown}${nextRivalry ? ` · 🔥 ${esc(nextRivalry.name)}` : nextIsClassic ? ' · 🔥 CLÁSICO' : ''}</strong>
                <p>S${nextFx.week} · ${nextFx.home ? 'LOCAL' : 'VISITA'} vs <b>${esc(nextFx.opponentName)}</b> (${nextFx.opponentOvr})${nextRivalry ? ` · Presión ${nextRivalry.pressure}%` : ''}</p>
              </div>
              <div class="pc-next-btns">
                ${callup.code === 'no_citado' ? `
                  <button class="btn warn" data-act="simMatch">SIMULAR PARTIDO (NO CITADO)</button>
                ` : `
                  <button class="btn go" data-act="playMatch">${callup.code === 'suplente' ? `ENTRAR AL MIN ${callup.entryMinute}' (SUPLENTE) ▶` : 'JUGAR 3D COMPLETO ▶'}</button>
                  <button class="btn eu-btn" data-act="playMoments">MOMENTOS CLAVE ⚡</button>
                  <button class="btn" data-act="playLiveSim">SIM EN VIVO 📺</button>
                `}
              </div>
              <div class="pc-next-btns" style="margin-top:6px;flex-wrap:wrap">
                <button class="btn" data-act="nextDay">PASAR DÍA (+5 ENERGÍA)</button>
                ${daysToMatch > 0 ? `<button class="btn" data-act="goMatchDay">IR AL PARTIDO (${matchCountdown})</button>` : ''}
                <button class="btn" data-act="tab" data-arg="calendario">VER CALENDARIO 📅</button>
              </div>
            </div>
            ${(() => {
              const shownObj = callup.code === 'suplente' && callup.subObjective ? callup.subObjective : nextObjective;
              const objTitle = callup.code === 'suplente' ? '🎯 OBJETIVO DE SUPLENTE:' : '🎯 OBJETIVO DEL DT:';
              return `<div class="pc-match-objective">
                ${objTitle} <b>${esc(shownObj.label)}</b> · Recompensa: +${shownObj.rewardSp} punto de mejora y +${shownObj.rewardXp} XP
              </div>`;
            })()}
          ` : `
            <div class="pc-next-match">
              <div><strong>¡Temporada ${career.season} finalizada!</strong><p>${p.seasonStats.apps} PJ · ${p.seasonStats.goals} goles · Media ${p.seasonStats.avgRating || '-'}</p></div>
              <button class="btn go" data-act="nextSeason">SIGUIENTE TEMPORADA ▶</button>
            </div>
          `}
          <div class="pc-mini-stats">
            <span>PJ <b>${p.seasonStats.apps}</b></span>
            <span>MIN <b>${p.seasonStats.minutes || 0}'</b></span>
            <span>GOLES <b>${p.seasonStats.goals}</b></span>
            <span>ASIST. <b>${p.seasonStats.assists}</b></span>
            <span>TIROS <b>${p.seasonStats.shots || 0}</b></span>
            <span>PASES <b>${p.seasonStats.passes}${p.seasonStats.passAttempts ? ` (${Math.round((p.seasonStats.passes / Math.max(1, p.seasonStats.passAttempts)) * 100)}%)` : ''}</b></span>
            <span>REGATES <b>${p.seasonStats.dribbles}</b></span>
            <span>${p.pos === 'GK' ? `ATAJ. <b>${p.seasonStats.saves || 0}</b>` : `ROBOS <b>${p.seasonStats.tackles || 0}</b>`}</span>
            <span>PÉRD. <b>${p.seasonStats.turnovers || 0}</b></span>
            <span>MVP <b>${p.seasonStats.motm || 0}</b></span>
            <span>${['GK', 'CB', 'LB', 'RB'].includes(p.pos) ? `VALLAS <b>${p.seasonStats.cleanSheets || 0}</b>` : `TARJ. <b>${p.seasonStats.yellows || 0}/${p.seasonStats.reds || 0}</b>`}</span>
            <span>MEDIA <b>${p.seasonStats.avgRating ? Number(p.seasonStats.avgRating).toFixed(2) : '—'}</b></span>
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
          <h4>OBJETIVOS DE CARRERA A LARGO PLAZO</h4>
          <div class="pc-objs">
            ${longGoals.map((lg) => `
              <div class="pc-obj${lg.done ? ' done' : ''}">
                <span>${lg.done ? '🏆' : '🎯'} ${esc(lg.label)}</span>
                <b style="display:flex;gap:6px;align-items:center">${lg.progress}/${lg.target} ${lg.custom ? `<button type="button" class="pc-plus" data-act="delLongGoal" data-arg="${esc(lg.id)}" title="Quitar">×</button>` : ''}</b>
              </div>
            `).join('')}
          </div>
          <div class="pc-next-btns" style="margin-top:6px;flex-wrap:wrap">
            ${GOAL_TEMPLATES.slice(0, 4).map((t) => `<button type="button" class="pc-chip" data-act="addLongGoal" data-arg="${t.type}">+ ${esc(t.label.slice(0, 26))}</button>`).join('')}
          </div>
        </section>

        <section class="pc-card">
          <h3>PRÓXIMOS PARTIDOS (${winInfo.windowLabel}) Y NOTICIAS</h3>
          <div class="pc-cal-list">
            ${career.fixtures.map((f, idx) => {
              const dt = f.dateLabel || formatCareerDate(f.dateISO) || f.month || getFixtureMonth(region, idx, career.fixtures.length);
              const tag = f.played ? callupTagShort(f.matchStatus) : (nextFx === f ? callupTagShort(callup.code) : '');
              return `
                <div class="pc-cal-row${f.played ? ' played' : nextFx === f ? ' next' : ''}">
                  <span><b>${esc(dt)}</b> · ${f.home ? 'L' : 'V'} vs <b>${esc(f.opponentShort)}</b>${f.rivalryName ? ' 🔥' : ''}${f.motm ? ' 🏆' : ''}${f.red ? ' 🟥' : f.yellow ? ' 🟨' : ''}${tag ? ` <em style="font-style:normal;opacity:0.85">[${tag}]</em>` : ''}</span>
                  <b>${f.played ? `${f.scoreFor}-${f.scoreAgainst}${f.rating ? ` · ★${Number(f.rating).toFixed(1)}` : ' · NC'}${f.goals || f.assists ? ` · ${f.goals || 0}G${f.assists || 0}A` : ''}` : (nextFx === f ? callup.label : 'Pendiente')}</b>
                </div>
              `;
            }).join('')}
          </div>
          <h4>ÚLTIMAS NOTICIAS</h4>
          <div class="pc-news">${(career.news || []).slice(0, 5).map((n) => `<p><b>S${n.week}:</b> ${esc(n.text)}</p>`).join('')}</div>
          <div class="pc-next-btns" style="margin-top:8px">
            <button class="btn warn" data-act="retirePlayer">🏁 RETIRAR Y VER LEGADO</button>
          </div>
        </section>
      </div>
    `;
  } else if (tab === 'calendario') {
    const curParsed = parseISODate(career.currentDateISO);
    const calYear = ui.state.calYear ?? curParsed.getUTCFullYear();
    const calMonth0 = ui.state.calMonth0 ?? curParsed.getUTCMonth();
    const grid = getCalendarMonthGrid(career, calYear, calMonth0);
    const dayHeads = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    bodyHtml = `
      <div class="pc-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.92), rgba(6,10,18,0.52)), url('${PLAYER_CAREER_ASSETS.lockerBanner}')">
        <div class="pc-banner-left">
          <div>
            <h2>CALENDARIO DE TEMPORADA ${career.season}</h2>
            <p>Hoy: <b>${esc(curDateLabel)}</b> · Próximo partido: <b>${nextFx ? `${esc(nextFx.dateLabel || formatCareerDate(nextFx.dateISO, true))} vs ${esc(nextFx.opponentName)} (${matchCountdown})` : 'Fin de temporada'}</b></p>
          </div>
        </div>
        <div class="pc-banner-kpis">
          <div><b style="color:${callup.color}">${callup.icon} ${esc(callup.label.toUpperCase())}</b><span>CONVOCATORIA</span></div>
          <div><b>${dailyTrain.used}/${dailyTrain.max}</b><span>ENTREN. HOY</span></div>
          <div><b>${p.fitness}%</b><span>ENERGÍA</span></div>
        </div>
      </div>

      <div class="pc-next-btns" style="margin-bottom:10px;flex-wrap:wrap;justify-content:space-between;align-items:center">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <button class="btn" data-act="calPrev">◀ MES ANT.</button>
          <strong style="min-width:165px;text-align:center;font-size:15px;letter-spacing:0.4px">${esc(grid.title.toUpperCase())}</strong>
          <button class="btn" data-act="calNext">MES SIG. ▶</button>
          <button class="btn" data-act="calToday">HOY</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn go" data-act="nextDay">PASAR DÍA (+5 ENERGÍA · 0/${MAX_TRAININGS_PER_DAY})</button>
          ${nextFx && daysToMatch > 0 ? `<button class="btn eu-btn" data-act="goMatchDay">IR AL PARTIDO (${matchCountdown}) ▶</button>` : ''}
        </div>
      </div>

      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap">
            <h3 style="margin:0">${esc(grid.title.toUpperCase())}</h3>
            <div style="display:flex;gap:10px;font-size:11px;color:#cbd5e1;flex-wrap:wrap">
              <span><b style="color:#38bdf8">■</b> Hoy</span>
              <span><b style="color:#22c55e">■</b> Partido</span>
              <span><b style="color:#ef4444">■</b> Clásico</span>
              <span><b style="color:#f59e0b">■</b> Fecha FIFA</span>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;text-align:center;font-size:11px;font-weight:700;color:#94a3b8;margin-bottom:4px">
            ${dayHeads.map((dh) => `<div>${dh}</div>`).join('')}
          </div>
          <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px">
            ${grid.cells.map((c) => {
              if (c.empty) return `<div style="min-height:62px;border-radius:6px;background:rgba(15,23,42,0.22)"></div>`;
              const fx = c.fixture;
              const border = c.isToday
                ? '#38bdf8'
                : c.isRivalry
                  ? '#ef4444'
                  : fx
                    ? (fx.played ? 'rgba(148,163,184,0.4)' : '#22c55e')
                    : c.isFifa
                      ? '#f59e0b'
                      : 'rgba(148,163,184,0.16)';
              const bg = c.isToday
                ? 'rgba(14,116,144,0.28)'
                : c.isRivalry
                  ? 'rgba(127,29,29,0.34)'
                  : fx
                    ? (fx.played ? 'rgba(30,41,59,0.62)' : 'rgba(20,83,45,0.34)')
                    : c.isFifa
                      ? 'rgba(120,53,15,0.30)'
                      : 'rgba(15,23,42,0.52)';
              const isNextFx = fx && nextFx && fx.week === nextFx.week && !fx.played;
              return `
                <div style="min-height:62px;padding:4px 5px;border-radius:6px;border:1px solid ${border};background:${bg};display:flex;flex-direction:column;justify-content:space-between;font-size:10px;line-height:1.2">
                  <div style="display:flex;justify-content:space-between;align-items:center">
                    <b style="font-size:11px;color:${c.isToday ? '#38bdf8' : '#e2e8f0'}">${c.day}</b>
                    ${c.isToday ? `<span style="font-size:9px;color:#38bdf8;font-weight:700">HOY</span>` : c.isRivalry ? `<span>🔥</span>` : c.isFifa ? `<span>🌎</span>` : ''}
                  </div>
                  ${fx ? `
                    <div style="font-weight:700;color:${fx.played ? '#cbd5e1' : '#f8fafc'};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${fx.home ? 'L' : 'V'} ${esc(fx.opponentShort)}</div>
                    <div style="font-size:9px;color:${fx.played ? '#94a3b8' : isNextFx ? callup.color : '#86efac'}">
                      ${fx.played ? `${fx.scoreFor}-${fx.scoreAgainst} (${callupTagShort(fx.matchStatus) || 'PJ'})` : isNextFx ? esc(callup.label) : 'Partido'}
                    </div>
                  ` : c.isFifa ? `<div style="font-size:9px;color:#fcd34d">FIFA</div>` : `<div></div>`}
                </div>
              `;
            }).join('')}
          </div>
        </section>

        <section class="pc-card">
          <h3>AGENDA DE PARTIDOS (${winInfo.windowLabel})</h3>
          <div class="pc-cal-list" style="max-height:390px;overflow-y:auto">
            ${career.fixtures.map((f) => {
              const isNext = nextFx === f;
              const dt = f.dateLabel || formatCareerDate(f.dateISO, true);
              return `
                <div class="pc-cal-row${f.played ? ' played' : isNext ? ' next' : ''}">
                  <span><b>${esc(dt)}</b> · S${f.week} · ${f.home ? 'L' : 'V'} vs <b>${esc(f.opponentName)}</b>${f.rivalryName ? ' 🔥' : ''}</span>
                  <b>${f.played ? `${f.scoreFor}-${f.scoreAgainst}${f.matchStatus ? ` · ${callupTagShort(f.matchStatus)}` : ''}${f.rating ? ` · ★${f.rating}` : ''}` : isNext ? `<span style="color:${callup.color}">${callup.icon} ${esc(callup.label)}</span>` : 'Programado'}</b>
                </div>
              `;
            }).join('')}
          </div>
        </section>
      </div>
    `;
  } else if (tab === 'entrenamiento') {
    const pot = getPotentialDisplay(p);
    const limitReached = dailyTrain.used >= dailyTrain.max;
    const blockLabel = dailyTrain.injured ? 'LESIONADO' : limitReached ? `LÍMITE ${dailyTrain.max}/${dailyTrain.max} HOY` : '';
    bodyHtml = `
      <div class="pc-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.92), rgba(6,10,18,0.48)), url('${PLAYER_CAREER_ASSETS.trainingBanner}')">
        <div class="pc-banner-left">
          <div>
            <h2>CENTRO DE ENTRENAMIENTO</h2>
            <p>📅 <b>${esc(curDateLabel)}</b> · Sesiones hoy: <b>${dailyTrain.used}/${dailyTrain.max}</b> (${dailyTrain.remaining} restante${dailyTrain.remaining === 1 ? '' : 's'}) · Potencial scouting: <b>${esc(pot.label)}</b></p>
          </div>
        </div>
        <div class="pc-banner-kpis">
          <div><b>${dailyTrain.used}/${dailyTrain.max}</b><span>SESIONES HOY</span></div>
          <div><b>${p.skillPoints}</b><span>PTS MEJORA</span></div>
          <div><b>${p.fitness}%</b><span>ENERGÍA</span></div>
          <div><b>${pot.progress}%</b><span>SCOUTING</span></div>
        </div>
      </div>

      ${!dailyTrain.canTrain ? `
        <div class="pc-injury" style="border-color:${dailyTrain.injured ? '#ef4444' : '#f59e0b'};background:rgba(120,53,15,0.28);color:#fde68a;display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap">
          <span>${dailyTrain.injured ? '🚑 Estás lesionado y no puedes entrenar hasta recuperarte.' : `⏳ Alcanzaste el límite de ${dailyTrain.max} entrenamientos por día (${esc(curDateLabel)}). Avanza al siguiente día para volver a entrenar.`}</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn go" data-act="nextDay">PASAR AL SIGUIENTE DÍA (0/${dailyTrain.max} · +5 ENERGÍA)</button>
            ${nextFx && daysToMatch > 0 ? `<button class="btn eu-btn" data-act="goMatchDay">IR AL PARTIDO</button>` : ''}
          </div>
        </div>
      ` : ''}

      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>DRILLS Y MINIJUEGOS (MÁX. ${dailyTrain.max} POR DÍA)</h3>
          <div class="pc-drill-list">
            ${TRAINING_DRILLS.map((d) => `
              <div class="pc-drill-row">
                <div>
                  <b>${esc(d.name)}</b> <em>${esc(d.category)}</em>
                  <p>${esc(d.desc)}</p>
                </div>
                <button class="btn${d.id === 'recovery_session' ? '' : ' go'}" data-act="startDrill" data-arg="${d.id}" ${!dailyTrain.canTrain ? 'disabled' : ''}>${!dailyTrain.canTrain ? blockLabel : (d.id === 'recovery_session' ? 'DESCANSAR' : 'JUGAR DRILL')}</button>
              </div>
            `).join('')}
          </div>
          <div class="pc-next-btns" style="margin-top:10px;flex-wrap:wrap">
            <button class="btn" data-act="nextDay">PASAR DÍA (+5 ENERGÍA)</button>
            <button class="btn" data-act="tab" data-arg="calendario">ABRIR CALENDARIO 📅</button>
          </div>
        </section>

        <section class="pc-card">
          <h3>ATRIBUTOS (${p.skillPoints} PTS · COSTE PROGRESIVO)</h3>
          <div class="pc-attrs">
            ${ATTR_KEYS.map((k) => {
              const cost = getAttrUpgradeCost(p.attrs[k], k);
              const cap = getEffectiveAttrCap(p, k);
              const maxed = p.attrs[k] >= cap;
              return `
                <div class="pc-attr-row">
                  <span>${esc(ATTR_LABELS[k])}</span>
                  <div class="pc-attr-bar"><i style="width:${p.attrs[k]}%"></i></div>
                  <b>${p.attrs[k]}/${cap}</b>
                  <button type="button" class="pc-plus" data-act="upAttr" data-arg="${k}" title="Coste: ${cost} pts" ${p.skillPoints < cost || maxed ? 'disabled' : ''}>${maxed ? 'MAX' : `+${cost}`}</button>
                </div>
              `;
            }).join('')}
          </div>
        </section>
      </div>
    `;
  } else if (tab === 'mercado') {
    const statusMap = { happy: 'Comprometido con el club', transfer_listed: 'Transferible (solicitado)', loan_listed: 'Disponible para cesión' };
    const rForm = getRecentFormAverage(career);
    bodyHtml = `
      <div class="pc-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.92), rgba(6,10,18,0.45)), url('${PLAYER_CAREER_ASSETS.transferBanner}')">
        <div class="pc-banner-left">
          <div>
            <h2>MERCADO Y CONTRATO</h2>
            <p>${esc(club.name)} · Estado: <b>${esc(statusMap[career.transferStatus] || 'Normal')}</b> · Forma reciente: <b>${esc(rForm.label)} (${rForm.score})</b></p>
          </div>
        </div>
        <div class="pc-banner-kpis">
          <div><b>$${p.marketValue.toFixed(1)}M</b><span>VALOR</span></div>
          <div><b>$${career.contract.wageK}k</b><span>SALARIO/S</span></div>
          <div><b>${career.contract.yearsLeft} AÑO(S)</b><span>CONTRATO</span></div>
          <div><b>${rForm.score}</b><span>FORMA 5PJ</span></div>
        </div>
      </div>

      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>GESTIÓN DE CARRERA</h3>
          <div class="pc-contract-box">
            <p><b>Club actual:</b> ${esc(club.name)}</p>
            <p><b>Rol en plantilla:</b> ${esc(career.contract.role)}</p>
            <p><b>Cláusula de rescisión:</b> $${career.contract.releaseClause}M</p>
            <p><b>Últimos 5 PJ:</b> ★${rForm.avgRating} · ${rForm.goals5}G ${rForm.assists5}A (impacta ofertas)</p>
            ${career.contract.onLoanFrom ? `<p><b>Club propietario:</b> ${esc(getTeam(career.contract.onLoanFrom)?.name || '')} (${career.contract.loanWeeksLeft} sem)</p>` : ''}
          </div>
          <div class="pc-action-stack">
            <button class="btn go" data-act="reqLoan">SOLICITAR CESIÓN / PRÉSTAMO</button>
            <button class="btn warn" data-act="reqTransfer">SOLICITAR TRASPASO</button>
            <button class="btn eu-btn" data-act="reqEurope">⭐ EXPLORAR 5 LIGAS EUROPEAS</button>
            <button class="btn" data-act="renewContract">RENOVAR CONTRATO (+12%)</button>
            ${career.transferStatus !== 'happy' ? `<button class="btn" data-act="cancelReq">RETIRAR SOLICITUD</button>` : ''}
          </div>
          <h4>GUARDADO LOCAL (JSON · v${career.version || 2})</h4>
          <div class="pc-next-btns">
            <button class="btn" data-act="exportJson">EXPORTAR JSON</button>
            <button class="btn" data-act="importJson">IMPORTAR JSON</button>
            <button class="btn" data-act="resetCareer">NUEVA CARRERA</button>
          </div>
        </section>

        <section class="pc-card">
          <h3>OFERTAS ACTIVAS (${career.offers.length})</h3>
          ${career.offers.length ? career.offers.map((o) => `
            <div class="pc-offer-card${o.isEliteEurope ? ' eu-elite' : ''}">
              <div>
                <strong>${esc(o.clubName)} <em>${o.type === 'loan' ? 'CESIÓN' : 'TRASPASO'}</em>${o.isEliteEurope ? ` <b class="eco-badge eu">⭐ ÉLITE EUROPA</b>` : ''}</strong>
                <p>${esc(o.country)}${o.league ? ` · ${esc(o.league)}` : ''} · Media ${o.clubOvr} · ${esc(o.role)}${o.formTag ? ` · Forma: ${esc(o.formTag)}` : ''}</p>
                <p>Salario: <b>$${o.wageK}k/sem</b> · ${o.years} año(s)${o.feeM ? ` · Fee $${o.feeM}M` : ''}</p>
              </div>
              <div class="pc-offer-btns">
                <button class="btn go" data-act="acceptOffer" data-arg="${o.id}">ACEPTAR</button>
                <button class="btn" data-act="counterOffer" data-arg="${o.id}">PEDIR +15%</button>
                <button class="btn" data-act="rejectOffer" data-arg="${o.id}">RECHAZAR</button>
              </div>
            </div>
          `).join('') : `<p class="pc-muted">Aún no hay ofertas formales. Solicita una cesión, traspaso o explora las 5 grandes ligas europeas al subir tu media o tu racha reciente.</p>`}
        </section>
      </div>
    `;
  } else if (tab === 'historia') {
    const riv = nar.rival;
    const phaseLabels = { debut: 'Debut', crisis: 'Crisis de Forma', rivalry: 'Rivalidad Intensa', twilight: 'Años Finales', prime: 'Consolidación' };
    const curPhase = phaseLabels[getCareerPhase(career)] || 'En curso';
    bodyHtml = `
      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>MEDIDORES DE CARRERA · ETAPA: ${esc(curPhase.toUpperCase())}</h3>
          <div class="pc-status-bars">
            ${NARRATIVE_METERS.map((m) => `
              <div class="pc-sbar">
                <span>${esc(m.label)}</span>
                <i style="width:${nar.meters[m.key] ?? 50}%;background:${m.color}"></i>
                <b>${nar.meters[m.key] ?? 50}%</b>
              </div>
            `).join('')}
          </div>
          <h4>🔥 RIVALIDAD ACTIVA</h4>
          <div class="pc-next-match">
            <strong>${esc(riv.name)} (${esc(riv.clubName)})</strong>
            <p>Intensidad: <b>${riv.intensity}%</b> · Duelos: <b>${riv.duelsWon}G - ${riv.duelsLost}P</b></p>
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
          <h3>ESTILO DE VIDA Y MEJORAS</h3>
          <div class="pc-cal-list lf-list">
            ${LIFESTYLE_ITEMS.map((it) => {
              const owned = op.ownedLifestyle.includes(it.id);
              const afford = op.balanceK >= it.costK;
              return `
                <div class="lf-row${owned ? ' owned' : ''}">
                  <div>
                    <strong>${esc(it.name)} <span>${esc(it.category)}</span></strong>
                    <p>${esc(it.desc)}</p>
                  </div>
                  ${owned
                    ? `<b class="eco-badge ok">ACTIVO</b>`
                    : `<button class="btn${afford ? ' go' : ''}" data-act="buyLifestyle" data-arg="${it.id}" ${afford ? '' : 'disabled'}>$${it.costK}k</button>`}
                </div>
              `;
            }).join('')}
          </div>
        </section>
        <section class="pc-card">
          <h3>PATROCINADORES (FAMA ${fame}%)</h3>
          ${(() => {
            const disc = getSocialSponsorDiscount(career);
            return disc > 0 ? `<p class="pc-muted">📱 Impacto positivo en redes: <b>-${disc}</b> Fama requerida.</p>` : '';
          })()}
          <div class="pc-cal-list lf-list">
            ${SPONSOR_DEALS.map((d) => {
              const active = op.activeSponsors.includes(d.id);
              const reqFame = Math.max(10, d.minFame - getSocialSponsorDiscount(career));
              const locked = fame < reqFame;
              return `
                <div class="lf-row${active ? ' owned' : ''}">
                  <div>
                    <strong>${esc(d.brand)} <span>+$${d.weeklyK}k/sem</span></strong>
                    <p>${esc(d.desc)} · Req. Fama ${reqFame}%</p>
                    <p class="pc-muted" style="font-size:11px">✅ ${esc(d.bonusClause?.label || '')} · ⚠️ ${esc(d.penaltyClause?.label || '')}</p>
                  </div>
                  ${active
                    ? `<b class="eco-badge ok">FIRMADO</b>`
                    : `<button class="btn${!locked ? ' go' : ''}" data-act="signSponsor" data-arg="${d.id}" ${locked ? 'disabled' : ''}>${locked ? `FAMA ${reqFame}` : 'FIRMAR'}</button>`}
                </div>
              `;
            }).join('')}
          </div>
          ${(op.sponsorLog || []).length ? `
            <h4>EVALUACIÓN DE CLÁUSULAS</h4>
            <div class="pc-news">${op.sponsorLog.slice(0, 4).map((l) => `<p><b>S${l.week}:</b> ${esc(l.note || `${l.brand} ${l.deltaK > 0 ? '+' : ''}$${l.deltaK}k`)}</p>`).join('')}</div>
          ` : ''}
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
        </section>
      </div>
    `;
  } else if (tab === 'imperio') {
    bodyHtml = renderWealthTabHTML(ui, career);
  } else if (tab === 'habilidades') {
    const st = ensureSkillTreeState(career);
    const roles = ROLE_STYLE_MAP[p.pos] || ROLE_STYLE_MAP.CAM;
    const respecCost = getRespecCostK(career);
    const respecsLeft = Math.max(0, MAX_SKILL_RESPECS - (st.respecsUsed || 0));
    bodyHtml = `
      <div class="pc-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.92), rgba(6,10,18,0.48)), url('${PLAYER_CAREER_ASSETS.trainingBanner}')">
        <div class="pc-banner-left">
          <div>
            <h2>ÁRBOL DE HABILIDADES Y ARQUETIPOS</h2>
            <p>Desbloquea rasgos únicos con tus puntos de mejora · Rol actual: <b>${esc(p.roleStyle || roles[0])}</b></p>
          </div>
        </div>
        <div class="pc-banner-kpis">
          <div><b>${p.skillPoints}</b><span>PTS MEJORA</span></div>
          <div><b>${st.traits.length}</b><span>RASGOS</span></div>
          <div><b>${p.ovr}</b><span>MEDIA</span></div>
          <div><b>${respecsLeft}/${MAX_SKILL_RESPECS}</b><span>RESPECS</span></div>
        </div>
      </div>
      <section class="pc-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <h3>RASGOS ACTIVOS Y ROL TÁCTICO (${p.pos})</h3>
          <button class="btn warn" data-act="respecSkills" ${!st.unlocked.length || respecsLeft <= 0 || respecCost === null ? 'disabled' : ''}>
            ↺ RESPEC (${respecCost !== null ? `$${respecCost}k · ${respecsLeft} rest.` : 'AGOTADO'})
          </button>
        </div>
        <div class="pc-chips">
          ${roles.map((r) => `<button class="pc-chip${p.roleStyle === r ? ' on' : ''}" data-act="setRole" data-arg="${esc(r)}">${esc(r)}</button>`).join('')}
        </div>
        <div class="pc-chips eco-traits">
          ${st.traits.length
            ? st.traits.map((tr) => `<span class="eco-badge ok">★ ${esc(tr)}</span>`).join('')
            : `<p class="pc-muted">Aún no desbloqueas rasgos especiales. Elige un nodo abajo.</p>`}
        </div>
      </section>
      <div class="st-grid">
        ${SKILL_ARCHETYPES.map((arch) => `
          <section class="pc-card st-arch" style="border-top:3px solid ${arch.color}">
            <h3 style="color:${arch.color}">${esc(arch.name)}</h3>
            <p class="pc-muted">${esc(arch.desc)}</p>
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
    const cupInfo = getContinentalCupInfo(ct.cupId);
    const euStatus = getEuropeanEliteStatus(career);
    const boards = getLeagueLeaderboards(career);
    const rec = eco.records;
    const chem = getTeamChemistryBonus(career);
    const fifaClash = checkFifaCalendarConflict(career);
    const roundLbl = ct.status === 'champion' ? '¡CAMPEÓN!' : ct.status === 'eliminated' ? 'Eliminado' : ['Cuartos de Final', 'Semifinal', 'Gran Final'][ct.round] || 'En juego';
    bodyHtml = `
      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>CLUB, COPA CONTINENTAL Y SELECCIÓN</h3>
          <div class="cup-card" style="border-left:4px solid ${cupInfo.color}">
            <div>
              <strong>${cupInfo.badge} ${esc(ct.cupName)}</strong>
              <p>Fase: <b>${esc(roundLbl)}</b> · Copas ganadas: <b>${ct.trophies.length}</b></p>
            </div>
            ${ct.pendingTie
              ? `<button class="btn go" data-act="playCup">JUGAR vs ${esc(ct.pendingTie.opponentShort)} ▶</button>`
              : `<span class="eco-badge${ct.status === 'champion' ? ' ok' : ''}">${ct.region === 'eu' ? 'EUROPA' : 'SUDAMÉRICA'}</span>`}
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
          ${(fifaClash && fifaClash.hasConflict) || nt.suspensionMatches > 0 || nt.clubSuspensionMatches > 0 ? `
            <div class="pc-injury">
              ${fifaClash?.hasConflict ? `⚠️ Conflicto fecha FIFA: ${esc((fifaClash.issues || []).join(' · '))}. ` : ''}
              ${nt.suspensionMatches > 0 ? `🟥 Sanción FIFA (${nt.suspensionMatches} PJ). ` : ''}
              ${nt.clubSuspensionMatches > 0 ? `🟥 Sanción Club (${nt.clubSuspensionMatches} PJ).` : ''}
            </div>
          ` : ''}
          ${nt.pendingEvent ? `
            <div class="pc-next-match">
              <div>
                <strong>🌎 ¡CONVOCATORIA! ${esc(nt.pendingEvent.label)}</strong>
                <p>${esc(nt.country)} vs <b>${esc(nt.pendingEvent.opponent)}</b> · +${nt.pendingEvent.xp} XP${nt.pendingEvent.clubConflictShort ? ` · ⚠️ Cruza vs ${esc(nt.pendingEvent.clubConflictShort)}` : ''}</p>
              </div>
              <button class="btn go" data-act="playNational">JUGAR PARTIDO ▶</button>
            </div>
          ` : `<p class="pc-muted">${nt.lastConflictNote ? esc(nt.lastConflictNote) : nt.calledUp ? 'Próxima convocatoria disponible en la fecha FIFA.' : 'Sube tu media (70+) y forma (66+) para recibir el llamado.'}</p>`}
          <h4>COMPAÑEROS, QUÍMICA (${chem.avgBond}% · +${chem.chemBonus} OVR)</h4>
          <div class="pc-status-bars">
            ${(eco.teammates || []).map((tm, idx) => `
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
                <div class="pc-sbar" style="flex:1"><span>${esc(tm.name)} (${esc(tm.pos)} · ${esc(tm.role || 'aliado')})</span><i style="width:${tm.bond}%;background:${idx === eco.activeMentorIdx ? '#f59e0b' : '#38bdf8'}"></i><b>${tm.bond}%</b></div>
                <button type="button" class="pc-chip" data-act="trainMate" data-arg="${idx}" title="Entrenar (-5 energía)">+VÍNCULO</button>
                <button type="button" class="pc-chip${idx === eco.activeMentorIdx ? ' on' : ''}" data-act="setMentor" data-arg="${idx}" title="Asignar mentor/aprendiz">★</button>
              </div>
            `).join('')}
          </div>
          <h4>RÉCORDS PERSONALES</h4>
          <div class="pc-mini-stats">
            <span>TÍTULOS <b>${rec.titles}</b></span>
            <span>MVP <b>${rec.mvpAwards}</b></span>
            <span>BOTA ORO <b>${rec.goldenBoots}</b></span>
            <span>BALÓN ORO <b>${rec.goldenBalls}</b></span>
            <span>HAT-TRICKS <b>${rec.hatTricks}</b></span>
            <span>RÉC. GOLES <b>${rec.bestSeasonGoals}</b></span>
          </div>
          <h4>HISTORIAL POR TEMPORADA</h4>
          <div class="pc-cal-list">
            ${(career.history || []).length ? career.history.map((h) => `
              <div class="pc-cal-row">
                <span>T${h.season} · ${esc(h.clubName)} (Media ${h.ovrEnd})</span>
                <b>${h.apps}PJ · ${h.goals}G ${h.assists}A · ★${h.avgRating || '-'}</b>
              </div>
            `).join('') : `<p class="pc-muted">Completa tu primera temporada para registrar estadísticas históricas.</p>`}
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
          <h4>REDES Y PRENSA (${(eco.followers || 12000).toLocaleString()} seg. · Humor ${eco.socialSentiment >= 0 ? '+' : ''}${eco.socialSentiment})</h4>
          <div class="pc-sbar" style="margin-bottom:8px">
            <span>OPINIÓN</span>
            <i style="width:${Math.max(5, Math.round((eco.socialSentiment + 100) / 2))}%;background:${eco.socialSentiment >= 20 ? '#22c55e' : eco.socialSentiment <= -15 ? '#ef4444' : '#f59e0b'}"></i>
            <b>${eco.socialSentiment}</b>
          </div>
          <div class="soc-list">
            ${(eco.socialFeed || []).slice(0, 6).map((post) => `
              <div class="soc-post" style="border-left:3px solid ${post.sentiment === 'neg' ? '#ef4444' : '#22c55e'}">
                <div><b>${esc(post.author)}</b> <span>S${post.week} · ❤ ${post.likes}</span></div>
                <p>${esc(post.text)}</p>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
  } else if (tab === 'coop') {
    const cs = coopCareerClient.getState();
    const room = cs.room;
    bodyHtml = `
      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>CARRERA COOPERATIVA (2 JUGADORES)</h3>
          <p class="pc-muted">Crea o únete a una sala por código de 6 dígitos para compartir tu carrera en el mismo club o competir como rivales.</p>
          ${cs.error ? `<div class="pc-injury">${esc(cs.error)}</div>` : ''}
          ${cs.notice ? `<div class="mp-notice">${esc(cs.notice)}</div>` : ''}
          ${!room ? `
            <div class="pc-action-stack">
              <button class="btn go" data-act="coopCreateSame">CREAR SALA: MISMO CLUB</button>
              <button class="btn eu-btn" data-act="coopCreateRival">CREAR SALA: RIVALES</button>
            </div>
            <h4>UNIRSE POR CÓDIGO</h4>
            <div style="display:flex;gap:8px;align-items:center">
              <input id="coopRoomInput" type="text" maxlength="6" placeholder="123456" class="pc-input" style="max-width:140px" value="${esc(ui.state.coopJoinCode || '')}">
              <button class="btn go" data-act="coopJoin">UNIRSE</button>
            </div>
          ` : `
            <div class="pc-contract-box">
              <p><b>Código de sala:</b> ${esc(room.id)} (${room.mode === 'rival' ? 'Rivales' : 'Mismo club'})</p>
              <p><b>Anfitrión:</b> ${esc(room.host?.player?.name || '—')} (${room.host?.player?.pos || ''} ${room.host?.player?.ovr || ''})</p>
              <p><b>Compañero:</b> ${room.guest ? `${esc(room.guest.player.name)} (${room.guest.player.pos} ${room.guest.player.ovr})` : 'Esperando jugador...'}</p>
            </div>
            <div class="pc-next-btns" style="flex-wrap:wrap">
              <button class="btn" data-act="coopSync">SINCRONIZAR STATS</button>
              ${cs.role === 'host' && room.guest ? `<button class="btn go" data-act="coopLaunchMatch">JUGAR PARTIDO COOP ▶</button>` : ''}
              <button class="btn warn" data-act="coopLeave">SALIR DE SALA</button>
            </div>
          `}
        </section>
        <section class="pc-card">
          <h3>ACTIVIDAD DE LA SALA</h3>
          <div class="pc-cal-list">
            ${(room?.history || []).length ? room.history.map((h) => `
              <div class="pc-cal-row">
                <span>T${h.season}·S${h.week} <b>${esc(h.by)}</b> vs ${esc(h.opponent)}</span>
                <b>${h.scoreFor}-${h.scoreAgainst} · ${h.goals}G ${h.assists}A · ★${h.rating}</b>
              </div>
            `).join('') : `<p class="pc-muted">Sin partidos compartidos aún. Cuando juegues o simules un partido estando en sala, aparecerá aquí.</p>`}
          </div>
        </section>
      </div>
    `;
  } else if (tab === 'epilogo' && career.coachMode?.active) {
    const cm = career.coachMode;
    const nextCoachFx = cm.fixtures.find((f) => !f.played);
    const pts = cm.wins * 3 + cm.draws;
    bodyHtml = `
      <div class="pc-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.92), rgba(6,10,18,0.52)), url('${PLAYER_CAREER_ASSETS.lockerBanner}')">
        <div class="pc-banner-left">
          <div>
            <h2>LEYENDA RETIRADA · ${cm.role === 'director' ? 'DIRECTOR DEPORTIVO' : 'DIRECTOR TÉCNICO'}</h2>
            <p>${esc(cm.clubName)} · Temp. ${cm.season} · Legado Manager: <b>${cm.managerLegacy}</b> · Trofeos: <b>${cm.trophies}</b></p>
          </div>
        </div>
        <div class="pc-banner-kpis">
          <div><b>${cm.clubOvr}</b><span>OVR CLUB</span></div>
          <div><b>$${cm.budgetM}M</b><span>PRESUP.</span></div>
          <div><b>${pts}</b><span>PTS</span></div>
          <div><b>${cm.boardTrust}%</b><span>DIRECTIVA</span></div>
        </div>
      </div>
      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>GESTIÓN TÁCTICA Y PLANTEL</h3>
          <div class="pc-chips">
            ${['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '5-3-2'].map((fm) => `<button class="pc-chip${cm.tactics.formation === fm ? ' on' : ''}" data-act="coachForm" data-arg="${fm}">${fm}</button>`).join('')}
          </div>
          <div class="pc-chips" style="margin-top:6px">
            ${['defensiva', 'equilibrada', 'ofensiva'].map((mn) => `<button class="pc-chip${cm.tactics.mentality === mn ? ' on' : ''}" data-act="coachMent" data-arg="${mn}">${mn}</button>`).join('')}
          </div>
          <div class="pc-next-btns" style="margin-top:10px">
            <button class="btn" data-act="coachReinforce" ${cm.budgetM < 6 ? 'disabled' : ''}>FICHAR REFUERZO (-$6M, +1 OVR)</button>
          </div>
          <h4>PRÓXIMA FECHA</h4>
          ${nextCoachFx ? `
            <div class="pc-next-match">
              <div>
                <strong>Fecha ${nextCoachFx.week} · ${nextCoachFx.home ? 'LOCAL' : 'VISITA'} vs ${esc(nextCoachFx.opponentName)} (${nextCoachFx.opponentOvr})</strong>
                <p>Récord actual: ${cm.wins}G ${cm.draws}E ${cm.losses}P · Moral ${cm.squadMorale}%</p>
              </div>
              <div class="pc-next-btns">
                <button class="btn go" data-act="coachPlay3D">DIRIGIR EN 3D ▶</button>
                <button class="btn" data-act="coachSimFx">SIMULAR FECHA</button>
              </div>
            </div>
          ` : `
            <div class="pc-next-match">
              <div><strong>¡Temporada ${cm.season} completada!</strong><p>${cm.wins}G ${cm.draws}E ${cm.losses}P (${pts} pts)</p></div>
              <button class="btn go" data-act="coachNextSeason">SIGUIENTE TEMPORADA ▶</button>
            </div>
          `}
        </section>
        <section class="pc-card">
          <h3>BITÁCORA DEL CLUB</h3>
          <div class="pc-news">${(cm.log || []).slice(0, 8).map((line) => `<p>• ${esc(line)}</p>`).join('')}</div>
          <h4>CALENDARIO EPÍLOGO</h4>
          <div class="pc-cal-list">
            ${cm.fixtures.map((f) => `
              <div class="pc-cal-row${f.played ? ' played' : nextCoachFx === f ? ' next' : ''}">
                <span>F${f.week} · ${f.home ? 'L' : 'V'} vs <b>${esc(f.opponentShort)}</b></span>
                <b>${f.played ? `${f.scoreFor}-${f.scoreAgainst}` : 'Pendiente'}</b>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
  }

  ui.render('player-career', `
    <header class="head pc-head">
      <span class="head-step">MODO CARRERA DE JUGADOR</span>
      <h1>${esc(p.name)} · ${esc(club.short)}</h1>
    </header>
    <div class="pc-tabs">
      <button class="pc-tab${tab === 'resumen' ? ' on' : ''}" data-act="tab" data-arg="resumen">RESUMEN</button>
      <button class="pc-tab${tab === 'calendario' ? ' on' : ''}" data-act="tab" data-arg="calendario">CALENDARIO</button>
      <button class="pc-tab${tab === 'entrenamiento' ? ' on' : ''}" data-act="tab" data-arg="entrenamiento">ENTRENAMIENTO (${dailyTrain.used}/${dailyTrain.max})</button>
      <button class="pc-tab${tab === 'habilidades' ? ' on' : ''}" data-act="tab" data-arg="habilidades">HABILIDADES</button>
      <button class="pc-tab${tab === 'vida' ? ' on' : ''}" data-act="tab" data-arg="vida">VIDA Y AGENTE</button>
      <button class="pc-tab${tab === 'imperio' ? ' on' : ''}" data-act="tab" data-arg="imperio">💎 IMPERIO</button>
      <button class="pc-tab${tab === 'liga' ? ' on' : ''}" data-act="tab" data-arg="liga">LIGA Y SELECCIÓN</button>
      <button class="pc-tab${tab === 'historia' ? ' on' : ''}" data-act="tab" data-arg="historia">HISTORIA</button>
      <button class="pc-tab${tab === 'mercado' ? ' on' : ''}" data-act="tab" data-arg="mercado">MERCADO (${career.offers.length})</button>
      <button class="pc-tab${tab === 'coop' ? ' on' : ''}" data-act="tab" data-arg="coop">CO-OP</button>
      ${career.coachMode?.active ? `<button class="pc-tab${tab === 'epilogo' ? ' on' : ''}" data-act="tab" data-arg="epilogo">EPÍLOGO DT</button>` : ''}
      <button class="pc-tab" data-act="editPlayer">EDITAR</button>
      <button class="pc-tab" data-act="back">MENÚ</button>
    </div>
    <div class="pc-live-hud">
      <div class="pc-hud-stats">
        <span class="pc-hud-stat">📅 <b>${esc(curDateLabel)}</b></span>
        <span class="pc-hud-stat" style="color:${callup.color}">${callup.icon} <b style="color:${callup.color}">${esc(callup.label.toUpperCase())}</b></span>
        <span class="pc-hud-stat">ENTREN. <b>${dailyTrain.used}/${dailyTrain.max}</b></span>
        <span class="pc-hud-stat">DT <b>${nar.meters.coachTrust ?? 60}%</b></span>
        <span class="pc-hud-stat">PLANTEL <b>${nar.meters.teamChem ?? 60}%</b></span>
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
      if (!nextFx || p.injuryWeeks > 0 || callup.code === 'no_citado') {
        renderPlayerCareerHub(ui, 'resumen', `No fuiste citado: ${callup.reason}`, true);
        return;
      }
      stopDrillTimer(ui);
      const launch = () => {
        const freshCareer = loadPlayerCareer() || career;
        const freshFx = freshCareer.fixtures.find((f) => f.week === nextFx.week && !f.played) || nextFx;
        const freshCallup = getMatchdayStatus(freshCareer, freshFx);
        const isSub = freshCallup.code === 'suplente';
        const subScore = isSub ? buildSubstituteScoreline(freshCareer, freshFx, freshCallup.entryMinute) : null;
        const baseHome = getTeam(freshCareer.clubId) || TEAMS[0];
        const homeTeam = injectPlayerIntoTeam(baseHome, freshCareer.player);
        const awayTeam = getTeam(freshFx.opponentId) || TEAMS[1];
        const s = g.save.settings;
        g.activePlayerCareer = {
          fxWeek: freshFx.week,
          home: freshFx.home,
          clubId: freshCareer.clubId,
          callupCode: freshCallup.code,
          entryMinute: isSub ? freshCallup.entryMinute : 0,
          subObjective: isSub ? freshCallup.subObjective : null,
        };
        g.audio.ui('ok');
        g.startMatch({
          home: freshFx.home ? homeTeam : awayTeam,
          away: freshFx.home ? awayTeam : homeTeam,
          userSide: freshFx.home ? 0 : 1,
          difficulty: s.difficulty,
          halfMinutes: s.halfMinutes,
          stadiumWeather: s.stadiumWeather || 'soleado',
          turfCondition: s.turfCondition || 'auto',
          ballStyle: g.save.data?.meta?.equippedBall || 'clasico',
          playerCareerMode: true,
          subEntry: isSub ? {
            entryMinute: freshCallup.entryMinute,
            scoreFor: subScore.scoreFor,
            scoreAgainst: subScore.scoreAgainst,
            objective: freshCallup.subObjective,
          } : null,
        });
      };
      const preEvent = evaluateNarrativeTrigger(career, 'pre', { fixture: nextFx, opponentId: nextFx.opponentId });
      if (preEvent) {
        playCinematic(ui, career, preEvent, { fixture: nextFx, opponentId: nextFx.opponentId }, launch);
      } else {
        launch();
      }
    },
    simMatch: () => {
      const res = simulateNextFixture(career);
      if (!res) return;
      g.audio.ui('ok');
      const statusLabel = res.callup?.label || callup.label;
      const rTxt = res.perf.rating
        ? `Resultado ${res.fx.scoreFor}-${res.fx.scoreAgainst} (${statusLabel}) · ★${res.perf.rating} · +${res.perf.xpGain} XP · ${res.objective?.completed ? '🎯 Objetivo cumplido' : 'Objetivo no cumplido'}${res.perf.injury ? ` · 🚑 ${res.perf.injury.name}` : ''}`
        : `Resultado ${res.fx.scoreFor}-${res.fx.scoreAgainst} (No citado: ${res.callup?.reason || 'baja'})`;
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
    nextDay: () => {
      stopDrillTimer(ui);
      const r = advanceCareerDay(career);
      if (!r) return;
      g.audio.ui('ok');
      const parsed = parseISODate(r.dateISO);
      ui.state.calYear = parsed.getUTCFullYear();
      ui.state.calMonth0 = parsed.getUTCMonth();
      const targetTab = tab === 'calendario' ? 'calendario' : (tab === 'entrenamiento' ? 'entrenamiento' : 'resumen');
      const msg = r.reachedMatch && r.nextFx
        ? `📅 ¡Día de partido! ${r.dateLabel} vs ${r.nextFx.opponentName} · Entrenamientos 0/${MAX_TRAININGS_PER_DAY}.`
        : `📅 Nuevo día: ${r.dateLabel} · Entrenamientos 0/${MAX_TRAININGS_PER_DAY} disponibles (+5 energía).`;
      renderPlayerCareerHub(ui, targetTab, msg, true);
    },
    goMatchDay: () => {
      stopDrillTimer(ui);
      const r = advanceToNextMatchDay(career);
      if (!r) return;
      g.audio.ui('ok');
      const parsed = parseISODate(r.dateISO);
      ui.state.calYear = parsed.getUTCFullYear();
      ui.state.calMonth0 = parsed.getUTCMonth();
      const msg = r.nextFx
        ? `📅 Día de partido: ${r.dateLabel} vs ${r.nextFx.opponentName} (${r.daysSkipped || 0} día(s) avanzados).`
        : `📅 ${r.dateLabel}`;
      renderPlayerCareerHub(ui, tab === 'calendario' ? 'calendario' : 'resumen', msg, true);
    },
    calPrev: () => {
      const base = parseISODate(career.currentDateISO);
      let y = ui.state.calYear ?? base.getUTCFullYear();
      let m = (ui.state.calMonth0 ?? base.getUTCMonth()) - 1;
      if (m < 0) { m = 11; y -= 1; }
      ui.state.calYear = y;
      ui.state.calMonth0 = m;
      renderPlayerCareerHub(ui, 'calendario', '', true);
    },
    calNext: () => {
      const base = parseISODate(career.currentDateISO);
      let y = ui.state.calYear ?? base.getUTCFullYear();
      let m = (ui.state.calMonth0 ?? base.getUTCMonth()) + 1;
      if (m > 11) { m = 0; y += 1; }
      ui.state.calYear = y;
      ui.state.calMonth0 = m;
      renderPlayerCareerHub(ui, 'calendario', '', true);
    },
    calToday: () => {
      const base = parseISODate(career.currentDateISO);
      ui.state.calYear = base.getUTCFullYear();
      ui.state.calMonth0 = base.getUTCMonth();
      renderPlayerCareerHub(ui, 'calendario', '', true);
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
        if (p.injuryWeeks > 0 || callup.code === 'no_citado') {
          const res = simulateNextFixture(career);
          if (res) renderPlayerCareerHub(ui, 'resumen', `Resultado ${res.fx.scoreFor}-${res.fx.scoreAgainst} (No citado: ${res.callup?.reason || 'baja'}).`);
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
      if (!nextFx || p.injuryWeeks > 0 || callup.code === 'no_citado') {
        renderPlayerCareerHub(ui, 'resumen', `No fuiste citado: ${callup.reason}`, true);
        return;
      }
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
      if (!nextFx || p.injuryWeeks > 0 || callup.code === 'no_citado') {
        renderPlayerCareerHub(ui, 'resumen', `No fuiste citado: ${callup.reason}`, true);
        return;
      }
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
      const ev = evaluateNarrativeTrigger(career, 'post', { calificacion: Math.max(8.0, nar.lastRating || 8.0) })
        || evaluateNarrativeTrigger(career, 'pre', { forceAmbient: true });
      if (ev) playCinematic(ui, career, ev, {}, () => renderPlayerCareerHub(ui, 'historia', 'Declaraciones registradas.', true));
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
      }, () => renderPlayerCareerHub(ui, 'historia', '', true), (epRole) => {
        enterCoachEpilogue(career, epRole);
        savePlayerCareer(career);
        g.audio.ui('ok');
        renderPlayerCareerHub(ui, 'epilogo', `¡Comienza tu epílogo como ${epRole === 'director' ? 'Director Deportivo' : 'Director Técnico'}!`, true);
      });
    },
    nextSeason: () => {
      startNextPlayerSeason(career);
      renderPlayerCareerHub(ui, 'resumen', `¡Temporada ${career.season} iniciada! Revisa el resumen de la anterior.`);
    },
    upAttr: (k) => {
      const cost = getAttrUpgradeCost(p.attrs[k], k);
      if (spendSkillPoint(p, k)) {
        savePlayerCareer(career);
        g.audio.ui('ok');
        renderPlayerCareerHub(ui, 'entrenamiento', `+1 en ${ATTR_LABELS[k]} (-${cost} pts, Media ${p.ovr}).`);
      } else {
        renderPlayerCareerHub(ui, 'entrenamiento', `Necesitas ${cost} pts (o alcanzaste tu techo actual de potencial).`, true);
      }
    },
    respecSkills: () => {
      const r = respecSkillTree(career);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'habilidades', r.msg, true);
    },
    trainMate: (idxStr) => {
      const r = trainWithTeammate(career, Number(idxStr));
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'liga', r.msg, true);
    },
    setMentor: (idxStr) => {
      const r = assignMentor(career, Number(idxStr));
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'liga', r.msg, true);
    },
    addLongGoal: (type) => {
      const tpl = GOAL_TEMPLATES.find((t) => t.type === type);
      const r = addCustomCareerGoal(career, type, tpl?.defaultTarget, tpl?.label);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'resumen', r.msg, true);
    },
    delLongGoal: (goalId) => {
      const r = removeCareerGoal(career, goalId);
      savePlayerCareer(career);
      renderPlayerCareerHub(ui, 'resumen', r.msg, true);
    },
    coopCreateSame: () => {
      coopCareerClient.onUpdate = () => renderPlayerCareerHub(ui, 'coop', '', true);
      coopCareerClient.onLaunchMatch = (msg) => {
        const homeBase = getTeam(msg.homeId) || club;
        const awayBase = getTeam(msg.awayId) || TEAMS[1];
        const homeTeam = msg.mode === 'same_club' ? injectCoopPlayers(homeBase, career.player, msg.guestPlayer) : injectPlayerIntoTeam(homeBase, career.player);
        g.audio.ui('ok');
        g.startMatch({ home: homeTeam, away: awayBase, userSide: 0, difficulty: g.save.settings.difficulty, halfMinutes: g.save.settings.halfMinutes });
      };
      coopCareerClient.createRoom(career, 'same_club');
    },
    coopCreateRival: () => {
      coopCareerClient.onUpdate = () => renderPlayerCareerHub(ui, 'coop', '', true);
      coopCareerClient.onLaunchMatch = (msg) => {
        const homeBase = getTeam(msg.homeId) || club;
        const awayBase = getTeam(msg.awayId) || TEAMS[1];
        g.audio.ui('ok');
        g.startMatch({ home: injectPlayerIntoTeam(homeBase, career.player), away: awayBase, userSide: 0, difficulty: g.save.settings.difficulty, halfMinutes: g.save.settings.halfMinutes });
      };
      coopCareerClient.createRoom(career, 'rival');
    },
    coopJoin: () => {
      const inp = document.getElementById('coopRoomInput');
      const code = inp ? inp.value : (ui.state.coopJoinCode || '');
      ui.state.coopJoinCode = code;
      coopCareerClient.onUpdate = () => renderPlayerCareerHub(ui, 'coop', '', true);
      coopCareerClient.joinRoom(code, career);
    },
    coopSync: () => {
      coopCareerClient.sync(career);
      renderPlayerCareerHub(ui, 'coop', 'Estadísticas enviadas a la sala.', true);
    },
    coopLaunchMatch: () => {
      const nextOpp = nextFx?.opponentId || (TEAMS.find((t) => t.id !== career.clubId)?.id);
      coopCareerClient.startMatch(nextOpp);
    },
    coopLeave: () => {
      coopCareerClient.leave();
      renderPlayerCareerHub(ui, 'coop', 'Saliste de la sala cooperativa.', true);
    },
    coachForm: (fm) => {
      const r = applyCoachTactics(career, { formation: fm });
      savePlayerCareer(career);
      renderPlayerCareerHub(ui, 'epilogo', r.msg, true);
    },
    coachMent: (mn) => {
      const r = applyCoachTactics(career, { mentality: mn });
      savePlayerCareer(career);
      renderPlayerCareerHub(ui, 'epilogo', r.msg, true);
    },
    coachReinforce: () => {
      const r = applyCoachTactics(career, { signReinforcement: true });
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'epilogo', r.msg, true);
    },
    coachSimFx: () => {
      const r = simulateCoachFixture(career);
      savePlayerCareer(career);
      const msg = r?.fx ? `Final ${r.fx.scoreFor}-${r.fx.scoreAgainst} vs ${r.fx.opponentShort}` : 'Temporada completada.';
      renderPlayerCareerHub(ui, 'epilogo', msg, true);
    },
    coachPlay3D: () => {
      const cm = career.coachMode;
      const fx = cm?.fixtures?.find((f) => !f.played);
      if (!fx) return;
      const homeBase = getTeam(cm.clubId) || club;
      const awayBase = getTeam(fx.opponentId) || TEAMS[1];
      g.audio.ui('ok');
      g.startMatch({
        home: fx.home ? homeBase : awayBase,
        away: fx.home ? awayBase : homeBase,
        userSide: fx.home ? 0 : 1,
        difficulty: g.save.settings.difficulty,
        halfMinutes: g.save.settings.halfMinutes,
      });
    },
    coachNextSeason: () => {
      const r = advanceCoachSeason(career);
      savePlayerCareer(career);
      renderPlayerCareerHub(ui, 'epilogo', r?.champ ? `¡CAMPEÓN! Arranca la Temp. ${r.newSeason}.` : `Inicia la Temp. ${r?.newSeason || ''}.`, true);
    },
    startDrill: (drillId) => {
      stopDrillTimer(ui);
      openTrainingMinigame(ui, career, drillId, (res) => {
        if (!res) {
          renderPlayerCareerHub(ui, 'entrenamiento', 'Sesión cancelada.', true);
          return;
        }
        if (res.blocked) {
          renderPlayerCareerHub(ui, 'entrenamiento', res.message || `Límite de ${MAX_TRAININGS_PER_DAY} entrenamientos por día alcanzado.`, true);
          return;
        }
        const dailySuffix = res.dailyMax ? ` · Sesión ${res.dailyUsed}/${res.dailyMax} hoy` : '';
        const msg = res.grade === 'RECUPERADO'
          ? `${res.drillName}: ${res.message}${dailySuffix}`
          : `${res.drillName}: ${res.grade} (${res.score} pts) · +${res.xpGain} XP · +${res.spGain} pts mejora${res.attrGains.length ? ` · +1 ${ATTR_LABELS[res.attrGains[0]]}` : ''}${dailySuffix}`;
        renderPlayerCareerHub(ui, 'entrenamiento', msg, true);
      });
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
    buyLifestyle: (id) => {
      const r = buyLifestyleItem(career, id);
      savePlayerCareer(career);
      if (r.ok) g.audio.ui('ok');
      renderPlayerCareerHub(ui, 'vida', r.msg, true);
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
      const r = playNationalFixture(career);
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
    ...createWealthActions(ui, career, g, (msg) => renderPlayerCareerHub(ui, 'imperio', msg, true)),
    resetCareer: () => {
      stopDrillTimer(ui);
      deletePlayerCareer();
      renderPlayerCreator(ui, null);
    },
  }, () => {
    stopDrillTimer(ui);
    ui.main();
  });

  if (tab === 'imperio') {
    bindWealthLiveInputs(ui, career);
  }

  if (seasonDone && tab === 'resumen') {
    // Nothing extra needed; nextSeason button is visible.
  }
}

function stopDrillTimer(ui) {
  if (ui.state.drillTimer) {
    clearInterval(ui.state.drillTimer);
    ui.state.drillTimer = null;
  }
  ui.state.activeDrill = null;
}
