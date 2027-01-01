// Motor ligero de cinemáticas y diálogos interactivos para el Modo Carrera de Jugador:
// cámara dinámica (jugador/DT/rival/estadio/túnel/trofeo/médico), retratos SVG reactivos,
// transiciones suaves, efecto máquina de escribir, 3 opciones de respuesta con impacto real
// en los medidores y pantalla de legado al retirar al futbolista.

import { getTeam, TEAMS } from '../data/TeamsData.js';
import { crestURL } from '../render/Crests.js';
import { clamp } from '../core/MathUtils.js';
import {
  NARRATIVE_METERS, ensureNarrativeState, fillNarrativeTemplate, applyNarrativeChoice, markCinematicSeen,
} from '../career/NarrativeSystem.js';
import { savePlayerCareer, getSortedPlayerLeagueTable } from '../career/CareerSave.js';
import { applyPressWearBonus } from '../career/CareerGearSystem.js';
import { ensureContinentalState } from '../career/ContinentalCups.js';
import { ensureNationalTeamState } from '../career/NationalTeam.js';
import { renderPlayerAvatarSVG } from './PlayerCareerUI.js';
import { getEquippedCustomItem, renderCustomCarSVG } from '../career/WealthSystem.js';
import { SPECIAL_CINEMATICS, NEW_SPECIAL_CINEMATICS, playSpecialCinematic } from './LuxuryCinematics.js';
export { SPECIAL_CINEMATICS, NEW_SPECIAL_CINEMATICS };

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CAM_LABELS = {
  player: 'CAM 1 · PLANO JUGADOR',
  coach: 'CAM 2 · DIRECTOR TÉCNICO',
  rival: 'CAM 3 · ENFOQUE RIVAL',
  stadium: 'CAM AÉREA · ESTADIO',
  tunnel: 'CAM 4 · TÚNEL DE VESTUARIOS',
  trophy: 'CAM GALA · TROFEO Y GRADA',
  medical: 'CAM 5 · SERVICIO MÉDICO',
  wide: 'CAM GENERAL · VESTUARIO',
};

const TONE_CLASS = {
  humilde: 'humilde',
  confiada: 'confiada',
  polemica: 'polemica',
};

/** Retrato SVG estilizado del Director Técnico con colores del club y expresión reactiva. */
function renderCoachPortraitSVG(club, reaction = 'calm') {
  const accent = club?.home?.accent || '#38bdf8';
  const suit = '#1e293b';
  const browTilt = reaction === 'tense' ? 4 : reaction === 'fired_up' ? 3 : -1;
  const mouth = reaction === 'proud' || reaction === 'celebrate'
    ? 'M88 124 Q110 138 132 124'
    : reaction === 'tense' || reaction === 'shocked'
      ? 'M90 130 Q110 120 130 130'
      : 'M90 126 Q110 130 130 126';
  return `
    <svg class="cin-portrait-svg" viewBox="0 0 220 260" aria-label="Retrato del Director Técnico">
      <defs>
        <radialGradient id="cg_bg" cx="50%" cy="40%" r="55%">
          <stop offset="0%" stop-color="${accent}" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#020617" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <circle cx="110" cy="110" r="95" fill="url(#cg_bg)"/>
      <!-- Traje y corbata del DT -->
      <path d="M36 260 L54 166 Q110 148 166 166 L184 260 Z" fill="${suit}"/>
      <polygon points="94,162 110,206 126,162" fill="#f8fafc"/>
      <polygon points="105,164 115,164 119,218 110,232 101,218" fill="${accent}"/>
      <rect x="64" y="198" width="28" height="36" rx="4" fill="#92400e" stroke="#cbd5e1" stroke-width="2" transform="rotate(-10 78 216)"/>
      <!-- Cuello y rostro -->
      <rect x="94" y="138" width="32" height="28" rx="8" fill="#d9a57e"/>
      <rect x="74" y="64" width="72" height="84" rx="34" fill="#d9a57e"/>
      <!-- Cabello entrecano -->
      <path d="M72 96 Q70 50 110 48 Q150 50 148 96 Q138 72 110 72 Q82 72 72 96 Z" fill="#475569"/>
      <path d="M74 92 Q86 68 110 66 Q134 68 146 92" stroke="#cbd5e1" stroke-width="3" fill="none" opacity="0.5"/>
      <!-- Ojos y cejas -->
      <circle cx="95" cy="106" r="4.5" fill="#fff"/>
      <circle cx="125" cy="106" r="4.5" fill="#fff"/>
      <circle cx="95" cy="106" r="2.6" fill="#1e293b"/>
      <circle cx="125" cy="106" r="2.6" fill="#1e293b"/>
      <path d="M84 ${95 - browTilt * 0.4} L106 ${95 + browTilt * 0.5} M114 ${95 + browTilt * 0.5} L136 ${95 - browTilt * 0.4}" stroke="#334155" stroke-width="4" stroke-linecap="round"/>
      <path d="${mouth}" stroke="#7c4a35" stroke-width="3.2" fill="none" stroke-linecap="round"/>
      <!-- Barba corta de entrenador -->
      <path d="M80 120 Q110 154 140 120 Q135 142 110 146 Q85 142 80 120 Z" fill="#64748b" opacity="0.42"/>
    </svg>
  `;
}

/** Retrato SVG del periodista/micrófono de zona mixta. */
function renderPressPortraitSVG() {
  return `
    <svg class="cin-portrait-svg" viewBox="0 0 220 260" aria-label="Retrato de prensa deportiva">
      <rect x="44" y="168" width="132" height="92" rx="18" fill="#0f172a"/>
      <rect x="92" y="138" width="36" height="32" rx="8" fill="#e6b38c"/>
      <rect x="74" y="66" width="72" height="80" rx="34" fill="#e6b38c"/>
      <path d="M72 100 Q72 48 110 48 Q148 48 148 100 Q132 70 110 70 Q88 70 72 100 Z" fill="#1f2937"/>
      <circle cx="95" cy="106" r="4" fill="#1e293b"/>
      <circle cx="125" cy="106" r="4" fill="#1e293b"/>
      <path d="M96 128 Q110 132 124 128" stroke="#7c4a35" stroke-width="2.5" fill="none"/>
      <!-- Micrófono oficial -->
      <rect x="132" y="172" width="10" height="58" rx="4" fill="#334155" transform="rotate(-24 137 195)"/>
      <circle cx="126" cy="164" r="14" fill="#38bdf8" stroke="#0f172a" stroke-width="3"/>
    </svg>
  `;
}

function renderSpeakerPortrait(speaker, career, rivalClub, club, reaction) {
  const n = ensureNarrativeState(career);
  if (speaker === 'coach') return renderCoachPortraitSVG(club, reaction);
  if (speaker === 'press') return renderPressPortraitSVG();
  if (speaker === 'rival') {
    const mockRival = {
      name: n.rival.name,
      number: n.rival.number,
      heightCm: 180,
      appearance: {
        skin: n.rival.skin || '#c88d67',
        hairColor: n.rival.hair || '#1a1412',
        hairGradient: '#3b2416',
        hairStyle: n.rival.hairStyle ?? 1,
        eyeColor: '#2d1c12',
        tattoo: 'arm_r',
        bootPrimary: '#ef4444',
        bootAccent: '#f8fafc',
        sockStyle: 'low',
        shirtFit: 'fitted',
        facePreset: 3,
      },
    };
    return renderPlayerAvatarSVG(mockRival, rivalClub);
  }
  return renderPlayerAvatarSVG(career.player, club);
}

/**
 * Reproduce una cinemática / entrevista interactiva dentro del contenedor UI del juego.
 * Llama a `onDone(result)` al concluir todas las tomas y elegir respuesta.
 */
