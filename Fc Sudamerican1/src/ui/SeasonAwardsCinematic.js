// Gala animada de premios de fin de temporada: Balón de Oro, Bota de Oro y Mejor Arquero.
// Muestra exclusivamente estadísticas reales de la temporada (goles, asistencias, G+A,
// arcos en 0 y atajadas) con trofeos SVG animados, SFX sintetizados y encuadre responsivo
// completo para celular (vertical y horizontal) y escritorio.

import { getTeam, TEAMS } from '../data/TeamsData.js';
import { crestURL } from '../render/Crests.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const ASSETS = {
  trophy: './src/assets/images/copa_trophy_hero_1797715629104.jpg',
  stadium: './src/assets/images/stadium_hero_bg_1797715628128.jpg',
  tunnel: './src/assets/images/match_tunnel_bg_1797715628279.jpg',
};

export const AWARD_META = {
  ballon_dor: {
    id: 'ballon_dor',
    ico: '⚽',
    shortTab: 'Balón de Oro',
    title: 'BALÓN DE ORO',
    kicker: 'MEJOR JUGADOR DE LA TEMPORADA',
    cam: 'GALA MUNDIAL · BALÓN DE ORO',
    accent: '#facc15',
    bg: ASSETS.trophy,
    confetti: ['#facc15', '#fef08a', '#ffffff', '#f59e0b'],
  },
  golden_boot: {
    id: 'golden_boot',
    ico: '👟',
    shortTab: 'Bota de Oro',
    title: 'BOTA DE ORO',
    kicker: 'MÁXIMO GOLEADOR OFICIAL',
    cam: 'GALA MUNDIAL · BOTA DE ORO',
    accent: '#fb923c',
    bg: ASSETS.stadium,
    confetti: ['#fb923c', '#facc15', '#fef08a', '#ef4444'],
  },
  best_keeper: {
    id: 'best_keeper',
    ico: '🧤',
    shortTab: 'Mejor Arquero',
    title: 'GUANTE DE ORO',
    kicker: 'MEJOR ARQUERO DE LA TEMPORADA',
    cam: 'GALA MUNDIAL · MEJOR ARQUERO',
    accent: '#38bdf8',
    bg: ASSETS.tunnel,
    confetti: ['#38bdf8', '#facc15', '#bae6fd', '#ffffff'],
  },
};

export function playAwardCinematicSFX(audio, awardId) {
  if (!audio || audio.muted) return;
  try {
    const ctx = audio.ctx || (window.AudioContext ? new AudioContext() : null);
    if (!ctx) return;
    const now = ctx.currentTime;
    const tone = (type, f0, f1, start, dur, vol = 0.055) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, now + start);
      o.frequency.exponentialRampToValueAtTime(Math.max(24, f1), now + start + dur);
      g.gain.setValueAtTime(0.0001, now + start);
      g.gain.linearRampToValueAtTime(vol, now + start + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now + start);
      o.stop(now + start + dur + 0.05);
    };
    const chord = (notes, start, dur = 0.65, vol = 0.04) => {
      notes.forEach((n) => tone('triangle', n, n * 1.005, start, dur, vol));
    };

    if (awardId === 'ballon_dor') {
      tone('sine', 130, 98, 0, 0.9, 0.06);
      [523, 659, 784, 1046, 1318].forEach((n, i) => tone('triangle', n, n * 1.01, 0.14 + i * 0.12, 0.42, 0.052));
      chord([523, 659, 784, 1046], 0.85, 1.0, 0.036);
    } else if (awardId === 'golden_boot') {
      tone('sawtooth', 180, 74, 0, 0.45, 0.038);
      [440, 554, 659, 880, 1108].forEach((n, i) => tone('triangle', n, n * 1.01, 0.12 + i * 0.11, 0.36, 0.048));
      chord([440, 659, 880], 0.78, 0.85, 0.035);
    } else {
      tone('sine', 96, 60, 0, 0.65, 0.065);
      [392, 494, 587, 784, 988].forEach((n, i) => tone('triangle', n, n * 1.008, 0.15 + i * 0.12, 0.42, 0.048));
      chord([392, 587, 784], 0.85, 0.95, 0.035);
    }
  } catch { /* audio opcional */ }
}

