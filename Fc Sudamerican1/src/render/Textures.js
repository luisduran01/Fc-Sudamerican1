// Texturas procedurales dibujadas en canvas: césped con líneas, redes,
// vallas, asientos, balón, equipaciones con dorsal y marcador del estadio.

import { PITCH, FUTSAL_PITCH } from '../core/Config.js';
import { RNG, shade, hexToRgb } from '../core/MathUtils.js';
import { drawCrest } from './Crests.js';

const { HL, HW, BOX_D, BOX_HW, SIX_D, SIX_HW, PEN_SPOT, CIRCLE_R, MARGIN_X, MARGIN_Z, GOAL_HW } = PITCH;
const FONT = '"Barlow Condensed", "Oswald", "Arial Narrow", sans-serif';

const memo = new Map();
/** Las texturas fijas se dibujan una sola vez y se reutilizan entre partidos. */
function cached(key, make) {
  if (!memo.has(key)) memo.set(key, make());
  return memo.get(key);
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function grassGrainCanvas() {
  return cached('grass-grain-128', () => {
    const S = 128, c = canvas(S, S), x = c.getContext('2d');
    const rng = new RNG(98765);
    for (let i = 0; i < 900; i++) {
      const px = rng.next() * S, py = rng.next() * S;
      const tone = rng.next();
      if (tone < 0.44) x.fillStyle = 'rgba(170,225,130,0.046)';
      else if (tone < 0.88) x.fillStyle = 'rgba(4,22,8,0.095)';
      else x.fillStyle = 'rgba(115,140,70,0.035)';
      x.fillRect(px, py, 1.3 + rng.next() * 2.0, 1.0 + rng.next() * 1.1);
    }
    return c;
  });
}

/** Césped segado a franjas con todas las líneas reglamentarias y adaptación climática. */
export function pitchTexture(size = 4096, weather = 'soleado') {
  const mode = weather === 'lluvia' ? 'rain' : weather === 'nieve' ? 'snow' : 'dry';
  return cached('pitch' + size + '-' + mode, () => drawPitch(size, mode));
}

function drawPitch(size, mode = 'dry') {
  const TW = HL * 2 + MARGIN_X * 2, TH = HW * 2 + MARGIN_Z * 2;
  const W = size, H = Math.round((size * TH) / TW);
  const c = canvas(W, H), x = c.getContext('2d');
  const s = W / TW;
  const X = (m) => (m + HL + MARGIN_X) * s, Z = (m) => (m + HW + MARGIN_Z) * s;

  // Base exterior (banda técnica / contorno fuera del césped de juego)
  const apronCol = mode === 'rain' ? '#0a2d16' : mode === 'snow' ? '#133322' : '#0c361a';
  const baseCol = mode === 'rain' ? '#0e411f' : mode === 'snow' ? '#15442b' : '#135225';
  const bandA = mode === 'rain' ? '#125629' : mode === 'snow' ? '#1b5838' : '#186730';
  const bandB = mode === 'rain' ? '#0c431f' : mode === 'snow' ? '#14472d' : '#115024';

  x.fillStyle = apronCol;
  x.fillRect(0, 0, W, H);

  // Zona de césped natural del rectángulo de juego + margen inmediato
  const turfX0 = X(-HL - 1.6), turfZ0 = Z(-HW - 1.6);
  const turfW = (HL * 2 + 3.2) * s, turfH = (HW * 2 + 3.2) * s;
  x.fillStyle = baseCol;
  x.fillRect(turfX0, turfZ0, turfW, turfH);

  // Franjas de siega longitudinales con contraste natural suave
  const bands = 20, bw = (HL * 2) / bands;
  x.save();
  x.beginPath();
  x.rect(turfX0, turfZ0, turfW, turfH);
  x.clip();
  for (let i = -1; i < bands + 1; i++) {
    x.fillStyle = (i & 1) ? bandA : bandB;
    x.fillRect(X(-HL + i * bw), turfZ0, bw * s + 1, turfH);
  }
  // Segundo corte transversal sutil (efecto damero muy fino en campo profesional)
  const crossBands = 14, ch = (HW * 2) / crossBands;
  for (let j = 0; j < crossBands; j++) {
    if (j & 1) {
      x.fillStyle = mode === 'rain' ? 'rgba(200,240,210,0.022)' : 'rgba(185,235,175,0.028)';
      x.fillRect(X(-HL), Z(-HW + j * ch), HL * 2 * s, ch * s);
    } else {
      x.fillStyle = 'rgba(0,18,6,0.032)';
      x.fillRect(X(-HL), Z(-HW + j * ch), HL * 2 * s, ch * s);
    }
  }

  // Variación orgánica del césped (parches sutiles de humedad y clorofila)
  const rng = new RNG(12345);
  for (let i = 0; i < 120; i++) {
    const px = rng.next() * W, py = rng.next() * H;
    const rx = (2.4 + rng.next() * 5.8) * s;
    const g = x.createRadialGradient(px, py, 0, px, py, rx);
    if (rng.chance(0.52)) {
      g.addColorStop(0, mode === 'snow' ? 'rgba(140,185,155,0.055)' : 'rgba(135,195,90,0.052)');
    } else {
      g.addColorStop(0, 'rgba(6,28,12,0.07)');
    }
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(px - rx, py - rx, rx * 2, rx * 2);
  }

  // Micro-textura en mosaico cacheada (evita decenas de miles de fillRect)
  const grainPat = x.createPattern(grassGrainCanvas(), 'repeat');
  if (grainPat) {
    x.fillStyle = grainPat;
    x.fillRect(turfX0, turfZ0, turfW, turfH);
  }
  x.restore();

  // Pista / césped perimetral oscuro con sutil borde de drenaje alrededor del terreno
  x.strokeStyle = 'rgba(255,255,255,0.08)';
  x.lineWidth = Math.max(1.2, 0.08 * s);
  x.strokeRect(turfX0, turfZ0, turfW, turfH);

  if (mode === 'snow') {
    for (let i = 0; i < 140; i++) {
      const px = rng.next() * W;
      const edge = rng.chance(0.68) ? (rng.chance(0.5) ? rng.next() * H * 0.14 : H - rng.next() * H * 0.14) : rng.next() * H;
      const r = (0.45 + rng.next() * 1.9) * s;
      const g = x.createRadialGradient(px, edge, 0, px, edge, r);
      g.addColorStop(0, 'rgba(235,244,255,0.22)');
      g.addColorStop(1, 'rgba(235,244,255,0)');
      x.fillStyle = g;
      x.fillRect(px - r, edge - r, r * 2, r * 2);
    }
  }

  // Desgaste realista en áreas pequeñas, puntos de penalti, círculo central y senda de linieres
  for (const k of [-1, 1]) {
    const g = x.createRadialGradient(X(k * (HL - 2.9)), Z(0), 0.5 * s, X(k * (HL - 2.9)), Z(0), 8.2 * s);
    g.addColorStop(0, mode === 'rain' ? 'rgba(46,42,28,0.34)' : 'rgba(84,92,48,0.28)');
    g.addColorStop(0.55, mode === 'rain' ? 'rgba(30,52,32,0.18)' : 'rgba(54,84,42,0.14)');
    g.addColorStop(1, 'rgba(35,90,45,0)');
    x.fillStyle = g;
    x.fillRect(X(k * (HL - 2.9)) - 9 * s, Z(-9), 18 * s, 18 * s);

    // Desgaste del punto de penalti
    const gp = x.createRadialGradient(X(k * (HL - PEN_SPOT)), Z(0), 0.1 * s, X(k * (HL - PEN_SPOT)), Z(0), 1.6 * s);
    gp.addColorStop(0, 'rgba(72,78,42,0.26)');
    gp.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gp;
    x.fillRect(X(k * (HL - PEN_SPOT)) - 2 * s, Z(-2), 4 * s, 4 * s);
  }
  // Desgaste sutil en el punto central y bandas de los asistentes
  const gc = x.createRadialGradient(X(0), Z(0), 0.2 * s, X(0), Z(0), 2.4 * s);
  gc.addColorStop(0, 'rgba(65,78,42,0.2)');
  gc.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gc;
  x.fillRect(X(-2.5), Z(-2.5), 5 * s, 5 * s);
  x.fillStyle = 'rgba(40,56,30,0.12)';
  x.fillRect(X(0), Z(-HW - 1.15), HL * s, 0.7 * s);
  x.fillRect(X(-HL), Z(HW + 0.45), HL * s, 0.7 * s);

  // Líneas reglamentarias de cal con leve sombra y nitidez
  x.save();
  x.shadowColor = 'rgba(0,20,6,0.28)';
  x.shadowBlur = Math.max(1, 0.08 * s);
  x.strokeStyle = 'rgba(248,250,248,0.94)';
  x.fillStyle = 'rgba(248,250,248,0.94)';
  x.lineWidth = Math.max(2.6, 0.125 * s);
  x.strokeRect(X(-HL), Z(-HW), HL * 2 * s, HW * 2 * s);
  x.beginPath(); x.moveTo(X(0), Z(-HW)); x.lineTo(X(0), Z(HW)); x.stroke();
  x.beginPath(); x.arc(X(0), Z(0), CIRCLE_R * s, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.arc(X(0), Z(0), 0.22 * s, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(255,255,255,0.34)';
  x.lineWidth = Math.max(1.4, 0.055 * s);
  x.beginPath(); x.arc(X(0), Z(0), 0.42 * s, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = 'rgba(248,250,248,0.94)';
  x.lineWidth = Math.max(2.6, 0.125 * s);
  for (const k of [-1, 1]) {
    const gx = k * HL;
    x.strokeRect(Math.min(X(gx), X(gx - k * BOX_D)), Z(-BOX_HW), BOX_D * s, BOX_HW * 2 * s);
    x.strokeRect(Math.min(X(gx), X(gx - k * SIX_D)), Z(-SIX_HW), SIX_D * s, SIX_HW * 2 * s);
    const px = gx - k * PEN_SPOT;
    x.beginPath(); x.arc(X(px), Z(0), 0.2 * s, 0, Math.PI * 2); x.fill();
    const a = Math.acos((BOX_D - PEN_SPOT) / CIRCLE_R);
    x.beginPath();
    if (k > 0) x.arc(X(px), Z(0), CIRCLE_R * s, Math.PI - a, Math.PI + a);
    else x.arc(X(px), Z(0), CIRCLE_R * s, -a, a);
    x.stroke();
    for (const kz of [-1, 1]) {
      x.beginPath();
      const cx = X(gx), cz = Z(kz * HW);
      const a0 = k > 0 ? (kz > 0 ? Math.PI : Math.PI / 2) : (kz > 0 ? -Math.PI / 2 : 0);
      x.arc(cx, cz, 1 * s, a0, a0 + Math.PI / 2);
      x.stroke();
      // Marcas de distancia reglamentaria (9.15 m desde el córner)
      x.beginPath();
      x.moveTo(X(gx - k * 9.15), Z(kz * (HW + 0.15)));
      x.lineTo(X(gx - k * 9.15), Z(kz * (HW + 0.55)));
      x.stroke();
      x.beginPath();
      x.moveTo(X(gx + k * 0.15), Z(kz * (HW - 9.15)));
      x.lineTo(X(gx + k * 0.55), Z(kz * (HW - 9.15)));
      x.stroke();
    }
    x.beginPath(); x.moveTo(X(gx), Z(-GOAL_HW)); x.lineTo(X(gx), Z(GOAL_HW)); x.stroke();
  }
  // Área técnica (banda lejana)
  x.setLineDash([0.55 * s, 0.45 * s]);
  x.lineWidth = Math.max(1.5, 0.07 * s);
  for (const k of [-1, 1]) x.strokeRect(X(k * 14 - 6), Z(-HW - 3.6), 12 * s, 2.6 * s);
  x.setLineDash([]);
  x.restore();
  return c;
}

/** Cancha oficial de Fútbol Sala / Baby Fútbol: duela de madera miel perimetral, interior azul cobalto brillante y líneas blancas nítidas. */
export function futsalCourtTexture(size = 2048) {
  return cached('futsal-court-' + size, () => drawFutsalCourt(size));
}

function drawFutsalCourt(size) {
  const F = FUTSAL_PITCH;
  const TW = F.HL * 2 + F.MARGIN_X * 2, TH = F.HW * 2 + F.MARGIN_Z * 2;
  const W = size, H = Math.round((size * TH) / TW);
  const c = canvas(W, H), x = c.getContext('2d');
  const s = W / TW;
  const X = (m) => (m + F.HL + F.MARGIN_X) * s, Z = (m) => (m + F.HW + F.MARGIN_Z) * s;

  // Borde exterior en madera miel / parquet cálido
  const borderGrad = x.createLinearGradient(0, 0, W, H);
  borderGrad.addColorStop(0, '#8c5822');
  borderGrad.addColorStop(0.5, '#9b6329');
  borderGrad.addColorStop(1, '#7b4c1c');
  x.fillStyle = borderGrad;
  x.fillRect(0, 0, W, H);

  // Duelas sutiles en el contorno de madera
  x.fillStyle = 'rgba(72,38,10,0.09)';
  const plankH = Math.max(4, Math.round(0.32 * s));
  for (let py = 0; py < H; py += plankH) {
    x.fillRect(0, py, W, 1);
    const offset = ((Math.floor(py / plankH) * 53) % 180);
    for (let px = offset; px < W; px += 180) {
      x.fillRect(px, py, 1, plankH);
    }
  }
  // Banda de seguridad azul marino junto a las vallas
  x.strokeStyle = 'rgba(10,30,72,0.55)';
  x.lineWidth = Math.max(6, 0.35 * s);
  x.strokeRect(X(-F.HL - 1.1), Z(-F.HW - 1.1), (F.HL * 2 + 2.2) * s, (F.HW * 2 + 2.2) * s);

  // Superficie de juego interior azul real profesional CONMEBOL con brillo sutil central
  const cx0 = X(-F.HL), cz0 = Z(-F.HW), cw = F.HL * 2 * s, ch = F.HW * 2 * s;
  const courtGrad = x.createRadialGradient(X(0), Z(0), cw * 0.08, X(0), Z(0), cw * 0.65);
  courtGrad.addColorStop(0, '#0e3d94');
  courtGrad.addColorStop(0.58, '#092b6e');
  courtGrad.addColorStop(1, '#072054');
  x.fillStyle = courtGrad;
  x.fillRect(cx0, cz0, cw, ch);

  // Franjas pulidas de parquet pintado en el interior
  const strips = 16;
  const sw = cw / strips;
  for (let i = 0; i < strips; i++) {
    x.fillStyle = (i & 1) ? 'rgba(255,255,255,0.032)' : 'rgba(0,12,42,0.045)';
    x.fillRect(cx0 + i * sw, cz0, sw, ch);
  }
  // Vetas longitudinales sutiles sobre el recubrimiento azul
  x.fillStyle = 'rgba(255,255,255,0.022)';
  for (let py = cz0; py < cz0 + ch; py += Math.max(5, Math.round(0.34 * s))) {
    x.fillRect(cx0, py, cw, 1);
  }

  // Áreas de meta en ámbar/naranja quemado cálido (contraste clásico de fútbol sala internacional)
  for (const k of [-1, 1]) {
    const gx = X(k * F.HL);
    x.save();
    x.beginPath();
    x.rect(cx0, cz0, cw, ch);
    x.clip();
    x.fillStyle = '#b67728';
    x.beginPath();
    x.arc(gx, Z(0), F.BOX_R * s, k > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, k > 0 ? Math.PI * 1.5 : Math.PI * 0.5);
    x.closePath();
    x.fill();
    // Anillo sutil interior del área de meta
    x.strokeStyle = 'rgba(255,236,190,0.28)';
    x.lineWidth = Math.max(2, 0.14 * s);
    x.beginPath();
    x.arc(gx, Z(0), (F.BOX_R - 0.5) * s, k > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, k > 0 ? Math.PI * 1.5 : Math.PI * 0.5);
    x.stroke();
    x.restore();
  }

  // Emblema geométrico central CONMEBOL / Fútbol Sala
  x.save();
  x.translate(X(0), Z(0));
  x.fillStyle = 'rgba(255,255,255,0.06)';
  x.beginPath();
  x.arc(0, 0, F.CIRCLE_R * s, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = 'rgba(250,204,21,0.38)';
  x.lineWidth = Math.max(2, 0.10 * s);
  x.beginPath();
  x.arc(0, 0, (F.CIRCLE_R - 0.45) * s, 0, Math.PI * 2);
  x.stroke();
  // Texto sutil dorado de banda en ambos laterales
  x.fillStyle = 'rgba(10,32,78,0.62)';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `800 ${Math.max(18, Math.round(1.05 * s))}px ${FONT}`;
  x.fillText('FÚTBOL SALA  ·  SUDAMÉRICA', 0, -F.HW * s - F.MARGIN_Z * 0.48 * s);
  x.save();
  x.rotate(Math.PI);
  x.fillText('BABY FÚTBOL  ·  PURO REGATE', 0, -F.HW * s - F.MARGIN_Z * 0.48 * s);
  x.restore();
  x.restore();

  // Líneas reglamentarias blancas nítidas
  x.save();
  x.strokeStyle = '#f8fafc';
  x.fillStyle = '#f8fafc';
  x.lineWidth = Math.max(3, 0.11 * s);
  x.strokeRect(cx0, cz0, cw, ch);
  // Línea de medio campo
  x.beginPath(); x.moveTo(X(0), Z(-F.HW)); x.lineTo(X(0), Z(F.HW)); x.stroke();
  // Círculo y punto central
  x.beginPath(); x.arc(X(0), Z(0), F.CIRCLE_R * s, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.arc(X(0), Z(0), Math.max(3, 0.18 * s), 0, Math.PI * 2); x.fill();

  for (const k of [-1, 1]) {
    const gx = X(k * F.HL);
    // Arco de 6m (D-arc)
    x.beginPath();
    x.arc(gx, Z(0), F.BOX_R * s, k > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, k > 0 ? Math.PI * 1.5 : Math.PI * 0.5);
    x.stroke();
    // Punto de penalti (6m)
    x.beginPath(); x.arc(X(k * (F.HL - F.PEN_SPOT)), Z(0), Math.max(3, 0.15 * s), 0, Math.PI * 2); x.fill();
    // Segundo punto de penalti (10m)
    x.beginPath(); x.arc(X(k * (F.HL - F.PEN2_SPOT)), Z(0), Math.max(2.5, 0.12 * s), 0, Math.PI * 2); x.fill();
    // Marcas de córner
    for (const kz of [-1, 1]) {
      const a0 = k > 0 ? (kz > 0 ? Math.PI : Math.PI / 2) : (kz > 0 ? -Math.PI / 2 : 0);
      x.beginPath();
      x.arc(gx, Z(kz * F.HW), 0.7 * s, a0, a0 + Math.PI / 2);
      x.stroke();
    }
    // Línea de gol remarcada
    x.lineWidth = Math.max(4, 0.14 * s);
    x.beginPath(); x.moveTo(gx, Z(-F.GOAL_HW)); x.lineTo(gx, Z(F.GOAL_HW)); x.stroke();
    x.lineWidth = Math.max(3, 0.11 * s);
  }
  // Marcas de zona de sustituciones (banda superior)
  for (const sx of [-1, 1]) {
    for (const off of [2.5, 6.5]) {
      const tx = X(sx * off);
      x.beginPath(); x.moveTo(tx, Z(-F.HW - 0.5)); x.lineTo(tx, Z(-F.HW + 0.5)); x.stroke();
    }
  }
  x.restore();
  return c;
}

export function netTexture() {
  return cached('net-hex-128', () => {
    const S = 128;
    const c = canvas(S, S), x = c.getContext('2d');
    x.clearRect(0, 0, S, S);
    const drawCell = (ox, oy, w, h) => {
      const m = w * 0.24;
      x.beginPath();
      x.moveTo(ox + m, oy);
      x.lineTo(ox + w - m, oy);
      x.lineTo(ox + w, oy + h * 0.5);
      x.lineTo(ox + w - m, oy + h);
      x.lineTo(ox + m, oy + h);
      x.lineTo(ox, oy + h * 0.5);
      x.closePath();
      x.stroke();
    };
    const rows = 2, cols = 2, cw = S / cols, ch = S / rows;
    // Sombra suave del trenzado para dar volumen
    x.strokeStyle = 'rgba(20, 26, 34, 0.28)';
    x.lineWidth = 5.5;
    x.lineJoin = 'round';
    for (let r = -1; r <= rows; r++) {
      for (let col = -1; col <= cols; col++) {
        drawCell(col * cw + (r & 1 ? cw * 0.5 : 0), r * ch * 0.5, cw, ch);
      }
    }
    // Cordón principal de nailon blanco
    x.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    x.lineWidth = 3.1;
    for (let r = -1; r <= rows; r++) {
      for (let col = -1; col <= cols; col++) {
        drawCell(col * cw + (r & 1 ? cw * 0.5 : 0), r * ch * 0.5, cw, ch);
      }
    }
    // Nudos sutiles en intersecciones
    x.fillStyle = 'rgba(255, 255, 255, 0.96)';
    for (let r = 0; r <= rows * 2; r++) {
      for (let col = 0; col <= cols; col++) {
        const kx = (col * cw + (r & 1 ? cw * 0.5 : 0)) % S;
        const ky = (r * ch * 0.5) % S;
        x.beginPath();
        x.arc(kx, ky, 2.3, 0, Math.PI * 2);
        x.fill();
      }
    }
    return c;
  });
}

export function seatsTexture() {
  const c = canvas(64, 64), x = c.getContext('2d');
  x.fillStyle = '#5a5d63';
  x.fillRect(0, 0, 64, 64);
  x.fillStyle = '#ffffff';
  x.beginPath();
  x.roundRect(9, 8, 46, 30, 6);
  x.fill();
  x.fillStyle = '#d9d9d9';
  x.fillRect(9, 40, 46, 10);
  x.fillStyle = 'rgba(0,0,0,0.25)';
  x.fillRect(0, 56, 64, 8);
  return c;
}

const SPONSORS = [
  ['NORTEK', '#09090b', '#ffffff'],
  ['VALORA BANK', '#f4f4f6', '#09090b'],
  ['AEROLUX', '#0d0d10', '#ffffff'],
  ['KUMO ENERGY', '#f4f4f6', '#09090b'],
  ['ZENIT GLOBAL', '#09090b', '#ffffff'],
  ['PIXELA PRO', '#f4f4f6', '#09090b'],
  ['ORBIT TELECOM', '#0d0d10', '#ffffff'],
  ['LUMEN MEDIA', '#f4f4f6', '#09090b'],
  ['TERRA SPORT', '#09090b', '#ffffff'],
  ['FC SUDAMERICAN1', '#f4f4f6', '#09090b'],
];

/** Tira de vallas publicitarias en blanco y negro de estética profesional. */
export function adsTexture() {
  return cached('ads-bw', drawAds);
}

function drawAds() {
  const n = SPONSORS.length, pw = 256, h = 64;
  const c = canvas(pw * n, h), x = c.getContext('2d');
  SPONSORS.forEach(([name, bg, fg], i) => {
    const ox = i * pw;
    x.fillStyle = bg;
    x.fillRect(ox, 0, pw, h);
    // Filete superior e inferior sutil en blanco/negro
    x.fillStyle = fg === '#ffffff' ? 'rgba(255,255,255,0.2)' : 'rgba(9,9,11,0.16)';
    x.fillRect(ox, 0, pw, 3);
    x.fillRect(ox, h - 3, pw, 3);
    // Acento lateral geométrico limpio
    x.fillStyle = fg;
    x.fillRect(ox + 10, 18, 4, h - 36);
    x.fillRect(ox + pw - 14, 18, 4, h - 36);
    // Tipografía nítida
    x.fillStyle = fg;
    x.font = `800 34px ${FONT}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(name, ox + pw / 2, h / 2 + 1, pw - 42);
    // Separador entre paneles LED
    x.fillStyle = fg === '#ffffff' ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.3)';
    x.fillRect(ox + pw - 2, 0, 2, h);
  });
  return { canvas: c, panels: n };
}

const FUTSAL_SPONSORS = [
  ['FÚTBOL SALA', '#0b2f80', '#facc15'],
  ['SUDAMÉRICA', '#facc15', '#0b2566'],
  ['BABY FÚTBOL', '#0e3c9c', '#ffffff'],
  ['PURO REGATE', '#e11d48', '#ffffff'],
  ['CONMEBOL 5v5', '#0b2566', '#38bdf8'],
  ['SUELA Y CAÑO', '#f8fafc', '#0b2f80'],
  ['COPA SALA', '#0891b2', '#fef08a'],
  ['MAGIA LATINA', '#10b981', '#052e16'],
];

/** Vallas LED planas exclusivas de la cancha de Fútbol Sala. */
export function futsalAdsTexture() {
  return cached('ads-futsal', () => {
    const n = FUTSAL_SPONSORS.length, pw = 256, h = 64;
    const c = canvas(pw * n, h), x = c.getContext('2d');
    FUTSAL_SPONSORS.forEach(([name, bg, fg], i) => {
      const ox = i * pw;
      x.fillStyle = bg;
      x.fillRect(ox, 0, pw, h);
      x.fillStyle = 'rgba(255,255,255,0.22)';
      x.fillRect(ox, 0, pw, 4);
      x.fillStyle = 'rgba(0,0,0,0.28)';
      x.fillRect(ox, h - 4, pw, 4);
      // Diagonales de velocidad
      x.fillStyle = 'rgba(255,255,255,0.08)';
      x.beginPath();
      x.moveTo(ox + 10, h); x.lineTo(ox + 26, 0); x.lineTo(ox + 42, 0); x.lineTo(ox + 26, h);
      x.closePath(); x.fill();
      x.fillStyle = fg;
      x.font = `800 32px ${FONT}`;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(name, ox + pw / 2, h / 2 + 1, pw - 36);
      x.fillStyle = 'rgba(0,0,0,0.35)';
      x.fillRect(ox + pw - 2, 0, 2, h);
    });
    return { canvas: c, panels: n };
  });
}

/** Balón de diseño propio con costuras, sombreado y estilos desbloqueables. */
export function ballTexture(winter = false, style = 'clasico') {
  const s = style || 'clasico';
  const key = s === 'clasico' ? (winter ? 'ball-winter' : 'ball') : `ball-${s}`;
  return cached(key, () => drawBall(winter, s));
}

function drawBall(winter = false, style = 'clasico') {
  const W = 512, H = 256;
  const c = canvas(W, H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H);

  if (style === 'oro') {
    g.addColorStop(0, '#fff3a8'); g.addColorStop(0.45, '#f2c138'); g.addColorStop(1, '#a8740a');
  } else if (style === 'neon') {
    g.addColorStop(0, '#0c1228'); g.addColorStop(0.5, '#141e3e'); g.addColorStop(1, '#070b18');
  } else if (style === 'playa') {
    g.addColorStop(0, '#fff9eb'); g.addColorStop(0.5, '#fef3c7'); g.addColorStop(1, '#fde68a');
  } else if (style === 'retro') {
    g.addColorStop(0, '#d8a160'); g.addColorStop(0.5, '#b87638'); g.addColorStop(1, '#8c511d');
  } else if (winter) {
    g.addColorStop(0, '#ff9838'); g.addColorStop(0.5, '#ff7314'); g.addColorStop(1, '#e65a00');
  } else {
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#f2f3f0'); g.addColorStop(1, '#e1e4e0');
  }
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);

  if (style === 'retro') {
    // Paneles de cuero cosidos en 18 gajos clásicos
    x.strokeStyle = 'rgba(58,28,8,0.55)';
    x.lineWidth = 3;
    for (let col = 0; col < 6; col++) {
      const px = (col * W) / 6;
      x.beginPath(); x.moveTo(px, 0); x.lineTo(px, H); x.stroke();
    }
    for (let row = 1; row < 4; row++) {
      x.beginPath(); x.moveTo(0, (row * H) / 4); x.lineTo(W, (row * H) / 4); x.stroke();
    }
    // Cordones vintage en el frente
    x.strokeStyle = '#f5e1c0';
    x.lineWidth = 3.5;
    x.beginPath(); x.moveTo(W * 0.44, H * 0.5); x.lineTo(W * 0.56, H * 0.5); x.stroke();
    for (let i = 0; i < 5; i++) {
      const lx = W * (0.455 + i * 0.022);
      x.beginPath(); x.moveTo(lx, H * 0.45); x.lineTo(lx, H * 0.55); x.stroke();
    }
    return c;
  }

  // Costuras geométricas finas
  x.strokeStyle = style === 'neon' ? 'rgba(56,189,248,0.62)'
    : style === 'oro' ? 'rgba(40,26,4,0.34)'
      : winter ? 'rgba(20,24,34,0.32)' : 'rgba(40,48,64,0.22)';
  x.lineWidth = style === 'neon' ? 2.6 : 2;
  for (let row = 1; row < 4; row++) {
    x.beginPath(); x.moveTo(0, (row * H) / 4); x.lineTo(W, (row * H) / 4); x.stroke();
  }
  for (let col = 0; col < 6; col++) {
    x.beginPath(); x.moveTo((col * W) / 6, 0); x.lineTo((col * W) / 6, H); x.stroke();
  }

  const phi = (1 + Math.sqrt(5)) / 2;
  const vs = [];
  for (const a of [-1, 1]) for (const b of [-phi, phi]) { vs.push([0, a, b], [a, b, 0], [b, 0, a]); }
  vs.forEach((v, i) => {
    const l = Math.hypot(v[0], v[1], v[2]);
    const lat = Math.asin(v[1] / l), lon = Math.atan2(v[2], v[0]);
    const px = ((lon + Math.PI) / (Math.PI * 2)) * W, py = (0.5 - lat / Math.PI) * H;
    const stretch = 1 / Math.max(0.35, Math.cos(lat));
    for (const off of [-W, 0, W]) {
      if (style === 'oro') x.fillStyle = i % 3 === 0 ? '#ffffff' : '#14161f';
      else if (style === 'neon') x.fillStyle = i % 2 === 0 ? '#38bdf8' : '#f43f5e';
      else if (style === 'playa') x.fillStyle = i % 3 === 0 ? '#fb7185' : i % 3 === 1 ? '#14b8a6' : '#fbbf24';
      else if (winter) x.fillStyle = i % 3 === 0 ? '#ffd23f' : '#151926';
      else x.fillStyle = i % 3 === 0 ? '#1b9aaa' : '#161b26';
      x.beginPath();
      x.ellipse(px + off, py, 25 * stretch, 25, 0, 0, Math.PI * 2);
      x.fill();
      x.strokeStyle = style === 'neon' ? '#e0f2fe' : style === 'oro' ? '#fef08a' : winter ? '#ffbe4d' : 'rgba(255,255,255,0.6)';
      x.lineWidth = 1.6;
      x.stroke();
    }
  });

  x.strokeStyle = style === 'oro' ? '#ffffff'
    : style === 'neon' ? '#38bdf8'
      : style === 'playa' ? '#0ea5e9'
        : winter ? '#111622' : '#e4572e';
  x.lineWidth = 6.5;
  x.beginPath();
  for (let i = 0; i <= W; i += 8) {
    const y = H / 2 + Math.sin((i / W) * Math.PI * 4) * 48;
    x[i ? 'lineTo' : 'moveTo'](i, y);
  }
  x.stroke();
  return c;
}

export function blobTexture() {
  const c = canvas(64, 64), x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return c;
}

export function glowTexture() {
  const c = canvas(128, 128), x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 63);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.15, 'rgba(255,255,255,0.7)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return c;
}

export function beamTexture() {
  const c = canvas(128, 128), x = c.getContext('2d');
  x.clearRect(0, 0, 128, 128);
  // Con UNPACK_FLIP_Y_WEBGL=true: y=128 corresponde a v=0 (torre) y y=0 a v=1 (césped)
  const gv = x.createLinearGradient(0, 128, 0, 0);
  gv.addColorStop(0, 'rgba(255,255,255,0.95)');
  gv.addColorStop(0.28, 'rgba(255,255,255,0.48)');
  gv.addColorStop(0.72, 'rgba(255,255,255,0.12)');
  gv.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gv;
  x.fillRect(0, 0, 128, 128);
  x.globalCompositeOperation = 'destination-in';
  const gh = x.createLinearGradient(0, 0, 128, 0);
  gh.addColorStop(0, 'rgba(255,255,255,0)');
  gh.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  gh.addColorStop(0.5, 'rgba(255,255,255,1)');
  gh.addColorStop(0.75, 'rgba(255,255,255,0.65)');
  gh.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gh;
  x.fillRect(0, 0, 128, 128);
  x.globalCompositeOperation = 'source-over';
  return c;
}

/** Atlas de marcadores de césped: anillo de selección, flecha, anillo fino y triángulo. */
export function markersTexture() {
  const c = canvas(512, 128), x = c.getContext('2d');
  x.clearRect(0, 0, 512, 128);
  // 0: anillo grueso
  x.strokeStyle = '#ffffff';
  x.lineWidth = 12;
  x.beginPath(); x.arc(64, 64, 48, 0, Math.PI * 2); x.stroke();
  // 1: flecha de dirección
  x.fillStyle = '#ffffff';
  x.beginPath();
  x.moveTo(128 + 110, 64); x.lineTo(128 + 62, 26); x.lineTo(128 + 62, 50); x.lineTo(128 + 14, 50);
  x.lineTo(128 + 14, 78); x.lineTo(128 + 62, 78); x.lineTo(128 + 62, 102);
  x.closePath(); x.fill();
  // 2: anillo fino
  x.lineWidth = 6;
  x.beginPath(); x.arc(256 + 64, 64, 52, 0, Math.PI * 2); x.stroke();
  // 3: triángulo (indicador sobre la cabeza)
  x.beginPath();
  x.moveTo(384 + 14, 22); x.lineTo(384 + 114, 22); x.lineTo(384 + 64, 108);
  x.closePath(); x.fill();
  return c;
}

function kitHash(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function rgbLum(hex) {
  const [r, g, b] = hexToRgb(hex || '#111111');
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const KIT_SPONSORS = [
  { text: 'NORTEK', style: 0 },
  { text: 'AEROFLY', style: 1 },
  { text: 'SOLARIS', style: 2 },
  { text: 'VECTRA', style: 0 },
  { text: 'KRONOS', style: 2 },
  { text: 'ALTURA', style: 1 },
];

function drawJacquardMotif(x, ox, oy, S, variant, isLightShirt) {
  x.save();
  const hi = isLightShirt ? 'rgba(0,0,0,0.048)' : 'rgba(255,255,255,0.058)';
  const lo = isLightShirt ? 'rgba(255,255,255,0.065)' : 'rgba(0,0,0,0.075)';
  if (variant === 0) {
    // Chevrones modernos tonales en pecho y espalda
    x.strokeStyle = hi;
    x.lineWidth = Math.max(2, S * 0.022);
    for (let i = 0; i < 9; i++) {
      const y = oy + S * (0.14 + i * 0.095);
      x.beginPath();
      x.moveTo(ox + S * 0.5, y + S * 0.05);
      x.lineTo(ox + S * 0.75, y - S * 0.035);
      x.lineTo(ox + S, y + S * 0.05);
      x.stroke();
      x.beginPath();
      x.moveTo(ox, y + S * 0.05);
      x.lineTo(ox + S * 0.25, y - S * 0.035);
      x.lineTo(ox + S * 0.5, y + S * 0.05);
      x.stroke();
    }
  } else if (variant === 1) {
    // Ondas diagonales dinámicas
    x.strokeStyle = hi;
    x.lineWidth = Math.max(1.5, S * 0.016);
    for (let i = -3; i < 14; i++) {
      const y = oy + i * S * 0.085;
      x.beginPath();
      x.moveTo(ox, y + S * 0.06);
      x.bezierCurveTo(ox + S * 0.25, y - S * 0.04, ox + S * 0.5, y + S * 0.1, ox + S * 0.75, y - S * 0.02);
      x.lineTo(ox + S, y + S * 0.06);
      x.stroke();
    }
  } else if (variant === 2) {
    // Trama geométrica en rombos
    x.strokeStyle = hi;
    x.lineWidth = Math.max(1, S * 0.006);
    const step = S * 0.09;
    for (let i = -12; i < 24; i++) {
      const px = ox + i * step;
      x.beginPath(); x.moveTo(px, oy); x.lineTo(px + S, oy + S); x.stroke();
      x.beginPath(); x.moveTo(px + S, oy); x.lineTo(px, oy + S); x.stroke();
    }
    x.fillStyle = lo;
    x.fillRect(ox, oy + S * 0.72, S, S * 0.28);
  } else {
    // Micro-franjas verticales tonales con degradado de pecho
    for (let i = 0; i < 16; i++) {
      x.fillStyle = i % 2 === 0 ? hi : lo;
      x.fillRect(ox + (i * S) / 16, oy, S / 32, S);
    }
  }
  x.restore();
}

function pattern(x, k, ox, oy, S, seed = 0, isRef = false) {
  const { shirt, accent } = k;
  const shirtLum = rgbLum(shirt);
  const accentLum = rgbLum(accent);
  const isLightShirt = shirtLum > 0.55;
  const trimEdge = isLightShirt ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.22)';
  const deepAccent = shade(accent, -0.22);

  x.fillStyle = shirt;
  x.fillRect(ox, oy, S, S);

  switch (k.pattern) {
    case 'stripes': {
      const n = 8;
      const w = S / n;
      for (let i = 0; i < n; i++) {
        const sx = ox + i * w;
        x.fillStyle = accent;
        x.fillRect(sx, oy, w * 0.5, S);
        // Micro-ribetes limpios entre franjas
        x.fillStyle = trimEdge;
        x.fillRect(sx - Math.max(0.8, S * 0.004), oy, Math.max(0.8, S * 0.004), S);
        x.fillRect(sx + w * 0.5, oy, Math.max(0.8, S * 0.004), S);
        // Ligero relieve interior de la franja
        x.fillStyle = accentLum > 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)';
        x.fillRect(sx + w * 0.08, oy, w * 0.14, S);
      }
      break;
    }
    case 'pinstripes': {
      const n = 18;
      const pw = Math.max(1.6, S / 115);
      for (let i = 0; i < n; i++) {
        const sx = ox + (i * S) / n;
        x.fillStyle = accent;
        x.fillRect(sx, oy, pw, S);
        // Doble línea fina de lujo
        x.globalAlpha = 0.45;
        x.fillRect(sx + pw * 2.1, oy, pw * 0.65, S);
        x.globalAlpha = 1;
      }
      break;
    }
    case 'hoops': {
      for (let i = 0; i < 4; i++) {
        const hy = oy + S * (0.11 + i * 0.23);
        const hh = S * 0.115;
        x.fillStyle = accent;
        x.fillRect(ox, hy, S, hh);
        x.fillStyle = trimEdge;
        x.fillRect(ox, hy - Math.max(1, S * 0.007), S, Math.max(1, S * 0.007));
        x.fillRect(ox, hy + hh, S, Math.max(1, S * 0.007));
      }
      break;
    }
    case 'halves': {
      x.fillStyle = accent;
      x.fillRect(ox + S * 0.75, oy, S * 0.25, S);
      x.fillRect(ox, oy, S * 0.25, S);
      // Costura central y fino ribete divisor
      x.fillStyle = 'rgba(0,0,0,0.22)';
      x.fillRect(ox + S * 0.748, oy, Math.max(1.2, S * 0.006), S);
      x.fillRect(ox + S * 0.248, oy, Math.max(1.2, S * 0.006), S);
      x.fillStyle = 'rgba(255,255,255,0.24)';
      x.fillRect(ox + S * 0.754, oy, Math.max(0.8, S * 0.003), S);
      break;
    }
    case 'band': {
      const by = oy + S * 0.34;
      const bh = S * 0.155;
      const pip = Math.max(1.5, S * 0.012);
      // Doble ribete contrastado sobre y bajo la franja
      x.fillStyle = deepAccent;
      x.fillRect(ox, by - pip * 1.9, S, pip);
      x.fillRect(ox, by + bh + pip * 0.9, S, pip);
      x.fillStyle = isLightShirt ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.35)';
      x.fillRect(ox, by - pip * 0.9, S, pip * 0.9);
      x.fillRect(ox, by + bh, S, pip * 0.9);
      x.fillStyle = accent;
      x.fillRect(ox, by, S, bh);
      break;
    }
    case 'sash': {
      x.save();
      x.beginPath(); x.rect(ox + S * 0.5, oy, S * 0.5, S); x.clip();
      const drawDiag = (offsetX, w, col) => {
        x.fillStyle = col;
        x.beginPath();
        x.moveTo(ox + S * (0.51 + offsetX), oy);
        x.lineTo(ox + S * (0.51 + offsetX + w), oy);
        x.lineTo(ox + S * (0.83 + offsetX + w), oy + S);
        x.lineTo(ox + S * (0.83 + offsetX), oy + S);
        x.closePath();
        x.fill();
      };
      drawDiag(-0.014, 0.168, deepAccent);
      drawDiag(-0.006, 0.152, isLightShirt ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.32)');
      drawDiag(0, 0.14, accent);
      x.restore();
      // Eco sutil de la banda en la espalda baja
      x.save();
      x.beginPath(); x.rect(ox, oy, S * 0.5, S); x.clip();
      x.globalAlpha = 0.24;
      x.fillStyle = accent;
      x.beginPath();
      x.moveTo(ox + S * 0.04, oy + S * 0.82);
      x.lineTo(ox + S * 0.18, oy + S * 0.82);
      x.lineTo(ox + S * 0.34, oy + S);
      x.lineTo(ox + S * 0.2, oy + S);
      x.closePath();
      x.fill();
      x.restore();
      break;
    }
    case 'sleeves': {
      // Canesú raglán superior con ribetes deportivos
      if (!isRef) drawJacquardMotif(x, ox, oy, S, seed % 4, isLightShirt);
      x.fillStyle = accent;
      x.fillRect(ox, oy, S, S * 0.145);
      x.fillStyle = trimEdge;
      x.fillRect(ox, oy + S * 0.145, S, Math.max(1.5, S * 0.01));
      x.fillStyle = isLightShirt ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.22)';
      x.fillRect(ox, oy + S * 0.155, S, Math.max(1, S * 0.005));
      break;
    }
    default: {
      // Camisetas lisas con tejido jacquard tonal moderno (nunca planas)
      if (!isRef) drawJacquardMotif(x, ox, oy, S, seed % 4, isLightShirt);
      break;
    }
  }

  // Micro-malla transpirable diagonal + trama horizontal fina
  x.fillStyle = isLightShirt ? 'rgba(0,0,0,0.022)' : 'rgba(255,255,255,0.032)';
  const stepY = Math.max(3, Math.round(S / 96));
  for (let y = 0; y < S; y += stepY) x.fillRect(ox, oy + y, S, 1.1);
  x.fillStyle = isLightShirt ? 'rgba(0,0,0,0.016)' : 'rgba(255,255,255,0.02)';
  for (let xx = 0; xx < S; xx += stepY * 2) x.fillRect(ox + xx, oy, 1.0, S);

  // Paneles laterales transpirables entallados + costuras dobles
  x.fillStyle = isLightShirt ? 'rgba(0,0,0,0.095)' : 'rgba(0,0,0,0.16)';
  x.fillRect(ox, oy + S * 0.15, S * 0.044, S * 0.85);
  x.fillRect(ox + S * 0.456, oy + S * 0.15, S * 0.088, S * 0.85);
  x.fillRect(ox + S * 0.956, oy + S * 0.15, S * 0.044, S * 0.85);
  x.strokeStyle = 'rgba(255,255,255,0.18)';
  x.lineWidth = Math.max(1, S * 0.0035);
  x.beginPath();
  x.moveTo(ox + S * 0.044, oy + S * 0.15); x.lineTo(ox + S * 0.044, oy + S * 0.96);
  x.moveTo(ox + S * 0.456, oy + S * 0.15); x.lineTo(ox + S * 0.456, oy + S * 0.96);
  x.moveTo(ox + S * 0.544, oy + S * 0.15); x.lineTo(ox + S * 0.544, oy + S * 0.96);
  x.moveTo(ox + S * 0.956, oy + S * 0.15); x.lineTo(ox + S * 0.956, oy + S * 0.96);
  x.stroke();

  // Ribetes atléticos en hombros y sisas
  x.fillStyle = accent;
  x.fillRect(ox, oy + S * 0.058, S * 0.026, S * 0.155);
  x.fillRect(ox + S * 0.478, oy + S * 0.058, S * 0.044, S * 0.155);
  x.fillRect(ox + S * 0.974, oy + S * 0.058, S * 0.026, S * 0.155);

  // Sombreado anatómico realista (pectorales, dorsales, abdomen y brillo satinado)
  const chestG = x.createRadialGradient(ox + S * 0.75, oy + S * 0.34, S * 0.03, ox + S * 0.75, oy + S * 0.36, S * 0.24);
  chestG.addColorStop(0, 'rgba(255,255,255,0.13)');
  chestG.addColorStop(0.65, 'rgba(255,255,255,0.03)');
  chestG.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = chestG;
  x.fillRect(ox + S * 0.5, oy + S * 0.08, S * 0.5, S * 0.55);

  const backG = x.createRadialGradient(ox + S * 0.25, oy + S * 0.32, S * 0.04, ox + S * 0.25, oy + S * 0.36, S * 0.25);
  backG.addColorStop(0, 'rgba(255,255,255,0.10)');
  backG.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = backG;
  x.fillRect(ox, oy + S * 0.08, S * 0.5, S * 0.55);

  // Costuras curvas de hombro raglán
  x.strokeStyle = isLightShirt ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.16)';
  x.lineWidth = Math.max(1, S * 0.004);
  x.beginPath();
  x.moveTo(ox + S * 0.52, oy + S * 0.22);
  x.quadraticCurveTo(ox + S * 0.60, oy + S * 0.14, ox + S * 0.67, oy + S * 0.06);
  x.moveTo(ox + S * 0.98, oy + S * 0.22);
  x.quadraticCurveTo(ox + S * 0.90, oy + S * 0.14, ox + S * 0.83, oy + S * 0.06);
  x.stroke();

  // Cuello moderno (cuello en V superpuesto o cuello redondo acanalado)
  const collarBase = k.pattern === 'solid' || k.pattern === 'sleeves' ? accent : shade(shirt, -0.34);
  const collarTrim = rgbLum(collarBase) > 0.55 ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.45)';
  const collarStyle = isRef ? 0 : seed % 2;

  x.fillStyle = collarBase;
  x.fillRect(ox, oy, S, S * 0.062);
  // Cinta interna contrastada del cuello
  x.fillStyle = collarTrim;
  x.fillRect(ox, oy + S * 0.056, S, Math.max(1.2, S * 0.008));

  // Franja de nuca en la espalda (u = 0.25)
  if (!isRef) {
    x.fillStyle = k.pattern === 'solid' ? shirt : accent;
    x.fillRect(ox + S * 0.228, oy + S * 0.012, S * 0.044, S * 0.042);
    x.fillStyle = 'rgba(255,255,255,0.5)';
    x.fillRect(ox + S * 0.242, oy + S * 0.024, S * 0.016, S * 0.018);
  }

  if (collarStyle === 0) {
    // Cuello en V atlético con doble ribete
    x.fillStyle = collarBase;
    x.beginPath();
    x.moveTo(ox + S * 0.668, oy + S * 0.042);
    x.lineTo(ox + S * 0.75, oy + S * 0.142);
    x.lineTo(ox + S * 0.832, oy + S * 0.042);
    x.closePath();
    x.fill();
    x.strokeStyle = collarTrim;
    x.lineWidth = Math.max(1.2, S * 0.006);
    x.stroke();
    // Corte interior piel/camiseta base
    x.fillStyle = shade(collarBase, -0.35);
    x.beginPath();
    x.moveTo(ox + S * 0.695, oy + S * 0.046);
    x.lineTo(ox + S * 0.75, oy + S * 0.11);
    x.lineTo(ox + S * 0.805, oy + S * 0.046);
    x.closePath();
    x.fill();
  } else {
    // Cuello redondo acanalado con abertura frontal limpia
    x.fillStyle = collarBase;
    x.beginPath();
    x.ellipse(ox + S * 0.75, oy + S * 0.045, S * 0.088, S * 0.056, 0, 0, Math.PI);
    x.fill();
    x.strokeStyle = collarTrim;
    x.lineWidth = Math.max(1.2, S * 0.006);
    x.stroke();
    x.fillStyle = shade(collarBase, -0.32);
    x.beginPath();
    x.ellipse(ox + S * 0.75, oy + S * 0.042, S * 0.062, S * 0.036, 0, 0, Math.PI);
    x.fill();
  }

  // Etiqueta tejida de autenticidad (jock-tag) en el bajo frontal
  if (!isRef) {
    x.fillStyle = 'rgba(245,245,248,0.85)';
    x.fillRect(ox + S * 0.852, oy + S * 0.892, S * 0.046, S * 0.038);
    x.fillStyle = accent;
    x.fillRect(ox + S * 0.852, oy + S * 0.892, S * 0.046, S * 0.01);
    x.strokeStyle = 'rgba(0,0,0,0.45)';
    x.lineWidth = Math.max(0.8, S * 0.003);
    x.strokeRect(ox + S * 0.852, oy + S * 0.892, S * 0.046, S * 0.038);
  }

  // Dobladillo inferior cosido y caída de luz vertical
  x.fillStyle = accent;
  x.globalAlpha = isRef ? 0.35 : 0.72;
  x.fillRect(ox, oy + S * 0.962, S, S * 0.014);
  x.globalAlpha = 1;
  x.fillStyle = 'rgba(0,0,0,0.28)';
  x.fillRect(ox, oy + S * 0.976, S, S * 0.024);

  const g = x.createLinearGradient(0, oy, 0, oy + S);
  g.addColorStop(0, 'rgba(255,255,255,0.095)');
  g.addColorStop(0.45, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.24)');
  x.fillStyle = g;
  x.fillRect(ox, oy, S, S);
}

/**
 * Atlas de camisetas: una celda por jugador con el dibujo de la equipación,
 * el dorsal grande a la espalda, el nombre, escudo, marca técnica y patrocinador.
 * entries: [{ kit, number, name, team? }]
 */
export function kitAtlas(entries, cell = 384) {
  const cols = 8, rows = Math.ceil(entries.length / cols);
  const c = canvas(cols * cell, rows * cell), x = c.getContext('2d');
  const rects = [];
  entries.forEach((e, i) => {
    const ox = (i % cols) * cell, oy = Math.floor(i / cols) * cell;
    const S = cell;
    const num = String(e.number ?? '');
    const isRef = !num && !e.team;
    const seed = kitHash(e.team?.id || `${e.kit.shirt}-${e.kit.accent}-${e.kit.pattern}`);

    x.save();
    x.beginPath(); x.rect(ox, oy, S, S); x.clip();
    pattern(x, e.kit, ox, oy, S, seed, isRef);

    const numLum = rgbLum(e.kit.num);
    const lightNum = numLum > 0.5;
    const shirtLum = rgbLum(e.kit.shirt);
    const isBusy = e.kit.pattern === 'stripes' || e.kit.pattern === 'hoops' || e.kit.pattern === 'halves' || e.kit.pattern === 'band' || e.kit.pattern === 'sash';
    const squeeze = 0.52;

    if (num) {
      x.textAlign = 'center';
      x.textBaseline = 'middle';

      // ===== ESPALDA (u = 0.25): nombre y dorsal con doble contorno profesional =====
      x.save();
      x.translate(ox + S * 0.25, oy + S * 0.54);
      x.scale(squeeze, 1);
      x.lineJoin = 'round';

      // Sombra proyectada sutil para profundidad
      x.font = `900 ${S * 0.44}px ${FONT}`;
      x.fillStyle = 'rgba(0,0,0,0.34)';
      x.fillText(num, S * 0.012, S * 0.012);

      // Contorno exterior contrastado + relleno principal
      x.lineWidth = S * 0.042;
      x.strokeStyle = lightNum ? 'rgba(0,0,0,0.72)' : 'rgba(255,255,255,0.82)';
      x.strokeText(num, 0, 0);
      x.fillStyle = e.kit.num;
      x.fillText(num, 0, 0);

      if (e.name) {
        const up = e.name.toUpperCase();
        x.font = `800 ${S * 0.092}px ${FONT}`;
        x.lineWidth = S * 0.018;
        x.strokeStyle = lightNum ? 'rgba(0,0,0,0.78)' : 'rgba(255,255,255,0.86)';
        x.strokeText(up, 0, -S * 0.295, S * 0.80);
        x.fillStyle = e.kit.num;
        x.fillText(up, 0, -S * 0.295, S * 0.80);
      }
      x.restore();

      // ===== PECHO (u = 0.75): marca técnica, dorsal pequeño, escudo y patrocinador =====
      const brandInk = shirtLum > 0.52 ? '#111827' : '#f8fafc';
      const brandStroke = shirtLum > 0.52 ? 'rgba(255,255,255,0.75)' : 'rgba(0,0,0,0.55)';

      // Marca técnica geométrica minimalista (pecho derecho superior)
      x.save();
      x.translate(ox + S * 0.675, oy + S * 0.215);
      x.scale(squeeze, 1);
      x.fillStyle = brandInk;
      x.strokeStyle = brandStroke;
      x.lineWidth = Math.max(1.2, S * 0.008);
      x.beginPath();
      x.moveTo(-S * 0.036, S * 0.012);
      x.lineTo(0, -S * 0.022);
      x.lineTo(S * 0.036, -S * 0.006);
      x.lineTo(S * 0.012, S * 0.018);
      x.lineTo(0, -S * 0.002);
      x.closePath();
      if (isBusy) x.stroke();
      x.fill();
      x.restore();

      // Dorsal pequeño en el pecho derecho
      x.save();
      x.translate(ox + S * 0.675, oy + S * 0.305);
      x.scale(squeeze, 1);
      x.font = `900 ${S * 0.115}px ${FONT}`;
      x.lineJoin = 'round';
      x.lineWidth = S * 0.018;
      x.strokeStyle = lightNum ? 'rgba(0,0,0,0.68)' : 'rgba(255,255,255,0.78)';
      if (isBusy) x.strokeText(num, 0, 0);
      x.fillStyle = e.kit.num;
      x.fillText(num, 0, 0);
      x.restore();

      // Escudo oficial del club en el pecho izquierdo con halo sutil
      x.save();
      x.translate(ox + S * 0.825, oy + S * 0.27);
      x.scale(squeeze * 1.15, 1);
      if (e.team) {
        x.shadowColor = 'rgba(0,0,0,0.45)';
        x.shadowBlur = Math.max(2, S * 0.012);
        drawCrest(x, e.team, 0, 0, S * 0.122);
      } else {
        x.fillStyle = e.kit.accent;
        x.beginPath();
        x.moveTo(0, -S * 0.042);
        x.lineTo(S * 0.026, -S * 0.027);
        x.lineTo(S * 0.022, S * 0.027);
        x.lineTo(0, S * 0.048);
        x.lineTo(-S * 0.022, S * 0.027);
        x.lineTo(-S * 0.026, -S * 0.027);
        x.closePath();
        x.fill();
        x.strokeStyle = 'rgba(255,255,255,0.92)';
        x.lineWidth = Math.max(1.5, S * 0.006);
        x.stroke();
      }
      x.restore();

      // Patrocinador variado y siempre legible (centrado en franja para camisetas 'band')
      const sponsor = KIT_SPONSORS[seed % KIT_SPONSORS.length];
      const onBand = e.kit.pattern === 'band';
      const bgLum = onBand ? rgbLum(e.kit.accent) : shirtLum;
      const spY = onBand ? 0.418 : 0.495;
      x.save();
      x.translate(ox + S * 0.75, oy + S * spY);
      x.scale(squeeze, 1);
      x.lineJoin = 'round';
      const sColor = bgLum > 0.5 ? '#10141d' : '#f8fafc';
      const sHalo = bgLum > 0.5 ? 'rgba(255,255,255,0.88)' : 'rgba(8,10,16,0.82)';

      if (sponsor.style === 1 && !onBand) {
        // Icono superior minimalista + texto
        x.fillStyle = sColor;
        x.strokeStyle = sHalo;
        x.lineWidth = Math.max(1.5, S * 0.01);
        x.beginPath();
        x.moveTo(0, -S * 0.088);
        x.lineTo(S * 0.042, -S * 0.048);
        x.lineTo(0, -S * 0.062);
        x.lineTo(-S * 0.042, -S * 0.048);
        x.closePath();
        if (isBusy) x.stroke();
        x.fill();
      }

      x.font = `900 ${S * (onBand ? 0.068 : 0.072)}px ${FONT}`;
      if (isBusy && !onBand) {
        x.lineWidth = Math.max(2.2, S * 0.016);
        x.strokeStyle = sHalo;
        x.strokeText(sponsor.text, 0, 0, S * 0.37);
      }
      x.fillStyle = sColor;
      x.fillText(sponsor.text, 0, 0, S * 0.37);

      if (sponsor.style === 2 && !onBand) {
        x.fillStyle = isBusy ? sHalo : e.kit.accent;
        x.fillRect(-S * 0.145, S * 0.042, S * 0.29, Math.max(1.5, S * 0.01));
      }
      x.restore();
    }
    x.restore();

    // Rectángulo UV con un pequeño margen interior
    const m = 1.5 / (cols * cell), mv = 1.5 / (rows * cell);
    rects.push([
      (i % cols) / cols + m, 1 - (Math.floor(i / cols) + 1) / rows + mv,
      1 / cols - 2 * m, 1 / rows - 2 * mv,
    ]);
  });
  return { canvas: c, rects };
}

/** Pantalla del marcador del estadio (estilo profesional blanco y negro). */
export function drawScoreboard(c, info) {
  const x = c.getContext('2d'), W = c.width, H = c.height;
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#070709');
  g.addColorStop(0.5, '#0e0e12');
  g.addColorStop(1, '#050507');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // Trama LED sutil
  x.fillStyle = 'rgba(255,255,255,0.035)';
  for (let i = 0; i < H; i += 6) x.fillRect(0, i, W, 2);
  // Marco blanco superior e inferior
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, W, H * 0.085);
  x.fillStyle = '#09090b';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `800 ${H * 0.056}px ${FONT}`;
  x.fillText(info.isFutsal ? 'FÚTBOL SALA SUDAMÉRICA  ·  5v5  ·  BABY FÚTBOL' : 'FC SUDAMERICAN1  ·  TRANSMISIÓN OFICIAL', W / 2, H * 0.045);

  drawCrest(x, info.home, W * 0.17, H * 0.44, H * 0.44);
  drawCrest(x, info.away, W * 0.83, H * 0.44, H * 0.44);

  // Placa blanca central del marcador
  const boxW = W * 0.28, boxH = H * 0.42;
  const bx = (W - boxW) / 2, by = H * 0.21;
  x.fillStyle = '#ffffff';
  x.fillRect(bx, by, boxW, boxH);
  x.fillStyle = 'rgba(9,9,11,0.14)';
  x.fillRect(W / 2 - 2, by + H * 0.06, 4, boxH - H * 0.12);

  x.fillStyle = '#09090b';
  x.font = `800 ${H * 0.34}px ${FONT}`;
  x.fillText(`${info.score[0]}`, W / 2 - boxW * 0.24, by + boxH * 0.52);
  x.fillText(`${info.score[1]}`, W / 2 + boxW * 0.24, by + boxH * 0.52);

  // Reloj en cápsula negra con borde blanco
  const cw = W * 0.16, ch = H * 0.14;
  const cx = (W - cw) / 2, cy = H * 0.68;
  x.fillStyle = '#141418';
  x.fillRect(cx, cy, cw, ch);
  x.strokeStyle = 'rgba(255,255,255,0.65)';
  x.lineWidth = 2;
  x.strokeRect(cx, cy, cw, ch);
  x.font = `700 ${H * 0.095}px ${FONT}`;
  x.fillStyle = '#ffffff';
  x.fillText(info.clock, W / 2, cy + ch * 0.53);

  x.fillStyle = '#f4f4f6';
  x.font = `700 ${H * 0.095}px ${FONT}`;
  x.fillText(info.home.name.toUpperCase(), W * 0.17, H * 0.78, W * 0.3);
  x.fillText(info.away.name.toUpperCase(), W * 0.83, H * 0.78, W * 0.3);

  if (info.banner) {
    x.fillStyle = '#ffffff';
    x.fillRect(0, H * 0.88, W, H * 0.12);
    x.fillStyle = '#09090b';
    x.font = `800 ${H * 0.088}px ${FONT}`;
    x.fillText(info.banner, W / 2, H * 0.942, W * 0.94);
  }
}
