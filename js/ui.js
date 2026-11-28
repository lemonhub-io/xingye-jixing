import {
  CHARS, EL, LOOK, WEAPONS, FOODS, MATS, SHOPS, RECIPES, SLOT_NAME,
  RARITY_COLOR, dayPhase, enhanceCost, expNeed,
} from './data.js';
import {
  itemName, itemBlurb, statLabel, itemByUid, canSell, sellValue, countId,
  useFood, equipWeapon, equipArt, unequip, buy, sellItem, cook, enhance, wishOnce, swapParty,
} from './items.js';
import { paintMap, mapLayout } from './render.js';
import { teleportTo, advanceTalk, chooseTalk, trackerOf } from './sim.js';
import { hasSave, writeSettings } from './save.js';
import { TILE } from './const.js';

const SLOTS = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
const WEAPON_NAME = { sword: '单手剑', claymore: '双手剑', catalyst: '法器', polearm: '长柄', bow: '弓' };

let api = null;
let menuKey = '';
let talkKey = '';
let partyKey = '';
let toastKey = '';
let bannerText = '';
let trackKey = '';
let viewId = null;

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function $(id) { return document.getElementById(id); }

export function mount(next) {
  api = next;
  $('btn-new').addEventListener('click', () => api.newGame());
  $('btn-continue').addEventListener('click', () => api.continue());
  $('btn-help').addEventListener('click', () => api.help());
  $('btn-mute').addEventListener('click', () => {
    const game = api.get();
    game.settings.mute = !game.settings.mute;
    writeSettings(game.settings);
  });
  $('party').addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    const game = api.get();
    if (game.mode !== 'play') return;
    api.switch(Number(b.dataset.i));
  });
  $('talk').addEventListener('click', (e) => {
    const game = api.get();
    const choice = e.target.closest('[data-choice]');
    if (choice) {
      chooseTalk(game, Number(choice.dataset.choice));
      return;
    }
    if (game.talk && game.talk.choices) return;
    advanceTalk(game);
  });
  $('overlay').addEventListener('click', onOverlay);
}

function onOverlay(e) {
  if (e.target.id === 'overlay') {
    api.close();
    return;
  }
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const game = api.get();
  const act = btn.dataset.act;
  if (act === 'close' || act === 'resume' || act === 'cancel') api.close();
  else if (act === 'save') api.save();
  else if (act === 'title') api.title();
  else if (act === 'help') api.help();
  else if (act === 'confirm') api.confirmNew();
  else if (act === 'tab') game.uiTab = btn.dataset.tab;
  else if (act === 'track') game.tracked = btn.dataset.id;
  else if (act === 'view') viewId = btn.dataset.id;
  else if (act === 'join') swapParty(game, btn.dataset.id);
  else if (act === 'field') {
    const idx = game.party.indexOf(btn.dataset.id);
    const ch = game.roster[btn.dataset.id];
    if (idx >= 0 && ch && ch.hp > 0) game.active = idx;
    else if (ch && ch.hp <= 0) api.note('已经力竭');
  }
  else if (act === 'slot') game.slotPick = btn.dataset.slot === 'weapon' ? 'weapon' : Number(btn.dataset.slot);
  else if (act === 'unequip') {
    const ch = currentChar(game);
    if (ch) unequip(game, ch, btn.dataset.slot === 'weapon' ? 'weapon' : Number(btn.dataset.slot));
  }
  else if (act === 'equip') {
    const ch = currentChar(game);
    const it = itemByUid(game, Number(btn.dataset.uid));
    if (!ch || !it) return;
    if (it.kind === 'weapon') equipWeapon(game, ch, it.uid);
    else equipArt(game, ch, it.uid);
  }
  else if (act === 'use') {
    const it = itemByUid(game, Number(btn.dataset.uid));
    if (it) useFood(game, it);
  }
  else if (act === 'sell') sellItem(game, Number(btn.dataset.uid), 1);
  else if (act === 'buy') buy(game, game.shopId || (game.mode === 'forge' ? 'smith' : 'general'), Number(btn.dataset.i));
  else if (act === 'recipe') cook(game, btn.dataset.id);
  else if (act === 'enhance') enhance(game, Number(btn.dataset.uid));
  else if (act === 'wish') {
    const item = wishOnce(game);
    if (item) {
      game.wishAnim = {
        uid: item.uid,
        name: itemName(item),
        rarity: WEAPONS[item.id]?.rarity || 3,
      };
    }
  }
}

