// js/pool.js — 物资总览、搜索、编辑与安全移动
import { D, esc, pname } from '../base/data.js';
import {
  uiState, save, toast, newItem, findItem, getItem, createLazySave
} from '../core.js';

const byId = id => document.getElementById(id);
const sameId = (a, b) => String(a) === String(b);
const lazySave = createLazySave(600);
const EDIT_FIELDS = ['name', 'desc', 'cond'];

uiState.poolQ ??= '';
uiState.poolT ??= '';

let initialized = false;

function editingRow() {
  const focused = document.activeElement;
  return !!byId('poolList')?.contains(focused) &&
    !!focused?.matches?.('input, textarea, select');
}

function flushEdits() {
  return lazySave.flush();
}

function roomOpts(current) {
  return '<option value="">📥 未分配</option>' +
    D.rooms.map(room => `
      <option value="${esc(room.id)}"
        ${sameId(room.id, current) ? 'selected' : ''}>
        ${esc(room.name || '未命名')} (${esc(room.x)},${esc(room.y)})
      </option>`).join('');
}

function statusText(item) {
  if (item.consumed) return '已消耗';
  return item.owners?.length
    ? '已给 ' + item.owners.map(index => pname(index)).join('、')
    : '';
}

function poolRow(item, roomId) {
  const clue = item.type === 'clue';
  const status = statusText(item);

  // 保留原总览弹窗的编辑行为，不在此次重构中改变模式权限。
  return `<div
    class="prow2 ${clue ? 'clue' : ''}${item.consumed ? ' consumed' : ''}"
    data-pool-item-id="${esc(item.id)}">
    <div class="l1">
      <button type="button" class="tag ${clue ? 'clue' : 'item'}"
        data-pool-action="type" title="切换道具／线索">
        ${clue ? '线索' : '道具'}
      </button>
      <input type="text" data-pool-field="name"
        value="${esc(item.name)}"
        placeholder="物资名称" aria-label="物资名称"
        style="min-width:0">
      ${status ? `<span class="hint">${esc(status)}</span>` : ''}
      <select data-pool-room aria-label="物资所在房间">
        ${roomOpts(roomId)}
      </select>
      <button type="button" class="danger"
        data-pool-action="delete" title="删除物资"
        aria-label="删除物资">🗑</button>
    </div>
    <div class="l2">
      <input type="text" data-pool-field="desc"
        value="${esc(item.desc)}"
        placeholder="描述" aria-label="物资描述"
        style="min-width:0">
      <input type="text" data-pool-field="cond"
        value="${esc(item.cond)}"
        placeholder="获取条件" aria-label="获取条件"
        style="min-width:0">
    </div>
  </div>`;
}

// ── 渲染与搜索 ────────────────────────────────────────────

export function renderPool(force = false) {
  const list = byId('poolList');
  if (!list) return;

  // 防抖保存或其他模块保存时，保护当前输入框与光标。
  if (force !== true && editingRow()) return;

  const query = String(uiState.poolQ || '').trim().toLowerCase();
  const type = uiState.poolT || '';
  const matches = item =>
    (!type || item.type === type) &&
    (!query || EDIT_FIELDS.some(field =>
      String(item[field] || '').toLowerCase().includes(query)
    ));

  const groups = [
    { rid: '', name: '📥 未分配', items: D.pool, unassigned: true },
    ...D.rooms.map(room => ({
      rid: room.id,
      name: '🚪 ' + (room.name || '未命名'),
      items: room.items,
      unassigned: false
    }))
  ];

  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  let matched = 0;

  const html = groups.map(group => {
    const shown = group.items.filter(matches);
    matched += shown.length;
    if (!shown.length && !group.unassigned) return '';

    return `<div class="sec${group.unassigned ? ' un' : ''}">
      <span>${esc(group.name)}（${group.items.length}）</span>
    </div>` + (shown.length
      ? shown.map(item => poolRow(item, group.rid)).join('')
      : '<p class="hint" style="margin:2px 0 6px">暂无</p>');
  }).join('');

  const scroll = list.scrollTop;
  list.innerHTML = html + (!total
    ? '<p class="hint">还没有任何物资。</p>'
    : !matched
      ? '<p class="hint">没有符合搜索或筛选条件的物资。</p>'
      : '');
  list.scrollTop = scroll;
}

export function openSummary() {
  initPoolSearch();
  flushEdits();

  const query = byId('poolQ');
  const type = byId('poolT');
  if (query) query.value = uiState.poolQ;
  if (type) type.value = uiState.poolT;

  renderPool(true);
  const dialog = byId('sumDlg');
  if (dialog && !dialog.open) dialog.showModal();
}

function commit() {
  // 内存包含所有编辑结果，本次直接保存，无需再执行旧定时器。
  lazySave.cancel();
  save();
  renderPool(true);
}

// ── 物资操作：保留旧导出接口 ──────────────────────────────

