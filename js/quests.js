import { dist } from './util.js';
import {
  toast, sfx, grantPartyXp, grantAr, addItem, makeWeapon, makeArtifact, makeFood,
  countId, consume, giveChar,
} from './items.js';

export function initQuests(game) {
  game.quests = {
    main: { id: 'main', title: '风停之日', done: 0 },
  };
  game.tracked = 'main';
}

function q(game, id) {
  return game.quests[id];
}

export function onEvent(game, ev) {
  if (ev === 'talk:asu') game.flags.talkedAsu = 1;
  if (ev === 'camp:west') game.flags.campWest = 1;
  if (ev === 'boss:frost') {
    game.flags.bossOnce = 1;
    if (!game.flags.bossReward) {
      game.flags.bossReward = 1;
      game.stardust += 80;
      grantPartyXp(game, 220);
      grantAr(game, 40);
      toast(game, '霜脊兽倒下了');
    }
  }
  if (ev === 'report' && game.flags.bossOnce && !q(game, 'main').done) {
    q(game, 'main').done = 1;
    game.flags.wind = 1;
    addItem(game, makeWeapon('journey_sword'));
    game.coins += 200;
    game.stardust += 60;
    grantPartyXp(game, 160);
    grantAr(game, 30);
    toast(game, '得到了纪行剑');
    sfx(game, 'unlock');
  }
  if (ev === 'dou:accept' && !q(game, 'dou')) {
    game.quests.dou = { id: 'dou', title: '三朵甜甜花', done: 0 };
    game.tracked = 'dou';
    toast(game, '接下了三朵甜甜花');
  }
  if (ev === 'dou:turnin' && q(game, 'dou') && !q(game, 'dou').done) {
    if (countId(game, 'sweet') < 3) return;
    consume(game, 'sweet', 3);
    q(game, 'dou').done = 1;
    addItem(game, makeFood('brew', 2));
    grantPartyXp(game, 60);
    toast(game, '豆把甜花茶塞了过来');
  }
  if (ev === 'zhu:accept' && !q(game, 'mine')) {
    game.quests.mine = { id: 'mine', title: '矿灯', done: 0 };
    game.tracked = 'mine';
    toast(game, '接下了矿灯');
  }
  if (ev === 'lei:saved' && q(game, 'mine') && !q(game, 'mine').done) {
    q(game, 'mine').done = 1;
    game.flags.leiSaved = 1;
    addItem(game, makeWeapon('forge_clay'));
    game.coins += 150;
    grantPartyXp(game, 100);
    toast(game, '老铸的大剑');
  }
  if (ev === 'bai:accept' && !q(game, 'letter')) {
    game.quests.letter = { id: 'letter', title: '樱下的信', done: 0 };
    game.tracked = 'letter';
    addItem(game, { kind: 'mat', id: 'letter', n: 1, stack: 1 });
    toast(game, '接下了樱下的信');
  }
  if (ev === 'tai:letter' && q(game, 'letter') && !q(game, 'letter').done) {
    if (countId(game, 'letter') < 1) return;
    consume(game, 'letter', 1);
    q(game, 'letter').done = 1;
    addItem(game, makeArtifact(4, 'sands', 'farwind'));
    game.coins += 120;
    grantPartyXp(game, 90);
    toast(game, '苔收下了信');
  }
  if (ev === 'tai:grove' && !q(game, 'grove')) {
    game.quests.grove = { id: 'grove', title: '林中低语', done: 0 };
    game.flags.groveOn = 1;
    game.tracked = 'grove';
    toast(game, '接下了林中低语');
  }
  if (ev === 'grove' && q(game, 'grove') && !q(game, 'grove').done) {
    q(game, 'grove').done = 1;
    game.coins += 180;
    game.stardust += 40;
    grantPartyXp(game, 80);
  }
  if (ev === 'shun:join') {
    giveChar(game, 'shun');
    game.flags.shun = 1;
    toast(game, '瞬加入了 在角色里编入队伍');
    sfx(game, 'unlock');
  }
}

