import { SWIRLABLE, CRYSTAL, EL } from './data.js';
import { activeChar, sfx, toast } from './items.js';
import { dist } from './util.js';

const AMP = {
  'tide|ember': { name: '蒸发', mult: 2 },
  'ember|tide': { name: '蒸发', mult: 1.5 },
  'rime|ember': { name: '融化', mult: 2 },
  'ember|rime': { name: '融化', mult: 1.5 },
};

export function reactionOf(aura, trig) {
  if (!aura || !trig || aura === trig) return null;
  const amp = AMP[aura + '|' + trig];
  if (amp) return { ...amp, tag: 'amp', consume: 'all' };
  const pair = [aura, trig].sort().join('|');
  if (pair === 'tide|volt') return { name: '感电', mult: 0.8, tag: 'ec', consume: 'keep' };
  if (pair === 'ember|volt') return { name: '超载', mult: 1.5, tag: 'overload', consume: 'all' };
  if (pair === 'rime|volt') return { name: '超导', mult: 1.2, tag: 'super', consume: 'all' };
  if (pair === 'rime|tide') return { name: '冻结', mult: 1, tag: 'freeze', consume: 'all' };
  if (pair === 'bloom|tide') return { name: '绽放', mult: 1, tag: 'bloom', consume: 'half' };
  if (pair === 'bloom|ember') return { name: '燃烧', mult: 0.4, tag: 'burn', consume: 'half' };
  if (trig === 'gust' && SWIRLABLE.has(aura)) return { name: '扩散', mult: 0.55, tag: 'swirl', consume: 'half', spread: aura };
  if (aura === 'gust' && SWIRLABLE.has(trig)) return { name: '扩散', mult: 0.55, tag: 'swirl', consume: 'all', spread: trig };
  if (trig === 'amber' && CRYSTAL.has(aura)) return { name: '结晶', mult: 0.4, tag: 'crystal', consume: 'half', shard: aura };
  if (aura === 'amber' && CRYSTAL.has(trig)) return { name: '结晶', mult: 0.4, tag: 'crystal', consume: 'all', shard: trig };
  return null;
}

export function applyAura(target, element, gauge, now) {
  if (!element || element === 'phys') return null;
  const aura = target.aura && target.aura.g > 0.05 ? target.aura : null;
  if (!aura || aura.el === element) {
    target.aura = { el: element, g: Math.max(aura && aura.el === element ? aura.g : 0, gauge), at: now };
    return null;
  }
  const rx = reactionOf(aura.el, element);
  if (!rx) {
    target.aura = { el: element, g: gauge, at: now };
    return null;
  }
  if (rx.consume === 'all') target.aura = null;
  else if (rx.consume === 'half') {
    aura.g -= gauge * 0.6;
    if (aura.g <= 0.05) target.aura = null;
  } else {
    aura.g = Math.max(0.3, aura.g - 0.15);
    target.ec = Math.max(target.ec || 0, 4);
  }
  return rx;
}

function transDmg(lv, em, tag) {
  const base = 26 + lv * 11;
  const k = { overload: 1.55, super: 1.05, swirl: 0.85, ec: 0.9, bloom: 1.25, burn: 0.28, shatter: 1.15, burgeon: 1.7, hyper: 1.6, crystal: 0.2 };
  return base * (k[tag] || 1) * (1 + em * 0.0014);
}

function pressure(srcLv, dstLv) {
  const d = (dstLv || 1) - (srcLv || 1);
  if (d > 0) return 1 / (1 + d * 0.06);
  return 1 + Math.min(0.4, -d * 0.03);
}

export function floatText(game, x, y, text, color, crit) {
  if (game.settings && game.settings.numbers === false) return;
  game.floats.push({ x, y: y - 16, text, color, crit: !!crit, t: 0, life: crit ? 0.85 : 0.65 });
  if (game.floats.length > 48) game.floats.shift();
}

function spark(game, x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.4 + Math.random());
    game.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 0.28 + Math.random() * 0.25, t: 0, color, r: 2 + Math.random() * 2,
    });
  }
  if (game.particles.length > 320) game.particles.splice(0, game.particles.length - 320);
}

