// Colección de 10 cinemáticas animadas especiales para el Modo Carrera de Jugador.
// Todas usan encuadre responsivo de cuerpo completo (cabeza a botines) tanto en celular
// vertical/horizontal como en escritorio, SFX sintetizados y equipamiento real del jugador.

import { getTeam, TEAMS } from '../data/TeamsData.js';
import { crestURL } from '../render/Crests.js';
import {
  getEquippedCustomItem,
  renderCustomWatchSVG,
  renderCustomChainSVG,
  renderCustomHouseSVG,
  renderBrandBadgeSVG,
} from '../career/WealthSystem.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const ASSETS = {
  stadium: '/src/assets/images/stadium_hero_bg_1797715628128.jpg',
  trophy: '/src/assets/images/copa_trophy_hero_1797715629104.jpg',
  tunnel: '/src/assets/images/match_tunnel_bg_1797715628279.jpg',
  locker: '/src/assets/images/player_career_locker_1797799471216.jpg',
  hub: '/src/assets/images/club_hub_banner_1797715627827.jpg',
  transfer: '/src/assets/images/transfer_desk_banner_1797799471713.jpg',
};

export const SPECIAL_CINEMATICS = [
  { id: 'car_arrival', ico: '🏎️', title: 'Llegada en Auto', tag: 'ACCESO VIP', kicker: 'DEPORTIVO DE LUJO', bonus: '+8 FAMA', sub: '+3 MORAL / SEM', cam: 'CAM VIP · ACCESO PRINCIPAL' },
  { id: 'jet_arrival', ico: '✈️', title: 'Jet Privado', tag: 'PISTA VIP', kicker: 'VUELO PRIVADO ÉLITE', bonus: '+10 FAMA', sub: '+4 ENERGÍA / SEM', cam: 'CAM AÉREA · PISTA PRIVADA' },
  { id: 'yacht_party', ico: '🛥️', title: 'Superyate VIP', tag: 'ALTA MAR', kicker: 'FIESTA EN EL SUPERYATE', bonus: '+9 FAMA', sub: '+5 MORAL / SEM', cam: 'CAM DRON · COSTA DORADA' },
  { id: 'club_unveil', ico: '🏟️', title: 'Presentación Oficial', tag: 'ESTADIO', kicker: 'ÍDOLO ANTE LA HINCHADA', bonus: '+12 HINCHADA', sub: '+6 FAMA', cam: 'CAM 1 · CAMPO CENTRAL' },
  { id: 'red_carpet', ico: '🌟', title: 'Alfombra Roja', tag: 'GALA VIP', kicker: 'NOCHE DE ESTRELLAS', bonus: '+10 FAMA', sub: 'FLASHES MUNDIALES', cam: 'CAM GALA · ALFOMBRA ROJA' },
  { id: 'bling_showcase', ico: '⌚', title: 'Bóveda de Joyas', tag: 'BOUTIQUE', kicker: 'RELOJ Y CADENA DE ÉLITE', bonus: 'ESTILO PRO', sub: 'VISIBLE EN 3D', cam: 'CAM MACRO · BÓVEDA VIP' },
  { id: 'house_reveal', ico: '🏠', title: 'Estreno de Mansión', tag: 'RESIDENCIA', kicker: 'NUEVA PROPIEDAD PRIVADA', bonus: '+7 FAMA', sub: '+4 MORAL / SEM', cam: 'CAM GRÚA · PORTÓN REAL' },
  { id: 'press_conf', ico: '🎤', title: 'Rueda de Prensa', tag: 'MEDIOS', kicker: 'CONFERENCIA MUNDIAL', bonus: '+6 FAMA', sub: 'TITULARES DE PORTADA', cam: 'CAM TV · SALA DE PRENSA' },
  { id: 'trophy_night', ico: '🏆', title: 'Noche de Campeón', tag: 'TROFEO', kicker: 'GLORIA CONTINENTAL', bonus: '+15 FAMA', sub: 'LEYENDA DEL CLUB', cam: 'CAM GALA · PODIO DORADO' },
  { id: 'brand_shoot', ico: '📸', title: 'Sesión de Marca', tag: 'PORTADA', kicker: 'IMAGEN INTERNACIONAL', bonus: '+10% REGALÍAS', sub: 'PORTADA GLOBAL', cam: 'CAM ESTUDIO · EDITORIAL' },
  { id: 'heli_arrival', ico: '🚁', title: 'Helicóptero al Estadio', tag: 'ÉLITE', kicker: 'ATERRIZAJE EN CANCHA', bonus: '+14 FAMA', sub: 'ENTRADA ÉPICA', cam: 'CAM HELI · CÍRCULO CENTRAL' },
  { id: 'bus_chrome_hearts', ico: '🚌', title: 'Bus Chrome Hearts', tag: 'PREPARTIDO', kicker: 'LLEGADA A LA CANCHA', bonus: '+5 MORAL', sub: 'CONVOCADO AL PARTIDO', cam: 'CAM TÚNEL · BUS OFICIAL' },
];

export const NEW_SPECIAL_CINEMATICS = SPECIAL_CINEMATICS.filter((c) => c.id !== 'car_arrival');

