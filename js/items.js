import { CHARS, WEAPONS, MATS, FOODS, SETS, WISH_POOL, expNeed, arNeed, weaponAtk } from './data.js';
import { choice, irand, makeRng } from './util.js';

const SET_IDS = Object.keys(SETS);
const MAIN = {
  flower: [{ k: 'hp', v: [180, 360, 620, 620] }],
  plume: [{ k: 'atk', v: [12, 22, 40, 40] }],
  sands: [
    { k: 'atkPct', v: [0.05, 0.09, 0.14, 0.14] },
    { k: 'hpPct', v: [0.05, 0.09, 0.14, 0.14] },
    { k: 'defPct', v: [0.06, 0.1, 0.16, 0.16] },
    { k: 'er', v: [0.05, 0.09, 0.14, 0.14] },
    { k: 'em', v: [10, 20, 36, 36] },
  ],
  goblet: [
    { k: 'atkPct', v: [0.05, 0.09, 0.14, 0.14] },
    { k: 'hpPct', v: [0.05, 0.09, 0.14, 0.14] },
    { k: 'ember', v: [0.06, 0.1, 0.15, 0.15] },
    { k: 'tide', v: [0.06, 0.1, 0.15, 0.15] },
    { k: 'volt', v: [0.06, 0.1, 0.15, 0.15] },
    { k: 'gust', v: [0.06, 0.1, 0.15, 0.15] },
    { k: 'amber', v: [0.06, 0.1, 0.15, 0.15] },
    { k: 'rime', v: [0.06, 0.1, 0.15, 0.15] },
    { k: 'bloom', v: [0.06, 0.1, 0.15, 0.15] },
  ],
  circlet: [
    { k: 'cr', v: [0.03, 0.06, 0.09, 0.09] },
    { k: 'cd', v: [0.07, 0.12, 0.18, 0.18] },
    { k: 'atkPct', v: [0.05, 0.09, 0.14, 0.14] },
    { k: 'hpPct', v: [0.05, 0.09, 0.14, 0.14] },
    { k: 'heal', v: [0.04, 0.07, 0.12, 0.12] },
  ],
};
const SUBS = [
  { k: 'hp', v: 80 },
  { k: 'atk', v: 8 },
  { k: 'def', v: 8 },
  { k: 'hpPct', v: 0.03 },
  { k: 'atkPct', v: 0.03 },
  { k: 'defPct', v: 0.04 },
  { k: 'em', v: 8 },
  { k: 'cr', v: 0.02 },
  { k: 'cd', v: 0.04 },
  { k: 'er', v: 0.03 },
];

export function activeId(game) {
  return game.party[game.active];
}

export function activeChar(game) {
  return game.roster[activeId(game)];
}

export function makeChar(id) {
  const def = CHARS[id];
  return {
    id,
    lv: 1,
    exp: 0,
    hp: def.hp,
    energy: 20,
    weaponUid: null,
    arts: [null, null, null, null, null],
    skillCd: 0,
    burstFlash: 0,
  };
}

export function makeWeapon(id, lv = 0) {
  return { kind: 'weapon', id, lv, n: 1 };
}

export function makeMat(id, n = 1) {
  return { kind: 'mat', id, n, stack: 1 };
}

export function makeFood(id, n = 1) {
  return { kind: 'food', id, n, stack: 1 };
}

export function makeArtifact(rarity, slot, setId, rng = Math.random) {
  const slots = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
  const slotName = slot || slots[Math.floor(rng() * slots.length)];
  const pool = MAIN[slotName];
  const main = pool[Math.floor(rng() * pool.length)];
  const ri = Math.min(3, Math.max(0, rarity - 2));
  const subs = [];
  const used = new Set([main.k]);
  const count = rarity >= 4 ? 3 : rarity === 3 ? 2 : 1;
  let guard = 0;
  while (subs.length < count && guard++ < 20) {
    const s = SUBS[Math.floor(rng() * SUBS.length)];
    if (used.has(s.k)) continue;
    used.add(s.k);
    subs.push({ k: s.k, v: +(s.v * (1 + ri * 0.25)).toFixed(4) });
  }
  const set = setId || SET_IDS[Math.floor(rng() * SET_IDS.length)];
  return {
    kind: 'artifact',
    id: set + '_' + slotName,
    set,
    slot: slotName,
    rarity,
    main: { k: main.k, v: main.v[ri] },
    subs,
    n: 1,
  };
}

function addStat(bag, k, v) {
  bag[k] = (bag[k] || 0) + v;
}