function icdOk(src, targetId, now, always) {
  if (always) return true;
  src.icd = src.icd || {};
  const rec = src.icd[targetId] || { t: -10, n: 0 };
  rec.n += 1;
  if (now - rec.t >= 2.2 || rec.n % 3 === 1) {
    rec.t = now;
    src.icd[targetId] = rec;
    return true;
  }
  src.icd[targetId] = rec;
  return false;
}

export function damageEnemy(game, enemy, spec, ch) {
  if (!enemy || enemy.dead || enemy.dying != null) return 0;
  if (enemy.kind === 'ore' || enemy.kind === 'crate' || enemy.kind === 'monument' || enemy.kind === 'brazier' || enemy.kind === 'flower' || enemy.kind === 'core') {
    return strikeProp(game, enemy, spec, ch);
  }
  if (enemy.kind !== 'enemy') return 0;
  const stats = ch.stats;
  const element = spec.element || 'phys';
  let dmg = stats.atk * (spec.mult || 1);
  dmg *= 100 / (100 + Math.max(0, (enemy.def || 0) * (enemy.defShred > 0 ? 0.55 : 1)));
  dmg *= 1 + (stats.dmg[element] || 0);
  dmg *= pressure(stats.lv, enemy.lv || 1);
  let crit = false;
  if (spec.canCrit !== false && Math.random() < stats.cr) {
    crit = true;
    dmg *= 1 + stats.cd;
  }
  let rx = null;
  const wantAura = element !== 'phys' && icdOk(ch, enemy.uid, game.clock, !!(spec.skill || spec.burst || spec.infused));
  if (wantAura) rx = applyAura(enemy, element, spec.gauge || (spec.skill || spec.burst ? 2 : 1), game.clock);
  if (rx && rx.tag === 'amp') dmg *= rx.mult;
  if (enemy.freeze > 0 && ch && spec.weapon === 'claymore') {
    dmg += transDmg(stats.lv, stats.em, 'shatter');
    enemy.freeze = 0;
    floatText(game, enemy.x, enemy.y - 20, '碎冰', '#d5e7f2', true);
  }
  if (enemy.shield > 0) {
    const cut = Math.min(enemy.shield, dmg);
    enemy.shield -= cut;
    dmg -= cut;
    if (rx) dmg += cut;
  }
  dmg = Math.max(1, dmg);
  enemy.hp -= dmg;
  enemy.flash = 0.08;
  enemy.hurtCd = 0.15;
  if (spec.kb) {
    const ang = Math.atan2(enemy.y - (spec.y || enemy.y), enemy.x - (spec.x || enemy.x));
    enemy.kbx = Math.cos(ang) * spec.kb;
    enemy.kby = Math.sin(ang) * spec.kb;
  }
  if (!enemy.elite && (spec.heavy || spec.weapon === 'claymore')) enemy.stagger = 0.16;
  floatText(game, enemy.x, enemy.y, Math.round(dmg) + '', crit ? '#ffe08a' : '#f4efe4', crit);
  spark(game, enemy.x, enemy.y, EL[element]?.color || '#fff', crit ? 8 : 4, 80);
  if (crit) game.hitstop = Math.max(game.hitstop, 0.025);
  if (rx) resolveReaction(game, enemy, rx, ch, spec);
  if (enemy.mark && enemy.mark.t > 0 && (game.player.markCd || 0) <= 0 && element !== 'phys') {
    game.player.markCd = 0.55;
    chain(game, enemy, ch, spec);
  }
  if (enemy.hp <= 0) enemy.hp = 0;
  game.combo.n += 1;
  game.combo.t = 2.4;
  if (ch) ch.energy = Math.min(100, ch.energy + (spec.burst ? 0 : 3) * (1 + stats.er));
  return dmg;
}