function renderBallonDorSVG() {
  return `<svg viewBox="0 0 220 260" class="sga-trophy-svg sga-ballon-svg" aria-hidden="true">
    <defs>
      <radialGradient id="bdGold" cx="34%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#fef9c3"/>
        <stop offset="38%" stop-color="#facc15"/>
        <stop offset="76%" stop-color="#b45309"/>
        <stop offset="100%" stop-color="#451a03"/>
      </radialGradient>
      <linearGradient id="bdBase" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fde047"/>
        <stop offset="50%" stop-color="#ca8a04"/>
        <stop offset="100%" stop-color="#713f12"/>
      </linearGradient>
    </defs>
    <circle cx="110" cy="96" r="88" fill="none" stroke="rgba(250,204,21,0.35)" stroke-width="2" stroke-dasharray="10 8" class="sga-orbit"/>
    <circle cx="110" cy="96" r="72" fill="none" stroke="rgba(254,240,138,0.45)" stroke-width="1.5" class="sga-orbit-rev"/>
    <!-- Base de mármol / pirita -->
    <polygon points="56,222 164,222 152,174 68,174" fill="#1e293b" stroke="#facc15" stroke-width="2"/>
    <rect x="44" y="220" width="132" height="16" rx="4" fill="#0f172a" stroke="#eab308" stroke-width="2"/>
    <path d="M72 174 Q110 156 148 174 L138 182 Q110 170 82 182 Z" fill="url(#bdBase)"/>
    <!-- Esfera dorada -->
    <circle cx="110" cy="96" r="56" fill="url(#bdGold)" stroke="#fef08a" stroke-width="2.5"/>
    <!-- Costuras del balón -->
    <polygon points="110,64 132,79 124,104 96,104 88,79" fill="none" stroke="#78350f" stroke-width="2.5" opacity="0.65"/>
    <path d="M110 40 L110 64 M132 79 L157 70 M124 104 L144 136 M96 104 L76 136 M88 79 L63 70" stroke="#78350f" stroke-width="2" opacity="0.55"/>
    <ellipse cx="90" cy="70" rx="18" ry="10" transform="rotate(-24 90 70)" fill="#ffffff" opacity="0.45"/>
    <text x="110" y="205" text-anchor="middle" font-size="11" font-weight="900" fill="#fde047" letter-spacing="1.2">BALÓN DE ORO</text>
  </svg>`;
}

function renderGoldenBootSVG() {
  return `<svg viewBox="0 0 260 220" class="sga-trophy-svg sga-boot-svg" aria-hidden="true">
    <defs>
      <linearGradient id="gbGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fef9c3"/>
        <stop offset="38%" stop-color="#facc15"/>
        <stop offset="72%" stop-color="#ea580c"/>
        <stop offset="100%" stop-color="#7c2d12"/>
      </linearGradient>
    </defs>
    <!-- Pedestal -->
    <rect x="34" y="170" width="192" height="24" rx="5" fill="#0f172a" stroke="#facc15" stroke-width="2"/>
    <rect x="52" y="156" width="156" height="14" rx="3" fill="#451a03" stroke="#fb923c" stroke-width="1.5"/>
    <!-- Botín dorado -->
    <path d="M62 56 L112 52 L126 98 Q144 114 198 118 Q226 122 222 142 L212 148 L56 148 Q46 130 56 96 Z" fill="url(#gbGold)" stroke="#fef08a" stroke-width="2.5"/>
    <!-- Franja y cordones -->
    <path d="M112 96 L152 118" stroke="#fffbeb" stroke-width="3.2" stroke-linecap="round" opacity="0.72"/>
    <path d="M124 88 L138 96 M130 98 L144 106 M136 108 L150 116" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
    <!-- Suela y tapones -->
    <rect x="54" y="146" width="160" height="8" rx="4" fill="#92400e"/>
    <g fill="#fef08a">
      <rect x="64" y="152" width="10" height="8" rx="2"/>
      <rect x="92" y="152" width="10" height="8" rx="2"/>
      <rect x="148" y="152" width="10" height="8" rx="2"/>
      <rect x="176" y="152" width="10" height="8" rx="2"/>
      <rect x="198" y="152" width="10" height="8" rx="2"/>
    </g>
    <!-- Destello velocidad -->
    <path d="M22 92 L48 92 M14 112 L46 112 M26 132 L48 132" stroke="#fde047" stroke-width="3" stroke-linecap="round" opacity="0.75" class="sga-speed"/>
    <text x="130" y="186" text-anchor="middle" font-size="11" font-weight="900" fill="#fed7aa" letter-spacing="1.2">BOTA DE ORO</text>
  </svg>`;
}