export function tracker(game) {
  const id = game.tracked;
  if (id === 'dou' && q(game, 'dou') && !q(game, 'dou').done) {
    return { title: '三朵甜甜花', lines: ['甜甜花 ' + Math.min(3, countId(game, 'sweet')) + '/3', '交给豆'], target: pos(game, 'npc_dou') };
  }
  if (id === 'mine' && q(game, 'mine') && !q(game, 'mine').done) {
    return { title: '矿灯', lines: ['到琥珀岭矿洞找石磊'], target: pos(game, 'npc_lei') };
  }
  if (id === 'letter' && q(game, 'letter') && !q(game, 'letter').done) {
    return { title: '樱下的信', lines: ['把信交给苔'], target: pos(game, 'npc_tai') };
  }
  if (id === 'grove' && q(game, 'grove') && !q(game, 'grove').done) {
    return { title: '林中低语', lines: ['按亮起的顺序点花 ' + (game.puzzles.grove || 0) + '/3'], target: pos(game, 'fl1') };
  }
  if (!q(game, 'main')?.done) {
    const lines = [];
    let target = pos(game, 'boss');
    if (!game.flags.talkedAsu) {
      lines.push('去风港找阿穗');
      target = pos(game, 'npc_asu');
    } else if (!game.flags.bossOnce) {
      lines.push('击败霜脊兽');
      if (!game.flags.campWest) lines.push('可选 清除西岸营地');
      if ((game.flags.monu || 0) < 3) lines.push('可选 点亮元素碑 ' + (game.flags.monu || 0) + '/3');
    } else {
      lines.push('向阿穗复命');
      target = pos(game, 'npc_asu');
    }
    return { title: '风停之日', lines, target };
  }
  return null;
}

function pos(game, id) {
  const t = game.world?.byId?.[id];
  if (!t) return null;
  return { x: t.x, y: t.y };
}

function mineClear(game) {
  return !game.entities.some((e) => e.group === 'mine' && e.kind === 'enemy' && !e.dead && e.dying == null);
}

