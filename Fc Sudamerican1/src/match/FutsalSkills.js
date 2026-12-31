// Catálogo de 40 regates de fútbol sala con biomecánica, trayectoria del balón,
// nivel de habilidad y selector contextual por dirección y modificador.

export const FUTSAL_CATEGORIES = [
  { id: 'suela', name: 'PISA Y ARRASTRE (SUELA)', how: 'Stick Der. / Z (atrás o lateral)' },
  { id: 'elastico', name: 'ELÁSTICOS Y LATIGAZOS', how: 'L1/LB (o Q) + Stick Der. / Z' },
  { id: 'giro', name: 'GIROS DE PÍVOT Y RULETAS', how: 'R1/RB (o Sprint) + Stick Der. atrás' },
  { id: 'croqueta', name: 'CROQUETAS Y CAMBIOS DE RITMO', how: 'Stick Der. / Z (lateral o diagonal)' },
  { id: 'bicicleta', name: 'BICICLETAS Y TIJERAS', how: 'R1/RB (o Sprint) + Stick Der. adelante' },
  { id: 'cano', name: 'CAÑOS Y TÚNELES (PANNAS)', how: 'L1/LB (o Q) + Stick Der. ante rival cercano' },
  { id: 'aereo', name: 'AÉREOS, LAMBRETTAS Y SOMBREROS', how: 'L2/LT (o C) + Stick Der. adelante' },
  { id: 'fantasia', name: 'FANTASÍA SALA (FALCÃO / RICARDINHO)', how: 'L2/LT (o C) + Stick Der. atrás o lateral' },
  { id: 'acrobatico', name: 'ACROBÁTICOS Y RELÁMPAGO', how: 'Sprint + Q + Z / Stick Der. en carrera' },
];

