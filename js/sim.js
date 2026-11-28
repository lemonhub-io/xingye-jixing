import { TILE, DAY, CHUNK, COLS } from './const.js';
import { CHARS, ENEMIES, isNight } from './data.js';
import { T, tileAt, regionAt, musicFor, buildDomain } from './world.js';
import { clamp, dist, angNorm } from './util.js';
import {
  activeChar, refreshStats, sfx, toast, grantXp, grantAr, applyPayload, tryUseFirstFood,
  makeArtifact, makeMat, addItem, rollChest,
} from './items.js';
import { makeEnemy, spawnOne } from './spawn.js';
import {
  damageEnemy, hurtPlayer, tickAura, tickDots, applyAura, spark, floatText,
} from './combat.js';
import { onEvent, scriptFor, tracker } from './quests.js';
import { persist } from './save.js';

const CHUNKS_X = Math.ceil(COLS / CHUNK);

export function visibleEnt(game, e) {
  if (!e) return false;
  if (e.hideUntil && !game.flags[e.hideUntil]) return false;
  if (e.nightOnly && !isNight(game.hour)) return false;
  if (e.kind === 'wisp' && e.flag && game.flags[e.flag]) return false;
  if (e.dead && e.dying == null) return false;
  return true;
}

export function currentMap(game) {
  return game.map || game.world;
}

function consume(game) {
  const i = game.input;
  i.dodge = false;
  i.na = false;
  i.charge = false;
  i.skill = false;
  i.burst = false;
  i.interact = false;
  i.food = false;
  i.switchTo = 0;
}

export function update(game, dt) {
  dt = Math.min(0.033, Math.max(0, dt));
  ageCosmetic(game, dt);
  if (game.hitstop > 0 && game.mode === 'play') {
    game.hitstop -= dt;
    game.cam.shake = Math.max(0, game.cam.shake - dt * 14);
    consume(game);
    return;
  }
  if (game.mode === 'title' || (game.mode === 'help' && game.party.length === 0)) {
    updateTitle(game, dt);
    consume(game);
    return;
  }
  if (game.mode !== 'play') {
    game.cam.shake = Math.max(0, game.cam.shake - dt * 14);
    consume(game);
    return;
  }
  game.clock += dt;
  game.hour = (game.hour + (dt * 24) / DAY) % 24;
  if (game.domainCd > 0) game.domainCd = Math.max(0, game.domainCd - dt);
  refreshStats(game);
  for (const b of game.buffs) b.t -= dt;
  game.buffs = game.buffs.filter((b) => b.t > 0);
  const p = game.player;
  if (p.infuse) {
    p.infuse.t -= dt;
    if (p.infuse.t <= 0) p.infuse = null;
  }
  for (const id of game.party) {
    const ch = game.roster[id];
    if (ch.skillCd > 0) ch.skillCd -= dt;
  }
  if (p.shield > 0) p.shield = Math.max(0, p.shield - 12 * dt);
  if (p.iframes > 0) p.iframes -= dt;
  if (p.switchCd > 0) p.switchCd -= dt;
  if (p.fireCd > 0) p.fireCd -= dt;
  if (p.markCd > 0) p.markCd -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;
  tickAura(p, dt);

  reveal(game);
  updateRegion(game);
  updateWeather(game);
  handleActions(game);
  updateAction(game, dt);
  updateMove(game, dt);
  updateFields(game, dt);
  updateProjectiles(game, dt);
  updateHitboxes(game, dt);
  updateDelayed(game, dt);
  updateCores(game, dt);
  updateEnemies(game, dt);
  updateWisps(game, dt);
  updateOrbs(game, dt);
  updatePuzzles(game, dt);
  updateTimers(game);
  updateDomain(game, dt);
  updatePrompt(game);
  game.track = tracker(game);
  updateCamera(game, dt);
  updateAmbient(game, dt);
  updateCombo(game, dt);
  updateTips(game, dt);
  updateNight(game);
  flushEvents(game);
  game.autosave += dt;
  if (game.autosave > 20) {
    game.autosave = 0;
    persist(game);
  }
  consume(game);
}

function ageCosmetic(game, dt) {
  for (const f of game.floats) f.t += dt;
  game.floats = game.floats.filter((f) => f.t < f.life);
  for (const t of game.toasts) t.t += dt;
  game.toasts = game.toasts.filter((t) => t.t < t.life);
  if (game.banner) {
    game.banner.t += dt;
    if (game.banner.t > 2.6) game.banner = null;
  }
  for (const p of game.particles) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.g || 0) * dt;
  }
  game.particles = game.particles.filter((p) => p.t < p.life);
  const tr = game.player.trail;
  for (const s of tr) s.t += dt;
  game.player.trail = tr.filter((s) => s.t < 0.28);
}

function updateTitle(game, dt) {
  game.panT += dt;
  const pts = [
    [78, 93], [118, 60], [112, 46], [230, 94], [270, 34], [96, 200], [300, 186], [78, 93],
  ];
  const seg = 16;
  const u = (game.panT % (seg * pts.length)) / seg;
  const i = Math.floor(u) % pts.length;
  const f = u - Math.floor(u);
  const a = pts[i];
  const b = pts[(i + 1) % pts.length];
  const ease = f * f * (3 - 2 * f);
  game.cam.x = ((a[0] + (b[0] - a[0]) * ease) + 0.5) * TILE;
  game.cam.y = ((a[1] + (b[1] - a[1]) * ease) + 0.5) * TILE;
  game.hour = 17.4 + Math.sin(game.panT * 0.08) * 0.25;
  updateAmbient(game, dt);
  for (const bird of game.birds) stepBird(game, bird, dt);
}

function handleActions(game) {
  const i = game.input;
  if (i.dodge) tryDodge(game);
  else if (i.skill) trySkill(game);
  else if (i.burst) tryBurst(game);
  else if (i.charge) tryCharge(game);
  else if (i.na) tryNa(game);
  if (i.food) tryUseFirstFood(game);
  if (i.switchTo) switchTo(game, i.switchTo - 1);
  if (i.interact) interact(game);
}

function facingDir(game) {
  const p = game.player;
  const i = game.input;
  if (Math.abs(i.ax) + Math.abs(i.ay) > 0.1) return Math.atan2(i.ay, i.ax);
  return p.aim || p.facing || 0;
}

function tryDodge(game) {
  const p = game.player;
  if (p.glide || p.stamina < 16 || p.stamLock) {
    sfx(game, 'fail');
    return;
  }
  p.action = { type: 'dodge', t: 0, dur: 0.24, dir: facingDir(game) };
  p.stamina -= 16;
  p.stamCd = 0.7;
  p.iframes = Math.max(p.iframes, 0.2);
  sfx(game, 'dash');
}

function elementNow(game, ch, base) {
  if (!base && game.player.infuse) return game.player.infuse.el;
  return base || (game.player.infuse ? game.player.infuse.el : 'phys');
}

function tryNa(game) {
  const p = game.player;
  if (p.glide) return;
  if (p.action && (p.action.type === 'dodge' || p.action.type === 'dash' || p.action.type === 'skill' || p.action.type === 'burst')) return;
  const ch = activeChar(game);
  if (!ch || ch.hp <= 0) return;
  const def = CHARS[ch.id];
  p.action = { type: 'na', t: 0, dur: def.na.dur, i: 0 };
}

