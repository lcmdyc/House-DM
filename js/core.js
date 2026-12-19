import { uiState } from './base/state.js';
export { uiState } from './base/state.js';
import { toast, copyText, showDialog } from './base/utils.js';
export { toast, copyText } from './base/utils.js';
import { configureTimeline, clampIndex, dayById, withDayIndexFix, flattenEvents, findEvent, findEventAnywhere, lostEventIds, eventStats, setEventDone } from './base/state.js';
export { dayById, withDayIndexFix, flattenEvents, findEvent, findEventAnywhere, lostEventIds, eventStats, setEventDone } from './base/state.js';

// js/core.js — UI 状态、公共保存、事件树、引用重映射与通用业务
// HOUSE_DM_REPLAY_BASELINE_V2
import { ensureReplayBaseline } from './replay/model.js';
import {
  D, KEY, saveData, migrate, uid, esc,
  pcolor, pname, characterName, playerDisplayName, dayLabel
} from './base/data.js';

const byId = id => document.getElementById(id);
const sameId = (a, b) => String(a) === String(b);
const own = (object, key) =>
  Object.prototype.hasOwnProperty.call(object, key);

// ── 保存与提示 ────────────────────────────────────────────

export function save() {
  try {
    saveData(D);
  } catch (error) {
    console.error('保存失败：', error);
    toast('保存失败，请勿刷新；请先导出备份');
    throw error;
  }
  window.dispatchEvent(new CustomEvent('trpg-ui-update'));
  return D;
}

/**
 * 防抖保存：调用函数安排保存；flush 立即保存；cancel 放弃待执行任务。
 * 定时保存失败不会覆盖原存档，并保留 pending，允许之后重试。
 */
// HOUSE_DM_MODE_SYNC_V1
// 所有 createLazySave 实例共享切换时的任务清理入口。
const modeLazySaves = new Set();
let modeSwitching = false;

function captureModeScroll() {
  const selectors = [
    '#side', '#entitySide',
    '#bgNav', '#bgMain .detail-col',
    '#npcLibList', '#npcLibDetail .detail-col',
    '#modBody', '#modReader .rd-body',
    '#dayNav', '#dayMain', '#poolList',
    '#relLeftList', '#relList'
  ];
  return selectors.map(selector => ({
    selector,
    positions: Array.from(document.querySelectorAll(selector), element => ({
      x: element.scrollLeft,
      y: element.scrollTop
    }))
  }));
}

function restoreModeScroll(snapshot) {
  for (const { selector, positions } of snapshot) {
    document.querySelectorAll(selector).forEach((element, index) => {
      const position = positions[index];
      if (!position) return;
      element.scrollLeft = position.x;
      element.scrollTop = position.y;
    });
  }
}

export function createLazySave(delay = 500) {
  let timer = null;
  let pending = false;
  let flushing = false;
  const wait = Number.isFinite(Number(delay))
    ? Math.max(0, Number(delay))
    : 500;

  function flush() {
    clearTimeout(timer);
    timer = null;
    if (!pending || flushing) return false;

    // 必须先清除 pending；保存事件可能再次触发 flush。
    pending = false;
    flushing = true;
    try {
      save();
      return true;
    } catch (error) {
      pending = true;
      return false;
    } finally {
      flushing = false;
    }
  }

  function schedule() {
    pending = true;
    clearTimeout(timer);
    timer = setTimeout(flush, wait);
  }

  schedule.flush = flush;
  schedule.cancel = () => {
    clearTimeout(timer);
    timer = null;
    pending = false;
  };

  modeLazySaves.add(schedule);
  return schedule;
}

function safeColor(value, fallback = '#888888') {
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(value))
    ? String(value)
    : fallback;
}

// ── 复制与文本呈现 ────────────────────────────────────────

/**
 * 输入按旧接口约定为已经 esc() 的文本。
 * {{玩家名 / 角色名 / HO / 显示名}} 替换为带颜色的显示名。
 */
