export const EL = {
  gust: { name: '风', color: '#7ed0a8' },
  ember: { name: '炎', color: '#e36a3a' },
  tide: { name: '水', color: '#3aa0c8' },
  volt: { name: '雷', color: '#c9a0e6' },
  rime: { name: '冰', color: '#a9d4e8' },
  amber: { name: '岩', color: '#e0b15a' },
  bloom: { name: '草', color: '#8fce6a' },
  phys: { name: '物理', color: '#f4efe4' },
};

export const SWIRLABLE = new Set(['ember', 'tide', 'volt', 'rime', 'bloom']);
export const CRYSTAL = new Set(['ember', 'tide', 'volt', 'rime', 'bloom']);

export const CHARS = {
  lan: {
    id: 'lan', name: '岚', title: '岸上的风', element: 'gust', weapon: 'sword',
    hp: 820, hpG: 52, atk: 24, atkG: 2.6, def: 32, defG: 3.4,
    na: { dur: 1.02, hits: [
      { t: 0.1, mult: 0.5, reach: 26, r: 34 },
      { t: 0.28, mult: 0.55, reach: 28, r: 36 },
      { t: 0.48, mult: 0.66, reach: 30, r: 38 },
      { t: 0.74, mult: 1.02, reach: 34, r: 48 },
    ] },
    charge: { wind: 0.32, dur: 0.62, hitT: 0.36, mult: 1.45, reach: 34, r: 52, stamina: 20 },
    skill: { cd: 6, dur: 0.32, dash: 168, mult: 1.55, r: 34, energy: 12 },
    burst: { cost: 60, dur: 0.4, hitT: 0.16, mult: 2.1, r: 96, field: 8 },
    startWeapon: 'old_sword',
    blurb: '剑走得很快。风会替她把元素摊开。',
  },
  chiho: {
    id: 'chiho', name: '赤穗', title: '炉边的人', element: 'ember', weapon: 'claymore',
    hp: 1040, hpG: 64, atk: 28, atkG: 3.2, def: 42, defG: 4.2,
    na: { dur: 1.22, hits: [
      { t: 0.16, mult: 0.82, reach: 30, r: 40 },
      { t: 0.42, mult: 0.9, reach: 32, r: 42 },
      { t: 0.78, mult: 1.45, reach: 36, r: 52 },
    ] },
    charge: { wind: 0.4, dur: 0.78, hitT: 0.48, mult: 1.9, reach: 28, r: 58, stamina: 25 },
    skill: { cd: 10, dur: 0.48, slam: 72, mult: 2.15, r: 72, energy: 14 },
    burst: { cost: 80, dur: 0.5, hitT: 0.22, mult: 2.5, r: 78, infuse: 10 },
    startWeapon: 'train_clay',
    blurb: '大剑很沉。点燃之后会更沉一点。',
  },
  mio: {
    id: 'mio', name: '澪', title: '听潮', element: 'tide', weapon: 'catalyst',
    hp: 780, hpG: 46, atk: 22, atkG: 2.3, def: 28, defG: 3,
    na: { dur: 1.15, hits: [
      { t: 0.16, mult: 0.48, proj: 1 },
      { t: 0.42, mult: 0.52, proj: 1 },
      { t: 0.74, mult: 0.7, proj: 1 },
    ] },
    charge: { wind: 0.34, dur: 0.6, hitT: 0.36, mult: 1.35, proj: 1, stamina: 20 },
    skill: { cd: 12, dur: 0.35, heal: 1, r: 86, mult: 0.4, energy: 16 },
    burst: { cost: 70, dur: 0.45, hitT: 0.2, mult: 1.7, r: 100, healPct: 0.34 },
    startWeapon: 'water_book',
    blurb: '水能打人，也能把人捞回来。',
  },
  li: {
    id: 'li', name: '砾', title: '柱客', element: 'amber', weapon: 'polearm',
    hp: 1120, hpG: 70, atk: 20, atkG: 2.1, def: 68, defG: 6.5,
    na: { dur: 1.08, hits: [
      { t: 0.1, mult: 0.46, reach: 36, r: 30 },
      { t: 0.26, mult: 0.5, reach: 38, r: 30 },
      { t: 0.46, mult: 0.58, reach: 40, r: 32 },
      { t: 0.7, mult: 0.92, reach: 44, r: 36 },
    ] },
    charge: { wind: 0.3, dur: 0.55, hitT: 0.32, mult: 1.3, reach: 48, r: 34, stamina: 20 },
    skill: { cd: 12, dur: 0.3, shield: 1, pillar: 1, energy: 12 },
    burst: { cost: 60, dur: 0.42, hitT: 0.18, mult: 1.8, r: 88 },
    startWeapon: 'bamboo_spear',
    blurb: '盾在人身上，柱子留给机关。',
  },
  shun: {
    id: 'shun', name: '瞬', title: '先听到雷的人', element: 'volt', weapon: 'bow',
    hp: 800, hpG: 48, atk: 26, atkG: 2.7, def: 30, defG: 3.2,
    na: { dur: 0.92, hits: [
      { t: 0.12, mult: 0.46, proj: 1 },
      { t: 0.32, mult: 0.5, proj: 1 },
      { t: 0.58, mult: 0.72, proj: 1 },
    ] },
    charge: { wind: 0.45, dur: 0.7, hitT: 0.5, mult: 1.6, proj: 1, stamina: 22 },
    skill: { cd: 9, dur: 0.25, mark: 1, energy: 10 },
    burst: { cost: 70, dur: 0.4, hitT: 0.15, storm: 8, mult: 0.85, r: 120 },
    startWeapon: 'practice_bow',
    blurb: '先标记，再让雷自己找过去。',
  },
};

