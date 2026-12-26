// Módulo InteractiveTraining: minijuegos cortos, activos y jugables para cada sesión
// de entrenamiento del Modo Carrera (tiro al blanco, regate entre conos, rondo al primer
// toque, control de resistencia y recuperación activa). Puntaje real -> XP y puntos de mejora.

import { TRAINING_DRILLS, applyTrainingResult } from '../career/ProgressionSystem.js';
import { savePlayerCareer, getDailyTrainingState, consumeTrainingSlot } from '../career/CareerSave.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Abre el minijuego interactivo correspondiente y devuelve el resultado vía `onFinish(res)`. */
export function openTrainingMinigame(ui, career, drillId, onFinish) {
  const daily = getDailyTrainingState(career);
  if (!daily.canTrain) {
    onFinish({
      blocked: true,
      drillName: 'Entrenamiento diario',
      grade: 'LÍMITE',
      message: daily.injured
        ? 'Estás lesionado y no puedes entrenar hoy.'
        : `Límite diario alcanzado (${daily.used}/${daily.max}). Pasa al siguiente día para seguir entrenando.`,
    });
    return;
  }
  const drill = TRAINING_DRILLS.find((d) => d.id === drillId) || TRAINING_DRILLS[0];
  let timer = null;
  const clearT = () => {
    if (timer) { clearInterval(timer); timer = null; }
  };

  const finish = (score) => {
    clearT();
    const slot = consumeTrainingSlot(career);
    if (!slot.ok) {
      onFinish({ blocked: true, drillName: drill.name, grade: 'LÍMITE', message: slot.msg });
      return;
    }
    const res = applyTrainingResult(career, drill.id, score);
    res.dailyUsed = slot.used;
    res.dailyMax = daily.max;
    res.dailyRemaining = slot.remaining;
    savePlayerCareer(career);
    ui.game.audio?.ui?.('ok');
    onFinish(res);
  };

  // 1. Recuperación activa
  if (drill.id === 'recovery_session') {
    finish(100);
    return;
  }

  // 2. Tiro al Blanco (3x3 portería con diana móvil)
  if (drill.id === 'shooting_drill') {
    let round = 0;
    const total = 6;
    let hits = 0;
    let targetIdx = Math.floor(Math.random() * 9);
    let canShoot = true;

    const render = (msg = '¡Haz clic en la diana dorada!') => {
      ui.render('pc-minigame', `
        <div class="mg-wrap">
          <div class="mg-head"><span>🎯 ${esc(drill.name)}</span><b>Ronda ${Math.min(round + 1, total)}/${total} · Aciertos ${hits}</b></div>
          <p class="mg-msg">${esc(msg)}</p>
          <div class="mg-goal-grid">
            ${Array.from({ length: 9 }, (_, i) => `
              <button class="mg-cell${i === targetIdx ? ' target' : ''}" data-act="shoot" data-arg="${i}">
                ${i === targetIdx ? '🎯' : '·'}
              </button>
            `).join('')}
          </div>
          <div class="mg-actions"><button class="btn" data-act="cancel">SALIR</button></div>
        </div>
      `, {
        shoot: (arg) => {
          if (!canShoot) return;
          canShoot = false;
          const idx = Number(arg);
          const ok = idx === targetIdx;
          if (ok) hits += 1;
          round += 1;
          if (round >= total) {
            finish(Math.round((hits / total) * 100));
            return;
          }
          targetIdx = Math.floor(Math.random() * 9);
          canShoot = true;
          render(ok ? '¡GOLAZO AL ÁNGULO! +1' : '¡Fuera! Mantén la mira rápida.');
        },
        cancel: () => { clearT(); onFinish(null); },
      }, () => { clearT(); onFinish(null); });
    };
    render();
    timer = setInterval(() => {
      if (canShoot) {
        targetIdx = Math.floor(Math.random() * 9);
        render('¡La diana se movió! Dispara rápido.');
      }
    }, 1150);
    return;
  }

  // 3. Slalom de Regate entre Conos (IZQ / CEN / DER)
  if (drill.id === 'dribble_drill') {
    const dirs = [
      { id: 'L', lbl: '⬅ IZQUIERDA' },
      { id: 'C', lbl: '⬆ CENTRO' },
      { id: 'R', lbl: '➡ DERECHA' },
    ];
    let step = 0;
    const total = 6;
    let okCount = 0;
    let needed = dirs[Math.floor(Math.random() * 3)];

    const render = (msg = '¡Elige el carril libre para esquivar los conos!') => {
      ui.render('pc-minigame', `
        <div class="mg-wrap">
          <div class="mg-head"><span>⚡ ${esc(drill.name)}</span><b>Cono ${Math.min(step + 1, total)}/${total} · Aciertos ${okCount}</b></div>
          <p class="mg-msg">${esc(msg)}</p>
          <div class="mg-lane-show">
            ${dirs.map((d) => `<div class="mg-lane${d.id === needed.id ? ' free' : ' cone'}">${d.id === needed.id ? '🟢 LIBRE' : '🟠 CONO'}</div>`).join('')}
          </div>
          <div class="mg-actions">
            ${dirs.map((d) => `<button class="btn go" data-act="dodge" data-arg="${d.id}">${d.lbl}</button>`).join('')}
            <button class="btn" data-act="cancel">SALIR</button>
          </div>
        </div>
      `, {
        dodge: (arg) => {
          const hit = arg === needed.id;
          if (hit) okCount += 1;
          step += 1;
          if (step >= total) {
            finish(Math.round((okCount / total) * 100));
            return;
          }
          needed = dirs[Math.floor(Math.random() * 3)];
          render(hit ? '¡Gran quiebre de cintura!' : '¡Rozaste el cono! Sigue.');
        },
        cancel: () => { clearT(); onFinish(null); },
      }, () => { clearT(); onFinish(null); });
    };
    render();
    return;
  }

  // 4. Rondo al Primer Toque (pases rápidos al compañero iluminado)
  if (drill.id === 'passing_drill') {
    const mates = ['EXTREMO IZQ', 'MEDIAPUNTA', 'DELANTERO', 'VOLANTE DER'];
    let step = 0;
    const total = 6;
    let okCount = 0;
    let activeMate = Math.floor(Math.random() * 4);

    const render = (msg = '¡Pasa al primer toque al compañero libre!') => {
      ui.render('pc-minigame', `
        <div class="mg-wrap">
          <div class="mg-head"><span>🎯 ${esc(drill.name)}</span><b>Pase ${Math.min(step + 1, total)}/${total} · Precisión ${okCount}</b></div>
          <p class="mg-msg">${esc(msg)}</p>
          <div class="mg-rondo-grid">
            ${mates.map((m, i) => `
              <button class="mg-mate${i === activeMate ? ' open' : ''}" data-act="pass" data-arg="${i}">
                ${i === activeMate ? '⚽ ' : ''}${m}
              </button>
            `).join('')}
          </div>
          <div class="mg-actions"><button class="btn" data-act="cancel">SALIR</button></div>
        </div>
      `, {
        pass: (arg) => {
          const hit = Number(arg) === activeMate;
          if (hit) okCount += 1;
          step += 1;
          if (step >= total) {
            finish(Math.round((okCount / total) * 100));
            return;
          }
          activeMate = (activeMate + 1 + Math.floor(Math.random() * 3)) % 4;
          render(hit ? '¡Pase quirúrgico al pie!' : '¡Interceptado! Atención al espacio libre.');
        },
        cancel: () => { clearT(); onFinish(null); },
      }, () => { clearT(); onFinish(null); });
    };
    render();
    return;
  }

  // 5. Control de Resistencia (barra de ritmo — 3 repeticiones en zona verde)
  let rep = 0;
  const totalReps = 3;
  let scoreSum = 0;
  let cursor = 0;
  let dir = 1;
  let sweetLeft = 36;
  const sweetW = 20;

  const renderFitness = (msg = '¡Pulsa dentro de la zona verde (3 series)!') => {
    ui.render('pc-minigame', `
      <div class="mg-wrap">
        <div class="mg-head"><span>🏃 ${esc(drill.name)}</span><b>Serie ${Math.min(rep + 1, totalReps)}/${totalReps}</b></div>
        <p class="mg-msg">${esc(msg)}</p>
        <div class="pc-drill-track">
          <div class="pc-drill-sweet" style="left:${sweetLeft}%;width:${sweetW}%"></div>
          <div class="pc-drill-cursor" id="pc-drill-cursor" style="left:${cursor}%"></div>
        </div>
        <div class="mg-actions">
          <button class="btn go big" data-act="pulse">¡MARCAR RITMO!</button>
          <button class="btn" data-act="cancel">SALIR</button>
        </div>
      </div>
    `, {
      pulse: () => {
        const center = sweetLeft + sweetW * 0.5;
        const dist = Math.abs(cursor - center);
        const repScore = dist <= sweetW * 0.5 ? 98 : Math.max(25, Math.round(92 - dist * 1.6));
        scoreSum += repScore;
        rep += 1;
        if (rep >= totalReps) {
          finish(Math.round(scoreSum / totalReps));
          return;
        }
        sweetLeft = 20 + Math.floor(Math.random() * 52);
        renderFitness(repScore >= 85 ? '¡Ritmo perfecto! Siguiente serie.' : `Serie: ${repScore} pts. ¡Ajusta el timing!`);
      },
      cancel: () => { clearT(); onFinish(null); },
    }, () => { clearT(); onFinish(null); });
  };

  renderFitness();
  timer = setInterval(() => {
    cursor += dir * 3.8;
    if (cursor >= 100) { cursor = 100; dir = -1; }
    if (cursor <= 0) { cursor = 0; dir = 1; }
    const el = ui.root.querySelector('#pc-drill-cursor');
    if (el) el.style.left = `${cursor}%`;
  }, 30);
}
