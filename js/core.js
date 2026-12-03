// js/core.js — 全局 UI 状态、通用工具、日志系统 (ES6 Module)
import { D, saveData, uid, esc, pcolor, pname, dayLabel } from './data.js';

// ════════════════════════════════════════════════════════════
// 1. 全局 UI 状态
// ════════════════════════════════════════════════════════════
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
  modSec: 'intro'   // 「模组事项」页当前板块：intro | rules | truth | endings
};

export function save() {
  saveData(D);
  window.dispatchEvent(new CustomEvent('trpg-ui-update'));
}

// ════════════════════════════════════════════════════════════
// 2. 通用 DOM 工具
// ════════════════════════════════════════════════════════════
let toastTimer;
export function toast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) { console.warn('Clipboard API failed', err); }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (_) {}
  ta.remove();
  return ok;
}

// ════════════════════════════════════════════════════════════
// 3. 带团模式复制块（原在 players.js / npc.js 各自重复定义）
// 提取到此处统一导出，两处调用方直接 import 即可
// ════════════════════════════════════════════════════════════

/** 单段文本：带团模式下点击复制 */
export const copyHtml = (val, fallback = '暂无') =>
  `<div class="u-copy-text"
    onclick="copyText(this.innerText).then(ok=>toast(ok?'📋 已复制':'复制失败'))">
    ${val ? parseText(esc(val)) : `<span class="hint">${fallback}</span>`}
  </div>`;

/** 列表文本：每条独立一个可复制块 */
export const copyListHtml = (arr, fallback = '暂无') => arr.length
  ? arr.map(s =>
      `<div class="u-copy-text" style="margin-bottom:4px;"
        onclick="copyText(this.innerText).then(ok=>toast(ok?'📋 已复制':'复制失败'))">
        ${s ? parseText(esc(s)) : '<span class="hint">（空）</span>'}
      </div>`
    ).join('')
  : `<div class="hint" style="font-size:12px">${fallback}</div>`;

// ════════════════════════════════════════════════════════════
// 4. 业务辅助函数
// ════════════════════════════════════════════════════════════
export const newItem = () => ({ id: uid(), type: 'item', name: '', desc: '', cond: '', owners: [], consumed: false });

export const chipHtml = i => {
  const b     = D.bg[i];
  const cName = b?.card?.name?.trim();
  const ho    = b?.ho?.trim();
  const pName = pname(i);
  let title   = pName;
  if (cName)   title = `${cName} (${pName})`;
  else if (ho) title = `${ho} (${pName})`;
  let text = '?';
  if (cName)   text = [...cName][0];
  else if (ho) text = ho.length <= 2 ? ho : [...ho][0];
  else         text = [...pName][0];
  return `<i class="chip" style="background:${pcolor(i)}" title="${esc(title)}">${esc(text)}</i>`;
};

export function findItem(id) {
  let l = D.pool.find(i => i.id === id);
  if (l) return { item: l, list: D.pool, rid: '' };
  for (const r of D.rooms) {
    const it = r.items.find(i => i.id === id);
    if (it) return { item: it, list: r.items, rid: r.id };
  }
  return null;
}

export const getItem = id => findItem(id)?.item;

export function roomSel(cur) {
  return `<option value="">📍 未定位</option>` +
    D.rooms.map(r =>
      `<option value="${r.id}" ${r.id === cur ? 'selected' : ''}>${esc(r.name) || '未命名'} (${r.x},${r.y})</option>`
    ).join('');
}

export function getAllItems() {
  return [...D.pool, ...D.rooms.flatMap(r => r.items)];
}

export function toggleItemOwner(itemId, ownerId) {
  const f = findItem(itemId);
  if (!f) return;
  const had = f.item.owners.includes(ownerId);
  f.item.owners = had
    ? f.item.owners.filter(x => x !== ownerId)
    : [...f.item.owners, ownerId];
  save();
}

export function parseText(text) {
  if (!text) return '';
  return String(text).replace(/\{\{(.*?)\}\}/g, (match, p1) => {
    const target = p1.trim().toLowerCase();
    const idx = D.bg.findIndex((b, i) => {
      const pName    = (D.players[i] || '').trim();
      const cName    = (b.card?.name || '').trim();
      const ho       = (b.ho || '').trim();
      const dispName = cName ? `${cName} (${pName})` : pName;
      return target === ho.toLowerCase()       ||
             target === pName.toLowerCase()    ||
             target === cName.toLowerCase()    ||
             target === dispName.toLowerCase();
    });
    if (idx !== -1) {
      const b        = D.bg[idx];
      const pName    = (D.players[idx] || '').trim();
      const cName    = (b.card?.name || '').trim();
      const dispName = cName ? `${cName} (${pName})` : pName;
      return `<b style="color:${b.color}">${esc(dispName)}</b>`;
    }
    return match;
  });
}