export function playCinematic(ui, career, event, extra = {}, onDone = () => {}) {
  if (!event) { onDone(null); return; }
  const g = ui.game;
  const n = ensureNarrativeState(career);
  const club = getTeam(career.clubId) || TEAMS[0];
  const opp = getTeam(extra.opponentId || n.rival.clubId) || TEAMS[1];
  const shots = Array.isArray(event.shots) && event.shots.length
    ? event.shots
    : [{ camera: event.camera || 'player', speaker: event.speaker || 'player', speakerLabel: event.speakerLabel || '', text: event.title }];

  let shotIdx = 0;
  let resultState = null; // null | { deltas, reply, bonusUnlocked, tone }

  const drawShot = () => {
    const isLastShot = shotIdx >= shots.length - 1;
    const s = shots[Math.min(shotIdx, shots.length - 1)];
    const cam = s.camera || event.camera || 'player';
    const spk = s.speaker || event.speaker || 'player';
    const label = fillNarrativeTemplate(s.speakerLabel || event.speakerLabel || '', career, extra);
    const bodyText = resultState
      ? resultState.reply
      : fillNarrativeTemplate(s.text || '', career, extra);

    const deltaHtml = resultState
      ? `<div class="cin-deltas">
          ${Object.entries(resultState.deltas).map(([k, v]) => {
            const mLabel = NARRATIVE_METERS.find((x) => x.key === k)?.label
              || (k === 'morale' ? 'Moral' : k === 'skillPoints' ? 'Pts Mejora' : k === 'rivalIntensity' ? 'Rivalidad' : k === 'balanceK' ? 'Dinero' : k);
            const valStr = k === 'balanceK' ? `${v >= 0 ? '+$' : '-$'}${Math.abs(v)}k` : `${v >= 0 ? '+' : ''}${v}`;
            return `<span class="cin-delta ${v >= 0 ? 'pos' : 'neg'}">${esc(mLabel)} <b>${valStr}</b></span>`;
          }).join('')}
          ${resultState.bonusUnlocked ? `<span class="cin-delta bonus">🎯 Nuevo objetivo: ${esc(resultState.bonusUnlocked.label)}</span>` : ''}
        </div>`
      : '';

    const choicesHtml = (!resultState && isLastShot && Array.isArray(event.choices) && event.choices.length)
      ? `<div class="cin-choices">
          ${event.choices.map((c, idx) => `
            <button type="button" class="cin-choice tone-${TONE_CLASS[c.tone] || 'humilde'}" data-act="pickChoice" data-arg="${idx}">
              <span class="cin-tone-tag">${idx + 1}. ${esc(c.toneLabel)}</span>
              <b>${esc(fillNarrativeTemplate(c.label, career, extra))}</b>
            </button>
          `).join('')}
        </div>`
      : '';

    const footerBtn = resultState
      ? `<button type="button" class="btn go big cin-next" data-act="finishCin">CONTINUAR ▶</button>`
      : (!isLastShot
        ? `<button type="button" class="btn go cin-next" data-act="nextShot">SIGUIENTE (${shotIdx + 1}/${shots.length}) ▶</button>`
        : (!event.choices?.length ? `<button type="button" class="btn go big cin-next" data-act="finishCin">CONTINUAR ▶</button>` : ''));

    const metersStrip = NARRATIVE_METERS.map((m) => `
      <div class="cin-meter">
        <span>${esc(m.label)}</span>
        <div class="cin-mbar"><i style="width:${n.meters[m.key] ?? 50}%;background:${m.color}"></i></div>
        <b>${n.meters[m.key] ?? 50}</b>
      </div>
    `).join('');

    ui.render('cinematic', `
      <div class="cin-stage cam-${esc(cam)} react-${esc(event.reaction || 'calm')}">
        <div class="cin-letterbox top">
          <span class="cin-cam-tag">● ${esc(CAM_LABELS[cam] || 'CAM PRINCIPAL')}</span>
          <span class="cin-badge">${esc(event.badge || event.category || 'CARRERA')}</span>
        </div>

        <div class="cin-viewport">
          <div class="cin-bg-glow"></div>
          <div class="cin-portrait-wrap spk-${esc(spk)}">
            ${spk === 'narrator'
              ? `<div class="cin-emblem-card">
                   <span class="cin-scene-ico">${cam === 'trophy' ? '🏆' : cam === 'medical' ? '🚑' : cam === 'tunnel' ? '⚡' : '🏟️'}</span>
                   <h3>${esc(event.title)}</h3>
                 </div>`
              : renderSpeakerPortrait(spk, career, opp, club, resultState ? 'proud' : event.reaction)}
          </div>
          <div class="cin-meters-side">${metersStrip}</div>
        </div>

        <div class="cin-letterbox bottom">
          <div class="cin-dialogue">
            <div class="cin-speaker">${esc(label || event.title)}</div>
            <p class="cin-text">${esc(bodyText)}</p>
            ${deltaHtml}
            ${choicesHtml}
            <div class="cin-actions">
              ${footerBtn}
              ${!resultState ? `<button type="button" class="cin-skip" data-act="finishCin">OMITIR</button>` : ''}
            </div>
          </div>
        </div>
      </div>
    `, {
      nextShot: () => {
        g.audio.ui('ok');
        shotIdx = Math.min(shots.length - 1, shotIdx + 1);
        drawShot();
      },
      pickChoice: (idxStr) => {
        const idx = Number(idxStr);
        g.audio.ui('ok');
        resultState = applyNarrativeChoice(career, event, idx);
        savePlayerCareer(career);
        drawShot();
      },
      finishCin: () => {
        markCinematicSeen(career, event);
        savePlayerCareer(career);
        g.audio.ui('ok');
        onDone(resultState);
      },
    }, () => {
      markCinematicSeen(career, event);
      savePlayerCareer(career);
      onDone(resultState);
    });
  };

  drawShot();
}

/** Pantalla cinematográfica de Legado al retirar al jugador. */
export function renderLegacyScreen(ui, career, onNewCareer, onBack, onStartEpilogue = null) {
  const n = ensureNarrativeState(career);
  const leg = n.legacy;
  const club = getTeam(career.clubId) || TEAMS[0];
  if (!leg) { onBack(); return; }

  ui.render('cinematic-legacy', `
    <div class="cin-stage cam-trophy react-celebrate">
      <div class="cin-letterbox top">
        <span class="cin-cam-tag">★ CEREMONIA DE RETIRO</span>
        <span class="cin-badge">${esc(leg.tier)}</span>
      </div>
      <div class="cin-legacy-body">
        <div class="cin-legacy-hero">
          ${renderPlayerAvatarSVG(career.player, club)}
          <div>
            <h2>${esc(career.player.name)}</h2>
            <p>${esc(leg.finalClub)} · ${leg.seasons} Temporada(s) · Media máx. ${leg.peakOvr}</p>
            <div class="cin-legacy-score">ÍNDICE DE LEGADO: <b>${leg.legacyScore}</b></div>
          </div>
        </div>
        <div class="cin-legacy-grid">
          <div><b>${leg.apps}</b><span>PARTIDOS</span></div>
          <div><b>${leg.goals}</b><span>GOLES</span></div>
          <div><b>${leg.assists}</b><span>ASISTENCIAS</span></div>
          <div><b>★${leg.bestRating || '-'}</b><span>MEJOR NOTA</span></div>
          <div><b>${leg.trophies.length}</b><span>TROFEOS</span></div>
          <div><b>${leg.fame}</b><span>FAMA FINAL</span></div>
        </div>
        <div class="cin-legacy-lists">
          <div>
            <h4>🏆 PALMARÉS Y PREMIOS</h4>
            ${[...leg.trophies, ...leg.awards].length
              ? [...leg.trophies, ...leg.awards].map((x) => `<p>• ${esc(x)}</p>`).join('')
              : '<p class="pc-muted">Trayectoria sin títulos registrados.</p>'}
          </div>
          <div>
            <h4>🔥 HISTORIAL DE RIVALIDAD</h4>
            <p>${esc(leg.rivalRecord)}</p>
            <h4>📰 HITOS CLAVE</h4>
            ${(n.journal || []).slice(0, 4).map((j) => `<p>T${j.season}·S${j.week}: ${esc(j.title)} (${esc(j.tone)})</p>`).join('')}
          </div>
        </div>
        <div class="cin-actions">
          ${onStartEpilogue ? `
            <button type="button" class="btn go big" data-act="startCoach">SEGUIR COMO DT (${esc(club.short)}) ▶</button>
            <button type="button" class="btn eu-btn" data-act="startDirector">DIRECTOR DEPORTIVO</button>
          ` : ''}
          <button type="button" class="btn" data-act="newCareer">NUEVA CARRERA</button>
          <button type="button" class="btn" data-act="backHub">VOLVER</button>
        </div>
      </div>
    </div>
  `, {
    startCoach: () => onStartEpilogue?.('coach'),
    startDirector: () => onStartEpilogue?.('director'),
    newCareer: () => onNewCareer(),
      backHub: () => onBack(),
  }, () => onBack());
}

/** Efectos sonoros sutiles por Web Audio API para la llegada en auto deportivo (sin assets externos). */
function playCarArrivalSFX(audio) {
  try {
    const ctx = audio?.ctx;
    if (!ctx || ctx.state === 'suspended' || audio?.muted) return;
    const now = ctx.currentTime;
    // Motor deportivo (rampa grave -> ralentí suave)
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(720, now + 0.9);
    filter.frequency.exponentialRampToValueAtTime(190, now + 2.55);
    osc.frequency.setValueAtTime(52, now);
    osc.frequency.exponentialRampToValueAtTime(118, now + 0.85);
    osc.frequency.exponentialRampToValueAtTime(64, now + 2.2);
    osc.frequency.exponentialRampToValueAtTime(36, now + 2.9);
    osc2.frequency.setValueAtTime(104, now);
    osc2.frequency.exponentialRampToValueAtTime(236, now + 0.85);
    osc2.frequency.exponentialRampToValueAtTime(72, now + 2.9);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.28);
    gain.gain.linearRampToValueAtTime(0.055, now + 1.0);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.0);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 3.05);
    osc2.stop(now + 3.05);
  } catch { /* audio opcional */ }
}