function tryCharge(game) {
  const p = game.player;
  const ch = activeChar(game);
  if (!ch || ch.hp <= 0 || p.glide) return;
  if (p.stamina < 18 || p.stamLock) {
    sfx(game, 'fail');
    return;
  }
  const def = CHARS[ch.id];
  p.action = { type: 'charge', t: 0, dur: def.charge.dur, fired: false };
  p.stamina -= def.charge.stamina;
  p.stamCd = 0.6;
}

function trySkill(game) {
  const p = game.player;
  const ch = activeChar(game);
  if (!ch || ch.hp <= 0 || p.glide) return;
  const def = CHARS[ch.id];
  if (ch.skillCd > 0) {
    sfx(game, 'fail');
    return;
  }
  if (def.skill.mark) {
    const aim = nearestEnemy(game, game.input.aimx, game.input.aimy, 220);
    if (!aim) {
      sfx(game, 'fail');
      return;
    }
    aim.mark = { t: 8 };
    spark(game, aim.x, aim.y, '#c9a0e6', 10, 90);
    toast(game, '标记');
  }
  ch.skillCd = def.skill.cd;
  ch.energy = Math.min(100, ch.energy + (def.skill.energy || 10) * (1 + ch.stats.er));
  sfx(game, 'skill');
  if (def.skill.dash) {
    p.action = { type: 'dash', t: 0, dur: def.skill.dur, dir: p.aim, dist: def.skill.dash, acc: 0 };
    p.iframes = Math.max(p.iframes, 0.12);
    return;
  }
  if (def.skill.heal) {
    game.fields.push({ kind: 'heal', x: p.x, y: p.y, r: def.skill.r, t: 6, tick: 0.2 });
    burstHit(game, ch, def.element, def.skill.mult, def.skill.r, true);
  }
  if (def.skill.shield) {
    const s = ch.stats;
    p.shield = Math.min(s.hpMax * 0.85, Math.max(p.shield, s.hpMax * 0.16 + s.def * 0.9));
    const max = 160;
    let x = game.input.aimx;
    let y = game.input.aimy;
    const d = dist(p.x, p.y, x, y) || 1;
    if (d > max) {
      x = p.x + ((x - p.x) / d) * max;
      y = p.y + ((y - p.y) / d) * max;
    }
    game.entities = game.entities.filter((e) => e.kind !== 'pillar');
    game.entities.push({ uid: ++game.uid, kind: 'pillar', x, y, r: 15, t: 18, hp: 260 });
    spark(game, x, y, '#e0b15a', 12, 70);
  }
  if (def.skill.slam) {
    p.action = { type: 'skill', t: 0, dur: def.skill.dur, fired: false, slam: true };
    return;
  }
  p.action = { type: 'skill', t: 0, dur: def.skill.dur || 0.25, fired: true };
}

function tryBurst(game) {
  const p = game.player;
  const ch = activeChar(game);
  if (!ch || ch.hp <= 0 || p.glide) return;
  const def = CHARS[ch.id];
  if (ch.energy < def.burst.cost) {
    sfx(game, 'fail');
    p.burstFail = 0.25;
    return;
  }
  ch.energy -= def.burst.cost;
  sfx(game, 'burst');
  game.cam.shake = Math.max(game.cam.shake, 6);
  game.hitstop = Math.max(game.hitstop, 0.05);
  p.action = { type: 'burst', t: 0, dur: def.burst.dur, fired: false };
  if (def.burst.field) {
    game.fields.push({ kind: 'gust', x: p.x, y: p.y, r: 110, t: def.burst.field, tick: 0.3 });
  }
  if (def.burst.infuse) p.infuse = { el: def.element, t: def.burst.infuse };
  if (def.burst.healPct) {
    for (const id of game.party) {
      const c = game.roster[id];
      if (c.hp <= 0) continue;
      c.hp = Math.min(c.stats.hpMax, c.hp + c.stats.hpMax * def.burst.healPct);
    }
    spark(game, p.x, p.y, '#9fd4ea', 16, 80);
  }
  if (def.burst.storm) {
    for (let i = 0; i < def.burst.storm; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rd = 30 + Math.random() * 100;
      game.delayed.push({
        t: 0.25 + i * 0.22,
        x: p.x + Math.cos(ang) * rd,
        y: p.y + Math.sin(ang) * rd,
        r: 34,
        element: 'volt',
        mult: def.burst.mult,
        ch,
      });
    }
  }
  if (def.id === 'li') {
    p.shield = Math.min(ch.stats.hpMax * 0.9, p.shield + ch.stats.def * 1.4);
  }
}

export function switchTo(game, index) {
  if (index < 0 || index >= game.party.length || index === game.active) return;
  const p = game.player;
  if (p.switchCd > 0) return;
  const id = game.party[index];
  const ch = game.roster[id];
  if (!ch || ch.hp <= 0) {
    toast(game, '已经力竭');
    return;
  }
  game.active = index;
  p.switchCd = 0.65;
  p.iframes = Math.max(p.iframes, 0.22);
  p.action = null;
  p.infuse = null;
  spark(game, p.x, p.y, '#f4efe4', 8, 60);
  sfx(game, 'ui');
}

function updateAction(game, dt) {
  const p = game.player;
  const a = p.action;
  p.override = null;
  if (!a) return;
  const ch = activeChar(game);
  const def = CHARS[ch.id];
  a.t += dt;
  if (a.type === 'dodge') {
    const sp = 430;
    p.override = { vx: Math.cos(a.dir) * sp, vy: Math.sin(a.dir) * sp };
    p.trail.push({ x: p.x, y: p.y, t: 0 });
  } else if (a.type === 'dash') {
    const sp = a.dist / a.dur;
    p.override = { vx: Math.cos(a.dir) * sp, vy: Math.sin(a.dir) * sp };
    a.acc += dt;
    p.trail.push({ x: p.x, y: p.y, t: 0 });
    if (a.acc > 0.05) {
      a.acc = 0;
      spawnHit(game, p.x, p.y, 36, ch, { mult: def.skill.mult, element: def.element, skill: true, kb: 40 });
    }
  } else if (a.type === 'na') {
    const hits = def.na.hits;
    while (a.i < hits.length && a.t >= hits[a.i].t) {
      const h = hits[a.i];
      firePlayerHit(game, ch, h, false);
      a.i += 1;
    }
  } else if (a.type === 'charge' && !a.fired && a.t >= def.charge.hitT) {
    a.fired = true;
    firePlayerHit(game, ch, def.charge, true);
  } else if (a.type === 'skill' && a.slam && !a.fired && a.t >= def.skill.dur * 0.62) {
    a.fired = true;
    spawnHit(game, p.x, p.y, def.skill.r, ch, { mult: def.skill.mult, element: def.element, skill: true, heavy: true, kb: 90 });
    game.cam.shake = Math.max(game.cam.shake, 5);
  } else if (a.type === 'burst' && !a.fired && a.t >= (def.burst.hitT || 0.2)) {
    a.fired = true;
    if (!def.burst.storm) {
      burstHit(game, ch, def.element, def.burst.mult, def.burst.r || 80, true);
    }
  }
  if (a.t >= a.dur) p.action = null;
}

function infused(game, ch) {
  if (game.player.infuse) return { element: game.player.infuse.el, infused: true };
  return { element: 'phys', infused: false };
}