function currentChar(game) {
  if (!viewId || !game.roster[viewId]) viewId = game.party[game.active] || game.owned[0] || null;
  return viewId ? game.roster[viewId] : null;
}

function sheet(title, body, closeLabel) {
  return `<div class="sheet"><div class="head"><h2>${esc(title)}</h2><button class="ghost" type="button" data-act="close">${esc(closeLabel || '关闭')}</button></div>${body}</div>`;
}

function goodName(g) {
  if (g.kind === 'weapon') return WEAPONS[g.id]?.name || g.id;
  if (g.kind === 'food') return FOODS[g.id]?.name || g.id;
  return MATS[g.id]?.name || g.id;
}

function itemRow(it, extra) {
  const rare = it.kind === 'weapon' ? WEAPONS[it.id]?.rarity : it.kind === 'artifact' ? it.rarity : 0;
  const color = RARITY_COLOR[rare] || 'transparent';
  const n = (it.n || 1) > 1 ? '  ' + it.n : '';
  return `<div class="row"><i class="rarity" style="background:${color}"></i><span>${esc(itemName(it) + n)}<br><small>${esc(itemBlurb(it))}</small></span>${extra || ''}</div>`;
}

function bagBody(game) {
  const tabs = [['all', '全部'], ['weapon', '武器'], ['artifact', '圣遗物'], ['food', '食物'], ['mat', '材料']];
  const tab = game.uiTab || 'all';
  const list = game.inv.filter((it) => tab === 'all' || it.kind === tab);
  const rows = list.length
    ? list.map((it) => {
      let extra = '';
      if (it.kind === 'food') extra += `<button class="act" type="button" data-act="use" data-uid="${it.uid}">使用</button>`;
      return itemRow(it, extra);
    }).join('')
    : '<p class="lead">这里还空着</p>';
  return `<div class="tabs">${tabs.map(([id, name]) => `<button type="button" data-act="tab" data-tab="${id}" class="${tab === id ? 'on' : ''}">${name}</button>`).join('')}</div>${rows}`;
}

function charBody(game) {
  const ch = currentChar(game);
  if (!ch) return '<p class="lead">还没有同行的人</p>';
  const def = CHARS[ch.id];
  const look = LOOK[ch.id];
  const st = ch.stats || { hpMax: ch.hp, atk: 0, def: 0, em: 0, cr: 0.05, cd: 0.5, er: 0 };
  const portraits = game.owned.map((id) => {
    const c = game.roster[id];
    const d = CHARS[id];
    const inParty = game.party.includes(id);
    return `<button class="portrait ${id === ch.id ? 'on' : ''}" type="button" data-act="view" data-id="${id}"><span>${esc(d.name)}<br><small>${esc(d.title)}</small></span><small>${inParty ? '队伍' : ''}</small></button>`;
  }).join('');
  const slotBtn = (key, label, uid) => {
    const it = itemByUid(game, uid);
    const on = String(game.slotPick) === String(key);
    return `<button class="slot ${on ? 'on' : ''}" type="button" data-act="slot" data-slot="${key}"><span>${label}<br><small>${esc(it ? itemName(it) : '空')}</small></span></button>`;
  };
  const slots = slotBtn('weapon', WEAPON_NAME[def.weapon] || '武器', ch.weaponUid)
    + SLOTS.map((s, i) => slotBtn(i, SLOT_NAME[i], ch.arts[i])).join('');
  const pool = candidates(game, ch).map((it) => {
    const worn = it.uid === ch.weaponUid || ch.arts.includes(it.uid);
    return itemRow(it, worn ? '<small>装备中</small>' : `<button class="act" type="button" data-act="equip" data-uid="${it.uid}">装备</button>`);
  }).join('') || '<p>没有合用的</p>';
  const unequipSlot = game.slotPick === 'weapon' ? 'weapon' : game.slotPick;
  const actions = game.party.includes(ch.id)
    ? (game.party[game.active] === ch.id ? '<span class="meta">当前</span>' : `<button class="inline" type="button" data-act="field" data-id="${ch.id}">上场</button>`)
    : `<button class="inline" type="button" data-act="join" data-id="${ch.id}">编入</button>`;
  const need = expNeed(ch.lv);
  return `<div class="split"><div>${portraits}</div><div>
    <div class="lead" style="color:${look.hair2}">${esc(def.name)}</div>
    <div class="meta">${esc(def.title)}  ${esc(EL[def.element].name)}  ${esc(WEAPON_NAME[def.weapon])}</div>
    <p>${esc(def.blurb)}</p>
    <div class="stat"><span>等级 ${ch.lv}</span><span>${Math.floor(ch.exp)} / ${need}</span></div>
    <div class="stat"><span>生命</span><span>${Math.round(ch.hp)} / ${Math.round(st.hpMax)}</span></div>
    <div class="stat"><span>攻击</span><span>${Math.round(st.atk)}</span></div>
    <div class="stat"><span>防御</span><span>${Math.round(st.def)}</span></div>
    <div class="stat"><span>精通</span><span>${Math.round(st.em)}</span></div>
    <div class="stat"><span>暴击</span><span>${Math.round(st.cr * 100)}%</span></div>
    <div class="stat"><span>暴伤</span><span>${Math.round(st.cd * 100)}%</span></div>
    <div class="stat"><span>充能</span><span>${Math.round((st.er || 0) * 100)}%</span></div>
    <div style="margin-top:8px">${actions}</div>
  </div><div>${slots}<button class="ghost" type="button" data-act="unequip" data-slot="${unequipSlot}">卸下</button><div style="margin-top:10px">${pool}</div></div></div>`;
}

