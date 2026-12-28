// Construcción de geometría: un acumulador de mallas con color por vértice
// (para fundir todo el estadio en pocas llamadas) y las primitivas unitarias
// que se instancian para dibujar jugadores, público y marcadores.

import { hexToRgb } from '../core/MathUtils.js';

export class MeshBuilder {
  constructor() {
    this.v = [];
    this.i = [];
    this.n = 0;
    this.c = [1, 1, 1, 1];
    this.m = null; // transformación opcional (mat4)
  }

  color(r, g, b, a = 1) {
    if (typeof r === 'string') { const k = hexToRgb(r); this.c = [k[0], k[1], k[2], g === undefined ? 1 : g]; }
    else this.c = [r, g, b, a];
    return this;
  }

  vert(x, y, z, nx, ny, nz, u = 0, v = 0) {
    const m = this.m;
    if (m) {
      const px = m[0] * x + m[4] * y + m[8] * z + m[12];
      const py = m[1] * x + m[5] * y + m[9] * z + m[13];
      const pz = m[2] * x + m[6] * y + m[10] * z + m[14];
      const qx = m[0] * nx + m[4] * ny + m[8] * nz;
      const qy = m[1] * nx + m[5] * ny + m[9] * nz;
      const qz = m[2] * nx + m[6] * ny + m[10] * nz;
      const l = Math.hypot(qx, qy, qz) || 1;
      x = px; y = py; z = pz; nx = qx / l; ny = qy / l; nz = qz / l;
    }
    const c = this.c;
    this.v.push(x, y, z, nx, ny, nz, u, v, c[0], c[1], c[2], c[3]);
    return this.n++;
  }

  tri(a, b, c) {
    this.i.push(a, b, c);
  }

  /** Cuadrilátero a,b,c,d en sentido antihorario visto desde su cara visible. */
  quad(a, b, c, d, uv) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const t = uv || [0, 0, 1, 1];
    const i0 = this.vert(a[0], a[1], a[2], nx, ny, nz, t[0], t[1]);
    const i1 = this.vert(b[0], b[1], b[2], nx, ny, nz, t[2], t[1]);
    const i2 = this.vert(c[0], c[1], c[2], nx, ny, nz, t[2], t[3]);
    const i3 = this.vert(d[0], d[1], d[2], nx, ny, nz, t[0], t[3]);
    this.i.push(i0, i1, i2, i0, i2, i3);
    return this;
  }

  /** Caja centrada en (cx,cy,cz). skip: cadena con las caras a omitir, p. ej. 'b' (base). */
  box(cx, cy, cz, sx, sy, sz, skip = '') {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    if (!skip.includes('f')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    if (!skip.includes('k')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    if (!skip.includes('r')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    if (!skip.includes('l')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (!skip.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    return this;
  }

  /** Cilindro vertical con base en (x,y,z). r2 = radio superior. */
  cylinder(x, y, z, r, h, seg = 10, r2 = r, caps = true) {
    const base = this.n;
    const slope = (r - r2) / h;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const nl = Math.hypot(1, slope);
      this.vert(x + c * r, y, z + s * r, c / nl, slope / nl, s / nl, k / seg, 0);
      this.vert(x + c * r2, y + h, z + s * r2, c / nl, slope / nl, s / nl, k / seg, 1);
    }
    for (let k = 0; k < seg; k++) {
      const a = base + k * 2;
      this.i.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
    if (caps) {
      const t = this.vert(x, y + h, z, 0, 1, 0, 0.5, 0.5);
      const tb = this.n;
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        this.vert(x + Math.cos(a) * r2, y + h, z + Math.sin(a) * r2, 0, 1, 0);
      }
      for (let k = 0; k < seg; k++) this.i.push(t, tb + k + 1, tb + k);
      const bt = this.vert(x, y, z, 0, -1, 0, 0.5, 0.5);
      const bb = this.n;
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        this.vert(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0, -1, 0);
      }
      for (let k = 0; k < seg; k++) this.i.push(bt, bb + k, bb + k + 1);
    }
    return this;
  }

  /** Tubo entre dos puntos cualesquiera (postes, largueros, mástiles). */
  tube(p0, p1, r, seg = 8) {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dy, dz) || 1;
    const ax = dx / len, ay = dy / len, az = dz / len;
    // Base ortonormal perpendicular al eje
    let ux = Math.abs(ay) < 0.9 ? 0 : 1, uy = Math.abs(ay) < 0.9 ? 1 : 0, uz = 0;
    let bx = ay * uz - az * uy, by = az * ux - ax * uz, bz = ax * uy - ay * ux;
    let l = Math.hypot(bx, by, bz) || 1;
    bx /= l; by /= l; bz /= l;
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    const base = this.n;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const nx = bx * c + cx * s, ny = by * c + cy * s, nz = bz * c + cz * s;
      this.vert(p0[0] + nx * r, p0[1] + ny * r, p0[2] + nz * r, nx, ny, nz, k / seg, 0);
      this.vert(p1[0] + nx * r, p1[1] + ny * r, p1[2] + nz * r, nx, ny, nz, k / seg, 1);
    }
    for (let k = 0; k < seg; k++) {
      const a = base + k * 2;
      this.i.push(a, a + 3, a + 1, a, a + 2, a + 3);
    }
    return this;
  }

  sphere(cx, cy, cz, rx, ry, rz, seg = 12, rings = 8) {
    const base = this.n;
    for (let j = 0; j <= rings; j++) {
      const t = (j / rings) * Math.PI;
      const st = Math.sin(t), ct = Math.cos(t);
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        const nx = Math.cos(a) * st, ny = ct, nz = Math.sin(a) * st;
        this.vert(cx + nx * rx, cy + ny * ry, cz + nz * rz, nx, ny, nz, k / seg, 1 - j / rings);
      }
    }
    const w = seg + 1;
    for (let j = 0; j < rings; j++) {
      for (let k = 0; k < seg; k++) {
        const a = base + j * w + k;
        this.i.push(a, a + 1, a + w + 1, a, a + w + 1, a + w);
      }
    }
    return this;
  }

  data() {
    return { vertices: new Float32Array(this.v), indices: new Uint32Array(this.i) };
  }

  build(renderer) {
    return renderer.geometry(this.data());
  }
}