// ════════════════════════════════════════════════════════════
// 5. 日志系统
// ════════════════════════════════════════════════════════════
const LOG_TYPES = [['all','全部'],['item','📦 物品'],['attr','📊 属性'],['move','🚶 移动'],['day','🚩 日程']];
const logTime     = ts => new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
const logFiltered = ()  => D.log.filter(e => uiState.logF === 'all' || e.type === uiState.logF);

export function addLog(type, text, color = '') {
  D.log.push({ id: uid(), ts: Date.now(), day: D.curDay + 1, type, text, color });
  if (D.log.length > 2000) D.log.splice(0, D.log.length - 2000);
  const logDlg = document.getElementById('logDlg');
  if (logDlg && logDlg.open) renderLog();
}

export function openLog()  { renderLog(); document.getElementById('logDlg').showModal(); }

export function renderLog() {
  const tabsEl = document.getElementById('logTabs');
  if (tabsEl) {
    tabsEl.innerHTML = LOG_TYPES.map(([k, l]) =>
      `<button class="${uiState.logF === k ? 'on' : ''}" data-filter="${k}">${l}</button>`
    ).join('');
  }
  const listEl = document.getElementById('logList');
  if (!listEl) return;
  const list = logFiltered().slice().reverse();
  listEl.innerHTML = list.length
    ? list.map(e =>
        `<div class="lg ${e.type}">
          <span class="ld">Day ${e.day}</span>
          <span class="lt">${logTime(e.ts)}</span>
          <span class="lx">${e.color ? `<i class="cdot" style="background:${e.color}"></i>` : ''}${parseText(esc(e.text))}</span>
        </div>`).join('')
    : '<p class="hint">暂无记录。</p>';
}

export function copyLog() {
  const t = logFiltered().map(e => `[${dayLabel(e.day - 1)} ${logTime(e.ts)}] ${e.text}`).join('\n');
  if (!t) { toast('没有可复制的记录'); return; }
  copyText(t).then(ok => ok ? toast('📋 已复制日志') : prompt('请手动复制：', t));
}

export function clearLog() {
  if (!confirm('清空全部日志？')) return;
  D.log = [];
  save();
  renderLog();
}

// ════════════════════════════════════════════════════════════
// 6. 页签导航（工作台 / 模组事项 / 对象库）
// ════════════════════════════════════════════════════════════
export function switchTab(tab) {
  const pages = { workbench: 'pageWorkbench', module: 'pageModule', library: 'pageLibrary' };
  const tabs  = { workbench: 'tabWorkbench',  module: 'tabModule',  library: 'tabLibrary'  };
  Object.keys(pages).forEach(k => {
    const pg = document.getElementById(pages[k]);
    const tb = document.getElementById(tabs[k]);
    if (pg) pg.style.display = k === tab ? 'flex' : 'none';
    if (tb) tb.classList.toggle('on', k === tab);
  });
  if (tab === 'library') {
    const active = document.querySelector('.lib-tab.on');
    switchLibTab(active ? active.id.replace('libTab', '').toLowerCase() : 'bg');
  }
  if (tab === 'module') {
    window.dispatchEvent(new CustomEvent('trpg-module-tab-shown'));
  }
}

export function switchLibTab(sub) {
  ['bg', 'npc', 'relation'].forEach(s => {
    document.getElementById(`libPage${s.charAt(0).toUpperCase() + s.slice(1)}`).style.display = s === sub ? 'flex' : 'none';
    document.getElementById(`libTab${s.charAt(0).toUpperCase() + s.slice(1)}`).classList.toggle('on', s === sub);
  });
  window.dispatchEvent(new CustomEvent('trpg-lib-tab-changed', { detail: { sub } }));
}

// ════════════════════════════════════════════════════════════
// 7. 数据导入、导出与重置
// ════════════════════════════════════════════════════════════

// ★ ① 备份格式校验：必须是对象，且含 rooms / players 数组
const isValidBackup = obj =>
  !!obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Array.isArray(obj.rooms) && Array.isArray(obj.players);

