import { ENEMIES } from './data.js';
import { TILE } from './const.js';

export function makeEnemy(tmpl, game) {
  const def = ENEMIES[tmpl.enemy];
  if (!def) return null;
  const lv = tmpl.lv || def.lv || 1;
  const wl = 1 + Math.floor(((game.ar || 1) - 1) / 4);
  const hp = Math.round(def.hp * (1 + (lv - 1) * 0.12) * (1 + (wl - 1) * 0.1));
  return {
    uid: ++game.uid,
    id: tmpl.id,
    kind: 'enemy',
    enemy: tmpl.enemy,
    name: def.name,
    ai: def.ai,
    shape: def.shape,
    x: tmpl.x,
    y: tmpl.y,
    homeX: tmpl.x,
    homeY: tmpl.y,
    tx: tmpl.tx,
    ty: tmpl.ty,
    r: def.r,
    hp,
    maxHp: hp,
    def: def.def,
    power: def.power,
    lv,
    aggro: def.aggro,
    range: def.range,
    windup: def.windup,
    recover: def.recover,
    atkCd: 0.4 + Math.random(),
    speed: def.speed,
    el: def.el,
    xp: def.xp,
    coins: def.coins,
    respawn: def.respawn,
    hostile: def.hostile !== 0,
    elite: def.elite || 0,
    flying: def.flying || 0,
    shield: def.shield || 0,
    maxShield: def.shield || 0,
    group: tmpl.group || null,
    auraLock: def.auraLock || null,
    aura: def.auraLock ? { el: def.auraLock, g: 4, at: 0 } : null,
    state: 'idle',
    facing: 0,
    phase: Math.random() * 6,
    wander: Math.random() * 2,
    cd: 0,
    dead: false,
  };
}

export function spawnAll(world, game) {
  const list = [];
  for (const t of world.templates) {
    if (t.kind === 'enemy') {
      if (game.dead && game.dead[t.id] > game.clock) continue;
      const e = makeEnemy(t, game);
      if (e) list.push(e);
      continue;
    }
    if ((t.kind === 'node' || t.kind === 'ore') && game.taken && game.taken[t.id] && (game.taken[t.id] === -1 || game.taken[t.id] > game.clock)) {
      continue;
    }
    if (t.kind === 'oculus' && game.taken && game.taken[t.id] === -1) continue;
    if (t.kind === 'wisp' && game.flags && game.flags[t.flag]) continue;
    const e = {
      ...t,
      uid: ++game.uid,
      opened: !!(game.opened && game.opened[t.id]),
      hp: t.hp,
      phase: Math.random() * 6,
      i: 0,
      active: false,
    };
    if (t.kind === 'wisp' && t.points) {
      e.points = t.points.map(([tx, ty]) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE }));
    }
    list.push(e);
  }
  return list;
}

export function spawnOne(world, game, id) {
  const t = world.byId[id];
  if (!t) return null;
  if (t.kind === 'enemy') return makeEnemy(t, game);
  return { ...t, uid: ++game.uid, opened: false, phase: 0, points: t.points };
}