// ---------------------------------------------------------------------------
// Primitivas unitarias para instanciar
// ---------------------------------------------------------------------------

export function unitBox() {
  return new MeshBuilder().box(0, 0, 0, 1, 1, 1).data();
}

export function unitSphere(seg = 14, rings = 10) {
  return new MeshBuilder().sphere(0, 0, 0, 1, 1, 1, seg, rings).data();
}

/** Extremidad genérica (usada como respaldo/cuello). */
export function unitLimb(seg = 10, taper = 0.8) {
  const b = new MeshBuilder();
  b.cylinder(0, -1, 0, taper, 1, seg, 1, true);
  return b.data();
}

/**
 * Construye una malla orgánica por anillos apilados.
 * rings: [[y, rx, rz, zOff, shade, zScaleFn?], ...] ordenados en Y.
 * Calcula normales suaves reales siguiendo la pendiente vertical.
 */
function loftProfile(rings, seg = 14, capTop = true, capBot = true) {
  const b = new MeshBuilder();
  const base = b.n;
  const ascending = rings[rings.length - 1][0] >= rings[0][0];
  for (let j = 0; j < rings.length; j++) {
    const [y, rx, rz, zOff = 0, sh = 1, mod = null] = rings[j];
    const [y0, r0] = rings[Math.max(0, j - 1)];
    const [y1, r1] = rings[Math.min(rings.length - 1, j + 1)];
    const dy = y1 - y0 || (ascending ? 0.1 : -0.1);
    const dr = (r1 - r0) * (ascending ? -1 : 1);
    const nyBase = dr / dy;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const m = mod ? mod(ca, sa, a) : 1;
      const px = ca * rx * m;
      const pz = sa * rz * m + zOff;
      const nl = Math.hypot(ca, nyBase * 0.45, sa) || 1;
      b.color(sh, sh, sh, 1);
      b.vert(px, y, pz, ca / nl, (nyBase * 0.45) / nl, sa / nl, k / seg, Math.abs(y));
    }
  }
  const w = seg + 1;
  for (let j = 0; j < rings.length - 1; j++) {
    for (let k = 0; k < seg; k++) {
      const a = base + j * w + k;
      const b0 = a + 1, c = a + w + 1, d = a + w;
      if (ascending) b.i.push(a, d, c, a, c, b0);
      else b.i.push(a, b0, c, a, c, d);
    }
  }
  const cap = (j, ny) => {
    const [y, rx, rz, zOff = 0, sh = 1] = rings[j];
    b.color(sh, sh, sh, 1);
    const center = b.vert(0, y, zOff, 0, ny, 0, 0.5, 0.5);
    const start = b.n;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      b.vert(Math.cos(a) * rx, y, Math.sin(a) * rz + zOff, 0, ny, 0, 0.5, 0.5);
    }
    for (let k = 0; k < seg; k++) {
      if (ny > 0) b.i.push(center, start + k + 1, start + k);
      else b.i.push(center, start + k, start + k + 1);
    }
  };
  if (capTop) cap(ascending ? rings.length - 1 : 0, 1);
  if (capBot) cap(ascending ? 0 : rings.length - 1, -1);
  return b.data();
}