export const FUTSAL_SKILLS = [
  // 1. PISA Y ARRASTRE (SUELA) - 5 regates
  {
    id: 'pisa_arrastre', name: 'Pisa y Arrastre', cat: 'suela', stars: 2,
    aux: 7, sub: 1, dur: 0.46, burst: 4.3, turnBias: 0.65, aerial: false, panna: false, stunR: 2.0, stunT: 0.32,
    desc: 'Pisa el balón con la suela y lo desliza al costado para abrir ángulo.',
  },
  {
    id: 'suela_cruzada', name: 'Suela Cruzada', cat: 'suela', stars: 2,
    aux: 7, sub: 2, dur: 0.44, burst: 4.5, turnBias: 0.78, aerial: false, panna: false, stunR: 2.1, stunT: 0.34,
    desc: 'Rueda el balón por delante cambiando rápidamente de pierna de control.',
  },
  {
    id: 'freno_en_v', name: 'Freno en V (Pull-Back V)', cat: 'suela', stars: 3,
    aux: 7, sub: 3, dur: 0.50, burst: 4.7, turnBias: 1.05, aerial: false, panna: false, stunR: 2.3, stunT: 0.38,
    desc: 'Pisa hacia atrás en seco y empuja en diagonal dibujando una V.',
  },
  {
    id: 'arrastre_doble', name: 'Arrastre Doble de Suela', cat: 'suela', stars: 3,
    aux: 7, sub: 4, dur: 0.52, burst: 4.4, turnBias: 0.55, aerial: false, panna: false, stunR: 2.25, stunT: 0.38,
    desc: 'Doble toque lateral de planta izquierda y derecha para sentar al cierre.',
  },
  {
    id: 'pisa_escondida', name: 'Pisa Escondida', cat: 'suela', stars: 3,
    aux: 7, sub: 5, dur: 0.48, burst: 4.6, turnBias: 0.92, aerial: false, panna: false, stunR: 2.2, stunT: 0.36,
    desc: 'Esconde el balón bajo la planta junto a la línea y sale hacia dentro.',
  },

  // 2. ELÁSTICOS Y LATIGAZOS - 5 regates
  {
    id: 'elastico_clasico_sala', name: 'Elástico Corto de Sala', cat: 'elastico', stars: 4,
    aux: 3, sub: 1, dur: 0.52, burst: 4.9, turnBias: 0.72, aerial: false, panna: false, stunR: 2.35, stunT: 0.40,
    desc: 'Toque veloz con el exterior y latigazo seco con el interior en una baldosa.',
  },
  {
    id: 'elastico_inverso', name: 'Elástico Inverso', cat: 'elastico', stars: 4,
    aux: 3, sub: 2, dur: 0.52, burst: 5.0, turnBias: -0.76, aerial: false, panna: false, stunR: 2.4, stunT: 0.42,
    desc: 'Engaño hacia dentro con el interior y salida explosiva por fuera.',
  },
  {
    id: 'cola_de_vaca', name: 'Cola de Vaca', cat: 'elastico', stars: 5,
    aux: 3, sub: 3, dur: 0.58, burst: 5.2, turnBias: 1.15, aerial: false, panna: false, stunR: 2.55, stunT: 0.46,
    desc: 'Giro amplio de cadera arrastrando el balón con el empeine exterior.',
  },
  {
    id: 'hocus_pocus', name: 'Hocus Pocus', cat: 'elastico', stars: 5,
    aux: 3, sub: 4, dur: 0.56, burst: 4.8, turnBias: 0.85, aerial: false, panna: true, stunR: 2.45, stunT: 0.44,
    desc: 'Cruce por detrás de la pierna de apoyo seguido de latigazo elástico.',
  },
  {
    id: 'doble_elastico', name: 'Doble Elástico', cat: 'elastico', stars: 5,
    aux: 3, sub: 5, dur: 0.58, burst: 4.9, turnBias: 0.62, aerial: false, panna: false, stunR: 2.5, stunT: 0.44,
    desc: 'Doble cambio de dirección exterior-interior-exterior con un solo pie.',
  },

  // 3. GIROS DE PÍVOT Y RULETAS - 5 regates
  {
    id: 'giro_de_pivot', name: 'Giro de Pívot', cat: 'giro', stars: 3,
    aux: 4, sub: 1, dur: 0.54, burst: 4.6, turnBias: Math.PI * 0.85, aerial: false, panna: false, stunR: 2.25, stunT: 0.38,
    desc: 'Recibe de espaldas, pisa con la suela y gira protegiendo con el brazo.',
  },
  {
    id: 'ruleta_marsellesa_sala', name: 'Ruleta Corta de Sala', cat: 'giro', stars: 3,
    aux: 4, sub: 2, dur: 0.58, burst: 4.7, turnBias: 0.25, aerial: false, panna: false, stunR: 2.3, stunT: 0.40,
    desc: 'Giro de 360° en un metro cuadrado encadenando dos pisadas.',
  },
  {
    id: 'giro_cruyff_sala', name: 'Recorte Cruyff de Sala', cat: 'giro', stars: 3,
    aux: 4, sub: 3, dur: 0.50, burst: 4.8, turnBias: Math.PI * 0.78, aerial: false, panna: false, stunR: 2.4, stunT: 0.42,
    desc: 'Amaga disparo potente y saca el balón por detrás del pie de apoyo.',
  },
  {
    id: 'media_ruleta_espaldas', name: 'Media Ruleta de Espaldas', cat: 'giro', stars: 4,
    aux: 4, sub: 4, dur: 0.52, burst: 4.7, turnBias: Math.PI * 0.65, aerial: false, panna: false, stunR: 2.35, stunT: 0.40,
    desc: 'Pisada atrás y giro cerrado de 180° dejando atrás la presión alta.',
  },
  {
    id: 'giro_mcgeady', name: 'Giro McGeady Sala', cat: 'giro', stars: 5,
    aux: 4, sub: 5, dur: 0.56, burst: 5.0, turnBias: 1.48, aerial: false, panna: false, stunR: 2.5, stunT: 0.44,
    desc: 'Toque lateral de talón y rotación rápida de 270° a la banda contraria.',
  },

  // 4. CROQUETAS Y CAMBIOS DE RITMO - 5 regates
  {
    id: 'croqueta_doble_sala', name: 'Doble Croqueta', cat: 'croqueta', stars: 3,
    aux: 5, sub: 1, dur: 0.48, burst: 4.8, turnBias: 0.76, aerial: false, panna: false, stunR: 2.25, stunT: 0.36,
    desc: 'Dos toques seguidos de interior a interior sorteando piernas rivales.',
  },
  {
    id: 'croqueta_de_suela', name: 'Croqueta de Suela', cat: 'croqueta', stars: 4,
    aux: 5, sub: 2, dur: 0.48, burst: 4.7, turnBias: 0.88, aerial: false, panna: false, stunR: 2.3, stunT: 0.38,
    desc: 'Pase lateral interno frenado al instante con la planta del otro pie.',
  },
  {
    id: 'toque_interior_salida', name: 'Interior y Salida Explosiva', cat: 'croqueta', stars: 2,
    aux: 5, sub: 3, dur: 0.44, burst: 5.1, turnBias: 0.58, aerial: false, panna: false, stunR: 2.15, stunT: 0.34,
    desc: 'Finta de cuerpo sin balón y toque seco vertical para ganar la espalda.',
  },
  {
    id: 'serpiente_sala', name: 'La Serpiente (Snake)', cat: 'croqueta', stars: 4,
    aux: 5, sub: 4, dur: 0.52, burst: 4.8, turnBias: 0.48, aerial: false, panna: false, stunR: 2.35, stunT: 0.40,
    desc: 'Zig-zag continuo interior-exterior pegado al empeine en espacio reducido.',
  },
  {
    id: 'finta_de_cuerpo_suela', name: 'Finta de Cuerpo + Suela', cat: 'croqueta', stars: 3,
    aux: 5, sub: 5, dur: 0.46, burst: 4.9, turnBias: 0.84, aerial: false, panna: false, stunR: 2.25, stunT: 0.38,
    desc: 'Inclinación agresiva de hombro a un lado y arrastre limpio al opuesto.',
  },

  // 5. BICICLETAS Y TIJERAS - 5 regates
  {
    id: 'bicicleta_triple', name: 'Triple Bicicleta Rápida', cat: 'bicicleta', stars: 3,
    aux: 2, sub: 1, dur: 0.54, burst: 5.0, turnBias: 0.35, aerial: false, panna: false, stunR: 2.25, stunT: 0.36,
    desc: 'Tres pasadas eléctricas sobre el balón antes de desbordar por fuera.',
  },
  {
    id: 'bicicleta_inversa', name: 'Bicicleta Inversa', cat: 'bicicleta', stars: 3,
    aux: 2, sub: 2, dur: 0.50, burst: 4.9, turnBias: -0.45, aerial: false, panna: false, stunR: 2.2, stunT: 0.36,
    desc: 'Paso circular de fuera hacia dentro descolocando al marcador de ala.',
  },
  {
    id: 'tijera_corta', name: 'Tijera Corta', cat: 'bicicleta', stars: 4,
    aux: 2, sub: 3, dur: 0.50, burst: 5.1, turnBias: 0.62, aerial: false, panna: false, stunR: 2.3, stunT: 0.38,
    desc: 'Pequeño salto en tijera sobre el balón y aceleración instantánea.',
  },
  {
    id: 'amago_elastico_tijera', name: 'Bicicleta + Elástico', cat: 'bicicleta', stars: 5,
    aux: 2, sub: 4, dur: 0.56, burst: 5.2, turnBias: 0.72, aerial: false, panna: false, stunR: 2.45, stunT: 0.44,
    desc: 'Engaño inicial de bicicleta enlazado con latigazo interior.',
  },
  {
    id: 'finta_de_tiro_suela', name: 'Amago de Puntera + Pisa', cat: 'bicicleta', stars: 3,
    aux: 2, sub: 5, dur: 0.48, burst: 4.6, turnBias: 0.88, aerial: false, panna: false, stunR: 2.4, stunT: 0.42,
    desc: 'Armado rápido de punterazo frenado en seco con la planta del pie.',
  },

  // 6. CAÑOS Y TÚNELES (PANNAS) - 5 regates
  {
    id: 'cano_pisado', name: 'Caño Pisado (Panna)', cat: 'cano', stars: 4,
    aux: 1, sub: 1, dur: 0.46, burst: 5.1, turnBias: 0.08, aerial: false, panna: true, stunR: 2.35, stunT: 0.44,
    desc: 'Pisa para provocar que el cierre abra el compás y empuja entre piernas.',
  },
  {
    id: 'cano_de_espuela', name: 'Caño de Espuela', cat: 'cano', stars: 5,
    aux: 1, sub: 2, dur: 0.50, burst: 5.0, turnBias: 0.25, aerial: false, panna: true, stunR: 2.45, stunT: 0.46,
    desc: 'Toque sutil de tacón por detrás colando el balón al defensor encimado.',
  },
  {
    id: 'cano_con_arrastre', name: 'Caño con Arrastre (Akka)', cat: 'cano', stars: 5,
    aux: 1, sub: 3, dur: 0.52, burst: 5.2, turnBias: 0.14, aerial: false, panna: true, stunR: 2.5, stunT: 0.46,
    desc: 'Enganche rápido lateral y toque raso directo al túnel rival.',
  },
  {
    id: 'cano_aereo', name: 'Caño Aéreo Picado', cat: 'cano', stars: 4,
    aux: 1, sub: 4, dur: 0.50, burst: 4.9, turnBias: 0.12, aerial: true, panna: true, stunR: 2.4, stunT: 0.44,
    desc: 'Cucharita baja entre las rodillas cuando el defensa intenta tapar.',
  },
  {
    id: 'cano_de_rabona', name: 'Caño de Rabona', cat: 'cano', stars: 5,
    aux: 1, sub: 5, dur: 0.54, burst: 5.1, turnBias: 0.18, aerial: false, panna: true, stunR: 2.5, stunT: 0.48,
    desc: 'Cruce por detrás del pie de apoyo filtrando el balón por debajo.',
  },

  // 7. AÉREOS, LAMBRETTAS Y SOMBREROS - 5 regates
  {
    id: 'lambretta_falcao', name: 'Lambretta de Falcão', cat: 'aereo', stars: 5,
    aux: 6, sub: 1, dur: 0.62, burst: 5.2, turnBias: 0, aerial: true, panna: false, stunR: 2.55, stunT: 0.46,
    desc: 'Sujeta el balón entre tobillos y lo eleva en arco sobre el rival.',
  },
  {
    id: 'sombrero_de_suela', name: 'Sombrero de Suela', cat: 'aereo', stars: 4,
    aux: 6, sub: 2, dur: 0.56, burst: 4.9, turnBias: 0.15, aerial: true, panna: false, stunR: 2.4, stunT: 0.42,
    desc: 'Pisa atrás para levantar el bote y pica por encima de la entrada.',
  },
  {
    id: 'vaselina_cortita', name: 'Cucharita en Corto', cat: 'aereo', stars: 3,
    aux: 6, sub: 3, dur: 0.50, burst: 4.8, turnBias: 0.22, aerial: true, panna: false, stunR: 2.25, stunT: 0.38,
    desc: 'Toque de puntera por debajo para superar la barrida del cierre.',
  },
  {
    id: 'lanzamiento_pinza', name: 'Pinza y Vuelo', cat: 'aereo', stars: 4,
    aux: 6, sub: 4, dur: 0.56, burst: 5.0, turnBias: 0.1, aerial: true, panna: false, stunR: 2.35, stunT: 0.40,
    desc: 'Atrapa el balón con ambos empeines y salta elevándolo por encima.',
  },
  {
    id: 'sombrero_invertido', name: 'Sombrero Invertido', cat: 'aereo', stars: 5,
    aux: 6, sub: 5, dur: 0.60, burst: 4.9, turnBias: Math.PI * 0.85, aerial: true, panna: false, stunR: 2.5, stunT: 0.45,
    desc: 'De espaldas, pica el balón sobre su propia cabeza girando al instante.',
  },

  // 8. FANTASÍA SALA (FALCÃO / RICARDINHO) - 5 regates
  {
    id: 'espaldinha_control', name: 'Espaldinha Sala', cat: 'fantasia', stars: 5,
    aux: 6, sub: 6, dur: 0.54, burst: 5.0, turnBias: 0.45, aerial: true, panna: false, stunR: 2.45, stunT: 0.44,
    desc: 'Eleva y desvía con el hombro/espalda cambiando de ritmo ante la marca.',
  },
  {
    id: 'espuela_ricardinho', name: 'Espuela de Ricardinho', cat: 'fantasia', stars: 5,
    aux: 6, sub: 7, dur: 0.60, burst: 5.2, turnBias: 0.2, aerial: true, panna: false, stunR: 2.6, stunT: 0.48,
    desc: 'Pisa y lanza el balón por encima con golpeo elevado de tacón.',
  },
  {
    id: 'rabona_falsa', name: 'Rabona Falsa', cat: 'fantasia', stars: 4,
    aux: 3, sub: 6, dur: 0.54, burst: 4.9, turnBias: -0.82, aerial: false, panna: false, stunR: 2.4, stunT: 0.42,
    desc: 'Cruza la pierna amagando rabona y arrastra hacia el lado contrario.',
  },
  {
    id: 'bobo_d_alessandro', name: 'La Boba', cat: 'fantasia', stars: 4,
    aux: 7, sub: 6, dur: 0.52, burst: 5.1, turnBias: 0.16, aerial: false, panna: true, stunR: 2.45, stunT: 0.44,
    desc: 'Pisa atrás con la suela, deja pasar y arrastra adelante con el mismo pie.',
  },
  {
    id: 'finta_puntera_tacon', name: 'Puntera y Tacón (90°)', cat: 'fantasia', stars: 4,
    aux: 4, sub: 6, dur: 0.50, burst: 5.0, turnBias: 1.38, aerial: false, panna: false, stunR: 2.4, stunT: 0.42,
    desc: 'Amago frontal de puntera y recorte seco de tacón a 90 grados.',
  },

  // 9. ACROBÁTICOS Y RELÁMPAGO (genéricos de fantasía aérea) - 6 regates
  {
    id: 'giro_elevado', name: 'Giro Elevado', cat: 'acrobatico', stars: 5,
    aux: 6, sub: 8, dur: 0.60, burst: 5.5, turnBias: Math.PI * 0.55, aerial: true, panna: false, stunR: 2.9, stunT: 0.54, fx: 'comet',
    desc: 'Eleva el balón con giro completo en el aire dejando clavada la marca.',
  },
  {
    id: 'arco_relampago', name: 'Arco Relámpago', cat: 'acrobatico', stars: 5,
    aux: 6, sub: 9, dur: 0.62, burst: 5.8, turnBias: 0.14, aerial: true, panna: false, stunR: 3.1, stunT: 0.58, fx: 'comet',
    desc: 'Sombrero veloz de doble altura con salida explosiva al caer el balón.',
  },
  {
    id: 'doble_espejismo', name: 'Doble Espejismo', cat: 'acrobatico', stars: 5,
    aux: 2, sub: 6, dur: 0.56, burst: 5.7, turnBias: 0.78, aerial: false, panna: false, stunR: 3.0, stunT: 0.56, fx: 'roar',
    desc: 'Doble bicicleta hipnótica a gran velocidad que descoloca a dos rivales.',
  },
  {
    id: 'corte_meteoro', name: 'Corte Meteoro', cat: 'acrobatico', stars: 5,
    aux: 5, sub: 6, dur: 0.48, burst: 6.1, turnBias: 0.92, aerial: false, panna: false, stunR: 2.95, stunT: 0.52, fx: 'roar',
    desc: 'Cambio lateral ultrasónico dejando una estela dorada de aceleración.',
  },
  {
    id: 'salto_huracan', name: 'Salto de Huracán', cat: 'acrobatico', stars: 5,
    aux: 6, sub: 10, dur: 0.58, burst: 5.6, turnBias: 0.25, aerial: true, panna: false, stunR: 3.0, stunT: 0.55, fx: 'comet',
    desc: 'Salto acrobático girando sobre el balón para superar barridas rivales.',
  },
  {
    id: 'orbita_tacon', name: 'Órbita de Tacón', cat: 'acrobatico', stars: 5,
    aux: 4, sub: 7, dur: 0.54, burst: 5.5, turnBias: 1.22, aerial: false, panna: true, stunR: 2.85, stunT: 0.52, fx: 'comet',
    desc: 'Giro orbital de 270 grados con toque de tacón filtrando el túnel rival.',
  },
];