/** SFX sintetizados variados para cada una de las 10 cinemáticas especiales. */
export function playSpecialCinemaSFX(audio, id) {
  if (!audio || audio.muted) return;
  try {
    const ctx = audio.ctx || (window.AudioContext ? new AudioContext() : null);
    if (!ctx) return;
    const now = ctx.currentTime;
    const tone = (type, f0, f1, start, dur, vol = 0.06) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, now + start);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + start + dur);
      g.gain.setValueAtTime(0.0001, now + start);
      g.gain.linearRampToValueAtTime(vol, now + start + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now + start);
      o.stop(now + start + dur + 0.04);
    };
    const chime = (notes, start = 0.25, step = 0.14) => {
      notes.forEach((n, i) => tone('triangle', n, n * 1.01, start + i * step, 0.34, 0.05));
    };

    if (id === 'jet_arrival') {
      tone('sawtooth', 160, 52, 0, 1.8, 0.045);
      chime([523, 659, 784], 1.1, 0.12);
    } else if (id === 'yacht_party') {
      tone('sine', 196, 146, 0, 0.9, 0.04);
      chime([392, 494, 587, 784], 0.35, 0.15);
    } else if (id === 'club_unveil') {
      tone('triangle', 92, 62, 0, 1.0, 0.07);
      chime([440, 554, 659, 880], 0.3, 0.11);
    } else if (id === 'red_carpet' || id === 'press_conf' || id === 'brand_shoot') {
      [0.35, 0.68, 1.05, 1.48].forEach((t) => tone('square', 980, 320, t, 0.06, 0.032));
      chime([587, 740, 880], 0.85, 0.14);
    } else if (id === 'bling_showcase') {
      chime([1046, 1318, 1568, 2093], 0.2, 0.12);
    } else if (id === 'house_reveal') {
      chime([330, 415, 494, 659], 0.25, 0.16);
    } else if (id === 'trophy_night') {
      chime([523, 659, 784, 1046, 1318], 0.15, 0.12);
    } else if (id === 'heli_arrival') {
      for (let i = 0; i < 8; i++) tone('sawtooth', 72, 48, i * 0.22, 0.15, 0.04);
      chime([523, 659, 784], 1.2, 0.14);
    } else if (id === 'bus_chrome_hearts') {
      // Hiss de freno de aire del bus + flashes de cámaras + acorde nocturno
      tone('sawtooth', 520, 140, 0.15, 0.45, 0.028);
      tone('triangle', 68, 46, 0, 1.1, 0.055);
      [0.65, 1.05, 1.42, 1.85].forEach((t) => tone('square', 1100, 340, t, 0.055, 0.026));
      chime([293.7, 349.2, 440, 587.3], 0.9, 0.15);
    } else {
      chime([440, 554, 659], 0.2, 0.14);
    }
  } catch { /* audio opcional */ }
}

function getGearBadges(player) {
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
  return list;
}

function confettiBurst(colors = ['#facc15', '#38bdf8', '#f8fafc', '#ef4444'], count = 18) {
  return `<div class="vcine-confetti" aria-hidden="true">${Array.from({ length: count }, (_, i) => {
    const left = (i * 5.7 + (i % 3) * 2) % 98;
    const delay = ((i * 0.21) % 2.4).toFixed(2);
    const dur = (2.6 + (i % 4) * 0.45).toFixed(2);
    const col = colors[i % colors.length];
    return `<i style="left:${left}%;background:${col};animation-delay:${delay}s;animation-duration:${dur}s"></i>`;
  }).join('')}</div>`;
}

function flashDots() {
  return `<div class="car-arr-flashes" aria-hidden="true">
    <i class="fl f1"></i><i class="fl f2"></i><i class="fl f3"></i>
    <i class="fl f4"></i><i class="fl f5"></i><i class="fl f6"></i>
  </div>`;
}

function spotlightBeams() {
  return `<div class="car-arr-beams" aria-hidden="true">
    <i class="beam b1"></i><i class="beam b2"></i><i class="beam b3"></i>
  </div>`;
}

function renderJetSVG(accent) {
  return `<svg viewBox="0 0 460 150" class="vcine-prop-svg" aria-hidden="true">
    <defs>
      <linearGradient id="jetBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f8fafc"/><stop offset="60%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#475569"/>
      </linearGradient>
    </defs>
    <path d="M24 88 Q80 62 180 60 L356 62 Q420 66 442 84 Q422 98 360 100 L96 100 Q46 98 24 88 Z" fill="url(#jetBody)" stroke="#1e293b" stroke-width="2"/>
    <path d="M76 64 L40 16 L84 16 L132 62 Z" fill="url(#jetBody)" stroke="${accent}" stroke-width="2"/>
    <path d="M48 80 L414 82" stroke="${accent}" stroke-width="5"/>
    <path d="M168 96 L278 134 L318 130 L246 94 Z" fill="#94a3b8" stroke="#1e293b" stroke-width="1.5"/>
    <ellipse cx="144" cy="96" rx="34" ry="11" fill="#1e293b" stroke="#94a3b8" stroke-width="2"/>
    <circle cx="110" cy="96" r="7" fill="#38bdf8" opacity="0.8"/>
    <path d="M368 68 Q404 68 424 80 L368 80 Z" fill="#0ea5e9" opacity="0.82"/>
    <g fill="#0f172a">
      <circle cx="186" cy="74" r="5"/><circle cx="212" cy="74" r="5"/><circle cx="238" cy="74" r="5"/>
      <circle cx="264" cy="74" r="5"/><circle cx="290" cy="74" r="5"/><circle cx="316" cy="74" r="5"/>
    </g>
    <polygon points="338,100 364,100 344,142 320,142" fill="#facc15" opacity="0.88"/>
    <line x1="334" y1="112" x2="358" y2="112" stroke="#0f172a" stroke-width="2"/>
    <line x1="328" y1="126" x2="352" y2="126" stroke="#0f172a" stroke-width="2"/>
  </svg>`;
}