/**
 * Torso anatómico de camiseta deportiva (y=0 cintura a y=1 cuello).
 * u=0 costado izq, u=0.25 espalda, u=0.5 costado der, u=0.75 pecho.
 */
export function unitTorso(seg = 26) {
  const b = new MeshBuilder();
  const rings = [
    [0.0, 0.77, 0.81, 0.0, 0.91],
    [0.14, 0.74, 0.78, 0.01, 0.95],
    [0.34, 0.82, 0.86, 0.02, 0.99],
    [0.58, 0.99, 0.96, 0.04, 1.0],
    [0.78, 1.08, 0.89, 0.025, 1.0],
    [0.88, 0.98, 0.78, 0.005, 0.98],
    [0.95, 0.68, 0.62, -0.01, 0.95],
    [1.0, 0.45, 0.43, -0.01, 0.90],
  ];
  const base = b.n;
  for (let j = 0; j < rings.length; j++) {
    const [y, rx, rz, zOff, sh] = rings[j];
    const isChest = y > 0.42 && y < 0.89;
    const isWaist = y > 0.08 && y < 0.4;
    b.color(sh, sh, sh, 1);
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      // Relieve anatómico de pectorales, trapecio, dorsales y cintura atlética
      const pec = isChest ? 1 + 0.042 * Math.pow(Math.abs(ca), 1.35) - (sa < -0.45 ? 0.032 * Math.cos(ca * 2) : 0) : 1;
      const crease = isWaist ? 1 - 0.015 * Math.sin(a * 4) : 1;
      const x = ca * rx * pec * crease, z = -sa * rz * pec * crease + zOff;
      b.vert(x, y, z, ca, 0.08, -sa, k / seg, y);
    }
  }
  const w = seg + 1;
  for (let j = 0; j < rings.length - 1; j++) {
    for (let k = 0; k < seg; k++) {
      const a = base + j * w + k;
      b.i.push(a, a + 1, a + w + 1, a, a + w + 1, a + w);
    }
  }
  b.color(0.72, 0.72, 0.74, 1);
  const top = b.vert(0, 1.02, 0, 0, 1, 0, 0.02, 0.99);
  const tb = base + (rings.length - 1) * w;
  for (let k = 0; k < seg; k++) b.i.push(top, tb + k + 1, tb + k);
  return b.data();
}

/** Pelvis / cintura del pantalón corto con cinturilla sutil. */
export function unitPelvis() {
  return loftProfile([
    [-0.85, 0.76, 0.72, 0, 0.88],
    [-0.35, 0.98, 0.96, 0.01, 0.96],
    [0.25, 1.02, 0.98, 0.02, 1.0],
    [0.72, 0.95, 0.93, 0.01, 0.9],
    [0.95, 0.84, 0.84, 0, 0.82],
  ], 14, true, true);
}