/** SVG detallado del deportivo de lujo con faros LED, alerón, ruedas giratorias y puerta de tijera animada. */
function renderSportCarSVG(accent = '#e3263f') {
  return `
    <svg class="car-svg" viewBox="0 0 640 240" aria-label="Deportivo de lujo">
      <defs>
        <linearGradient id="carBody" x1="0" y1="0" x2="1" y2="0.8">
          <stop offset="0%" stop-color="#0f172a"/>
          <stop offset="42%" stop-color="#1e293b"/>
          <stop offset="72%" stop-color="#0b1120"/>
          <stop offset="100%" stop-color="#1f2937"/>
        </linearGradient>
        <linearGradient id="carSheen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.42"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="carGlass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.65"/>
          <stop offset="48%" stop-color="#0f172a" stop-opacity="0.92"/>
          <stop offset="100%" stop-color="#020617" stop-opacity="0.96"/>
        </linearGradient>
        <linearGradient id="beamCone" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#fef9c3" stop-opacity="0.58"/>
          <stop offset="45%" stop-color="#bae6fd" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#bae6fd" stop-opacity="0"/>
        </linearGradient>
        <radialGradient id="tailGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ef4444" stop-opacity="0.95"/>
          <stop offset="100%" stop-color="#ef4444" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="cabinGlow" cx="50%" cy="80%" r="60%">
          <stop offset="0%" stop-color="#fde68a" stop-opacity="0.68"/>
          <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
        </radialGradient>
      </defs>

      <!-- Sombra en el asfalto -->
      <ellipse cx="300" cy="196" rx="236" ry="18" fill="rgba(0,0,0,0.72)"/>

      <!-- Haz de luz de faros delanteros -->
      <polygon class="car-headbeam" points="528,138 640,98 640,214 522,166" fill="url(#beamCone)"/>

      <!-- Resplandor rojo de freno trasero -->
      <ellipse class="car-tailglow" cx="76" cy="136" rx="34" ry="18" fill="url(#tailGlow)"/>

      <!-- Luz interior al abrir puerta -->
      <ellipse class="car-cabin-glow" cx="308" cy="128" rx="68" ry="34" fill="url(#cabinGlow)"/>

      <!-- Alerón trasero deportivo -->
      <path d="M74 106 L104 106 L112 128 L92 128 Z" fill="#0f172a"/>
      <path d="M58 98 Q88 94 122 100 L118 108 L62 106 Z" fill="${accent}"/>

      <!-- Carrocería aerodinámica -->
      <path d="M68 152 Q70 124 114 116 L176 112 Q228 72 308 72 Q378 72 426 108 L518 122 Q546 128 548 152 L542 172 Q528 178 492 178 L112 178 Q72 178 68 152 Z" fill="url(#carBody)" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/>

      <!-- Franja lateral color del club / deportivo -->
      <path d="M84 150 Q196 146 312 138 Q426 130 538 148 L536 156 Q424 140 310 148 Q196 156 82 158 Z" fill="${accent}" opacity="0.92"/>
      <!-- Reflejo metálico superior -->
      <path d="M180 112 Q232 76 308 76 Q372 76 418 108 Q350 96 294 98 Q228 100 180 112 Z" fill="url(#carSheen)"/>

      <!-- Ventanales / cabina -->
      <path d="M214 109 Q248 80 306 80 Q364 80 402 109 L214 109 Z" fill="url(#carGlass)" stroke="rgba(148,163,184,0.35)" stroke-width="1.2"/>

      <!-- Puerta de tijera / ala animada -->
      <g class="car-door">
        <path d="M266 148 L266 112 Q292 84 342 84 L388 112 L378 150 Z" fill="#152036" stroke="${accent}" stroke-width="1.6"/>
        <path d="M276 110 Q298 88 338 88 L374 110 Z" fill="url(#carGlass)"/>
        <rect x="292" y="132" width="24" height="3.2" rx="1.5" fill="rgba(255,255,255,0.45)"/>
      </g>

      <!-- Faros LED delanteros -->
      <path d="M498 131 L540 138 L536 146 L494 140 Z" fill="#fef9c3"/>
      <path d="M500 133 L538 140" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
      <!-- Barra LED trasera -->
      <rect x="70" y="131" width="38" height="6" rx="3" fill="#ef4444"/>
      <rect x="70" y="132.5" width="34" height="2.4" rx="1.2" fill="#fecaca"/>

      <!-- Rueda trasera -->
      <g class="car-wheel" style="transform-origin: 158px 172px">
        <circle cx="158" cy="172" r="34" fill="#090d16" stroke="#334155" stroke-width="4"/>
        <circle cx="158" cy="172" r="22" fill="#1e293b" stroke="#cbd5e1" stroke-width="2.5"/>
        <circle cx="158" cy="172" r="6" fill="${accent}"/>
        <path d="M158 150 L158 194 M136 172 L180 172 M142 156 L174 188 M174 156 L142 188" stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round"/>
      </g>

      <!-- Rueda delantera -->
      <g class="car-wheel" style="transform-origin: 458px 172px">
        <circle cx="458" cy="172" r="34" fill="#090d16" stroke="#334155" stroke-width="4"/>
        <circle cx="458" cy="172" r="22" fill="#1e293b" stroke="#cbd5e1" stroke-width="2.5"/>
        <circle cx="458" cy="172" r="6" fill="${accent}"/>
        <path d="M458 150 L458 194 M436 172 L480 172 M442 156 L474 188 M474 156 L442 188" stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round"/>
      </g>
    </svg>
  `;
}

/** Construye etiquetas cortas para todos los accesorios equipados visibles en el avatar. */
function getEquippedGearBadges(player) {
  const ap = player?.appearance || {};
  const list = [];
  if (ap.customWatchCfg?.label) list.push({ ico: '⌚', label: ap.customWatchCfg.label });
  else if (ap.watch && ap.watch !== 'none') list.push({ ico: '⌚', label: ap.watch === 'diamond' ? 'Reloj Diamante' : ap.watch === 'gold' ? 'Reloj Oro' : ap.watch === 'rosegold' ? 'Reloj Oro Rosa' : ap.watch === 'silver' ? 'Reloj Plata' : 'Reloj Deportivo' });
  if (ap.customChainCfg?.label) list.push({ ico: '📿', label: ap.customChainCfg.label });
  else if (ap.chain && ap.chain !== 'none') list.push({ ico: '📿', label: ap.chain === 'diamond_chain' ? 'Cadena Diamantes' : ap.chain === 'cuban_gold' ? 'Cubana Oro' : ap.chain === 'cross_gold' ? 'Cruz de Oro' : ap.chain === 'rosegold_chain' ? 'Cadena Oro Rosa' : ap.chain === 'silver_chain' ? 'Cadena Plata' : 'Cadena Oro' });
  if (ap.customCarCfg?.label) list.push({ ico: '🏎️', label: ap.customCarCfg.label });
  if (ap.faceAccessory === 'sports_glasses') list.push({ ico: '🕶', label: 'Gafas' });
  if (ap.faceAccessory === 'visor_mask') list.push({ ico: '😷', label: 'Máscara' });
  if (ap.faceAccessory === 'stud_earring') list.push({ ico: '✨', label: 'Aretes' });
  if (ap.headband && ap.headband !== 'none') list.push({ ico: '🎀', label: 'Vincha' });
  if (ap.wristAcc && ap.wristAcc !== 'none') list.push({ ico: '🩹', label: 'Muñequera' });
  return list;
}

/**
 * Reproduce la animación cinematográfica del jugador llegando al estadio en su auto deportivo o personalizado.
 */