export const FUTSAL_SKILL_MAP = Object.fromEntries(FUTSAL_SKILLS.map((s) => [s.id, s]));

const BY_CAT = Object.fromEntries(
  FUTSAL_CATEGORIES.map((c) => [c.id, FUTSAL_SKILLS.filter((s) => s.cat === c.id)])
);

function pickFromCat(catId, cycle, maxStars = 5) {
  const pool = (BY_CAT[catId] || FUTSAL_SKILLS).filter((s) => s.stars <= maxStars);
  const list = pool.length ? pool : BY_CAT[catId];
  return list[Math.abs(cycle) % list.length];
}

/** Contrarrestos y lectura táctica por categoría de regate de Fútbol Sala. */
export const SKILL_CATEGORY_COUNTERS = {
  suela:      { beats: 'backing',   counterBy: 'close_press', stunMul: 1.06, pannaBonus: 0.02, readRate: 0.34 },
  croqueta:   { beats: 'committed', counterBy: 'patient',     stunMul: 1.12, pannaBonus: 0.04, readRate: 0.30 },
  elastico:   { beats: 'square',    counterBy: 'backing',     stunMul: 1.18, pannaBonus: 0.06, readRate: 0.28 },
  bicicleta:  { beats: 'backing',   counterBy: 'close_press', stunMul: 1.10, pannaBonus: 0.03, readRate: 0.40 },
  giro:       { beats: 'behind',    counterBy: 'wide',        stunMul: 1.14, pannaBonus: 0.02, readRate: 0.26 },
  cano:       { beats: 'committed', counterBy: 'closed_legs', stunMul: 1.24, pannaBonus: 0.22, readRate: 0.38 },
  aereo:      { beats: 'slide',     counterBy: 'standing',    stunMul: 1.08, pannaBonus: 0.04, readRate: 0.32 },
  fantasia:   { beats: 'square',    counterBy: 'physical',    stunMul: 1.16, pannaBonus: 0.08, readRate: 0.36 },
  acrobatico: { beats: 'committed', counterBy: 'physical',    stunMul: 1.22, pannaBonus: 0.06, readRate: 0.34 },
};

