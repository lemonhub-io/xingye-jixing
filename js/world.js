import { TILE, COLS, ROWS, CHUNK } from './const.js';
import { hash2, noise } from './util.js';

export { TILE, COLS, ROWS, CHUNK };

export const T = {
  GRASS: 1,
  AMBER: 2,
  SAKURA: 3,
  FOREST: 4,
  SAND: 5,
  WATER: 6,
  SHALLOW: 7,
  PATH: 8,
  STONE: 9,
  FLOOR: 10,
  WALL: 11,
  GAP: 12,
  BRIDGE: 13,
  FARM: 14,
  SNOW: 15,
};

const GROUND = new Set([T.GRASS, T.AMBER, T.SAKURA, T.FOREST, T.SAND, T.PATH, T.STONE, T.FLOOR, T.BRIDGE, T.FARM, T.SNOW, T.SHALLOW]);

export function footWalk(t) {
  return t !== T.WALL && t !== T.GAP && t !== T.WATER && t !== 0;
}

export function idx(x, y) {
  return y * COLS + x;
}

function inside(x, y) {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS;
}

function get(tiles, x, y) {
  if (!inside(x, y)) return T.WALL;
  return tiles[idx(x, y)];
}

function set(tiles, x, y, t) {
  if (inside(x, y)) tiles[idx(x, y)] = t;
}

function fillRect(tiles, x, y, w, h, t, only) {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (only && !only.has(get(tiles, x + i, y + j))) continue;
      set(tiles, x + i, y + j, t);
    }
  }
}

function ellipse(tiles, cx, cy, rx, ry, t, only) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny > 1) continue;
      if (only && !only.has(get(tiles, x, y))) continue;
      set(tiles, x, y, t);
    }
  }
}

function stampDisk(tiles, cx, cy, r, t, only) {
  for (let y = Math.floor(cy - r); y <= cy + r; y++) {
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      if (only && !only.has(get(tiles, x, y))) continue;
      set(tiles, x, y, t);
    }
  }
}

function stroke(tiles, points, radius) {
  const ok = new Set([T.GRASS, T.AMBER, T.SAKURA, T.FOREST, T.SAND, T.SNOW, T.FARM, T.PATH, T.SHALLOW]);
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2);
    for (let s = 0; s <= steps; s++) {
      const t = s / Math.max(1, steps);
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      stampDisk(tiles, x, y, radius, T.PATH, ok);
    }
  }
}

function building(tiles, x, y, w, h, door) {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const edge = i === 0 || j === 0 || i === w - 1 || j === h - 1;
      let isDoor = false;
      const mx = Math.floor(w / 2);
      const my = Math.floor(h / 2);
      if (door === 's' && j === h - 1 && Math.abs(i - mx) <= 0) isDoor = true;
      if (door === 'n' && j === 0 && Math.abs(i - mx) <= 0) isDoor = true;
      if (door === 'w' && i === 0 && Math.abs(j - my) <= 0) isDoor = true;
      if (door === 'e' && i === w - 1 && Math.abs(j - my) <= 0) isDoor = true;
      set(tiles, x + i, y + j, edge && !isDoor ? T.WALL : T.FLOOR);
    }
  }
}

function findLand(tiles, x, y, max = 10) {
  if (footWalk(get(tiles, x, y))) return [x, y];
  for (let r = 1; r <= max; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        if (footWalk(get(tiles, x + dx, y + dy))) return [x + dx, y + dy];
      }
    }
  }
  return [x, y];
}

export function regionAt(tx, ty, tile) {
  if (tx >= 60 && tx <= 100 && ty >= 74 && ty <= 114) return { id: 'town', name: '风港镇' };
  const nx = (tx - 308) / 24;
  const ny = (ty - 188) / 18;
  if (nx * nx + ny * ny <= 1) return { id: 'frost', name: '霜脊环' };
  if (tile === T.SAKURA) return { id: 'sakura', name: '雷樱岸' };
  if (tile === T.FOREST) return { id: 'forest', name: '翠幕林' };
  if (tile === T.AMBER) return { id: 'amber', name: '琥珀岭' };
  if (tile === T.SNOW) return { id: 'frost', name: '霜脊环' };
  if (tile === T.WATER || tile === T.SHALLOW) return { id: 'sea', name: '西海' };
  if (tile === T.SAND) return { id: 'beach', name: '西岸' };
  return { id: 'plains', name: '风息平原' };
}

