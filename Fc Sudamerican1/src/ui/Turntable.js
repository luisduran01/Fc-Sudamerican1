// Motor de vista girable 360° ultra-fluido (60/120Hz) con inercia, fricción realista,
// interpolación exponencial independiente de FPS, subpíxel GPU y soporte táctil/ratón/rueda.

const stateStore = new Map();
const rafMap = new Map();

function wrap360(deg) {
  return ((Number(deg) || 0) % 360 + 360) % 360;
}

function shortestDelta(from, to) {
  return ((to - from + 540) % 360) - 180;
}

function viewLabel(deg) {
  const d = Math.round(wrap360(deg)) % 360;
  if (d <= 28 || d >= 332) return 'FRENTE';
  if (d >= 152 && d <= 208) return 'ESPALDA';
  if (d > 28 && d < 152) return 'PERFIL DER.';
  return 'PERFIL IZQ.';
}

function getOrCreateState(id) {
  let st = stateStore.get(id);
  if (!st) {
    st = {
      yaw: 0,
      targetYaw: 0,
      velYaw: 0,
      pitch: 0,
      targetPitch: 0,
      velPitch: 0,
      auto: false,
      autoSpeed: 0,
      dragging: false,
      hasTarget: false,
      lastLabel: '',
      lastSliderInt: -1,
    };
    stateStore.set(id, st);
  }
  return st;
}

export function wrapTurntableHTML(id, frontHTML, backHTML, opts = {}) {
  const compact = !!opts.compact;
  const st = getOrCreateState(id);
  const yaw = wrap360(st.yaw);
  const yawInt = Math.round(yaw) % 360;
  const pitch = Math.max(-18, Math.min(18, st.pitch));
  const badge = `${yawInt}° · ${viewLabel(yawInt)}`;
  const innerStyle = `transform: translateZ(0) rotateX(${pitch.toFixed(2)}deg) rotateY(${yaw.toFixed(2)}deg);`;
  const shinePct = ((yaw / 360) * 100).toFixed(2);
  const shadowX = (Math.sin((yaw * Math.PI) / 180) * -12).toFixed(2);

  return `
    <div class="tt-wrap${compact ? ' tt-compact' : ''}" data-tt-id="${id}">
      <div class="tt-stage" data-tt-stage="${id}" style="--tt-shine:${shinePct}%;--tt-shadow-x:${shadowX}px" title="Arrastra o desliza para girar 360°">
        <div class="tt-card" data-tt-card="${id}" style="${innerStyle}">
          <div class="tt-face tt-front">${frontHTML}</div>
          <div class="tt-face tt-back">${backHTML}</div>
        </div>
        <div class="tt-glare" aria-hidden="true"></div>
        <span class="tt-hint" data-tt-label="${id}">↻ ${badge}</span>
      </div>
      <div class="tt-controls">
        <button type="button" class="tt-btn" data-tt-step="-45" title="Girar -45°" aria-label="Girar izquierda">⟲</button>
        <input type="range" class="tt-slider" data-tt-slider="${id}" min="0" max="360" step="0.5" value="${yaw.toFixed(1)}" aria-label="Ángulo de rotación">
        <button type="button" class="tt-btn" data-tt-step="45" title="Girar +45°" aria-label="Girar derecha">⟳</button>
        <button type="button" class="tt-btn tt-auto${st.auto ? ' on' : ''}" data-tt-auto="${id}" title="Auto-girar 360°" aria-label="Auto-girar">AUTO</button>
        <button type="button" class="tt-btn" data-tt-reset="${id}" title="Volver al frente" aria-label="Restablecer vista">0°</button>
      </div>
    </div>
  `;
}

function getNodes(wrap, id) {
  return {
    card: wrap.querySelector(`[data-tt-card="${id}"]`),
    stage: wrap.querySelector(`[data-tt-stage="${id}"]`),
    label: wrap.querySelector(`[data-tt-label="${id}"]`),
    slider: wrap.querySelector(`[data-tt-slider="${id}"]`),
    autoBtn: wrap.querySelector(`[data-tt-auto="${id}"]`),
  };
}

function applyFrame(nodes, st) {
  const yaw = wrap360(st.yaw);
  const pitch = Math.max(-18, Math.min(18, st.pitch));
  const yawRad = (yaw * Math.PI) / 180;
  // Micro-inclinación y escala sutil de perspectiva para sensación real 3D
  const depthScale = (1 - Math.abs(Math.sin(yawRad)) * 0.045).toFixed(4);
  if (nodes.card) {
    nodes.card.style.transform = `translateZ(0) scale(${depthScale}) rotateX(${pitch.toFixed(2)}deg) rotateY(${yaw.toFixed(2)}deg)`;
  }
  if (nodes.stage) {
    const shine = 50 + Math.sin(yawRad) * 44;
    const shadowX = Math.sin(yawRad) * -12;
    nodes.stage.style.setProperty('--tt-shine', `${shine.toFixed(2)}%`);
    nodes.stage.style.setProperty('--tt-shadow-x', `${shadowX.toFixed(2)}px`);
  }
  const yawInt = Math.round(yaw) % 360;
  const nextLabel = `↻ ${yawInt}° · ${viewLabel(yawInt)}`;
  if (nodes.label && nextLabel !== st.lastLabel) {
    st.lastLabel = nextLabel;
    nodes.label.textContent = nextLabel;
  }
  if (nodes.slider && document.activeElement !== nodes.slider && yawInt !== st.lastSliderInt) {
    st.lastSliderInt = yawInt;
    nodes.slider.value = yaw.toFixed(1);
  }
}

