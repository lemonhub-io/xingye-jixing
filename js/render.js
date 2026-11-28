import { TILE, CHUNK, COLS } from './const.js';
import { T, tileAt } from './world.js';
import { hash2 } from './util.js';
import { EL, LOOK, CHARS, isNight } from './data.js';
import { currentMap, visibleEnt } from './sim.js';

const CHUNKS_X = Math.ceil(COLS / CHUNK);

const PAL = {
  [T.GRASS]: ['#6ea85a', '#7cb568', '#5f9450', '#88b86c'],
  [T.AMBER]: ['#c6a36e', '#d4b27a', '#b89562', '#e0c08a'],
  [T.SAKURA]: ['#e4b8c2', '#f0cbc6', '#d7a3b4', '#f4d6d0'],
  [T.FOREST]: ['#3e7a48', '#356b40', '#4c8856', '#2f6138'],
  [T.SAND]: ['#e6d3a4', '#f0e0b8', '#dcc79a', '#efe4c4'],
  [T.PATH]: ['#d2bc92', '#c9b184', '#decaa4'],
  [T.STONE]: ['#cfc6b8', '#c4baac', '#dbd2c4'],
  [T.FLOOR]: ['#b58962', '#c49670', '#a67c55'],
  [T.WALL]: ['#8d7864', '#7c6856', '#9c8672'],
  [T.BRIDGE]: ['#a67c52', '#b88a60', '#966d46'],
  [T.FARM]: ['#c4a15a', '#b8924c', '#d0ae68'],
  [T.SNOW]: ['#e7eef2', '#d7e4ec', '#f5f8fa'],
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function nightAlpha(h) {
  if (h >= 20 || h < 5) return 0.62;
  if (h >= 18) return ((h - 18) / 2) * 0.62;
  if (h < 7) return ((7 - h) / 2) * 0.45;
  return 0;
}

export function render(game, ctx) {
  const w = game.view.w;
  const h = game.view.h;
  const dpr = game.view.dpr || 1;
  const map = currentMap(game);
  const cam = game.cam;
  const time = game.clock + (game.panT || 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#1c2822';
  ctx.fillRect(0, 0, w, h);
  const shakeOn = !game.settings || game.settings.shake !== false;
  const mag = shakeOn ? cam.shake : 0;
  const sx = (hash2(Math.floor(time * 40), 1) - 0.5) * mag * 2;
  const sy = (hash2(Math.floor(time * 40), 2) - 0.5) * mag * 2;
  ctx.save();
  ctx.translate(w / 2 - cam.x + sx, h / 2 - cam.y + sy);
  drawGround(ctx, game, map, time);
  drawTele(ctx, game, time);
  drawSprites(ctx, game, time);
  drawCanopies(ctx, game, time);
  if (game.weather === 'rain') drawRain(ctx, game, time);
  ctx.restore();

  const grade = gradeOf(game.hour);
  if (grade) {
    ctx.fillStyle = grade;
    ctx.fillRect(0, 0, w, h);
  }
  drawNight(ctx, game, w, h, sx, sy);
  if (game.input && game.input.sight && game.mode === 'play') {
    ctx.fillStyle = 'rgba(12, 28, 32, .38)';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.save();
  ctx.translate(w / 2 - cam.x + sx, h / 2 - cam.y + sy);
  drawFloats(ctx, game);
  if (game.input && game.input.sight) drawSight(ctx, game);
  ctx.restore();
  drawArrow(ctx, game, w, h);
  drawMinimap(game, document.getElementById('minimap'));
}

function gradeOf(h) {
  if (h > 16.2 && h < 19.2) return 'rgba(255, 168, 72, .12)';
  if (h >= 5 && h < 8) return 'rgba(255, 146, 118, .1)';
  return null;
}

function drawGround(ctx, game, map, time) {
  const cam = game.cam;
  const w = game.view.w;
  const h = game.view.h;
  const x0 = Math.max(0, Math.floor((cam.x - w / 2) / TILE) - 1);
  const y0 = Math.max(0, Math.floor((cam.y - h / 2) / TILE) - 1);
  const x1 = Math.min(map.W - 1, Math.ceil((cam.x + w / 2) / TILE) + 1);
  const y1 = Math.min(map.H - 1, Math.ceil((cam.y + h / 2) / TILE) + 1);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = map.tiles[ty * map.W + tx];
      drawTile(ctx, t, tx * TILE, ty * TILE, tx, ty, time, map);
    }
  }
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (map.tiles[ty * map.W + tx] !== T.WALL) continue;
      const below = ty + 1 <= y1 ? map.tiles[(ty + 1) * map.W + tx] : T.WALL;
      if (below === T.WALL) continue;
      ctx.fillStyle = 'rgba(40, 32, 26, .45)';
      ctx.fillRect(tx * TILE, ty * TILE + TILE - 2, TILE, 8);
    }
  }
}