export function parseText(value) {
  if (!value) return '';

  return String(value).replace(/\{\{(.*?)\}\}/g, (match, token) => {
    const target = token.trim().toLowerCase();
    if (!target) return match;

    const index = D.players.findIndex((_, i) => {
      const names = [
        pname(i), characterName(i), D.bg[i]?.ho, playerDisplayName(i)
      ];
      return names.some(name => {
        const resolved = String(name ?? '').trim();
        return resolved &&
          esc(resolved).toLowerCase() === target;
      });
    });

    return index < 0 ? match :
      `<b style="color:${safeColor(pcolor(index))}">${esc(playerDisplayName(index))}</b>`;
  });
}

export const copyHtml = (value, fallback = '暂无') =>
  `<div class="u-copy-text"
    onclick="copyText(this.innerText).then(ok=>toast(ok?'📋 已复制':'复制失败'))">
    ${value ? parseText(esc(value)) : `<span class="hint">${esc(fallback)}</span>`}
  </div>`;

export const copyListHtml = (list, fallback = '暂无') =>
  Array.isArray(list) && list.length
    ? list.map(value => copyHtml(value, '（空）')).join('')
    : `<div class="hint" style="font-size:12px">${esc(fallback)}</div>`;

export function chipHtml(index) {
  const character = characterName(index);
  const ho = String(D.bg[index]?.ho || '').trim();
  const player = pname(index);
  // HOUSE_DM_CHIP_V1：有自定义棋子字就用它，否则取玩家标签首字
  const custom = String(D.bg[index]?.chip ?? '').trim();
  const text = custom ? [...custom][0] : [...player.trim()][0] || '?';

  const title = character ? playerDisplayName(index) :
    ho ? `${ho} (${player})` : player;

  return `<i class="chip" style="background:${safeColor(pcolor(index))}"
    title="${esc(title)}">${esc(text)}</i>`;
}

// ── 物资公共操作 ──────────────────────────────────────────

export const newItem = () => ({
  id: uid(), type: 'item', name: '', desc: '', cond: '',
  owners: [], consumed: false
});

export function findItem(id) {
  const pooled = D.pool.find(item => sameId(item.id, id));
  if (pooled) return { item: pooled, list: D.pool, rid: '' };

  for (const room of D.rooms) {
    const item = room.items.find(value => sameId(value.id, id));
    if (item) return { item, list: room.items, rid: room.id };
  }
  return null;
}

export const getItem = id => findItem(id)?.item;

export function getAllItems() {
  return [...D.pool, ...D.rooms.flatMap(room => room.items)];
}

export function roomSel(current) {
  return '<option value="">📍 未定位</option>' +
    D.rooms.map(room => `
      <option value="${esc(room.id)}"
        ${sameId(room.id, current) ? 'selected' : ''}>
        ${esc(room.name || '未命名')} (${esc(room.x)},${esc(room.y)})
      </option>`).join('');
}

export function toggleItemOwner(itemId, ownerId) {
  const found = findItem(itemId);
  if (ownerId === '' || ownerId == null) return false;
  const index = Number(ownerId);
  if (!found || !Number.isInteger(index) ||
      index < 0 || index >= D.players.length) return false;

  const owners = found.item.owners || [];
  const had = owners.some(value => Number(value) === index);

  found.item.owners = had
    ? owners.filter(value => Number(value) !== index)
    : [...owners, index].sort((a, b) => a - b);

  addLog('item',
    `${pname(index)} ${had ? '失去' : '获得'}「${found.item.name || '未命名'}」`,
    pcolor(index));
  save();
  return true;
}

// ── 玩家索引引用重映射 ────────────────────────────────────

/**
 * mapping 为旧玩家索引 -> 新玩家索引。
 * 缺少的旧索引表示该玩家已删除。
 * 调用方应先修改 D.players 与 D.bg。
 */
