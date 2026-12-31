// Assets gratuitos vectoriales y procedurales originales para pulir el estadio,
// los efectos de luz y la identidad de retransmisión del HUD (cero dependencias externas).

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Asset #7: Emblema geométrico sutil dorado/marfil para el círculo central del campo. */
export function createCenterPitchCrestTexture() {
  const S = 512;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  const cx = S / 2;
  const cy = S / 2;

  ctx.clearRect(0, 0, S, S);

  // Halo radial muy sutil para integrarse naturalmente sobre el césped
  const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, 240);
  bg.addColorStop(0, 'rgba(255, 224, 130, 0.20)');
  bg.addColorStop(0.55, 'rgba(255, 255, 255, 0.08)');
  bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.fill();

  // Doble anillo orbital fino
  ctx.strokeStyle = 'rgba(255, 232, 160, 0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 206, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([14, 10]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 184, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Escudo geométrico de 8 puntas / rosa de los vientos sudamericana
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -(i % 2 === 0 ? 156 : 108));
    ctx.lineTo(14, -36);
    ctx.lineTo(0, -18);
    ctx.lineTo(-14, -36);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 218, 106, 0.32)' : 'rgba(255, 255, 255, 0.18)';
    ctx.fill();
  }
  ctx.restore();

  // Escudo central minimalista + estrella dorada
  ctx.fillStyle = 'rgba(255, 232, 160, 0.28)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.46)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 68);
  ctx.lineTo(cx + 52, cy - 42);
  ctx.lineTo(cx + 42, cy + 28);
  ctx.lineTo(cx, cy + 72);
  ctx.lineTo(cx - 42, cy + 28);
  ctx.lineTo(cx - 52, cy - 42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 245, 200, 0.65)';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 28 : 12;
    const px = cx + Math.cos(a) * r;
    const py = cy - 4 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  return c;
}

/** Asset #8: Destello de chispa radial de 8 puntas para regates, caños y timing perfecto. */
export function createSparkFlareTexture() {
  const S = 128;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  const cx = S / 2;
  const cy = S / 2;

  ctx.clearRect(0, 0, S, S);
  const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, 56);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(255,238,165,0.88)');
  g.addColorStop(0.55, 'rgba(90,220,255,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    const len = i % 2 === 0 ? 58 : 34;
    const wid = i % 2 === 0 ? 6 : 3.5;
    const rg = ctx.createLinearGradient(0, 0, len, 0);
    rg.addColorStop(0, 'rgba(255,255,255,0.95)');
    rg.addColorStop(0.45, 'rgba(255,230,140,0.55)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(0, -wid);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, wid);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  return c;
}

/** Asset #9: Halo bokeh y reflejo diagonal para lluvia/nieve bajo reflectores nocturnos. */
export function createWeatherGlintTexture() {
  const S = 128;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  const cx = S / 2;
  const cy = S / 2;

  ctx.clearRect(0, 0, S, S);
  const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 52);
  halo.addColorStop(0, 'rgba(220,245,255,0.85)');
  halo.addColorStop(0.35, 'rgba(130,210,255,0.34)');
  halo.addColorStop(0.72, 'rgba(255,255,255,0.10)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(230,248,255,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.stroke();

  // Traza suave de gota iluminada
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.24);
  const streak = ctx.createLinearGradient(0, -48, 0, 48);
  streak.addColorStop(0, 'rgba(255,255,255,0)');
  streak.addColorStop(0.5, 'rgba(235,250,255,0.85)');
  streak.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = streak;
  ctx.fillRect(-2, -48, 4, 96);
  ctx.restore();
  return c;
}

/** Asset #10: Insignia SVG de campeonato para el marcador y badges vectoriales de retransmisión. */
export const SCOREBOARD_CREST_SVG = `<svg class="sb-crest-svg" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
  <path d="M12 2 20 5.5v6.2c0 5-3.4 8.6-8 10.3-4.6-1.7-8-5.3-8-10.3V5.5L12 2z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.6"/>
  <path d="M12 6.2l1.65 3.35 3.7.54-2.68 2.6.63 3.68L12 14.6l-3.3 1.77.63-3.68-2.68-2.6 3.7-.54L12 6.2z" fill="#fbbf24"/>
</svg>`;

