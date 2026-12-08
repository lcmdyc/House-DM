// js/moduleDrag.js — 导图拖拽：组排序、换板块及事件树移动
import { D, MOD_SECTIONS } from '../base/data.js';
import { uiState, save, toast, withDayIndexFix } from '../core.js';
import {
  modUnfold, modFindEv, renderModule
} from './items.js';

let drag = null; // { kind, did, eid, el }

const MARKS = [
  'drop-before', 'drop-after', 'drop-into',
  'drop-tab', 'mm-dragging'
];

const dayById = id => D.days.find(day => String(day.id) === String(id));
const sameId = (a, b) => String(a) === String(b);
const validSection = section =>
  MOD_SECTIONS.some(([key]) => key === section);

function clearMarks() {
  document.querySelectorAll(
    MARKS.map(name => `.${name}`).join(',')
  ).forEach(element => element.classList.remove(...MARKS));
}

function finishDrag() {
  clearMarks();
  drag = null;
}

// 使用迭代遍历，避免递归深度过大；兼顾异常循环数据。
function contains(root, id) {
  const stack = [...(root.children || [])];
  const visited = new Set();

  while (stack.length) {
    const event = stack.pop();
    if (!event || visited.has(event)) continue;
    visited.add(event);
    if (sameId(event.id, id)) return true;
    stack.push(...(event.children || []));
  }
  return false;
}

function findGroupNode(did) {
  // 存档 ID 不直接拼进 CSS 选择器。
  return Array.from(
    document.querySelectorAll(
      '#modBody .mm-group[data-did], #modBody .ed-group[data-did]'
    )
  ).find(element => sameId(element.dataset.did, did));
}

function persistMove() {
  try {
    save();
  } catch (error) {
    // 移动已发生；保留内存中的结果，不伪装成已成功保存。
    console.error('导图移动后的保存失败：', error);
    toast('移动已完成，但保存失败；请勿刷新，先导出备份');
  }
  renderModule();
}

// ── 条目组操作 ────────────────────────────────────────────

function moveGroupTo(did, targetDid, after) {
  const source = dayById(did);
  const target = dayById(targetDid);
  if (!source || !target || source === target) return false;

  const sourceIndex = D.days.indexOf(source);
  const targetIndex = D.days.indexOf(target);

  // 已经处于所需位置时，不触发重复保存。
  if ((!after && sourceIndex === targetIndex - 1) ||
      (after && sourceIndex === targetIndex + 1)) {
    return false;
  }

  withDayIndexFix(() => {
    D.days.splice(sourceIndex, 1);
    const insertion = D.days.indexOf(target) + (after ? 1 : 0);
    D.days.splice(insertion, 0, source);
  });

  persistMove();
  return true;
}

function moveGroupToSection(did, section) {
  const day = dayById(did);
  if (!day || !validSection(section) || day.section === section) {
    return false;
  }

  day.section = section;
  persistMove();

  const label = MOD_SECTIONS.find(([key]) => key === section)?.[1];
  toast(`已移动到「${label || section}」`);
  return true;
}

// ── 事件移动预检 ──────────────────────────────────────────

/**
 * 在修改源列表之前定位全部对象。
 * targetEid 为空：追加到条目组；
 * into：追加为目标事件的子事件；
 * before / after：插入目标事件所在列表。
 */
function prepareEventMove(fromDid, eid, toDid, targetEid, mode) {
  if (!['before', 'after', 'into'].includes(mode)) return null;

  const sourceDay = dayById(fromDid);
  const targetDay = dayById(toDid);
  if (!sourceDay || !targetDay) return null;

  const source = modFindEv(sourceDay.id, eid);
  if (!source || !Array.isArray(source.list)) return null;

  const sourceIndex = source.list.indexOf(source.ev);
  if (sourceIndex < 0) return null;

  if (!targetEid) {
    if (!Array.isArray(targetDay.events)) return null;
    return {
      source, sourceIndex, targetDay,
      destination: targetDay.events, target: null, mode
    };
  }

  const target = modFindEv(targetDay.id, targetEid);
  if (!target || source.ev === target.ev ||
      sameId(source.ev.id, target.ev.id)) {
    return null;
  }

  if (contains(source.ev, target.ev.id)) return null;

  if (mode === 'into') {
    if (target.ev.children != null &&
        !Array.isArray(target.ev.children)) {
      return null;
    }
    return {
      source, sourceIndex, targetDay, target,
      destination: target.ev.children ?? null, mode
    };
  }

  if (!Array.isArray(target.list) ||
      target.list.indexOf(target.ev) < 0) {
    return null;
  }

  return {
    source, sourceIndex, targetDay, target,
    destination: target.list, mode
  };
}

