// HOUSE_DM_REFACTOR_OBJECT_HELPER_FIX_V1
const isObject = value => value !== null &&
  typeof value === 'object' && !Array.isArray(value);

import { KEY, PALETTE, INFO_FIELDS, MOD_SECTIONS, SIDES, OPP, DOOR_T, DOOR_S, ARW, sideOf, doorSym, newAttr, newOutcome, newAction, blankCard, blankBg, newEntity, newEvent, newDay, defaultCfg, blankRoom, blankData, migrate, uid, esc, text, numberOr } from './state/model.js';
export { KEY, PALETTE, INFO_FIELDS, MOD_SECTIONS, SIDES, OPP, DOOR_T, DOOR_S, ARW, sideOf, doorSym, newAttr, newOutcome, newAction, blankCard, blankBg, newEntity, newEvent, newDay, defaultCfg, blankRoom, blankData, migrate, uid, esc } from './state/model.js';

// js/data.js — 数据工厂、存档迁移、本地保存与查询
// 注意：本文件不能导入自身，也不承担界面渲染职责。

// HOUSE_DM_REPLAY_V1
import {
  initReplayRecording, recordReplaySave, ensureReplayBaseline
} from './replayRecord.js';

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