function renderGoldenGloveSVG() {
  return `<svg viewBox="0 0 220 260" class="sga-trophy-svg sga-glove-svg" aria-hidden="true">
    <defs>
      <linearGradient id="ggGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#e0f2fe"/>
        <stop offset="30%" stop-color="#fde047"/>
        <stop offset="72%" stop-color="#ca8a04"/>
        <stop offset="100%" stop-color="#78350f"/>
      </linearGradient>
    </defs>
    <!-- Escudo de muralla -->
    <path d="M110 18 L182 48 V116 Q182 164 110 198 Q38 164 38 116 V48 Z" fill="rgba(14,165,233,0.16)" stroke="#38bdf8" stroke-width="2.5" class="sga-shield"/>
    <!-- Base -->
    <rect x="46" y="218" width="128" height="20" rx="5" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
    <rect x="64" y="200" width="92" height="18" rx="3" fill="#1e293b" stroke="#facc15" stroke-width="1.5"/>
    <!-- Guante de portero -->
    <path d="M74 176 L70 128 L52 104 Q48 94 58 90 Q66 88 74 102 L76 62 Q78 52 88 54 Q96 56 96 68 L98 50 Q100 40 110 42 Q120 44 120 56 L124 46 Q128 38 138 42 Q146 46 144 62 L144 82 Q152 68 162 74 Q170 80 162 96 L148 132 L144 176 Z" fill="url(#ggGold)" stroke="#fef9c3" stroke-width="2.5"/>
    <!-- Muñequera y palma -->
    <rect x="74" y="168" width="70" height="22" rx="4" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
    <circle cx="109" cy="126" r="16" fill="#0284c7" opacity="0.48"/>
    <text x="110" y="232" text-anchor="middle" font-size="10.5" font-weight="900" fill="#bae6fd" letter-spacing="1.1">GUANTE DE ORO</text>
  </svg>`;
}

function renderTrophySVG(id) {
  if (id === 'golden_boot') return renderGoldenBootSVG();
  if (id === 'best_keeper') return renderGoldenGloveSVG();
  return renderBallonDorSVG();
}

function renderClubKitAvatar(winner) {
  const club = getTeam(winner?.clubId) || TEAMS[0];
  const shirt = club?.home?.shirt || '#1e293b';
  const accent = club?.home?.accent || '#facc15';
  const logo = crestURL(club, 96);
  const num = winner?.number || (winner?.pos === 'GK' ? 1 : 9);
  return `<div class="sga-kit-card" style="--kit-main:${shirt};--kit-acc:${accent}">
    <img class="sga-kit-crest" src="${logo}" alt="">
    <svg viewBox="0 0 180 200" class="sga-kit-svg" aria-hidden="true">
      <path d="M52 24 L20 52 L38 82 L56 72 L56 176 H124 V72 L142 82 L160 52 L128 24 Q108 38 90 38 Q72 38 52 24 Z" fill="${shirt}" stroke="${accent}" stroke-width="4"/>
      <path d="M74 28 Q90 48 106 28" fill="none" stroke="${accent}" stroke-width="5"/>
      <rect x="56" y="138" width="68" height="8" fill="${accent}" opacity="0.85"/>
      <text x="90" y="114" text-anchor="middle" font-size="48" font-weight="900" fill="#ffffff" stroke="rgba(0,0,0,0.5)" stroke-width="2">${esc(num)}</text>
    </svg>
    <span class="sga-kit-club">${esc(winner?.clubShort || club?.short || '')} · ${esc(winner?.pos || '')}</span>
  </div>`;
}