function firePlayerHit(game, ch, h, charged) {
  const p = game.player;
  const inf = infused(game, ch);
  const element = inf.infused ? inf.element : 'phys';
  if (h.proj) {
    const sp = charged ? 340 : 280;
    const ang = p.aim;
    game.projectiles.push({
      x: p.x + Math.cos(ang) * 16,
      y: p.y + Math.sin(ang) * 16,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      r: charged ? 12 : 8,
      life: 1.3,
      team: 'ally',
      homing: CHARS[ch.id].weapon === 'catalyst',
      ch,
      spec: { mult: h.mult, element: inf.infused ? element : CHARS[ch.id].element, skill: false, infused: inf.infused || CHARS[ch.id].weapon !== 'sword', weapon: CHARS[ch.id].weapon, heavy: charged },
      hit: new Set(),
    });
    if (!inf.infused && CHARS[ch.id].weapon !== 'bow' && CHARS[ch.id].weapon !== 'catalyst') {
      /* element comes from character for catalysts always */
    }
    sfx(game, 'hit');
    return;
  }
  const x = p.x + Math.cos(p.aim) * (h.reach || 20);
  const y = p.y + Math.sin(p.aim) * (h.reach || 20);
  const el = inf.infused ? inf.element : 'phys';
  spawnHit(game, x, y, h.r || 34, ch, {
    mult: h.mult,
    element: el,
    infused: inf.infused,
    heavy: charged,
    weapon: CHARS[ch.id].weapon,
    kb: charged ? 70 : 24,
  });
  sfx(game, 'hit');
}

function burstHit(game, ch, element, mult, r, isBurst) {
  const p = game.player;
  spawnHit(game, p.x, p.y, r, ch, { mult, element, burst: isBurst, skill: !isBurst, kb: 80, heavy: true });
}

function spawnHit(game, x, y, r, ch, spec) {
  game.hitboxes.push({ x, y, r, life: 0.09, ch, spec, hit: new Set() });
}

function updateMove(game, dt) {
  const p = game.player;
  const i = game.input;
  const map = currentMap(game);
  const tile = tileAt(map, p.x, p.y);
  const swimming = tile === T.WATER && !p.glide;
  const root = p.action && (p.action.type === 'dodge' || p.action.type === 'dash');
  if (!root && i.glideHold && p.stamina > 0 && !p.stamLock && !p.action) {
    p.glide = true;
  }
  if (!i.glideHold || p.stamina <= 0) p.glide = false;
  let vx = 0;
  let vy = 0;
  if (p.override) {
    vx = p.override.vx;
    vy = p.override.vy;
  } else {
    let sp = 118;
    const moving = Math.abs(i.ax) + Math.abs(i.ay) > 0.1;
    if (moving) game.flags.moved = 1;
    if (p.glide) sp = 220;
    else if (swimming) sp = 96;
    else if (tile === T.SHALLOW) sp = 100;
    else if (i.sprint && moving && !p.stamLock && p.stamina > 0 && !p.action) sp = 205;
    if (p.action && p.action.type === 'na') sp *= 0.55;
    else if (p.action && (p.action.type === 'skill' || p.action.type === 'burst' || p.action.type === 'charge')) sp *= 0.4;
    const len = Math.hypot(i.ax, i.ay) || 1;
    if (moving && !root) {
      vx = (i.ax / len) * sp;
      vy = (i.ay / len) * sp;
    }
    if (i.sprint && moving && !p.glide && !swimming && !p.stamLock && p.stamina > 0 && !p.action) {
      p.stamina -= 26 * dt;
      p.stamCd = 0.75;
    }
  }
  if (swimming) {
    p.stamina -= 20 * dt;
    p.stamCd = 0.5;
    if (p.stamina <= 0) {
      const ch = activeChar(game);
      ch.hp -= 10 * dt;
      if (!game.tips.drown) {
        game.tips.drown = 1;
        toast(game, '力气用尽了');
      }
      if (ch.hp <= 0) {
        ch.hp = 0;
        game.events.push('down');
      }
    }
  } else if (p.glide) {
    p.stamina -= 30 * dt;
    p.stamCd = 0.4;
  }
  if (p.stamina < 0) p.stamina = 0;
  if (p.stamina <= 0) p.stamLock = 1;
  if (p.stamLock && p.stamina > 20) p.stamLock = 0;
  if (p.stamCd > 0) p.stamCd -= dt;
  else if (!swimming && !p.glide) p.stamina = Math.min(p.staminaMax, p.stamina + 22 * dt);

  const flying = p.glide || (p.action && p.action.type === 'dash');
  const nx = p.x + vx * dt;
  const ny = p.y + vy * dt;
  if (!blocked(game, nx, p.y, p.r, flying)) p.x = nx;
  if (!blocked(game, p.x, ny, p.r, flying)) p.y = ny;
  if (Math.hypot(vx, vy) > 20) {
    p.facing = Math.atan2(vy, vx);
    p.walk += dt * (p.glide ? 2 : 10);
    if (!p.glide && !swimming && game.flags.step !== 1) {
      game.flags.step = (game._step || 0) + dt;
      game._step = (game._step || 0) + dt;
      if (game._step > 0.28) {
        game._step = 0;
        game.particles.push({ x: p.x, y: p.y + 6, vx: 0, vy: -8, life: 0.3, t: 0, color: 'rgba(80,60,40,.4)', r: 3, g: 0 });
      }
    }
  }
  const aim = Math.atan2(i.aimy - p.y, i.aimx - p.x);
  if (Number.isFinite(aim)) p.aim = aim;
  p.lift += ((p.glide ? 14 : 0) - p.lift) * Math.min(1, dt * 8);

  const nowTile = tileAt(map, p.x, p.y);
  if (!p.glide && nowTile !== T.WATER && nowTile !== T.GAP && nowTile !== T.WALL) {
    p.lastSafeX = p.x;
    p.lastSafeY = p.y;
  }
  if (!p.glide && nowTile === T.GAP) {
    hurtPlayer(game, 22, 'phys', null);
    p.x = p.lastSafeX;
    p.y = p.lastSafeY;
    p.iframes = 0.4;
  }
  if (game.weather === 'rain') {
    p.wetT -= dt;
    if (p.wetT <= 0) {
      p.wetT = 1.8;
      applyAura(p, 'tide', 0.5, game.clock);
    }
  }
}

function blocked(game, x, y, r, flying) {
  const map = currentMap(game);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const t = tileAt(map, x + Math.cos(a) * r, y + Math.sin(a) * r);
    if (t === T.WALL) return true;
    if (t === T.GAP && !flying) return true;
  }
  if (game.scene === 'over' && game.world) {
    for (const tr of game.world.trees) {
      if (dist(tr.x, tr.y, x, y) < r + (tr.cr || 0)) return true;
    }
  }
  for (const e of game.entities) {
    if (e.kind === 'pillar' && dist(e.x, e.y, x, y) < r + e.r) return true;
    if (e.kind === 'mill' && dist(e.x, e.y, x, y) < r + 12) return true;
  }
  return false;
}