export function remapPlayerReferences(mapping) {
  if (!(mapping instanceof Map)) {
    throw new TypeError('玩家索引映射必须是 Map');
  }

  function mapped(value) {
    if (value == null || value === '' || typeof value === 'boolean') {
      return null;
    }
    const oldIndex = Number(value);
    if (!Number.isInteger(oldIndex) || !mapping.has(oldIndex)) return null;
    const next = mapping.get(oldIndex);
    return Number.isInteger(next) && next >= 0 && next < D.players.length
      ? next : null;
  }

  getAllItems().forEach(item => {
    item.owners = [...new Set(
      (item.owners || []).map(mapped).filter(value => value !== null)
    )].sort((a, b) => a - b);
  });

  D.relations = D.relations.filter(relation => {
    for (const side of ['from', 'to']) {
      if (relation[`${side}Type`] !== 'player') continue;
      const next = mapped(relation[`${side}Id`]);
      if (next === null) return false;
    }
    return true;
  });

  D.relations.forEach(relation => {
    for (const side of ['from', 'to']) {
      if (relation[`${side}Type`] === 'player') {
        relation[`${side}Id`] = mapped(relation[`${side}Id`]);
      }
    }
  });

  function remapNodes(source = {}) {
    const result = {};
    Object.entries(source).forEach(([key, value]) => {
      const match = /^p_(\d+)$/.exec(key);
      if (!match) {
        Object.defineProperty(result, key, {
          value, enumerable: true, writable: true, configurable: true
        });
        return;
      }
      const next = mapped(match[1]);
      if (next !== null) result[`p_${next}`] = value;
    });
    return result;
  }

  D.ui.relPositions = remapNodes(D.ui.relPositions);
  D.ui.relHidden = remapNodes(D.ui.relHidden);

  const nextSelected = mapped(uiState.bgSel);
  uiState.bgSel = nextSelected ?? Math.min(
    Math.max(0, Number(uiState.bgSel) || 0),
    Math.max(0, D.players.length - 1)
  );

  uiState.dragType = null;
  uiState.dragSourceId = null;
}

// ── 日志 ──────────────────────────────────────────────────

const LOG_TYPES = [
  ['all', '全部'], ['item', '📦 物品'], ['attr', '📊 属性'],
  ['move', '🚶 移动'], ['day', '🚩 日程'], ['state', '🧩 状态']
];

const logTime = timestamp =>
  new Date(timestamp).toLocaleTimeString('zh-CN', {
    hour: '2-digit', minute: '2-digit', hour12: false
  });

const logFiltered = () =>
  D.log.filter(entry => uiState.logF === 'all' || entry.type === uiState.logF);

export function addLog(type, text, color = '', replayActor = null) {
  D.log.push({
    id: uid(), ts: Date.now(), day: D.curDay + 1,
    type, text: String(text), color,
    ...(replayActor ? { replayActor } : {})
  });
  // 回放记录器在 saveData 中推进基准后统一截断日志。
  if (byId('logDlg')?.open) renderLog();
}

// HOUSE_DM_ATTR_LOG_MERGE_V1
// 对象引用只用于本地身份判断，不写入存档。
let attrLogRun = null;

export function breakAttrLogMerge() {
  attrLogRun = null;
}

function attrChangeText(owner, name, before, after) {
  // 只处理显示上的浮点尾差，不改变实际属性值。
  const delta = Number((after - before).toPrecision(15));
  const signed = delta > 0 ? `+${delta}` : String(delta);
  return `${owner} · ${name} ${signed}（${before} → ${after}）`;
}

/**
 * 仅合并全量日志末尾的同对象、同属性、同方向连续变化。
 * 调用方负责属性输入框同步和保存。
 */
export function addAttrLog({
  kind, entityId, attrId,
  subject, attribute,
  owner, name, color = '',
  before, after
}) {
  if (!Number.isFinite(before) || !Number.isFinite(after) ||
      before === after) return;

  const label = String(name || '未命名属性');
  const ownerLabel = String(owner);
  const dayId = String(D.days[D.curDay]?.id ?? '');
  const direction = Math.sign(after - before);
  const last = D.log[D.log.length - 1];
  const run = attrLogRun;

  const canMerge =
    run &&
    last === run.entry &&
    last?.type === 'attr' &&
    last.day === D.curDay + 1 &&
    run.dayId === dayId &&
    run.subject === subject &&
    run.attribute === attribute &&
    run.kind === kind &&
    run.entityId === String(entityId) &&
    run.attrId === String(attrId) &&
    run.owner === ownerLabel &&
    run.name === label &&
    run.color === color &&
    run.direction === direction &&
    run.after === before;

  if (canMerge) {
    run.after = after;
    last.text = attrChangeText(ownerLabel, label, run.before, after);
    last.attrChange.after = after;
    last.attrChange.delta =
      Number((after - run.before).toPrecision(15));
    last.lastTs = Date.now();
    if (byId('logDlg')?.open) renderLog();
    return;
  }

  addLog(
    'attr',
    attrChangeText(ownerLabel, label, before, after),
    color
  );

  const entry = D.log[D.log.length - 1];
  entry.attrChange = {
    kind,
    entityId: String(entityId),
    attrId: String(attrId),
    dayId,
    before,
    after,
    delta: Number((after - before).toPrecision(15))
  };

  attrLogRun = {
    entry, subject, attribute,
    kind,
    entityId: String(entityId),
    attrId: String(attrId),
    dayId,
    owner: ownerLabel,
    name: label,
    color,
    direction,
    before,
    after
  };
}

