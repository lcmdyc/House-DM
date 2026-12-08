// 合并自：state/ui.js, state/timeline.js
// 由 reorganize.py 生成：原模块已合并，导入路径已更新。

import { D } from './data.js';
import { sameId } from './utils.js';

// ═══════ 源自 js/state/ui.js ═══════
// 临时界面状态，不写入模组存档。

export const uiState = {
  sel: null,
  selEntity: null,
  selNpcId: null,
  edit: true,
  bgSel: 0,
  dayView: D.curDay,
  logF: 'all',
  dragType: null,
  dragSourceId: null,
  pan: { x: 0, y: 0 },
  lastMin: null,
  hbMode: 'dm',
  modSec: 'intro',
  modView: 'map'
};

// ═══════ 源自 js/state/timeline.js ═══════
// 事件树、互斥分支与日程索引；界面反馈由入口显式注入。

let feedback = null;

export function configureTimeline(callbacks) {
  if (typeof callbacks?.toast !== 'function' ||
      typeof callbacks?.addLog !== 'function') {
    throw new TypeError('事件树反馈接口不完整');
  }
  feedback = callbacks;
}

const toast = (...args) => {
  if (!feedback) throw new Error('事件树模块尚未初始化');
  return feedback.toast(...args);
};
const addLog = (...args) => {
  if (!feedback) throw new Error('事件树模块尚未初始化');
  return feedback.addLog(...args);
};

// ── 日程索引与事件树 ──────────────────────────────────────

export const dayById = id =>
  D.days.find(day => sameId(day.id, id));

function clampIndex(value, length) {
  const number = Number(value);
  const index = Number.isFinite(number) ? Math.trunc(number) : 0;
  return Math.min(Math.max(0, index), Math.max(0, length - 1));
}

export function withDayIndexFix(callback) {
  const oldCurrent = clampIndex(D.curDay, D.days.length);
  const oldView = clampIndex(uiState.dayView, D.days.length);
  const currentId = D.days[oldCurrent]?.id;
  const viewId = D.days[oldView]?.id;

  try {
    return callback();
  } finally {
    const current = currentId == null ? -1 :
      D.days.findIndex(day => sameId(day.id, currentId));
    const view = viewId == null ? -1 :
      D.days.findIndex(day => sameId(day.id, viewId));

    D.curDay = current >= 0 ? current : clampIndex(oldCurrent, D.days.length);
    uiState.dayView = view >= 0 ? view : clampIndex(oldView, D.days.length);
  }
}

/**
 * 先序展平：父事件在前，子事件在后。
 * 返回 e / depth / list / parent / anc / path。
 * anc、path 仅包含祖先，不包含当前事件。
 */
export function flattenEvents(events = []) {
  const result = [];
  const visited = new Set();

  function walk(list, parent = null, anc = [], path = []) {
    if (!Array.isArray(list)) return;
    list.forEach(event => {
      if (!event || typeof event !== 'object' || visited.has(event)) return;
      visited.add(event);
      result.push({
        e: event, depth: anc.length, list, parent,
        anc: [...anc], path: [...path]
      });
      walk(
        event.children, event,
        [...anc, event.id],
        [...path, event.title || '未命名事件']
      );
    });
  }

  walk(events);
  return result;
}

export function findEvent(did, eid) {
  const day = dayById(did);
  if (!day) return null;
  const found = flattenEvents(day.events)
    .find(({ e }) => sameId(e.id, eid));
  if (!found) return null;

  return {
    day, ev: found.e, list: found.list,
    parent: found.parent, depth: found.depth,
    anc: found.anc, path: found.path
  };
}

export function findEventAnywhere(eid) {
  for (const day of D.days) {
    const found = findEvent(day.id, eid);
    if (found) return found;
  }
  return null;
}

function branchHasDone(event) {
  return !!event.done ||
    flattenEvents(event.children).some(({ e }) => !!e.done);
}

/**
 * 互斥容器的直接分支中，第一条含完成状态的分支为当前分支。
 * 旧数据已有多个分支完成时，仅计算显示状态，不静默删除存档状态。
 */
export function lostEventIds(day) {
  const lost = new Set();
  const visited = new Set();

  function walk(container, list, inheritedLost = false) {
    if (!Array.isArray(list)) return;
    const selected = !inheritedLost && container.exclusive
      ? list.find(branchHasDone)
      : null;

    list.forEach(event => {
      if (!event || visited.has(event)) return;
      visited.add(event);

      const excluded = inheritedLost || !!(selected && selected !== event);
      if (excluded) lost.add(event.id);
      walk(event, event.children, excluded);
    });
  }

  if (day) walk(day, day.events);
  return lost;
}

export function eventStats(day) {
  const lost = lostEventIds(day);
  const available = flattenEvents(day?.events)
    .filter(({ e }) => !lost.has(e.id));

  return {
    n: available.length,
    dn: available.filter(({ e }) => !!e.done).length,
    lost
  };
}

/**
 * 只修改完成状态，不保存、不重绘。
 * 日程和模组事项调用后自行 save()。
 */
export function setEventDone(did, eid, value) {
  const found = findEvent(did, eid);
  if (!found) return false;
  const next = !!value;
  const { day, ev: event } = found;

  if (next && lostEventIds(day).has(event.id)) {
    toast('该事件属于已失去的分支，请先取消当前分支的完成状态');
    return false;
  }
  if (!!event.done === next) return false;

  if (next) {
    // 在整条祖先路径上保证互斥容器只保留当前分支的完成状态。
    const chain = [
      ...found.anc.map(id => findEvent(day.id, id)?.ev),
      event
    ].filter(Boolean);

    chain.forEach((branch, index) => {
      const container = index === 0 ? day : chain[index - 1];
      const siblings = index === 0 ? day.events : container.children;
      if (!container.exclusive) return;

      (siblings || []).forEach(sibling => {
        if (sibling === branch) return;
        sibling.done = false;
        flattenEvents(sibling.children).forEach(({ e }) => { e.done = false; });
      });
    });
  }

  event.done = next;
  addLog('day',
    `「${day.title || '未命名日程'}」·「${event.title || '未命名事件'}」${next ? '已完成' : '取消完成'}`);
  return true;
}


export { clampIndex };