export function statsOf(game, ch) {
  const def = CHARS[ch.id];
  const lv = ch.lv;
  const bag = {
    hp: def.hp + (lv - 1) * def.hpG,
    atk: def.atk + (lv - 1) * def.atkG,
    def: def.def + (lv - 1) * def.defG,
    hpPct: 0, atkPct: 0, defPct: 0, em: 0, er: 0, cr: 0.05, cd: 0.5, heal: 0,
    ember: 0, tide: 0, volt: 0, rime: 0, gust: 0, amber: 0, bloom: 0, phys: 0,
  };
  const w = itemByUid(game, ch.weaponUid);
  if (w && WEAPONS[w.id]) {
    const wd = WEAPONS[w.id];
    bag.atk += weaponAtk(wd, w.lv);
    if (wd.bonus) for (const k of Object.keys(wd.bonus)) addStat(bag, k, wd.bonus[k]);
  }
  const setCount = {};
  for (const uid of ch.arts) {
    const a = itemByUid(game, uid);
    if (!a) continue;
    addStat(bag, a.main.k, a.main.v);
    for (const s of a.subs) addStat(bag, s.k, s.v);
    setCount[a.set] = (setCount[a.set] || 0) + 1;
  }
  for (const id of Object.keys(setCount)) {
    if (setCount[id] >= 2 && SETS[id]) {
      for (const k of Object.keys(SETS[id].two)) addStat(bag, k, SETS[id].two[k]);
    }
  }
  for (const b of game.buffs) {
    if (b.atkPct) bag.atkPct += b.atkPct;
  }
  return {
    lv,
    hpMax: bag.hp * (1 + bag.hpPct),
    atk: bag.atk * (1 + bag.atkPct),
    def: bag.def * (1 + bag.defPct),
    em: bag.em,
    er: bag.er,
    cr: Math.min(0.85, bag.cr),
    cd: bag.cd,
    heal: bag.heal,
    dmg: {
      phys: bag.phys, ember: bag.ember, tide: bag.tide, volt: bag.volt,
      rime: bag.rime, gust: bag.gust, amber: bag.amber, bloom: bag.bloom,
    },
  };
}

export function refreshStats(game) {
  for (const id of game.owned) {
    const ch = game.roster[id];
    if (!ch) continue;
    ch.stats = statsOf(game, ch);
    if (ch.hp > 0 && ch.hp > ch.stats.hpMax) ch.hp = ch.stats.hpMax;
  }
}

export function itemByUid(game, uid) {
  if (!uid) return null;
  return game.inv.find((i) => i.uid === uid) || null;
}

export function addItem(game, item) {
  if (item.stack) {
    const ex = game.inv.find((i) => i.stack && i.kind === item.kind && i.id === item.id);
    if (ex) {
      ex.n += item.n || 1;
      return ex;
    }
  }
  item.uid = ++game.uid;
  item.n = item.n || 1;
  if (game.inv.length >= 240) {
    toast(game, '背包满了');
    return null;
  }
  game.inv.push(item);
  return item;
}

export function countId(game, id) {
  return game.inv.filter((i) => i.id === id).reduce((s, i) => s + (i.n || 1), 0);
}

export function consume(game, id, n) {
  let left = n;
  for (const it of game.inv) {
    if (it.id !== id || left <= 0) continue;
    const take = Math.min(it.n || 1, left);
    it.n = (it.n || 1) - take;
    left -= take;
  }
  game.inv = game.inv.filter((i) => (i.n || 1) > 0);
  return left <= 0;
}

export function toast(game, text) {
  game.toasts.push({ text, t: 0, life: 2.4 });
  if (game.toasts.length > 5) game.toasts.shift();
}

export function sfx(game, name) {
  game.sfx.push(name);
}

export function grantXp(game, ch, n) {
  if (!ch || n <= 0) return;
  ch.exp += n;
  let leveled = false;
  while (ch.lv < 20 && ch.exp >= expNeed(ch.lv)) {
    ch.exp -= expNeed(ch.lv);
    ch.lv += 1;
    leveled = true;
  }
  if (leveled) {
    refreshStats(game);
    ch.hp = ch.stats.hpMax;
    toast(game, CHARS[ch.id].name + ' 到了 ' + ch.lv + ' 级');
    sfx(game, 'unlock');
  }
}

export function grantPartyXp(game, n) {
  for (const id of game.party) grantXp(game, game.roster[id], n);
}

