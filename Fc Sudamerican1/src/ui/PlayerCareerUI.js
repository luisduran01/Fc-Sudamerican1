// Interfaz del Modo Carrera de Jugador: Creador visual con vista previa SVG en vivo,
// entrenamientos interactivos (drills), progresión de atributos, mercado de traspasos
// y cesiones, contrato, estado físico/moral/lesiones, calendario y guardado JSON.

import { TEAMS, getTeam, ATTR_KEYS, ATTR_LABELS } from '../data/TeamsData.js';
import { crestURL } from '../render/Crests.js';
import {
  PLAYER_CAREER_ASSETS, CAREER_POSITIONS, FOOT_OPTIONS, FACE_PRESETS,
  SKIN_TONES, HAIR_STYLES, HAIR_COLORS, EYE_COLORS, TATTOO_OPTIONS,
  BOOT_COLORS, SOCK_STYLES, SHIRT_FITS, CELEBRATION_OPTIONS, ROLE_STYLE_MAP,
  defaultCreatorDraft, computePlayerOvr, injectPlayerIntoTeam,
} from '../career/PlayerCreator.js';
import {
  TRAINING_DRILLS, spendSkillPoint,
} from '../career/ProgressionSystem.js';
import {
  requestTransfer, requestLoan, requestEuropeanTransfer, cancelMarketRequest, acceptMarketOffer,
  rejectMarketOffer, counterOfferWage, renewCurrentContract,
} from '../career/TransferMarket.js';
import {
  createNewPlayerCareer, loadPlayerCareer, savePlayerCareer, deletePlayerCareer,
  exportCareerJSON, importCareerJSON, getNextFixture, simulateNextFixture,
  startNextPlayerSeason, getSeasonWindowInfo, getFixtureMonth,
} from '../career/CareerSave.js';
import {
  NARRATIVE_METERS, ensureNarrativeState, evaluateNarrativeTrigger,
  popPendingMilestone, retirePlayerCareer, isClassicMatch,
} from '../career/NarrativeSystem.js';
import { playCinematic, renderLegacyScreen } from './CinematicEngine.js';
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
} from '../career/LeagueEcosystem.js';
import {
  ensureNationalTeamState, playNationalFixture,
} from '../career/NationalTeam.js';
import {
  ensureContinentalState, getContinentalCupInfo, playContinentalTie, getEuropeanEliteStatus,
} from '../career/ContinentalCups.js';
import { getNextWeeklyStop } from '../career/CareerLoop.js';
import { openTrainingMinigame } from './InteractiveTraining.js';
import { openKeyMomentsMatch, openInteractiveSimMatch } from './InteractiveMatchDay.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Renderiza un avatar/silueta SVG en vivo que refleja toda la personalización del jugador. */
export function renderPlayerAvatarSVG(draftOrPlayer, club) {
  const ap = draftOrPlayer.appearance || {};
  const kit = club?.home || { shirt: '#0ea5e9', accent: '#f8fafc', shorts: '#0f172a', socks: '#0ea5e9' };
  const skin = ap.skin || '#cc9268';
  const hairBase = ap.hairColor || '#161311';
  const hairGrad = ap.hairGradient || hairBase;
  const hairStyle = ap.hairStyle ?? 1;
  const eyes = ap.eyeColor || '#3b2416';
  const tat = ap.tattoo || 'none';
  const bootP = ap.bootPrimary || '#06b6d4';
  const bootA = ap.bootAccent || '#f8fafc';
  const sockStyle = ap.sockStyle || 'high';
  const fitted = ap.shirtFit === 'fitted';
  const face = FACE_PRESETS[ap.facePreset ?? 1] || FACE_PRESETS[0];
  const number = draftOrPlayer.number || 10;
  const hScale = 0.94 + (((draftOrPlayer.heightCm || 178) - 162) / 40) * 0.12;
  const gid = `hg_${Math.random().toString(36).slice(2, 7)}`;

  const torsoW = fitted ? 54 : 62;
  const torsoX = 110 - torsoW / 2;
  const armTatL = tat === 'arm_l' || tat === 'both_arms' || tat === 'full_tribal';
  const armTatR = tat === 'arm_r' || tat === 'both_arms' || tat === 'full_tribal';
  const neckTat = tat === 'neck' || tat === 'full_tribal';
  const calfTat = tat === 'calf' || tat === 'full_tribal';

  const sockTopY = sockStyle === 'high' ? 214 : sockStyle === 'low' ? 244 : 228;
  const hairPath = hairStyle === 0
    ? `<path d="M84 62 Q86 35 110 35 Q134 35 136 62 Q126 51 110 51 Q94 51 84 62 Z" fill="url(#${gid})"/>`
    : hairStyle === 1
      ? `<path d="M85 62 Q84 30 110 29 Q136 30 135 62 Q132 48 110 47 Q88 48 85 62 Z" fill="url(#${gid})"/><rect x="85" y="54" width="6" height="14" rx="2" fill="${hairGrad}" opacity="0.48"/><rect x="129" y="54" width="6" height="14" rx="2" fill="${hairGrad}" opacity="0.48"/>`
      : hairStyle === 2
        ? `<path d="M80 65 Q78 28 110 26 Q142 28 140 65 Q130 49 110 49 Q90 49 80 65 Z" fill="url(#${gid})"/><circle cx="92" cy="40" r="8" fill="${hairBase}"/><circle cx="110" cy="34" r="9" fill="${hairBase}"/><circle cx="128" cy="40" r="8" fill="${hairBase}"/>`
        : hairStyle === 3
          ? `<path d="M81 66 Q79 30 110 30 Q141 30 139 66 L142 86 L133 82 L132 54 Q110 48 88 54 L87 82 L78 86 Z" fill="url(#${gid})"/><rect x="84" y="47" width="52" height="5" rx="2" fill="${kit.accent || '#fbbf24'}"/>`
          : `<path d="M86 58 Q90 38 110 38 Q130 38 134 58 Z" fill="${hairBase}" opacity="0.32"/>`;

  const beardEl = face.beard === 'full'
    ? `<path d="M88 78 Q110 99 132 78 Q130 92 110 96 Q90 92 88 78 Z" fill="${hairBase}" opacity="0.55"/>`
    : face.beard === 'stubble'
      ? `<path d="M91 81 Q110 95 129 81 Q124 92 110 94 Q96 92 91 81 Z" fill="${hairBase}" opacity="0.24"/>`
      : face.beard === 'goatee'
        ? `<path d="M103 83 Q110 94 117 83 L115 92 Q110 95 105 92 Z" fill="${hairBase}" opacity="0.55"/>`
        : '';

  return `
    <svg class="pc-avatar-svg" viewBox="0 0 220 300" aria-label="Vista previa del jugador">
      <defs>
        <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${hairBase}"/>
          <stop offset="100%" stop-color="${hairGrad}"/>
        </linearGradient>
        <radialGradient id="spot_${gid}" cx="50%" cy="85%" r="48%">
          <stop offset="0%" stop-color="rgba(56,189,248,0.34)"/>
          <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
        </radialGradient>
      </defs>
      <ellipse cx="110" cy="276" rx="76" ry="15" fill="url(#spot_${gid})"/>
      <g transform="translate(110 274) scale(${hScale.toFixed(3)}) translate(-110 -274)">
        <!-- Brazos y tatuajes -->
        <rect x="${torsoX - 18}" y="106" width="18" height="66" rx="8" fill="${skin}"/>
        <rect x="${torsoX + torsoW}" y="106" width="18" height="66" rx="8" fill="${skin}"/>
        ${armTatL ? `<path d="M${torsoX - 15} 126 l12 5 -12 8 12 6 -12 8" stroke="#1e293b" stroke-width="2.6" fill="none" opacity="0.65"/>` : ''}
        ${armTatR ? `<path d="M${torsoX + torsoW + 3} 126 l12 5 -12 8 12 6 -12 8" stroke="#1e293b" stroke-width="2.6" fill="none" opacity="0.65"/>` : ''}
        <!-- Mangas -->
        <rect x="${torsoX - 19}" y="98" width="20" height="28" rx="6" fill="${kit.shirt}"/>
        <rect x="${torsoX + torsoW - 1}" y="98" width="20" height="28" rx="6" fill="${kit.shirt}"/>
        <!-- Piernas -->
        <rect x="85" y="198" width="21" height="66" rx="7" fill="${skin}"/>
        <rect x="114" y="198" width="21" height="66" rx="7" fill="${skin}"/>
        ${calfTat ? `<path d="M89 214 l12 8 -10 10 M119 214 l12 8 -10 10" stroke="#1e293b" stroke-width="2.2" fill="none" opacity="0.6"/>` : ''}
        <!-- Medias -->
        <rect x="84" y="${sockTopY}" width="23" height="${264 - sockTopY}" rx="4" fill="${kit.socks || kit.shirt}"/>
        <rect x="113" y="${sockTopY}" width="23" height="${264 - sockTopY}" rx="4" fill="${kit.socks || kit.shirt}"/>
        ${sockStyle === 'taped' ? `<rect x="83" y="246" width="25" height="6" fill="#f8fafc"/><rect x="112" y="246" width="25" height="6" fill="#f8fafc"/>` : ''}
        <!-- Botas -->
        <path d="M82 262 h26 v10 q0 5 -6 5 h-22 q-6 0 -4 -6 z" fill="${bootP}"/>
        <rect x="80" y="266" width="22" height="3.2" rx="1.5" fill="${bootA}"/>
        <path d="M112 262 h26 q6 0 4 6 q-2 9 -8 9 h-22 z" fill="${bootP}"/>
        <rect x="118" y="266" width="22" height="3.2" rx="1.5" fill="${bootA}"/>
        <!-- Pantalón -->
        <rect x="80" y="168" width="60" height="38" rx="6" fill="${kit.shorts}"/>
        <line x1="110" y1="184" x2="110" y2="206" stroke="rgba(0,0,0,0.28)" stroke-width="3"/>
        <!-- Camiseta (normal o ajustada) -->
        <path d="M${torsoX} 96 h${torsoW} l-3 76 h-${torsoW - 6} z" fill="${kit.shirt}"/>
        <rect x="${torsoX + 4}" y="96" width="${torsoW - 8}" height="8" rx="3" fill="${kit.accent}" opacity="0.85"/>
        <text x="110" y="148" text-anchor="middle" fill="${kit.accent || '#ffffff'}" font-size="28" font-weight="900" font-family="system-ui,sans-serif" opacity="0.92">${number}</text>
        <!-- Cuello y tatuaje -->
        <rect x="99" y="83" width="22" height="16" rx="5" fill="${skin}"/>
        ${neckTat ? `<path d="M101 89 l18 0 M103 93 l14 0" stroke="#1e293b" stroke-width="2" opacity="0.65"/>` : ''}
        <!-- Cabeza / rostro -->
        <rect x="${86 - face.jaw * 0.4}" y="42" width="${48 + face.jaw * 0.8}" height="52" rx="22" fill="${skin}"/>
        ${beardEl}
        <!-- Ojos -->
        <circle cx="99" cy="67" r="3.6" fill="#ffffff"/>
        <circle cx="121" cy="67" r="3.6" fill="#ffffff"/>
        <circle cx="99" cy="67" r="2.2" fill="${eyes}"/>
        <circle cx="121" cy="67" r="2.2" fill="${eyes}"/>
        <path d="M93 61 l12 ${face.brows === 'sharp' ? 1.5 : 0} M115 ${face.brows === 'sharp' ? 62.5 : 61} l12 -${face.brows === 'sharp' ? 1.5 : 0}" stroke="${hairBase}" stroke-width="${face.brows === 'heavy' ? 3 : 2}" stroke-linecap="round"/>
        <path d="M103 80 q7 4 14 0" stroke="#7c4a35" stroke-width="2" fill="none" stroke-linecap="round"/>
        ${hairPath}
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

/** Pantalla de Creador de Jugador (inicio o edición en carrera). */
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
      appearance: { ...editingCareer.player.appearance },
    }
    : defaultCreatorDraft(g.save.data.last.home));

  const club = getTeam(draft.clubId) || TEAMS[0];
  const posDef = CAREER_POSITIONS.find((p) => p.id === draft.pos) || CAREER_POSITIONS[0];
  const roles = ROLE_STYLE_MAP[draft.pos] || ROLE_STYLE_MAP.CAM;
  const previewOvr = editingCareer ? editingCareer.player.ovr : computePlayerOvr(posDef.base, posDef.id);
  const clubIdx = Math.max(0, TEAMS.findIndex((t) => t.id === draft.clubId));

  ui.render('player-creator', `
    <div class="pc-bg" style="background-image:url('${PLAYER_CAREER_ASSETS.creatorBackdrop}')"></div>
    <header class="head pc-head">
      <span class="head-step">${editingCareer ? 'PERSONALIZACIÓN' : 'MODO CARRERA DE JUGADOR'}</span>
      <h1>${editingCareer ? 'EDITAR FUTBOLISTA' : 'CREADOR DE JUGADOR'}</h1>
    </header>
    <div class="pc-layout">
      <section class="pc-preview-card">
        <div class="pc-club-strip">
          <img src="${crestURL(club, 64)}" alt="" class="pc-mini-crest">
          <div>
            <b>${esc(club.name)}</b>
            <span>${esc(posDef.label)} · ${esc(draft.roleStyle || roles[0])}</span>
          </div>
          <em class="pc-ovr">${previewOvr}</em>
        </div>
        ${renderPlayerAvatarSVG(draft, club)}
        <div class="pc-meta-row">
          <span><b>${draft.heightCm}</b> cm</span>
          <span><b>#${draft.number}</b></span>
          <span>${draft.foot === 'left' ? 'Zurdo' : draft.foot === 'both' ? 'Ambidiestro' : 'Diestro'}</span>
          <span><b>${esc(CELEBRATION_OPTIONS[draft.appearance.celebration ?? 0]?.label || '')}</b></span>
        </div>
        <button class="btn go big pc-cta" data-nav data-act="confirm">${editingCareer ? 'GUARDAR CAMBIOS ✓' : 'INICIAR CARRERA ▶'}</button>
        <button class="btn" data-nav data-act="back">VOLVER</button>
      </section>

      <section class="pc-form-card">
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
          <h4>POSICIÓN, ROL, PIE Y ESTATURA (${draft.heightCm} cm)</h4>
          ${optionChips(CAREER_POSITIONS.map((p) => ({ id: p.id, label: p.id })), draft.pos, 'setPos')}
          ${optionChips(roles.map((r) => ({ id: r, label: r })), draft.roleStyle, 'setRole')}
          <div class="pc-grid2">
            <div><span class="pc-sub">PIE HÁBIL</span>${optionChips(FOOT_OPTIONS, draft.foot, 'setFoot')}</div>
            <label class="cr-field">ESTATURA: ${draft.heightCm} CM
              <input type="range" min="162" max="202" value="${draft.heightCm}" data-input="setHeight">
            </label>
          </div>
        </div>

        <div class="pc-sec">
          <h4>ROSTRO, PIEL Y OJOS</h4>
          ${optionChips(FACE_PRESETS.map((f) => ({ id: f.id, label: f.label })), draft.appearance.facePreset, 'setFace')}
          <div class="pc-grid2">
            <div><span class="pc-sub">PIEL</span>${colorSwatches(SKIN_TONES, draft.appearance.skin, 'setSkin')}</div>
            <div><span class="pc-sub">OJOS</span>${colorSwatches(EYE_COLORS, draft.appearance.eyeColor, 'setEye')}</div>
          </div>
        </div>

        <div class="pc-sec">
          <h4>PEINADO, COLOR Y DEGRADADO</h4>
          ${optionChips(HAIR_STYLES, draft.appearance.hairStyle, 'setHairStyle')}
          <div class="pc-grid2">
            <div><span class="pc-sub">COLOR BASE</span>${colorSwatches(HAIR_COLORS, draft.appearance.hairColor, 'setHairColor')}</div>
            <div><span class="pc-sub">DEGRADADO</span>${colorSwatches(HAIR_COLORS, draft.appearance.hairGradient, 'setHairGrad')}</div>
          </div>
        </div>

        <div class="pc-sec">
          <h4>TATUAJES, BOTAS, MEDIAS Y CAMISETA</h4>
          ${optionChips(TATTOO_OPTIONS, draft.appearance.tattoo, 'setTattoo')}
          <div class="pc-grid2">
            <div><span class="pc-sub">BOTAS (BASE)</span>${colorSwatches(BOOT_COLORS, draft.appearance.bootPrimary, 'setBootP')}</div>
            <div><span class="pc-sub">BOTAS (DETALLE)</span>${colorSwatches(BOOT_COLORS, draft.appearance.bootAccent, 'setBootA')}</div>
          </div>
          <div class="pc-grid2">
            <div><span class="pc-sub">MEDIAS</span>${optionChips(SOCK_STYLES, draft.appearance.sockStyle, 'setSock')}</div>
            <div><span class="pc-sub">AJUSTE CAMISETA</span>${optionChips(SHIRT_FITS, draft.appearance.shirtFit, 'setFit')}</div>
          </div>
        </div>

        <div class="pc-sec">
          <h4>CELEBRACIÓN DE GOL</h4>
          ${optionChips(CELEBRATION_OPTIONS, draft.appearance.celebration, 'setCeleb')}
        </div>
      </section>
    </div>
  `, {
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
    setTattoo: (v) => { draft.appearance.tattoo = v; renderPlayerCreator(ui, editingCareer); },
    setBootP: (v) => { draft.appearance.bootPrimary = v; renderPlayerCreator(ui, editingCareer); },
    setBootA: (v) => { draft.appearance.bootAccent = v; renderPlayerCreator(ui, editingCareer); },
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

  if (tab === 'resumen') {
    bodyHtml = `
      <div class="pc-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.92), rgba(6,10,18,0.55)), url('${PLAYER_CAREER_ASSETS.lockerBanner}')">
        <div class="pc-banner-left">
          <img src="${crestURL(club, 96)}" alt="" class="pc-club-logo">
          <div>
            <h2>${esc(p.name)} <span>#${p.number} · ${p.pos}</span></h2>
            <p>${esc(club.name)} (${esc(club.league || '')}) · Temp. ${career.season} · Calendario <b>${winInfo.windowLabel}</b> · Sem. ${career.week}${career.contract.onLoanFrom ? ` · Cedido (${career.contract.loanWeeksLeft} sem)` : ''}</p>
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
                <strong>${esc(nextFx.label)}${nextIsClassic ? ' · 🔥 CLÁSICO' : ''}</strong>
                <p>${nextFx.home ? 'LOCAL' : 'VISITA'} vs <b>${esc(nextFx.opponentName)}</b> (${nextFx.opponentOvr})</p>
              </div>
              <div class="pc-next-btns">
                ${p.injuryWeeks <= 0 ? `
                  <button class="btn go" data-act="playMatch">JUGAR 3D COMPLETO ▶</button>
                  <button class="btn eu-btn" data-act="playMoments">MOMENTOS CLAVE ⚡</button>
                  <button class="btn" data-act="playLiveSim">SIM EN VIVO 📺</button>
                ` : `
                  <button class="btn warn" data-act="simMatch">AVANZAR SEMANA (LESIÓN)</button>
                `}
              </div>
            </div>
          ` : `
            <div class="pc-next-match">
              <div><strong>¡Temporada ${career.season} finalizada!</strong><p>${p.seasonStats.apps} PJ · ${p.seasonStats.goals} goles · Media ${p.seasonStats.avgRating || '-'}</p></div>
              <button class="btn go" data-act="nextSeason">SIGUIENTE TEMPORADA ▶</button>
            </div>
          `}
          <div class="pc-mini-stats">
            <span>PJ <b>${p.seasonStats.apps}</b></span>
            <span>GOLES <b>${p.seasonStats.goals}</b></span>
            <span>ASIST. <b>${p.seasonStats.assists}</b></span>
            <span>PASES <b>${p.seasonStats.passes}</b></span>
            <span>REGATES <b>${p.seasonStats.dribbles}</b></span>
            <span>MEDIA <b>${p.seasonStats.avgRating || '—'}</b></span>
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
          <h3>CALENDARIO (${winInfo.windowLabel}) Y NOTICIAS</h3>
          <div class="pc-cal-list">
            ${career.fixtures.map((f, idx) => {
              const mo = f.month || getFixtureMonth(region, idx, career.fixtures.length);
              return `
                <div class="pc-cal-row${f.played ? ' played' : nextFx === f ? ' next' : ''}">
                  <span>S${f.week} · ${esc(mo)} · ${f.home ? 'L' : 'V'} vs <b>${esc(f.opponentShort)}</b></span>
                  <b>${f.played ? `${f.scoreFor}-${f.scoreAgainst}${f.rating ? ` · ★${f.rating}` : ' · LES'}` : 'Pendiente'}</b>
                </div>
              `;
            }).join('')}
          </div>
          <h4>ÚLTIMAS NOTICIAS</h4>
          <div class="pc-news">${(career.news || []).slice(0, 4).map((n) => `<p><b>S${n.week}:</b> ${esc(n.text)}</p>`).join('')}</div>
          <div class="pc-next-btns" style="margin-top:8px">
            <button class="btn warn" data-act="retirePlayer">🏁 RETIRAR Y VER LEGADO</button>
          </div>
        </section>
      </div>
    `;
  } else if (tab === 'entrenamiento') {
    bodyHtml = `
      <div class="pc-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.92), rgba(6,10,18,0.48)), url('${PLAYER_CAREER_ASSETS.trainingBanner}')">
        <div class="pc-banner-left">
          <div>
            <h2>CENTRO DE ENTRENAMIENTO</h2>
            <p>Supera minijuegos activos para ganar XP y puntos de mejora · Estado semanal: <b>${career.trainedThisWeek ? 'SESIÓN COMPLETADA' : 'DISPONIBLE'}</b></p>
          </div>
        </div>
        <div class="pc-banner-kpis">
          <div><b>${p.skillPoints}</b><span>PTS MEJORA</span></div>
          <div><b>${p.fitness}%</b><span>ENERGÍA</span></div>
        </div>
      </div>

      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>DRILLS Y MINIJUEGOS</h3>
          <div class="pc-drill-list">
            ${TRAINING_DRILLS.map((d) => `
              <div class="pc-drill-row">
                <div>
                  <b>${esc(d.name)}</b> <em>${esc(d.category)}</em>
                  <p>${esc(d.desc)}</p>
                </div>
                <button class="btn${d.id === 'recovery_session' ? '' : ' go'}" data-act="startDrill" data-arg="${d.id}">${d.id === 'recovery_session' ? 'DESCANSAR' : 'JUGAR DRILL'}</button>
              </div>
            `).join('')}
          </div>
        </section>

        <section class="pc-card">
          <h3>ATRIBUTOS (${p.skillPoints} PTS DISPONIBLES)</h3>
          <div class="pc-attrs">
            ${ATTR_KEYS.map((k) => `
              <div class="pc-attr-row">
                <span>${esc(ATTR_LABELS[k])}</span>
                <div class="pc-attr-bar"><i style="width:${p.attrs[k]}%"></i></div>
                <b>${p.attrs[k]}</b>
                <button type="button" class="pc-plus" data-act="upAttr" data-arg="${k}" ${p.skillPoints <= 0 || p.attrs[k] >= 99 ? 'disabled' : ''}>+</button>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
  } else if (tab === 'mercado') {
    const statusMap = { happy: 'Comprometido con el club', transfer_listed: 'Transferible (solicitado)', loan_listed: 'Disponible para cesión' };
    bodyHtml = `
      <div class="pc-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.92), rgba(6,10,18,0.45)), url('${PLAYER_CAREER_ASSETS.transferBanner}')">
        <div class="pc-banner-left">
          <div>
            <h2>MERCADO Y CONTRATO</h2>
            <p>${esc(club.name)} · Estado: <b>${esc(statusMap[career.transferStatus] || 'Normal')}</b></p>
          </div>
        </div>
        <div class="pc-banner-kpis">
          <div><b>$${p.marketValue.toFixed(1)}M</b><span>VALOR</span></div>
          <div><b>$${career.contract.wageK}k</b><span>SALARIO/S</span></div>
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
            ${career.contract.onLoanFrom ? `<p><b>Club propietario:</b> ${esc(getTeam(career.contract.onLoanFrom)?.name || '')} (${career.contract.loanWeeksLeft} sem)</p>` : ''}
          </div>
          <div class="pc-action-stack">
            <button class="btn go" data-act="reqLoan">SOLICITAR CESIÓN / PRÉSTAMO</button>
            <button class="btn warn" data-act="reqTransfer">SOLICITAR TRASPASO</button>
            <button class="btn eu-btn" data-act="reqEurope">⭐ EXPLORAR 5 LIGAS EUROPEAS</button>
            <button class="btn" data-act="renewContract">RENOVAR CONTRATO (+12%)</button>
            ${career.transferStatus !== 'happy' ? `<button class="btn" data-act="cancelReq">RETIRAR SOLICITUD</button>` : ''}
          </div>
          <h4>GUARDADO LOCAL (JSON)</h4>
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
                <p>${esc(o.country)}${o.league ? ` · ${esc(o.league)}` : ''} · Media ${o.clubOvr} · ${esc(o.role)}</p>
                <p>Salario: <b>$${o.wageK}k/sem</b> · ${o.years} año(s)${o.feeM ? ` · Fee $${o.feeM}M` : ''}</p>
              </div>
              <div class="pc-offer-btns">
                <button class="btn go" data-act="acceptOffer" data-arg="${o.id}">ACEPTAR</button>
                <button class="btn" data-act="counterOffer" data-arg="${o.id}">PEDIR +15%</button>
                <button class="btn" data-act="rejectOffer" data-arg="${o.id}">RECHAZAR</button>
              </div>
            </div>
          `).join('') : `<p class="pc-muted">Aún no hay ofertas formales. Solicita una cesión, traspaso o explora las 5 grandes ligas europeas al subir tu media.</p>`}
        </section>
      </div>
    `;
  } else if (tab === 'historia') {
    const riv = nar.rival;
    bodyHtml = `
      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>MEDIDORES DE CARRERA Y REPUTACIÓN</h3>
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
          <div class="pc-cal-list lf-list">
            ${SPONSOR_DEALS.map((d) => {
              const active = op.activeSponsors.includes(d.id);
              const locked = fame < d.minFame;
              return `
                <div class="lf-row${active ? ' owned' : ''}">
                  <div>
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
        </section>
      </div>
    `;
  } else if (tab === 'habilidades') {
    const st = ensureSkillTreeState(career);
    const roles = ROLE_STYLE_MAP[p.pos] || ROLE_STYLE_MAP.CAM;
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
          ${nt.pendingEvent ? `
            <div class="pc-next-match">
              <div>
                <strong>🌎 ¡CONVOCATORIA! ${esc(nt.pendingEvent.label)}</strong>
                <p>${esc(nt.country)} vs <b>${esc(nt.pendingEvent.opponent)}</b> · +${nt.pendingEvent.xp} XP</p>
              </div>
              <button class="btn go" data-act="playNational">JUGAR PARTIDO ▶</button>
            </div>
          ` : `<p class="pc-muted">${nt.calledUp ? 'Próxima convocatoria disponible en la fecha FIFA.' : 'Sube tu media (70+) y forma (66+) para recibir el llamado.'}</p>`}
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
      <button class="pc-tab${tab === 'vida' ? ' on' : ''}" data-act="tab" data-arg="vida">VIDA Y AGENTE</button>
      <button class="pc-tab${tab === 'liga' ? ' on' : ''}" data-act="tab" data-arg="liga">LIGA Y SELECCIÓN</button>
      <button class="pc-tab${tab === 'historia' ? ' on' : ''}" data-act="tab" data-arg="historia">HISTORIA Y PRENSA</button>
      <button class="pc-tab${tab === 'mercado' ? ' on' : ''}" data-act="tab" data-arg="mercado">MERCADO (${career.offers.length})</button>
      <button class="pc-tab" data-act="editPlayer">EDITAR JUGADOR</button>
      <button class="pc-tab" data-act="back">MENÚ PRINCIPAL</button>
    </div>
    <div class="pc-live-hud">
      <div class="pc-hud-stats">
        <span class="pc-hud-stat">DT <b>${nar.meters.coach}%</b></span>
        <span class="pc-hud-stat">PLANTEL <b>${nar.meters.squad}%</b></span>
        <span class="pc-hud-stat">HINCHADA <b>${nar.meters.fans}%</b></span>
        <span class="pc-hud-stat">FAMA <b>${nar.meters.fame}%</b></span>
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
        const homeTeam = injectPlayerIntoTeam(baseHome, freshCareer.player);
        const awayTeam = getTeam(nextFx.opponentId) || TEAMS[1];
        const s = g.save.settings;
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
      const rTxt = res.perf.rating
        ? `Resultado ${res.fx.scoreFor}-${res.fx.scoreAgainst} · ★${res.perf.rating} · +${res.perf.xpGain} XP${res.perf.injury ? ` · 🚑 ${res.perf.injury.name}` : ''}`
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
          const rTxt = `Final ${committed.fx.scoreFor}-${committed.fx.scoreAgainst} · ★${committed.perf.rating} · +${committed.perf.xpGain} XP${committed.perf.injury ? ` · 🚑 ${committed.perf.injury.name}` : ''}`;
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
          const rTxt = `Final ${committed.fx.scoreFor}-${committed.fx.scoreAgainst} · ★${committed.perf.rating} · +${committed.perf.xpGain} XP${committed.perf.injury ? ` · 🚑 ${committed.perf.injury.name}` : ''}`;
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
        const rTxt = `Final ${committed.fx.scoreFor}-${committed.fx.scoreAgainst} · ★${committed.perf.rating} · +${committed.perf.xpGain} XP${committed.perf.injury ? ` · 🚑 ${committed.perf.injury.name}` : ''}`;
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
      }, () => renderPlayerCareerHub(ui, 'historia', '', true));
    },
    nextSeason: () => {
      startNextPlayerSeason(career);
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
    resetCareer: () => {
      stopDrillTimer(ui);
      deletePlayerCareer();
      renderPlayerCreator(ui, null);
    },
  }, () => {
    stopDrillTimer(ui);
    ui.main();
  });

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