function drawTile(ctx, t, x, y, tx, ty, time, map) {
  const h = hash2(tx, ty);
  if (t === T.WATER || t === T.SHALLOW) {
    if (t === T.SHALLOW) {
      ctx.fillStyle = '#d9c79a';
      ctx.fillRect(x, y, TILE, TILE);
    }
    ctx.fillStyle = t === T.WATER ? '#2f78a4' : 'rgba(90, 176, 196, .72)';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = 'rgba(255,255,255,.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const yy = y + 8 + ((tx * 5 + Math.floor(time * 18 + ty * 10)) % 16);
    ctx.moveTo(x, yy);
    ctx.lineTo(x + TILE, yy + Math.sin(time * 2 + ty) * 1.5);
    ctx.stroke();
    return;
  }
  if (t === T.GAP) {
    ctx.fillStyle = '#121820';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = '#243040';
    ctx.beginPath();
    ctx.ellipse(x + 16, y + 18, 10, 6, 0, 0, 7);
    ctx.fill();
    return;
  }
  const pals = PAL[t] || PAL[T.GRASS];
  ctx.fillStyle = pals[Math.floor(h * pals.length) % pals.length];
  ctx.fillRect(x, y, TILE, TILE);
  if (t === T.GRASS || t === T.FOREST || t === T.SAKURA) {
    ctx.strokeStyle = t === T.FOREST ? 'rgba(20,50,30,.45)' : t === T.SAKURA ? 'rgba(120,50,70,.35)' : 'rgba(40,80,40,.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const sway = Math.sin(time * 1.4 + tx * 0.7) * (t === T.SAKURA ? 2.4 : 1.4);
    ctx.moveTo(x + 8 + h * 8, y + 22);
    ctx.lineTo(x + 8 + h * 8 + sway, y + 12);
    ctx.moveTo(x + 18, y + 24);
    ctx.lineTo(x + 18 + sway * 0.6, y + 15);
    ctx.stroke();
    if (h > 0.86 && t !== T.FOREST) {
      ctx.fillStyle = h > 0.93 ? '#f2d36b' : '#f4b6c4';
      ctx.fillRect(x + 20, y + 18, 2, 2);
    }
  } else if (t === T.PATH || t === T.SAND) {
    ctx.fillStyle = 'rgba(90,70,40,.25)';
    ctx.fillRect(x + h * 18, y + 20, 3, 2);
  } else if (t === T.FLOOR || t === T.BRIDGE) {
    ctx.strokeStyle = 'rgba(70,40,20,.25)';
    ctx.beginPath();
    ctx.moveTo(x, y + 10);
    ctx.lineTo(x + TILE, y + 10);
    ctx.moveTo(x, y + 22);
    ctx.lineTo(x + TILE, y + 22);
    ctx.stroke();
  } else if (t === T.FARM) {
    ctx.strokeStyle = 'rgba(90,60,20,.35)';
    ctx.beginPath();
    for (let i = 4; i < TILE; i += 6) {
      ctx.moveTo(x + 2, y + i);
      ctx.lineTo(x + TILE - 2, y + i);
    }
    ctx.stroke();
  } else if (t === T.SNOW && h > 0.72) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + 10, y + 12, 2, 2);
  } else if (t === T.WALL) {
    ctx.fillStyle = 'rgba(255,255,255,.08)';
    ctx.fillRect(x + 2, y + 2, TILE - 4, 6);
  } else if (t === T.AMBER && h > 0.8) {
    ctx.fillStyle = 'rgba(90,60,30,.35)';
    ctx.beginPath();
    ctx.ellipse(x + 16, y + 18, 6, 3, 0, 0, 7);
    ctx.fill();
  }
  if (t === T.SHALLOW) return;
  const up = ty > 0 ? map.tiles[(ty - 1) * map.W + tx] : t;
  if (up === T.WATER && t !== T.WATER && t !== T.BRIDGE) {
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.fillRect(x, y, TILE, 2);
  }
}

function drawTele(ctx, game, time) {
  for (const e of game.entities) {
    if (e.kind === 'enemy' && e.state === 'windup' && e.tele) {
      const tele = e.tele;
      const x = tele.x || e.x;
      const y = tele.y || e.y;
      const r = tele.r || 36;
      ctx.strokeStyle = 'rgba(224, 122, 106, .9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.stroke();
      ctx.fillStyle = 'rgba(224, 122, 106, .18)';
      ctx.fill();
    }
  }
  for (const d of game.delayed) {
    if (d.t > 0.55) continue;
    ctx.strokeStyle = 'rgba(201, 160, 230, .85)';
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, 7);
    ctx.stroke();
  }
  for (const f of game.fields) {
    ctx.fillStyle = f.kind === 'heal' ? 'rgba(120, 190, 220, .18)' : 'rgba(126, 208, 168, .16)';
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, 7);
    ctx.fill();
  }
}