function renderYachtSVG(accent) {
  return `<svg viewBox="0 0 460 155" class="vcine-prop-svg" aria-hidden="true">
    <defs>
      <linearGradient id="ytHull" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#94a3b8"/>
      </linearGradient>
    </defs>
    <path d="M22 92 L374 92 L438 66 L418 118 L52 122 Z" fill="url(#ytHull)" stroke="#0f172a" stroke-width="2"/>
    <path d="M68 92 L92 62 L298 62 L352 92 Z" fill="#f8fafc" stroke="#334155" stroke-width="1.5"/>
    <path d="M126 62 L144 36 L252 36 L282 62 Z" fill="#e2e8f0" stroke="#334155" stroke-width="1.5"/>
    <rect x="114" y="68" width="184" height="14" rx="4" fill="#0f172a"/>
    <rect x="148" y="42" width="104" height="10" rx="3" fill="#0ea5e9" opacity="0.82"/>
    <path d="M40 104 L418 98" stroke="${accent}" stroke-width="4.5"/>
    <line x1="202" y1="36" x2="202" y2="10" stroke="#cbd5e1" stroke-width="3"/>
    <circle cx="202" cy="10" r="4" fill="#facc15"/>
    <g fill="#fef08a"><circle cx="96" cy="108" r="3"/><circle cx="132" cy="108" r="3"/><circle cx="168" cy="108" r="3"/><circle cx="204" cy="108" r="3"/></g>
  </svg>`;
}

function renderHeliSVG(accent) {
  return `<svg viewBox="0 0 380 155" class="vcine-prop-svg" aria-hidden="true">
    <ellipse cx="176" cy="24" rx="146" ry="7" fill="#e2e8f0" opacity="0.55" class="vcine-rotor"/>
    <rect x="168" y="22" width="16" height="22" fill="#334155"/>
    <path d="M18 68 L112 72 L132 52 Q216 40 278 66 Q306 80 302 104 Q264 122 186 122 Q126 120 112 96 L28 84 Z" fill="#0f172a" stroke="${accent}" stroke-width="3"/>
    <path d="M214 58 Q266 58 290 88 L214 88 Z" fill="#38bdf8" opacity="0.72"/>
    <path d="M14 48 L28 82 L14 96 L4 74 Z" fill="${accent}"/>
    <circle cx="14" cy="70" r="14" fill="none" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="6 4"/>
    <line x1="138" y1="120" x2="138" y2="140" stroke="#94a3b8" stroke-width="4"/>
    <line x1="252" y1="120" x2="252" y2="140" stroke="#94a3b8" stroke-width="4"/>
    <line x1="112" y1="140" x2="282" y2="140" stroke="#cbd5e1" stroke-width="5" stroke-linecap="round"/>
    <polygon points="274,104 352,155 218,155" fill="#fef08a" opacity="0.18"/>
  </svg>`;
}

function renderTrophySVG() {
  return `<svg viewBox="0 0 180 220" class="vcine-prop-svg vcine-trophy-svg" aria-hidden="true">
    <defs>
      <linearGradient id="trGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fef9c3"/><stop offset="45%" stop-color="#eab308"/><stop offset="100%" stop-color="#854d0e"/>
      </linearGradient>
    </defs>
    <path d="M46 28 H134 V78 Q134 128 90 132 Q46 128 46 78 Z" fill="url(#trGold)" stroke="#fef08a" stroke-width="2"/>
    <path d="M46 42 Q12 42 18 76 Q24 98 48 96" fill="none" stroke="url(#trGold)" stroke-width="10" stroke-linecap="round"/>
    <path d="M134 42 Q168 42 162 76 Q156 98 132 96" fill="none" stroke="url(#trGold)" stroke-width="10" stroke-linecap="round"/>
    <rect x="78" y="130" width="24" height="32" fill="url(#trGold)"/>
    <rect x="52" y="160" width="76" height="16" rx="4" fill="#92400e" stroke="#facc15" stroke-width="2"/>
    <rect x="42" y="176" width="96" height="24" rx="4" fill="#0f172a" stroke="#eab308" stroke-width="2"/>
    <text x="90" y="192" text-anchor="middle" font-size="11" font-weight="900" fill="#fde047">CAMPEÓN</text>
  </svg>`;
}

/** Cruz gótica estilizada tipo Chrome Hearts para estampados SVG. */
function gothicCrossPath(cx, cy, s = 1, fill = '#f8fafc', stroke = '#0f172a') {
  return `<g transform="translate(${cx} ${cy}) scale(${s})">
    <path d="M-3.4 -11 Q0 -8 3.4 -11 L2.1 -3.6 L10.6 -3.6 Q7.8 0 10.6 3.6 L2.1 3.6 L3.4 11 Q0 8 -3.4 11 L-2.1 3.6 L-10.6 3.6 Q-7.8 0 -10.6 -3.6 L-2.1 -3.6 Z" fill="${fill}" stroke="${stroke}" stroke-width="0.9" stroke-linejoin="round"/>
    <circle cx="0" cy="0" r="1.45" fill="${stroke}"/>
  </g>`;
}