function candidates(game, ch) {
  if (game.slotPick === 'weapon') {
    const type = CHARS[ch.id].weapon;
    return game.inv.filter((it) => it.kind === 'weapon' && WEAPONS[it.id]?.type === type);
  }
  const slot = SLOTS[game.slotPick];
  return game.inv.filter((it) => it.kind === 'artifact' && it.slot === slot);
}

function questBody(game) {
  const detail = trackerOf(game);
  const rows = Object.keys(game.quests).map((id) => {
    const q = game.quests[id];
    const on = game.tracked === id;
    const lines = on && detail && (detail.title === q.title) ? detail.lines.map((l) => `<div class="meta">${esc(l)}</div>`).join('') : '';
    return `<button class="row ${on ? 'on' : ''}" type="button" data-act="track" data-id="${esc(id)}"><span>${esc(q.title)}${q.done ? '  完成' : ''}${lines}</span></button>`;
  }).join('');
  return rows || '<p class="lead">没有记下的事</p>';
}

function shopBody(game, forge) {
  const shop = SHOPS[game.shopId] || SHOPS[forge ? 'smith' : 'general'];
  const goods = shop.goods.map((g, i) => `<button class="row" type="button" data-act="buy" data-i="${i}"><span>${esc(goodName(g))}</span><span>${g.price}</span></button>`).join('');
  const sell = game.inv.filter((it) => canSell(game, it)).map((it) => itemRow(it, `<button class="act" type="button" data-act="sell" data-uid="${it.uid}">出售 ${sellValue(it)}</button>`)).join('') || '<p>没有能卖的</p>';
  let top = '';
  if (forge) {
    const weapons = game.inv.filter((it) => it.kind === 'weapon');
    top = weapons.map((it) => {
      const cost = enhanceCost(it.lv || 0);
      const label = (it.lv || 0) >= 6 ? '已经到顶' : `强化  ${cost.coins} 铸币  ${cost.ore} 矿石`;
      return itemRow(it, (it.lv || 0) >= 6 ? `<small>${label}</small>` : `<button class="act" type="button" data-act="enhance" data-uid="${it.uid}">${label}</button>`);
    }).join('') || '<p>没有武器</p>';
    top = `<h3>强化</h3><p class="meta">矿石 ${countId(game, 'ore')}</p>${top}<h3>买</h3>`;
  }
  return `${top}${goods}<h3>卖</h3>${sell}`;
}

