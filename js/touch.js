import { screenToWorld } from './render.js';

export const stick = {
  ax: 0, ay: 0, on: false, sprint: false, sight: false, glide: false, aimLock: false,
};

const R = 54;

export function bindTouch(api) {
  const root = document.documentElement;
  const coarse = matchMedia('(pointer: coarse)').matches || matchMedia('(hover: none)').matches;
  if (coarse) root.classList.add('touch-on');
  window.addEventListener('touchstart', () => root.classList.add('touch-on'), { once: true, passive: true });

  const zone = document.getElementById('move-zone');
  const stickEl = document.getElementById('stick');
  const knob = document.getElementById('stick-knob');
  let stickId = null;
  let originX = 0;
  let originY = 0;
  let worldId = null;
  let worldAt = 0;
  let atkId = null;
  let atkAt = 0;
  let atkX = 0;
  let atkY = 0;
  let atkDrag = false;

  function placeStick(x, y) {
    let dx = x - originX;
    let dy = y - originY;
    const mag = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(mag, R);
    dx = dx / mag * clamped;
    dy = dy / mag * clamped;
    stick.ax = dx / R;
    stick.ay = dy / R;
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }

  function endStick(id) {
    if (id != null && id !== stickId) return;
    stickId = null;
    stick.on = false;
    stick.ax = 0;
    stick.ay = 0;
    stickEl.hidden = true;
    knob.style.transform = 'translate(-50%, -50%)';
  }

  zone.addEventListener('pointerdown', (e) => {
    if (stickId != null || (e.button && e.button !== 0)) return;
    e.preventDefault();
    e.stopPropagation();
    api.unlock();
    stickId = e.pointerId;
    originX = e.clientX;
    originY = e.clientY;
    stick.on = true;
    stickEl.hidden = false;
    stickEl.style.left = originX + 'px';
    stickEl.style.top = originY + 'px';
    zone.setPointerCapture(e.pointerId);
    placeStick(e.clientX, e.clientY);
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickId) return;
    placeStick(e.clientX, e.clientY);
  });
  zone.addEventListener('pointerup', (e) => endStick(e.pointerId));
  zone.addEventListener('pointercancel', (e) => endStick(e.pointerId));

  function hold(id, key) {
    const el = document.getElementById(id);
    const down = (e) => {
      if (e.button && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      api.unlock();
      el.setPointerCapture(e.pointerId);
      stick[key] = true;
      el.classList.add('on');
    };
    const up = (e) => {
      stick[key] = false;
      el.classList.remove('on');
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  hold('t-sight', 'sight');
  hold('t-sprint', 'sprint');
  hold('t-glide', 'glide');

  function tap(id, fn) {
    const el = document.getElementById(id);
    el.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      api.unlock();
    });
    el.addEventListener('pointerup', (e) => {
      if (e.button && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      fn();
    });
  }
  tap('t-food', () => { api.pending.food = true; });
  tap('t-skill', () => { api.pending.skill = true; });
  tap('t-burst', () => { api.pending.burst = true; });
  tap('t-dodge', () => { api.pending.dodge = true; });
  tap('t-interact', () => { api.pending.interact = true; });

  const menus = { quest: 'quest', bag: 'bag', party: 'party', map: 'map', pause: 'pause' };
  document.getElementById('touch-menu').addEventListener('pointerup', (e) => {
    const btn = e.target.closest('[data-menu]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const game = api.getGame();
    if (game.mode === 'title' || game.mode === 'talk' || game.mode === 'confirm') return;
    const mode = menus[btn.dataset.menu];
    game.mode = game.mode === mode ? 'play' : mode;
  });
  document.getElementById('touch-menu').addEventListener('pointerdown', (e) => {
    if (e.target.closest('[data-menu]')) {
      e.preventDefault();
      e.stopPropagation();
      api.unlock();
    }
  });

  const atk = document.getElementById('t-attack');
  atk.addEventListener('pointerdown', (e) => {
    if (atkId != null || (e.button && e.button !== 0)) return;
    e.preventDefault();
    e.stopPropagation();
    api.unlock();
    atkId = e.pointerId;
    atkAt = performance.now();
    atkX = e.clientX;
    atkY = e.clientY;
    atkDrag = false;
    atk.setPointerCapture(e.pointerId);
    atk.classList.add('on');
  });
  atk.addEventListener('pointermove', (e) => {
    if (e.pointerId !== atkId) return;
    const dx = e.clientX - atkX;
    const dy = e.clientY - atkY;
    if (Math.hypot(dx, dy) < 16) return;
    atkDrag = true;
    stick.aimLock = true;
    const m = Math.hypot(dx, dy);
    const p = api.getGame().player;
    api.setAim(p.x + (dx / m) * 110, p.y + (dy / m) * 110);
  });
  function endAtk(e, fire) {
    if (e.pointerId !== atkId) return;
    atkId = null;
    stick.aimLock = worldId != null;
    atk.classList.remove('on');
    if (!fire || api.getGame().mode !== 'play') return;
    if (atkDrag) api.holdAim();
    if (performance.now() - atkAt > 280) api.pending.charge = true;
    else api.pending.na = true;
  }
  atk.addEventListener('pointerup', (e) => endAtk(e, true));
  atk.addEventListener('pointercancel', (e) => endAtk(e, true));

  const prompt = document.getElementById('prompt');
  prompt.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  prompt.addEventListener('pointerup', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const game = api.getGame();
    if (game.mode === 'play' && game.prompt) api.pending.interact = true;
  });

  const mini = document.getElementById('minimap');
  mini.addEventListener('pointerup', (e) => {
    if (!root.classList.contains('touch-on')) return;
    const game = api.getGame();
    if (game.mode !== 'play') return;
    e.preventDefault();
    e.stopPropagation();
    game.mode = 'map';
  });

  window.addEventListener('pointerdown', (e) => {
    api.unlock();
    if (api.onUi(e)) return;
    if (e.pointerType === 'mouse' && e.button === 2) {
      if (api.getGame().mode === 'play') api.pending.dodge = true;
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (api.getGame().mode !== 'play') return;
    if (worldId != null) return;
    worldId = e.pointerId;
    worldAt = performance.now();
    stick.aimLock = true;
    aimFromEvent(e);
    const view = document.getElementById('view');
    try { view.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    if (e.pointerType !== 'mouse' && e.cancelable) e.preventDefault();
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      aimFromEvent(e);
      return;
    }
    if (e.pointerId === worldId) aimFromEvent(e);
  });
  window.addEventListener('pointerup', (e) => {
    if (e.pointerId !== worldId) return;
    const held = performance.now() - worldAt;
    worldId = null;
    stick.aimLock = atkId != null;
    if (api.onUi(e) || api.getGame().mode !== 'play') return;
    aimFromEvent(e);
    api.holdAim();
    if (held > 280) api.pending.charge = true;
    else api.pending.na = true;
  });
  window.addEventListener('pointercancel', (e) => {
    if (e.pointerId === worldId) {
      worldId = null;
      stick.aimLock = atkId != null;
    }
    endStick(e.pointerId);
  });

  function aimFromEvent(e) {
    const canvas = document.getElementById('view');
    const r = canvas.getBoundingClientRect();
    const w = screenToWorld(api.getGame(), e.clientX - r.left, e.clientY - r.top);
    api.setAim(w.x, w.y);
  }
}