/** Pernera del pantalón corto (y=0 a y=-1) con dobladillo inferior. */
export function unitShorts() {
  return loftProfile([
    [0, 1.02, 1.02, 0, 0.94],
    [-0.35, 1.06, 1.06, 0.02, 1.0],
    [-0.78, 1.04, 1.04, 0.02, 0.98],
    [-0.95, 1.08, 1.08, 0.02, 0.9],
    [-1.0, 0.9, 0.9, 0, 0.8],
  ], 12, true, true);
}

/** Muslo anatómico con relieve de cuádriceps (y=0 a y=-1). */
export function unitThigh() {
  return loftProfile([
    [0, 1.02, 1.02, 0, 0.92],
    [-0.28, 1.14, 1.2, 0.06, 1.0],
    [-0.64, 0.94, 0.99, 0.04, 0.98],
    [-1.0, 0.77, 0.81, 0, 0.92],
  ], 12, true, true);
}

/** Gemelo y media deportiva con doblez superior, relieve de espinillera y tobillo estilizado. */
export function unitCalf() {
  return loftProfile([
    [0, 0.96, 0.96, 0, 0.84],
    [-0.07, 1.05, 1.05, 0, 1.0],
    [-0.27, 1.08, 1.25, -0.13, 1.0, (_ca, sa) => (sa > 0.35 ? 1.05 : 1.0)],
    [-0.56, 0.84, 0.96, -0.05, 0.97, (_ca, sa) => (sa > 0.35 ? 1.06 : 1.0)],
    [-0.84, 0.62, 0.69, 0, 0.94],
    [-1.0, 0.60, 0.66, 0, 0.88],
  ], 14, true, true);
}

/** Brazo superior con deltoides y bíceps (y=0 a y=-1). */
export function unitUpperArm() {
  return loftProfile([
    [0, 1.02, 1.02, 0, 0.95],
    [-0.22, 1.16, 1.14, 0, 1.0],
    [-0.52, 0.98, 1.02, 0.03, 0.99],
    [-0.85, 0.82, 0.84, 0, 0.95],
    [-1.0, 0.76, 0.78, 0, 0.92],
  ], 10, true, true);
}

/** Antebrazo con musculatura superior y muñeca ovalada (y=0 a y=-1). */
export function unitForearm() {
  return loftProfile([
    [0, 0.92, 0.92, 0, 0.94],
    [-0.24, 1.05, 1.02, 0.02, 1.0],
    [-0.62, 0.8, 0.78, 0, 0.97],
    [-1.0, 0.62, 0.54, 0, 0.92],
  ], 10, true, true);
}

/** Mano o guante de portero anatómico (muñeca, palma, pulgar y dedos articulados). */
export function unitHand(glove = false) {
  const b = new MeshBuilder();
  if (glove) {
    b.color(0.16, 0.18, 0.22, 0);
    b.cylinder(0, -0.14, 0, 0.96, 0.36, 10, 0.98, true);
    b.color(1, 1, 1, 1);
    b.sphere(0, -0.52, 0.04, 0.98, 0.62, 0.58, 10, 6);
    b.sphere(0, -0.92, 0.08, 0.92, 0.44, 0.44, 8, 5);
    b.sphere(0.62, -0.46, 0.38, 0.34, 0.36, 0.30, 6, 5);
  } else {
    // Palma anatómica
    b.color(0.97, 0.97, 0.97, 1);
    b.sphere(0, -0.34, 0.02, 0.84, 0.42, 0.36, 10, 6);
    // 5 dedos esculpidos y separados (pulgar, índice, medio, anular, meñique)
    b.color(0.95, 0.95, 0.95, 1);
    // Pulgar
    b.sphere(0.66, -0.30, 0.22, 0.21, 0.30, 0.20, 6, 5);
    b.sphere(0.76, -0.52, 0.30, 0.17, 0.24, 0.17, 6, 4);
    // Índice
    b.sphere(0.46, -0.78, 0.06, 0.16, 0.30, 0.16, 6, 4);
    b.sphere(0.48, -1.04, 0.10, 0.14, 0.22, 0.14, 6, 4);
    // Medio
    b.sphere(0.16, -0.82, 0.07, 0.17, 0.34, 0.17, 6, 4);
    b.sphere(0.16, -1.12, 0.11, 0.14, 0.24, 0.14, 6, 4);
    // Anular
    b.sphere(-0.16, -0.79, 0.06, 0.16, 0.31, 0.16, 6, 4);
    b.sphere(-0.17, -1.06, 0.10, 0.13, 0.22, 0.13, 6, 4);
    // Meñique
    b.sphere(-0.46, -0.72, 0.04, 0.14, 0.24, 0.14, 6, 4);
    b.sphere(-0.48, -0.94, 0.08, 0.12, 0.18, 0.12, 6, 4);
  }
  return b.data();
}