function cookBody(game) {
  return RECIPES.map((r) => {
    const need = Object.keys(r.need).map((id) => `${MATS[id]?.name || id} ${countId(game, id)}/${r.need[id]}`).join('  ');
    return `<button class="row" type="button" data-act="recipe" data-id="${r.id}"><span>${esc(r.name)}<br><small>${esc(need)}</small></span></button>`;
  }).join('');
}

function wishBody(game) {
  const anim = game.wishAnim;
  const drop = anim ? `<div class="drop" style="color:${RARITY_COLOR[anim.rarity] || '#12151a'}">${esc(anim.name)}</div>` : '';
  return `<div class="wish">${drop}<div>星屑 ${game.stardust}</div><div>一次 160</div><div>保底 ${game.pity || 0} 满 10</div><button class="go" type="button" data-act="wish">祈愿</button><p class="meta">这里只出武器 人要自己在路上遇见</p></div>`;
}

function pauseBody() {
  return `<div class="wish"><button class="go" type="button" data-act="resume">继续</button><button class="go" type="button" data-act="save">存档</button><button class="go" type="button" data-act="help">操作</button><button class="go" type="button" data-act="title">回到标题</button></div>`;
}

function helpBody() {
  const lines = [
    'WASD 移动',
    'Shift 冲刺',
    '空格 点按闪避 按住滑翔',
    '鼠标左键 攻击 按住蓄力',
    '鼠标右键 闪避',
    'E 元素战技',
    'Q 元素爆发',
    'F 互动',
    'G 按住 元素视野',
    'R 食物',
    '1 到 4 切换角色',
    'C 角色',
    'B 背包',
    'L 任务',
    'M 地图',
    'Esc 暂停',
    '触屏 左下拖动移动 推满冲刺',
    '点地面或攻击 点按出手 按住蓄力',
    '拖攻击键瞄准',
    '闪避 按住滑翔 按住视野',
    '食 战技 爆发 互动',
    '点头像换人 小地图打开地图',
  ];
  return `<div class="lead">${lines.map((l) => `<div>${l}</div>`).join('')}</div><p>元素附着之后再用另一种元素打上去 会起反应</p><p>滑翔能过断口 游泳会耗体力</p>`;
}

function confirmBody() {
  return `<p class="lead">现有记录会被换成新的旅程</p><button class="go" type="button" data-act="confirm">覆盖</button><button class="ghost" type="button" data-act="cancel">留下</button>`;
}

function menuHtml(game) {
  if (game.mode === 'bag') return sheet('背包', bagBody(game));
  if (game.mode === 'party') return sheet('角色', charBody(game));
  if (game.mode === 'quest') return sheet('任务', questBody(game));
  if (game.mode === 'map') return sheet('地图', '<canvas id="mapc"></canvas><p class="meta">点已记住的锚点可以传送</p>');
  if (game.mode === 'shop') return sheet((SHOPS[game.shopId] || SHOPS.general).name, shopBody(game, false));
  if (game.mode === 'forge') return sheet('老铸的炉', shopBody(game, true));
  if (game.mode === 'cook') return sheet('烹饪', cookBody(game));
  if (game.mode === 'wish') return sheet('祈愿', wishBody(game));
  if (game.mode === 'pause') return sheet('暂停', pauseBody(), '继续');
  if (game.mode === 'help') return sheet('操作', helpBody());
  if (game.mode === 'confirm') return sheet('覆盖旅程', confirmBody());
  return '';
}

function signature(game) {
  const bits = game.owned.map((id) => {
    const c = game.roster[id];
    if (!c) return id;
    return [id, c.lv, Math.round(c.hp), c.weaponUid, (c.arts || []).join('.')].join(':');
  }).join('|');
  const items = game.inv.map((i) => i.uid + ':' + (i.n || 1) + ':' + (i.lv || 0)).join(',');
  const quests = Object.keys(game.quests).map((id) => id + (game.quests[id].done || 0)).join(',');
  return [
    game.mode, game.uiTab, game.slotPick, game.shopId, game.tracked, viewId,
    game.coins, game.stardust, game.pity, game.wishAnim && game.wishAnim.uid,
    game.party.join(','), game.active, bits, items, quests,
  ].join('#');
}

