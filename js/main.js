import { render, screenToWorld } from './render.js';
import { update, switchTo, advanceTalk, chooseTalk } from './sim.js';
import { titleShell, newGame, loadGame, hasSave, persist, loadSettings } from './save.js';
import { unlock, pull } from './audio.js';
import { mount, sync } from './ui.js';
import { toast } from './items.js';

const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d');
const keys = new Set();
const pending = { dodge: false, na: false, charge: false, skill: false, burst: false, interact: false, food: false, switchTo: 0 };

let game = titleShell(loadSettings());
let aimx = 0;
let aimy = 0;
let aimed = false;
let spaceAt = 0;
let lmbAt = 0;
let lmbOn = false;
let dead = false;

function resize() {
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  game.view.w = w;
  game.view.h = h;
  game.view.dpr = dpr;
}

function onUi(e) {
  const t = e.target;
  return t instanceof Element && !!t.closest('#overlay,#talk,#title,#fatal,#hud');
}

function flush() {
  const i = game.input;
  i.aimx = aimx;
  i.aimy = aimy;
  if (game.mode !== 'play') {
    i.ax = 0;
    i.ay = 0;
    i.sprint = false;
    i.sight = false;
    i.glideHold = false;
    i.dodge = false;
    i.na = false;
    i.charge = false;
    i.skill = false;
    i.burst = false;
    i.interact = false;
    i.food = false;
    i.switchTo = 0;
    pending.dodge = pending.na = pending.charge = pending.skill = pending.burst = pending.interact = pending.food = false;
    pending.switchTo = 0;
    return;
  }
  const left = keys.has('a') || keys.has('arrowleft');
  const right = keys.has('d') || keys.has('arrowright');
  const up = keys.has('w') || keys.has('arrowup');
  const down = keys.has('s') || keys.has('arrowdown');
  i.ax = (right ? 1 : 0) - (left ? 1 : 0);
  i.ay = (down ? 1 : 0) - (up ? 1 : 0);
  i.sprint = keys.has('shift');
  i.sight = keys.has('g');
  if (keys.has('space') && spaceAt && performance.now() - spaceAt > 160) i.glideHold = true;
  else i.glideHold = false;
  i.dodge = pending.dodge;
  i.na = pending.na;
  i.charge = pending.charge;
  i.skill = pending.skill;
  i.burst = pending.burst;
  i.interact = pending.interact;
  i.food = pending.food;
  i.switchTo = pending.switchTo;
  pending.dodge = pending.na = pending.charge = pending.skill = pending.burst = pending.interact = pending.food = false;
  pending.switchTo = 0;
}

function keyName(e) {
  if (e.key === ' ') return 'space';
  return e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
}

const MENU = { b: 'bag', c: 'party', l: 'quest', m: 'map' };

function onKeyDown(e) {
  unlock();
  const name = keyName(e);
  if (name === ' ' || name.startsWith('arrow')) e.preventDefault();
  if (e.repeat) {
    keys.add(name);
    return;
  }
  keys.add(name);
  if (game.mode === 'talk') {
    if (name === 'escape') {
      if (game.talk && game.talk.choices) return;
      advanceTalk(game);
      return;
    }
    if (name === 'space' || name === 'enter' || name === 'f') {
      if (game.talk && game.talk.choices) return;
      advanceTalk(game);
      return;
    }
    if (game.talk && game.talk.choices && name >= '1' && name <= '9') {
      chooseTalk(game, Number(name) - 1);
    }
    return;
  }
  if (name === 'escape') {
    if (game.mode === 'title') return;
    if (game.mode === 'play') game.mode = 'pause';
    else if (game.mode === 'pause') game.mode = 'play';
    else if (game.mode === 'help') game.mode = game.helpFrom || (game.party.length ? 'play' : 'title');
    else if (game.mode === 'confirm') game.mode = 'title';
    else game.mode = 'play';
    return;
  }
  if (MENU[name] && game.mode !== 'title' && game.mode !== 'confirm') {
    game.mode = game.mode === MENU[name] ? 'play' : MENU[name];
    return;
  }
  if (game.mode !== 'play') return;
  if (name === 'space') spaceAt = performance.now();
  else if (name === 'e') pending.skill = true;
  else if (name === 'q') pending.burst = true;
  else if (name === 'f') pending.interact = true;
  else if (name === 'r') pending.food = true;
  else if (name >= '1' && name <= '4') pending.switchTo = Number(name);
}

function onKeyUp(e) {
  const name = keyName(e);
  keys.delete(name);
  if (name === 'shift') keys.delete('shift');
  if (name !== 'space') return;
  const held = spaceAt ? performance.now() - spaceAt : 0;
  spaceAt = 0;
  if (game.mode === 'play' && held < 200 && held > 0) pending.dodge = true;
}

mount({
  get: () => game,
  newGame() {
    if (hasSave() && game.mode !== 'confirm') {
      game.mode = 'confirm';
      return;
    }
    game = newGame(game.settings);
    aimed = false;
  },
  confirmNew() {
    game = newGame(game.settings);
    aimed = false;
  },
  continue() {
    const next = loadGame();
    if (next) {
      game = next;
      aimed = false;
    }
  },
  help() {
    game.helpFrom = game.mode;
    game.mode = 'help';
  },
  close() {
    if (game.mode === 'help') game.mode = game.helpFrom || (game.party.length ? 'play' : 'title');
    else if (game.mode === 'confirm') game.mode = 'title';
    else if (game.mode !== 'title') game.mode = 'play';
  },
  save() {
    persist(game);
    toast(game, '记下了');
  },
  title() {
    const settings = game.settings;
    if (game.party.length) persist(game);
    game = titleShell(settings);
    aimed = false;
  },
  switch(index) { switchTo(game, index); },
  note(text) { toast(game, text); },
});

window.addEventListener('keydown', onKeyDown);
window.addEventListener('keyup', onKeyUp);
window.addEventListener('resize', resize);
window.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  const w = screenToWorld(game, e.clientX - r.left, e.clientY - r.top);
  aimx = w.x;
  aimy = w.y;
  aimed = true;
});
window.addEventListener('mousedown', (e) => {
  unlock();
  if (e.button === 2) {
    if (game.mode === 'play' && !onUi(e)) pending.dodge = true;
    return;
  }
  if (e.button !== 0 || onUi(e) || game.mode !== 'play') return;
  lmbAt = performance.now();
  lmbOn = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button !== 0 || !lmbOn) return;
  lmbOn = false;
  if (game.mode !== 'play') return;
  if (performance.now() - lmbAt > 280) pending.charge = true;
  else pending.na = true;
});
window.addEventListener('pointerdown', () => unlock());

resize();
let last = performance.now();

function frame(now) {
  if (dead) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  try {
    if (!aimed) {
      aimx = game.player.x + 48;
      aimy = game.player.y;
    }
    flush();
    update(game, dt);
    pull(game);
    render(game, ctx);
    sync(game);
  } catch (err) {
    dead = true;
    const el = document.getElementById('fatal');
    el.hidden = false;
    el.textContent = '出错了\n' + (err && err.stack ? err.stack : err);
    console.error(err);
    return;
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