function renderTeamBusSVG(club, accent) {
  const primary = club?.home?.shirt || '#0f172a';
  const clubLogo = crestURL(club, 64);
  return `<svg viewBox="0 0 540 215" class="vcine-bus-svg" aria-hidden="true">
    <defs>
      <linearGradient id="busBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1e293b"/>
        <stop offset="52%" stop-color="#0b1120"/>
        <stop offset="100%" stop-color="#020617"/>
      </linearGradient>
      <linearGradient id="busWin" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#334155"/><stop offset="55%" stop-color="#0f172a"/><stop offset="100%" stop-color="#020617"/>
      </linearGradient>
      <linearGradient id="busHead" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#fef9c3" stop-opacity="0.72"/><stop offset="100%" stop-color="#fef08a" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <!-- Haz de faros -->
    <polygon points="502,138 540,118 540,178 502,162" fill="url(#busHead)"/>
    <!-- Sombra suelo -->
    <ellipse cx="268" cy="186" rx="242" ry="12" fill="#000" opacity="0.62"/>
    <!-- Carrocería del bus oficial -->
    <path d="M22 46 Q22 24 48 24 L468 24 Q502 24 510 56 L516 142 Q516 168 490 168 L38 168 Q22 168 22 148 Z" fill="url(#busBody)" stroke="${accent}" stroke-width="2.6"/>
    <!-- Franja del club -->
    <path d="M24 114 L513 114 L515 130 L24 130 Z" fill="${primary}" opacity="0.92"/>
    <path d="M24 130 L515 130 L515 135 L24 135 Z" fill="${accent}"/>
    <!-- Ventanas panorámicas polarizadas -->
    <rect x="44" y="40" width="320" height="58" rx="9" fill="url(#busWin)" stroke="#475569" stroke-width="1.6"/>
    <path d="M44 40 L92 98 M142 40 L190 98 M240 40 L288 98" stroke="rgba(255,255,255,0.08)" stroke-width="8"/>
    <path d="M442 40 L488 40 Q502 40 505 78 L506 98 L442 98 Z" fill="url(#busWin)" stroke="#475569" stroke-width="1.6"/>
    <!-- Letrero LED frontal -->
    <rect x="446" y="29" width="44" height="8" rx="2" fill="#020617"/>
    <text x="468" y="35.6" text-anchor="middle" font-size="6.2" font-weight="900" fill="${accent}">${esc(club?.short || 'BUS')}</text>
    <!-- Cruces góticas sutiles laterales -->
    ${gothicCrossPath(96, 122, 0.42, '#f8fafc', '#020617')}
    ${gothicCrossPath(226, 122, 0.42, '#f8fafc', '#020617')}
    <!-- Escudo del club -->
    <image href="${clubLogo}" x="136" y="106" width="44" height="44" opacity="0.95"/>
    <text x="278" y="149" text-anchor="middle" font-size="11.5" font-weight="900" fill="#e2e8f0" letter-spacing="2.4">${esc((club?.name || 'CLUB OFICIAL').toUpperCase().slice(0, 22))}</text>
    <!-- Puerta neumática corrediza abierta -->
    <rect x="378" y="42" width="54" height="126" rx="4" fill="#020617" stroke="${accent}" stroke-width="2"/>
    <rect x="382" y="46" width="46" height="118" rx="3" fill="#0f172a"/>
    <line x1="382" y1="142" x2="428" y2="142" stroke="#facc15" stroke-width="2.5"/>
    <line x1="382" y1="154" x2="428" y2="154" stroke="#94a3b8" stroke-width="2.2"/>
    <rect class="vcine-bus-door" x="378" y="42" width="54" height="126" rx="4" fill="#1e293b" stroke="#64748b" stroke-width="1.6"/>
    <!-- Faro frontal -->
    <ellipse cx="508" cy="148" rx="6" ry="9" fill="#fef9c3"/>
    <!-- Ruedas -->
    <g>
      <circle cx="122" cy="168" r="24" fill="#020617" stroke="#334155" stroke-width="3"/>
      <circle cx="122" cy="168" r="12" fill="#475569" stroke="${accent}" stroke-width="1.6"/>
      <circle cx="122" cy="168" r="4" fill="#e2e8f0"/>
      <circle cx="436" cy="168" r="24" fill="#020617" stroke="#334155" stroke-width="3"/>
      <circle cx="436" cy="168" r="12" fill="#475569" stroke="${accent}" stroke-width="1.6"/>
      <circle cx="436" cy="168" r="4" fill="#e2e8f0"/>
    </g>
  </svg>`;
}