/** Registra si un defensor mordió o leyó una categoría de regate para que se adapte en el partido. */
export function recordDefenderFeintMemory(defender, cat, bit = true) {
  if (!defender || !cat) return;
  const mem = defender._feintMemory || (defender._feintMemory = {});
  const cur = mem[cat] || { seen: 0, bitten: 0, lastAt: 0 };
  cur.seen += 1;
  if (bit) cur.bitten += 1;
  cur.lastAt = (defender._clockRef || 0);
  mem[cat] = cur;
  defender._lastFeintCat = cat;
}

/** Evalúa el duelo específico regate vs lectura/postura del defensor (con memoria de amagues). */
export function evaluateFutsalSkillMatchup(skill, defender, now = 0) {
  if (!skill || !defender) {
    return { readPenalty: 0, stunMul: 1, pannaBonus: 0, counterTag: 'neutral', adapted: false };
  }
  const cfg = SKILL_CATEGORY_COUNTERS[skill.cat] || SKILL_CATEGORY_COUNTERS.suela;
  const mem = defender._feintMemory && defender._feintMemory[skill.cat];
  const sameAsLast = defender._lastFeintCat === skill.cat;
  const seenCount = mem ? mem.seen : 0;
  // Si el atacante repite la misma categoría, el defensor anticipa mejor
  const defSmart = Math.max(0.45, Math.min(1.15, (defender.a?.defensa || 72) / 80));
  const adapted = seenCount >= 2 || sameAsLast;
  const readPenalty = Math.max(-0.08, Math.min(0.32, (seenCount * 0.065 + (sameAsLast ? 0.09 : 0)) * defSmart * (cfg.readRate / 0.32)));

  // Estado postural del defensor respecto al atacante
  const sp = Math.hypot(defender.vx || 0, defender.vz || 0);
  const lunging = defender.state === 'slide' || defender.state === 'tackle' || sp > 4.6;
  const backing = sp < 2.2;
  let counterTag = 'neutral';
  let bonusMul = 1.0;
  let extraPanna = 0;

  if (cfg.beats === 'committed' && lunging) {
    counterTag = 'perfect';
    bonusMul = 1.18;
    extraPanna = 0.12;
  } else if (cfg.beats === 'slide' && (defender.state === 'slide' || defender.state === 'tackle')) {
    counterTag = 'perfect';
    bonusMul = 1.24;
  } else if (cfg.beats === 'backing' && backing) {
    counterTag = 'good';
    bonusMul = 1.10;
  } else if (adapted) {
    counterTag = 'read';
    bonusMul = Math.max(0.62, 1 - readPenalty * 1.15);
  }
  if (defender._clockRef !== undefined) defender._clockRef = now;
  return {
    readPenalty,
    stunMul: cfg.stunMul * bonusMul,
    pannaBonus: cfg.pannaBonus + extraPanna - (adapted ? 0.08 : 0),
    counterTag,
    adapted,
  };
}