export function grantAr(game, n) {
  game.arExp += n;
  while (game.ar < 15 && game.arExp >= arNeed(game.ar)) {
    game.arExp -= arNeed(game.ar);
    game.ar += 1;
    toast(game, '阅历 ' + game.ar);
    sfx(game, 'unlock');
    if (game.ar === 2) game.stardust += 40;
    if (game.ar === 3) game.coins += 300;
    if (game.ar === 5) addItem(game, makeArtifact(4, 'circlet', 'hearth'));
    if (game.ar === 8) game.stardust += 80;
  }
}

export function applyPayload(game, payload) {
  if (!payload) return;
  if (payload.type === 'coin') {
    game.coins += payload.n;
    if (!payload.quiet) toast(game, '+' + payload.n + ' 铸币');
    if (!payload.quiet) sfx(game, 'coin');
  } else if (payload.type === 'stardust') {
    game.stardust += payload.n;
    if (!payload.quiet) toast(game, '+' + payload.n + ' 星屑');
    if (!payload.quiet) sfx(game, 'pickup');
  } else if (payload.type === 'xp') {
    grantXp(game, activeChar(game), payload.n);
  } else if (payload.type === 'ar') {
    grantAr(game, payload.n);
  } else if (payload.type === 'item') {
    const it = addItem(game, payload.item);
    if (it && !payload.quiet) {
      toast(game, itemName(it));
      sfx(game, 'pickup');
    }
  }
}

export function itemName(it) {
  if (!it) return '';
  if (it.kind === 'weapon') return WEAPONS[it.id]?.name || it.id;
  if (it.kind === 'mat') return MATS[it.id]?.name || it.id;
  if (it.kind === 'food') return FOODS[it.id]?.name || it.id;
  if (it.kind === 'artifact') {
    const set = SETS[it.set]?.name || '';
    const slot = { flower: '花', plume: '羽', sands: '沙', goblet: '杯', circlet: '冠' }[it.slot] || '';
    return set + slot;
  }
  return it.id;
}

export function itemBlurb(it) {
  if (!it) return '';
  if (it.kind === 'weapon') {
    const w = WEAPONS[it.id];
    return '攻击 ' + weaponAtk(w, it.lv) + (it.lv ? '  +' + it.lv : '');
  }
  if (it.kind === 'mat') return MATS[it.id]?.blurb || '';
  if (it.kind === 'food') return FOODS[it.id]?.blurb || '';
  if (it.kind === 'artifact') return statLabel(it.main.k, it.main.v);
  return '';
}

export function statLabel(k, v) {
  const names = {
    hp: '生命', atk: '攻击', def: '防御', hpPct: '生命', atkPct: '攻击', defPct: '防御',
    em: '元素精通', er: '充能', cr: '暴击', cd: '暴伤', heal: '治疗',
    ember: '炎伤', tide: '水伤', volt: '雷伤', rime: '冰伤', gust: '风伤', amber: '岩伤', bloom: '草伤',
  };
  const pct = ['hpPct', 'atkPct', 'defPct', 'er', 'cr', 'cd', 'heal', 'ember', 'tide', 'volt', 'rime', 'gust', 'amber', 'bloom'].includes(k);
  if (pct) return (names[k] || k) + ' ' + Math.round(v * 100) + '%';
  return (names[k] || k) + ' ' + Math.round(v);
}

export function useFood(game, it) {
  const def = FOODS[it.id];
  if (!def) return;
  const ch = activeChar(game);
  if (def.heal) {
    if (ch.hp <= 0) {
      toast(game, '已经力竭');
      return;
    }
    ch.hp = Math.min(ch.stats.hpMax, ch.hp + ch.stats.hpMax * def.heal);
    toast(game, '吃了' + def.name);
  }
  if (def.stam) {
    game.player.stamina = Math.min(game.player.staminaMax, game.player.stamina + def.stam);
    toast(game, '体力回来了');
  }
  if (def.atkPct) {
    game.buffs = game.buffs.filter((b) => b.id !== 'atkfood');
    game.buffs.push({ id: 'atkfood', atkPct: def.atkPct, t: def.time, name: def.name });
    toast(game, def.name + ' 吃下了');
  }
  consume(game, it.id, 1);
  sfx(game, 'pickup');
}

export function tryUseFirstFood(game) {
  const ch = activeChar(game);
  const needHeal = ch.hp > 0 && ch.hp < ch.stats.hpMax * 0.7;
  const order = needHeal ? ['roast', 'steak', 'brew'] : ['brew', 'roast', 'steak'];
  for (const id of order) {
    const it = game.inv.find((i) => i.kind === 'food' && i.id === id && (i.n || 1) > 0);
    if (it) {
      useFood(game, it);
      return;
    }
  }
  toast(game, '没有能用的食物');
}