function drawSprites(ctx, game, time) {
  const cam = game.cam;
  const w = game.view.w;
  const h = game.view.h;
  const list = [];
  if (game.scene !== 'domain' && game.world) {
    for (const tr of game.world.trees) {
      if (tr.x < cam.x - w / 2 - 80 || tr.x > cam.x + w / 2 + 80) continue;
      if (tr.y < cam.y - h / 2 - 40 || tr.y > cam.y + h / 2 + 90) continue;
      list.push({ y: tr.y, draw: () => drawTrunk(ctx, tr) });
    }
  }
  for (const e of game.entities) {
    if (!visibleEnt(game, e)) continue;
    if (e.x < cam.x - w / 2 - 60 || e.x > cam.x + w / 2 + 60) continue;
    if (e.y < cam.y - h / 2 - 60 || e.y > cam.y + h / 2 + 80) continue;
    list.push({ y: e.y, draw: () => drawEnt(ctx, game, e, time) });
  }
  if (game.mode !== 'title' && game.party.length) {
    const p = game.player;
    for (const s of p.trail) {
      ctx.globalAlpha = 0.25 * (1 - s.t / 0.28);
      drawActor(ctx, game, s.x, s.y, 0, true);
      ctx.globalAlpha = 1;
    }
    list.push({ y: p.y, draw: () => drawActor(ctx, game, p.x, p.y, p.lift, false) });
  }
  list.sort((a, b) => a.y - b.y);
  for (const it of list) it.draw();
  for (const pr of game.projectiles) drawProj(ctx, pr);
  for (const o of game.orbs) {
    ctx.fillStyle = o.payload.type === 'stardust' ? '#c9a0e6' : o.payload.type === 'item' ? '#e6c98a' : '#f4efe4';
    ctx.beginPath();
    ctx.arc(o.x, o.y, 3.5, 0, 7);
    ctx.fill();
  }
  if (game.scene !== 'domain') {
    for (const b of game.birds) drawBird(ctx, b);
  }
}

function drawTrunk(ctx, tr) {
  ctx.fillStyle = tr.kind === 'sakura' ? '#8a5a62' : '#6b4a32';
  ctx.fillRect(tr.x - 2, tr.y - 10, 4, 12);
}