/** Jugador cuerpo completo con sudadera del equipo Chrome Hearts, gorra hacia atrás llena de cruces, gafas, reloj, cadenas y anillos. */
function renderChromeHeartsPlayerSVG(player, club) {
  const ap = player?.appearance || {};
  const skin = ap.skin || '#c98e62';
  const primary = club?.home?.shirt || '#111827';
  const accent = (club?.home?.accent && club.home.accent !== '#ffffff') ? club.home.accent : '#e2e8f0';
  const clubLogo = crestURL(club, 64);
  const hoodieCol = '#0d111a';
  const hoodieTrim = primary;
  const hairBase = ap.hairColor || '#171412';
  const bootP = ap.bootPrimary || '#f8fafc';
  const bootA = ap.bootAccent || accent;

  // Cadenas apiladas reales del jugador
  const chColors = [];
  if (Array.isArray(ap.customChains) && ap.customChains.length) {
    ap.customChains.slice(0, 4).forEach((c) => chColors.push({ col: c.color || '#f5c542', iced: !!c.iced }));
  } else if (ap.customChainCfg) {
    chColors.push({ col: ap.customChainCfg.color || '#f5c542', iced: !!ap.customChainCfg.iced });
  } else if (Array.isArray(ap.chains) && ap.chains.length) {
    ap.chains.slice(0, 3).forEach((id) => chColors.push({ col: id.includes('silver') || id.includes('chrome') || id.includes('diamond') ? '#e2e8f0' : '#facc15', iced: id === 'diamond_chain' }));
  } else {
    chColors.push({ col: '#e2e8f0', iced: true });
    chColors.push({ col: '#facc15', iced: false });
  }
  const chainsSVG = chColors.map((c, i) => {
    const drop = 112 + i * 7.5;
    return `<path d="M97 92 Q110 ${drop} 123 92" fill="none" stroke="rgba(0,0,0,0.55)" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M97 92 Q110 ${drop} 123 92" fill="none" stroke="${c.col}" stroke-width="2.7" stroke-linecap="round" stroke-dasharray="${c.iced ? '2 2' : 'none'}"/>
      ${i === chColors.length - 1 ? gothicCrossPath(110, (92 + drop) * 0.52 + 4, 0.45, c.col, '#020617') : ''}`;
  }).join('');

  // Reloj y anillos visibles en manos de 5 dedos
  const watchCol = ap.customWatchCfg?.caseColor || (ap.watch && ap.watch !== 'none' ? '#facc15' : '#e2e8f0');
  const ringLeft = (Array.isArray(ap.customRings) && ap.customRings.some((r) => r.hand === 'left')) || (Array.isArray(ap.rings) && ap.rings.length > 0);
  const ringRight = (Array.isArray(ap.customRings) && ap.customRings.some((r) => r.hand === 'right')) || (Array.isArray(ap.rings) && ap.rings.length > 1);
  const hand5 = (cx, isLeft, hasRing) => {
    const dir = isLeft ? -1 : 1;
    return `<g>
      <rect x="${cx - 6.5}" y="170" width="13" height="10" rx="4" fill="${skin}"/>
      <rect x="${cx + (dir > 0 ? 5.5 : -9.5)}" y="172" width="4" height="8" rx="2" fill="${skin}" transform="rotate(${dir * 26} ${cx + dir * 7} 173)"/>
      <rect x="${cx - 6.5}" y="177" width="2.8" height="9" rx="1.4" fill="${skin}"/>
      <rect x="${cx - 3.3}" y="177" width="2.9" height="10.5" rx="1.4" fill="${skin}"/>
      <rect x="${cx}" y="177" width="2.9" height="9.8" rx="1.4" fill="${skin}"/>
      <rect x="${cx + 3.2}" y="177" width="2.6" height="8" rx="1.3" fill="${skin}"/>
      ${hasRing ? `<rect x="${cx - 0.5}" y="180.5" width="3.8" height="2.4" rx="0.8" fill="#e2e8f0" stroke="#0f172a" stroke-width="0.4"/><circle cx="${cx + 1.4}" cy="181.2" r="1.2" fill="#bae6fd"/>` : ''}
    </g>`;
  };

  return `<svg viewBox="0 0 220 302" class="pc-avatar-svg vcine-ch-player-svg" aria-label="Jugador llegando en bus estilo Chrome Hearts">
    <defs>
      <radialGradient id="chGlow" cx="50%" cy="86%" r="50%">
        <stop offset="0%" stop-color="rgba(248,250,252,0.28)"/><stop offset="100%" stop-color="rgba(0,0,0,0)"/>
      </radialGradient>
      <linearGradient id="lensGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#334155"/><stop offset="45%" stop-color="#020617"/><stop offset="100%" stop-color="#1e293b"/>
      </linearGradient>
    </defs>
    <ellipse cx="110" cy="276" rx="74" ry="13" fill="url(#chGlow)"/>
    <!-- Pantalón jogger oscuro con cruces góticas laterales -->
    <rect x="78" y="172" width="28" height="92" rx="10" fill="#0b101b" stroke="#1e293b" stroke-width="1"/>
    <rect x="114" y="172" width="28" height="92" rx="10" fill="#0b101b" stroke="#1e293b" stroke-width="1"/>
    ${gothicCrossPath(90, 206, 0.58, '#e2e8f0', '#020617')}
    ${gothicCrossPath(90, 232, 0.52, '#f8fafc', '#020617')}
    ${gothicCrossPath(130, 206, 0.58, '#e2e8f0', '#020617')}
    ${gothicCrossPath(130, 232, 0.52, '#f8fafc', '#020617')}
    <!-- Sneakers de llegada -->
    <path d="M74 261 h33 v11 q0 5 -6 5 h-26 q-6 0 -4 -6 z" fill="${bootP}" stroke="#0f172a" stroke-width="1"/>
    <path d="M113 261 h33 q6 0 4 6 q-2 10 -8 10 h-29 z" fill="${bootP}" stroke="#0f172a" stroke-width="1"/>
    <rect x="76" y="269" width="28" height="3.2" rx="1.5" fill="${bootA}"/>
    <rect x="116" y="269" width="28" height="3.2" rx="1.5" fill="${bootA}"/>
    <!-- Capucha atrás del cuello -->
    <path d="M74 96 Q110 72 146 96 Q142 118 110 120 Q78 118 74 96 Z" fill="${hoodieCol}" stroke="${hoodieTrim}" stroke-width="1.6"/>
    <!-- Mangas de la sudadera Chrome Hearts -->
    <rect x="53" y="96" width="24" height="72" rx="10" fill="${hoodieCol}" stroke="${hoodieTrim}" stroke-width="1.2"/>
    <rect x="143" y="96" width="24" height="72" rx="10" fill="${hoodieCol}" stroke="${hoodieTrim}" stroke-width="1.2"/>
    <!-- Estampados de cruces góticas en mangas -->
    ${gothicCrossPath(65, 118, 0.56, '#f8fafc', '#020617')}
    ${gothicCrossPath(65, 140, 0.56, '#e2e8f0', '#020617')}
    ${gothicCrossPath(65, 160, 0.42, '#f8fafc', '#020617')}
    ${gothicCrossPath(155, 118, 0.56, '#f8fafc', '#020617')}
    ${gothicCrossPath(155, 140, 0.56, '#e2e8f0', '#020617')}
    ${gothicCrossPath(155, 160, 0.42, '#f8fafc', '#020617')}
    <!-- Manos con 5 dedos + anillos -->
    ${hand5(65, true, ringLeft)}
    ${hand5(155, false, ringRight)}
    <!-- Reloj de lujo visible sobre el puño -->
    <rect x="53" y="164" width="24" height="6" rx="2" fill="${watchCol}" stroke="#020617" stroke-width="0.7"/>
    <circle cx="65" cy="167" r="4.2" fill="#0f172a" stroke="${watchCol}" stroke-width="1.4"/>
    <!-- Torso sudadera del equipo estilo Chrome Hearts (llena de cruces) -->
    <path d="M72 95 L148 95 L145 178 Q110 183 75 178 Z" fill="${hoodieCol}" stroke="${hoodieTrim}" stroke-width="2"/>
    <!-- Franja/puño inferior y cremallera -->
    <rect x="75" y="170" width="70" height="8" rx="2" fill="${hoodieTrim}" opacity="0.88"/>
    <line x1="110" y1="95" x2="110" y2="177" stroke="#94a3b8" stroke-width="1.8" stroke-dasharray="2.5 2"/>
    <!-- Cordones de la capucha -->
    <line x1="101" y1="98" x2="99" y2="128" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round"/>
    <line x1="119" y1="98" x2="121" y2="128" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round"/>
    <!-- Parches de cruces Chrome Hearts en todo el pecho y abdomen -->
    ${gothicCrossPath(90, 118, 0.72, '#f8fafc', '#020617')}
    ${gothicCrossPath(130, 118, 0.72, '#f8fafc', '#020617')}
    ${gothicCrossPath(88, 146, 0.62, '#e2e8f0', '#020617')}
    ${gothicCrossPath(132, 146, 0.62, '#e2e8f0', '#020617')}
    ${gothicCrossPath(110, 160, 0.56, '#f8fafc', '#020617')}
    <!-- Escudo del equipo en el pecho izquierdo -->
    <image href="${clubLogo}" x="119" y="102" width="17" height="17" opacity="0.95"/>
    <!-- Cuello -->
    <rect x="99" y="81" width="22" height="16" rx="5" fill="${skin}"/>
    <!-- Cadenas apiladas -->
    ${chainsSVG}
    <!-- Orejas -->
    <ellipse cx="85" cy="65" rx="3.6" ry="5.8" fill="${skin}"/>
    <ellipse cx="135" cy="65" rx="3.6" ry="5.8" fill="${skin}"/>
    <!-- Cabeza -->
    <rect x="86" y="42" width="48" height="47" rx="18" fill="${skin}"/>
    <!-- Pelo saliendo por los lados bajo la gorra -->
    <path d="M84 55 Q86 48 92 49 L92 59 Q85 59 84 55 Z" fill="${hairBase}"/>
    <path d="M136 55 Q134 48 128 49 L128 59 Q135 59 136 55 Z" fill="${hairBase}"/>
    <!-- Gorra hacia atrás estilo Chrome Hearts cubierta de cruces -->
    <path d="M77 50 Q78 24 110 23 Q142 24 143 50 Z" fill="#090d16" stroke="#cbd5e1" stroke-width="1.4"/>
    <!-- Visera hacia atrás saliendo atrás/lateral -->
    <path d="M134 46 Q156 44 161 52 Q151 56 134 53 Z" fill="#05080f" stroke="#94a3b8" stroke-width="1"/>
    <!-- Arco de ajuste delantero de la gorra hacia atrás -->
    <rect x="97" y="43" width="26" height="8" rx="4" fill="#1e293b" stroke="#64748b" stroke-width="1"/>
    <path d="M98 48 Q110 38 122 48" fill="${skin}" opacity="0.22"/>
    <!-- Cruces Chrome Hearts cubriendo toda la gorra -->
    ${gothicCrossPath(110, 33, 0.72, '#f8fafc', '#020617')}
    ${gothicCrossPath(93, 39, 0.56, '#e2e8f0', '#020617')}
    ${gothicCrossPath(127, 39, 0.56, '#e2e8f0', '#020617')}
    ${gothicCrossPath(102, 46, 0.34, '#f8fafc', '#020617')}
    ${gothicCrossPath(118, 46, 0.34, '#f8fafc', '#020617')}
    <!-- Lentes oscuros / gafas de sol con reflejo -->
    <path d="M89 60 Q110 56 131 60 L129 69.5 Q120 71 113 66.5 L107 66.5 Q100 71 91 69.5 Z" fill="url(#lensGrad)" stroke="#e2e8f0" stroke-width="1.5"/>
    <line x1="93" y1="61.5" x2="101" y2="67.5" stroke="rgba(255,255,255,0.68)" stroke-width="1.4" stroke-linecap="round"/>
    <line x1="115" y1="61.5" x2="123" y2="67.5" stroke="rgba(255,255,255,0.52)" stroke-width="1.2" stroke-linecap="round"/>
    <!-- Nariz y sonrisa confiada -->
    <path d="M108 69 L110 74 L113 73" fill="none" stroke="rgba(0,0,0,0.28)" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M103 78 Q110 82 117 78" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`;
}

