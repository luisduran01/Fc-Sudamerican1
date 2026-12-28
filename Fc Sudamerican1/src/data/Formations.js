// Formaciones. Cada hueco tiene un rol, una profundidad d (0 = línea de centrales,
// 1 = delantero más adelantado) y una anchura w (-1 = banda izquierda, +1 = banda derecha).

const back4 = [
  { role: 'LB', d: 0.06, w: -0.78 }, { role: 'CB', d: 0, w: -0.27 },
  { role: 'CB', d: 0, w: 0.27 }, { role: 'RB', d: 0.06, w: 0.78 },
];
const back3 = [
  { role: 'CB', d: 0.02, w: -0.44 }, { role: 'CB', d: -0.02, w: 0 }, { role: 'CB', d: 0.02, w: 0.44 },
];

export const FORMATIONS = {
  '4-3-3': [
    ...back4,
    { role: 'CDM', d: 0.3, w: 0 }, { role: 'CM', d: 0.47, w: -0.38 }, { role: 'CM', d: 0.47, w: 0.38 },
    { role: 'LW', d: 0.86, w: -0.8 }, { role: 'ST', d: 1, w: 0 }, { role: 'RW', d: 0.86, w: 0.8 },
  ],
  '4-4-2': [
    ...back4,
    { role: 'LM', d: 0.5, w: -0.82 }, { role: 'CM', d: 0.42, w: -0.26 }, { role: 'CM', d: 0.42, w: 0.26 }, { role: 'RM', d: 0.5, w: 0.82 },
    { role: 'ST', d: 1, w: -0.2 }, { role: 'ST', d: 0.94, w: 0.2 },
  ],
  '4-2-3-1': [
    ...back4,
    { role: 'CDM', d: 0.3, w: -0.24 }, { role: 'CDM', d: 0.3, w: 0.24 },
    { role: 'LM', d: 0.7, w: -0.78 }, { role: 'CAM', d: 0.7, w: 0 }, { role: 'RM', d: 0.7, w: 0.78 },
    { role: 'ST', d: 1, w: 0 },
  ],
  '4-3-2-1': [
    ...back4,
    { role: 'CM', d: 0.38, w: -0.42 }, { role: 'CDM', d: 0.32, w: 0 }, { role: 'CM', d: 0.38, w: 0.42 },
    { role: 'CAM', d: 0.74, w: -0.32 }, { role: 'CAM', d: 0.74, w: 0.32 },
    { role: 'ST', d: 1, w: 0 },
  ],
  '4-1-4-1': [
    ...back4,
    { role: 'CDM', d: 0.26, w: 0 },
    { role: 'LM', d: 0.56, w: -0.82 }, { role: 'CM', d: 0.5, w: -0.28 }, { role: 'CM', d: 0.5, w: 0.28 }, { role: 'RM', d: 0.56, w: 0.82 },
    { role: 'ST', d: 1, w: 0 },
  ],
  '3-5-2': [
    ...back3,
    { role: 'LWB', d: 0.4, w: -0.88 }, { role: 'CM', d: 0.48, w: -0.34 }, { role: 'CDM', d: 0.3, w: 0 },
    { role: 'CM', d: 0.48, w: 0.34 }, { role: 'RWB', d: 0.4, w: 0.88 },
    { role: 'ST', d: 1, w: -0.2 }, { role: 'ST', d: 0.94, w: 0.2 },
  ],
  '3-4-3': [
    ...back3,
    { role: 'LM', d: 0.42, w: -0.86 }, { role: 'CM', d: 0.38, w: -0.26 }, { role: 'CM', d: 0.38, w: 0.26 }, { role: 'RM', d: 0.42, w: 0.86 },
    { role: 'LW', d: 0.88, w: -0.7 }, { role: 'ST', d: 1, w: 0 }, { role: 'RW', d: 0.88, w: 0.7 },
  ],
  '5-3-2': [
    { role: 'LWB', d: 0.14, w: -0.88 }, { role: 'CB', d: 0.02, w: -0.44 }, { role: 'CB', d: -0.02, w: 0 },
    { role: 'CB', d: 0.02, w: 0.44 }, { role: 'RWB', d: 0.14, w: 0.88 },
    { role: 'CM', d: 0.44, w: -0.4 }, { role: 'CDM', d: 0.36, w: 0 }, { role: 'CM', d: 0.44, w: 0.4 },
    { role: 'ST', d: 1, w: -0.2 }, { role: 'ST', d: 0.94, w: 0.2 },
  ],
  '4-2-2-2': [
    ...back4,
    { role: 'CDM', d: 0.28, w: -0.24 }, { role: 'CDM', d: 0.28, w: 0.24 },
    { role: 'CAM', d: 0.68, w: -0.38 }, { role: 'CAM', d: 0.68, w: 0.38 },
    { role: 'ST', d: 1, w: -0.22 }, { role: 'ST', d: 0.94, w: 0.22 },
  ],
  '3-4-1-2': [
    ...back3,
    { role: 'LM', d: 0.44, w: -0.86 }, { role: 'CM', d: 0.38, w: -0.25 },
    { role: 'CM', d: 0.38, w: 0.25 }, { role: 'RM', d: 0.44, w: 0.86 },
    { role: 'CAM', d: 0.72, w: 0 },
    { role: 'ST', d: 1, w: -0.22 }, { role: 'ST', d: 0.94, w: 0.22 },
  ],
  '5-4-1': [
    { role: 'LWB', d: 0.14, w: -0.88 }, { role: 'CB', d: 0.02, w: -0.44 },
    { role: 'CB', d: -0.02, w: 0 }, { role: 'CB', d: 0.02, w: 0.44 }, { role: 'RWB', d: 0.14, w: 0.88 },
    { role: 'LM', d: 0.48, w: -0.82 }, { role: 'CM', d: 0.44, w: -0.25 },
    { role: 'CM', d: 0.44, w: 0.25 }, { role: 'RM', d: 0.48, w: 0.82 },
    { role: 'ST', d: 1, w: 0 },
  ],
  '4-4-1-1': [
    ...back4,
    { role: 'LM', d: 0.48, w: -0.82 }, { role: 'CM', d: 0.42, w: -0.25 },
    { role: 'CM', d: 0.42, w: 0.25 }, { role: 'RM', d: 0.48, w: 0.82 },
    { role: 'CAM', d: 0.76, w: 0 }, { role: 'ST', d: 1, w: 0 },
  ],
};