export function exportData() {
  const safeName = (D.title || '未命名模组').replace(/[\\/:*?"<>|]/g, '_');
  const now      = new Date();
  const timeStr  = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}-${String(now.getHours()).padStart(2,'0')}${String(now.getMinutes()).padStart(2,'0')}`;
  const a        = Object.assign(document.createElement('a'), {
    href:     URL.createObjectURL(new Blob([JSON.stringify(D, null, 2)], { type: 'application/json' })),
    download: `${safeName}_${timeStr}.json`
  });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
  toast('✅ 备份已导出');
}

export function importData(e) {
  const file = e?.target?.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const obj = JSON.parse(ev.target.result);
      // ★ ② 校验不通过则不写入，原数据保持不变
      if (!isValidBackup(obj)) throw new Error('不是有效的备份文件（缺少 rooms / players）');
      saveData(obj);
      toast('✅ 数据已导入，正在刷新...');
      setTimeout(() => location.reload(), 500);
    } catch (err) {
      console.error('导入解析失败:', err);
      alert('导入失败：文件格式不正确\n' + err.message);
    }
  };
  reader.readAsText(file);
  if (e.target) e.target.value = '';
}

export function resetData() {
  if (confirm('⚠️ 确定要重置所有数据吗？此操作不可恢复！')) {
    localStorage.removeItem('trpg_module_v1');
    location.reload();
  }
}

// ════════════════════════════════════════════════════════════
// 8. 模式切换
// ════════════════════════════════════════════════════════════
export function toggleMode() {
  uiState.edit = !uiState.edit;
  const btn = document.getElementById('modeBtn');
  if (btn) {
    btn.textContent = uiState.edit ? '✏️ 编辑模式' : '👁️ 带团模式';
    btn.classList.toggle('on', uiState.edit);
  }
  document.body.classList.toggle('edit', uiState.edit);
  save();
}

// ════════════════════════════════════════════════════════════
// 9. 初始化（app.js 自动扫描 initXxx 调用）
// ════════════════════════════════════════════════════════════
export function initCore() {
  const titleInput = document.getElementById('modTitle');
  if (titleInput) {
    titleInput.value    = D.title || '未命名模组';
    titleInput.onchange = e => {
      D.title = e.target.value.trim() || '未命名模组';
      save();
      toast('✅ 模组名称已保存');
    };
  }
  document.getElementById('logTabs')?.addEventListener('click', e => {
    if (e.target.tagName === 'BUTTON') { uiState.logF = e.target.dataset.filter; renderLog(); }
  });
}

// ════════════════════════════════════════════════════════════
// 10. 模组库
// ════════════════════════════════════════════════════════════
export async function openModLib() {
  const dlg    = document.getElementById('modLibDlg');
  const listEl = document.getElementById('modLibList');
  if (!dlg || !listEl) return;
  dlg.showModal();
  listEl.innerHTML = '<p class="hint" style="padding:20px;text-align:center">🔄 正在加载模组列表...</p>';
  try {
    const res  = await fetch('modules/index.json');
    if (!res.ok) throw new Error('无法获取模组列表');
    const mods = await res.json();
    document.getElementById('modLibCount').textContent = `共 ${mods.length} 个模组`;
    listEl.innerHTML = mods.map(m => `
      <div class="card" style="margin-bottom:12px;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;">
          <h3 style="margin:0;font-size:16px;color:var(--accent);">
            ${esc(m.name)} <span style="font-size:12px;color:var(--mute);font-weight:normal">v${esc(m.version||'1.0')}</span>
          </h3>
          <button class="primary" onclick="loadModuleFromLib('${esc(m.file)}')">⬇️ 载入此模组</button>
        </div>
        <div style="font-size:12px;color:var(--mute);">
          ✍️ ${esc(m.author||'未知')} | 👥 ${esc(m.players||'未知')} | ⏳ ${esc(m.duration||'未知')}
        </div>
        <div style="font-size:13px;color:var(--text);line-height:1.5">${esc(m.desc)}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${(m.tags||[]).map(t=>`<span class="tag static" style="background:rgba(255,255,255,0.05);border:1px solid var(--line);color:var(--text);">${esc(t)}</span>`).join('')}
        </div>
      </div>`).join('');
  } catch (err) {
    console.error('模组库加载失败:', err);
    listEl.innerHTML = '<p class="hint" style="padding:20px;text-align:center;color:var(--danger)">加载失败，请确保 modules/index.json 存在。</p>';
  }
}

export async function loadModuleFromLib(fileUrl) {
  if (!confirm('⚠️ 载入新模组将覆盖当前所有数据（请确保已导出备份）。确定要继续吗？')) return;
  try {
    toast('🔄 正在下载模组数据...');
    const res = await fetch(fileUrl);
    if (!res.ok) throw new Error('无法下载模组文件');
    const obj = await res.json();
    if (!isValidBackup(obj)) throw new Error('模组文件格式不正确（缺少 rooms / players）');   // ★ ② 同样校验
    saveData(obj);
    toast('✅ 模组载入成功，正在刷新...');
    setTimeout(() => location.reload(), 500);
  } catch (err) {
    console.error('模组载入失败:', err);
    alert('载入失败：' + err.message);
  }
}

// ════════════════════════════════════════════════════════════
// 11. 挂载全局
// ════════════════════════════════════════════════════════════
Object.assign(window, {
  exportData, importData, resetData,
  switchTab, switchLibTab,
  openLog, copyLog, clearLog,
  toggleMode,
  openModLib, loadModuleFromLib,
  getAllItems, toggleItemOwner,
  parseText, copyText, toast,
  copyHtml, copyListHtml
});