export function playCarArrivalAnimation(ui, career, onDone = () => {}) {
  const g = ui.game;
  const club = getTeam(career.clubId) || TEAMS[0];
  const eqCar = getEquippedCustomItem(career, 'car');
  const customCarCfg = eqCar?.cfg || career.player?.appearance?.customCarCfg || null;
  const carTitle = eqCar?.label || customCarCfg?.label || 'DEPORTIVO DE LUJO';
  const clubAccent = club?.home?.accent && club.home.accent !== '#ffffff' && club.home.accent !== '#f8fafc'
    ? club.home.accent
    : (club?.home?.shirt || '#e3263f');
  const accent = customCarCfg?.paintColor || clubAccent;
  const stadiumName = club?.stadium || `Estadio de ${club.name}`;
  const gear = getEquippedGearBadges(career.player);
  const stadiumBg = './src/assets/images/stadium_hero_bg_1797715628128.jpg';
  const vehicleHTML = customCarCfg
    ? `<div class="car-arr-custom-wrap">${renderCustomCarSVG(customCarCfg)}</div>`
    : renderSportCarSVG(accent);

  const drawArrival = () => {
    playCarArrivalSFX(g?.audio);
    ui.render('car-arrival', `
      <div class="car-arr-stage" style="--car-accent:${accent}">
        <div class="car-arr-bg" style="background-image:url('${stadiumBg}')"></div>
        <div class="car-arr-beams">
          <i class="beam b1"></i>
          <i class="beam b2"></i>
          <i class="beam b3"></i>
        </div>
        <div class="car-arr-flashes">
          <i class="fl f1"></i><i class="fl f2"></i><i class="fl f3"></i>
          <i class="fl f4"></i><i class="fl f5"></i><i class="fl f6"></i>
        </div>

        <div class="cin-letterbox top">
          <span class="cin-cam-tag">● CAM VIP · ACCESO PRINCIPAL</span>
          <span class="cin-badge">${esc(stadiumName.toUpperCase())}</span>
        </div>

        <div class="car-arr-scene">
          <!-- Arco de entrada VIP al estadio -->
          <div class="car-arr-arch">
            <div class="arch-sign">${esc(club.short)} · ENTRADA VIP</div>
          </div>

          <!-- Alfombra roja y asfalto -->
          <div class="car-arr-road">
            <div class="road-dashes"></div>
            <div class="red-carpet"></div>
          </div>

          <!-- Vapor / humo de escape -->
          <div class="car-arr-smoke">
            <i></i><i></i><i></i>
          </div>

          <!-- Jugador saliendo del auto con TODO su equipamiento visible -->
          <div class="car-arr-player">
            ${renderPlayerAvatarSVG(career.player, club, { zoom: 'body' })}
          </div>

          <!-- Auto llegando -->
          <div class="car-arr-vehicle">
            ${vehicleHTML}
          </div>
        </div>

        <div class="cin-letterbox bottom car-arr-bottom">
          <div class="car-arr-card">
            <div class="car-arr-card-head">
              <div>
                <span class="car-arr-kicker">🏎️ NUEVA LLEGADA AL ESTADIO · ${esc(carTitle.toUpperCase())}</span>
                <h2>${esc(career.player.name)} <span>#${career.player.number} · ${esc(club.name)}</span></h2>
              </div>
              <div class="car-arr-bonus">
                <b>+8 FAMA</b>
                <span>+3 MORAL / SEM</span>
              </div>
            </div>
            ${gear.length ? `
              <div class="car-arr-gear">
                ${gear.map((x) => `<span>${x.ico} ${esc(x.label)}</span>`).join('')}
              </div>
            ` : ''}
            <div class="cin-actions">
              <button type="button" class="btn" data-act="replayArrival">REPETIR ↻</button>
              <button type="button" class="btn" data-act="nextFromCar">SIGUIENTE: ✈️ Jet Privado</button>
              <button type="button" class="btn go big" data-act="closeArrival">CONTINUAR ▶</button>
            </div>
          </div>
        </div>
      </div>
    `, {
      replayArrival: () => {
        g?.audio?.ui?.('ok');
        drawArrival();
      },
      nextFromCar: () => {
        g?.audio?.ui?.('ok');
        playAnySpecialCinematic(ui, career, 'jet_arrival', onDone);
      },
      closeArrival: () => {
        g?.audio?.ui?.('ok');
        onDone();
      },
    }, () => onDone());
  };

  drawArrival();
}

/** Reproduce cualquiera de las cinemáticas especiales (auto + nuevas). */
export function playAnySpecialCinematic(ui, career, cinemaId, onDone = () => {}, opts = {}) {
  if (cinemaId === 'car_arrival') {
    playCarArrivalAnimation(ui, career, onDone);
    return;
  }
  playSpecialCinematic(ui, career, cinemaId, {
    renderAvatar: renderPlayerAvatarSVG,
    onDone,
    onSwitchCar: () => playCarArrivalAnimation(ui, career, onDone),
    ...opts,
  });
}

/** Ajusta claridad de un color hex (amount entre -1 y 1). */
function pressShadeHex(hex, amount) {
  const clean = String(hex || '#1e3a5f').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '8').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return '#1e293b';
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

/** Calcula color de contraste legible sobre una base hex. */
function isLightHex(hex) {
  const clean = String(hex || '#1e293b').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return false;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return (r * 0.299 + g * 0.587 + b * 0.114) > 175;
}

/**
 * Renderiza al jugador SENTADO detrás de la mesa de prensa, vistiendo el POLO OFICIAL
 * del club (cuello, botones, vivo de acento, escudo bordado) y la GORRA OFICIAL del club
 * (visera curva, sombra frontal, parche del escudo, cabello asomando en las sienes).
 */