export function openLog() {
  renderLog();
  showDialog('logDlg');
}

export function renderLog() {
  const tabs = byId('logTabs');
  if (tabs) tabs.innerHTML = LOG_TYPES.map(([key, label]) =>
    `<button type="button" class="${uiState.logF === key ? 'on' : ''}"
      data-filter="${key}">${label}</button>`
  ).join('');

  const list = byId('logList');
  if (!list) return;
  const entries = logFiltered().slice().reverse();

  list.innerHTML = entries.length ? entries.map(entry => `
    <div class="lg ${esc(entry.type)}" data-log-id="${esc(entry.id)}"
      tabindex="0" role="option" aria-selected="false">
      <span class="ld">Day ${esc(entry.day)}</span>
      <span class="lt">${esc(logTime(entry.ts))}</span>
      <span class="lx">
        ${entry.color ? `<i class="cdot"
          style="background:${safeColor(entry.color)}"></i>` : ''}
        ${parseText(esc(entry.text))}
      </span>
    </div>`).join('') : '<p class="hint">暂无记录。</p>';
}

export function copyLog() {
  const text = logFiltered().map(entry =>
    `[${dayLabel(entry.day - 1)} ${logTime(entry.ts)}] ${entry.text}`
  ).join('\n');
  if (!text) return toast('没有可复制的记录');
  copyText(text).then(ok =>
    ok ? toast('📋 已复制日志') : prompt('请手动复制：', text)
  );
}

export function clearLog() {
  if (!confirm('清空全部日志？')) return;
  D.log = [];
  delete D.replayHistory;
  breakAttrLogMerge();
  save();
  renderLog();
}

// ── 页签与模式 ────────────────────────────────────────────

export function switchTab(tab) {
  const pages = {
    workbench: ['pageWorkbench', 'tabWorkbench'],
    module: ['pageModule', 'tabModule'],
    library: ['pageLibrary', 'tabLibrary'],
    // HOUSE_DM_REPLAY_STUDIO_V3
    replay: ['pageReplay', 'tabReplay'],
    // HOUSE_DM_HANDBOOK_PAGE_V1
    handbook: ['pageHandbook', 'tabHandbook']
  };
  if (!own(pages, tab)) return;

  Object.entries(pages).forEach(([key, [pageId, tabId]]) => {
    const page = byId(pageId);
    if (page) page.style.display = key === tab ? 'flex' : 'none';
    byId(tabId)?.classList.toggle('on', key === tab);
  });

  if (tab === 'library') {
    const active = document.querySelector('#libToolbar .lib-tab.on');
    switchLibTab(active ? active.id.replace('libTab', '').toLowerCase() : 'bg');
  }

  window.dispatchEvent(new CustomEvent('trpg-tab-changed', {
    detail: { tab }
  }));

  if (tab === 'module') {
    window.dispatchEvent(new CustomEvent('trpg-module-tab-shown'));
  }
}

export function switchLibTab(sub) {
  const names = { bg: 'Bg', npc: 'Npc', relation: 'Relation' };
  if (!own(names, sub)) return;

  Object.entries(names).forEach(([key, name]) => {
    const page = byId(`libPage${name}`);
    if (page) page.style.display = key === sub ? 'flex' : 'none';
    byId(`libTab${name}`)?.classList.toggle('on', key === sub);
  });

  window.dispatchEvent(new CustomEvent('trpg-lib-tab-changed', {
    detail: { sub }
  }));
}