function resolveReaction(game, enemy, rx, ch, spec) {
  const stats = ch.stats;
  const color = EL[spec.element]?.color || '#fff';
  floatText(game, enemy.x, enemy.y - 22, rx.name, color, true);
  sfx(game, 'react');
  game.hitstop = Math.max(game.hitstop, rx.tag === 'amp' ? 0.04 : 0.03);
  if (!game.flags.firstReact) {
    game.flags.firstReact = 1;
    toast(game, '触发了' + rx.name);
  }
  const extra = (tag, x, y, r, el) => {
    const n = transDmg(stats.lv, stats.em, tag);
    aoe(game, x, y, r, n, el, ch, enemy.uid);
  };
  if (rx.tag === 'overload') {
    extra('overload', enemy.x, enemy.y, 78, 'ember');
    game.cam.shake = Math.max(game.cam.shake, 7);
    enemy.kbx = (enemy.kbx || 0) + 180;
  } else if (rx.tag === 'super') {
    extra('super', enemy.x, enemy.y, 50, 'rime');
    enemy.defShred = 8;
  } else if (rx.tag === 'swirl') {
    extra('swirl', enemy.x, enemy.y, 70, rx.spread);
    swirlApply(game, enemy, rx.spread, 70);
  } else if (rx.tag === 'freeze') {
    enemy.freeze = 1.8;
  } else if (rx.tag === 'burn') {
    enemy.burn = 4.5;
  } else if (rx.tag === 'bloom') {
    spawnCore(game, enemy.x, enemy.y);
  } else if (rx.tag === 'crystal') {
    const gain = 70 + stats.em * 0.25 + stats.def * 0.15;
    game.player.shield = Math.min((activeChar(game).stats?.hpMax || 800) * 0.8, (game.player.shield || 0) + gain);
    toast(game, '结晶');
  } else if (rx.tag === 'ec') {
    enemy.ec = Math.max(enemy.ec || 0, 4);
  }
  spark(game, enemy.x, enemy.y, color, 10, 120);
}

function aoe(game, x, y, r, amount, element, ch, ignore) {
  for (const e of game.entities) {
    if (e.kind !== 'enemy' || e.dead || e.uid === ignore) continue;
    if (dist(e.x, e.y, x, y) > r + (e.r || 12)) continue;
    e.hp -= amount;
    e.flash = 0.06;
    if (element) applyAura(e, element, 1, game.clock);
    floatText(game, e.x, e.y, Math.round(amount) + '', EL[element]?.color || '#fff', false);
  }
}

function swirlApply(game, src, element, r) {
  for (const e of game.entities) {
    if (e.kind !== 'enemy' || e.dead || e.uid === src.uid) continue;
    if (dist(e.x, e.y, src.x, src.y) > r) continue;
    applyAura(e, element, 1, game.clock);
  }
}

function spawnCore(game, x, y) {
  const cores = game.entities.filter((e) => e.kind === 'core');
  if (cores.length > 5) {
    const old = cores[0];
    game.entities = game.entities.filter((e) => e !== old);
  }
  game.entities.push({
    uid: ++game.uid, kind: 'core', id: 'core_' + game.uid,
    x, y, r: 10, t: 4, hp: 1, el: 'bloom',
  });
}

function chain(game, enemy, ch, spec) {
  let n = 0;
  for (const e of game.entities) {
    if (n >= 2 || e.kind !== 'enemy' || e.dead || e.uid === enemy.uid) continue;
    if (dist(e.x, e.y, enemy.x, enemy.y) > 140) continue;
    const stats = ch.stats;
    const dmg = stats.atk * (spec.mult || 0.5) * 0.45;
    e.hp -= dmg;
    e.flash = 0.06;
    applyAura(e, 'volt', 1, game.clock);
    floatText(game, e.x, e.y, Math.round(dmg) + '', EL.volt.color, false);
    n++;
  }
}

function strikeProp(game, prop, spec, ch) {
  const el = spec.element || 'phys';
  if (prop.kind === 'monument') {
    if (el === prop.element && (spec.skill || spec.burst || spec.infused)) lightMonument(game, prop);
    return 0;
  }
  if (prop.kind === 'brazier') {
    if (el === 'ember' && (spec.skill || spec.burst || spec.infused || spec.heavy)) lightBrazier(game, prop);
    return 0;
  }
  if (prop.kind === 'flower') {
    if (el === prop.element && (spec.skill || spec.burst || spec.infused)) hitFlower(game, prop);
    return 0;
  }
  if (prop.kind === 'core') {
    if (el === 'ember') prop.burst = 'burgeon';
    else if (el === 'volt') prop.burst = 'hyper';
    else prop.t = Math.min(prop.t, 0.2);
    return 0;
  }
  if (prop.kind === 'ore' || prop.kind === 'crate') {
    prop.hp -= 1;
    prop.flash = 0.08;
    spark(game, prop.x, prop.y, '#d8c39a', 5, 70);
    sfx(game, 'hit');
    if (prop.hp <= 0) prop.break = 1;
    return 1;
  }
  return 0;
}

