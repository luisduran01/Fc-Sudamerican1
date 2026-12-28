// Animación ceremonial para el Sorteo de Grupos del Mundial (4 grupos × 4 selecciones, Sudamérica + Europa).

import { getNationalTeam } from '../data/NationalTeamsData.js';

const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function confedBadge(confed) {
  if (confed === 'CONMEBOL') return { cls: 'sa', txt: 'SA' };
  if (confed === 'UEFA') return { cls: 'eu', txt: 'EU' };
  return { cls: 'in', txt: 'INT' };
}

function playDrawTone(freq = 520, dur = 0.09, type = 'triangle', gainVal = 0.08) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!playDrawTone._ctx) playDrawTone._ctx = new AudioCtx();
    const ctx = playDrawTone._ctx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(gainVal, ctx.currentTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  } catch {}
}

function playFanfare(isMine) {
  if (isMine) {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      setTimeout(() => playDrawTone(f, 0.24, 'triangle', 0.1), i * 85);
    });
  } else {
    playDrawTone(440, 0.12, 'sine', 0.06);
    setTimeout(() => playDrawTone(587.33, 0.18, 'triangle', 0.07), 70);
  }
}

/**
 * Reproduce la animación completa del sorteo de los 4 grupos del Mundial (4 selecciones c/u).
 * @param {object} ui instancia UI
 * @param {object} career carrera de jugador
 * @param {{ onDone?: () => void }} opts
 */