function ensureLoop(root, id) {
  if (rafMap.has(id)) return;
  let last = performance.now();

  const tick = (now) => {
    const wrap = root.querySelector(`[data-tt-id="${id}"]`);
    const st = stateStore.get(id);
    if (!wrap || !st || !wrap.isConnected) {
      rafMap.delete(id);
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    const nodes = getNodes(wrap, id);
    let keepAlive = false;

    if (st.dragging) {
      // Seguimiento sedoso del puntero sin lag ni temblores
      const k = 1 - Math.exp(-26 * dt);
      st.yaw += (st.targetYaw - st.yaw) * k;
      st.pitch += (st.targetPitch - st.pitch) * k;
      keepAlive = true;
    } else if (st.hasTarget) {
      // Deslizamiento suave por camino más corto hacia el ángulo objetivo (botones / rueda)
      const dYaw = shortestDelta(st.yaw, st.targetYaw);
      const dPitch = st.targetPitch - st.pitch;
      const k = 1 - Math.exp(-10.5 * dt);
      st.yaw += dYaw * k;
      st.pitch += dPitch * k;
      if (Math.abs(dYaw) < 0.08 && Math.abs(dPitch) < 0.08) {
        st.yaw = st.targetYaw;
        st.pitch = st.targetPitch;
        st.hasTarget = false;
      } else {
        keepAlive = true;
      }
    } else {
      // Inercia física real tras soltar el arrastre (frenado exponencial)
      if (Math.abs(st.velYaw) > 0.4) {
        st.yaw += st.velYaw * dt;
        const friction = Math.exp(-3.6 * dt);
        st.velYaw *= friction;
        keepAlive = true;
      } else {
        st.velYaw = 0;
      }
      // Retorno suave del cabeceo (tilt vertical) al soltar, como pedestal de vitrina
      if (Math.abs(st.pitch) > 0.06 || Math.abs(st.velPitch) > 0.1) {
        st.pitch += st.velPitch * dt;
        st.velPitch *= Math.exp(-7 * dt);
        const kPitch = 1 - Math.exp(-5.2 * dt);
        st.pitch *= (1 - kPitch);
        keepAlive = true;
      } else {
        st.pitch = 0;
        st.velPitch = 0;
      }
    }

    // Auto-giro con aceleración y desaceleración gradual
    const desiredAutoSpeed = st.auto && !st.dragging ? 46 : 0;
    if (desiredAutoSpeed > 0 || Math.abs(st.autoSpeed) > 0.25) {
      const kAuto = 1 - Math.exp(-5.5 * dt);
      st.autoSpeed += (desiredAutoSpeed - st.autoSpeed) * kAuto;
      st.yaw += st.autoSpeed * dt;
      keepAlive = true;
    } else {
      st.autoSpeed = 0;
    }

    st.yaw = wrap360(st.yaw);
    applyFrame(nodes, st);

    if (keepAlive) {
      rafMap.set(id, requestAnimationFrame(tick));
    } else {
      rafMap.delete(id);
    }
  };

  rafMap.set(id, requestAnimationFrame(tick));
}

export function bindAllTurntables(root) {
  if (!root) return;
  root.querySelectorAll('.tt-wrap[data-tt-id]').forEach((wrap) => {
    const id = wrap.getAttribute('data-tt-id');
    if (!id || wrap.dataset.ttBound === '1') return;
    wrap.dataset.ttBound = '1';

    const st = getOrCreateState(id);
    const nodes = getNodes(wrap, id);

    // Drag con Pointer Events + estimación suave de velocidad para inercia al soltar
    if (nodes.stage) {
      let lastX = 0;
      let lastY = 0;
      let lastTime = 0;

      const onDown = (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        st.dragging = true;
        st.hasTarget = false;
        st.auto = false;
        st.velYaw = 0;
        st.velPitch = 0;
        st.targetYaw = st.yaw;
        st.targetPitch = st.pitch;
        lastX = e.clientX;
        lastY = e.clientY;
        lastTime = performance.now();
        if (nodes.autoBtn) nodes.autoBtn.classList.remove('on');
        nodes.stage.classList.add('dragging');
        try { nodes.stage.setPointerCapture(e.pointerId); } catch (_) {}
        ensureLoop(root, id);
      };

      const onMove = (e) => {
        if (!st.dragging) return;
        const now = performance.now();
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        const dt = Math.max(0.006, (now - lastTime) / 1000);
        lastX = e.clientX;
        lastY = e.clientY;
        lastTime = now;

        const dYaw = dx * 0.85;
        const dPitch = -dy * 0.28;
        st.targetYaw += dYaw;
        st.targetPitch = Math.max(-18, Math.min(18, st.targetPitch + dPitch));

        // Velocidad suavizada (media exponencial) limitada para un giro natural
        const instVy = Math.max(-680, Math.min(680, dYaw / dt));
        const instVp = Math.max(-120, Math.min(120, dPitch / dt));
        st.velYaw = st.velYaw * 0.45 + instVy * 0.55;
        st.velPitch = st.velPitch * 0.5 + instVp * 0.5;
        ensureLoop(root, id);
      };

      const onUp = (e) => {
        if (!st.dragging) return;
        st.dragging = false;
        // Si el dedo estuvo quieto un instante antes de soltar, frena la inercia
        if (performance.now() - lastTime > 90) {
          st.velYaw *= 0.2;
          st.velPitch = 0;
        }
        nodes.stage.classList.remove('dragging');
        try { nodes.stage.releasePointerCapture(e.pointerId); } catch (_) {}
        ensureLoop(root, id);
      };

      nodes.stage.addEventListener('pointerdown', onDown);
      nodes.stage.addEventListener('pointermove', onMove);
      nodes.stage.addEventListener('pointerup', onUp);
      nodes.stage.addEventListener('pointercancel', onUp);

      // Rueda horizontal del trackpad / Shift+rueda para girar suavemente
      nodes.stage.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
          e.preventDefault();
          const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
          st.auto = false;
          if (nodes.autoBtn) nodes.autoBtn.classList.remove('on');
          st.velYaw = 0;
          st.targetYaw = wrap360((st.hasTarget ? st.targetYaw : st.yaw) + delta * 0.42);
          st.targetPitch = st.pitch;
          st.hasTarget = true;
          ensureLoop(root, id);
        }
      }, { passive: false });
    }

    if (nodes.slider) {
      nodes.slider.addEventListener('input', () => {
        st.auto = false;
        st.dragging = false;
        st.velYaw = 0;
        if (nodes.autoBtn) nodes.autoBtn.classList.remove('on');
        st.targetYaw = wrap360(nodes.slider.value);
        st.targetPitch = 0;
        st.hasTarget = true;
        ensureLoop(root, id);
      });
    }

    wrap.querySelectorAll('[data-tt-step]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        st.auto = false;
        st.velYaw = 0;
        if (nodes.autoBtn) nodes.autoBtn.classList.remove('on');
        const step = Number(btn.getAttribute('data-tt-step') || 0);
        const base = st.hasTarget ? st.targetYaw : st.yaw;
        st.targetYaw = wrap360(base + step);
        st.targetPitch = 0;
        st.hasTarget = true;
        ensureLoop(root, id);
      });
    });

    if (nodes.autoBtn) {
      nodes.autoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        st.auto = !st.auto;
        st.hasTarget = false;
        st.velYaw = 0;
        nodes.autoBtn.classList.toggle('on', st.auto);
        ensureLoop(root, id);
      });
    }

    if (nodes.stage && wrap.querySelector(`[data-tt-reset="${id}"]`)) {
      wrap.querySelector(`[data-tt-reset="${id}"]`).addEventListener('click', (e) => {
        e.stopPropagation();
        st.auto = false;
        st.velYaw = 0;
        st.velPitch = 0;
        if (nodes.autoBtn) nodes.autoBtn.classList.remove('on');
        st.targetYaw = 0;
        st.targetPitch = 0;
        st.hasTarget = true;
        ensureLoop(root, id);
      });
    }

    applyFrame(nodes, st);
    if (st.auto || Math.abs(st.velYaw) > 0.4 || st.hasTarget) ensureLoop(root, id);
  });
}

export function setTurntableAngle(root, id, yaw, pitch = 0) {
  const st = getOrCreateState(id);
  st.auto = false;
  st.velYaw = 0;
  st.targetYaw = wrap360(yaw);
  st.targetPitch = Math.max(-18, Math.min(18, pitch));
  st.hasTarget = true;
  if (root) ensureLoop(root, id);
}

export function getTurntableState(id) {
  return getOrCreateState(id);
}

export function updateTurntableFaces(root, id, frontHTML, backHTML) {
  if (!root) return;
  const wrap = root.querySelector(`[data-tt-id="${id}"]`);
  if (!wrap) return;
  const f = wrap.querySelector('.tt-front');
  const b = wrap.querySelector('.tt-back');
  if (f) f.innerHTML = frontHTML;
  if (b) b.innerHTML = backHTML;
}