function renderSeatedPressPlayerSVG(player, club, opts = {}) {
  const ap = player?.appearance || {};
  const tone = opts.tone || 'neutral'; // neutral | humilde | confiada | polemica
  const speaking = !!opts.speaking;
  const isCaptain = !!opts.isCaptain;
  const crestSrc = opts.crestSrc || '';

  const skin = ap.skin || '#cc9268';
  const skinLit = pressShadeHex(skin, 0.16);
  const skinShade = pressShadeHex(skin, -0.2);
  const skinDeep = pressShadeHex(skin, -0.34);
  const hairBase = ap.hairColor || '#1a1513';
  const eyes = ap.eyeColor || '#3b2416';
  const facialHair = ap.facialHair || 'clean';
  const browStyle = ap.browStyle || 'natural';
  const faceDetail = ap.faceDetail || 'none';
  const watchId = ap.watch || 'none';
  const chainId = ap.chain || 'none';
  const hasTat = (ap.tattoo && ap.tattoo !== 'none') || (ap.armTattoo && ap.armTattoo !== 'none');

  // Colores oficiales de polo y gorra (si la camiseta es demasiado blanca, usamos azul/oscuro oficial o el tono del club)
  const rawShirt = club?.home?.shirt || '#1d4ed8';
  const rawAccent = club?.home?.accent || '#facc15';
  const poloColor = isLightHex(rawShirt) ? pressShadeHex(rawShirt, -0.14) : rawShirt;
  const poloLight = pressShadeHex(poloColor, 0.18);
  const poloDark = pressShadeHex(poloColor, -0.32);
  const poloTrim = rawAccent.toLowerCase() === poloColor.toLowerCase() ? '#f8fafc' : rawAccent;
  const capColor = pressShadeHex(poloColor, -0.22);
  const capLight = pressShadeHex(capColor, 0.22);
  const capBrimDark = pressShadeHex(capColor, -0.4);
  const buttonColor = isLightHex(poloColor) ? '#334155' : '#e2e8f0';

  // Expresión facial reactiva al tono de la respuesta
  const headTilt = tone === 'polemica' ? -2.6 : tone === 'confiada' ? 1.2 : tone === 'humilde' ? 0.8 : 0;
  const browOffsetL = tone === 'polemica' ? -3.2 : tone === 'confiada' ? 1.8 : -0.5;
  const browOffsetR = tone === 'polemica' ? 1.5 : tone === 'confiada' ? -1.4 : -0.5;
  const browW = browStyle === 'thick' ? 4.2 : browStyle === 'sharp' ? 2.6 : 3.2;

  const mouthPath = speaking
    ? (tone === 'polemica'
      ? 'M180 183 Q202 189 224 179 Q204 198 180 183 Z'
      : tone === 'humilde'
        ? 'M179 181 Q200 197 221 181 Q200 189 179 181 Z'
        : 'M181 182 Q200 195 219 182 Q200 191 181 182 Z')
    : (tone === 'humilde'
      ? 'M181 182 Q200 193 219 182'
      : tone === 'confiada'
        ? 'M180 183 Q202 190 220 179'
        : tone === 'polemica'
          ? 'M183 184 Q205 186 222 178'
          : 'M184 184 Q200 186 216 184');

  const beardCol = pressShadeHex(hairBase, -0.06);
  let beardSVG = '';
  if (facialHair === 'full') {
    beardSVG = `<path d="M159 162 Q160 206 200 212 Q240 206 241 162 Q232 192 200 198 Q168 192 159 162 Z" fill="${beardCol}" opacity="0.78"/>
      <path d="M180 177 Q200 172 220 177" stroke="${beardCol}" stroke-width="4.2" fill="none" stroke-linecap="round" opacity="0.82"/>`;
  } else if (facialHair === 'profiled') {
    beardSVG = `<path d="M161 166 Q164 202 200 207 Q236 202 239 166 Q230 192 200 197 Q170 192 161 166 Z" fill="${beardCol}" opacity="0.56"/>
      <path d="M182 178 Q200 173 218 178" stroke="${beardCol}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
  } else if (facialHair === 'stubble') {
    beardSVG = `<path d="M163 170 Q168 202 200 207 Q232 202 237 170 Q228 195 200 199 Q172 195 163 170 Z" fill="${beardCol}" opacity="0.28"/>`;
  } else if (facialHair === 'goatee') {
    beardSVG = `<path d="M185 186 Q200 210 215 186 L211 203 Q200 209 189 203 Z" fill="${beardCol}" opacity="0.74"/>
      <path d="M182 177 Q200 172 218 177" stroke="${beardCol}" stroke-width="3.4" fill="none" stroke-linecap="round" opacity="0.78"/>`;
  } else if (facialHair === 'mustache') {
    beardSVG = `<path d="M179 178 Q190 171 200 176 Q210 171 221 178 Q210 181 200 179 Q190 181 179 178 Z" fill="${beardCol}" opacity="0.84"/>`;
  }

  const detailSVG = faceDetail === 'scar_brow'
    ? `<path d="M220 132 l-5 15" stroke="${skinDeep}" stroke-width="2.1" stroke-linecap="round" opacity="0.8"/>`
    : faceDetail === 'scar_cheek'
      ? `<path d="M172 162 l12 6" stroke="${skinDeep}" stroke-width="2" stroke-linecap="round" opacity="0.78"/>`
      : faceDetail === 'band_nose'
        ? `<rect x="188" y="158" width="24" height="6" rx="2.5" fill="#f8fafc" stroke="rgba(0,0,0,0.22)" stroke-width="1"/>`
        : '';

  const showWatch = watchId && watchId !== 'none';
  const showChain = (chainId && chainId !== 'none') || !!ap.customChainCfg;
  const watchCol = watchId === 'gold' ? '#eab308' : watchId === 'rosegold' ? '#e5989b' : watchId === 'diamond' ? '#cbd5e1' : watchId === 'silver' ? '#94a3b8' : '#334155';
  const chainCol = ap.customChainCfg?.color || (chainId === 'silver_chain' ? '#cbd5e1' : chainId === 'diamond_chain' ? '#e0f2fe' : '#f5c542');

  const tatArmSVG = hasTat ? `
    <g stroke="#111827" fill="none" stroke-width="2" opacity="0.52" stroke-linecap="round">
      <path d="M84 316 q18 6 28 22 M90 326 q14 -4 26 8 M78 334 q20 4 24 20"/>
      <path d="M316 316 q-18 6 -28 22 M310 326 q-14 -4 -26 8 M322 334 q-20 4 -24 20"/>
    </g>` : '';

  const emblemImg = crestSrc
    ? `<image href="${crestSrc}" x="225" y="257" width="32" height="32" preserveAspectRatio="xMidYMid meet"/>`
    : `<circle cx="241" cy="273" r="14" fill="${poloTrim}" stroke="#fff" stroke-width="1.5"/>`;
  const capEmblemImg = crestSrc
    ? `<image href="${crestSrc}" x="187" y="75" width="26" height="26" preserveAspectRatio="xMidYMid meet"/>`
    : `<circle cx="200" cy="88" r="11" fill="${poloTrim}" stroke="#fff" stroke-width="1.2"/>`;

  return `
    <svg class="pr-player-svg ${speaking ? 'is-speaking' : ''}" viewBox="0 0 400 390" aria-label="${esc(player?.name || 'Jugador')} sentado en rueda de prensa con polo y gorra oficial">
      <defs>
        <linearGradient id="pr_skin" x1="0" y1="0" x2="1" y2="0.2">
          <stop offset="0%" stop-color="${skinDeep}"/>
          <stop offset="28%" stop-color="${skinLit}"/>
          <stop offset="68%" stop-color="${skin}"/>
          <stop offset="100%" stop-color="${skinDeep}"/>
        </linearGradient>
        <linearGradient id="pr_polo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${poloLight}"/>
          <stop offset="48%" stop-color="${poloColor}"/>
          <stop offset="100%" stop-color="${poloDark}"/>
        </linearGradient>
        <linearGradient id="pr_cap" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stop-color="${capLight}"/>
          <stop offset="55%" stop-color="${capColor}"/>
          <stop offset="100%" stop-color="${capBrimDark}"/>
        </linearGradient>
        <linearGradient id="pr_brim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${capLight}"/>
          <stop offset="50%" stop-color="${capColor}"/>
          <stop offset="100%" stop-color="${capBrimDark}"/>
        </linearGradient>
        <radialGradient id="pr_rim" cx="50%" cy="20%" r="70%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
        </radialGradient>
        <clipPath id="pr_crest_clip">
          <circle cx="241" cy="273" r="16"/>
        </clipPath>
      </defs>

      <!-- Silla ejecutiva detrás del jugador -->
      <path d="M126 112 Q126 84 200 84 Q274 84 274 112 L286 286 L114 286 Z" fill="#0f172a" stroke="#1e293b" stroke-width="4"/>
      <path d="M140 120 Q140 100 200 100 Q260 100 260 120 L268 258 L132 258 Z" fill="#111827" opacity="0.9"/>

      <!-- Hombros y torso con POLO OFICIAL del club -->
      <path d="M46 378 Q56 266 118 232 L162 214 L238 214 L282 232 Q344 266 354 378 Z" fill="url(#pr_polo)" stroke="rgba(0,0,0,0.45)" stroke-width="2.5"/>
      <!-- Sombreado anatómico de pliegues del polo -->
      <path d="M118 232 Q124 294 112 372 M282 232 Q276 294 288 372" stroke="rgba(0,0,0,0.28)" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M146 250 Q168 282 156 346 M254 250 Q232 282 244 346" stroke="rgba(255,255,255,0.08)" stroke-width="4" fill="none" stroke-linecap="round"/>

      <!-- Mangas cortas del polo con vivo de acento oficial -->
      <path d="M52 292 L124 274 L112 316 L46 322 Z" fill="${poloDark}"/>
      <path d="M48 313 L114 307 L111 318 L45 324 Z" fill="${poloTrim}"/>
      <path d="M348 292 L276 274 L288 316 L354 322 Z" fill="${poloDark}"/>
      <path d="M352 313 L286 307 L289 318 L355 324 Z" fill="${poloTrim}"/>

      <!-- Antebrazos descansando sobre la mesa de prensa -->
      <path d="M56 318 Q62 356 112 368 L178 374 L182 346 Q130 338 110 314 Z" fill="url(#pr_skin)" stroke="${skinDeep}" stroke-width="1.5"/>
      <path d="M344 318 Q338 356 288 368 L222 374 L218 346 Q270 338 290 314 Z" fill="url(#pr_skin)" stroke="${skinDeep}" stroke-width="1.5"/>
      ${tatArmSVG}

      <!-- Reloj en la muñeca izquierda -->
      ${showWatch ? `
        <g transform="translate(154 352) rotate(12)">
          <rect x="-10" y="-13" width="20" height="26" rx="4" fill="${watchCol}" stroke="rgba(0,0,0,0.45)" stroke-width="1.4"/>
          <circle cx="0" cy="0" r="6.5" fill="#0f172a" stroke="#f8fafc" stroke-width="1"/>
          <line x1="0" y1="0" x2="0" y2="-4" stroke="#f8fafc" stroke-width="1.2"/>
          <line x1="0" y1="0" x2="3.2" y2="1" stroke="#f8fafc" stroke-width="1.1"/>
        </g>` : ''}

      <!-- Manos entrelazadas sobre la mesa -->
      <ellipse cx="192" cy="360" rx="22" ry="15" fill="url(#pr_skin)" stroke="${skinDeep}" stroke-width="1.4"/>
      <ellipse cx="212" cy="359" rx="22" ry="15" fill="url(#pr_skin)" stroke="${skinDeep}" stroke-width="1.4"/>
      <path d="M180 356 q10 2 16 10 M190 350 q10 2 16 10 M202 350 q10 2 16 10 M214 355 q8 2 12 8" stroke="${skinDeep}" stroke-width="1.8" fill="none" stroke-linecap="round"/>

      <!-- Cuello -->
      <rect x="174" y="190" width="52" height="44" rx="14" fill="url(#pr_skin)"/>
      <path d="M174 206 Q200 222 226 206 L226 194 L174 194 Z" fill="${skinDeep}" opacity="0.34"/>

      <!-- Cadena discreta asomando bajo el cuello abierto -->
      ${showChain ? `<path d="M184 218 Q200 246 216 218" stroke="${chainCol}" stroke-width="3.2" fill="none" stroke-linecap="round"/>` : ''}

      <!-- Solapa y tapeta con botones del POLO OFICIAL -->
      <polygon points="164,215 200,262 236,215" fill="${skinShade}" opacity="0.45"/>
      <rect x="188" y="246" width="24" height="58" rx="4" fill="${poloDark}" stroke="rgba(0,0,0,0.28)" stroke-width="1.2"/>
      <circle cx="200" cy="260" r="3.4" fill="${buttonColor}" stroke="rgba(0,0,0,0.4)" stroke-width="0.9"/>
      <circle cx="200" cy="276" r="3.4" fill="${buttonColor}" stroke="rgba(0,0,0,0.4)" stroke-width="0.9"/>
      <circle cx="200" cy="292" r="3.4" fill="${buttonColor}" stroke="rgba(0,0,0,0.4)" stroke-width="0.9"/>

      <!-- Cuello tipo polo doblado con borde de acento del club -->
      <path d="M164 210 L146 238 L184 252 L198 228 Z" fill="${poloColor}" stroke="${poloTrim}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M236 210 L254 238 L216 252 L202 228 Z" fill="${poloColor}" stroke="${poloTrim}" stroke-width="2.6" stroke-linejoin="round"/>

      <!-- Franja diagonal/sutil de indumentaria oficial + escudo del club bordado en el pecho -->
      <rect x="220" y="252" width="42" height="42" rx="21" fill="rgba(2,6,23,0.22)"/>
      <g clip-path="url(#pr_crest_clip)">
        ${emblemImg}
      </g>
      <circle cx="241" cy="273" r="16.5" fill="none" stroke="${poloTrim}" stroke-width="1.4" opacity="0.72"/>
      <!-- Pequeño parche de capitán/marca genérica en pecho derecho -->
      ${isCaptain
        ? `<rect x="148" y="264" width="24" height="16" rx="4" fill="#facc15" stroke="#713f12" stroke-width="1.2"/><text x="160" y="276" text-anchor="middle" font-size="11" font-weight="900" fill="#0f172a">C</text>`
        : `<path d="M150 274 L160 264 L170 274 L160 270 Z" fill="${poloTrim}" opacity="0.88"/>`}

      <!-- Cabeza + Gorra Oficial con leve inclinación reactiva -->
      <g class="pr-head" transform="rotate(${headTilt} 200 182)">
        <!-- Orejas -->
        <ellipse cx="150" cy="152" rx="10" ry="16" fill="${skinShade}"/>
        <ellipse cx="250" cy="152" rx="10" ry="16" fill="${skinShade}"/>

        <!-- Rostro -->
        <path d="M156 122 Q156 84 200 84 Q244 84 244 122 Q246 184 226 202 Q200 214 174 202 Q154 184 156 122 Z" fill="url(#pr_skin)" stroke="${skinDeep}" stroke-width="1.3"/>
        <ellipse cx="200" cy="154" rx="42" ry="48" fill="url(#pr_rim)"/>

        <!-- Cabello asomando en las patillas/sienes bajo la gorra -->
        <path d="M155 128 Q154 146 160 156 Q165 142 164 126 Z" fill="${hairBase}"/>
        <path d="M245 128 Q246 146 240 156 Q235 142 236 126 Z" fill="${hairBase}"/>

        <!-- Sombra proyectada por la visera de la gorra -->
        <path d="M156 118 Q200 134 244 118 L244 134 Q200 144 156 134 Z" fill="rgba(2,6,23,0.34)"/>

        <!-- Ojos -->
        <ellipse cx="180" cy="148" rx="9" ry="5.5" fill="#f8fafc"/>
        <ellipse cx="220" cy="148" rx="9" ry="5.5" fill="#f8fafc"/>
        <circle cx="180" cy="148" r="4.6" fill="${eyes}"/>
        <circle cx="220" cy="148" r="4.6" fill="${eyes}"/>
        <circle cx="180" cy="148" r="2.2" fill="#0b0f19"/>
        <circle cx="220" cy="148" r="2.2" fill="#0b0f19"/>
        <circle cx="178.5" cy="146.5" r="1.4" fill="#fff"/>
        <circle cx="218.5" cy="146.5" r="1.4" fill="#fff"/>

        <!-- Cejas expresivas -->
        <path d="M167 ${137 + browOffsetL} Q180 ${132 + browOffsetL * 0.6} 193 ${138 + browOffsetR * 0.3}" stroke="${hairBase}" stroke-width="${browW}" fill="none" stroke-linecap="round"/>
        <path d="M207 ${138 + browOffsetL * 0.3} Q220 ${132 + browOffsetR * 0.6} 233 ${137 + browOffsetR}" stroke="${hairBase}" stroke-width="${browW}" fill="none" stroke-linecap="round"/>

        <!-- Nariz esculpida -->
        <path d="M200 146 L195 166 Q200 171 206 166" stroke="${skinDeep}" stroke-width="2.1" fill="none" stroke-linecap="round" opacity="0.58"/>
        ${detailSVG}

        <!-- Barba / bigote -->
        ${beardSVG}

        <!-- Boca animada -->
        <path class="pr-mouth" d="${mouthPath}" stroke="#6b3725" stroke-width="3.2" fill="${speaking ? '#3f1515' : 'none'}" stroke-linecap="round" stroke-linejoin="round"/>
        ${speaking ? `<line x1="187" y1="184" x2="213" y2="184" stroke="#f8fafc" stroke-width="2.2" stroke-linecap="round" opacity="0.82"/>` : ''}

        <!-- GORRA OFICIAL DEL CLUB -->
        <g class="pr-cap">
          <!-- Botón superior -->
          <ellipse cx="200" cy="52" rx="8" ry="4" fill="${poloTrim}"/>
          <!-- Copa estructurada de 6 paneles -->
          <path d="M148 112 Q146 54 200 52 Q254 54 252 112 Q200 100 148 112 Z" fill="url(#pr_cap)" stroke="rgba(0,0,0,0.45)" stroke-width="1.8"/>
          <!-- Costuras de los paneles -->
          <path d="M174 106 Q178 68 197 53 M226 106 Q222 68 203 53" stroke="rgba(255,255,255,0.16)" stroke-width="1.5" fill="none"/>
          <!-- Franja de acento en la base de la corona -->
          <path d="M149 109 Q200 97 251 109 L250 115 Q200 103 150 115 Z" fill="${poloTrim}"/>
          <!-- Escudo oficial bordado en el frente de la gorra -->
          <circle cx="200" cy="88" r="15.5" fill="rgba(2,6,23,0.48)" stroke="${poloTrim}" stroke-width="1.5"/>
          ${capEmblemImg}
          <!-- Visera curva frontal con brillo y parte inferior sombreada -->
          <path d="M144 113 Q200 99 256 113 L264 127 Q200 114 136 127 Z" fill="url(#pr_brim)" stroke="rgba(0,0,0,0.52)" stroke-width="1.6"/>
          <path d="M138 126 Q200 113 262 126 Q200 132 138 126 Z" fill="${capBrimDark}"/>
          <path d="M150 114 Q200 103 250 114" stroke="rgba(255,255,255,0.28)" stroke-width="1.4" fill="none"/>
        </g>
      </g>
    </svg>
  `;
}

/** Genera 3 preguntas contextuales reales para la rueda de prensa. */
function buildPressQuestions(career, club) {
  const p = career.player;
  const nar = ensureNarrativeState(career);
  const ct = ensureContinentalState(career);
  const nt = ensureNationalTeamState(career);
  const table = getSortedPlayerLeagueTable(career);
  const myRow = table.find((r) => r.isSelf);
  const myRank = myRow?.pos || 1;
  const playedList = (career.fixtures || []).filter((f) => f.played);
  const lastFx = playedList.length ? playedList[playedList.length - 1] : null;
  const st = p.seasonStats || {};
  const totalFx = (career.fixtures || []).length || 40;
  const isGK = p.pos === 'GK';

  // Pregunta 1: Último partido o estreno
  const q1 = lastFx
    ? {
      reporter: 'Martín Salgado · Diario Deportivo',
      badge: 'POST-PARTIDO',
      text: `En el último duelo ante ${lastFx.opponentName} (${lastFx.scoreFor}-${lastFx.scoreAgainst}) recibiste una nota de ★${lastFx.rating || '—'}${isGK && st.saves ? ` y sumas ${st.saves} atajadas` : st.goals ? ` y llevas ${st.goals} goles en la temporada` : ''}. ¿Qué lectura haces de tu rendimiento?`,
      choices: [
        {
          tone: 'humilde',
          toneLabel: 'HUMILDE / EQUIPO',
          label: '«Lo primero siempre es el grupo; toca corregir detalles y seguir sumando.»',
          reply: '«Lo primero siempre es el grupo. Si yo brillo es porque mis compañeros me respaldan cada partido.»',
          headline: `${p.short}: "El escudo está por encima de cualquier cifra"`,
          deltas: { coachTrust: 5, teamChem: 6, fanSupport: 3, morale: 2 },
        },
        {
          tone: 'confiada',
          toneLabel: 'AMBICIOSO / ESTRELLA',
          label: '«Sé lo que puedo dar y voy a seguir pidiendo la pelota en los momentos calientes.»',
          reply: '«Me siento en un gran momento. Vine a este club para ser determinante y asumir esa presión.»',
          headline: `${p.short} marca territorio: "Estoy listo para liderar"`,
          deltas: { fame: 6, fanSupport: 5, coachTrust: 2, morale: 4 },
        },
        {
          tone: 'polemica',
          toneLabel: 'POLÉMICO / PICANTE',
          label: '«Los críticos hablan mucho desde afuera, pero en la cancha mandamos nosotros.»',
          reply: '«Hay mucha gente opinando sin pisar el césped. Mi respuesta siempre será dentro del campo.»',
          headline: `¡Explosivo! ${p.short} responde con dureza a la crítica`,
          deltas: { fame: 9, fanSupport: 4, coachTrust: -4, teamChem: -2 },
        },
      ],
    }
    : {
      reporter: 'Valeria Paredes · Cadena Sur',
      badge: 'PRESENTACIÓN',
      text: `Hoy te sientas por primera vez con el polo y la gorra oficial de ${club.name}. ¿Cómo vives el inicio de esta temporada de ${totalFx} fechas?`,
      choices: [
        {
          tone: 'humilde',
          toneLabel: 'HUMILDE / EQUIPO',
          label: '«Vengo a trabajar en silencio y ganarme el puesto en cada entrenamiento.»',
          reply: '«Es un orgullo vestir estos colores. Vengo a escuchar al DT y aportar desde el día uno.»',
          headline: `${p.short} ilusiona en su presentación: "Vengo a trabajar"`,
          deltas: { coachTrust: 6, teamChem: 6, fanSupport: 3, morale: 3 },
        },
        {
          tone: 'confiada',
          toneLabel: 'AMBICIOSO / ESTRELLA',
          label: '«No vine a ser uno más: quiero pelear títulos y dejar huella aquí.»',
          reply: '«Prometo entrega y ambición. Esta camiseta merece pelear arriba las 40 fechas.»',
          headline: `Ambición total en ${club.short}: "${p.short} promete títulos"`,
          deltas: { fame: 6, fanSupport: 6, coachTrust: 2, morale: 4 },
        },
        {
          tone: 'polemica',
          toneLabel: 'POLÉMICO / PICANTE',
          label: '«Que los rivales se preparen, porque este año vamos a romper la liga.»',
          reply: '«Respeto a todos, pero no le tenemos miedo a ningún estadio. Vamos por todo.»',
          headline: `Calienta la liga: ${p.short} advierte a todos los rivales`,
          deltas: { fame: 9, fanSupport: 5, coachTrust: -3, teamChem: -1 },
        },
      ],
    };

  // Pregunta 2: Carrera de 40 fechas / Copa / Selección
  const q2Topic = ct.pendingTie
    ? `Estás a un paso de jugar ${ct.pendingTie.roundName} de la ${ct.cupName} ante ${ct.pendingTie.opponentName}. ¿Cómo manejan la doble competencia con la liga de ${totalFx} fechas?`
    : nt.pendingEvent
      ? `Acabas de recibir convocatoria con la selección de ${nt.country} para enfrentar a ${nt.pendingEvent.opponent}. ¿Cómo te preparas para representar a tu país?`
      : `La liga tiene ${totalFx} fechas y 20 clubes peleando cada punto. Hoy ${club.name} marcha ${myRank}.º en la tabla. ¿Para qué está este plantel?`;

  const q2 = {
    reporter: 'Lucía Mendoza · Tribuna Global',
    badge: ct.pendingTie ? 'COPA CONTINENTAL' : nt.pendingEvent ? 'SELECCIÓN' : `LIGA · ${myRank}.º DE ${table.length || 20}`,
    text: q2Topic,
    choices: [
      {
        tone: 'humilde',
        toneLabel: 'HUMILDE / EQUIPO',
        label: '«Vamos partido a partido, cuidando el físico en un calendario tan largo.»',
        reply: '«Con 40 fechas más copas, la clave es la regularidad y que todos estén enchufados.»',
        headline: `${p.short} pide calma: "La clave es el largo aliento"`,
        deltas: { coachTrust: 5, teamChem: 5, morale: 3 },
      },
      {
        tone: 'confiada',
        toneLabel: 'AMBICIOSO / ESTRELLA',
        label: '«Estamos preparados para competir en todos los frentes y levantar trofeos.»',
        reply: '«Las noches grandes son para los que se animan. Queremos llegar a la cima en cada torneo.»',
        headline: `${p.short}: "${club.short} puede pelear en todos los frentes"`,
        deltas: { fame: 5, fanSupport: 6, coachTrust: 3, morale: 4 },
      },
      {
        tone: 'polemica',
        toneLabel: 'POLÉMICO / PICANTE',
        label: '«Al que no aguante la presión de este calendario, mejor que se quede en casa.»',
        reply: '«El fútbol moderno no perdona excusas. Aquí hay que salir a ganar cada tres días.»',
        headline: `Frase fuerte de ${p.short} sobre la exigencia del torneo`,
        deltas: { fame: 8, fanSupport: 2, teamChem: -4, coachTrust: -2 },
      },
    ],
  };

  // Pregunta 3: Clásico / Futuro / Liderazgo
  const riv = nar.rival || { name: 'la estrella rival', clubName: 'el clásico rival' };
  const q3 = {
    reporter: 'Andrés Quiroga · Micrófono Abierto',
    badge: 'CLÁSICO Y FUTURO',
    text: `Los hinchas hablan mucho de tu duelo personal ante ${riv.name} (${riv.clubName}) y de tu proyección en el club. ¿Qué mensaje le dejas a la afición de ${club.name}?`,
    choices: [
      {
        tone: 'humilde',
        toneLabel: 'HUMILDE / EQUIPO',
        label: '«Gracias por el aliento incondicional. Mi compromiso es dar el 100% cada semana.»',
        reply: '«Respeto a los rivales, pero mi energía está puesta en hacer feliz a la hinchada que nos sigue siempre.»',
        headline: `Guiño a la grada: ${p.short} agradece el apoyo total`,
        deltas: { fanSupport: 7, teamChem: 4, coachTrust: 3, morale: 3 },
      },
      {
        tone: 'confiada',
        toneLabel: 'AMBICIOSO / ESTRELLA',
        label: '«Quiero marcar una época en este club y ganar cada duelo importante.»',
        reply: '«Esos cruces especiales son los que te hacen crecer. Trabajo todos los días para estar a la altura.»',
        headline: `${p.short} sueña en grande: "Quiero marcar una época"`,
        deltas: { fame: 6, fanSupport: 5, morale: 4, coachTrust: 2 },
      },
      {
        tone: 'polemica',
        toneLabel: 'POLÉMICO / PICANTE',
        label: `«A ${riv.name} lo respeto, pero cuando nos volvamos a cruzar que no pestañee.»`,
        reply: '«Los clásicos se ganan con personalidad. Yo nunca me escondo y me encanta jugarlos calientes.»',
        headline: `¡Se enciende el duelo! ${p.short} desafía a ${riv.name}`,
        deltas: { fame: 10, fanSupport: 5, coachTrust: -3, rivalIntensity: 10 },
      },
    ],
  };

  return [q1, q2, q3];
}

/**
 * Cinemática interactiva de RUEDA DE PRENSA en sala oficial:
 * jugador sentado detrás de la mesa con polo y gorra oficial del club,
 * micrófonos, flashes, fondo con escudo/patrocinadores y 3 preguntas dinámicas.
 */
export function playPressInterviewCinematic(ui, career, extra = {}, onDone = () => {}) {
  const g = ui.game;
  const nar = ensureNarrativeState(career);
  const club = getTeam(career.clubId) || TEAMS[0];
  const p = career.player;
  const crestSrc = crestURL(club, 128);
  const questions = buildPressQuestions(career, club);
  const leagueName = club.league || 'Liga Oficial';

  let qIdx = 0;
  let picked = null; // respuesta elegida en la pregunta actual
  let flashCount = 0;
  let doneSummary = false;
  const totals = {};
  const headlines = [];
  const tones = [];

  const applyDeltas = (deltas = {}) => {
    for (const [k, rawV] of Object.entries(deltas)) {
      const v = Number(rawV) || 0;
      if (!v) continue;
      totals[k] = (totals[k] || 0) + v;
      if (k === 'morale') p.morale = clamp((p.morale || 70) + v, 10, 100);
      else if (k === 'rivalIntensity' && nar.rival) nar.rival.intensity = clamp((nar.rival.intensity || 40) + v, 0, 100);
      else if (k === 'lockerRoom') nar.lockerRoom = clamp((nar.lockerRoom ?? 68) + v, 0, 100);
      else if (nar.meters && k in nar.meters) nar.meters[k] = clamp((nar.meters[k] ?? 50) + v, 0, 100);
    }
  };

  const formatDeltaTags = (map) => Object.entries(map).map(([k, v]) => {
    const lbl = NARRATIVE_METERS.find((m) => m.key === k)?.label
      || (k === 'morale' ? 'Moral' : k === 'rivalIntensity' ? 'Rivalidad' : k === 'lockerRoom' ? 'Vestuario' : k);
    return `<span class="cin-delta ${v >= 0 ? 'pos' : 'neg'}">${esc(lbl)} <b>${v >= 0 ? '+' : ''}${v}</b></span>`;
  }).join('');

  const sponsorWallItems = Array.from({ length: 12 }, (_, i) => `
    <div class="pr-wall-tile ${i % 2 === 0 ? 'alt' : ''}">
      <img src="${crestSrc}" alt="" aria-hidden="true">
      <span>${esc(club.short)}</span>
      <small>${esc(leagueName.split(' ')[0] || 'LIGA')}</small>
    </div>
  `).join('');

  const renderScene = () => {
    const q = questions[Math.min(qIdx, questions.length - 1)];
    const activeTone = doneSummary ? 'confiada' : (picked ? picked.tone : 'neutral');
    const speaking = !!picked && !doneSummary;

    const metersStrip = NARRATIVE_METERS.map((m) => `
      <div class="cin-meter">
        <span>${esc(m.label)}</span>
        <div class="cin-mbar"><i style="width:${nar.meters[m.key] ?? 50}%;background:${m.color}"></i></div>
        <b>${nar.meters[m.key] ?? 50}</b>
      </div>
    `).join('');

    const rightPanelHtml = doneSummary
      ? `
        <div class="pr-qcard is-summary">
          <div class="pr-qhead">
            <span class="pr-qpill">✓ CONFERENCIA FINALIZADA</span>
            <span class="pr-qcount">3/3 COMPLETADAS</span>
          </div>
          <h3>Titulares de portada</h3>
          <div class="pr-headline-list">
            ${headlines.map((h, i) => `<div class="pr-headline-item"><small>PORTADA ${i + 1}</small><b>“${esc(h)}”</b></div>`).join('')}
          </div>
          <div class="cin-deltas" style="margin-top:8px">${formatDeltaTags(totals)}</div>
          ${extra._wearBonusTxt ? `<p class="pr-wear-note">${esc(extra._wearBonusTxt.trim())}</p>` : ''}
          <div class="cin-actions">
            <button type="button" class="btn go big" data-act="finishPress">SALIR DE LA SALA ▶</button>
          </div>
        </div>
      `
      : picked
        ? `
          <div class="pr-qcard is-reply tone-${esc(picked.tone)}">
            <div class="pr-qhead">
              <span class="pr-qpill">🎙️ TU RESPUESTA · ${esc(picked.toneLabel)}</span>
              <span class="pr-qcount">PREGUNTA ${qIdx + 1}/${questions.length}</span>
            </div>
            <p class="pr-quote">${esc(picked.reply)}</p>
            <div class="pr-headline-box">
              <small>📰 TITULAR DE PRENSA</small>
              <b>“${esc(picked.headline)}”</b>
            </div>
            <div class="cin-deltas">${formatDeltaTags(picked.deltas)}</div>
            <div class="cin-actions">
              <button type="button" class="btn go big" data-act="nextPressQ">${qIdx < questions.length - 1 ? `SIGUIENTE PREGUNTA (${qIdx + 2}/${questions.length}) ▶` : 'VER TITULARES Y SALIR ▶'}</button>
            </div>
          </div>
        `
        : `
          <div class="pr-qcard">
            <div class="pr-qhead">
              <span class="pr-qpill">● ${esc(q.badge)}</span>
              <span class="pr-qcount">PREGUNTA ${qIdx + 1}/${questions.length}</span>
            </div>
            <div class="pr-reporter">${esc(q.reporter)}</div>
            <p class="pr-qtext">“${esc(q.text)}”</p>
            <div class="pr-choices">
              ${q.choices.map((c, idx) => `
                <button type="button" class="cin-choice tone-${esc(c.tone)}" data-act="answerPress" data-arg="${idx}">
                  <span class="cin-tone-tag">${idx + 1}. ${esc(c.toneLabel)}</span>
                  <b>${esc(c.label)}</b>
                </button>
              `).join('')}
            </div>
          </div>
        `;

    ui.render('cinematic-press', `
      <div class="pr-stage ${flashCount > 0 ? 'has-flash' : ''}" data-flash="${flashCount % 2}" style="--pr-accent:${club?.home?.accent || '#38bdf8'};--pr-primary:${club?.home?.shirt || '#1d4ed8'}">
        <div class="pr-spot s1"></div>
        <div class="pr-spot s2"></div>
        <div class="pr-flash-layer"></div>

        <div class="cin-letterbox top pr-topbar">
          <span class="cin-cam-tag">● SALA DE PRENSA · EN VIVO</span>
          <span class="cin-badge">${esc(club.name.toUpperCase())} · POLO Y GORRA OFICIAL</span>
        </div>

        <div class="pr-room">
          <!-- Pared de patrocinadores / step-and-repeat -->
          <div class="pr-wall" aria-hidden="true">${sponsorWallItems}</div>

          <!-- Medidores de carrera -->
          <div class="pr-meters-hud">${metersStrip}</div>

          <!-- Badges visuales de indumentaria oficial (assets locales) -->
          <div class="pr-ref-badges">
            <div class="pr-ref-chip">
              <img src="./src/assets/career/casual/wear_polo.jpg" alt="Polo y gorra oficial">
              <span>Polo y gorra</span>
            </div>
            <div class="pr-ref-chip">
              <img src="./src/assets/career/lifestyle/life_press_mic.jpg" alt="Micrófono oficial de prensa">
              <span>Prensa oficial</span>
            </div>
          </div>

          <!-- Jugador sentado detrás de la mesa -->
          <div class="pr-seated-wrap">
            ${renderSeatedPressPlayerSVG(p, club, { tone: activeTone, speaking, isCaptain: !!nar.isCaptain, crestSrc })}
          </div>

          <!-- Mesa de conferencia con micrófonos, agua y placa de nombre -->
          <div class="pr-desk">
            <div class="pr-desk-accent"></div>
            <div class="pr-desk-top">
              <div class="pr-water" aria-hidden="true">
                <i class="pr-bottle"></i>
                <i class="pr-glass"></i>
              </div>
              <div class="pr-mics" aria-hidden="true">
                <div class="pr-mic m1"><span class="pr-mic-head"></span><span class="pr-mic-flag">${esc(club.short.slice(0, 3))}</span><span class="pr-mic-stem"></span></div>
                <div class="pr-mic m2"><span class="pr-mic-head"></span><span class="pr-mic-flag alt">TV</span><span class="pr-mic-stem"></span></div>
                <div class="pr-mic m3"><span class="pr-mic-head"></span><span class="pr-mic-flag">FC</span><span class="pr-mic-stem"></span></div>
              </div>
              <div class="pr-nameplate">
                <img src="${crestSrc}" alt="">
                <div>
                  <b>${esc(p.name)}</b>
                  <small>#${p.number} · ${esc(p.pos)} · ${esc(club.short)}</small>
                </div>
              </div>
            </div>
          </div>

          <!-- Siluetas borrosas de periodistas en primer plano -->
          <div class="pr-sil s-left" aria-hidden="true"></div>
          <div class="pr-sil s-right" aria-hidden="true"></div>
        </div>

        <div class="cin-letterbox bottom pr-bottom">
          ${rightPanelHtml}
          ${!doneSummary ? `<div class="pr-skip-row"><button type="button" class="cin-skip" data-act="finishPress">SALIR SIN TERMINAR</button></div>` : ''}
        </div>
      </div>
    `, {
      answerPress: (idxStr) => {
        const idx = Number(idxStr);
        const choice = q.choices[idx];
        if (!choice) return;
        picked = choice;
        flashCount += 1;
        applyDeltas(choice.deltas);
        headlines.push(choice.headline);
        tones.push(choice.tone);
        g?.audio?.ui?.('ok');
        savePlayerCareer(career);
        renderScene();
      },
      nextPressQ: () => {
        g?.audio?.ui?.('ok');
        if (qIdx < questions.length - 1) {
          qIdx += 1;
          picked = null;
          flashCount += 1;
          renderScene();
          return;
        }
        // Finalizar rueda de prensa: aplicar bono de indumentaria oficial y guardar titular en diario/noticias
        const wearTxt = applyPressWearBonus(career);
        extra._wearBonusTxt = wearTxt;
        if (headlines.length) {
          if (!Array.isArray(nar.journal)) nar.journal = [];
          nar.journal.unshift({
            season: career.season || 1,
            week: career.week || 1,
            title: headlines[0],
            tone: tones[0] || 'humilde',
          });
          if (!Array.isArray(career.news)) career.news = [];
          career.news.unshift({
            week: career.week || 1,
            text: `🎙️ Rueda de prensa: "${headlines[0]}"${wearTxt}`,
          });
        }
        doneSummary = true;
        savePlayerCareer(career);
        renderScene();
      },
      finishPress: () => {
        savePlayerCareer(career);
        g?.audio?.ui?.('ok');
        onDone({ headlines, totals, wearBonusTxt: extra._wearBonusTxt || '' });
      },
    }, () => {
      savePlayerCareer(career);
      onDone({ headlines, totals, wearBonusTxt: extra._wearBonusTxt || '' });
    });
  };

  renderScene();
}
