// Escudos de club con acabado heráldico profesional para interfaz y estadio.
// Incluyen doble bisel metálico, textura diagonal sutil, banda inferior para
// iniciales, estrellas de jerarquía y contraste automático de lectura.

import { shade, hexToRgb } from '../core/MathUtils.js';

function shapePath(ctx, shape, s, scale = 1) {
  const r = (s / 2) * scale;
  ctx.beginPath();
  switch (shape) {
    case 'round':
      ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
      break;
    case 'diamond':
      ctx.moveTo(0, -r * 0.98);
      ctx.quadraticCurveTo(r * 0.14, -r * 0.86, r * 0.84, 0);
      ctx.quadraticCurveTo(r * 0.14, r * 0.86, 0, r * 0.98);
      ctx.quadraticCurveTo(-r * 0.14, r * 0.86, -r * 0.84, 0);
      ctx.quadraticCurveTo(-r * 0.14, -r * 0.86, 0, -r * 0.98);
      break;
    case 'hex':
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.97);
      }
      break;
    case 'pennant':
      ctx.moveTo(-r * 0.82, -r * 0.92);
      ctx.quadraticCurveTo(0, -r * 1.0, r * 0.82, -r * 0.92);
      ctx.lineTo(r * 0.82, -r * 0.08);
      ctx.quadraticCurveTo(r * 0.62, r * 0.54, 0, r * 0.99);
      ctx.quadraticCurveTo(-r * 0.62, r * 0.54, -r * 0.82, -r * 0.08);
      break;
    default: // shield clásico moderno
      ctx.moveTo(-r * 0.80, -r * 0.86);
      ctx.quadraticCurveTo(0, -r * 1.04, r * 0.80, -r * 0.86);
      ctx.quadraticCurveTo(r * 0.86, -r * 0.34, r * 0.80, r * 0.10);
      ctx.quadraticCurveTo(r * 0.72, r * 0.66, 0, r * 0.99);
      ctx.quadraticCurveTo(-r * 0.72, r * 0.66, -r * 0.80, r * 0.10);
      ctx.quadraticCurveTo(-r * 0.86, -r * 0.34, -r * 0.80, -r * 0.86);
  }
  ctx.closePath();
}

function star(ctx, x, y, r, n = 5) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.44 : r;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

