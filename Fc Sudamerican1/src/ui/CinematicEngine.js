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
