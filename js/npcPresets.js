// HOUSE_DM_NPC_PRESETS_V1 — 云对象库：从仓库 presets/npcs 导入预设 NPC／怪物
import { D, uid, esc } from './data.js';
import { uiState, save, toast, copyText } from './core.js';
import { syncNpcGlobalAttrs } from './shared/npcAttributes.js';
import { safeColor } from './shared/utils.js';

const BASE = new URL('../presets/npcs/', import.meta.url);
const INDEX_URL = new URL('index.json', BASE);
const CATEGORIES = { npc: 'NPC', monster: '怪物', other: '其他' };
const TIMEOUT = 15000;

const byId = id => document.getElementById(id);
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = v => String(v ?? '');

let entries = null;
let loading = false;
let importing = false;
let initialized = false;

// ── 网络 ──────────────────────────────────────────────────

async function fetchJson(url) {
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), TIMEOUT);
try {
  const response = await fetch(url, {
    signal: controller.signal, cache: 'no-cache'
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const source = (await response.text()).replace(/^\uFEFF/, '');
  try {
    return JSON.parse(source);
  } catch {
    throw new Error('返回内容不是有效 JSON（可能是 404 页面）');
  }
} catch (error) {
  if (error.name === 'AbortError') throw new Error('请求超时');
  throw error;
} finally {
  clearTimeout(timer);
}
}

// 只允许 presets/npcs/ 目录下的同源文件。
function presetUrl(file) {
const value = text(file).trim();
if (!value) throw new Error('文件地址为空');
const url = new URL(value, BASE);
if (url.origin !== location.origin || !url.href.startsWith(BASE.href)) {
  throw new Error('预设文件必须位于 presets/npcs/ 目录内');
}
return url.href;
}

async function loadIndex(force = false) {
if (entries && !force) return entries;
const raw = await fetchJson(INDEX_URL.href);
if (!Array.isArray(raw)) throw new Error('index.json 必须是数组');

entries = raw.filter((entry, i) => {
  try {
    if (!isObj(entry) || !text(entry.name).trim()) {
      throw new Error('缺少 name');
    }
    presetUrl(entry.file);
    return true;
  } catch (error) {
    console.warn(`[npcPresets] 已忽略第 ${i + 1} 条目录：`, error.message);
    return false;
  }
});
return entries;
}

// ── 预设 → NPC ────────────────────────────────────────────

const list = value =>
(Array.isArray(value) ? value : []).slice(0, 200).map(text);

const pairs = value =>
(Array.isArray(value) ? value : []).slice(0, 200).filter(isObj)
  .map(item => ({ label: text(item.label ?? item.key), val: text(item.val) }));

function uniqueName(base, taken) {
const names = new Set([...D.npcs.map(npc => npc.name), ...taken]);
if (!names.has(base)) return base;
for (let n = 2; ; n++) {
  if (!names.has(`${base} ${n}`)) return `${base} ${n}`;
}
}

function buildNpc(raw, taken) {
if (!isObj(raw)) throw new Error('预设条目不是对象');

const npc = {
  id: uid(),
  name: uniqueName(text(raw.name).trim() || '未命名NPC', taken),
  category: Object.hasOwn(CATEGORIES, raw.category) ? raw.category : 'npc',
  disposition: text(raw.disposition).trim() || '中立',
  color: safeColor(raw.color, '#b27cd8'),
  roomId: '',
  dead: false,
  desc: text(raw.desc),
  dmNote: text(raw.dmNote),
  gender: text(raw.gender),
  skills: list(raw.skills),
  goals: list(raw.goals),
  textAttrs: pairs(raw.textAttrs),
  dialogues: pairs(raw.dialogues),
  attrs: (Array.isArray(raw.attrs) ? raw.attrs.slice(0, 100) : [])
    .filter(isObj).map(attr => ({
      id: uid(),
      name: text(attr.name),
      val: text(attr.val ?? 0),
      show: attr.show !== false
    }))
};

// 补齐存档里的 NPC 全局属性；与预设同名的属性合并为全局属性的值。
D.npcAttrCfg ??= { attrs: [] };
syncNpcGlobalAttrs(npc, D.npcAttrCfg.attrs);

for (const instance of npc.attrs.filter(a => a.globalId != null)) {
  const own = npc.attrs.find(a =>
    a.globalId == null && a.name === instance.name
  );
  if (!own) continue;
  instance.val = own.val;
  npc.attrs.splice(npc.attrs.indexOf(own), 1);
}
return npc;
}

async function importEntry(file) {
if (importing) return;
importing = true;
try {
  const raw = await fetchJson(presetUrl(file));
  const items = Array.isArray(raw) ? raw : [raw];
  if (!items.length) throw new Error('预设文件是空的');
  if (items.length > 100) throw new Error('单个预设包最多 100 个对象');

  // 全部构建成功后才写入存档，失败时不留下半成品。
  const taken = [];
  const created = items.map(item => {
    const npc = buildNpc(item, taken);
    taken.push(npc.name);
    return npc;
  });
  D.npcs.push(...created);
  uiState.selNpcId = created[0].id;
  save();

  window.renderNpcStrip?.();
  window.renderNpcLib?.();
  window.renderNpcDetail?.();
  toast(`☁️ 已导入：${created.map(n => n.name).join('、')}`);
} catch (error) {
  console.error('[npcPresets] 导入失败：', error);
  toast(`导入失败：${error.message}（存档未修改）`);
} finally {
  importing = false;
}
}

// ── NPC → 预设 ────────────────────────────────────────────

function download(blob, name) {
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = name;
document.body.append(a);
a.click();
a.remove();
setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function exportSelected() {
const npc = D.npcs.find(n => String(n.id) === String(uiState.selNpcId));
if (!npc) return toast('请先在 NPC 列表中选中一个对象');

const preset = {
  name: npc.name,
  category: npc.category,
  disposition: npc.disposition,
  color: npc.color,
  gender: npc.gender || '',
  desc: npc.desc || '',
  dmNote: npc.dmNote || '',
  skills: list(npc.skills),
  goals: list(npc.goals),
  textAttrs: pairs(npc.textAttrs),
  dialogues: pairs(npc.dialogues),
  attrs: (npc.attrs || []).map(a => ({
    name: text(a.name), val: text(a.val), show: a.show !== false
  }))
};

const safeName = npc.name.replace(/[\\/:*?"<>|]/g, '_') || 'npc';
const snippet = JSON.stringify({
  name: preset.name,
  category: preset.category,
  desc: preset.desc.replace(/\s+/g, ' ').slice(0, 60),
  tags: [],
  author: '',
  file: `${safeName}.json`
}, null, 2);

download(
  new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' }),
  `${safeName}.json`
);
copyText(snippet).then(ok => toast(ok
  ? `已导出 ${safeName}.json；index.json 的条目已复制到剪贴板`
  : `已导出 ${safeName}.json；请手动在 index.json 添加条目`));
}

// ── 界面 ──────────────────────────────────────────────────

function dialog() {
let dlg = byId('npcPresetDlg');
if (dlg) return dlg;

dlg = document.createElement('dialog');
dlg.id = 'npcPresetDlg';
dlg.style.cssText = 'width:760px;max-width:94vw';
dlg.innerHTML = `
  <div class="tabs">
    <b style="color:var(--accent);font-size:15px">☁️ 云对象库</b>
    <span id="npcPresetCount" class="hint"></span>
    <div class="spacer"></div>
    <button type="button" data-preset-act="refresh">↻ 刷新</button>
    <button type="button" data-preset-act="export"
      title="把当前选中的 NPC 导出为可放入仓库的预设文件">⬆ 导出选中NPC为预设</button>
    <button type="button" data-preset-act="close">✕ 关闭</button>
  </div>
  <div style="display:flex;gap:8px;margin-bottom:10px">
    <input type="text" id="npcPresetQ" placeholder="搜索名称、简介、标签…"
      style="flex:1">
    <select id="npcPresetCat">
      <option value="">全部类型</option>
      ${Object.entries(CATEGORIES).map(([k, v]) =>
        `<option value="${k}">${v}</option>`).join('')}
    </select>
  </div>
  <div id="npcPresetList"
    style="max-height:60vh;overflow-y:auto;display:flex;flex-direction:column;gap:10px;padding-right:4px"></div>`;
document.body.append(dlg);

dlg.addEventListener('click', event => {
  const act = event.target.closest?.('[data-preset-act]');
  if (act) {
    const name = act.dataset.presetAct;
    if (name === 'close') dlg.close();
    else if (name === 'export') exportSelected();
    else if (name === 'refresh') open(true);
    return;
  }
  const button = event.target.closest?.('[data-preset-import]');
  if (button) importEntry(button.dataset.presetImport);
});
byId('npcPresetQ').addEventListener('input', renderList);
byId('npcPresetCat').addEventListener('change', renderList);
return dlg;
}

function renderList() {
const box = byId('npcPresetList');
if (!box || !entries) return;

const query = byId('npcPresetQ').value.trim().toLowerCase();
const category = byId('npcPresetCat').value;

const shown = entries.filter(e =>
  (!category || e.category === category) &&
  (!query || [e.name, e.desc, ...(Array.isArray(e.tags) ? e.tags : [])]
    .some(v => text(v).toLowerCase().includes(query)))
);

byId('npcPresetCount').textContent =
  `共 ${entries.length} 个，显示 ${shown.length} 个`;

box.innerHTML = shown.length ? shown.map(e => `
  <div class="card">
    <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
      <h3 style="margin:0">${esc(e.name)}
        <span class="tag static npc">${esc(CATEGORIES[e.category] || '其他')}</span>
      </h3>
      <button type="button" class="primary"
        data-preset-import="${esc(e.file)}">⬇ 导入</button>
    </div>
    ${e.desc ? `<div>${esc(e.desc)}</div>` : ''}
    <div class="hint">
      ${e.author ? `✍️ ${esc(e.author)}` : ''}
      ${(Array.isArray(e.tags) ? e.tags : []).map(t =>
        `<span class="tag static">${esc(t)}</span>`).join(' ')}
    </div>
  </div>`).join('')
  : `<p class="hint">${entries.length ? '没有匹配的预设' : '云对象库还没有预设'}</p>`;
}

async function open(force = false) {
if (loading) return;
const dlg = dialog();
if (!dlg.open) dlg.showModal();

const box = byId('npcPresetList');
box.innerHTML = '<p class="hint">🔄 正在加载云对象库…</p>';
byId('npcPresetCount').textContent = '';

loading = true;
try {
  await loadIndex(force === true);
  renderList();
} catch (error) {
  console.error('[npcPresets] 目录加载失败：', error);
  box.innerHTML = `<div class="card">
    <h3>云对象库加载失败</h3>
    <p>${esc(error.message)}</p>
    <p class="hint" style="overflow-wrap:anywhere">
      请求地址：${esc(INDEX_URL.href)}<br>
      本地运行请保持 HTTP 服务开启；也请确认 presets/npcs/index.json 已存在。
      此操作没有修改存档。</p>
  </div>`;
} finally {
  loading = false;
}
}

function init() {
if (initialized) return;
const toolbar = byId('npcLibToolbar');
if (!toolbar) return;
initialized = true;

const button = document.createElement('button');
button.type = 'button';
button.id = 'npcPresetBtn';
button.textContent = '☁️ 云对象库';
button.title = '从仓库预设中导入 NPC／怪物';
button.addEventListener('click', () => open());

const anchor = toolbar.querySelector('button.primary');
if (anchor) anchor.after(button);
else toolbar.prepend(button);
}

if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
init();
}

Object.assign(window, { openNpcPresets: open });
export { open as openNpcPresets };
