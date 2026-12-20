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
};