function updateFields(game, dt) {
  const p = game.player;
  for (const f of game.fields) {
    f.t -= dt;
    f.tick -= dt;
    if (f.tick > 0) continue;
    f.tick = 1;
    if (f.kind === 'heal') {
      for (const id of game.party) {
        const c = game.roster[id];
        if (c.hp <= 0) continue;
        if (id === activeChar(game).id && dist(p.x, p.y, f.x, f.y) > f.r) continue;
        const amount = c.stats.hpMax * (0.045 + c.stats.heal * 0.2);
        c.hp = Math.min(c.stats.hpMax, c.hp + amount);
      }
      for (const e of game.entities) {
        if (e.kind === 'enemy' && !e.dead && dist(e.x, e.y, f.x, f.y) < f.r) applyAura(e, 'tide', 1, game.clock);
      }
    } else if (f.kind === 'gust') {
      const ch = activeChar(game);
      for (const e of game.entities) {
        if (e.kind !== 'enemy' || e.dead || dist(e.x, e.y, f.x, f.y) > f.r) continue;
        damageEnemy(game, e, { mult: 0.45, element: 'gust', skill: true, burst: true }, ch);
      }
    }
  }
  game.fields = game.fields.filter((f) => f.t > 0);
  for (const e of game.entities) if (e.kind === 'pillar') e.t -= dt;
  game.entities = game.entities.filter((e) => e.kind !== 'pillar' || e.t > 0);
}

function updateProjectiles(game, dt) {
  const p = game.player;
  for (const pr of game.projectiles) {
    pr.life -= dt;
    if (pr.homing) {
      const tgt = nearestEnemy(game, pr.x, pr.y, 240);
      if (tgt) {
        const want = Math.atan2(tgt.y - pr.y, tgt.x - pr.x);
        const cur = Math.atan2(pr.vy, pr.vx);
        const turn = clamp(angNorm(want - cur), -4 * dt, 4 * dt);
        const sp = Math.hypot(pr.vx, pr.vy);
        const ang = cur + turn;
        pr.vx = Math.cos(ang) * sp;
        pr.vy = Math.sin(ang) * sp;
      }
    }
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    const t = tileAt(currentMap(game), pr.x, pr.y);
    if (t === T.WALL) pr.life = 0;
    if (pr.team === 'foe') {
      if (dist(pr.x, pr.y, p.x, p.y) < pr.r + p.r) {
        hurtPlayer(game, pr.dmg, pr.element, pr);
        pr.life = 0;
      }
    } else {
      for (const e of game.entities) {
        const hittable = e.kind === 'enemy' || e.kind === 'monument' || e.kind === 'brazier' || e.kind === 'flower' || e.kind === 'ore' || e.kind === 'crate' || e.kind === 'core';
        if (!hittable || e.dead || pr.hit.has(e.uid)) continue;
        if (dist(e.x, e.y, pr.x, pr.y) > pr.r + (e.r || 14)) continue;
        pr.hit.add(e.uid);
        damageEnemy(game, e, pr.spec, pr.ch);
        if (e.break) e._gone = 1;
        pr.life = 0;
        break;
      }
    }
  }
  game.projectiles = game.projectiles.filter((pr) => pr.life > 0);
}

function updateHitboxes(game, dt) {
  for (const h of game.hitboxes) {
    h.life -= dt;
    for (const e of game.entities) {
      if (e.dead || h.hit.has(e.uid)) continue;
      const kindOk = e.kind === 'enemy' || e.kind === 'ore' || e.kind === 'crate' || e.kind === 'monument' || e.kind === 'brazier' || e.kind === 'flower' || e.kind === 'core';
      if (!kindOk) continue;
      if (dist(e.x, e.y, h.x, h.y) > h.r + (e.r || 14)) continue;
      h.hit.add(e.uid);
      damageEnemy(game, e, { ...h.spec, x: h.x, y: h.y }, h.ch);
      if (e.break) e._gone = 1;
    }
  }
  game.hitboxes = game.hitboxes.filter((h) => h.life > 0);
  for (const e of game.entities) if (e._gone) breakProp(game, e);
  game.entities = game.entities.filter((e) => !e._gone);
}

function breakProp(game, e) {
  if (e.kind === 'ore') {
    addItem(game, makeMat('ore', 1 + Math.floor(Math.random() * 2)));
    toast(game, '矿石');
    if (e.id) {
      game.taken[e.id] = game.clock + 55;
      game.timers.push({ id: e.id, at: game.clock + 55, kind: 'node' });
    }
  } else if (e.kind === 'crate') {
    const n = 8 + Math.floor(Math.random() * 14);
    game.coins += n;
    if (e.id) game.opened[e.id] = 1;
    floatText(game, e.x, e.y, '+' + n, '#e6c98a', false);
  }
  sfx(game, 'hit');
}

function updateDelayed(game, dt) {
  for (const d of game.delayed) {
    d.t -= dt;
    if (d.t <= 0) {
      spawnHit(game, d.x, d.y, d.r, d.ch, { mult: d.mult, element: d.element, burst: true, skill: true });
      spark(game, d.x, d.y, '#c9a0e6', 8, 100);
      d.done = 1;
    }
  }
  game.delayed = game.delayed.filter((d) => !d.done);
}

function updateCores(game, dt) {
  for (const e of game.entities) {
    if (e.kind !== 'core') continue;
    e.t -= dt;
    if (e.burst || e.t <= 0) {
      const ch = activeChar(game);
      const tag = e.burst || 'bloom';
      const el = tag === 'burgeon' ? 'ember' : tag === 'hyper' ? 'volt' : 'bloom';
      const mult = tag === 'bloom' ? 0.9 : 1.4;
      spawnHit(game, e.x, e.y, tag === 'bloom' ? 64 : 86, ch, { mult, element: el, skill: true, burst: true });
      spark(game, e.x, e.y, el === 'volt' ? '#c9a0e6' : el === 'ember' ? '#e36a3a' : '#8fce6a', 12, 90);
      e.dead = true;
    }
  }
  game.entities = game.entities.filter((e) => !(e.kind === 'core' && e.dead));
}

