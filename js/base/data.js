// 合并自：state/model.js, data.js
// 由 reorganize.py 生成：原模块已合并，导入路径已更新。

import { syncNpcGlobalAttrs, uid, esc } from './utils.js';
import { initReplayRecording, recordReplaySave, ensureReplayBaseline } from '../replay/model.js';

export { uid, esc } from './utils.js';

// ═══════ 源自 js/state/model.js ═══════
// 数据工厂、常量与存档迁移；不依赖界面模块。

export const KEY = 'trpg_module_v1';

export const PALETTE = [
  '#e0605e', '#e8a13a', '#e6d24a', '#8bc34a',
  '#4cc9a0', '#4aa8d8', '#6c7be0', '#b27cd8',
  '#e37bb6', '#9b8b7a', '#ff8a5c', '#7fd0e0'
];

export const INFO_FIELDS = [
  ['name', '姓名'], ['gender', '性别'], ['age', '年龄'],
  ['job', '职业'], ['religion', '宗教'], ['zodiac', '星座']
];

export const MOD_SECTIONS = [
  ['intro', '模组简介'],
  ['truth', '模组真相'],
  ['rules', '模组规则'],
  ['endings', '结局线路']
];

export const SIDES = [
  ['N', '北', 0, -1],
  ['E', '东', 1, 0],
  ['S', '南', 0, 1],
  ['W', '西', -1, 0]
];

export const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };

export const DOOR_T = {
  door: '双向门',
  open: '敞开通道',
  lock: '锁住的门',
  out: '单向门·只能出',
  in: '单向门·只能进'
};

export const DOOR_S = {
  door: '门', open: '通道', lock: '锁门',
  out: '单向出', in: '单向进'
};

export const ARW = {
  out: { N: '↑', E: '→', S: '↓', W: '←' },
  in: { N: '↓', E: '←', S: '↑', W: '→' }
};

export const sideOf = (dx, dy) =>
  SIDES.find(side => side[2] === dx && side[3] === dy)?.[0];

export const doorSym = (type, side) =>
  ({ door: '门', open: '通', lock: '锁' })[type] ??
  ARW[type]?.[side] ?? '';

// ── 数据工厂 ──────────────────────────────────────────────

export const newAttr = (name = '新属性', val = 0) => ({
  id: uid(), name, val, show: true
});

export const newOutcome = (cond = '', result = '') => ({
  id: uid(), cond, result
});

export const newAction = (trigger = '', result = '') => ({
  trigger, outcomes: [newOutcome('', result)]
});

export const blankCard = () => ({
  name: '', info: { name: '' }, vals: {}
});

export const blankBg = (index = 0) => ({
  replayId: uid(),
  identity: '',
  skills: [],
  goals: [],
  card: blankCard(),
  color: PALETTE[index % PALETTE.length],
  roomId: '',
  dead: false,
  dmNote: '',
  gender: '',
  disposition: '中立',
  ho: '',
  textAttrs: [],
  presetAttrs: []
});

export const newEntity = () => ({
  id: uid(),
  name: '新实体/遭遇',
  category: 'npc',
  disposition: '中立',
  desc: '',
  attrs: [newAttr('HP', '10'), newAttr('AC/护甲', '10')],
  actions: [newAction('遭遇/搭话时', '提供线索或发起攻击')],
  dmNote: ''
});

export const newEvent = () => ({
  id: uid(),
  title: '',
  time: '',
  text: '',
  type: 'normal',
  done: false,
  detail: '',
  children: [],
  exclusive: false,
  entries: []
});

export const newDay = (index = 0, section = '') => ({
  id: uid(),
  title: `Day ${index + 1}`,
  ended: false,
  events: [],
  section,
  exclusive: false
});

export const defaultCfg = () => ({
  points: 40,
  attrs: ['力量', '技巧', '敏捷', '勇气', '观察', '理智', '口才']
    .map(name => ({ id: uid(), name, show: true }))
});

export const blankRoom = (x, y, name = '新房间') => ({
  id: uid(), x, y, name: name || '新房间',
  desc: '', dm: '', poolNote: '',
  items: [], doors: {}, entities: []
});