export const FORMATION_NAMES = Object.keys(FORMATIONS);

// Formaciones oficiales de Fútbol Sala / Baby Fútbol (5v5: portero + 4 jugadores de campo).
export const FUTSAL_FORMATIONS = {
  '1-2-1': [
    { role: 'CB', d: 0.14, w: 0 },
    { role: 'LM', d: 0.50, w: -0.68 },
    { role: 'RM', d: 0.50, w: 0.68 },
    { role: 'ST', d: 0.88, w: 0 },
  ],
  '2-2': [
    { role: 'CB', d: 0.18, w: -0.44 },
    { role: 'CB', d: 0.18, w: 0.44 },
    { role: 'ST', d: 0.82, w: -0.46 },
    { role: 'ST', d: 0.82, w: 0.46 },
  ],
  '3-1': [
    { role: 'LB', d: 0.22, w: -0.72 },
    { role: 'CB', d: 0.12, w: 0 },
    { role: 'RB', d: 0.22, w: 0.72 },
    { role: 'ST', d: 0.88, w: 0 },
  ],
  '1-3': [
    { role: 'CB', d: 0.14, w: 0 },
    { role: 'LW', d: 0.76, w: -0.72 },
    { role: 'ST', d: 0.90, w: 0 },
    { role: 'RW', d: 0.76, w: 0.72 },
  ],
  '4-0': [
    { role: 'LW', d: 0.46, w: -0.76 },
    { role: 'CM', d: 0.36, w: -0.26 },
    { role: 'CM', d: 0.36, w: 0.26 },
    { role: 'RW', d: 0.46, w: 0.76 },
  ],
};

export const FUTSAL_FORMATION_NAMES = Object.keys(FUTSAL_FORMATIONS);

// Qué posiciones naturales pueden ocupar cada rol, por orden de preferencia.
export const COMPAT = {
  GK: ['GK'],
  CB: ['CB', 'CDM', 'RB', 'LB'],
  LB: ['LB', 'RB', 'LM', 'CB'],
  RB: ['RB', 'LB', 'RM', 'CB'],
  LWB: ['LB', 'LM', 'LW', 'RB'],
  RWB: ['RB', 'RM', 'RW', 'LB'],
  CDM: ['CDM', 'CM', 'CB'],
  CM: ['CM', 'CDM', 'CAM'],
  CAM: ['CAM', 'CM', 'ST', 'LW', 'RW'],
  LM: ['LM', 'LW', 'RM', 'RW', 'CAM', 'LB'],
  RM: ['RM', 'RW', 'LM', 'LW', 'CAM', 'RB'],
  LW: ['LW', 'LM', 'RW', 'RM', 'ST'],
  RW: ['RW', 'RM', 'LW', 'LM', 'ST'],
  ST: ['ST', 'CAM', 'LW', 'RW'],
};

/**
 * Elige el once titular para una formación.
 * Devuelve una lista de 11 entradas { slot, player }; la primera es el portero.
 */