function updateModeButton() {
  const button = byId('modeBtn');
  if (button) {
    button.textContent = uiState.edit ? '✏️ 编辑模式' : '👁️ 带团模式';
    button.classList.toggle('on', uiState.edit);
  }
  document.body.classList.toggle('edit', uiState.edit);
}

export function toggleMode() {
  if (modeSwitching) return false;
  modeSwitching = true;
  const scroll = captureModeScroll();

  try {
    // 先在旧模式下失焦，让原生 change 处理当前输入。
    // 不对全部输入框伪造 change，避免触发无关操作。
    const focused = document.activeElement;
    if (focused?.matches?.(
      'input, textarea, select, [contenteditable="true"]'
    )) {
      focused.blur();
    }

    // 各业务 input 已更新 D。
    // 直接保存一次，不先发普通 UI 刷新来拆掉旧面板。
    try {
      saveData(D);
    } catch (error) {
      console.error('[mode] 切换前保存失败：', error);
      toast('保存失败，已取消模式切换；请先导出备份');
      return false;
    }

    // 保存成功后才能清除待执行任务。
    // 避免旧防抖任务在切换后又重绘一次面板。
    for (const lazySave of modeLazySaves) lazySave.cancel();

    const previousEdit = uiState.edit;
    uiState.edit = !previousEdit;
    updateModeButton();
    breakAttrLogMerge();

    // 普通更新维持地图、图钉、快捷栏等现有联动。
    window.dispatchEvent(new CustomEvent('trpg-ui-update'));

    // 模式更新明确绕过“保护编辑焦点”的普通刷新限制。
    window.dispatchEvent(new CustomEvent('trpg-mode-changed', {
      detail: {
        edit: uiState.edit,
        previousEdit
      }
    }));

    restoreModeScroll(scroll);
    return true;
  } finally {
    modeSwitching = false;
  }
}

// ── 导入、导出与重置 ──────────────────────────────────────

const isValidBackup = value =>
  !!value && typeof value === 'object' && !Array.isArray(value) &&
  Array.isArray(value.rooms) && Array.isArray(value.players);