function moveEventTo(fromDid, eid, toDid, targetEid, mode) {
  const plan = prepareEventMove(
    fromDid, eid, toDid, targetEid, mode
  );

  if (!plan) {
    toast('移动已取消：目标无效，或目标属于事件自身及其后代');
    return false;
  }

  const { source, sourceIndex, targetDay, target } = plan;
  let destination = plan.destination;

  if (destination === source.list) {
    const targetIndex = target
      ? destination.indexOf(target.ev)
      : destination.length;

    if (!target && sourceIndex === destination.length - 1) {
      return false;
    }
    if (target &&
        ((mode === 'before' && sourceIndex === targetIndex - 1) ||
         (mode === 'after' && sourceIndex === targetIndex + 1))) {
      return false;
    }
  }

  // 目标完全验证后，才允许创建缺少的 children 字段。
  const createdChildren = !!target &&
    mode === 'into' && destination === null;

  if (createdChildren) {
    destination = [];
    target.ev.children = destination;
  }

  source.list.splice(sourceIndex, 1);

  try {
    // 同级移动时，删除源节点会改变目标下标，必须重新计算。
    const insertion = target && mode !== 'into'
      ? destination.indexOf(target.ev) + (mode === 'after' ? 1 : 0)
      : destination.length;

    if (target && mode !== 'into' &&
        destination.indexOf(target.ev) < 0) {
      throw new Error('目标事件已不在目标列表中');
    }

    destination.splice(insertion, 0, source.ev);
  } catch (error) {
    // 插入失败恢复源位置，不让事件脱离存档树。
    source.list.splice(sourceIndex, 0, source.ev);
    if (createdChildren) delete target.ev.children;
    console.error('事件移动失败，已恢复源位置：', error);
    toast('移动失败，事件已恢复原位置');
    return false;
  }

  modUnfold(targetDay.id);
  if (target && mode === 'into') modUnfold(target.ev.id);
  target?.anc?.forEach(id => modUnfold(id));

  persistMove();
  return true;
}

// ── 条目（若／则）排序 ────────────────────────────────────
function entryPlan(src, dst) {
  const from = modFindEv(src.did, src.eid)?.ev;
  const to = modFindEv(dst.did, dst.eid)?.ev;
  if (!from || !to || !Array.isArray(from.entries) || !Array.isArray(to.entries)) {
    return null;
  }
  const si = from.entries.findIndex(e => sameId(e.id, src.nid));
  const ti = to.entries.findIndex(e => sameId(e.id, dst.nid));
  if (si < 0 || ti < 0 || (from === to && si === ti)) return null;
  return { from, to, si };
}

function moveEntryTo(src, dst, after) {
  const plan = entryPlan(src, dst);
  if (!plan) return false;
  const { from, to, si } = plan;

  const ti = to.entries.findIndex(e => sameId(e.id, dst.nid));
  // 已在目标位置，不重复保存
  if (from === to && ((after && si === ti + 1) || (!after && si === ti - 1))) {
    return false;
  }

  const [moved] = from.entries.splice(si, 1);
  const at = to.entries.findIndex(e => sameId(e.id, dst.nid)) + (after ? 1 : 0);
  to.entries.splice(at, 0, moved);
  persistMove();
  return true;
}

// ── 拖放目标计算 ──────────────────────────────────────────

function getDropTarget(event) {
  if (!drag || !uiState.edit || !drag.el.isConnected) return null;
  const from = event.target;

  const tab = from.closest?.('#modTabs .mod-tab[data-sec]');
  if (tab) {
    const day = dayById(drag.did);
    if (drag.kind !== 'group' || !day ||
        !validSection(tab.dataset.sec) ||
        day.section === tab.dataset.sec) {
      return null;
    }
    return {
      type: 'tab', sec: tab.dataset.sec,
      element: tab, mark: 'drop-tab'
    };
  }

  // 条目只能与条目互相排序
  if (drag.kind === 'entry') {
    const node = from.closest?.('#modBody [data-drag="entry"]');
    if (!node || node === drag.el) return null;
    const dst = {
      did: node.dataset.did, eid: node.dataset.eid, nid: node.dataset.nid
    };
    if (!entryPlan(drag, dst)) return null;
    const rect = node.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    return {
      type: 'entry', dst, after,
      element: node, mark: after ? 'drop-after' : 'drop-before'
    };
  }

  // 条目组 / 事件：只识别事件和条目组节点
  const node = from.closest?.(
    '#modBody [data-drag="event"], #modBody [data-drag="group"]'
  );
  if (!node || node === drag.el) return null;

  if (drag.kind === 'group') {
    const group = node.dataset.drag === 'group'
      ? node
      : findGroupNode(node.dataset.did);

    if (!group || sameId(group.dataset.did, drag.did) ||
        !dayById(group.dataset.did)) return null;

    const rect = group.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;

    return {
      type: 'group-pos', targetDid: group.dataset.did, after,
      element: group, mark: after ? 'drop-after' : 'drop-before'
    };
  }

  if (drag.kind !== 'event') return null;

  let targetEid = null;
  let mode = 'into';

  if (node.dataset.drag === 'event') {
    targetEid = node.dataset.eid;
    const rect = node.getBoundingClientRect();
    if (!rect.height) return null;
    // 卡片很高时（编辑视图），上下边缘只取固定宽度，其余视为「成为子事件」
    const edge = Math.min(rect.height * 0.25, 24);
    const y = event.clientY - rect.top;
    mode = y < edge ? 'before' : y > rect.height - edge ? 'after' : 'into';
  }

  if (!prepareEventMove(
    drag.did, drag.eid, node.dataset.did, targetEid, mode
  )) return null;

  return {
    type: 'event',
    toDid: node.dataset.did, targetEid, mode,
    element: node, mark: `drop-${mode}`
  };
}