export const LOOK = {
  lan: { hair: '#1f4f4a', hair2: '#b6f0dc', skin: '#f2c9a8', cloth: '#f7f4ee', cloth2: '#1d3d3a', accent: '#e6c98a', cape: '#e7f3ee' },
  chiho: { hair: '#7a2e2a', hair2: '#e8c07a', skin: '#e8b898', cloth: '#b8432f', cloth2: '#2a1614', accent: '#e6c98a' },
  mio: { hair: '#2a4e86', hair2: '#f7fbff', skin: '#f6d2bc', cloth: '#f4fbff', cloth2: '#245888', accent: '#9fd4ea' },
  li: { hair: '#4a3b30', hair2: '#e0b15a', skin: '#e0b090', cloth: '#c6a15a', cloth2: '#3a332c', accent: '#8d7344' },
  shun: { hair: '#3a2a55', hair2: '#ead8ff', skin: '#f0c8b0', cloth: '#6b4c96', cloth2: '#22182e', accent: '#d2b4f0' },
};

export const WEAPONS = {
  old_sword: { name: '旧短剑', type: 'sword', rarity: 2, atk: 26 },
  train_clay: { name: '练手大剑', type: 'claymore', rarity: 2, atk: 33 },
  water_book: { name: '水纹书', type: 'catalyst', rarity: 2, atk: 24 },
  bamboo_spear: { name: '竹枪', type: 'polearm', rarity: 2, atk: 28 },
  practice_bow: { name: '学徒弓', type: 'bow', rarity: 2, atk: 26 },
  shore_sword: { name: '岸风剑', type: 'sword', rarity: 3, atk: 40 },
  forge_clay: { name: '锻火大剑', type: 'claymore', rarity: 3, atk: 48 },
  tide_book: { name: '听潮笔记', type: 'catalyst', rarity: 3, atk: 38 },
  ridge_spear: { name: '岩脊枪', type: 'polearm', rarity: 3, atk: 44 },
  violet_bow: { name: '紫电弓', type: 'bow', rarity: 3, atk: 42 },
  star_sword: { name: '拾星', type: 'sword', rarity: 4, atk: 52, bonus: { gust: 0.12 } },
  star_clay: { name: '炉心', type: 'claymore', rarity: 4, atk: 58, bonus: { ember: 0.12 } },
  star_book: { name: '月潮', type: 'catalyst', rarity: 4, atk: 50, bonus: { tide: 0.12, heal: 0.08 } },
  star_spear: { name: '柱颂', type: 'polearm', rarity: 4, atk: 54, bonus: { amber: 0.1, defPct: 0.08 } },
  star_bow: { name: '鸣神', type: 'bow', rarity: 4, atk: 51, bonus: { volt: 0.15 } },
  journey_sword: { name: '纪行剑', type: 'sword', rarity: 5, atk: 62, bonus: { gust: 0.18, atkPct: 0.08 } },
};