function nearestEnemy(game, x, y, rad) {
  let best = null;
  let bd = rad;
  for (const e of game.entities) {
    if (e.kind !== 'enemy' || e.dead || e.dying != null) continue;
    const d = dist(e.x, e.y, x, y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function los(game, x, y, x2, y2) {
  const d = dist(x, y, x2, y2);
  const steps = Math.max(1, Math.ceil(d / 16));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (tileAt(currentMap(game), x + (x2 - x) * t, y + (y2 - y) * t) === T.WALL) return false;
  }
  return true;
}

function updateEnemies(game, dt) {
  const p = game.player;
  let any = false;
  const list = game.entities;
  for (const e of list) {
    if (e.kind !== 'enemy') continue;
    e._px = p.x;
    e._py = p.y;
    if (e.dying != null) {
      e.dying -= dt;
      if (e.dying <= 0) e.remove = 1;
      continue;
    }
    if (e.hp <= 0 && !e.dead) killEnemy(game, e);
    if (e.dead) continue;
    tickAura(e, dt);
    if (e.auraLock && (!e.aura || e.aura.el !== e.auraLock)) e.aura = { el: e.auraLock, g: 4, at: game.clock };
    tickDots(game, e, dt);
    if (e.hp <= 0) {
      killEnemy(game, e);
      continue;
    }
    if (e.flash > 0) e.flash -= dt;
    if (e.stagger > 0) e.stagger -= dt;
    e.phase += dt * 6;
    if (e.kbx || e.kby) {
      if (!blocked(game, e.x + e.kbx * dt, e.y, e.r, e.flying)) e.x += e.kbx * dt;
      if (!blocked(game, e.x, e.y + e.kby * dt, e.r, e.flying)) e.y += e.kby * dt;
      e.kbx *= 0.86;
      e.kby *= 0.86;
    }
    if (!e.hostile) {
      updateBoar(game, e, dt);
      continue;
    }
    if (e.freeze > 0) continue;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const see = d < e.aggro && (e.flying || los(game, e.x, e.y, p.x, p.y));
    if (see && (e.state === 'chase' || e.state === 'windup' || e.state === 'recover')) any = true;
    if (see && e.state === 'idle') any = true;
    e.atkCd -= dt;
    if (e.stagger > 0) continue;
    if (e.state === 'return') {
      steer(game, e, e.homeX, e.homeY, e.speed, dt);
      if (dist(e.x, e.y, e.homeX, e.homeY) < 10) {
        e.state = 'idle';
        e.hp = e.maxHp;
        if (e.maxShield) e.shield = e.maxShield;
      }
      continue;
    }
    if (!see && e.state !== 'windup' && d > e.aggro * 0.8) {
      if (e.state === 'chase' || dist(e.x, e.y, e.homeX, e.homeY) > 24) e.state = 'return';
      else wander(game, e, dt);
      continue;
    }
    if (d > (e.leash || 420) && e.ai !== 'boss') {
      e.state = 'return';
      continue;
    }
    if (e.state === 'windup') {
      e.wt -= dt;
      if (e.wt <= 0) {
        fireEnemy(game, e);
        e.state = 'recover';
        e.wt = e.recover;
      }
      continue;
    }
    if (e.state === 'recover') {
      e.wt -= dt;
      if (e.wt <= 0) e.state = 'chase';
      continue;
    }
    e.state = 'chase';
    any = true;
    if (e.ai === 'boss') bossThink(game, e, d, dt);
    else if (e.ai === 'slime') slimeThink(game, e, dx, dy, d, dt);
    else if (e.ai === 'ranged' || e.ai === 'fly' || e.ai === 'plant') rangeThink(game, e, dx, dy, d, dt);
    else meleeThink(game, e, dx, dy, d, dt);
    if (e.touch && d < e.r + p.r + 4) {
      e.touch -= dt;
      if (e.touch <= 0) {
        e.touch = 0.8;
        hurtPlayer(game, e.power * 0.45, e.el, e);
      }
    } else if (e.ai === 'slime' || e.ai === 'fly') {
      e.touch = e.touch || 0.2;
    }
  }
  if (any) game.combat = true;
  else game.combat = false;
  game.entities = game.entities.filter((e) => !e.remove);
}

function steer(game, e, tx, ty, speed, dt) {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d = Math.hypot(dx, dy) || 1;
  separate(game, e);
  const vx = (dx / d) * speed + (e.sx || 0);
  const vy = (dy / d) * speed + (e.sy || 0);
  e.facing = Math.atan2(vy, vx);
  if (!blocked(game, e.x + vx * dt, e.y, e.r * 0.7, e.flying)) e.x += vx * dt;
  else e.sx = (Math.random() - 0.5) * 80;
  if (!blocked(game, e.x, e.y + vy * dt, e.r * 0.7, e.flying)) e.y += vy * dt;
  else e.sy = (Math.random() - 0.5) * 80;
  e.sx *= 0.9;
  e.sy *= 0.9;
}

function separate(game, e) {
  e.sx = e.sx || 0;
  e.sy = e.sy || 0;
  for (const o of game.entities) {
    if (o === e || o.kind !== 'enemy' || o.dead) continue;
    const d = dist(e.x, e.y, o.x, o.y);
    if (d > 0 && d < 26) {
      e.sx += ((e.x - o.x) / d) * 30;
      e.sy += ((e.y - o.y) / d) * 30;
    }
  }
}

function wander(game, e, dt) {
  e.wander -= dt;
  if (e.wander <= 0) {
    e.wander = 1.4 + Math.random() * 2;
    const a = Math.random() * Math.PI * 2;
    e.wx = e.homeX + Math.cos(a) * 36;
    e.wy = e.homeY + Math.sin(a) * 36;
  }
  if (e.wx) steer(game, e, e.wx, e.wy, e.speed * 0.45, dt);
}

function meleeThink(game, e, dx, dy, d, dt) {
  if (d <= e.range + 6 && e.atkCd <= 0) {
    startWind(e, { kind: 'melee' });
    return;
  }
  steer(game, e, game.player.x, game.player.y, e.speed, dt);
}

function rangeThink(game, e, dx, dy, d, dt) {
  const p = game.player;
  if (d < e.range && d > 70 && e.atkCd <= 0) {
    startWind(e, { kind: 'shot' });
    return;
  }
  const tx = d < 64 ? e.x - (dx / d) * 40 : p.x;
  const ty = d < 64 ? e.y - (dy / d) * 40 : p.y;
  steer(game, e, tx, ty, e.speed, dt);
}

function slimeThink(game, e, dx, dy, d, dt) {
  e.hop = (e.hop || 0.6) - dt;
  if (d < e.range + 8 && e.atkCd <= 0) {
    startWind(e, { kind: 'pounce', r: 40 });
    return;
  }
  if (e.hop <= 0) {
    e.hop = 0.7;
    steer(game, e, game.player.x, game.player.y, e.speed * 2.1, dt * 3);
  }
}

function bossThink(game, e, d, dt) {
  const hp = e.hp / e.maxHp;
  e.phaseN = hp < 0.4 ? 3 : hp < 0.7 ? 2 : 1;
  if (e.phaseN >= 3 && !e.summoned) {
    e.summoned = 1;
    for (let i = 0; i < 2; i++) {
      const add = makeEnemy({ id: null, enemy: 'rimeSlime', x: e.x + (i ? 40 : -40), y: e.y + 20, tx: 0, ty: 0, lv: 8 }, game);
      if (add) {
        add.id = null;
        game.entities.push(add);
      }
    }
    toast(game, '霜脊兽叫来了冰史莱姆');
  }
  if (d > 90) steer(game, e, game.player.x, game.player.y, e.speed, dt);
  if (e.atkCd <= 0 && e.state !== 'windup') {
    const roll = Math.random();
    if (e.phaseN >= 2 && roll < 0.4) startWind(e, { kind: 'zone', r: 36 });
    else if (roll < 0.7) startWind(e, { kind: 'shot' });
    else startWind(e, { kind: 'slam', r: 74 });
  }
}

function startWind(e, tele) {
  e.state = 'windup';
  e.wt = e.windup || 0.45;
  e.atkCd = e.cd || 1.2;
  e.tele = tele;
  if (tele.kind === 'zone') {
    tele.x = gamePlayerX(e);
    tele.y = gamePlayerY(e);
  } else {
    tele.x = e.x;
    tele.y = e.y;
  }
}

function gamePlayerX(e) { return e._px; }
function gamePlayerY(e) { return e._py; }

function fireEnemy(game, e) {
  const p = game.player;
  const tele = e.tele || { kind: 'melee' };
  const ang = Math.atan2(p.y - e.y, p.x - e.x);
  if (tele.kind === 'shot') {
    const n = e.ai === 'boss' ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const a = ang + (i - (n - 1) / 2) * 0.28;
      game.projectiles.push({
        x: e.x, y: e.y, vx: Math.cos(a) * (e.ai === 'boss' ? 170 : 200), vy: Math.sin(a) * (e.ai === 'boss' ? 170 : 200),
        r: 7, life: 2.4, team: 'foe', dmg: e.power, element: e.el, y0: e.y,
      });
    }
    sfx(game, 'skill');
    return;
  }
  const x = tele.kind === 'zone' ? tele.x : e.x + Math.cos(ang) * 18;
  const y = tele.kind === 'zone' ? tele.y : e.y + Math.sin(ang) * 18;
  const r = tele.r || (e.range + 8);
  if (dist(p.x, p.y, x, y) < r + p.r) hurtPlayer(game, e.power, e.el, e);
  if (tele.kind === 'slam') game.cam.shake = Math.max(game.cam.shake, 6);
  spark(game, x, y, '#d5e7f2', 8, 90);
}

function updateBoar(game, e, dt) {
  const p = game.player;
  const d = dist(e.x, e.y, p.x, p.y);
  e.flee = e.flee || 0;
  if (d < 70 || e.hp < e.maxHp) e.flee = 2.5;
  if (e.flee > 0) {
    e.flee -= dt;
    const ang = Math.atan2(e.y - p.y, e.x - p.x);
    steer(game, e, e.x + Math.cos(ang) * 80, e.y + Math.sin(ang) * 80, e.speed * 1.3, dt);
  } else wander(game, e, dt);
}

function killEnemy(game, e) {
  if (e.dead) return;
  e.dead = true;
  e.dying = 0.45;
  e.hp = 0;
  const ch = activeChar(game);
  grantXp(game, ch, e.xp || 6);
  ch.energy = Math.min(100, ch.energy + 10 * (1 + ch.stats.er));
  const c0 = e.coins ? e.coins[0] : 4;
  const c1 = e.coins ? e.coins[1] : 8;
  const n = c0 + Math.floor(Math.random() * Math.max(1, c1 - c0 + 1));
  if (n > 0) game.orbs.push(orb(e.x, e.y, { type: 'coin', n, quiet: 1 }));
  if (e.enemy === 'boar') game.orbs.push(orb(e.x, e.y, { type: 'item', item: makeMat('meat', 1), quiet: 1 }));
  else if (e.shape === 'slime' && Math.random() < 0.35) game.orbs.push(orb(e.x, e.y, { type: 'item', item: makeMat('mushroom', 1), quiet: 1 }));
  if (e.elite && Math.random() < 0.55) game.orbs.push(orb(e.x, e.y, { type: 'item', item: makeArtifact(e.ai === 'boss' ? 4 : 3), quiet: 1 }));
  if (e.ai === 'boss') {
    game.orbs.push(orb(e.x, e.y, { type: 'stardust', n: 80, quiet: 1 }));
    game.events.push('boss:frost');
  }
  spark(game, e.x, e.y, '#f4efe4', 12, 110);
  sfx(game, 'die');
  if (e.id && game.world.byId[e.id]) {
    game.dead[e.id] = game.clock + (e.respawn || 75);
    game.timers.push({ id: e.id, at: game.dead[e.id], kind: 'enemy' });
  }
  if (e.group) {
    const left = game.entities.some((o) => o !== e && o.group === e.group && o.kind === 'enemy' && !o.dead && o.hp > 0);
    if (!left) game.events.push('camp:' + e.group);
  }
}

function orb(x, y, payload) {
  const a = Math.random() * Math.PI * 2;
  const s = 50 + Math.random() * 70;
  return { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, payload, t: 0 };
}

function updateOrbs(game, dt) {
  const p = game.player;
  for (const o of game.orbs) {
    o.t += dt;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    o.vx *= 0.92;
    o.vy *= 0.92;
    if (o.t > 0.3) {
      const d = dist(o.x, o.y, p.x, p.y);
      if (d < 26) o.got = 1;
      else if (d < 120) {
        o.vx += ((p.x - o.x) / d) * 280 * dt;
        o.vy += ((p.y - o.y) / d) * 280 * dt;
      }
    }
    if (o.got) applyPayload(game, o.payload);
  }
  game.orbs = game.orbs.filter((o) => !o.got);
}

function updateWisps(game, dt) {
  for (const w of game.entities) {
    if (w.kind !== 'wisp' || !visibleEnt(game, w)) continue;
    const p = game.player;
    if (!w.active && dist(w.x, w.y, p.x, p.y) < 90) w.active = true;
    if (!w.active) continue;
    const pt = w.points[w.i];
    if (!pt) {
      game.flags[w.flag] = 1;
      w.remove = 1;
      toast(game, '光灵停下来了');
      sfx(game, 'unlock');
      continue;
    }
    const d = dist(w.x, w.y, pt.x, pt.y);
    if (d < 8) w.i += 1;
    else {
      w.x += ((pt.x - w.x) / d) * 78 * dt;
      w.y += ((pt.y - w.y) / d) * 78 * dt;
    }
  }
  game.entities = game.entities.filter((e) => !e.remove);
}

function updatePuzzles(game, dt) {
  const plates = game.entities.filter((e) => e.kind === 'plate');
  if (plates.length && !game.flags.plates) {
    const pillar = game.entities.find((e) => e.kind === 'pillar');
    let on = 0;
    for (const pl of plates) {
      const pd = dist(pl.x, pl.y, game.player.x, game.player.y) < 26;
      const ld = pillar && dist(pl.x, pl.y, pillar.x, pillar.y) < 28;
      pl.on = pd || ld;
      if (pl.on) on += 1;
    }
    if (on >= plates.length) {
      game.flags.plates = 1;
      toast(game, '石板压实了');
      sfx(game, 'unlock');
    }
  }
  if (!game.flags.braziers && game.puzzles.brazierAt) {
    const br = game.entities.filter((e) => e.kind === 'brazier');
    if (game.clock - game.puzzles.brazierAt > 25) {
      for (const b of br) b.lit = 0;
      game.puzzles.brazierAt = 0;
      toast(game, '火灭了');
    } else if (br.length && br.every((b) => b.lit)) {
      game.flags.braziers = 1;
      toast(game, '火盆齐了');
      sfx(game, 'unlock');
    }
  }
}

function updateTimers(game) {
  const due = game.timers.filter((t) => t.at <= game.clock);
  if (!due.length) return;
  game.timers = game.timers.filter((t) => t.at > game.clock);
  for (const t of due) {
    if (game.entities.some((e) => e.id === t.id)) continue;
    const spawned = spawnOne(game.world, game, t.id);
    if (!spawned) continue;
    if (t.kind === 'enemy') {
      delete game.dead[t.id];
      const e = spawned;
      game.entities.push(e);
    } else {
      delete game.taken[t.id];
      game.entities.push(spawned.x ? spawned : { ...game.world.byId[t.id], uid: ++game.uid });
    }
  }
}

function updateDomain(game, dt) {
  if (game.scene !== 'domain' || !game.domain) return;
  const d = game.domain;
  if (d.done) return;
  const alive = game.entities.some((e) => e.kind === 'enemy' && !e.dead && e.dying == null);
  if (alive) return;
  d.wait -= dt;
  if (d.wait > 0) return;
  if (d.wave >= DOMAIN_WAVES.length) {
    d.done = true;
    game.entities.push({
      uid: ++game.uid, id: 'domain_chest_' + Math.floor(game.clock), kind: 'chest', tier: 'exquisite',
      name: '宝箱', x: 18 * TILE, y: 8 * TILE, r: 16,
    });
    toast(game, '试炼通过');
    sfx(game, 'unlock');
    return;
  }
  const wave = DOMAIN_WAVES[d.wave];
  const spots = [[10, 8], [24, 8], [18, 6], [14, 12], [22, 12]];
  let k = 0;
  for (const part of wave) {
    for (let n = 0; n < part.n; n++) {
      const s = spots[k % spots.length];
      k += 1;
      const e = makeEnemy({
        id: null, enemy: part.enemy,
        x: (s[0] + 0.5) * TILE, y: (s[1] + 0.5) * TILE, lv: Math.max(part.lv, activeChar(game).lv),
      }, game);
      e.id = null;
      game.entities.push(e);
    }
  }
  d.wave += 1;
  d.wait = 1.1;
}

const DOMAIN_WAVES = [
  [{ enemy: 'melee', n: 3, lv: 4 }],
  [{ enemy: 'ranged', n: 2, lv: 5 }, { enemy: 'slime', n: 1, lv: 4 }],
  [{ enemy: 'lizard', n: 1, lv: 6 }, { enemy: 'melee', n: 1, lv: 5 }],
];

function updatePrompt(game) {
  const p = game.player;
  let best = null;
  let bd = 52;
  for (const e of game.entities) {
    if (!visibleEnt(game, e)) continue;
    if (!PROMPT_KIND.has(e.kind)) continue;
    const d = dist(e.x, e.y, p.x, p.y);
    if (d < bd) { bd = d; best = e; }
  }
  game.promptE = best;
  if (!best) {
    game.prompt = null;
    return;
  }
  const label = {
    npc: '交谈', chest: best.opened ? '空箱' : '打开', statue: '共鸣', waypoint: '传送锚点',
    oculus: '拾取', node: '采集', pot: '烹饪', wish: '祈愿', tablet: '阅读',
    domain: '进入', domainExit: '离开', fire: '休息', flower: '观察',
  }[best.kind] || '查看';
  game.prompt = label === '空箱' ? null : 'F  ' + label;
  if (label === '空箱') game.promptE = null;
}

const PROMPT_KIND = new Set(['npc', 'chest', 'statue', 'waypoint', 'oculus', 'node', 'pot', 'wish', 'tablet', 'domain', 'domainExit', 'fire']);

export function interact(game) {
  const e = game.promptE;
  if (!e || game.mode !== 'play') return;
  if (e.kind === 'npc') {
    const pack = scriptFor(game, e.who);
    game.talk = { ...pack, i: 0, who: e.who };
    game.mode = 'talk';
    sfx(game, 'talk');
    return;
  }
  if (e.kind === 'tablet') {
    game.talk = { lines: [{ name: '石碑', text: e.text }], i: 0, choices: null, after: null, shop: null };
    game.mode = 'talk';
    return;
  }
  if (e.kind === 'chest') {
    if (e.opened || game.opened[e.id]) return;
    openChest(game, e);
    return;
  }
  if (e.kind === 'statue' || e.kind === 'waypoint') {
    for (const id of game.party) {
      const c = game.roster[id];
      if (!c.stats) continue;
      c.hp = c.stats.hpMax;
    }
    game.player.stamina = game.player.staminaMax;
    game.respawn = { x: e.x, y: e.y };
    const first = !game.flags['wp:' + e.id];
    game.flags['wp:' + e.id] = 1;
    toast(game, first ? (e.name + ' 记住了这里') : '恢复了');
    sfx(game, 'unlock');
    if (e.kind === 'waypoint' || !first) {
      game.mode = 'map';
    }
    persist(game);
    return;
  }
  if (e.kind === 'oculus') {
    game.taken[e.id] = -1;
    game.player.staminaMax += 8;
    game.player.stamina += 8;
    game.stardust += 8;
    game.entities = game.entities.filter((x) => x !== e);
    toast(game, '风铃果  体力上限提升了');
    sfx(game, 'pickup');
    grantQuietAr(game);
    return;
  }
  if (e.kind === 'node') {
    addItem(game, makeMat(e.drop, 1));
    toast(game, e.name);
    game.taken[e.id] = game.clock + 50;
    game.timers.push({ id: e.id, at: game.clock + 50, kind: 'node' });
    game.entities = game.entities.filter((x) => x !== e);
    sfx(game, 'pickup');
    return;
  }
  if (e.kind === 'pot') {
    game.mode = 'cook';
    return;
  }
  if (e.kind === 'wish') {
    game.mode = 'wish';
    return;
  }
  if (e.kind === 'fire') {
    if (game.combat) {
      toast(game, '还在打');
      return;
    }
    if (game.player.fireCd > 0) {
      toast(game, '火还没旺');
      return;
    }
    for (const id of game.party) {
      const c = game.roster[id];
      if (c.hp <= 0) continue;
      c.hp = Math.min(c.stats.hpMax, c.hp + c.stats.hpMax * 0.28);
    }
    game.player.fireCd = 18;
    toast(game, '歇了一会儿');
    sfx(game, 'pickup');
    return;
  }
  if (e.kind === 'domain') {
    enterDomain(game);
    return;
  }
  if (e.kind === 'domainExit') exitDomain(game);
}

function grantQuietAr(game) {
  grantAr(game, 12);
}

function openChest(game, e) {
  e.opened = 1;
  if (e.id) game.opened[e.id] = 1;
  const drops = rollChest(e.tier || 'common');
  for (const d of drops) {
    d.quiet = 1;
    game.orbs.push(orb(e.x, e.y, d));
  }
  toast(game, e.tier === 'precious' ? '珍贵的宝箱' : '宝箱打开了');
  sfx(game, 'chest');
  persist(game);
}

export function advanceTalk(game) {
  const t = game.talk;
  if (!t) return;
  if (t.i < t.lines.length - 1) {
    t.i += 1;
    sfx(game, 'ui');
    return;
  }
  if (t.choices) return;
  closeTalk(game);
}

export function chooseTalk(game, index) {
  const t = game.talk;
  if (!t || !t.choices) return;
  const c = t.choices[index];
  if (!c) return;
  if (c.after) t.after = c.after;
  if (c.shop) t.shop = c.shop;
  if (c.lines && c.lines.length) {
    t.lines = c.lines;
    t.i = 0;
    t.choices = c.choices || null;
    return;
  }
  closeTalk(game);
}

function closeTalk(game) {
  const t = game.talk;
  if (!t) return;
  const after = t.after;
  const shop = t.shop;
  game.talk = null;
  if (after) game.events.push(after);
  flushEvents(game);
  if (shop) {
    game.mode = shop === 'smith' ? 'forge' : 'shop';
    game.shopId = shop;
  } else game.mode = 'play';
}

function flushEvents(game) {
  let guard = 0;
  while (game.events.length && guard++ < 8) {
    const ev = game.events.shift();
    if (ev === 'down') onDown(game);
    else if (ev === 'nightgift') {
      if (!game.flags.nightGift) {
        game.flags.nightGift = 1;
        addItem(game, makeMat('sweet', 1));
      }
    } else onEvent(game, ev);
  }
}

function onDown(game) {
  const ch = activeChar(game);
  const idx = game.party.findIndex((id) => game.roster[id].hp > 0);
  if (idx >= 0) {
    game.active = idx;
    game.player.action = null;
    game.player.iframes = 1;
    toast(game, CHARS[ch.id].name + ' 力竭');
    sfx(game, 'hurt');
    return;
  }
  wipe(game);
}

function wipe(game) {
  if (game.scene === 'domain') exitDomain(game);
  for (const id of game.party) {
    const c = game.roster[id];
    c.hp = Math.max(1, c.stats.hpMax * 0.45);
    c.energy = Math.max(c.energy, 20);
  }
  game.player.x = game.respawn.x;
  game.player.y = game.respawn.y;
  game.player.iframes = 2.2;
  game.player.shield = 0;
  game.player.action = null;
  game.player.glide = false;
  game.coins = Math.floor(game.coins * 0.92);
  game.projectiles = [];
  game.hitboxes = [];
  for (const e of game.entities) {
    if (e.kind === 'enemy' && !e.dead && dist(e.x, e.y, game.player.x, game.player.y) < 520) {
      e.hp = e.maxHp;
      e.state = 'idle';
      e.x = e.homeX;
      e.y = e.homeY;
    }
  }
  toast(game, '在共鸣碑前醒来');
  sfx(game, 'hurt');
}

export function enterDomain(game) {
  if (game.domainCd > 0) {
    toast(game, '回廊还在休息');
    return;
  }
  const map = buildDomain();
  game.returnPos = { x: game.player.x, y: game.player.y };
  game.stash = game.entities;
  game.domainMap = map;
  game.map = map;
  game.scene = 'domain';
  game.domain = { wave: 0, wait: 0.4, done: false };
  game.entities = [{
    uid: ++game.uid, kind: 'domainExit', name: '离开', x: (map.door.tx + 0.5) * TILE, y: (map.door.ty + 0.5) * TILE,
  }];
  game.player.x = (map.door.tx + 0.5) * TILE;
  game.player.y = (map.door.ty - 2.2) * TILE;
  game.player.action = null;
  game.projectiles = [];
  game.hitboxes = [];
  toast(game, '试炼回廊');
  sfx(game, 'unlock');
}

export function exitDomain(game) {
  if (game.scene !== 'domain') return;
  const cleared = game.domain && game.domain.done;
  game.entities = game.stash || [];
  game.stash = null;
  game.map = game.world;
  game.scene = 'over';
  game.domain = null;
  game.domainMap = null;
  if (game.returnPos) {
    game.player.x = game.returnPos.x;
    game.player.y = game.returnPos.y;
  }
  game.domainCd = cleared ? 50 : 12;
  game.projectiles = [];
  game.hitboxes = [];
  game.player.iframes = 0.6;
}

function updateRegion(game) {
  if (game.scene === 'domain') {
    if (game.regionId !== 'domain') {
      game.regionId = 'domain';
      game.regionName = '试炼回廊';
    }
    return;
  }
  const tx = Math.floor(game.player.x / TILE);
  const ty = Math.floor(game.player.y / TILE);
  const tile = tileAt(game.world, game.player.x, game.player.y);
  const r = regionAt(tx, ty, tile);
  if (r.id !== game.regionId) {
    game.regionId = r.id;
    game.regionName = r.name;
    game.music = musicFor(r.id);
    if (!game.seenRegion[r.id]) {
      game.seenRegion[r.id] = 1;
      game.banner = { text: r.name, t: 0 };
    }
  }
}

function updateWeather(game) {
  if (game.regionId === 'sakura') {
    game.weather = Math.sin(game.clock * 0.04) > -0.25 ? 'rain' : 'clear';
  } else game.weather = 'clear';
  game.wind = game.flags.wind ? 1 : 0.28;
}

function reveal(game) {
  if (!game.discovered || game.scene !== 'over') return;
  const cx = Math.floor(game.player.x / TILE / CHUNK);
  const cy = Math.floor(game.player.y / TILE / CHUNK);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (x < 0 || y < 0 || x >= CHUNKS_X) continue;
      const i = y * CHUNKS_X + x;
      if (i >= 0 && i < game.discovered.length) game.discovered[i] = 1;
    }
  }
}