function confettiMarkup(colors, count = 24) {
  return `<div class="vcine-confetti" aria-hidden="true">${Array.from({ length: count }, (_, i) => {
    const left = (i * 4.3 + (i % 3) * 1.9) % 98;
    const delay = ((i * 0.17) % 2.1).toFixed(2);
    const dur = (2.4 + (i % 4) * 0.42).toFixed(2);
    const col = colors[i % colors.length];
    return `<i style="left:${left}%;background:${col};animation-delay:${delay}s;animation-duration:${dur}s"></i>`;
  }).join('')}</div>`;
}

function buildAwardStats(id, w) {
  if (!w) return [];
  if (id === 'golden_boot') {
    return [
      { label: 'GOLES', val: w.goals ?? 0, hi: true },
      { label: 'ASIST.', val: w.assists ?? 0 },
      { label: 'G+A', val: w.contributions ?? ((w.goals || 0) + (w.assists || 0)) },
      { label: 'G/PJ', val: w.gpg ?? (w.apps ? (w.goals / w.apps).toFixed(2) : '0.00') },
    ];
  }
  if (id === 'best_keeper') {
    return [
      { label: 'ARCOS EN 0', val: w.cleanSheets ?? 0, hi: true },
      { label: 'ATAJADAS', val: w.saves ?? 0, hi: true },
      { label: 'PJ', val: w.apps ?? 0 },
      { label: 'ATAJ./PJ', val: w.spg ?? (w.apps ? (w.saves / w.apps).toFixed(1) : '0.0') },
    ];
  }
  const list = [
    { label: 'GOLES', val: w.goals ?? 0, hi: true },
    { label: 'ASIST.', val: w.assists ?? 0, hi: true },
    { label: 'PARTIC. G+A', val: w.contributions ?? ((w.goals || 0) + (w.assists || 0)), hi: true },
    { label: 'PJ', val: w.apps ?? 0 },
  ];
  if (w.avgRating) list.push({ label: 'MEDIA', val: `★${w.avgRating}` });
  else if (w.mvp) list.push({ label: 'MVP', val: w.mvp });
  return list;
}

function formatTopRowStat(id, row) {
  if (id === 'golden_boot') return `${row.goals || 0}G · ${row.assists || 0}A`;
  if (id === 'best_keeper') return `${row.cleanSheets || 0} vallas · ${row.saves || 0} ataj.`;
  return `${row.goals || 0}G + ${row.assists || 0}A (${row.contributions ?? ((row.goals || 0) + (row.assists || 0))})`;
}

/**
 * Reproduce la gala animada de fin de temporada en secuencia:
 * Balón de Oro -> Bota de Oro -> Mejor Arquero.
 */
