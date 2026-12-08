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
    document.querySelectorAll('#modBody .mm-group[data-did]')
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

// ── 拖放目标计算 ──────────────────────────────────────────

function getDropTarget(event) {
  if (!drag || !uiState.edit || !drag.el.isConnected) return null;

  const tab = event.target.closest?.('#modTabs .mod-tab[data-sec]');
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

  const node = event.target.closest?.('#modBody [data-drag]');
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
    const ratio = (event.clientY - rect.top) / rect.height;
    mode = ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'into';
  } else if (node.dataset.drag !== 'group') {
    return null;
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
  const element = event.target.closest?.('#modBody [data-drag]');
  if (!element) return;

  finishDrag();

  if (!uiState.edit || !event.dataTransfer ||
      !['group', 'event'].includes(element.dataset.drag)) {
    event.preventDefault();
    return;
  }

  const day = dayById(element.dataset.did);
  const eid = element.dataset.eid || null;
  if (!day || (element.dataset.drag === 'event' &&
      !modFindEv(day.id, eid))) {
    event.preventDefault();
    return;
  }

  event.stopPropagation();

  const current = {
    kind: element.dataset.drag,
    did: day.id,
    eid,
    el: element
  };
  drag = current;

  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(
    'application/x-house-dm-module',
    JSON.stringify({ kind: current.kind, did: current.did, eid })
  );
  event.dataTransfer.setData('text/plain', String(eid || day.id));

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