function pickBestCategoryForDefender(candidates, cycle, defender) {
  if (!defender || !candidates.length) return candidates[Math.abs(cycle) % candidates.length];
  const sp = Math.hypot(defender.vx || 0, defender.vz || 0);
  const lunging = defender.state === 'slide' || defender.state === 'tackle' || sp > 4.6;
  const mem = defender._feintMemory || {};
  let best = candidates[0], bestScore = -1e9;
  for (let i = 0; i < candidates.length; i++) {
    const cat = candidates[i];
    const cfg = SKILL_CATEGORY_COUNTERS[cat] || {};
    const seen = mem[cat]?.seen || 0;
    const repeatPen = (defender._lastFeintCat === cat ? 0.55 : 0) + seen * 0.22;
    let sc = 1.0 - repeatPen + (i === (Math.abs(cycle) % candidates.length) ? 0.28 : 0);
    if (cfg.beats === 'committed' && lunging) sc += 0.65;
    if (cfg.beats === 'slide' && defender.state === 'slide') sc += 0.85;
    if (cfg.beats === 'backing' && sp < 2.2) sc += 0.35;
    if (cfg.beats === 'square' && sp >= 2.0 && sp <= 4.4) sc += 0.28;
    if (sc > bestScore) { bestScore = sc; best = cat; }
  }
  return best;
}