export const EVENT_ICON_SVGS = {
  alert: `<svg class="b-ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3 21 19H3L12 3z" fill="#fef08a" fill-opacity="0.92" stroke="#18181b" stroke-width="1.4"/><path d="M12 9v5M12 16.8v.2" stroke="#18181b" stroke-width="2.1" stroke-linecap="round"/></svg>`,
  yellow: `<svg class="b-ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="2" fill="#facc15" stroke="#18181b" stroke-width="1.6"/></svg>`,
  var: `<svg class="b-ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="3" y="5" width="18" height="12" rx="2" fill="none" stroke="#38bdf8" stroke-width="2"/><path d="M8 20h8M12 17v3M8 10l2.2 3L12.5 9.5 16 13" stroke="#e0f2fe" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  adv: `<svg class="b-ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#22c55e" fill-opacity="0.24" stroke="#4ade80" stroke-width="1.8"/><path d="M8 12.4l2.7 2.8L16.3 9" fill="none" stroke="#dcfce7" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  warn: `<svg class="b-ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#ef4444" fill-opacity="0.26" stroke="#f87171" stroke-width="1.8"/><path d="M9 9l6 6M15 9l-6 6" stroke="#fee2e2" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  info: `<svg class="b-ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 2.5l2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 2.5z" fill="#fbbf24" fill-opacity="0.92"/></svg>`,
  offside: `<svg class="b-ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 21V4" stroke="#f8fafc" stroke-width="2.2" stroke-linecap="round"/><path d="M6 4l13 2-13 8z" fill="#ef4444" stroke="#fef08a" stroke-width="1.2" stroke-linejoin="round"/><path d="M6 9h10" stroke="#fbbf24" stroke-width="1.5" stroke-dasharray="2 2"/></svg>`,
  whistle: `<svg class="b-ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="9.5" cy="13.5" r="5.5" fill="#e2e8f0" fill-opacity="0.22" stroke="#f8fafc" stroke-width="1.9"/><path d="M13 9h7l-2 4h-3" fill="none" stroke="#38bdf8" stroke-width="1.9" stroke-linejoin="round"/><path d="M5 7 3.5 5.5M10 5V3M15 6l1.5-1.5" stroke="#fde047" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  trophy: `<svg class="b-ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0V4z" fill="#fbbf24" fill-opacity="0.32" stroke="#fde047" stroke-width="1.7"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8.5 20h7" stroke="#fde68a" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>`,
};

/** Asset nuevo #7: Tapete radial luminoso de concentración para el punto de penalti. */
export function createPenaltyBoxStripeTexture() {
  const S = 256;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  const cx = S / 2;
  const cy = S / 2;

  ctx.clearRect(0, 0, S, S);
  const halo = ctx.createRadialGradient(cx, cy, 12, cx, cy, 122);
  halo.addColorStop(0, 'rgba(255, 240, 175, 0.36)');
  halo.addColorStop(0.5, 'rgba(255, 200, 75, 0.14)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 122, 0, Math.PI * 2);
  ctx.fill();

  // Anillo punteado de retransmisión
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(255, 232, 130, 0.85)';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, 98, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Cuatro marcas cardinales de precisión
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 3.5;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -116);
    ctx.lineTo(0, -82);
    ctx.stroke();
  }

  // Anillo interior fino
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  return c;
}

/** Asset nuevo #8: Haz láser lineal de tecnología de gol (Goal-Line Tech). */
export function createGoalLineGlowTexture() {
  const W = 512;
  const H = 64;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const vGrad = ctx.createLinearGradient(0, 0, 0, H);
  vGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vGrad.addColorStop(0.35, 'rgba(52, 211, 153, 0.42)');
  vGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
  vGrad.addColorStop(0.65, 'rgba(52, 211, 153, 0.42)');
  vGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, W, H);

  // Ticks luminosos de escaneo a lo largo de la línea
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  for (let x = 24; x < W; x += 32) {
    ctx.fillRect(x, H * 0.25, 4, H * 0.5);
  }

  // Fundido suave en los bordes laterales
  ctx.globalCompositeOperation = 'destination-in';
  const hFade = ctx.createLinearGradient(0, 0, W, 0);
  hFade.addColorStop(0, 'rgba(0,0,0,0)');
  hFade.addColorStop(0.12, 'rgba(0,0,0,1)');
  hFade.addColorStop(0.88, 'rgba(0,0,0,1)');
  hFade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hFade;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';

  return c;
}