function drawCanopies(ctx, game, time) {
  if (game.scene === 'domain' || !game.world) return;
  const cam = game.cam;
  const p = game.player;
  for (const tr of game.world.trees) {
    if (Math.abs(tr.x - cam.x) > game.view.w / 2 + tr.r + 20) continue;
    if (Math.abs(tr.y - cam.y) > game.view.h / 2 + tr.r + 20) continue;
    const under = game.mode !== 'title' && Math.hypot(tr.x - p.x, tr.y - 10 - p.y) < tr.r * 0.85;
    ctx.globalAlpha = under ? 0.28 : 0.92;
    const sway = Math.sin(time * 0.8 + tr.x * 0.01) * 2;
    if (tr.kind === 'pine') {
      ctx.fillStyle = '#2f6a44';
      ctx.beginPath();
      ctx.moveTo(tr.x + sway, tr.y - tr.r * 1.6);
      ctx.lineTo(tr.x - tr.r * 0.7, tr.y - 4);
      ctx.lineTo(tr.x + tr.r * 0.7, tr.y - 4);
      ctx.fill();
    } else {
      const col = tr.kind === 'sakura' ? '#f0a8b8' : tr.kind === 'forest' ? '#2f6b3e' : tr.kind === 'great' ? '#3f8f58' : '#67a85a';
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(tr.x + sway, tr.y - tr.r * 0.55, tr.r * 0.72, 0, 7);
      ctx.fill();
      ctx.fillStyle = tr.kind === 'sakura' ? '#f7c4cc' : 'rgba(255,255,255,.12)';
      ctx.beginPath();
      ctx.arc(tr.x - tr.r * 0.2 + sway, tr.y - tr.r * 0.75, tr.r * 0.28, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function drawActor(ctx, game, x, y, lift, ghost) {
  const id = game.party[game.active];
  const look = LOOK[id] || LOOK.lan;
  const ch = game.roster[id];
  const p = game.player;
  drawPerson(ctx, x, y, look, {
    walk: p.walk,
    aim: p.aim,
    lift: ghost ? 0 : lift,
    weapon: CHARS[id].weapon,
    element: CHARS[id].element,
    flash: ghost ? 0 : p.hurtFlash,
    scale: 1,
    cape: id === 'lan',
  });
  if (!ghost && ch && ch.hp > 0 && ch.hp < ch.stats.hpMax) {
    const r = ch.hp / ch.stats.hpMax;
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    ctx.fillRect(x - 12, y - 32, 24, 3);
    ctx.fillStyle = '#e07a6a';
    ctx.fillRect(x - 12, y - 32, 24 * r, 3);
  }
}

function drawPerson(ctx, x, y, look, o) {
  const bob = Math.sin(o.walk || 0) * 1.5;
  const sc = o.scale || 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath();
  ctx.ellipse(0, 5, 8, 3.2, 0, 0, 7);
  ctx.fill();
  ctx.translate(0, -(o.lift || 0) - bob);
  if (o.element) {
    ctx.fillStyle = EL[o.element].color + '55';
    ctx.beginPath();
    ctx.arc(0, -6, 12, 0, 7);
    ctx.fill();
  }
  const s = Math.sin(o.walk || 0);
  ctx.strokeStyle = look.cloth2 || '#333';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, 1);
  ctx.lineTo(-3 + s * 2.2, 8);
  ctx.moveTo(3, 1);
  ctx.lineTo(3 - s * 2.2, 8);
  ctx.stroke();
  if (o.cape || look.cape) {
    ctx.fillStyle = look.cape || look.cloth;
    ctx.beginPath();
    ctx.moveTo(-4, -6);
    ctx.quadraticCurveTo(-12, 0, -3, 8 + Math.abs(s));
    ctx.lineTo(3, 5);
    ctx.fill();
  }
  ctx.fillStyle = look.cloth || '#eee';
  roundRect(ctx, -5.5, -9, 11, 12, 3);
  ctx.fill();
  ctx.fillStyle = look.cloth2 || '#333';
  ctx.fillRect(-5.5, -3, 11, 3.5);
  ctx.fillStyle = look.skin || '#f2c9a8';
  ctx.beginPath();
  ctx.arc(0, -13, 5, 0, 7);
  ctx.fill();
  ctx.fillStyle = look.hair || '#333';
  ctx.beginPath();
  ctx.arc(0, -14.5, 5.5, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  ctx.fillStyle = look.hair2 || look.hair || '#fff';
  ctx.fillRect(-1.2, -18, 2.4, 3);
  ctx.fillStyle = '#241c18';
  ctx.fillRect(-2.1, -13.4, 1.2, 1.3);
  ctx.fillRect(0.9, -13.4, 1.2, 1.3);
  if (o.weapon) drawWeapon(ctx, o.weapon, o.aim || 0, look);
  if (o.flash > 0) {
    ctx.fillStyle = 'rgba(255,255,255,.65)';
    ctx.beginPath();
    ctx.arc(0, -8, 12, 0, 7);
    ctx.fill();
  }
  ctx.restore();
}

function drawWeapon(ctx, type, aim, look) {
  ctx.save();
  ctx.translate(4, -8);
  ctx.rotate(aim);
  ctx.strokeStyle = look.accent || '#e6c98a';
  ctx.fillStyle = '#d9dde2';
  ctx.lineWidth = type === 'claymore' ? 3.2 : 2;
  ctx.lineCap = 'round';
  if (type === 'catalyst') {
    ctx.translate(10, 0);
    ctx.fillStyle = look.accent || '#9fd4ea';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, 7);
    ctx.fill();
  } else if (type === 'bow') {
    ctx.beginPath();
    ctx.arc(8, 0, 7, -1.1, 1.1);
    ctx.stroke();
  } else {
    const len = type === 'polearm' ? 20 : type === 'claymore' ? 16 : 13;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.fillRect(len - 2, -2.2, 5, 4.4);
  }
  ctx.restore();
}

function drawEnt(ctx, game, e, time) {
  if (e.kind === 'enemy') {
    if (e.dying != null) ctx.globalAlpha = Math.max(0, e.dying / 0.45);
    drawEnemy(ctx, e, time);
    ctx.globalAlpha = 1;
    if (e.hostile && e.hp < e.maxHp && e.hp > 0) {
      const r = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.fillRect(e.x - 14, e.y - 30, 28, 3);
      ctx.fillStyle = r > 0.35 ? '#e6c98a' : '#e07a6a';
      ctx.fillRect(e.x - 14, e.y - 30, 28 * r, 3);
    }
    return;
  }
  if (e.kind === 'npc') {
    drawPerson(ctx, e.x, e.y, { hair: e.hair, cloth: e.cloth, cloth2: '#3a332c', skin: '#f2c9a8', accent: '#e6c98a' }, { scale: e.scale || 1, walk: time * 2 });
    label(ctx, e.x, e.y - 36 * (e.scale || 1), e.name, '#e6c98a');
    return;
  }
  if (e.kind === 'chest') {
    const col = e.tier === 'precious' ? '#e6c98a' : e.tier === 'exquisite' ? '#c9d4de' : '#a67c52';
    ctx.fillStyle = e.opened ? '#6a5a48' : col;
    roundRect(ctx, e.x - 8, e.y - 8, 16, 12, 2);
    ctx.fill();
    if (!e.opened) {
      ctx.fillStyle = '#fff6';
      ctx.fillRect(e.x - 2, e.y - 14 - Math.sin(time * 3) * 2, 4, 4);
    }
    return;
  }
  if (e.kind === 'statue' || e.kind === 'waypoint' || e.kind === 'wish') {
    ctx.fillStyle = e.kind === 'wish' ? '#2a2438' : '#cfc6b8';
    roundRect(ctx, e.x - 7, e.y - 16, 14, 18, 3);
    ctx.fill();
    ctx.fillStyle = e.kind === 'waypoint' ? '#9fd4c4' : '#e6c98a';
    ctx.beginPath();
    ctx.arc(e.x, e.y - 20, 3, 0, 7);
    ctx.fill();
    label(ctx, e.x, e.y - 30, e.name, '#f4efe4');
    return;
  }
  if (e.kind === 'monument') {
    const on = !!game.lit[e.id];
    ctx.fillStyle = on ? EL[e.element].color : '#8a8178';
    roundRect(ctx, e.x - 5, e.y - 20, 10, 22, 2);
    ctx.fill();
    label(ctx, e.x, e.y - 28, e.name, EL[e.element].color);
    return;
  }
  if (e.kind === 'brazier') {
    ctx.fillStyle = '#6a5344';
    ctx.fillRect(e.x - 6, e.y - 6, 12, 8);
    if (e.lit) {
      ctx.fillStyle = '#e36a3a';
      ctx.beginPath();
      ctx.arc(e.x, e.y - 10, 4 + Math.sin(time * 8) * 1, 0, 7);
      ctx.fill();
    }
    return;
  }
  if (e.kind === 'flower') {
    const on = e.done || (game.flags.groveOn && (game.puzzles.grove || 0) === e.order && Math.sin(time * 4) > 0);
    ctx.fillStyle = on ? EL[e.element].color : '#6a8f62';
    ctx.beginPath();
    ctx.arc(e.x, e.y - 6, 5, 0, 7);
    ctx.fill();
    return;
  }
  if (e.kind === 'oculus') {
    ctx.save();
    ctx.translate(e.x, e.y - 10 + Math.sin(time * 2 + e.x) * 3);
    ctx.rotate(time);
    ctx.fillStyle = '#b6f0dc';
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();
    return;
  }
  if (e.kind === 'node') {
    ctx.fillStyle = e.drop === 'sweet' ? '#f2d36b' : '#c46a4a';
    ctx.beginPath();
    ctx.arc(e.x, e.y - 3, 4, 0, 7);
    ctx.fill();
    return;
  }
  if (e.kind === 'ore') {
    ctx.fillStyle = '#9a8b78';
    ctx.beginPath();
    ctx.moveTo(e.x - 8, e.y + 2);
    ctx.lineTo(e.x, e.y - 10);
    ctx.lineTo(e.x + 9, e.y + 2);
    ctx.fill();
    return;
  }
  if (e.kind === 'crate') {
    ctx.fillStyle = '#b58962';
    ctx.fillRect(e.x - 7, e.y - 8, 14, 12);
    return;
  }
  if (e.kind === 'fire') {
    ctx.fillStyle = '#6a5344';
    ctx.fillRect(e.x - 8, e.y - 2, 16, 4);
    ctx.fillStyle = '#e36a3a';
    ctx.beginPath();
    ctx.arc(e.x, e.y - 8, 5 + Math.sin(time * 9) , 0, 7);
    ctx.fill();
    return;
  }
  if (e.kind === 'pot') {
    ctx.fillStyle = '#3a332c';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y - 2, 8, 5, 0, 0, 7);
    ctx.fill();
    return;
  }
  if (e.kind === 'mill') {
    ctx.fillStyle = '#d8c8a4';
    ctx.fillRect(e.x - 4, e.y - 22, 8, 24);
    ctx.save();
    ctx.translate(e.x, e.y - 22);
    ctx.rotate(time * (game.wind || 0.3));
    ctx.strokeStyle = '#f4efe4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 16, Math.sin(a) * 16);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (e.kind === 'pillar') {
    ctx.fillStyle = '#d7c39a';
    roundRect(ctx, e.x - 6, e.y - 18, 12, 20, 2);
    ctx.fill();
    return;
  }
  if (e.kind === 'core') {
    ctx.fillStyle = '#8fce6a';
    ctx.beginPath();
    ctx.arc(e.x, e.y, 6, 0, 7);
    ctx.fill();
    return;
  }
  if (e.kind === 'wisp') {
    ctx.fillStyle = '#d6f5c8';
    ctx.beginPath();
    ctx.arc(e.x, e.y - 8 + Math.sin(time * 3) * 2, 4, 0, 7);
    ctx.fill();
    return;
  }
  if (e.kind === 'tablet') {
    ctx.fillStyle = '#b7aa96';
    roundRect(ctx, e.x - 5, e.y - 12, 10, 14, 2);
    ctx.fill();
    return;
  }
  if (e.kind === 'domain' || e.kind === 'domainExit') {
    ctx.fillStyle = '#2a2438';
    roundRect(ctx, e.x - 12, e.y - 18, 24, 20, 4);
    ctx.fill();
    label(ctx, e.x, e.y - 26, e.kind === 'domainExit' ? '离开' : '回廊', '#c9a0e6');
    return;
  }
  if (e.kind === 'plate') {
    ctx.fillStyle = e.on ? '#e0b15a' : '#8a7d6c';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y, 10, 6, 0, 0, 7);
    ctx.fill();
  }
}

function drawEnemy(ctx, e, time) {
  const col = EL[e.el] ? EL[e.el].color : '#c4553a';
  if (e.shape === 'boss') {
    drawBoss(ctx, e);
    label(ctx, e.x, e.y - 36, e.name, '#d5e7f2');
    return;
  }
  if (e.shape === 'slime') {
    const q = 1 + Math.sin(e.phase) * 0.1;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(1 + (q - 1), q);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 10, 3, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(0, -2, 11, 9, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#241c18';
    ctx.fillRect(-4, -4, 2, 2);
    ctx.fillRect(2, -4, 2, 2);
    ctx.restore();
    return;
  }
  if (e.shape === 'boar') {
    ctx.fillStyle = '#8a5a3a';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y - 4, 10, 6, e.facing, 0, 7);
    ctx.fill();
    return;
  }
  if (e.shape === 'fly') {
    ctx.save();
    ctx.translate(e.x, e.y - 8);
    ctx.strokeStyle = col;
    ctx.beginPath();
    ctx.ellipse(-4, Math.sin(time * 20) * 2, 5, 2, -0.4, 0, 7);
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, 7);
    ctx.fill();
    ctx.restore();
    return;
  }
  if (e.shape === 'plant') {
    ctx.fillStyle = '#3f8f58';
    ctx.beginPath();
    ctx.arc(e.x, e.y - 6, 8, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#e07a6a';
    ctx.fillRect(e.x - 3, e.y - 8, 6, 2);
    return;
  }
  if (e.shape === 'lizard') {
    ctx.fillStyle = '#c6a36e';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y - 3, 14, 7, e.facing, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#8d7344';
    ctx.fillRect(e.x - 4, e.y - 10, 8, 4);
    return;
  }
  const scale = e.shape === 'brute' ? 1.25 : 0.92;
  drawPerson(ctx, e.x, e.y, {
    hair: '#3a2a24', cloth: e.shape === 'brute' ? '#8a3030' : '#a85a3c', cloth2: '#2a1814', skin: '#e0b090', accent: '#cfc6b8',
  }, { scale, aim: e.facing, weapon: e.ai === 'ranged' ? 'bow' : 'claymore', walk: e.phase, element: e.el === 'phys' ? null : e.el });
}

function drawBoss(ctx, e) {
  ctx.save();
  ctx.translate(e.x, e.y + Math.sin(e.phase) * 1.5);
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 24, 8, 0, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#d5e7f2';
  ctx.beginPath();
  ctx.ellipse(0, -4, 24, 14, 0, 0, 7);
  ctx.fill();
  const fx = Math.cos(e.facing);
  const fy = Math.sin(e.facing);
  ctx.fillStyle = '#f4f8fb';
  ctx.beginPath();
  ctx.ellipse(fx * 18, fy * 8 - 8, 11, 9, 0, 0, 7);
  ctx.fill();
  ctx.strokeStyle = '#f7fbfe';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(fx * 14 - 4, -16);
  ctx.lineTo(fx * 10 - 12, -30);
  ctx.moveTo(fx * 14 + 6, -16);
  ctx.lineTo(fx * 18 + 8, -28);
  ctx.stroke();
  ctx.fillStyle = e.state === 'windup' ? '#e07a6a' : '#7ec8e8';
  ctx.beginPath();
  ctx.arc(fx * 22, fy * 8 - 8, 2.2, 0, 7);
  ctx.fill();
  ctx.restore();
}

function drawProj(ctx, pr) {
  ctx.fillStyle = pr.team === 'foe' ? '#d5e7f2' : (EL[pr.spec?.element]?.color || '#f4efe4');
  ctx.beginPath();
  ctx.arc(pr.x, pr.y, pr.r * 0.45, 0, 7);
  ctx.fill();
}

function drawBird(ctx, b) {
  ctx.strokeStyle = 'rgba(244,239,228,.8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const flap = Math.sin(b.phase) * 3;
  ctx.moveTo(b.x - 4, b.y);
  ctx.lineTo(b.x, b.y - flap);
  ctx.lineTo(b.x + 4, b.y);
  ctx.stroke();
}

function label(ctx, x, y, text, color) {
  ctx.font = '12px "Songti SC","STSong","PingFang SC",serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawRain(ctx, game, time) {
  ctx.strokeStyle = 'rgba(190, 220, 235, .35)';
  ctx.lineWidth = 1;
  const cam = game.cam;
  ctx.beginPath();
  for (let i = 0; i < 70; i++) {
    const x = cam.x - game.view.w / 2 + ((i * 97 + time * 180) % game.view.w);
    const y = cam.y - game.view.h / 2 + ((i * 53 + time * 320) % game.view.h);
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4, y + 12);
  }
  ctx.stroke();
}