/** Bota de fútbol moderna aerodinámica con refuerzo de talón, collarín, franjas y tacos. */
export function unitBoot() {
  const b = new MeshBuilder();
  // Empeine, talón y puntera perfilada (teñidos con look.boots)
  b.color(1, 1, 1, 1);
  b.sphere(0, 0.16, -0.35, 0.84, 0.92, 0.52, 12, 6); // contrafuerte del talón
  b.sphere(0, 0.04, 0.14, 0.86, 0.66, 0.68, 12, 6);  // empeine ceñido
  b.sphere(0, -0.1, 0.56, 0.72, 0.4, 0.44, 12, 6);   // puntera baja de golpeo
  // Collarín elástico, cordones y franja lateral
  b.color(0.95, 0.96, 0.98, 0);
  b.cylinder(0, 0.32, -0.22, 0.62, 0.22, 10, 0.58, false);
  b.box(0, 0.34, 0.16, 0.32, 0.1, 0.42);
  b.box(0.84, 0.08, -0.02, 0.07, 0.13, 0.48);
  b.box(-0.84, 0.08, -0.02, 0.07, 0.13, 0.48);
  // Suela cromada oscura y tacos perfilados (a = 0)
  b.color(0.08, 0.09, 0.12, 0);
  b.box(0, -0.44, 0.12, 1.42, 0.16, 1.82);
  for (const sx of [-0.48, 0.48]) {
    for (const sz of [-0.52, -0.1, 0.44, 0.78]) {
      b.cylinder(sx, -0.72, sz, 0.13, 0.24, 6, 0.17, true);
    }
  }
  return b.data();
}

/** Zapato de baby fútbol / futsal: silueta baja indoor, puntera reforzada de gamuza y suela plana de goma caramelo sin tacos. */
export function unitFutsalBoot() {
  const b = new MeshBuilder();
  // Capellada indoor perfilada (teñida con look.boots)
  b.color(1, 1, 1, 1);
  b.sphere(0, 0.14, -0.34, 0.88, 0.82, 0.56, 12, 6); // talón acolchado
  b.sphere(0, 0.04, 0.12, 0.92, 0.64, 0.74, 12, 6);  // empeine ancho de toque
  b.sphere(0, -0.06, 0.58, 0.82, 0.44, 0.52, 12, 6); // puntera redondeada tipo futsal
  // Puntera de gamuza reforzada y collarín bajo (contraste a=0)
  b.color(0.92, 0.90, 0.86, 0);
  b.box(0, -0.12, 0.76, 1.32, 0.30, 0.52);
  b.cylinder(0, 0.28, -0.24, 0.66, 0.16, 10, 0.62, false);
  // Lengüeta y bandas laterales clásicas de zapatilla de baby fútbol
  b.color(0.98, 0.98, 0.99, 0);
  b.box(0, 0.30, 0.18, 0.40, 0.10, 0.48);
  b.box(0.88, 0.04, -0.02, 0.08, 0.16, 0.62);
  b.box(-0.88, 0.04, -0.02, 0.08, 0.16, 0.62);
  // Entresuela blanca fina
  b.color(0.96, 0.96, 0.97, 0);
  b.box(0, -0.30, 0.12, 1.56, 0.14, 1.94);
  // Suela plana gruesa de goma caramelo (gum sole característica del baby fútbol, sin tacos)
  b.color(0.79, 0.52, 0.20, 0);
  b.box(0, -0.50, 0.14, 1.62, 0.28, 2.02);
  b.box(0, -0.44, 1.08, 1.46, 0.20, 0.24);
  // Piso de goma ligeramente más oscuro para agarre en parquet
  b.color(0.64, 0.39, 0.13, 0);
  b.box(0, -0.66, 0.14, 1.60, 0.07, 1.98);
  return b.data();
}