export function scriptFor(game, who) {
  if (who === 'keeper') {
    return lines('守碑人', [
      '共鸣碑记得你的脚步。倒下了就回来。',
      '人各有元素。切换、闪避、爆发，都比硬挨便宜。',
    ]);
  }
  if (who === 'asu') {
    if (!game.flags.talkedAsu) {
      return lines('阿穗', [
        '风停了三天。磨坊空转，船都靠着岸。',
        '我是旅团的阿穗。西岸旧营不该有人举矛，你可以去看，也可以不去。',
        '北丘、琥珀岭、林边各有一座元素碑。用对的元素打上去就行。',
        '最东边霜脊环有头巨兽。风是它来了之后停的。准备好再去。',
      ], 'talk:asu');
    }
    if (game.flags.bossOnce && !q(game, 'main').done) {
      const extra = (game.flags.monu || 0) >= 3 && game.flags.campWest
        ? '碑也亮了，营地也静了。这把剑跟着风走，比跟着我合适。'
        : '巨兽倒了，风会慢慢回来。碑和营地要是还亮着火，你有空再去。';
      return lines('阿穗', [extra], 'report');
    }
    if (q(game, 'main').done) return lines('阿穗', ['风在。你也还在就好。']);
    return lines('阿穗', ['碑、营地、巨兽。你自己挑顺序，旅团不催。']);
  }
  if (who === 'man') {
    const pack = lines('小满', ['甜甜花、肉、面粉都有。自己摘的更便宜，我也不亏心。']);
    pack.shop = 'general';
    if (isNightHour(game) && !game.flags.nightGift) {
      pack.lines.push({ name: '小满', text: '这么晚还逛。这朵甜甜花送你，别声张。' });
      pack.after = 'nightgift';
    }
    return pack;
  }
  if (who === 'zhu') {
    if (!q(game, 'mine')) {
      return {
        lines: [
          { name: '老铸', text: '炉子还热着。打造、强化，或者把多余的东西卖掉。' },
          { name: '老铸', text: '矿洞里石磊一上午没上来。你要是往琥珀岭去，帮我喊他一声。' },
        ],
        choices: [
          { label: '我去看看', after: 'zhu:accept', shop: 'smith' },
          { label: '先看炉子', shop: 'smith' },
        ],
      };
    }
    if (q(game, 'mine').done) {
      const pack = lines('老铸', ['人回来就行。炉子给你留着。']);
      pack.shop = 'smith';
      return pack;
    }
    const pack = lines('老铸', ['石磊还在下面。你找到他，让他顺着路标上来。']);
    pack.shop = 'smith';
    return pack;
  }
  if (who === 'dou') {
    if (!q(game, 'dou')) {
      return {
        lines: [{ name: '豆', text: '广场边的甜甜花我够不着。帮我摘三朵好不好。' }],
        choices: [
          { label: '好', after: 'dou:accept' },
          { label: '现在没空', lines: [{ name: '豆', text: '那我再跳一跳。' }] },
        ],
      };
    }
    if (!q(game, 'dou').done && countId(game, 'sweet') >= 3) {
      return lines('豆', ['三朵都在。这个给你，我妈酿的。'], 'dou:turnin');
    }
    if (q(game, 'dou').done) return lines('豆', ['花还在我口袋里。']);
    return lines('豆', ['三朵就行，多的你自己留。']);
  }
  if (who === 'cen') return lines('岑', ['琥珀岭那边的石头会咬人。我是说蜥蜴。反正我不过河。']);
  if (who === 'lei') {
    if (!mineClear(game)) return lines('石磊', ['别过来。先把那些软东西弄走。']);
    if (q(game, 'mine') && !q(game, 'mine').done) return lines('石磊', ['铸叔让你来的。我腿软了，顺着路标回去。'], 'lei:saved');
    return lines('石磊', ['我再也不进没点灯的洞。']);
  }
  if (who === 'bai') {
    if (!q(game, 'letter')) {
      return {
        lines: [{ name: '白', text: '能把这封信交给翠幕林的苔吗。我出不去，雷樱正在闹。' }],
        choices: [
          { label: '我带过去', after: 'bai:accept' },
          { label: '等雨停', lines: [{ name: '白', text: '雨不停。信可以等。' }] },
        ],
      };
    }
    if (q(game, 'letter').done) return lines('白', ['谢谢。樱花今年开得急，是雨太多。']);
    return lines('白', ['苔在林子深处。沿着南边的路走就看见。']);
  }
  if (who === 'tai') {
    if (q(game, 'letter') && !q(game, 'letter').done && countId(game, 'letter') > 0) {
      return lines('苔', ['白的信。她还是不肯来看花。这个你收着。'], 'tai:letter');
    }
    if (!q(game, 'grove')) {
      return {
        lines: [{ name: '苔', text: '林边有三朵不听话的花。它们会轮流亮，用同样的元素碰上去。' }],
        choices: [
          { label: '我试试', after: 'tai:grove' },
          { label: '先到处看看', lines: [{ name: '苔', text: '花不跑。你慢慢来。' }] },
        ],
      };
    }
    if (q(game, 'grove') && !q(game, 'grove').done) return lines('苔', ['顺序是它们自己亮给你看的。乱了就重来。']);
    return lines('苔', ['森林今天很安静。']);
  }
  if (who === 'shun') {
    if (game.flags.shun) return lines('瞬', ['弓在你包里。别拉反。']);
    if (!game.flags.braziers) return lines('瞬', ['三座火盆一起亮着的时候再来找我。']);
    return {
      lines: [{ name: '瞬', text: '火盆齐了。我跟你走。雷认路，人认人。' }],
      choices: [
        { label: '一起走', after: 'shun:join' },
        { label: '你先留在这', lines: [{ name: '瞬', text: '也行。碑不会跑。' }] },
      ],
    };
  }
  return lines('旅人', ['……']);
}

function lines(name, texts, after) {
  return { lines: texts.map((text) => ({ name, text })), after: after || null, choices: null, shop: null };
}

function isNightHour(game) {
  return game.hour < 5 || game.hour >= 20;
}

export function nearestTarget(game, x, y, pred) {
  let best = null;
  let bd = 1e9;
  for (const e of game.entities) {
    if (!pred(e)) continue;
    const d = dist(e.x, e.y, x, y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