function updateCamera(game, dt) {
  const p = game.player;
  const map = currentMap(game);
  let tx = p.x + Math.cos(p.aim) * 18;
  let ty = p.y + Math.sin(p.aim) * 10 + 20;
  const k = 1 - Math.pow(0.012, dt);
  game.cam.x += (tx - game.cam.x) * k;
  game.cam.y += (ty - game.cam.y) * k;
  const mw = map.W * TILE;
  const mh = map.H * TILE;
  const hw = game.view.w / 2;
  const hh = game.view.h / 2;
  if (mw <= game.view.w) game.cam.x = mw / 2;
  else game.cam.x = clamp(game.cam.x, hw, mw - hw);
  if (mh <= game.view.h) game.cam.y = mh / 2;
  else game.cam.y = clamp(game.cam.y, hh, mh - hh);
  game.cam.shake = Math.max(0, game.cam.shake - dt * 12);
}

function updateAmbient(game, dt) {
  const cam = game.cam;
  const region = game.regionId;
  const n = region === 'sakura' ? 3 : region === 'forest' ? 2 : 1;
  if (Math.random() < dt * n) {
    const x = cam.x + (Math.random() - 0.5) * game.view.w;
    const y = cam.y - game.view.h * 0.5 + Math.random() * 40;
    const leaf = region === 'sakura' ? '#e7a3b4' : region === 'forest' ? '#6a9a55' : '#c5d59a';
    game.particles.push({
      x, y, vx: 18 + game.wind * 40, vy: 16 + Math.random() * 20,
      life: 4, t: 0, color: leaf, r: 2, g: 0, leaf: 1,
    });
  }
  if (isNight(game.hour) && Math.random() < dt * 2) {
    game.particles.push({
      x: cam.x + (Math.random() - 0.5) * game.view.w,
      y: cam.y + (Math.random() - 0.5) * game.view.h,
      vx: (Math.random() - 0.5) * 12, vy: -8 - Math.random() * 10,
      life: 3, t: 0, color: '#d6f5c8', r: 1.6, g: 0,
    });
  }
  for (const bird of game.birds) stepBird(game, bird, dt);
}