export const blankData = () => ({
  title: '我的原创模组',
  players: Array.from({ length: 7 }, (_, i) => `玩家${i + 1}`),
  bg: Array.from({ length: 7 }, (_, i) => blankBg(i)),
  rooms: [],
  pool: [],
  cardCfg: defaultCfg(),
  npcAttrCfg: { attrs: [] },
  days: [newDay()],
  curDay: 0,
  ui: {
    strip: true,
    npcStrip: true,
    showChar: true,
    npcVisible: [],
    relPositions: {},
    relHidden: {}
  },
  log: [],
  npcs: [],
  relations: [],
  markers: [],
  markerTypes: [],
  removedPresets: []
});

// ── 迁移辅助：补齐字段，保留未知字段 ────────────────────────

const isObject = value =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const text = value => String(value ?? '');

function objectField(owner, key, fallback = {}) {
  if (owner[key] == null) owner[key] = fallback;
  if (!isObject(owner[key])) {
    throw new TypeError(`${key} 必须是对象`);
  }
  return owner[key];
}

function arrayField(owner, key) {
  if (owner[key] == null) owner[key] = [];
  if (!Array.isArray(owner[key])) {
    throw new TypeError(`${key} 必须是数组`);
  }
  return owner[key];
}

function recordList(owner, key, normalize) {
  return arrayField(owner, key).map((record, index) => {
    if (!isObject(record)) {
      throw new TypeError(`${key}[${index}] 必须是对象`);
    }
    normalize?.(record, index);
    return record;
  });
}

function stringFields(owner, keys) {
  keys.forEach(key => { owner[key] = text(owner[key]); });
}

function booleanField(owner, key, fallback = false) {
  if (typeof owner[key] !== 'boolean') owner[key] = fallback;
}

function fixId(record) {
  if (record.id == null || record.id === '') record.id = uid();
}

