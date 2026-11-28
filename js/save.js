import { COLS, ROWS, CHUNK, SAVE_KEY, SET_KEY } from './const.js';
import { blankState } from './state.js';
import { buildWorld } from './world.js';
import { spawnAll } from './spawn.js';
import { starterKit, refreshStats } from './items.js';
import { initQuests } from './quests.js';

export function hasSave() {
  try {
    return !!localStorage.getItem(SAVE_KEY);
  } catch {
    return false;
  }
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SET_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeSettings(s) {
  try { localStorage.setItem(SET_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

function pack(u8) {
  if (!u8) return '';
  let s = '';
  for (let i = 0; i < u8.length; i++) s += u8[i] ? '1' : '0';
  return s;
}

function unpack(s, len) {
  const u = new Uint8Array(len);
  if (!s) return u;
  for (let i = 0; i < len && i < s.length; i++) u[i] = s[i] === '1' ? 1 : 0;
  return u;
}

function slimRoster(roster) {
  const out = {};
  for (const id of Object.keys(roster)) {
    const c = roster[id];
    out[id] = {
      id: c.id, lv: c.lv, exp: c.exp, hp: c.hp, energy: c.energy,
      weaponUid: c.weaponUid, arts: c.arts.slice(), skillCd: 0,
    };
  }
  return out;
}

export function capture(game) {
  return {
    v: 1,
    x: game.player.x,
    y: game.player.y,
    hour: game.hour,
    clock: game.clock,
    coins: game.coins,
    stardust: game.stardust,
    pity: game.pity,
    ar: game.ar,
    arExp: game.arExp,
    flags: game.flags,
    dead: game.dead,
    taken: game.taken,
    opened: game.opened,
    lit: game.lit,
    puzzles: game.puzzles,
    quests: game.quests,
    tracked: game.tracked,
    owned: game.owned,
    party: game.party,
    active: game.active,
    roster: slimRoster(game.roster),
    inv: game.inv,
    uid: game.uid,
    buffs: game.buffs,
    discovered: pack(game.discovered),
    respawn: game.respawn,
    seenRegion: game.seenRegion,
    tips: game.tips,
    domainCd: game.domainCd,
    staminaMax: game.player.staminaMax,
    settings: game.settings,
  };
}

export function persist(game) {
  try {
    const data = capture(game);
    if (game.scene === 'domain' && game.returnPos) {
      data.x = game.returnPos.x;
      data.y = game.returnPos.y;
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    writeSettings(game.settings);
    return true;
  } catch {
    return false;
  }
}

function discLen() {
  return Math.ceil(COLS / CHUNK) * Math.ceil(ROWS / CHUNK);
}

function attachWorld(game) {
  const world = buildWorld();
  game.world = world;
  game.map = world;
  game.discovered = game.discovered || new Uint8Array(discLen());
  game.entities = spawnAll(world, game);
  game.birds = world.birds.map((b) => ({ ...b }));
  game.timers = [];
  for (const id of Object.keys(game.dead || {})) {
    if (game.dead[id] > game.clock) game.timers.push({ id, at: game.dead[id], kind: 'enemy' });
  }
  for (const id of Object.keys(game.taken || {})) {
    if (game.taken[id] > game.clock) game.timers.push({ id, at: game.taken[id], kind: 'node' });
  }
  return game;
}

export function newGame(settings) {
  const game = blankState();
  if (settings) game.settings = { ...game.settings, ...settings };
  game.discovered = new Uint8Array(discLen());
  initQuests(game);
  starterKit(game);
  attachWorld(game);
  const s = game.world.start;
  game.player.x = (s.tx + 0.5) * game.world.TILE;
  game.player.y = (s.ty + 0.5) * game.world.TILE;
  game.player.lastSafeX = game.player.x;
  game.player.lastSafeY = game.player.y;
  game.respawn = { x: game.player.x, y: game.player.y };
  game.cam.x = game.player.x;
  game.cam.y = game.player.y;
  game.mode = 'play';
  return game;
}

export function loadGame() {
  let raw;
  try { raw = localStorage.getItem(SAVE_KEY); } catch { return null; }
  if (!raw) return null;
  let data;
  try { data = JSON.parse(raw); } catch { return null; }
  if (!data || !data.roster) return null;
  const game = blankState();
  const settings = loadSettings();
  if (settings) game.settings = { ...game.settings, ...settings };
  if (data.settings) game.settings = { ...game.settings, ...data.settings };
  game.hour = data.hour ?? 9;
  game.clock = data.clock || 0;
  game.coins = data.coins || 0;
  game.stardust = data.stardust || 0;
  game.pity = data.pity || 0;
  game.ar = data.ar || 1;
  game.arExp = data.arExp || 0;
  game.flags = data.flags || {};
  game.dead = data.dead || {};
  game.taken = data.taken || {};
  game.opened = data.opened || {};
  game.lit = data.lit || {};
  game.puzzles = data.puzzles || {};
  game.quests = data.quests || {};
  game.tracked = data.tracked || 'main';
  game.owned = data.owned || [];
  game.party = data.party || [];
  game.active = data.active || 0;
  game.roster = data.roster || {};
  game.inv = data.inv || [];
  game.uid = data.uid || 1;
  game.buffs = data.buffs || [];
  game.seenRegion = data.seenRegion || {};
  game.tips = data.tips || {};
  game.domainCd = data.domainCd || 0;
  game.discovered = unpack(data.discovered || '', discLen());
  attachWorld(game);
  refreshStats(game);
  game.player.x = data.x;
  game.player.y = data.y;
  game.player.staminaMax = data.staminaMax || 100;
  game.player.stamina = game.player.staminaMax;
  game.player.lastSafeX = data.x;
  game.player.lastSafeY = data.y;
  game.respawn = data.respawn || { x: data.x, y: data.y };
  game.cam.x = data.x;
  game.cam.y = data.y;
  game.mode = 'play';
  game.scene = 'over';
  return game;
}

export function titleShell(settings) {
  const game = blankState();
  if (settings) game.settings = { ...game.settings, ...settings };
  attachWorld(game);
  const t = game.world.landmarks.town;
  game.cam.x = (t[0] + 0.5) * game.world.TILE;
  game.cam.y = (t[1] + 0.5) * game.world.TILE;
  game.hour = 17.6;
  game.mode = 'title';
  return game;
}