function stepBird(game, b, dt) {
  b.phase += dt * 8;
  b.x += b.vx * dt;
  if (b.x > game.world.W * TILE + 40) b.x = -40;
}

function updateCombo(game, dt) {
  if (game.combo.t > 0) {
    game.combo.t -= dt;
    if (game.combo.t <= 0) game.combo.n = 0;
  }
}

function updateTips(game, dt) {
  game._tipT = (game._tipT || 0) + dt;
  const touch = typeof document !== 'undefined' && document.documentElement.classList.contains('touch-on');
  if (!game.tips.move && game._tipT > 0.8) {
    game.tips.move = 1;
    toast(game, touch ? '左下拖动移动 点地面攻击' : 'WASD 移动  鼠标瞄准');
  } else if (!game.tips.fight && game.flags.moved && !game.tips._f) {
    game.tips._f = 1;
    game._tipT2 = 0;
  }
  if (game.tips._f && !game.tips.fight) {
    game._tipT2 = (game._tipT2 || 0) + dt;
    if (game._tipT2 > 0.6) {
      game.tips.fight = 1;
      toast(game, touch ? '按住蓄力 右下是战技和爆发' : '左键攻击  按住蓄力  E 技能  Q 爆发');
    }
  }
}

function updateNight(game) {
  const night = isNight(game.hour);
  if (night && !game._night) {
    game._night = 1;
    toast(game, '夜深了');
  }
  if (!night) game._night = 0;
}

export function trackerOf(game) {
  return tracker(game);
}

export function teleportTo(game, id) {
  if (!game.flags['wp:' + id]) {
    toast(game, '还没去过');
    return;
  }
  const t = game.world.byId[id];
  if (!t) return;
  if (game.scene === 'domain') exitDomain(game);
  game.player.x = t.x;
  game.player.y = t.y;
  game.player.iframes = 0.8;
  game.player.action = null;
  game.mode = 'play';
  sfx(game, 'unlock');
}