export function buildDomain() {
  const W = 36;
  const H = 24;
  const tiles = new Uint8Array(W * H);
  tiles.fill(T.STONE);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) tiles[y * W + x] = T.WALL;
    }
  }
  tiles[(H - 1) * W + Math.floor(W / 2)] = T.STONE;
  return {
    W, H, TILE,
    tiles,
    door: { tx: Math.floor(W / 2), ty: H - 2 },
  };
}

export function buildWorld() {
  const tiles = new Uint8Array(COLS * ROWS);
  tiles.fill(T.GRASS);

  for (let y = 0; y < ROWS; y++) {
    const shore = 28 + Math.floor(noise(y * 0.05, 3) * 8 + Math.sin(y * 0.04) * 3);
    for (let x = 0; x < shore; x++) set(tiles, x, y, T.WATER);
  }

  for (let y = 8; y < ROWS - 6; y++) {
    const x = 156 + Math.sin(y * 0.045) * 8 + Math.sin(y * 0.013) * 10;
    stampDisk(tiles, x, y, 2.1, T.WATER);
  }

  ellipse(tiles, 118, 58, 16, 11, T.WATER);

  ellipse(tiles, 12, 72, 6, 5, T.GRASS);
  ellipse(tiles, 12, 72, 8, 7, T.SAND, new Set([T.WATER]));

  const landish = new Set([T.GRASS]);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (get(tiles, x, y) !== T.GRASS) continue;
      const n = noise(x * 0.04, y * 0.04);
      const edge = 162 + n * 14;
      if (x > edge && y > 46 && y < 160 + noise(x * 0.02, 8) * 8) set(tiles, x, y, T.AMBER);
    }
  }
  for (let y = 0; y < 46; y++) {
    for (let x = 190; x < COLS - 2; x++) {
      if (get(tiles, x, y) === T.WATER || get(tiles, x, y) === T.WALL) continue;
      if (noise(x * 0.08, y * 0.08) > 0.18 || x > 210) set(tiles, x, y, T.SAKURA);
    }
  }
  for (let y = 158; y < ROWS; y++) {
    for (let x = 30; x < 150; x++) {
      if (get(tiles, x, y) !== T.GRASS && get(tiles, x, y) !== T.SAND) continue;
      if (y > 164 + noise(x * 0.05, 4) * 10) set(tiles, x, y, T.FOREST);
    }
  }

  ellipse(tiles, 308, 188, 24, 17, T.SNOW, new Set([T.GRASS, T.AMBER, T.FOREST, T.PATH, T.SAND]));
  for (const [gx, gy] of [[300, 180], [316, 196], [308, 174], [292, 190]]) {
    if (hash2(gx, gy) > 0.4) set(tiles, gx, gy, T.GAP);
  }

  fillRect(tiles, 32, 98, 16, 18, T.SAND, new Set([T.GRASS, T.WATER, T.SHALLOW]));

  for (let y = 44; y <= 49; y++) {
    for (let x = 176; x < 328; x++) {
      if (get(tiles, x, y) !== T.WATER) set(tiles, x, y, T.WALL);
    }
  }

  const paths = [
    [[36, 106], [56, 104], [70, 98], [78, 96]],
    [[56, 104], [48, 88], [42, 74]],
    [[78, 88], [100, 72], [118, 68]],
    [[92, 94], [130, 86], [152, 78]],
    [[170, 78], [200, 88], [230, 94]],
    [[230, 90], [236, 70], [236, 54], [250, 40], [270, 32]],
    [[214, 96], [200, 122]],
    [[78, 102], [78, 140], [72, 168], [90, 196], [108, 214]],
    [[236, 112], [258, 142], [286, 168], [304, 184]],
    [[96, 50], [112, 46]],
    [[42, 74], [70, 60], [96, 48]],
  ];
  for (const p of paths) stroke(tiles, p, 1.35);

  for (let y = 75; y <= 81; y++) {
    for (let x = 150; x <= 170; x++) set(tiles, x, y, T.BRIDGE);
  }
  for (let y = 126; y <= 132; y++) {
    for (let x = 148; x <= 168; x++) set(tiles, x, y, T.SHALLOW);
  }
  for (let y = 44; y <= 54; y++) {
    for (let x = 230; x <= 242; x++) set(tiles, x, y, T.PATH);
  }

  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      const t = get(tiles, x, y);
      if (t !== T.WATER) continue;
      let land = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = get(tiles, x + dx, y + dy);
        if (n !== T.WATER && n !== T.SHALLOW) land = true;
      }
      if (land) set(tiles, x, y, T.SHALLOW);
    }
  }
  for (let y = 75; y <= 81; y++) {
    for (let x = 150; x <= 170; x++) set(tiles, x, y, T.BRIDGE);
  }
  for (let x = 40; x <= 64; x++) {
    for (let y = 100; y <= 102; y++) {
      const t = get(tiles, x, y);
      if (t === T.WATER || t === T.SHALLOW || t === T.SAND) set(tiles, x, y, T.BRIDGE);
    }
  }

  building(tiles, 64, 78, 10, 7, 's');
  building(tiles, 86, 78, 8, 6, 's');
  building(tiles, 86, 100, 8, 6, 'n');
  building(tiles, 62, 100, 9, 6, 'n');
  ellipse(tiles, 78, 93, 7, 4, T.STONE, new Set([T.GRASS, T.PATH, T.SAND, T.FOREST, T.AMBER]));

  fillRect(tiles, 68, 110, 16, 7, T.FARM, new Set([T.GRASS, T.PATH, T.SAND]));

  const rockRng = (x, y) => hash2(x * 3 + 1, y * 5 + 9);
  for (let k = 0; k < 28; k++) {
    const x = 40 + Math.floor(hash2(k, 2) * 270);
    const y = 36 + Math.floor(hash2(k, 9) * 180);
    const t = get(tiles, x, y);
    if (t !== T.AMBER && t !== T.GRASS && t !== T.SNOW) continue;
    if (get(tiles, x, y) === T.PATH) continue;
    let nearPath = false;
    for (let dy = -2; dy <= 2 && !nearPath; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (get(tiles, x + dx, y + dy) === T.PATH || get(tiles, x + dx, y + dy) === T.STONE || get(tiles, x + dx, y + dy) === T.FLOOR) nearPath = true;
      }
    }
    if (nearPath) continue;
    set(tiles, x, y, T.WALL);
    if (rockRng(x, y) > 0.5) set(tiles, x + 1, y, T.WALL);
  }

  for (let x = 118; x <= 132; x++) {
    for (let y = 24; y <= 36; y++) {
      const dx = x - 125;
      const dy = y - 30;
      if (dx * dx + dy * dy > 36 && dx * dx + dy * dy < 64 && hash2(x, y) > 0.35) set(tiles, x, y, T.WALL);
    }
  }

  const templates = [];
  const byId = {};
  function add(t) {
    const [tx, ty] = t.snap === false ? [t.tx, t.ty] : findLand(tiles, t.tx, t.ty, t.snap || 8);
    t.tx = tx;
    t.ty = ty;
    t.x = (tx + 0.5) * TILE;
    t.y = (ty + 0.5) * TILE;
    templates.push(t);
    byId[t.id] = t;
    return t;
  }

  add({ id: 'statue_beach', kind: 'statue', name: '共鸣碑', tx: 56, ty: 104 });
  add({ id: 'npc_keeper', kind: 'npc', name: '守碑人', tx: 58, ty: 106, who: 'keeper', hair: '#8d8070', cloth: '#d9d0c0', scale: 1 });
  add({ id: 'statue_town', kind: 'statue', name: '共鸣碑', tx: 78, ty: 93 });
  add({ id: 'npc_asu', kind: 'npc', name: '阿穗', tx: 69, ty: 81, who: 'asu', hair: '#6b3a2a', cloth: '#c4553a' });
  add({ id: 'npc_man', kind: 'npc', name: '小满', tx: 89, ty: 80, who: 'man', hair: '#c46a8a', cloth: '#f0d2a8' });
  add({ id: 'npc_zhu', kind: 'npc', name: '老铸', tx: 89, ty: 102, who: 'zhu', hair: '#5a4034', cloth: '#8a5a3a' });
  add({ id: 'npc_dou', kind: 'npc', name: '豆', tx: 81, ty: 97, who: 'dou', hair: '#e0b15a', cloth: '#f4efe4', scale: 0.78 });
  add({ id: 'pot', kind: 'pot', name: '锅', tx: 66, ty: 102 });
  add({ id: 'fire', kind: 'fire', name: '营火', tx: 74, ty: 108 });
  add({ id: 'wish', kind: 'wish', name: '星碑', tx: 74, ty: 93 });
  add({ id: 'mill', kind: 'mill', name: '风车', tx: 106, ty: 84, snap: 6, solid: 1 });
  add({ id: 'wp_dock', kind: 'waypoint', name: '码头', tx: 50, ty: 102 });
  add({ id: 'wp_lake', kind: 'waypoint', name: '湖心亭', tx: 126, ty: 70 });
  add({ id: 'wp_bridge', kind: 'waypoint', name: '河桥', tx: 174, ty: 80 });
  add({ id: 'wp_pass', kind: 'waypoint', name: '山口', tx: 236, ty: 60 });
  add({ id: 'wp_deep', kind: 'waypoint', name: '林深', tx: 120, ty: 214 });

  add({ id: 'statue_amber', kind: 'statue', name: '共鸣碑', tx: 224, ty: 98 });
  add({ id: 'npc_cen', kind: 'npc', name: '岑', tx: 146, ty: 80, who: 'cen', hair: '#3d6a4a', cloth: '#d8c39a' });
  add({ id: 'npc_lei', kind: 'npc', name: '石磊', tx: 196, ty: 124, who: 'lei', hair: '#6a5a48', cloth: '#a89070' });
  add({ id: 'domain', kind: 'domain', name: '试炼回廊', tx: 206, ty: 118 });
  add({ id: 'statue_sakura', kind: 'statue', name: '共鸣碑', tx: 268, ty: 34 });
  add({ id: 'npc_bai', kind: 'npc', name: '白', tx: 274, ty: 30, who: 'bai', hair: '#f4efe4', cloth: '#e7c3c4' });
  add({ id: 'npc_shun', kind: 'npc', name: '瞬', tx: 278, ty: 36, who: 'shun', hair: '#3a2a55', cloth: '#6b4c96' });
  add({ id: 'statue_forest', kind: 'statue', name: '共鸣碑', tx: 96, ty: 190 });
  add({ id: 'npc_tai', kind: 'npc', name: '苔', tx: 100, ty: 206, who: 'tai', hair: '#2f6a40', cloth: '#d7eccc' });
  add({ id: 'statue_frost', kind: 'statue', name: '共鸣碑', tx: 286, ty: 172 });

  add({ id: 'monu_gust', kind: 'monument', name: '风碑', tx: 96, ty: 42, element: 'gust' });
  add({ id: 'monu_ember', kind: 'monument', name: '炎碑', tx: 210, ty: 70, element: 'ember' });
  add({ id: 'monu_tide', kind: 'monument', name: '水碑', tx: 64, ty: 176, element: 'tide' });

  add({ id: 'chest_tree', kind: 'chest', name: '宝箱', tier: 'precious', tx: 112, ty: 48, hideUntil: 'monuAll' });
  add({ id: 'chest_beach', kind: 'chest', name: '宝箱', tier: 'common', tx: 34, ty: 100 });
  add({ id: 'chest_inn', kind: 'chest', name: '宝箱', tier: 'exquisite', tx: 64, ty: 108 });
  add({ id: 'chest_camp', kind: 'chest', name: '宝箱', tier: 'common', tx: 40, ty: 70 });
  add({ id: 'chest_island', kind: 'chest', name: '宝箱', tier: 'exquisite', tx: 12, ty: 72, snap: 6 });
  add({ id: 'chest_lake', kind: 'chest', name: '宝箱', tier: 'common', tx: 130, ty: 52 });
  add({ id: 'chest_amber', kind: 'chest', name: '宝箱', tier: 'common', tx: 248, ty: 108 });
  add({ id: 'chest_mine', kind: 'chest', name: '宝箱', tier: 'exquisite', tx: 192, ty: 128, hideUntil: 'leiSaved' });
  add({ id: 'chest_plate', kind: 'chest', name: '宝箱', tier: 'exquisite', tx: 188, ty: 112, hideUntil: 'plates' });
  add({ id: 'chest_brazer', kind: 'chest', name: '宝箱', tier: 'precious', tx: 286, ty: 22, hideUntil: 'braziers' });
  add({ id: 'chest_wisp', kind: 'chest', name: '宝箱', tier: 'exquisite', tx: 128, ty: 26, hideUntil: 'wisp1' });
  add({ id: 'chest_wisp2', kind: 'chest', name: '宝箱', tier: 'exquisite', tx: 48, ty: 214, hideUntil: 'wisp2' });
  add({ id: 'chest_forest', kind: 'chest', name: '宝箱', tier: 'common', tx: 80, ty: 200 });
  add({ id: 'chest_night', kind: 'chest', name: '宝箱', tier: 'precious', tx: 70, ty: 222, nightOnly: 1 });
  add({ id: 'chest_frost', kind: 'chest', name: '宝箱', tier: 'common', tx: 300, ty: 176 });
  add({ id: 'chest_boss', kind: 'chest', name: '宝箱', tier: 'precious', tx: 312, ty: 188, hideUntil: 'bossOnce' });

  const oculi = [[32, 96], [110, 40], [20, 80], [140, 110], [180, 62], [250, 100], [300, 72], [260, 22], [80, 208], [132, 220], [320, 168], [200, 150]];
  oculi.forEach(([tx, ty], i) => add({ id: 'oc_' + i, kind: 'oculus', name: '风铃果', tx, ty, snap: 6 }));

  const herbs = [[44, 100], [62, 90], [90, 70], [108, 100], [40, 120], [150, 100], [240, 120], [80, 180], [260, 48], [70, 112]];
  herbs.forEach(([tx, ty], i) => {
    const sweet = i % 2 === 0;
    add({ id: (sweet ? 'sweet_' : 'mush_') + i, kind: 'node', name: sweet ? '甜甜花' : '蘑菇', tx, ty, drop: sweet ? 'sweet' : 'mushroom', snap: 5 });
  });
  const ores = [[190, 80], [206, 108], [220, 130], [250, 90], [180, 140], [300, 120], [40, 80]];
  ores.forEach(([tx, ty], i) => add({ id: 'ore_' + i, kind: 'ore', name: '岩石', tx, ty, hp: 3, snap: 4 }));

  function foe(id, enemy, tx, ty, lv, group) {
    return add({ id, kind: 'enemy', enemy, tx, ty, lv, group, snap: 5 });
  }
  foe('sl1', 'slime', 40, 112, 1);
  foe('sl2', 'slime', 44, 116, 1);
  foe('w1', 'melee', 38, 72, 2, 'west');
  foe('w2', 'melee', 44, 76, 2, 'west');
  foe('w3', 'melee', 46, 68, 2, 'west');
  foe('w4', 'ranged', 36, 66, 2, 'west');
  foe('l1', 'melee', 124, 90, 4, 'lake');
  foe('l2', 'melee', 134, 84, 4, 'lake');
  foe('l3', 'elite', 128, 80, 5, 'lake');
  foe('m1', 'slime', 192, 126, 5, 'mine');
  foe('m2', 'emberSlime', 200, 126, 5, 'mine');
  foe('m3', 'rimeSlime', 196, 130, 5, 'mine');
  foe('a1', 'lizard', 246, 112, 7, 'amber');
  foe('a2', 'melee', 252, 100, 6, 'amber');
  foe('a3', 'emberSlime', 214, 78, 6);
  foe('s1', 'fly', 280, 28, 8, 'sakura');
  foe('s2', 'fly', 290, 36, 8, 'sakura');
  foe('s3', 'fly', 262, 26, 8, 'sakura');
  foe('f1', 'plant', 86, 208, 7, 'forest');
  foe('f2', 'plant', 110, 216, 7, 'forest');
  foe('f3', 'plant', 70, 198, 7, 'forest');
  foe('b1', 'rimeSlime', 300, 184, 8, 'frost');
  foe('b2', 'rimeSlime', 316, 180, 8, 'frost');
  foe('boss', 'boss', 308, 188, 10, 'boss');
  [[48, 118], [100, 120], [150, 140], [70, 150], [240, 150], [180, 100], [260, 80], [90, 60]].forEach(([tx, ty], i) => {
    foe('boar_' + i, 'boar', tx, ty, 1);
  });

  add({ id: 'crate1', kind: 'crate', name: '木箱', tx: 41, ty: 73, hp: 1 });
  add({ id: 'crate2', kind: 'crate', name: '木箱', tx: 247, ty: 106, hp: 1 });
  add({ id: 'fire_camp', kind: 'fire', name: '营火', tx: 42, ty: 74 });

  add({ id: 'plate_a', kind: 'plate', name: '石板', tx: 184, ty: 116, group: 'minegate' });
  add({ id: 'plate_b', kind: 'plate', name: '石板', tx: 186, ty: 120, group: 'minegate' });

  add({ id: 'br1', kind: 'brazier', name: '火盆', tx: 280, ty: 26, group: 'shrine' });
  add({ id: 'br2', kind: 'brazier', name: '火盆', tx: 292, ty: 26, group: 'shrine' });
  add({ id: 'br3', kind: 'brazier', name: '火盆', tx: 286, ty: 18, group: 'shrine' });

  add({ id: 'fl1', kind: 'flower', name: '序花', tx: 78, ty: 184, element: 'tide', order: 0, group: 'grove' });
  add({ id: 'fl2', kind: 'flower', name: '序花', tx: 84, ty: 188, element: 'ember', order: 1, group: 'grove' });
  add({ id: 'fl3', kind: 'flower', name: '序花', tx: 90, ty: 184, element: 'gust', order: 2, group: 'grove' });

  add({
    id: 'wisp1', kind: 'wisp', name: '光灵', tx: 100, ty: 36,
    points: [[100, 36], [112, 32], [122, 28], [128, 26]],
    flag: 'wisp1',
  });
  add({
    id: 'wisp2', kind: 'wisp', name: '光灵', tx: 64, ty: 178,
    points: [[64, 178], [56, 190], [50, 204], [48, 214]],
    flag: 'wisp2',
  });

  const lore = [
    [102, 86, '风不是谁的宠物。它只是喜欢有路的地方。'],
    [210, 96, '琥珀岭的人把契约刻在石头上，因为纸会烂。'],
    [266, 38, '雷樱开的时候别站在树下许愿，它听得见。'],
    [104, 200, '翠幕林的蘑菇会走路。不是比喻。'],
    [292, 176, '霜脊兽睡着的时候，雪是温的。'],
    [76, 95, '星屑是天上掉下来的账本。别一次花光。'],
  ];
  lore.forEach(([tx, ty, text], i) => add({ id: 'lore_' + i, kind: 'tablet', name: '石碑', tx, ty, text }));

  const trees = [];
  const clear = new Uint8Array(COLS * ROWS);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const t = get(tiles, x, y);
      if (t === T.PATH || t === T.STONE || t === T.FLOOR || t === T.BRIDGE || t === T.WALL || t === T.FARM || t === T.WATER || t === T.SHALLOW) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (inside(x + dx, y + dy)) clear[idx(x + dx, y + dy)] = 1;
          }
        }
      }
    }
  }
  for (const t of templates) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (inside(t.tx + dx, t.ty + dy)) clear[idx(t.tx + dx, t.ty + dy)] = 1;
      }
    }
  }
  for (let y = 2; y < ROWS - 2; y++) {
    for (let x = 2; x < COLS - 2; x++) {
      if (clear[idx(x, y)]) continue;
      const tile = get(tiles, x, y);
      const h = hash2(x, y);
      let kind = null;
      let r = 18;
      if (tile === T.FOREST && h < 0.16) { kind = 'forest'; r = 22 + hash2(x, y + 3) * 10; }
      else if (tile === T.SAKURA && h < 0.1) { kind = 'sakura'; r = 18 + hash2(y, x) * 8; }
      else if (tile === T.GRASS && h < 0.035) { kind = 'grass'; r = 16 + hash2(x + 4, y) * 8; }
      else if (tile === T.AMBER && h < 0.03) { kind = 'pine'; r = 16; }
      else if (tile === T.SNOW && h < 0.02) { kind = 'pine'; r = 15; }
      if (!kind) continue;
      trees.push({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, r, kind, cr: 3 });
    }
  }
  trees.push({ x: (112 + 0.5) * TILE, y: (46 + 0.5) * TILE, r: 62, kind: 'great', cr: 8 });

  const birds = [];
  for (let i = 0; i < 7; i++) {
    birds.push({
      x: (40 + hash2(i, 11) * 250) * TILE,
      y: (40 + hash2(i, 12) * 160) * TILE,
      vx: 18 + hash2(i, 13) * 28,
      phase: hash2(i, 14) * 6,
    });
  }

  const landmarks = {
    town: [78, 93],
    camp: [42, 74],
    shrine: [270, 32],
    forest: [108, 214],
    boss: [308, 188],
    mine: [200, 122],
    lake: [118, 68],
  };
  for (const k of Object.keys(landmarks)) {
    landmarks[k] = findLand(tiles, landmarks[k][0], landmarks[k][1], 12);
  }

  return {
    tiles, trees, birds, templates, byId, landmarks,
    start: { tx: 36, ty: 106 },
    W: COLS,
    H: ROWS,
    TILE,
  };
}

export function tileAt(world, x, y) {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  if (tx < 0 || ty < 0 || tx >= world.W || ty >= world.H) return T.WALL;
  return world.tiles[ty * world.W + tx];
}

export function musicFor(id) {
  if (id === 'town') return 'town';
  if (id === 'sakura') return 'sakura';
  if (id === 'forest') return 'forest';
  if (id === 'amber') return 'amber';
  if (id === 'frost') return 'frost';
  return 'plains';
}