function paintWorldMap(game) {
  const c = $('mapc');
  if (!c || !game.world) return;
  const rect = c.getBoundingClientRect();
  c.width = Math.max(320, Math.floor(rect.width) || 640);
  c.height = Math.max(240, Math.floor(rect.height) || 420);
  paintMap(game, c);
  c.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const live = api.get();
    const box = c.getBoundingClientRect();
    const sx = (ev.clientX - box.left) * (c.width / box.width);
    const sy = (ev.clientY - box.top) * (c.height / box.height);
    const lay = mapLayout(c.width, c.height, live.world);
    const wx = (sx - lay.ox) / lay.scale * TILE;
    const wy = (sy - lay.oy) / lay.scale * TILE;
    let best = null;
    let bd = (28 / lay.scale) * TILE;
    for (const t of live.world.templates) {
      if (t.kind !== 'statue' && t.kind !== 'waypoint') continue;
      if (!live.flags['wp:' + t.id]) continue;
      const d = Math.hypot(t.x - wx, t.y - wy);
      if (d < bd) { bd = d; best = t; }
    }
    if (best) teleportTo(live, best.id);
  });
}

function syncMenu(game) {
  const overlay = $('overlay');
  const open = game.mode !== 'play' && game.mode !== 'title' && game.mode !== 'talk';
  if (!open) {
    if (!overlay.hidden) overlay.hidden = true;
    menuKey = '';
    if (game.mode !== 'wish') game.wishAnim = null;
    return;
  }
  const key = signature(game);
  if (key === menuKey && !overlay.hidden) return;
  menuKey = key;
  overlay.hidden = false;
  overlay.innerHTML = menuHtml(game);
  if (game.mode === 'map') paintWorldMap(game);
}

function syncTalk(game) {
  const el = $('talk');
  if (game.mode !== 'talk' || !game.talk) {
    el.hidden = true;
    talkKey = '';
    return;
  }
  el.hidden = false;
  const t = game.talk;
  const line = t.lines[t.i] || t.lines[0];
  const key = (line?.name || '') + '|' + (line?.text || '') + '|' + (t.choices ? t.choices.map((c) => c.label).join('/') : '');
  if (key === talkKey) return;
  talkKey = key;
  $('talk-name').textContent = line?.name || '';
  $('talk-text').textContent = line?.text || '';
  const box = $('talk-choices');
  box.innerHTML = t.choices ? t.choices.map((c, i) => `<button type="button" data-choice="${i}">${esc(c.label)}</button>`).join('') : '';
  $('talk-next').hidden = !!t.choices;
}

function syncParty(game) {
  const box = $('party');
  const key = game.party.join(',');
  if (key !== partyKey) {
    partyKey = key;
    box.innerHTML = game.party.map((id, i) => {
      const look = LOOK[id] || LOOK.lan;
      const name = CHARS[id]?.name || id;
      return `<button type="button" data-i="${i}" style="--hair:${look.hair};--cloth:${look.cloth}"><i></i><b>${esc(name)}</b><em></em></button>`;
    }).join('');
  }
  game.party.forEach((id, i) => {
    const btn = box.querySelector(`[data-i="${i}"]`);
    const ch = game.roster[id];
    if (!btn || !ch) return;
    btn.classList.toggle('on', i === game.active);
    btn.classList.toggle('dead', ch.hp <= 0);
    const em = btn.querySelector('em');
    if (em && ch.stats) em.style.width = Math.max(0, Math.min(1, ch.hp / ch.stats.hpMax)) * 100 + '%';
  });
}