/** Cabeza humana anatómica con mandíbula definida, pómulos, orejas, nariz, cejas, ojos y labios. */
export function unitHead() {
  const b = new MeshBuilder();
  const rings = [
    [-0.98, 0.38, 0.44, 0.15, 0.84],
    [-0.76, 0.64, 0.76, 0.13, 0.90],
    [-0.44, 0.85, 0.92, 0.08, 0.97],
    [-0.1, 0.96, 0.98, 0.03, 1.0],
    [0.24, 0.95, 1.0, -0.02, 1.0],
    [0.58, 0.86, 0.94, -0.06, 0.98],
    [0.86, 0.6, 0.7, -0.08, 0.94],
    [1.0, 0.24, 0.3, -0.06, 0.90],
  ];
  const base = b.n, seg = 18;
  for (let j = 0; j < rings.length; j++) {
    const [y, rx, rz, zOff, sh] = rings[j];
    const [y0, r0] = rings[Math.max(0, j - 1)];
    const [y1, r1] = rings[Math.min(rings.length - 1, j + 1)];
    const ny = -(r1 - r0) / (y1 - y0 || 0.1);
    b.color(sh, sh, sh, 1);
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      // Mandíbula más perfilada abajo y ligero relieve en pómulos (+Z)
      const jaw = y < -0.2 ? (sa > 0.28 ? 1 - 0.1 * sa : 1) : (y < 0.15 && Math.abs(ca) > 0.55 && sa > 0.1 ? 1.03 : 1);
      const x = ca * rx * jaw, z = sa * rz + zOff;
      const nl = Math.hypot(ca, ny * 0.4, sa) || 1;
      b.vert(x, y, z, ca / nl, (ny * 0.4) / nl, sa / nl, k / seg, y * 0.5 + 0.5);
    }
  }
  const w = seg + 1;
  for (let j = 0; j < rings.length - 1; j++) {
    for (let k = 0; k < seg; k++) {
      const a = base + j * w + k;
      b.i.push(a, a + w, a + w + 1, a, a + w + 1, a + 1);
    }
  }
  // Orejas anatómicas
  b.color(0.94, 0.9, 0.9, 1);
  b.sphere(-0.96, -0.06, -0.05, 0.15, 0.24, 0.13, 6, 5);
  b.sphere(0.96, -0.06, -0.05, 0.15, 0.24, 0.13, 6, 5);
  // Tabique nasal y punta de la nariz
  b.color(0.97, 0.94, 0.94, 1);
  b.sphere(0, -0.02, 0.96, 0.11, 0.16, 0.13, 6, 4);
  b.sphere(0, -0.18, 0.99, 0.15, 0.16, 0.17, 8, 5);
  // Cuencas oculares sutiles + esclerótica + iris + cejas arqueadas
  for (const s of [-1, 1]) {
    b.color(0.84, 0.8, 0.8, 1);
    b.sphere(s * 0.34, 0.06, 0.87, 0.17, 0.115, 0.1, 6, 4);
    b.color(0.97, 0.97, 0.98, 0);
    b.sphere(s * 0.34, 0.06, 0.925, 0.112, 0.072, 0.068, 6, 4);
    b.color(0.12, 0.10, 0.08, 0);
    b.sphere(s * 0.34, 0.06, 0.97, 0.058, 0.06, 0.042, 6, 4);
    b.color(0.14, 0.10, 0.08, 0);
    b.box(s * 0.34, 0.21, 0.945, 0.25, 0.048, 0.075);
  }
  // Boca natural discreta con ligero sombreado de barbilla
  b.color(0.68, 0.44, 0.41, 0.55);
  b.box(0, -0.52, 0.895, 0.27, 0.05, 0.075);
  return b.data();
}