function lightMonument(game, prop) {
  if (game.lit[prop.id]) return;
  game.lit[prop.id] = 1;
  sfx(game, 'unlock');
  toast(game, prop.name + '亮了');
  spark(game, prop.x, prop.y, EL[prop.element].color, 16, 100);
  const n = ['monu_gust', 'monu_ember', 'monu_tide'].filter((id) => game.lit[id]).length;
  game.flags.monu = n;
  if (n >= 3 && !game.flags.monuAll) {
    game.flags.monuAll = 1;
    toast(game, '三座碑都亮了');
    game.events.push('monuAll');
  }
}

function lightBrazier(game, prop) {
  if (!game.puzzles.brazierAt) game.puzzles.brazierAt = game.clock;
  prop.lit = game.clock;
  sfx(game, 'hit');
  spark(game, prop.x, prop.y, EL.ember.color, 8, 60);
}

function hitFlower(game, prop) {
  if (!game.flags.groveOn) return;
  const step = game.puzzles.grove || 0;
  if (prop.order !== step) {
    game.puzzles.grove = 0;
    toast(game, '顺序乱了');
    sfx(game, 'fail');
    return;
  }
  prop.done = 1;
  game.puzzles.grove = step + 1;
  sfx(game, 'unlock');
  if (step + 1 >= 3) {
    game.flags.grove = 1;
    toast(game, '花按顺序开了');
    game.events.push('grove');
  }
}

export function hurtPlayer(game, amount, element, src) {
  const p = game.player;
  if (p.iframes > 0) return 0;
  const ch = activeChar(game);
  if (!ch || ch.hp <= 0) return 0;
  const stats = ch.stats;
  let dmg = amount * (100 / (100 + stats.def)) * (1 + Math.max(0, ((src?.lv || 1) - stats.lv) * 0.04));
  if (element && element !== 'phys') {
    const rx = applyAura(p, element, 1, game.clock);
    if (rx && rx.tag === 'amp') dmg *= rx.mult;
    else if (rx) dmg += transDmg(src?.lv || 1, 0, rx.tag) * 0.35;
  }
  if (p.shield > 0) {
    const cut = Math.min(p.shield, dmg);
    p.shield -= cut;
    dmg -= cut;
  }
  dmg = Math.max(1, dmg);
  ch.hp -= dmg;
  p.iframes = 0.55;
  p.hurtFlash = 0.18;
  game.cam.shake = Math.max(game.cam.shake, 4);
  floatText(game, p.x, p.y, Math.round(dmg) + '', '#e07a6a', false);
  sfx(game, 'hurt');
  if (src) {
    const ang = Math.atan2(p.y - src.y, p.x - src.x);
    p.x += Math.cos(ang) * 10;
    p.y += Math.sin(ang) * 10;
  }
  if (ch.hp <= 0) {
    ch.hp = 0;
    game.events.push('down');
  }
  return dmg;
}

export function tickAura(target, dt) {
  if (target.aura && target.aura.g > 0) {
    target.aura.g -= dt * 0.32;
    if (target.aura.g <= 0) target.aura = null;
  }
  if (target.freeze > 0) target.freeze -= dt;
  if (target.defShred > 0) target.defShred -= dt;
  if (target.ec > 0) target.ec -= dt;
  if (target.burn > 0) target.burn -= dt;
  if (target.mark && target.mark.t > 0) target.mark.t -= dt;
}

export function tickDots(game, e, dt) {
  const ch = activeChar(game);
  if (e.burn > 0) {
    e.dot = (e.dot || 0) - dt;
    if (e.dot <= 0) {
      e.dot = 0.5;
      const n = transDmg(ch.stats.lv, ch.stats.em, 'burn');
      e.hp -= n;
      floatText(game, e.x, e.y, Math.round(n) + '', EL.ember.color, false);
    }
  }
  if (e.ec > 0) {
    e.ecdot = (e.ecdot || 0) - dt;
    if (e.ecdot <= 0) {
      e.ecdot = 1;
      const n = transDmg(ch.stats.lv, ch.stats.em, 'ec');
      e.hp -= n;
      floatText(game, e.x, e.y, Math.round(n) + '', EL.volt.color, false);
    }
  }
}

export { spark, transDmg };