export function addPoolItem() {
  D.pool.push(newItem());

  uiState.poolQ = '';
  uiState.poolT = '';
  const query = byId('poolQ');
  const type = byId('poolT');
  if (query) query.value = '';
  if (type) type.value = '';

  commit();
  const list = byId('poolList');
  if (list) list.scrollTop = 0;
}

export function moveItem(id, to) {
  const source = findItem(id);
  if (!source) return false;

  // 空字符串表示未分配池；其他值必须对应真实房间。
  const destinationRoom = to === ''
    ? null
    : D.rooms.find(room => sameId(room.id, to));

  const destination = to === ''
    ? D.pool
    : destinationRoom?.items;

  if (!Array.isArray(destination)) {
    toast('移动已取消：目标房间不存在');
    renderPool(true);
    return false;
  }

  if (source.list === destination) return false;
  const index = source.list.indexOf(source.item);
  if (index < 0) return false;

  // 所有定位与验证完成后，才允许摘下源物资。
  source.list.splice(index, 1);
  try {
    destination.push(source.item);
  } catch (error) {
    source.list.splice(index, 0, source.item);
    console.error('物资移动失败，已恢复源位置：', error);
    toast('移动失败，物资已恢复原位置');
    renderPool(true);
    return false;
  }

  commit();
  return true;
}

export function poolUpd(id, field, input) {
  if (!EDIT_FIELDS.includes(field)) return false;
  const item = getItem(id);
  if (!item) return false;

  item[field] = String(input ?? '');
  lazySave();
  return true;
}

export function poolType(id) {
  const item = getItem(id);
  if (!item) return false;

  item.type = item.type === 'clue' ? 'item' : 'clue';
  commit();
  return true;
}

export function poolDel(id) {
  const found = findItem(id);
  if (!found) return false;
  if (!confirm(`确定删除「${found.item.name || '未命名物资'}」？`)) {
    return false;
  }

  const index = found.list.indexOf(found.item);
  if (index < 0) return false;
  found.list.splice(index, 1);
  commit();
  return true;
}

// ── 初始化与事件委托 ──────────────────────────────────────

export function initPoolSearch() {
  if (initialized) return;
  const dialog = byId('sumDlg');
  const list = byId('poolList');
  if (!dialog || !list) return;
  initialized = true;

  const query = byId('poolQ');
  const type = byId('poolT');

  // 当前 index.html 仍用 poolQ / poolT 全局变量。
  // 删除旧内联处理，改成唯一的一套 uiState 绑定。
  query?.removeAttribute('oninput');
  type?.removeAttribute('onchange');

  query?.addEventListener('input', event => {
    uiState.poolQ = event.target.value;
    renderPool(true);
  });

  type?.addEventListener('change', event => {
    uiState.poolT = event.target.value;
    renderPool(true);
  });

  list.addEventListener('input', event => {
    const target = event.target;
    if (!target.matches?.('[data-pool-field]')) return;
    const row = target.closest('[data-pool-item-id]');
    if (!row) return;
    poolUpd(row.dataset.poolItemId, target.dataset.poolField, target.value);
  });

  list.addEventListener('change', event => {
    const target = event.target;
    const row = target.closest?.('[data-pool-item-id]');
    if (!row) return;

    if (target.matches?.('[data-pool-room]')) {
      moveItem(row.dataset.poolItemId, target.value);
    } else if (target.matches?.('[data-pool-field]')) {
      // 同时兼容只触发 change 的自动填充或旧业务入口。
      poolUpd(row.dataset.poolItemId, target.dataset.poolField, target.value);
      flushEdits();
    }
  });

  list.addEventListener('click', event => {
    const button = event.target.closest?.('[data-pool-action]');
    if (!button) return;
    const row = button.closest('[data-pool-item-id]');
    if (!row) return;

    event.preventDefault();
    const id = row.dataset.poolItemId;
    if (button.dataset.poolAction === 'type') poolType(id);
    else if (button.dataset.poolAction === 'delete') poolDel(id);
  });

  list.addEventListener('focusout', event => {
    if (!event.target.matches?.('[data-pool-field], [data-pool-room]')) return;

    // 等鼠标松开后再重绘，避免提前重建 DOM 导致点击丢失。
    window.houseDmAfterRelease(() => {
      if (!dialog.open || editingRow()) return;
      flushEdits();
      renderPool();
    });
  });

  dialog.addEventListener('close', flushEdits);
}

// 初始化只由 app.js 或 openSummary() 调用；
// 不再自行注册 DOMContentLoaded。
window.addEventListener('trpg-ui-update', () => {
  if (byId('sumDlg')?.open) renderPool();
});

window.addEventListener('trpg-data-loaded', () => {
  lazySave.cancel();
  if (byId('sumDlg')?.open) renderPool(true);
});

window.addEventListener('pagehide', flushEdits);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushEdits();
});

Object.assign(window, {
  openSummary, renderPool, initPoolSearch,
  addPoolItem, moveItem, poolUpd, poolType, poolDel
});

// HOUSE_DM_MODE_SYNC_V1
window.addEventListener('trpg-mode-changed', () => {
  if (byId('sumDlg')?.open) renderPool(true);
});
