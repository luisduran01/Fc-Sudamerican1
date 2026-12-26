// Módulo SkillTree: arquetipos, árbol de habilidades por ramas, rasgos/estilos
// desbloqueables y mejora/cambio de rol táctico en el Modo Carrera de Jugador.

import { clamp } from '../core/MathUtils.js';
import { computePlayerOvr, calcMarketValue, ROLE_STYLE_MAP } from './PlayerCreator.js';

export const SKILL_ARCHETYPES = [
  {
    id: 'velocista',
    name: 'Velocista',
    color: '#38bdf8',
    desc: 'Arranque explosivo y desborde continuo por la banda.',
    nodes: [
      { id: 'vel_1', name: 'Aceleración Pura', cost: 1, attrs: { aceleracion: 2, ritmo: 1 }, trait: 'Arranque Rápido' },
      { id: 'vel_2', name: 'Pulmón de Acero', cost: 2, attrs: { resistencia: 3, ritmo: 1 }, trait: 'Corredor Incansable', req: 'vel_1' },
      { id: 'vel_3', name: 'Rayo en Transición', cost: 3, attrs: { ritmo: 3, aceleracion: 2 }, trait: 'Velocista Élite', req: 'vel_2' },
    ],
  },
  {
    id: 'tirador_faltas',
    name: 'Tirador de Faltas',
    color: '#f59e0b',
    desc: 'Golpeo quirúrgico, rosca exterior y potencia en balón parado.',
    nodes: [
      { id: 'fk_1', name: 'Rosca Precisa', cost: 1, attrs: { tiro: 2, pase: 1 }, trait: 'Tirador de Faltas' },
      { id: 'fk_2', name: 'Misil de Media Distancia', cost: 2, attrs: { tiro: 2, fuerza: 2 }, trait: 'Potencia Exterior', req: 'fk_1' },
      { id: 'fk_3', name: 'Francotirador de Élite', cost: 3, attrs: { tiro: 3, control: 2 }, trait: 'Efecto Letal', req: 'fk_2' },
    ],
  },
  {
    id: 'regateador',
    name: 'Regateador',
    color: '#c084fc',
    desc: 'Amagues eléctricos, control pegado al pie y fantasía en el 1v1.',
    nodes: [
      { id: 'dr_1', name: 'Control Sedoso', cost: 1, attrs: { control: 2, regate: 1 }, trait: 'Toque Fino' },
      { id: 'dr_2', name: 'Cintura Rota', cost: 2, attrs: { regate: 3, aceleracion: 1 }, trait: 'Regateador', req: 'dr_1' },
      { id: 'dr_3', name: 'Maestro del Caño', cost: 3, attrs: { regate: 3, control: 2 }, trait: 'Mago del 1v1', req: 'dr_2' },
    ],
  },
  {
    id: 'capitan',
    name: 'Capitán',
    color: '#22c55e',
    desc: 'Liderazgo, lectura táctica, juego asociado y peso en el vestuario.',
    nodes: [
      { id: 'cp_1', name: 'Voz de Mando', cost: 1, attrs: { pase: 2, fisico: 1 }, trait: 'Capitán' },
      { id: 'cp_2', name: 'Cerebro del Equipo', cost: 2, attrs: { pase: 3, control: 1 }, trait: 'Pase Quirúrgico', req: 'cp_1' },
      { id: 'cp_3', name: 'Referente Continental', cost: 3, attrs: { resistencia: 2, fuerza: 2, defensa: 2 }, trait: 'Líder Total', req: 'cp_2' },
    ],
  },
];

export const MAX_SKILL_RESPECS = 3;
const RESPEC_COSTS_K = [25, 50, 85];

export function ensureSkillTreeState(career) {
  if (!career) return null;
  if (!career.skillTree) {
    career.skillTree = {
      unlocked: [],
      traits: [],
      activeArchetype: 'regateador',
      respecsUsed: 0,
      maxRespecs: MAX_SKILL_RESPECS,
    };
  }
  const st = career.skillTree;
  if (!Array.isArray(st.unlocked)) st.unlocked = [];
  if (!Array.isArray(st.traits)) st.traits = [];
  if (!st.activeArchetype) st.activeArchetype = 'regateador';
  if (typeof st.respecsUsed !== 'number') st.respecsUsed = 0;
  if (typeof st.maxRespecs !== 'number') st.maxRespecs = MAX_SKILL_RESPECS;
  return st;
}

export function getRespecCostK(career) {
  const st = ensureSkillTreeState(career);
  if (!st || st.respecsUsed >= st.maxRespecs) return null;
  return RESPEC_COSTS_K[Math.min(st.respecsUsed, RESPEC_COSTS_K.length - 1)];
}