function buildSceneContent(id, career, club, accent, renderAvatar) {
  const player = career.player;
  const fullBodyAvatar = renderAvatar(player, club, { zoom: 'body' });
  const blingAvatar = renderAvatar(player, club, { zoom: 'bling' });
  const eqWatch = getEquippedCustomItem(career, 'watch');
  const eqChain = getEquippedCustomItem(career, 'chain');
  const eqHouse = getEquippedCustomItem(career, 'house');
  const brand = career?.wealth?.personalBrand || null;
  const clubLogo = crestURL(club, 96);

  if (id === 'jet_arrival') {
    return {
      bg: ASSETS.stadium,
      stageClass: 'vcine-jet',
      sceneHTML: `
        <div class="vcine-runway"><div class="road-dashes"></div><div class="vcine-rway-lights"></div></div>
        <div class="vcine-prop vcine-jet-prop">${renderJetSVG(accent)}</div>
        <div class="vcine-player vcine-pos-right vcine-anim-step">${fullBodyAvatar}</div>
        ${flashDots()}
      `,
      note: 'Llegaste en jet privado directo a la pista ejecutiva.',
    };
  }
  if (id === 'yacht_party') {
    return {
      bg: ASSETS.hub,
      stageClass: 'vcine-yacht',
      sceneHTML: `
        <div class="vcine-sun"></div>
        <div class="vcine-ocean"><i></i><i></i></div>
        <div class="vcine-prop vcine-yacht-prop">${renderYachtSVG(accent)}</div>
        <div class="vcine-player vcine-pos-center vcine-anim-celebrate">${fullBodyAvatar}</div>
        ${confettiBurst(['#facc15', '#38bdf8', '#f472b6', '#ffffff'], 16)}
      `,
      note: 'Fiesta exclusiva en alta mar con todo el glamour VIP.',
    };
  }
  if (id === 'club_unveil') {
    return {
      bg: ASSETS.stadium,
      stageClass: 'vcine-unveil',
      sceneHTML: `
        ${spotlightBeams()}
        <div class="vcine-unveil-banner">
          <img src="${clubLogo}" alt="">
          <div><span>BIENVENIDO</span><b>${esc(club.short)} · #${player.number}</b></div>
        </div>
        <div class="vcine-podium"></div>
        <div class="vcine-player vcine-pos-center vcine-anim-hero">${fullBodyAvatar}</div>
        ${confettiBurst([club?.home?.shirt || '#facc15', club?.home?.accent || '#ffffff', '#fde047'], 24)}
      `,
      note: `Presentación oficial frente a la hinchada de ${club.name}.`,
    };
  }
  if (id === 'red_carpet') {
    return {
      bg: ASSETS.tunnel,
      stageClass: 'vcine-carpet',
      sceneHTML: `
        ${spotlightBeams()}
        <div class="vcine-marquee">GALA DE ESTRELLAS · ${esc(player.short.toUpperCase())}</div>
        <div class="vcine-carpet-floor"></div>
        <div class="vcine-stanchions"><i></i><i></i><i></i><i></i></div>
        <div class="vcine-player vcine-pos-center vcine-anim-pose">${fullBodyAvatar}</div>
        ${flashDots()}
      `,
      note: 'Todos los flashes iluminan tu paso por la alfombra roja.',
    };
  }
  if (id === 'bling_showcase') {
    const watchCard = eqWatch ? `<div class="vcine-float-card vcine-fl-left">${renderCustomWatchSVG(eqWatch.cfg)}<span>${esc(eqWatch.label)}</span></div>` : '';
    const chainCard = eqChain ? `<div class="vcine-float-card vcine-fl-right">${renderCustomChainSVG(eqChain.cfg)}<span>${esc(eqChain.label)}</span></div>` : '';
    return {
      bg: ASSETS.locker,
      stageClass: 'vcine-bling',
      sceneHTML: `
        ${spotlightBeams()}
        <div class="vcine-vault-ring"></div>
        ${watchCard}
        ${chainCard}
        <div class="vcine-player vcine-pos-center vcine-anim-hero">${eqWatch || eqChain ? blingAvatar : fullBodyAvatar}</div>
        ${confettiBurst(['#e0f2fe', '#facc15', '#38bdf8', '#ffffff'], 16)}
      `,
      note: 'Bóveda de alta relojería y joyería luciendo tus piezas equipadas.',
    };
  }
  if (id === 'house_reveal') {
    const houseHTML = eqHouse
      ? renderCustomHouseSVG(eqHouse.cfg)
      : renderCustomHouseSVG({ style: 'mansion', facadeColor: '#f8fafc', roofColor: '#1e293b', accentColor: '#eab308', amenities: ['pool', 'gym', 'helipad'], customName: `Villa ${player.short}` });
    return {
      bg: ASSETS.hub,
      stageClass: 'vcine-house',
      sceneHTML: `
        <div class="vcine-house-frame">${houseHTML}</div>
        <div class="vcine-player vcine-pos-right vcine-anim-step">${fullBodyAvatar}</div>
        ${confettiBurst(['#facc15', '#fde68a', '#38bdf8'], 12)}
      `,
      note: eqHouse ? `Inauguras tu residencia personalizada "${eqHouse.label}".` : 'Llaves en mano de tu nueva residencia de lujo.',
    };
  }
  if (id === 'press_conf') {
    return {
      bg: ASSETS.transfer,
      stageClass: 'vcine-press',
      sceneHTML: `
        <div class="vcine-press-wall">
          ${Array.from({ length: 12 }, (_, i) => `<span>${i % 2 === 0 ? esc(club.short) : 'LIGA PRO'}</span>`).join('')}
        </div>
        <div class="vcine-press-desk"><b>🎤 CONFERENCIA OFICIAL</b></div>
        <div class="vcine-player vcine-pos-center vcine-anim-pose">${fullBodyAvatar}</div>
        ${flashDots()}
      `,
      note: 'Los micrófonos y cámaras del continente te escuchan.',
    };
  }
  if (id === 'trophy_night') {
    return {
      bg: ASSETS.trophy,
      stageClass: 'vcine-trophy',
      sceneHTML: `
        ${spotlightBeams()}
        <div class="vcine-pyro"><i class="p1"></i><i class="p2"></i><i class="p3"></i><i class="p4"></i></div>
        <div class="vcine-prop vcine-trophy-prop">${renderTrophySVG()}</div>
        <div class="vcine-player vcine-pos-left vcine-anim-celebrate">${fullBodyAvatar}</div>
        ${confettiBurst(['#facc15', '#fef08a', '#ffffff', '#f59e0b'], 28)}
      `,
      note: 'Una noche inmortal levantando la gloria ante millones.',
    };
  }
  if (id === 'brand_shoot') {
    const badge = brand?.active ? `<div class="vcine-brand-badge">${renderBrandBadgeSVG(brand)}</div>` : '';
    return {
      bg: ASSETS.locker,
      stageClass: 'vcine-brand',
      sceneHTML: `
        <div class="vcine-mag-frame">
          <div class="vcine-mag-head">EL CRACK</div>
          <div class="vcine-mag-sub">EDICIÓN DE COLECCIÓN · #${player.number}</div>
        </div>
        ${badge}
        <div class="vcine-player vcine-pos-center vcine-anim-pose">${fullBodyAvatar}</div>
        ${flashDots()}
      `,
      note: brand?.active ? `Portada oficial de tu marca personal "${brand.name}".` : 'Sesión editorial digna de una superestrella global.',
    };
  }
  if (id === 'bus_chrome_hearts') {
    const chPlayer = renderChromeHeartsPlayerSVG(player, club);
    return {
      bg: ASSETS.tunnel,
      stageClass: 'vcine-bus-ch',
      sceneHTML: `
        ${spotlightBeams()}
        <div class="vcine-bus-road"><div class="road-dashes"></div></div>
        <div class="vcine-prop vcine-bus-prop">${renderTeamBusSVG(club, accent)}</div>
        <div class="vcine-player vcine-pos-bus vcine-anim-bus-exit">${chPlayer}</div>
        ${flashDots()}
      `,
      note: 'Bajando del bus del equipo.',
    };
  }
  // heli_arrival
  return {
    bg: ASSETS.stadium,
    stageClass: 'vcine-heli',
    sceneHTML: `
      ${spotlightBeams()}
      <div class="vcine-turf-ring"></div>
      <div class="vcine-prop vcine-heli-prop">${renderHeliSVG(accent)}</div>
      <div class="vcine-player vcine-pos-center vcine-anim-step">${fullBodyAvatar}</div>
      ${flashDots()}
    `,
    note: 'Aterrizaje en helicóptero directamente sobre el círculo central.',
  };
}