/** Asset nuevo #9: Retícula táctica direccional con chevrones bajo el jugador activo. */
export function createPlayerRingChevronTexture() {
  const S = 256;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  const cx = S / 2;
  const cy = S / 2;

  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.translate(cx, cy);

  // Halo suave inferior
  const g = ctx.createRadialGradient(0, 0, 62, 0, 0, 122);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 122, 0, Math.PI * 2);
  ctx.fill();

  // Arcos segmentados de precisión (estilo broadcast profesional)
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a0 = i * (Math.PI / 2) + 0.24;
    const a1 = a0 + Math.PI / 2 - 0.48;
    ctx.beginPath();
    ctx.arc(0, 0, 86, a0, a1);
    ctx.stroke();
  }

  // Anillo interior fino continuo
  ctx.strokeStyle = 'rgba(255,255,255,0.52)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 66, 0, Math.PI * 2);
  ctx.stroke();

  // 4 micro-chevrones externos
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(i * (Math.PI / 2));
    ctx.beginPath();
    ctx.moveTo(116, 0);
    ctx.lineTo(100, -10);
    ctx.lineTo(105, 0);
    ctx.lineTo(100, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
  return c;
}

/** Asset nuevo #10: Pack de micro-iconos vectoriales SVG para repetición, tanda de penaltis y telemetría. */
export const HUD_BROADCAST_SVGS = {
  replay: `<svg class="hud-micro-svg" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6L4 8.7" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><path d="M4 4v4.7h4.7" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.2" fill="#f87171"/></svg>`,
  shootout: `<svg class="hud-micro-svg" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4 19V7h16v12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="14" r="2.6" fill="#fde047"/></svg>`,
  speed: `<svg class="hud-micro-svg" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M4 17a8 8 0 1 1 16 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 15l4-5" stroke="#fde047" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="15" r="1.8" fill="currentColor"/></svg>`,
  goalBurst: `<svg class="hud-micro-svg" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 7.5l3.2 2.3-1.2 3.7H10l-1.2-3.7L12 7.5z" fill="#fde047"/></svg>`,
};

/**
 * Asset gratuito #11 (pivote en base [0.08, 0.5]):
 * Flecha direccional de pase/tiro estilizada de retransmisión.
 * Diseñada para rotar desde el pie del jugador sin desplazamiento visual.
 */
export function createPassArrowPivotTexture() {
  const W = 256;
  const H = 96;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const cy = H * 0.5;
  const grad = ctx.createLinearGradient(16, cy, W - 12, cy);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 1.0)');

  // Cuerpo progresivo con punta limpia
  ctx.beginPath();
  ctx.moveTo(20, cy - 8);
  ctx.lineTo(186, cy - 16);
  ctx.lineTo(186, cy - 30);
  ctx.lineTo(242, cy);
  ctx.lineTo(186, cy + 30);
  ctx.lineTo(186, cy + 16);
  ctx.lineTo(20, cy + 8);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Marcas internas de potencia (3 chevrones equidistantes)
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const x of [92, 128, 164]) {
    ctx.beginPath();
    ctx.moveTo(x - 10, cy - 11);
    ctx.lineTo(x + 2, cy);
    ctx.lineTo(x - 10, cy + 11);
    ctx.stroke();
  }

  // Ancla visual circular en el pivote de origen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.arc(20, cy, 6.5, 0, Math.PI * 2);
  ctx.fill();

  c.pivotX = 20 / W;
  c.pivotY = 0.5;
  return c;
}

/**
 * Asset gratuito #12 (pivote central [0.5, 0.5]):
 * Retícula de fijación de receptor de pase y caída de balón parado.
 */
export function createSetPieceLandingPivotTexture() {
  const S = 256;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  const cx = S * 0.5;
  const cy = S * 0.5;
  ctx.clearRect(0, 0, S, S);

  ctx.save();
  ctx.translate(cx, cy);

  // Halo central suave
  const rad = ctx.createRadialGradient(0, 0, 14, 0, 0, 118);
  rad.addColorStop(0, 'rgba(255, 255, 255, 0.20)');
  rad.addColorStop(0.65, 'rgba(255, 255, 255, 0.08)');
  rad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = rad;
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.fill();

  // Anillo exterior segmentado en 6 arcos
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a0 = i * (Math.PI / 3) + 0.14;
    const a1 = a0 + (Math.PI / 3) - 0.28;
    ctx.beginPath();
    ctx.arc(0, 0, 96, a0, a1);
    ctx.stroke();
  }

  // Cuatro marcas cardinales de precisión
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(i * (Math.PI / 2));
    ctx.beginPath();
    ctx.moveTo(76, 0);
    ctx.lineTo(54, -7);
    ctx.lineTo(54, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Punto de pivote central
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
  c.pivotX = 0.5;
  c.pivotY = 0.5;
  return c;
}