function drawFloats(ctx, game) {
  ctx.textAlign = 'center';
  for (const f of game.floats) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / f.life);
    ctx.font = (f.crit ? '700 16px' : '600 13px') + ' "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - f.t * 26);
  }
  ctx.globalAlpha = 1;
}

function drawSight(ctx, game) {
  const p = game.player;
  for (const e of game.entities) {
    if (!visibleEnt(game, e)) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) > 340) continue;
    if (!['chest', 'oculus', 'monument', 'ore', 'wisp', 'node', 'tablet'].includes(e.kind)) continue;
    if (e.kind === 'chest' && (e.opened || game.opened[e.id])) continue;
    ctx.strokeStyle = '#d6f5c8';
    ctx.strokeRect(e.x - 8, e.y - 18, 16, 16);
  }
}

function drawArrow(ctx, game, w, h) {
  const tr = game.track;
  if (!tr || !tr.target || game.mode !== 'play' || game.scene === 'domain') return;
  const dx = tr.target.x - game.cam.x;
  const dy = tr.target.y - game.cam.y;
  if (Math.abs(dx) < w * 0.42 && Math.abs(dy) < h * 0.36) return;
  const ang = Math.atan2(dy, dx);
  const rad = Math.min(w, h) * 0.34;
  const x = w / 2 + Math.cos(ang) * rad;
  const y = h / 2 + Math.sin(ang) * rad * 0.85;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = '#e6c98a';
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-6, -5);
  ctx.lineTo(-6, 5);
  ctx.fill();
  ctx.restore();
}