// ── 事件委托 ──────────────────────────────────────────────

document.addEventListener('dragstart', event => {
  // 编辑视图：只有 ⠿ 手柄能发起拖拽；导图：节点本身可拖
  const handle = event.target.closest?.('#modBody [data-drag-handle]');
  const element = handle
    ? handle.closest('[data-drag]')
    : event.target.closest?.('#modBody [data-drag]');
  if (!element) return;
  // 文本框里选中文字后拖动，不应触发排序
  if (!handle && element.getAttribute('draggable') !== 'true') return;

  finishDrag();

  const kind = element.dataset.drag;
  if (!uiState.edit || !event.dataTransfer ||
      !['group', 'event', 'entry'].includes(kind)) {
    event.preventDefault();
    return;
  }

  const day = dayById(element.dataset.did);
  const eid = element.dataset.eid || null;
  const nid = element.dataset.nid || null;
  const owner = day && eid ? modFindEv(day.id, eid) : null;
  const bad = !day ||
    (kind !== 'group' && !owner) ||
    (kind === 'entry' &&
      !(owner.ev.entries || []).some(entry => sameId(entry.id, nid)));
  if (bad) {
    event.preventDefault();
    return;
  }

  event.stopPropagation();

  const current = { kind, did: day.id, eid, nid, el: element };
  drag = current;

  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(
    'application/x-house-dm-module',
    JSON.stringify({ kind, did: current.did, eid, nid })
  );
  event.dataTransfer.setData('text/plain', String(nid || eid || day.id));
  // 拖动预览用整张卡片，而不是小小的手柄
  if (handle) {
    try { event.dataTransfer.setDragImage(element, 24, 16); } catch (e) { /* 忽略 */ }
  }

  // 延后添加样式，避免影响浏览器生成拖拽预览。
  setTimeout(() => {
    if (drag === current && element.isConnected) {
      element.classList.add('mm-dragging');
    }
  }, 0);
});

document.addEventListener('dragover', event => {
  if (!drag) return;

  clearMarks();
  if (drag.el.isConnected) drag.el.classList.add('mm-dragging');

  const target = getDropTarget(event);
  if (!target) return;

  event.preventDefault();
  event.stopPropagation();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  target.element.classList.add(target.mark);
});

document.addEventListener('dragleave', event => {
  if (!drag) return;

  const element = event.target.closest?.(
    '#modBody [data-drag], #modTabs .mod-tab[data-sec]'
  );
  if (!element || (event.relatedTarget &&
      element.contains(event.relatedTarget))) return;

  element.classList.remove(
    'drop-before', 'drop-after', 'drop-into', 'drop-tab'
  );
});

document.addEventListener('drop', event => {
  if (!drag) return;

  // 不沿用上一次 dragover 的目标，按实际落点重新检查。
  const source = drag;
  const target = getDropTarget(event);
  event.preventDefault();
  event.stopPropagation();
  finishDrag();

  if (!target || !uiState.edit) return;

  if (source.kind === 'group') {
    if (target.type === 'tab') {
      moveGroupToSection(source.did, target.sec);
    } else if (target.type === 'group-pos') {
      moveGroupTo(source.did, target.targetDid, target.after);
    }
  } else if (source.kind === 'entry') {
    if (target.type === 'entry') moveEntryTo(source, target.dst, target.after);
  } else if (target.type === 'event') {
    moveEventTo(
      source.did, source.eid,
      target.toDid, target.targetEid, target.mode
    );
  }
});

document.addEventListener('dragend', finishDrag);
window.addEventListener('blur', finishDrag);
window.addEventListener('pagehide', finishDrag);
window.addEventListener('trpg-data-loaded', finishDrag);

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') finishDrag();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') finishDrag();
});

// HOUSE_DM_MODE_SYNC_V1
window.addEventListener('trpg-mode-changed', finishDrag);