/**
 * Asset gratuito #13: Iconos vectoriales gratuitos con pivotes explícitos (data-pivot + transform-origin)
 * listos para animaciones de rotación o balanceo limpio en HUD y overlays.
 */
export const PIVOTED_HUD_SVGS = {
  cornerFlag: `<svg class="hud-pivot-svg" data-pivot="bottom-left" style="transform-origin: 22% 88%;" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><line x1="5" y1="21" x2="5" y2="3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5 4h12l-2.8 4L17 12H5z" fill="#fbbf24" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>`,
  captainArmband: `<svg class="hud-pivot-svg" data-pivot="center" style="transform-origin: 50% 50%;" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="3" y="7" width="18" height="10" rx="2" fill="#facc15" stroke="#0f172a" stroke-width="1.5"/><path d="M14.4 9.7a3 3 0 1 0 0 4.6" fill="none" stroke="#0f172a" stroke-width="2.1" stroke-linecap="round"/></svg>`,
  tacticalCompass: `<svg class="hud-pivot-svg" data-pivot="center" style="transform-origin: 50% 50%;" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><polygon points="12,5 15.2,12 12,19 8.8,12" fill="#38bdf8" stroke="currentColor" stroke-width="1"/><circle cx="12" cy="12" r="1.6" fill="#0f172a"/></svg>`,
  whistle: `<svg class="hud-pivot-svg" data-pivot="mouthpiece" style="transform-origin: 18% 58%;" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 13a4 4 0 1 0 8 0h8l-1-3h-8a4 4 0 0 0-7 3z" fill="currentColor"/><circle cx="8" cy="13" r="1.5" fill="#0f172a"/></svg>`,
  passLock: `<svg class="hud-pivot-svg" data-pivot="center" style="transform-origin: 50% 50%;" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="4 3"/><circle cx="12" cy="12" r="2.6" fill="#38bdf8"/></svg>`,
};

/**
 * Asset gratuito #14: Calcomanía procedural de huella/arrancón de césped (tierra + marcas de tacos)
 * para visualizar el desgaste real acumulado por duelos, frenadas y barridas.
 */
export function createTurfDivotDecalTexture() {
  const S = 128;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  const g = ctx.createRadialGradient(S * 0.5, S * 0.5, 6, S * 0.5, S * 0.5, S * 0.46);
  g.addColorStop(0, 'rgba(78, 56, 36, 0.58)');
  g.addColorStop(0.55, 'rgba(64, 54, 34, 0.32)');
  g.addColorStop(1, 'rgba(64, 54, 34, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(S * 0.5, S * 0.5, S * 0.46, S * 0.30, -0.18, 0, Math.PI * 2);
  ctx.fill();

  // Marcas paralelas de tacos arrastrados
  ctx.strokeStyle = 'rgba(42, 28, 16, 0.55)';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    const oy = S * 0.5 + i * 9;
    ctx.beginPath();
    ctx.moveTo(S * 0.22, oy + 4);
    ctx.lineTo(S * 0.78, oy - 4);
    ctx.stroke();
  }
  return c;
}

/**
 * Asset gratuito #15: Halo especular de charco/agua dinámico para lluvia en zonas bajas desgastadas.
 */
export function createDynamicPuddleRingTexture() {
  const S = 128;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  const g = ctx.createRadialGradient(S * 0.5, S * 0.5, 8, S * 0.5, S * 0.5, S * 0.45);
  g.addColorStop(0, 'rgba(180, 224, 255, 0.26)');
  g.addColorStop(0.65, 'rgba(125, 190, 235, 0.14)');
  g.addColorStop(1, 'rgba(125, 190, 235, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(S * 0.5, S * 0.5, S * 0.44, S * 0.34, 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(235, 248, 255, 0.30)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(S * 0.5, S * 0.5, S * 0.32, S * 0.22, 0.22, 0.2, Math.PI * 1.15);
  ctx.stroke();
  return c;
}