/**
 * Selecciona uno de los 40 regates de fútbol sala leyendo el rival (orientación,
 * velocidad de cierre, historial de amagues mordidos), ángulo relativo y velocidad.
 */
export function pickFutsalSkill(p, { relAng = 0, hasDir = false, nd = 9, speed = 0, mod = '', cycle = 0, defender = null, backToGoal = false } = {}) {
  const reg = p?.a?.regate ?? 75;
  const maxStars = reg >= 82 ? 5 : reg >= 70 ? 4 : 3;
  const absRel = Math.abs(relAng);

  if (mod === 'acro') {
    return pickFromCat('acrobatico', cycle, 5);
  }
  if (mod === 'switch') {
    if (nd < 2.35 && absRel < 0.9) {
      const cat = pickBestCategoryForDefender(['cano', 'elastico', 'croqueta'], cycle, defender);
      return pickFromCat(cat, cycle, maxStars);
    }
    return pickFromCat(pickBestCategoryForDefender(['elastico', 'fantasia'], cycle, defender), cycle, maxStars);
  }
  if (mod === 'shield') {
    if (backToGoal || absRel > 1.35 || !hasDir) {
      return pickFromCat(pickBestCategoryForDefender(['giro', 'suela', 'fantasia'], cycle, defender), cycle, maxStars);
    }
    return pickFromCat(pickBestCategoryForDefender(['aereo', 'suela'], cycle, defender), cycle, maxStars);
  }
  if (mod === 'feint' || mod === 'sprint') {
    if (speed > 4.2 && cycle % 2 === 1) return pickFromCat('acrobatico', cycle, 5);
    if (absRel > 1.45 || backToGoal) return pickFromCat('giro', cycle, maxStars);
    return pickFromCat(pickBestCategoryForDefender(['bicicleta', 'elastico', 'croqueta'], cycle, defender), cycle, maxStars);
  }

  // Modo automático / lectura contextual del defensor
  if (backToGoal || absRel > 2.15) {
    return pickFromCat(pickBestCategoryForDefender(['giro', 'suela', 'fantasia'], cycle, defender), cycle, maxStars);
  }
  if (hasDir && absRel > 1.35) {
    const cat = pickBestCategoryForDefender(speed < 4.0 ? ['suela', 'giro', 'croqueta'] : ['giro', 'croqueta', 'elastico'], cycle, defender);
    return pickFromCat(cat, cycle, maxStars);
  }
  if (nd < 1.95 && absRel < 0.48) {
    const cat = pickBestCategoryForDefender(['cano', 'fantasia', 'elastico', 'aereo'], cycle, defender);
    return pickFromCat(cat, Math.floor(cycle / 2), maxStars);
  }
  if (nd < 2.8 && hasDir && absRel > 0.55) {
    const cat = pickBestCategoryForDefender(['croqueta', 'elastico', 'cano'], cycle, defender);
    return pickFromCat(cat, cycle, maxStars);
  }
  if (speed > 3.6) {
    const cat = pickBestCategoryForDefender(['bicicleta', 'croqueta', 'elastico'], cycle, defender);
    return pickFromCat(cat, cycle, maxStars);
  }
  const cat = pickBestCategoryForDefender(['suela', 'croqueta', 'bicicleta'], cycle, defender);
  return pickFromCat(cat, cycle, maxStars);
}