export function sync(game) {
  const app = $('app');
  const mode = game.mode === 'title' ? 'mode-title' : game.mode === 'talk' ? 'mode-talk' : game.mode === 'play' ? 'mode-play' : 'mode-menu';
  const bare = game.party.length ? '' : ' bare';
  const cls = mode + bare;
  if (app.className !== cls) app.className = cls;

  const cont = $('btn-continue');
  if (game.mode === 'title') cont.hidden = !hasSave();

  $('btn-mute').textContent = game.settings.mute ? '有声' : '静音';

  const ch = game.party.length ? game.roster[game.party[game.active]] : null;
  const def = ch ? CHARS[ch.id] : null;
  if (ch && def && ch.stats) {
    $('elname').textContent = def.name + '  ' + EL[def.element].name;
    $('hpfill').style.width = Math.max(0, Math.min(1, ch.hp / ch.stats.hpMax)) * 100 + '%';
    const cost = def.burst.cost;
    const e = $('sk-e');
    const q = $('sk-q');
    e.classList.toggle('ready', ch.skillCd <= 0);
    q.classList.toggle('ready', ch.energy >= cost);
    $('cd-e').textContent = ch.skillCd > 0.05 ? String(Math.ceil(ch.skillCd)) : '';
    $('cd-q').textContent = String(Math.floor(ch.energy));
    const te = $('t-cd-e');
    const tq = $('t-cd-q');
    if (te) te.textContent = $('cd-e').textContent;
    if (tq) tq.textContent = $('cd-q').textContent;
    $('t-skill')?.classList.toggle('ready', ch.skillCd <= 0);
    $('t-burst')?.classList.toggle('ready', ch.energy >= cost);
    const low = ch.hp > 0 && ch.hp / ch.stats.hpMax < 0.28;
    $('vignette').classList.toggle('low', low && game.mode === 'play');
  } else {
    $('vignette').classList.remove('low');
  }
  const p = game.player;
  $('stamfill').style.width = (p.staminaMax ? Math.max(0, Math.min(1, p.stamina / p.staminaMax)) : 0) * 100 + '%';
  const shieldCap = ch && ch.stats ? ch.stats.hpMax * 0.5 : 1;
  $('shieldfill').style.width = Math.max(0, Math.min(1, p.shield / shieldCap)) * 100 + '%';

  $('phase').textContent = [game.regionName || '星野', dayPhase(game.hour), '见闻 ' + (game.ar || 1)].join('\n');
  $('coins').textContent = '铸币 ' + (game.coins || 0);
  $('dust').textContent = '星屑 ' + (game.stardust || 0);

  const boss = game.entities.find((e) => e.enemy === 'boss' && !e.dead && e.dying == null);
  const bar = $('bossbar');
  bar.hidden = !boss || game.mode === 'title';
  if (boss) {
    $('bossname').textContent = boss.name;
    $('bossfill').style.width = Math.max(0, boss.hp / boss.maxHp) * 100 + '%';
  }

  const prompt = $('prompt');
  const showPrompt = game.mode === 'play' && game.prompt;
  prompt.hidden = !showPrompt;
  if (showPrompt) prompt.textContent = game.prompt;
  const interact = $('t-interact');
  if (interact) {
    interact.hidden = !showPrompt;
    if (showPrompt) interact.textContent = game.prompt.replace(/^F\s+/, '');
  }

  const combo = $('combo');
  combo.hidden = !(game.combo && game.combo.n >= 2);
  if (!combo.hidden) combo.textContent = String(game.combo.n);

  const texts = game.toasts.map((t) => t.text).join('\n');
  if (texts !== toastKey) {
    toastKey = texts;
    $('toasts').innerHTML = game.toasts.map((t) => `<div>${esc(t.text)}</div>`).join('');
  }

  const banner = $('banner');
  if (game.banner && game.banner.text) {
    banner.hidden = false;
    if (bannerText !== game.banner.text) {
      bannerText = game.banner.text;
      banner.textContent = game.banner.text;
      banner.style.animation = 'none';
      void banner.offsetWidth;
      banner.style.animation = '';
    }
  } else {
    banner.hidden = true;
    bannerText = '';
  }

  const tr = game.mode === 'play' ? game.track : null;
  const tk = tr ? tr.title + '|' + tr.lines.join('|') : '';
  if (tk !== trackKey) {
    trackKey = tk;
    $('tracker').innerHTML = tr ? `<b>${esc(tr.title)}</b>${tr.lines.map((l) => `<div>${esc(l)}</div>`).join('')}` : '';
  }

  syncParty(game);
  syncTalk(game);
  syncMenu(game);
}