/**
 * Peinados 3D variados con degradado en sienes/nuca ajustados a unitHead:
 * 0 = degradado moderno con tupé, 1 = rapado ceñido, 2 = rizado/afro, 3 = media melena con cinta.
 */
export function unitHair(style = 0) {
  const b = new MeshBuilder();
  if (style === 1) {
    // Rapado ceñido con degradado suave en los costados
    b.color(1, 1, 1, 1);
    b.sphere(0, 0.34, -0.1, 0.98, 0.72, 0.96, 14, 7);
    b.color(0.82, 0.82, 0.84, 1);
    b.sphere(0, 0.18, -0.34, 0.94, 0.62, 0.78, 12, 5);
  } else if (style === 2) {
    // Rizado / afro con volumen esculpido y patillas definidas
    b.color(1, 1, 1, 1);
    b.sphere(0, 0.44, -0.08, 1.12, 0.82, 1.08, 14, 7);
    b.sphere(0, 0.68, 0.18, 0.95, 0.58, 0.86, 10, 6);
    b.sphere(-0.56, 0.52, -0.12, 0.64, 0.62, 0.78, 8, 5);
    b.sphere(0.56, 0.52, -0.12, 0.64, 0.62, 0.78, 8, 5);
    b.color(0.86, 0.86, 0.88, 1);
    b.sphere(0, 0.2, -0.44, 0.94, 0.64, 0.74, 10, 5);
  } else if (style === 3) {
    // Media melena hacia atrás con moño deportivo y cinta
    b.color(1, 1, 1, 1);
    b.sphere(0, 0.42, -0.18, 1.04, 0.74, 1.02, 14, 7);
    b.sphere(0, 0.1, -0.64, 0.84, 0.54, 0.6, 10, 6);
    b.sphere(0, -0.22, -0.94, 0.46, 0.38, 0.36, 8, 5);
    b.color(0.95, 0.95, 0.97, 0);
    b.cylinder(0, 0.34, -0.02, 1.03, 0.13, 16, 1.02, false);
  } else {
    // Degradado deportivo moderno con volumen arriba y nuca perfilada
    b.color(1, 1, 1, 1);
    b.sphere(0, 0.46, -0.08, 1.01, 0.7, 0.97, 14, 7);
    b.sphere(0, 0.7, 0.28, 0.78, 0.46, 0.74, 10, 6);
    b.color(0.8, 0.8, 0.82, 1);
    b.sphere(0, 0.16, -0.4, 0.93, 0.54, 0.7, 10, 5);
  }
  return b.data();
}

/** Espectador: torso con hombros, brazo sugerido y cabeza con color propio. */
export function crowdPerson() {
  const b = new MeshBuilder();
  b.color(1, 1, 1, 1);
  b.box(0, 0.3, 0, 0.44, 0.58, 0.25, 'b');
  b.box(-0.26, 0.34, 0, 0.09, 0.42, 0.14, 'b');
  b.box(0.26, 0.34, 0, 0.09, 0.42, 0.14, 'b');
  b.color(0.86, 0.68, 0.55, 0);
  b.box(0, 0.72, 0.01, 0.18, 0.21, 0.18, 'b');
  b.color(0.14, 0.13, 0.15, 0);
  b.box(0, 0.85, -0.01, 0.19, 0.08, 0.19, 'b');
  return b.data();
}

/** Gota o copo pequeño para lotes instanciados de clima. */
export function unitStreak(rain = true) {
  const b = new MeshBuilder();
  b.color(1, 1, 1, 1);
  if (rain) b.tube([0, 0.45, 0], [-0.07, -0.45, 0.03], 0.015, 4);
  else b.sphere(0, 0, 0, 0.052, 0.052, 0.052, 5, 4);
  return b.data();
}

/** Plano horizontal 1x1 centrado (calcomanías sobre el césped). */
export function groundQuad() {
  const b = new MeshBuilder();
  b.quad([-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 0, 1, 1]);
  return b.data();
}

/** Plano vertical 1x1 centrado (carteles orientados a cámara). */
export function billboardQuad() {
  const b = new MeshBuilder();
  b.quad([-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0], [0, 0, 1, 1]);
  return b.data();
}