function validatedBackup(value) {
  if (!isValidBackup(value)) {
    throw new Error('不是有效的备份文件（缺少 rooms / players 数组）');
  }
  return migrate(value);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// HOUSE_DM_AUTHOR_V1
export function moduleFileBase() {
  const clean = value => String(value ?? '').trim().replace(/[\\/:*?"<>|]/g, '_');
  const title = clean(D.title) || '未命名模组';
  const author = clean(D.author);
  return author ? `${title}by${author}` : title;
}

// HOUSE_DM_BACKUP_MODE_V1
// 导出入口可被 ui/backup.js 接管；未接管时保持原来的下载行为。
let exportHandler = null;
export function setExportHandler(handler) {
  exportHandler = typeof handler === 'function' ? handler : null;
}

export function exportData() {
  if (exportHandler) return exportHandler();
  return exportDownload();
}

export function exportDownload() {
  const name = (D.title || '未命名模组').replace(/[\\/:*?"<>|]/g, '_');
  const now = new Date();
  const pad = value => String(value).padStart(2, '0');
  const time = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;

  downloadBlob(
    new Blob([JSON.stringify(D, null, 2)], { type: 'application/json' }),
    `${moduleFileBase()}.json`
  );
  toast('✅ 备份已导出');
}

export async function importData(event) {
  const input = event?.target;
  const file = input?.files?.[0];
  if (!file) return;
  if (input) input.value = '';

  try {
    const parsed = validatedBackup(JSON.parse(await file.text()));
    saveData(parsed);
    // 保留旧版刷新流程，使各模块的局部状态一并重建。
    location.reload();
  } catch (error) {
    console.error('导入失败：', error);
    alert(`导入失败：${error.message}`);
  }
}

export function resetData() {
  if (!confirm('⚠️ 确定要重置所有数据吗？此操作不可恢复！')) return;
  try {
    localStorage.removeItem(KEY);
    location.reload();
  } catch (error) {
    alert(`重置失败：${error.message}`);
  }
}

// ── 模组库 ────────────────────────────────────────────────
// HOUSE_DM_LIBRARY_V2
// 基于当前 core.js 所在位置确定项目根目录。
// 不受页面 URL 是否有尾斜杠、部署子目录或 base 标签影响。
const libraryBaseUrl = new URL('../', import.meta.url);
const libraryIndexUrl = new URL('modules/index.json', libraryBaseUrl);
const LIBRARY_TIMEOUT = 15000;

let libraryRequest = 0;
let libraryController = null;
let loadingModule = false;

function moduleUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('模组文件地址为空');
  }
  const url = new URL(value.trim(), libraryBaseUrl);
  if (!['http:', 'https:'].includes(url.protocol) ||
      url.origin !== location.origin) {
    throw new Error('只允许载入本站 HTTP/HTTPS 模组文件');
  }
  return url.href;
}

async function readLibraryJson(url, controller = new AbortController()) {
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, LIBRARY_TIMEOUT);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: 'no-store'
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
    }

    const source = (await response.text()).replace(/^\uFEFF/, '');
    try {
      return JSON.parse(source);
    } catch (error) {
      throw new Error(
        '响应不是有效 JSON；请检查文件内容，以及服务器是否返回了 HTML 页面'
      );
    }
  } catch (error) {
    if (timedOut) {
      throw new Error(`请求超过 ${LIBRARY_TIMEOUT / 1000} 秒，请检查服务器`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function libraryErrorMessage(error) {
  if (error?.name === 'AbortError') return '请求已取消';
  if (error instanceof TypeError) {
    return '无法连接或读取服务器，请检查本地 HTTP 服务是否运行';
  }
  return String(error?.message || error || '未知错误');
}

function checkedLibraryIndex(value) {
  if (!Array.isArray(value)) {
    throw new Error('模组索引必须是 JSON 数组');
  }
  value.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`索引第 ${index + 1} 条必须是对象`);
    }
    if (typeof entry.name !== 'string' || !entry.name.trim()) {
      throw new Error(`索引第 ${index + 1} 条缺少模组名称`);
    }
    // 保留现有 "modules/xxx.json" 地址约定。
    moduleUrl(entry.file);
  });
  return value;
}

export async function openModLib() {
  const dialog = byId('modLibDlg');
  const list = byId('modLibList');
  if (!dialog || !list) return;

  showDialog('modLibDlg');
  const request = ++libraryRequest;
  libraryController?.abort();
  const controller = new AbortController();
  libraryController = controller;

  const count = byId('modLibCount');
  if (count) count.textContent = '';
  list.innerHTML = '<p class="hint">🔄 正在加载模组列表...</p>';

  try {
    const modules = checkedLibraryIndex(
      await readLibraryJson(libraryIndexUrl.href, controller)
    );
    if (request !== libraryRequest) return;

    if (count) count.textContent = `共 ${modules.length} 个模组`;

    list.innerHTML = modules.map(module => `
      <div class="card" style="margin-bottom:12px">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <h3>${esc(module.name)}
            <span class="hint">v${esc(module.version || '1.0')}</span>
          </h3>
          <button type="button" class="primary"
            data-module-file="${esc(module.file)}">⬇️ 载入此模组</button>
        </div>
        <div class="hint">
          ✍️ ${esc(module.author || '未知')} |
          👥 ${esc(module.players || '未知')} |
          ⏳ ${esc(module.duration || '未知')}
        </div>
        <div>${esc(module.desc)}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${(Array.isArray(module.tags) ? module.tags : []).map(tag =>
            `<span class="tag static">${esc(tag)}</span>`
          ).join('')}
        </div>
      </div>`).join('') || '<p class="hint">暂无模组。</p>';
  } catch (error) {
    if (request !== libraryRequest) return;
    console.error('模组库加载失败：', libraryIndexUrl.href, error);
    if (count) count.textContent = '加载失败';
    list.innerHTML = `
      <div class="card">
        <h3>模组库加载失败</h3>
        <p>${esc(libraryErrorMessage(error))}</p>
        <p class="hint" style="overflow-wrap:anywhere">
          请求地址：${esc(libraryIndexUrl.href)}
        </p>
        <p class="hint">
          本地运行请保持静态服务器开启；不要通过 file:// 打开页面。
          此操作没有修改当前存档。
        </p>
        <button type="button" data-module-retry>↻ 重新加载列表</button>
      </div>`;
  } finally {
    if (libraryController === controller) libraryController = null;
  }
}