/** Reinicia el árbol de habilidades devolviendo los puntos invertidos (usos limitados con costo). */
export function respecSkillTree(career) {
  const st = ensureSkillTreeState(career);
  if (!st.unlocked.length) return { ok: false, msg: 'No tienes nodos desbloqueados para reiniciar.' };
  if (st.respecsUsed >= st.maxRespecs) {
    return { ok: false, msg: `Ya usaste el límite de ${st.maxRespecs} reinicios de árbol en esta carrera.` };
  }
  const costK = getRespecCostK(career);
  if (!career.offPitch) {
    career.offPitch = { balanceK: 60, ownedLifestyle: [], activeSponsors: [], agentTier: 'standard', goalBonusK: 2.5, totalEarnedK: 60 };
  }
  if ((career.offPitch.balanceK || 0) < costK) {
    return { ok: false, msg: `Saldo insuficiente: el reinicio cuesta $${costK}k.` };
  }

  let refundedSp = 0;
  for (const nodeId of st.unlocked) {
    const found = findSkillNode(nodeId);
    if (!found) continue;
    refundedSp += found.node.cost || 0;
    for (const [k, delta] of Object.entries(found.node.attrs || {})) {
      if (k in career.player.attrs) {
        career.player.attrs[k] = clamp(career.player.attrs[k] - delta, 40, 99);
      }
    }
  }
  career.offPitch.balanceK = Math.round((career.offPitch.balanceK - costK) * 10) / 10;
  career.player.skillPoints += refundedSp;
  st.unlocked = [];
  st.traits = [];
  st.respecsUsed += 1;
  career.player.ovr = computePlayerOvr(career.player.attrs, career.player.pos);
  career.player.marketValue = calcMarketValue(career.player.ovr, career.player.age, career.player.form);
  career.news.unshift({
    week: career.week,
    text: `Reiniciaste tu árbol de habilidades (-$${costK}k, +${refundedSp} pts recuperados). Restan ${st.maxRespecs - st.respecsUsed} reinicios.`,
  });
  return {
    ok: true,
    refundedSp,
    costK,
    remaining: st.maxRespecs - st.respecsUsed,
    msg: `Árbol reiniciado: +${refundedSp} pts recuperados (-$${costK}k). Quedan ${st.maxRespecs - st.respecsUsed} uso(s).`,
  };
}

export function findSkillNode(nodeId) {
  for (const arch of SKILL_ARCHETYPES) {
    const node = arch.nodes.find((n) => n.id === nodeId);
    if (node) return { arch, node };
  }
  return null;
}

export function unlockSkillNode(career, nodeId) {
  const st = ensureSkillTreeState(career);
  const found = findSkillNode(nodeId);
  if (!found) return { ok: false, msg: 'Habilidad no encontrada.' };
  const { arch, node } = found;
  if (st.unlocked.includes(node.id)) return { ok: false, msg: 'Habilidad ya desbloqueada.' };
  if (node.req && !st.unlocked.includes(node.req)) return { ok: false, msg: 'Primero desbloquea el nivel anterior.' };
  if (career.player.skillPoints < node.cost) {
    return { ok: false, msg: `Necesitas ${node.cost} pts de mejora (tienes ${career.player.skillPoints}).` };
  }

  career.player.skillPoints -= node.cost;
  st.unlocked.push(node.id);
  st.activeArchetype = arch.id;
  if (!st.traits.includes(node.trait)) st.traits.push(node.trait);

  for (const [k, delta] of Object.entries(node.attrs || {})) {
    if (k in career.player.attrs) {
      career.player.attrs[k] = clamp(career.player.attrs[k] + delta, 40, 99);
    }
  }
  career.player.ovr = computePlayerOvr(career.player.attrs, career.player.pos);
  career.player.marketValue = calcMarketValue(career.player.ovr, career.player.age, career.player.form);
  career.news.unshift({ week: career.week, text: `Rasgo desbloqueado: ${node.trait} (${arch.name}).` });
  return { ok: true, msg: `¡${node.name} desbloqueado! Rasgo activo: ${node.trait}.` };
}

export function changeTacticalRole(career, roleName) {
  const roles = ROLE_STYLE_MAP[career.player.pos] || ROLE_STYLE_MAP.CAM;
  if (!roles.includes(roleName)) return { ok: false, msg: 'Rol no compatible con tu posición.' };
  career.player.roleStyle = roleName;
  return { ok: true, msg: `Rol táctico actualizado: ${roleName}.` };
}

export function getUnlockedTraits(career) {
  return ensureSkillTreeState(career).traits;
}