export function playSeasonAwardsCeremony(ui, awardsBundle, {
  renderUserAvatar = null,
  startIndex = 0,
  onDone = () => {},
} = {}) {
  const g = ui.game;
  const order = [awardsBundle?.ballonDor, awardsBundle?.goldenBoot, awardsBundle?.bestKeeper].filter((a) => a && a.winner);
  if (!order.length) {
    onDone();
    return;
  }

  let idx = Math.max(0, Math.min(order.length - 1, startIndex));

  const renderStep = () => {
    const aw = order[idx];
    const meta = AWARD_META[aw.id] || AWARD_META.ballon_dor;
    const w = aw.winner;
    const club = getTeam(w.clubId) || TEAMS[0];
    const stats = buildAwardStats(aw.id, w);
    const isLast = idx >= order.length - 1;
    const useUserSvg = typeof renderUserAvatar === 'function' && w.isSelf && aw.id !== 'club_kit';
    const playerVisual = useUserSvg
      ? `<div class="vcine-player sga-player sga-anim-hero">${renderUserAvatar()}</div>`
      : `<div class="sga-player sga-player-kit sga-anim-hero">${renderClubKitAvatar(w)}</div>`;

    playAwardCinematicSFX(g?.audio, aw.id);

    ui.render('season-awards-gala', `
      <div class="car-arr-stage sga-stage sga-${aw.id}" style="--car-accent:${meta.accent}">
        <div class="car-arr-bg" style="background-image:url('${meta.bg}')"></div>

        <div class="cin-letterbox top sga-top">
          <span class="cin-cam-tag">● ${esc(meta.cam)} · T${esc(aw.season)}</span>
          <div class="sga-tabs">
            ${order.map((item, i) => {
              const m = AWARD_META[item.id] || AWARD_META.ballon_dor;
              return `<button type="button" class="sga-tab${i === idx ? ' on' : ''}" data-act="jumpAw" data-arg="${i}">${m.ico} ${esc(m.shortTab)}</button>`;
            }).join('')}
          </div>
        </div>

        <div class="car-arr-scene sga-scene">
          <div class="car-arr-beams" aria-hidden="true">
            <i class="beam b1"></i><i class="beam b2"></i><i class="beam b3"></i>
          </div>
          <div class="sga-halo"></div>
          <div class="sga-trophy-wrap">${renderTrophySVG(aw.id)}</div>
          ${playerVisual}
          <div class="car-arr-flashes" aria-hidden="true">
            <i class="fl f1"></i><i class="fl f2"></i><i class="fl f3"></i>
            <i class="fl f4"></i><i class="fl f5"></i><i class="fl f6"></i>
          </div>
          ${confettiMarkup(meta.confetti, 22)}
        </div>

        <div class="cin-letterbox bottom car-arr-bottom">
          <div class="car-arr-card sga-card">
            <div class="car-arr-card-head">
              <div>
                <span class="car-arr-kicker">${meta.ico} ${esc(meta.title)} · ${esc(meta.kicker)}</span>
                <h2>${esc(w.name)} <span>${esc(w.clubShort || club.short)} · ${esc(w.pos)}${w.isSelf ? ' · ¡TU EQUIPO!' : ''}</span></h2>
                <p class="vcine-note">${esc(aw.subtitle || '')}</p>
              </div>
              <div class="car-arr-bonus sga-winner-pill${w.isSelf ? ' mine' : ''}">
                <b>${w.isSelf ? '🏆 ¡GANADOR!' : 'OFICIAL T' + esc(aw.season)}</b>
                <span>${esc(formatTopRowStat(aw.id, w))}</span>
              </div>
            </div>

            <div class="sga-stats-grid">
              ${stats.map((s) => `<div class="sga-stat${s.hi ? ' hi' : ''}"><b>${esc(s.val)}</b><span>${esc(s.label)}</span></div>`).join('')}
            </div>

            ${(aw.top3 || []).length > 1 ? `
              <div class="sga-podium">
                ${aw.top3.map((row, rIdx) => `
                  <div class="sga-pod-row${row.isSelf ? ' self' : ''}">
                    <span><b>${rIdx + 1}.º</b> ${esc(row.name)} <small>(${esc(row.clubShort)})</small></span>
                    <strong>${esc(formatTopRowStat(aw.id, row))}</strong>
                  </div>
                `).join('')}
              </div>
            ` : ''}

            <div class="cin-actions">
              <button type="button" class="btn" data-act="replayAw">REPETIR ↻</button>
              ${idx > 0 ? `<button type="button" class="btn" data-act="prevAw">◀ ANTERIOR</button>` : ''}
              ${!isLast
                ? `<button type="button" class="btn go big" data-act="nextAw">SIGUIENTE: ${esc((AWARD_META[order[idx + 1].id] || {}).ico || '')} ${esc((AWARD_META[order[idx + 1].id] || {}).shortTab || 'Premio')} ▶</button>`
                : `<button type="button" class="btn go big" data-act="closeAw">FINALIZAR GALA ▶</button>`}
            </div>
          </div>
        </div>
      </div>
    `, {
      replayAw: () => {
        g?.audio?.ui?.('ok');
        renderStep();
      },
      prevAw: () => {
        g?.audio?.ui?.('ok');
        idx = Math.max(0, idx - 1);
        renderStep();
      },
      nextAw: () => {
        g?.audio?.ui?.('ok');
        idx = Math.min(order.length - 1, idx + 1);
        renderStep();
      },
      jumpAw: (arg) => {
        g?.audio?.ui?.('ok');
        idx = Math.max(0, Math.min(order.length - 1, Number(arg) || 0));
        renderStep();
      },
      closeAw: () => {
        g?.audio?.ui?.('ok');
        onDone();
      },
    }, () => onDone());
  };

  renderStep();
}