export function pickLineup(squad, formationName, preferredIds = null) {
  const shape = FUTSAL_FORMATIONS[formationName] || FORMATIONS[formationName] || FORMATIONS['4-3-3'];
  const slots = [{ role: 'GK', d: -0.5, w: 0 }, ...shape];
  // Con expulsados hay menos jugadores que huecos: se sacrifican los más adelantados.
  while (slots.length > squad.length) slots.pop();
  const taken = new Set();
  const out = new Array(slots.length).fill(null);
  const hasPref = Array.isArray(preferredIds) && preferredIds.length > 0;
  const prefSet = hasPref ? new Set(preferredIds) : null;
  if (hasPref) {
    // 1. Respetar asignación exacta por hueco cuando el jugador sigue en la plantilla.
    slots.forEach((slot, i) => {
      const pid = preferredIds[i];
      if (!pid || taken.has(pid)) return;
      const p = squad.find((q) => q.id === pid);
      if (p) {
        taken.add(p.id);
        out[i] = { slot, player: p };
      }
    });
  }
  // 1b. En Modo Carrera de Jugador, asegurar que el futbolista creado siempre entre en el 11 titular (salvo que haya sido excluido).
  const careerPro = squad.find((p) => p && (p.isCareerPro || p.id === 'career_pro_user') && !taken.has(p.id));
  if (careerPro) {
    let bestIdx = -1;
    for (let level = 0; level < 6 && bestIdx < 0; level++) {
      bestIdx = slots.findIndex((slot, i) => !out[i] && COMPAT[slot.role]?.[level] === careerPro.pos);
    }
    if (bestIdx < 0) bestIdx = slots.findIndex((slot, i) => !out[i] && (careerPro.pos === 'GK') === (slot.role === 'GK'));
    if (bestIdx < 0) bestIdx = slots.findIndex((slot, i) => !out[i] && slot.role !== 'GK');
    if (bestIdx >= 0) {
      taken.add(careerPro.id);
      out[bestIdx] = { slot: slots[bestIdx], player: careerPro };
    }
  }
  const pickPass = (onlyPref) => {
    for (let level = 0; level < 6; level++) {
      slots.forEach((slot, i) => {
        if (out[i]) return;
        const want = COMPAT[slot.role][level];
        if (!want) return;
        let best = null;
        for (const p of squad) {
          if (taken.has(p.id) || p.pos !== want) continue;
          if (onlyPref && !prefSet.has(p.id)) continue;
          if (!best || (p.pickScore ?? p.ovr) > (best.pickScore ?? best.ovr)) best = p;
        }
        if (best) {
          taken.add(best.id);
          out[i] = { slot, player: best };
        }
      });
    }
  };
  if (hasPref) pickPass(true);
  pickPass(false);
  // Huecos sin candidato natural: el mejor jugador de campo disponible.
  slots.forEach((slot, i) => {
    if (out[i]) return;
    let best = null;
    for (const p of squad) {
      if (taken.has(p.id) || (p.pos === 'GK') !== (slot.role === 'GK')) continue;
      if (hasPref && prefSet.has(p.id)) {
        if (!best || !prefSet.has(best.id) || (p.pickScore ?? p.ovr) > (best.pickScore ?? best.ovr)) best = p;
      } else if (!best || (!prefSet?.has(best.id) && (p.pickScore ?? p.ovr) > (best.pickScore ?? best.ovr))) {
        best = p;
      }
    }
    if (!best) best = squad.find((p) => !taken.has(p.id));
    if (best) {
      taken.add(best.id);
      out[i] = { slot, player: best };
    }
  });
  return out;
}

/**
 * Recomienda el mejor suplente disponible para sustituir a un titular,
 * priorizando exactamente la misma posición y luego roles compatibles por media.
 */
export function findBestSubstitute(starter, bench) {
  if (!starter || !Array.isArray(bench) || !bench.length) return null;
  const targetPos = starter.pos || 'CM';
  const isGK = targetPos === 'GK';
  const samePos = bench
    .filter((b) => b && b.pos === targetPos)
    .sort((a, b) => (b.ovr || 0) - (a.ovr || 0));
  if (samePos.length) return samePos[0];

  const order = COMPAT[targetPos] || [targetPos];
  for (const pos of order) {
    if (pos === targetPos) continue;
    if (isGK && pos !== 'GK') continue;
    if (!isGK && pos === 'GK') continue;
    const matches = bench
      .filter((b) => b && b.pos === pos)
      .sort((a, b) => (b.ovr || 0) - (a.ovr || 0));
    if (matches.length) return matches[0];
  }

  const fallback = bench
    .filter((b) => b && (b.pos === 'GK') === isGK)
    .sort((a, b) => (b.ovr || 0) - (a.ovr || 0));
  return fallback[0] || bench[0] || null;
}