export function equipWeapon(game, ch, uid) {
  const it = itemByUid(game, uid);
  if (!it || it.kind !== 'weapon') return;
  const w = WEAPONS[it.id];
  if (w.type !== CHARS[ch.id].weapon) {
    toast(game, '武器不合手');
    return;
  }
  ch.weaponUid = uid;
  sfx(game, 'ui');
}

export function equipArt(game, ch, uid) {
  const it = itemByUid(game, uid);
  if (!it || it.kind !== 'artifact') return;
  const slots = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
  const si = slots.indexOf(it.slot);
  if (si < 0) return;
  for (const id of game.owned) {
    const o = game.roster[id];
    const idx = o.arts.indexOf(uid);
    if (idx >= 0) o.arts[idx] = null;
  }
  ch.arts[si] = uid;
  sfx(game, 'ui');
}

export function unequip(game, ch, slot) {
  if (slot === 'weapon') ch.weaponUid = null;
  else ch.arts[slot] = null;
}

export function sellValue(it) {
  if (!it) return 0;
  if (it.kind === 'weapon') return 40 + (WEAPONS[it.id]?.rarity || 2) * 80;
  if (it.kind === 'artifact') return 30 + it.rarity * 40;
  if (it.kind === 'mat') return 8;
  if (it.kind === 'food') return 15;
  return 0;
}

export function canSell(game, it) {
  if (!it || it.kind === 'mat' && MATS[it.id]?.quest) return false;
  for (const id of game.owned) {
    const ch = game.roster[id];
    if (ch.weaponUid === it.uid) return false;
    if (ch.arts.includes(it.uid)) return false;
  }
  return sellValue(it) > 0;
}

export function sellItem(game, uid, n = 1) {
  const it = itemByUid(game, uid);
  if (!it || !canSell(game, it)) return;
  const qty = Math.min(n, it.n || 1);
  game.coins += sellValue(it) * qty;
  it.n = (it.n || 1) - qty;
  if (it.n <= 0) game.inv = game.inv.filter((i) => i.uid !== uid);
  toast(game, '+' + sellValue(it) * qty + ' 铸币');
  sfx(game, 'coin');
}

export function buy(game, shopId, index) {
  const good = (shopId === 'general' ? (awaitShop(shopId)) : awaitShop(shopId)).goods[index];
  if (!good) return;
  if (game.coins < good.price) {
    toast(game, '铸币不够');
    sfx(game, 'fail');
    return;
  }
  game.coins -= good.price;
  if (good.kind === 'weapon') addItem(game, makeWeapon(good.id));
  else if (good.kind === 'food') addItem(game, makeFood(good.id, 1));
  else addItem(game, makeMat(good.id, 1));
  sfx(game, 'coin');
}

function awaitShop(id) {
  return id === 'general'
    ? { goods: [
      { id: 'roast', kind: 'food', price: 80 },
      { id: 'brew', kind: 'food', price: 120 },
      { id: 'flour', kind: 'mat', price: 30 },
      { id: 'meat', kind: 'mat', price: 40 },
      { id: 'mushroom', kind: 'mat', price: 20 },
      { id: 'sweet', kind: 'mat', price: 20 },
    ] }
    : { goods: [
      { id: 'shore_sword', kind: 'weapon', price: 900 },
      { id: 'forge_clay', kind: 'weapon', price: 1200 },
      { id: 'tide_book', kind: 'weapon', price: 900 },
      { id: 'ridge_spear', kind: 'weapon', price: 1000 },
      { id: 'violet_bow', kind: 'weapon', price: 1000 },
    ] };
}

export function cook(game, recipeId) {
  const rec = { roast: { mushroom: 1 }, brew: { sweet: 2 }, steak: { meat: 1, flour: 1 } }[recipeId];
  if (!rec) return;
  for (const id of Object.keys(rec)) {
    if (countId(game, id) < rec[id]) {
      toast(game, '材料不够');
      return;
    }
  }
  for (const id of Object.keys(rec)) consume(game, id, rec[id]);
  addItem(game, makeFood(recipeId, 1));
  toast(game, '做好了');
  sfx(game, 'pickup');
}