let lightCanvas = null;

function drawNight(ctx, game, w, h, sx, sy) {
  const a = nightAlpha(game.hour);
  if (a < 0.03) return;
  if (!lightCanvas) lightCanvas = document.createElement('canvas');
  if (lightCanvas.width !== w || lightCanvas.height !== h) {
    lightCanvas.width = w;
    lightCanvas.height = h;
  }
  const g = lightCanvas.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.fillStyle = `rgba(7, 10, 22, ${a})`;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  const punch = (wx, wy, r) => {
    const px = wx - game.cam.x + w / 2 + sx;
    const py = wy - game.cam.y + h / 2 + sy;
    const grd = g.createRadialGradient(px, py, r * 0.15, px, py, r);
    grd.addColorStop(0, 'rgba(0,0,0,1)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(px, py, r, 0, 7);
    g.fill();
  };
  if (game.mode !== 'title' && game.party.length) punch(game.player.x, game.player.y, 210);
  else punch(game.cam.x, game.cam.y, 260);
  for (const e of game.entities) {
    if (e.kind === 'fire' || e.kind === 'statue' || e.kind === 'brazier' && e.lit) punch(e.x, e.y, 90);
    if (e.kind === 'enemy' && (e.shape === 'slime' || e.el === 'ember')) punch(e.x, e.y, 50);
  }
  g.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
}

const MAP_COL = {
  [T.GRASS]: '#6ea85a',
  [T.AMBER]: '#c6a36e',
  [T.SAKURA]: '#e4b8c2',
  [T.FOREST]: '#2f6b3e',
  [T.SAND]: '#e6d3a4',
  [T.WATER]: '#2f78a4',
  [T.SHALLOW]: '#67b4c4',
  [T.PATH]: '#d2bc92',
  [T.STONE]: '#cfc6b8',
  [T.FLOOR]: '#b58962',
  [T.WALL]: '#6a5848',
  [T.GAP]: '#121820',
  [T.BRIDGE]: '#a67c52',
  [T.FARM]: '#c4a15a',
  [T.SNOW]: '#e7eef2',
};

export function ensureBake(game) {
  if (game._bake) return game._bake;
  const c = document.createElement('canvas');
  c.width = game.world.W;
  c.height = game.world.H;
  const g = c.getContext('2d');
  const tiles = game.world.tiles;
  const img = g.createImageData(c.width, c.height);
  for (let i = 0; i < tiles.length; i++) {
    const hex = MAP_COL[tiles[i]] || '#6ea85a';
    const n = parseInt(hex.slice(1), 16);
    img.data[i * 4] = (n >> 16) & 255;
    img.data[i * 4 + 1] = (n >> 8) & 255;
    img.data[i * 4 + 2] = n & 255;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  game._bake = c;
  return c;
}

export function mapLayout(cw, ch, world) {
  const mw = world.W;
  const mh = world.H;
  const scale = Math.min((cw - 36) / mw, (ch - 36) / mh);
  const dw = mw * scale;
  const dh = mh * scale;
  return { scale, ox: (cw - dw) / 2, oy: (ch - dh) / 2, dw, dh };
}

export function paintMap(game, canvas) {
  if (!canvas || !game.world) return;
  const g = canvas.getContext('2d');
  const cw = canvas.width;
  const ch = canvas.height;
  g.clearRect(0, 0, cw, ch);
  g.fillStyle = '#12151a';
  g.fillRect(0, 0, cw, ch);
  const lay = mapLayout(cw, ch, game.world);
  g.drawImage(ensureBake(game), lay.ox, lay.oy, lay.dw, lay.dh);
  if (game.discovered) {
    g.fillStyle = 'rgba(8,10,14,.82)';
    const cs = CHUNK * lay.scale;
    for (let i = 0; i < game.discovered.length; i++) {
      if (game.discovered[i]) continue;
      const cx = i % CHUNKS_X;
      const cy = Math.floor(i / CHUNKS_X);
      g.fillRect(lay.ox + cx * cs, lay.oy + cy * cs, cs + 0.5, cs + 0.5);
    }
  }
  for (const t of game.world.templates) {
    if (t.kind !== 'statue' && t.kind !== 'waypoint') continue;
    const on = !!game.flags['wp:' + t.id];
    g.fillStyle = on ? '#e6c98a' : 'rgba(244,239,228,.35)';
    g.beginPath();
    g.arc(lay.ox + (t.x / TILE) * lay.scale, lay.oy + (t.y / TILE) * lay.scale, on ? 4 : 2.5, 0, 7);
    g.fill();
  }
  if (game.track && game.track.target) {
    g.fillStyle = '#e07a6a';
    g.beginPath();
    g.arc(lay.ox + (game.track.target.x / TILE) * lay.scale, lay.oy + (game.track.target.y / TILE) * lay.scale, 3.5, 0, 7);
    g.fill();
  }
  if (game.scene !== 'domain') {
    g.fillStyle = '#f4efe4';
    g.beginPath();
    g.arc(lay.ox + (game.player.x / TILE) * lay.scale, lay.oy + (game.player.y / TILE) * lay.scale, 3.5, 0, 7);
    g.fill();
  }
}

export function drawMinimap(game, canvas) {
  if (!canvas || !game.world || game.mode === 'title') return;
  const g = canvas.getContext('2d');
  const mw = canvas.width;
  const mh = canvas.height;
  g.clearRect(0, 0, mw, mh);
  const map = currentMap(game);
  const tilesX = 72;
  const tilesY = 54;
  const px = game.player.x / TILE;
  const py = game.player.y / TILE;
  const x0 = px - tilesX / 2;
  const y0 = py - tilesY / 2;
  const sx = mw / tilesX;
  const sy = mh / tilesY;
  for (let y = 0; y < tilesY; y++) {
    for (let x = 0; x < tilesX; x++) {
      const tx = Math.floor(x0 + x);
      const ty = Math.floor(y0 + y);
      const t = tileAt(map, (tx + 0.5) * TILE, (ty + 0.5) * TILE);
      g.fillStyle = MAP_COL[t] || '#1c2822';
      g.fillRect(x * sx, y * sy, sx + 0.4, sy + 0.4);
    }
  }
  g.fillStyle = '#f4efe4';
  g.beginPath();
  g.arc(mw / 2, mh / 2, 3, 0, 7);
  g.fill();
}

export function screenToWorld(game, sx, sy) {
  return { x: sx + game.cam.x - game.view.w / 2, y: sy + game.cam.y - game.view.h / 2 };
}