function emblem(ctx, kind, s, color) {
  const u = s / 100;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 4.6 * u;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const y = -13 * u;
  switch (kind) {
    case 'star':
      star(ctx, 0, y, 16 * u);
      break;
    case 'stars':
      star(ctx, -16 * u, y + 3 * u, 8.2 * u);
      star(ctx, 0, y - 6 * u, 10.5 * u);
      star(ctx, 16 * u, y + 3 * u, 8.2 * u);
      break;
    case 'crown':
      ctx.beginPath();
      ctx.moveTo(-18 * u, y + 9 * u);
      ctx.lineTo(-20 * u, y - 9 * u);
      ctx.lineTo(-8 * u, y);
      ctx.lineTo(0, y - 15 * u);
      ctx.lineTo(8 * u, y);
      ctx.lineTo(20 * u, y - 9 * u);
      ctx.lineTo(18 * u, y + 9 * u);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-16 * u, y + 11 * u, 32 * u, 3.2 * u);
      break;
    case 'wings':
      for (const k of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, y + 8 * u);
        ctx.quadraticCurveTo(k * 14 * u, y - 17 * u, k * 27 * u, y - 10 * u);
        ctx.quadraticCurveTo(k * 16 * u, y - 4 * u, k * 20 * u, y + 2 * u);
        ctx.quadraticCurveTo(k * 10 * u, y, 0, y + 8 * u);
        ctx.fill();
      }
      break;
    case 'tower':
      ctx.fillRect(-11 * u, y - 6 * u, 22 * u, 18 * u);
      for (const k of [-11, -3, 5]) ctx.fillRect(k * u, y - 14 * u, 6 * u, 9 * u);
      ctx.clearRect(-3.2 * u, y + 2 * u, 6.4 * u, 10 * u);
      break;
    case 'bolt':
      ctx.beginPath();
      ctx.moveTo(5 * u, y - 18 * u);
      ctx.lineTo(-10 * u, y + 2 * u);
      ctx.lineTo(-1 * u, y + 2 * u);
      ctx.lineTo(-5 * u, y + 18 * u);
      ctx.lineTo(10 * u, y - 3 * u);
      ctx.lineTo(1 * u, y - 3 * u);
      ctx.closePath();
      ctx.fill();
      break;
    case 'wave':
      for (const k of [-6, 6]) {
        ctx.beginPath();
        ctx.moveTo(-20 * u, y + k * u);
        ctx.bezierCurveTo(-10 * u, y + (k - 11) * u, -4 * u, y + (k + 11) * u, 6 * u, y + k * u);
        ctx.bezierCurveTo(12 * u, y + (k - 7) * u, 16 * u, y + (k - 3) * u, 20 * u, y + k * u);
        ctx.stroke();
      }
      break;
    case 'ball':
      ctx.beginPath();
      ctx.arc(0, y, 14.5 * u, 0, Math.PI * 2);
      ctx.stroke();
      star(ctx, 0, y, 7.6 * u, 5);
      break;
    case 'chevrons':
      for (const k of [-7, 4]) {
        ctx.beginPath();
        ctx.moveTo(-16 * u, y + (k + 7) * u);
        ctx.lineTo(0, y + (k - 6) * u);
        ctx.lineTo(16 * u, y + (k + 7) * u);
        ctx.stroke();
      }
      break;
    case 'cross':
      ctx.fillRect(-4.5 * u, y - 16 * u, 9 * u, 32 * u);
      ctx.fillRect(-16 * u, y - 4.5 * u, 32 * u, 9 * u);
      break;
    default:
      ctx.beginPath();
      ctx.arc(0, y, 11.5 * u, 0, Math.PI * 2);
      ctx.fill();
  }
}