export const WISH_POOL = [
  { id: 'shore_sword', w: 8 },
  { id: 'forge_clay', w: 8 },
  { id: 'tide_book', w: 8 },
  { id: 'ridge_spear', w: 8 },
  { id: 'violet_bow', w: 8 },
  { id: 'star_sword', w: 2, rare: 1 },
  { id: 'star_clay', w: 2, rare: 1 },
  { id: 'star_book', w: 2, rare: 1 },
  { id: 'star_spear', w: 2, rare: 1 },
  { id: 'star_bow', w: 2, rare: 1 },
];

export const SETS = {
  farwind: { name: '远行风客', two: { gust: 0.15 } },
  hearth: { name: '炉边余温', two: { atkPct: 0.18 } },
  tidepoem: { name: '潮汐诗页', two: { heal: 0.15, hpPct: 0.12 } },
  bedrock: { name: '磐岩列阵', two: { defPct: 0.2 } },
  thunder: { name: '雷樱夜', two: { volt: 0.15 } },
};

export const SLOT_NAME = ['花', '羽', '沙', '杯', '冠'];

export const MATS = {
  mushroom: { name: '蘑菇', blurb: '林边和营地边都有' },
  sweet: { name: '甜甜花', blurb: '平原上的小黄花' },
  meat: { name: '兽肉', blurb: '走兽掉的' },
  flour: { name: '面粉', blurb: '港里的铺子有卖' },
  ore: { name: '矿石', blurb: '打岩石或者去矿洞' },
  letter: { name: '白的信', blurb: '交给翠幕林的苔', quest: 1 },
};

export const FOODS = {
  roast: { name: '烤蘑菇', blurb: '回复生命', heal: 0.34 },
  brew: { name: '甜花茶', blurb: '回复体力', stam: 55 },
  steak: { name: '肉排', blurb: '攻击提升 持续三分钟', atkPct: 0.18, time: 180 },
};

export const RECIPES = [
  { id: 'roast', need: { mushroom: 1 }, name: '烤蘑菇' },
  { id: 'brew', need: { sweet: 2 }, name: '甜花茶' },
  { id: 'steak', need: { meat: 1, flour: 1 }, name: '肉排' },
];

export const SHOPS = {
  general: {
    name: '小满的铺子',
    goods: [
      { id: 'roast', kind: 'food', price: 80 },
      { id: 'brew', kind: 'food', price: 120 },
      { id: 'flour', kind: 'mat', price: 30 },
      { id: 'meat', kind: 'mat', price: 40 },
      { id: 'mushroom', kind: 'mat', price: 20 },
      { id: 'sweet', kind: 'mat', price: 20 },
    ],
  },
  smith: {
    name: '老铸的炉',
    goods: [
      { id: 'shore_sword', kind: 'weapon', price: 900 },
      { id: 'forge_clay', kind: 'weapon', price: 1200 },
      { id: 'tide_book', kind: 'weapon', price: 900 },
      { id: 'ridge_spear', kind: 'weapon', price: 1000 },
      { id: 'violet_bow', kind: 'weapon', price: 1000 },
    ],
  },
};