export function playWorldCupDrawCinematic(ui, career, opts = {}) {
  const wc = career?.nationalTeam?.worldCup;
  const userTeamId = career?.nationalTeam?.teamId || null;
  if (!wc || !Array.isArray(wc.groups) || wc.groups.length !== 4) {
    if (opts.onDone) opts.onDone();
    return;
  }

  document.querySelectorAll('.wcd-overlay').forEach((n) => n.remove());

  // Orden ceremonial: por Bombo (1→4) y por Grupo (A→D)
  const sequence = [];
  for (let slot = 0; slot < 4; slot++) {
    for (let gi = 0; gi < 4; gi++) {
      const grp = wc.groups[gi];
      const teamId = grp.teams[slot];
      if (!teamId) continue;
      sequence.push({
        gi,
        groupId: grp.id,
        groupName: grp.name,
        slot,
        pot: slot + 1,
        team: getNationalTeam(teamId),
      });
    }
  }

  const pots = wc.pots && wc.pots.length === 4 ? wc.pots : [
    wc.groups.map((g) => g.teams[0]),
    wc.groups.map((g) => g.teams[1]),
    wc.groups.map((g) => g.teams[2]),
    wc.groups.map((g) => g.teams[3]),
  ];

  const overlay = document.createElement('div');
  overlay.className = 'wcd-overlay';
  overlay.innerHTML = `
    <div class="wcd-stage">
      <div class="wcd-head">
        <span class="wcd-kicker">🏆 COPA DEL MUNDO · SORTEO OFICIAL</span>
        <h2>FASE DE GRUPOS · 16 SELECCIONES (SA + EUROPA)</h2>
      </div>
      <div class="wcd-pots">
        ${pots.map((pot, pi) => `
          <div class="wcd-pot">
            <div class="wcd-pot-lbl">BOMBO ${pi + 1}</div>
            <div class="wcd-pot-list">
              ${pot.map((tid) => {
                const t = getNationalTeam(tid);
                const b = confedBadge(t.confed);
                return `<span class="wcd-pot-chip${tid === userTeamId ? ' mine' : ''}" data-pot-team="${esc(tid)}">${t.flag} <b>${esc(t.short)}</b> <i class="wcd-cf ${b.cls}">${b.txt}</i></span>`;
              }).join('')}
            </div>
          </div>
        `).join('')}
      </div>
      <div class="wcd-center">
        <div class="wcd-drum" id="wcdDrum">
          <div class="wcd-ball" id="wcdBall">
            <span class="wcd-ball-flag">⚽</span>
            <strong class="wcd-ball-name">LISTO</strong>
            <em class="wcd-ball-sub">GIRA EL BOMBO</em>
          </div>
        </div>
        <div class="wcd-status" id="wcdStatus">Sorteando 4 grupos de 4 selecciones…</div>
      </div>
      <div class="wcd-groups">
        ${wc.groups.map((g, gi) => `
          <div class="wcd-group" data-group-idx="${gi}">
            <div class="wcd-group-hd"><span>${esc(g.name.toUpperCase())}</span><small>4 SELECCIONES</small></div>
            ${[0, 1, 2, 3].map((slot) => `
              <div class="wcd-slot" data-g="${gi}" data-s="${slot}">
                <span class="wcd-slot-empty">— Bolilla ${slot + 1} —</span>
              </div>
            `).join('')}
          </div>
        `).join('')}
      </div>
      <div class="wcd-actions">
        <button type="button" class="btn" id="wcdSpeed">VEL: 1×</button>
        <button type="button" class="btn" id="wcdSkip">SALTAR SORTEO</button>
        <button type="button" class="btn go" id="wcdContinue" hidden>IR AL MUNDIAL ▶</button>
      </div>
      <div class="wcd-confetti" aria-hidden="true"></div>
    </div>
  `;
  document.body.appendChild(overlay);

  const drumEl = overlay.querySelector('#wcdDrum');
  const ballEl = overlay.querySelector('#wcdBall');
  const flagEl = overlay.querySelector('.wcd-ball-flag');
  const nameEl = overlay.querySelector('.wcd-ball-name');
  const subEl = overlay.querySelector('.wcd-ball-sub');
  const statusEl = overlay.querySelector('#wcdStatus');
  const speedBtn = overlay.querySelector('#wcdSpeed');
  const skipBtn = overlay.querySelector('#wcdSkip');
  const contBtn = overlay.querySelector('#wcdContinue');
  const confettiEl = overlay.querySelector('.wcd-confetti');

  let idx = 0;
  let fast = false;
  let finished = false;
  let timer = null;

  const fillSlot = (step) => {
    const t = step.team;
    const isMine = t.id === userTeamId;
    const b = confedBadge(t.confed);
    const potChip = overlay.querySelector(`[data-pot-team="${t.id}"]`);
    if (potChip) potChip.classList.add('drawn');
    const slotEl = overlay.querySelector(`.wcd-slot[data-g="${step.gi}"][data-s="${step.slot}"]`);
    if (slotEl) {
      slotEl.className = `wcd-slot filled${isMine ? ' mine' : ''}`;
      slotEl.innerHTML = `
        <span class="wcd-s-flag">${t.flag}</span>
        <b class="wcd-s-name">${esc(t.name)}</b>
        <i class="wcd-cf ${b.cls}">${b.txt}</i>
      `;
    }
    if (isMine) {
      const grpEl = overlay.querySelector(`.wcd-group[data-group-idx="${step.gi}"]`);
      if (grpEl) grpEl.classList.add('has-mine');
    }
  };

  const launchConfetti = () => {
    const colors = ['#facc15', '#38bdf8', '#22c55e', '#f8fafc', '#ef4444'];
    confettiEl.innerHTML = Array.from({ length: 28 }, (_, i) => {
      const left = Math.round((i / 28) * 100);
      const delay = (Math.random() * 0.9).toFixed(2);
      const color = colors[i % colors.length];
      return `<i style="left:${left}%;background:${color};animation-delay:${delay}s"></i>`;
    }).join('');
  };

  const finishDraw = () => {
    if (finished) return;
    finished = true;
    if (timer) clearTimeout(timer);
    while (idx < sequence.length) {
      fillSlot(sequence[idx]);
      idx++;
    }
    drumEl.classList.remove('spinning');
    ballEl.classList.remove('reveal');
    flagEl.textContent = '🏆';
    nameEl.textContent = '¡GRUPOS LISTOS!';
    subEl.textContent = 'SUDAMÉRICA · EUROPA';
    const userGrp = wc.groups.find((g) => g.teams.includes(userTeamId));
    statusEl.textContent = userGrp
      ? `Tu selección quedó en el ${userGrp.name} junto a ${userGrp.teams.filter((id) => id !== userTeamId).map((id) => getNationalTeam(id).short).join(', ')}.`
      : 'Sorteo finalizado. ¡Que comience la Copa del Mundo!';
    skipBtn.hidden = true;
    speedBtn.hidden = true;
    contBtn.hidden = false;
    launchConfetti();
    playFanfare(true);
  };

  const runStep = () => {
    if (finished) return;
    if (idx >= sequence.length) {
      finishDraw();
      return;
    }
    const step = sequence[idx];
    const isMine = step.team.id === userTeamId;
    const spinMs = fast ? 210 : 620;
    const holdMs = fast ? 200 : (isMine ? 1050 : 640);

    drumEl.classList.add('spinning');
    ballEl.classList.remove('reveal');
    flagEl.textContent = '🎲';
    nameEl.textContent = `BOMBO ${step.pot}`;
    subEl.textContent = step.groupName.toUpperCase();
    statusEl.textContent = `Girando bolilla para ${step.groupName}…`;
    playDrawTone(340 + step.pot * 40, 0.08, 'sine', 0.05);

    timer = setTimeout(() => {
      if (finished) return;
      drumEl.classList.remove('spinning');
      ballEl.classList.remove('reveal');
      void ballEl.offsetWidth;
      ballEl.classList.add('reveal');
      flagEl.textContent = step.team.flag;
      nameEl.textContent = step.team.name;
      subEl.textContent = `${step.team.confed} → ${step.groupName.toUpperCase()}`;
      statusEl.textContent = isMine
        ? `⭐ ¡${step.team.name.toUpperCase()} VA AL ${step.groupName.toUpperCase()}!`
        : `${step.team.flag} ${step.team.name} → ${step.groupName}`;
      fillSlot(step);
      playFanfare(isMine);
      idx++;
      timer = setTimeout(runStep, holdMs);
    }, spinMs);
  };

  speedBtn.addEventListener('click', () => {
    fast = !fast;
    speedBtn.textContent = fast ? 'VEL: 3×' : 'VEL: 1×';
  });
  skipBtn.addEventListener('click', finishDraw);
  contBtn.addEventListener('click', () => {
    overlay.remove();
    if (opts.onDone) opts.onDone();
  });

  timer = setTimeout(runStep, 350);
}
