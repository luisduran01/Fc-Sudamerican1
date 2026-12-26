// Motor ligero de cinemáticas y diálogos interactivos para el Modo Carrera de Jugador:
// cámara dinámica (jugador/DT/rival/estadio/túnel/trofeo/médico), retratos SVG reactivos,
// transiciones suaves, efecto máquina de escribir, 3 opciones de respuesta con impacto real
// en los medidores y pantalla de legado al retirar al futbolista.

import { getTeam, TEAMS } from '../data/TeamsData.js';
import {
  NARRATIVE_METERS, ensureNarrativeState, fillNarrativeTemplate, applyNarrativeChoice, markCinematicSeen,
} from '../career/NarrativeSystem.js';
import { savePlayerCareer } from '../career/CareerSave.js';
import { renderPlayerAvatarSVG } from './PlayerCareerUI.js';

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