/**
 * Reproduce cualquiera de las 10 cinemáticas especiales (con selector SIGUIENTE para verlas todas).
 */
export function playSpecialCinematic(ui, career, cinemaId, { renderAvatar, onDone = () => {}, onSwitchCar = null, ctaLabel = 'CONTINUAR ▶', teamOverride = null } = {}) {
  const g = ui.game;
  const metaIdx = SPECIAL_CINEMATICS.findIndex((c) => c.id === cinemaId);
  const meta = SPECIAL_CINEMATICS[metaIdx >= 0 ? metaIdx : 1];
  const nextMeta = SPECIAL_CINEMATICS[(Math.max(0, metaIdx) + 1) % SPECIAL_CINEMATICS.length];
  const club = teamOverride || getTeam(career.clubId) || TEAMS[0];
  const accent = teamOverride
    ? (club?.home?.accent && club.home.accent !== '#ffffff' ? club.home.accent : (club?.home?.shirt || '#eab308'))
    : (career.player?.appearance?.customCarCfg?.paintColor
      || (club?.home?.accent && club.home.accent !== '#ffffff' ? club.home.accent : (club?.home?.shirt || '#eab308')));
  const gear = getGearBadges(career.player);
  const built = buildSceneContent(meta.id, career, club, accent, renderAvatar);

  const draw = () => {
    playSpecialCinemaSFX(g?.audio, meta.id);
    ui.render('special-cinema', `
      <div class="car-arr-stage vcine-stage ${built.stageClass}" style="--car-accent:${accent}">
        <div class="car-arr-bg" style="background-image:url('${built.bg}')"></div>

        <div class="cin-letterbox top">
          <span class="cin-cam-tag">● ${esc(meta.cam)}</span>
          <span class="cin-badge">${esc(meta.ico)} ${esc(meta.title.toUpperCase())}</span>
        </div>

        <div class="car-arr-scene vcine-scene">
          ${built.sceneHTML}
        </div>

        <div class="cin-letterbox bottom car-arr-bottom">
          <div class="car-arr-card">
            <div class="car-arr-card-head">
              <div>
                <span class="car-arr-kicker">${esc(meta.ico)} ${esc(meta.kicker)}</span>
                <h2>${esc(career.player.name)} <span>#${career.player.number} · ${club.flag ? `${club.flag} ` : ''}${esc(club.name)}</span></h2>
                <p class="vcine-note">${esc(built.note)}</p>
              </div>
              <div class="car-arr-bonus">
                <b>${esc(meta.bonus)}</b>
                <span>${esc(meta.sub)}</span>
              </div>
            </div>
            ${gear.length ? `<div class="car-arr-gear">${gear.map((x) => `<span>${x.ico} ${esc(x.label)}</span>`).join('')}</div>` : ''}
            <div class="cin-actions">
              <button type="button" class="btn" data-act="replaySp">REPETIR ↻</button>
              <button type="button" class="btn" data-act="nextSp">SIGUIENTE: ${esc(nextMeta.ico)} ${esc(nextMeta.title)}</button>
              <button type="button" class="btn go big" data-act="closeSp">${esc(ctaLabel)}</button>
            </div>
          </div>
        </div>
      </div>
    `, {
      replaySp: () => {
        g?.audio?.ui?.('ok');
        draw();
      },
      nextSp: () => {
        g?.audio?.ui?.('ok');
        if (nextMeta.id === 'car_arrival' && typeof onSwitchCar === 'function') {
          onSwitchCar();
          return;
        }
        playSpecialCinematic(ui, career, nextMeta.id, { renderAvatar, onDone, onSwitchCar, teamOverride });
      },
      closeSp: () => {
        g?.audio?.ui?.('ok');
        onDone();
      },
    }, () => onDone());
  };

  draw();
}