export async function loadModuleFromLib(file) {
  if (loadingModule) return;
  if (!confirm('⚠️ 载入新模组会覆盖当前数据，请先导出备份。确定继续？')) return;

  loadingModule = true;
  let url = '';
  try {
    url = moduleUrl(file);
    toast('🔄 正在下载模组数据...');
    const parsed = validatedBackup(await readLibraryJson(url));
    ensureReplayBaseline(parsed, true);
    saveData(parsed);
    location.reload();
  } catch (error) {
    console.error('模组载入失败：', url, error);
    alert(`载入失败：${libraryErrorMessage(error)}${url ? '\n请求地址：' + url : ''}`);
  } finally {
    loadingModule = false;
  }
}

document.addEventListener('click', event => {
  const retry = event.target.closest?.('#modLibList [data-module-retry]');
  if (!retry) return;
  event.preventDefault();
  openModLib();
});

// ── 初始化与绑定 ──────────────────────────────────────────

let coreInitialized = false;

export function initCore() {
  if (coreInitialized) return;
  coreInitialized = true;
  updateModeButton();

  const title = byId('modTitle');
  if (title) {
    title.value = D.title || '未命名模组';
    title.onchange = event => {
      D.title = event.target.value.trim() || '未命名模组';
      event.target.value = D.title;
      save();
      toast('✅ 模组名称已保存');
    };
  }

  const author = byId('modAuthor');
  if (author) {
    author.value = String(D.author ?? '');
    author.onchange = event => {
      D.author = event.target.value.trim();
      event.target.value = D.author;
      save();
      toast('✅ 作者已保存');
    };
  }

  byId('logTabs')?.addEventListener('click', event => {
    const button = event.target.closest?.('button[data-filter]');
    if (!button || !LOG_TYPES.some(([key]) => key === button.dataset.filter)) return;
    uiState.logF = button.dataset.filter;
    renderLog();
  });

  byId('modLibList')?.addEventListener('click', event => {
    const button = event.target.closest?.('[data-module-file]');
    if (button) loadModuleFromLib(button.dataset.moduleFile);
  });
}

window.addEventListener('trpg-data-loaded', () => {
  breakAttrLogMerge();
  D.curDay = clampIndex(D.curDay, D.days.length);
  uiState.dayView = clampIndex(uiState.dayView, D.days.length);
  uiState.bgSel = clampIndex(uiState.bgSel, D.players.length);

  // 联机载入后不能继续持有旧实体对象。
  const selectedRoom = D.rooms.find(room => sameId(room.id, uiState.sel));
  if (!selectedRoom) {
    uiState.sel = null;
    uiState.selEntity = null;
  } else if (uiState.selEntity) {
    uiState.selEntity = selectedRoom.entities.find(entity =>
      sameId(entity.id, uiState.selEntity.id)
    ) || null;
  }

  const title = byId('modTitle');
  if (title) title.value = D.title || '未命名模组';
  const authorBox = byId('modAuthor');
  if (authorBox) authorBox.value = String(D.author ?? '');
  if (byId('logDlg')?.open) renderLog();
});

Object.assign(window, {
  uiState, save, toast, copyText, parseText, copyHtml, copyListHtml,
  chipHtml, newItem, findItem, getItem, getAllItems, roomSel,
  toggleItemOwner, createLazySave, remapPlayerReferences,
  dayById, withDayIndexFix, flattenEvents,
  findEvent, findEventAnywhere, lostEventIds, eventStats, setEventDone,
  addLog, openLog, renderLog, copyLog, clearLog,
  switchTab, switchLibTab, toggleMode,
  exportData, importData, resetData,
  openModLib, loadModuleFromLib, initCore
});
// 纯业务模块不再反向导入 core.js。
configureTimeline({ toast, addLog });