/** Dibuja el escudo de un equipo centrado en (cx, cy). */
export function drawCrest(ctx, team, cx, cy, size) {
  const k = team.home || { shirt: '#1e293b', accent: '#f8fafc', pattern: 'solid' };
  const cr = team.crest || { shape: 'shield', emblem: 'star', mono: (team.short || 'FC').slice(0, 3) };
  const c1 = k.shirt || '#1e293b';
  const c2 = k.accent || '#f8fafc';
  const u = size / 100;

  ctx.save();
  ctx.translate(cx, cy);

  // Sombra exterior elegante
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.52)';
  ctx.shadowBlur = 7 * u;
  ctx.shadowOffsetY = 2.5 * u;
  shapePath(ctx, cr.shape, size, 1.0);
  ctx.fillStyle = shade(c1, -0.68);
  ctx.fill();
  ctx.restore();

  // Marco metálico exterior (oro suave o platino según base)
  const rgb = hexToRgb(c1);
  const lum = rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11;
  const lightBase = lum > 0.72;
  const rimGrad = ctx.createLinearGradient(-size * 0.5, -size * 0.5, size * 0.5, size * 0.5);
  rimGrad.addColorStop(0, '#f8fafc');
  rimGrad.addColorStop(0.35, lightBase ? '#94a3b8' : '#e2e8f0');
  rimGrad.addColorStop(0.65, '#cbd5e1');
  rimGrad.addColorStop(1, '#475569');
  shapePath(ctx, cr.shape, size, 1.0);
  ctx.fillStyle = rimGrad;
  ctx.fill();

  // Cuerpo interior recortado
  shapePath(ctx, cr.shape, size, 0.89);
  ctx.save();
  ctx.clip();

  // Fondo base con degradado vertical sutil
  const bg = ctx.createLinearGradient(0, -size * 0.5, 0, size * 0.5);
  bg.addColorStop(0, shade(c1, 0.16));
  bg.addColorStop(0.55, c1);
  bg.addColorStop(1, shade(c1, -0.28));
  ctx.fillStyle = bg;
  ctx.fillRect(-size, -size, size * 2, size * 2);

  // Patrón del club
  ctx.fillStyle = c2;
  switch (k.pattern) {
    case 'stripes':
    case 'pinstripes': {
      const w = k.pattern === 'pinstripes' ? 4.5 * u : 10.5 * u;
      for (let i = -3; i <= 3; i += 2) ctx.fillRect(i * 12 * u - w / 2, -size, w, size * 2);
      break;
    }
    case 'hoops':
      for (let i = -3; i <= 3; i += 2) ctx.fillRect(-size, (i * 13 - 5.5) * u, size * 2, 11 * u);
      break;
    case 'halves':
      ctx.fillRect(0, -size, size, size * 2);
      break;
    case 'sash':
      ctx.save();
      ctx.rotate(-0.68);
      ctx.fillRect(-size, -11.5 * u, size * 2, 23 * u);
      ctx.restore();
      break;
    case 'band':
      ctx.fillRect(-size, -8 * u, size * 2, 22 * u);
      break;
    default:
      // Franja lateral sutil diagonal para escudos lisos
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.rotate(-0.6);
      ctx.fillRect(-size, -28 * u, size * 2, 18 * u);
      ctx.restore();
      ctx.globalAlpha = 1;
      break;
  }

  // Cinta inferior oscura para que las iniciales siempre sean 100% legibles
  const plateGrad = ctx.createLinearGradient(0, 10 * u, 0, 48 * u);
  plateGrad.addColorStop(0, 'rgba(9, 13, 22, 0.86)');
  plateGrad.addColorStop(1, 'rgba(2, 6, 14, 0.96)');
  ctx.fillStyle = plateGrad;
  ctx.fillRect(-size, 11 * u, size * 2, size);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(-size, 10.5 * u, size * 2, 1.5 * u);

  // Reflejo cristal superior
  const gloss = ctx.createLinearGradient(-size * 0.45, -size * 0.48, size * 0.35, size * 0.25);
  gloss.addColorStop(0, 'rgba(255,255,255,0.34)');
  gloss.addColorStop(0.45, 'rgba(255,255,255,0.06)');
  gloss.addColorStop(0.46, 'rgba(255,255,255,0)');
  gloss.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = gloss;
  ctx.fillRect(-size, -size, size * 2, size * 2);

  ctx.restore();

  // Contorno fino interior de precisión
  shapePath(ctx, cr.shape, size, 0.89);
  ctx.lineWidth = 1.6 * u;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.stroke();

  // Emblema superior con sombra y alto contraste
  const ink = lightBase ? shade(c2, -0.35) : '#ffffff';
  ctx.save();
  ctx.shadowColor = lightBase ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.72)';
  ctx.shadowBlur = 4 * u;
  emblem(ctx, cr.emblem, size, ink);
  ctx.restore();

  // Iniciales centradas sobre la cinta inferior oscura
  const mono = String(cr.mono || 'FC').toUpperCase().slice(0, 4);
  const fSize = mono.length >= 4 ? 17 * u : 20 * u;
  ctx.font = `900 ${fSize}px "Barlow Condensed", "Arial Narrow", Impact, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 3 * u;
  ctx.fillText(mono, 0, 26 * u);

  // Pequeña estrella de jerarquía en la corona para clubes de élite (ovr >= 82)
  if ((team.ovr || 0) >= 82) {
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 2 * u;
    ctx.fillStyle = '#fbbf24';
    star(ctx, 0, -40 * u, 5.2 * u);
  }

  ctx.restore();
}

const cache = new Map();

export function clearCrestCache(teamId = 'custom-club') {
  for (const key of Array.from(cache.keys())) {
    if (key.startsWith(`${teamId}:`)) cache.delete(key);
  }
}

/** Escudo como imagen (data URL) para usar en la interfaz. */
export function crestURL(team, size = 160) {
  const key = team.id + ':v2:' + size;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  drawCrest(c.getContext('2d'), team, size / 2, size / 2, size * 0.90);
  const url = c.toDataURL('image/png');
  cache.set(key, url);
  return url;
}