export const ENEMIES = {
  melee: {
    name: '野脊民', ai: 'melee', shape: 'human', hp: 160, def: 10, power: 78,
    aggro: 148, range: 36, windup: 0.48, recover: 0.42, cd: 1.25, speed: 74, r: 12,
    el: 'phys', xp: 18, coins: [8, 16], respawn: 75,
  },
  ranged: {
    name: '野脊投手', ai: 'ranged', shape: 'human', hp: 120, def: 8, power: 64,
    aggro: 210, range: 168, windup: 0.55, recover: 0.5, cd: 1.7, speed: 68, r: 12,
    el: 'phys', xp: 18, coins: [8, 14], respawn: 75,
  },
  elite: {
    name: '野脊头目', ai: 'melee', shape: 'brute', hp: 520, def: 18, power: 108,
    aggro: 170, range: 42, windup: 0.58, recover: 0.48, cd: 1.4, speed: 70, r: 16,
    el: 'phys', xp: 40, coins: [24, 40], respawn: 90, elite: 1,
  },
  slime: {
    name: '水史莱姆', ai: 'slime', shape: 'slime', hp: 90, def: 6, power: 28,
    aggro: 120, range: 28, windup: 0.4, recover: 0.35, cd: 1.3, speed: 62, r: 13,
    el: 'tide', xp: 12, coins: [4, 10], respawn: 60,
  },
  emberSlime: {
    name: '火史莱姆', ai: 'slime', shape: 'slime', hp: 100, def: 6, power: 32,
    aggro: 120, range: 28, windup: 0.4, recover: 0.35, cd: 1.3, speed: 62, r: 13,
    el: 'ember', xp: 14, coins: [4, 10], respawn: 60,
  },
  rimeSlime: {
    name: '冰史莱姆', ai: 'slime', shape: 'slime', hp: 110, def: 8, power: 34,
    aggro: 130, range: 30, windup: 0.42, recover: 0.36, cd: 1.25, speed: 60, r: 13,
    el: 'rime', xp: 16, coins: [6, 12], respawn: 70,
  },
  lizard: {
    name: '岩甲蜥', ai: 'melee', shape: 'lizard', hp: 340, def: 28, power: 86,
    aggro: 150, range: 40, windup: 0.55, recover: 0.45, cd: 1.5, speed: 58, r: 15,
    el: 'amber', xp: 28, coins: [14, 26], respawn: 80, shield: 160,
  },
  fly: {
    name: '雷萤', ai: 'fly', shape: 'fly', hp: 80, def: 4, power: 48,
    aggro: 180, range: 150, windup: 0.35, recover: 0.3, cd: 1.4, speed: 96, r: 10,
    el: 'volt', xp: 16, coins: [6, 12], respawn: 70, flying: 1,
  },
  plant: {
    name: '草团雀', ai: 'plant', shape: 'plant', hp: 180, def: 8, power: 46,
    aggro: 160, range: 150, windup: 0.5, recover: 0.4, cd: 1.6, speed: 64, r: 13,
    el: 'bloom', xp: 18, coins: [6, 12], respawn: 70, auraLock: 'bloom',
  },
  boar: {
    name: '走兽', ai: 'boar', shape: 'boar', hp: 36, def: 0, power: 0,
    aggro: 90, range: 20, windup: 0, recover: 0, cd: 0, speed: 110, r: 11,
    el: 'phys', xp: 4, coins: [0, 2], respawn: 70, hostile: 0,
  },
  boss: {
    name: '霜脊兽', ai: 'boss', shape: 'boss', hp: 3400, def: 36, power: 150,
    aggro: 240, range: 78, windup: 0.62, recover: 0.4, cd: 1.1, speed: 68, r: 26,
    el: 'rime', xp: 180, coins: [80, 120], respawn: 180, elite: 1, lv: 10,
  },
};

export const RARITY_COLOR = {
  2: '#b7b0a4',
  3: '#6aa8d8',
  4: '#c9a0e6',
  5: '#e6c98a',
};

export function dayPhase(h) {
  if (h < 5 || h >= 20) return '夜晚';
  if (h < 8) return '黎明';
  if (h < 16) return '白昼';
  if (h < 18.2) return '黄昏';
  return '入夜';
}

export function isNight(h) {
  return h < 5 || h >= 20;
}

export function arNeed(lv) {
  return 60 + lv * 45;
}

export function expNeed(lv) {
  return 40 + lv * lv * 10;
}

export function weaponAtk(def, lv) {
  return Math.round(def.atk * (1 + 0.1 * (lv || 0)));
}

export function enhanceCost(lv) {
  return { coins: 80 + lv * 140, ore: 2 + lv * 2 };
}