export function enhance(game, uid) {
  const it = itemByUid(game, uid);
  if (!it || it.kind !== 'weapon') return;
  if ((it.lv || 0) >= 6) {
    toast(game, '已经到顶');
    return;
  }
  const cost = { coins: 80 + it.lv * 140, ore: 2 + it.lv * 2 };
  if (game.coins < cost.coins || countId(game, 'ore') < cost.ore) {
    toast(game, '铸币或矿石不够');
    return;
  }
  game.coins -= cost.coins;
  consume(game, 'ore', cost.ore);
  it.lv = (it.lv || 0) + 1;
  toast(game, itemName(it) + ' +' + it.lv);
  sfx(game, 'unlock');
}

export function wishOnce(game) {
  if (game.stardust < 160) {
    toast(game, '星屑不够');
    sfx(game, 'fail');
    return null;
  }
  game.stardust -= 160;
  game.pity = (game.pity || 0) + 1;
  const rng = makeRng((game.uid * 97 + game.pity * 13 + Math.floor(game.clock * 10)) >>> 0);
  let rare = game.pity >= 10;
  if (!rare && rng() < 0.12) rare = true;
  const pool = WISH_POOL.filter((p) => (rare ? p.rare : !p.rare));
  const bag = pool.length ? pool : WISH_POOL;
  let total = 0;
  for (const p of bag) total += p.w;
  let roll = rng() * total;
  let picked = bag[0];
  for (const p of bag) {
    roll -= p.w;
    if (roll <= 0) { picked = p; break; }
  }
  if (picked.rare) game.pity = 0;
  const item = makeWeapon(picked.id);
  addItem(game, item);
  sfx(game, 'unlock');
  return item;
}

export function rollChest(tier, rng = Math.random) {
  const out = [];
  if (tier === 'common') {
    out.push({ type: 'coin', n: irand(rng, 40, 80) });
    out.push({ type: 'stardust', n: irand(rng, 8, 15) });
    if (rng() < 0.7) out.push({ type: 'item', item: makeMat(choice(['mushroom', 'sweet', 'ore']), irand(rng, 1, 2)) });
    if (rng() < 0.45) out.push({ type: 'item', item: makeArtifact(2, null, null, rng) });
  } else if (tier === 'exquisite') {
    out.push({ type: 'coin', n: irand(rng, 90, 150) });
    out.push({ type: 'stardust', n: irand(rng, 20, 35) });
    out.push({ type: 'item', item: makeArtifact(3, null, null, rng) });
    if (rng() < 0.35) out.push({ type: 'item', item: makeWeapon(choice(['shore_sword', 'forge_clay', 'tide_book', 'ridge_spear', 'violet_bow'])) });
  } else {
    out.push({ type: 'coin', n: irand(rng, 160, 240) });
    out.push({ type: 'stardust', n: irand(rng, 50, 80) });
    out.push({ type: 'item', item: makeArtifact(4, null, null, rng) });
  }
  out.push({ type: 'ar', n: tier === 'precious' ? 28 : tier === 'exquisite' ? 18 : 10 });
  return out;
}

export function starterKit(game) {
  game.owned = ['lan', 'chiho', 'mio', 'li'];
  game.party = ['lan', 'chiho', 'mio', 'li'];
  game.roster = {};
  for (const id of game.owned) {
    const ch = makeChar(id);
    game.roster[id] = ch;
    const w = makeWeapon(CHARS[id].startWeapon);
    addItem(game, w);
    ch.weaponUid = w.uid;
  }
  addItem(game, makeFood('roast', 2));
  addItem(game, makeMat('mushroom', 2));
  addItem(game, makeArtifact(2, 'flower', 'hearth'));
  game.coins = 120;
  refreshStats(game);
  for (const id of game.owned) game.roster[id].hp = game.roster[id].stats.hpMax;
}

export function giveChar(game, id) {
  if (game.owned.includes(id)) return;
  const ch = makeChar(id);
  game.roster[id] = ch;
  game.owned.push(id);
  const w = makeWeapon(CHARS[id].startWeapon);
  addItem(game, w);
  ch.weaponUid = w.uid;
  refreshStats(game);
  ch.hp = ch.stats.hpMax;
}

export function swapParty(game, id) {
  if (!game.owned.includes(id)) return;
  if (game.party.includes(id)) {
    toast(game, '已经在队伍里');
    return;
  }
  const cur = activeId(game);
  const idx = game.party.indexOf(cur);
  game.party[idx] = id;
  if (game.roster[id].hp <= 0) {
    toast(game, '已经力竭');
  }
  sfx(game, 'ui');
}

export { choice };