function numberOr(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function fixAttr(attr) {
  fixId(attr);
  attr.name = text(attr.name);
  if (attr.val == null) attr.val = 0;
  booleanField(attr, 'show', true);
}

function fixTextAttr(attr) {
  attr.label = text(attr.label ?? attr.key);
  attr.val = text(attr.val);
}

function fixOutcome(outcome) {
  fixId(outcome);
  stringFields(outcome, ['cond', 'result']);
}

function fixAction(action) {
  action.trigger = text(action.trigger);
  if (action.outcomes == null) {
    action.outcomes = text(action.effect).trim()
      ? [newOutcome('', text(action.effect))]
      : [];
  }
  recordList(action, 'outcomes', fixOutcome);
  // 旧 effect 保留，但新界面读取 outcomes。
}

function fixItem(item, playerCount) {
  fixId(item);
  stringFields(item, ['name', 'desc', 'cond']);
  item.type = text(item.type) || 'item';
  booleanField(item, 'consumed');

  if (item.owners == null) {
    item.owners = item.owner != null && item.owner !== ''
      ? [item.owner]
      : [];
  }

  item.owners = [...new Set(
    arrayField(item, 'owners')
      .filter(value => value !== null && value !== '' && typeof value !== 'boolean')
      .map(Number)
      .filter(index =>
        Number.isInteger(index) && index >= 0 && index < playerCount
      )
  )];
}

function fixEvent(event) {
  fixId(event);
  // 兼容旧版本仅有 text 的事件。
  if (event.title == null) event.title = text(event.text);
  stringFields(event, ['title', 'time', 'text', 'detail']);
  event.type = text(event.type) || 'normal';
  booleanField(event, 'done');
  booleanField(event, 'exclusive');
  recordList(event, 'entries', fixOutcome);
  recordList(event, 'children', fixEvent);
}

function fixCharacter(character, color) {
  stringFields(character, ['gender', 'dmNote']);
  character.disposition = text(character.disposition) || '中立';
  character.color = text(character.color) || color;
  character.roomId = character.roomId ?? '';
  booleanField(character, 'dead');

  ['skills', 'goals'].forEach(key => {
    character[key] = arrayField(character, key).map(text);
  });
}

function guessSection(title) {
  if (/真相/.test(title)) return 'truth';
  if (/规则|须知/.test(title)) return 'rules';
  if (/简介/.test(title)) return 'intro';
  if (/结局/.test(title)) return 'endings';
  return '';
}

// ── 完整存档迁移 ──────────────────────────────────────────

export function migrate(data) {
  if (!isObject(data)) throw new TypeError('存档必须是 JSON 对象');

  data.title = text(data.title) || '未命名模组';

  if (data.players == null) {
    data.players = blankData().players;
  }
  arrayField(data, 'players');
  if (!data.players.length) data.players.push('玩家1');

  data.players = data.players.map((name, i) =>
    text(name) || `玩家${i + 1}`
  );

  const backgrounds = arrayField(data, 'bg');
  // 多余背景可能包含用户信息，不直接截断；补建对应玩家。
  while (data.players.length < backgrounds.length) {
    data.players.push(`玩家${data.players.length + 1}`);
  }

  const cfg = objectField(data, 'cardCfg', defaultCfg());
  if (cfg.attrs == null) cfg.attrs = defaultCfg().attrs;
  recordList(cfg, 'attrs', fixAttr);
  cfg.points = Math.max(0, numberOr(cfg.points, 40));

  const npcCfg = objectField(data, 'npcAttrCfg', { attrs: [] });
  recordList(npcCfg, 'attrs', fixAttr);
  if (new Set(npcCfg.attrs.map(a => String(a.id))).size !==
      npcCfg.attrs.length) {
    throw new TypeError('NPC 全局属性 ID 重复');
  }

  const ui = objectField(data, 'ui');
  ['strip', 'npcStrip', 'showChar'].forEach(key =>
    booleanField(ui, key, true)
  );
  arrayField(ui, 'npcVisible');
  objectField(ui, 'relPositions');
  objectField(ui, 'relHidden');

  arrayField(data, 'log');
  recordList(data, 'relations');
  arrayField(data, 'removedPresets');

  const rooms = recordList(data, 'rooms');
  rooms.forEach(room => {
    fixId(room);
    stringFields(room, ['name', 'desc', 'dm', 'poolNote']);
    room.x = numberOr(room.x);
    room.y = numberOr(room.y);
  });

  // 手册场景排序：去重，只保留仍存在的房间 ID
  {
    const roomIds = new Set(rooms.map(room => String(room.id)));
    data.hbRoomOrder = [...new Set(
      (Array.isArray(data.hbRoomOrder) ? data.hbRoomOrder : []).map(String)
    )].filter(id => roomIds.has(id));
  }

  rooms.forEach(room => {
    // 只有缺少 doors 字段的旧房间才推断邻接门。
    if (room.doors == null) {
      room.doors = {};
      SIDES.forEach(([side, , dx, dy]) => {
        if (rooms.some(other =>
          other.x === room.x + dx && other.y === room.y + dy
        )) {
          room.doors[side] = { t: 'door', note: '' };
        }
      });
    }

    objectField(room, 'doors');
    Object.entries(room.doors).forEach(([side, door]) => {
      if (!isObject(door)) {
        throw new TypeError(`房间 ${room.name} 的门 ${side} 必须是对象`);
      }
      door.t = Object.hasOwn(DOOR_T, door.t) ? door.t : 'door';
      door.note = text(door.note);
    });

    recordList(room, 'items', item => fixItem(item, data.players.length));
    recordList(room, 'entities', entity => {
      fixId(entity);
      stringFields(entity, ['name', 'desc', 'dmNote']);
      entity.category = text(entity.category) || 'npc';
      entity.disposition = text(entity.disposition) || '中立';
      recordList(entity, 'attrs', fixAttr);
      recordList(entity, 'actions', fixAction);
    });
  });

  recordList(data, 'pool', item => fixItem(item, data.players.length));

  const roomExists = id => rooms.some(room => room.id === id);

  const replayPlayerIds = new Set();
  data.players.forEach((_, index) => {
    if (backgrounds[index] == null) backgrounds[index] = blankBg(index);
    const bg = backgrounds[index];
    if (!isObject(bg)) {
      throw new TypeError(`bg[${index}] 必须是对象`);
    }

    if (typeof bg.replayId !== 'string' || !bg.replayId ||
        replayPlayerIds.has(bg.replayId)) bg.replayId = uid();
    replayPlayerIds.add(bg.replayId);
    fixCharacter(bg, PALETTE[index % PALETTE.length]);
    stringFields(bg, ['identity', 'ho']);

    const card = objectField(bg, 'card', blankCard());
    const info = objectField(card, 'info');
    objectField(card, 'vals');

    // 保留旧 info 数据；新编辑模块会同步两个姓名字段。
    card.name = text(card.name).trim() || text(info.name);
    info.name = text(info.name).trim() || card.name;
    if (!bg.gender.trim()) bg.gender = text(info.gender);

    if (bg.textAttrs == null) {
      bg.textAttrs = [];

      if (Array.isArray(card.infoFields)) {
        card.infoFields.filter(isObject).forEach(field => {
          bg.textAttrs.push({
            label: text(field.label ?? field.key),
            val: text(field.val)
          });
        });
      }

      [['items', '随身物品'], ['other', '其他背景']].forEach(([key, label]) => {
        if (text(card[key]).trim()) {
          bg.textAttrs.push({ label, val: text(card[key]) });
        }
      });
    }

    recordList(bg, 'textAttrs', fixTextAttr);
    recordList(bg, 'presetAttrs', fixAttr);
    if (!roomExists(bg.roomId)) bg.roomId = '';
  });

  recordList(data, 'npcs', npc => {
    if (npc.id == null && npc.uuid != null) npc.id = npc.uuid;
    fixId(npc);
    fixCharacter(npc, '#b27cd8');
    npc.name = text(npc.name) || '未命名NPC';
    npc.category = text(npc.category) || 'npc';
    npc.desc = text(npc.desc).trim() ? text(npc.desc) : text(npc.identity);
    // HOUSE_DM_NPC_IMAGE_V1
    npc.image = typeof npc.image === 'string' &&
      /^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(npc.image)
      ? npc.image : '';

    if (npc.textAttrs == null && Array.isArray(npc.dialogs)) {
      npc.textAttrs = npc.dialogs.filter(isObject).map(dialog => ({
        label: text(dialog.trigger),
        val: text(dialog.line)
      }));
    }

    recordList(npc, 'textAttrs', fixTextAttr);
    recordList(npc, 'dialogues', fixTextAttr);
    recordList(npc, 'attrs', fixAttr);
    syncNpcGlobalAttrs(npc, npcCfg.attrs);
    if (!roomExists(npc.roomId)) npc.roomId = '';
  });

  arrayField(data, 'days');
  if (!data.days.length) data.days.push(newDay());

  recordList(data, 'days', (day, index) => {
    fixId(day);
    day.title = text(day.title).trim() || `Day ${index + 1}`;
    booleanField(day, 'ended');
    booleanField(day, 'exclusive');
    if (day.section == null) day.section = guessSection(day.title);
    if (!MOD_SECTIONS.some(([key]) => key === day.section)) day.section = '';
    recordList(day, 'events', fixEvent);
  });

  data.curDay = Math.min(
    Math.max(0, Math.trunc(numberOr(data.curDay))),
    data.days.length - 1
  );

  recordList(data, 'markers', marker => {
    fixId(marker);
    stringFields(marker, ['label', 'text']);
    marker.color = text(marker.color) || '#e0605e';
    marker.x = numberOr(marker.x);
    marker.y = numberOr(marker.y);
  });

  recordList(data, 'markerTypes', marker => {
    stringFields(marker, ['label', 'text']);
    marker.color = text(marker.color) || '#e0605e';
  });

  return data;
}


// 查询门面使用的内部标准化辅助。

// ═══════ 源自 js/data.js ═══════
// HOUSE_DM_REFACTOR_OBJECT_HELPER_FIX_V1


// js/data.js — 数据工厂、存档迁移、本地保存与查询
// 注意：本文件不能导入自身，也不承担界面渲染职责。

// HOUSE_DM_REPLAY_V1

// ── 本地存储 ──────────────────────────────────────────────

// 读取失败时阻止自动保存覆盖旧存档，直到用户显式导入或重置。
let localReadFailed = false;

// 供自动联机同步检查，不暴露修改保护状态的入口。
export function hasLocalReadFailure() {
  return localReadFailed;
}

export function loadLocalData() {
  try {
    const source = localStorage.getItem(KEY);
    const result = source ? migrate(JSON.parse(source)) : migrate(blankData());
    localReadFailed = false;
    return result;
  } catch (error) {
    localReadFailed = true;
    console.error('存档读取失败；已阻止自动覆盖原存档：', error);
    return migrate(blankData());
  }
}

// 保持顶层引用稳定，兼容 ES Module 导入与 window.D。
export const D = loadLocalData();
initReplayRecording(D);

export function saveData(newData = D) {
  if (!isObject(newData)) throw new TypeError('保存数据必须是对象');

  if (localReadFailed && newData === D) {
    throw new Error('原存档读取失败，请先保留原存档，再显式导入备份或重置');
  }

  // HOUSE_DM_REPLAY_BASELINE_V2
  if (newData === D) recordReplaySave(D);
  else ensureReplayBaseline(newData);
  const serialized = JSON.stringify(newData);
  localStorage.setItem(KEY, serialized);

  if (newData !== D) {
    Object.keys(D).forEach(key => { delete D[key]; });
    Object.assign(D, newData);
    initReplayRecording(D);
  }

  localReadFailed = false;
  window.dispatchEvent(new CustomEvent('trpg-data-saved', { detail: D }));

  try {
    window.broadcastP2P?.(D);
  } catch (error) {
    console.warn('本地保存成功，但联机广播失败：', error);
  }

  return D;
}

// ── 查询辅助 ──────────────────────────────────────────────

export const room = id => D.rooms.find(value => value.id === id);

export const at = (x, y) =>
  D.rooms.find(value => value.x === x && value.y === y);

export const isGot = item =>
  (item.owners?.length || 0) > 0 || !!item.consumed;

export const rname = id =>
  id ? room(id)?.name || '未命名' : '未定位';

export const pcolor = index => D.bg[index]?.color || '#888';

export const pname = index =>
  D.players[index] || `玩家${Number(index) + 1}`;

export const characterName = index =>
  text(D.bg[index]?.card?.name).trim() ||
  text(D.bg[index]?.card?.info?.name).trim();

export const playerDisplayName = index => {
  const character = characterName(index);
  return character ? `${character} (${pname(index)})` : pname(index);
};

export const cardUsed = card =>
  D.cardCfg.attrs.reduce(
    (sum, attr) => sum + numberOr(card?.vals?.[attr.id]),
    0
  );

export const playersIn = roomId =>
  D.players.map((_, index) => index)
    .filter(index => D.bg[index]?.roomId === roomId);

export const dayLabel = index =>
  D.days[index]?.title || `Day ${Number(index) + 1}`;

// ── 手册场景排序（共享：手册页与导出弹窗共用）──────────────
// 只影响手册里的序号与顺序，不改房间坐标。
export function hbOrderedRooms() {
const base = D.rooms.slice().sort((a, b) => a.y - b.y || a.x - b.x);
const saved = Array.isArray(D.hbRoomOrder) ? D.hbRoomOrder.map(String) : [];
if (!saved.length) return base;
const rank = new Map(saved.map((id, i) => [id, i]));
const known = base.filter(r => rank.has(String(r.id)))
  .sort((a, b) => rank.get(String(a.id)) - rank.get(String(b.id)));
return [...known, ...base.filter(r => !rank.has(String(r.id)))];
}

// 已有自定义排序时，新房间追加到末尾并记录，保证顺序确定。
export function hbOrderAdd(id) {
if (!Array.isArray(D.hbRoomOrder) || !D.hbRoomOrder.length) return;
const key = String(id);
if (!D.hbRoomOrder.map(String).includes(key)) D.hbRoomOrder.push(key);
}
