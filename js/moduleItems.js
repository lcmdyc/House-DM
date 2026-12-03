// js/moduleItems.js — 模组事项页（导图 + 阅读面板 + 编辑视图，与日程弹窗共用 D.days）
import { D, uid, esc, newDay, MOD_SECTIONS } from './data.js';
import { uiState, save, toast, parseText } from './core.js';

// 视图状态（仅 UI，不入存档）
uiState.modView = uiState.modView || 'map';   // 'map' | 'list'
const folded = new Set();                      // 已折叠的条目组 id
let reader = null;                             // { did, eid } 当前阅读中的事件

const dayById  = id => D.days.find(d => d.id === id);
const evById   = (did, eid) => dayById(did)?.events.find(e => e.id === eid);
const isActive = () => document.getElementById('tabModule')?.classList.contains('on');
const secName  = k => MOD_SECTIONS.find(s => s[0] === k)?.[1] || '';
const curGroups = () => D.days.filter(d => d.section === uiState.modSec);

let updTimer = null;
const lazySave = () => { clearTimeout(updTimer); updTimer = setTimeout(save, 600); };

// 摘要：去掉换行，截取前 N 字
const excerpt = (t, n = 60) => {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n) + '…' : s;
};

// ════════════════════════════════════════════════════════════
// 渲染入口
// ════════════════════════════════════════════════════════════
export function renderModule() {
  const tabs = document.getElementById('modTabs');
  const body = document.getElementById('modBody');
  if (!tabs || !body) return;

  const edit = uiState.edit;
  const view = edit ? uiState.modView : 'map';   // 带团模式强制导图

  tabs.innerHTML = MOD_SECTIONS.map(([k, l]) => {
    const n = D.days.filter(d => d.section === k).length;
    return `<button class="mod-tab${k === uiState.modSec ? ' on' : ''}" onclick="switchModTab('${k}')">
      ${l}${n ? `<span class="mod-count">${n}</span>` : ''}</button>`;
  }).join('') + (edit ? `
    <div class="spacer" style="flex:1"></div>
    <div class="mod-viewsw">
      <button class="${view === 'map' ? 'on' : ''}"  onclick="setModView('map')">🗺 导图</button>
      <button class="${view === 'list' ? 'on' : ''}" onclick="setModView('list')">✏️ 编辑</button>
    </div>` : '');

  // 阅读目标失效（被删除/切换板块/进入编辑视图）则关闭
  if (reader && (view !== 'map' || !evById(reader.did, reader.eid) || dayById(reader.did)?.section !== uiState.modSec)) {
    reader = null;
  }

  const groups = curGroups();
  const keepY = body.scrollTop, keepX = body.scrollLeft;
  body.innerHTML = view === 'map' ? mapHtml(groups, edit) : listHtml(groups);
  body.scrollTop = keepY; body.scrollLeft = keepX;

  renderReader();
}

// ════════════════════════════════════════════════════════════
// 导图视图
// ════════════════════════════════════════════════════════════
function mapHtml(groups, edit) {
  const total = groups.reduce((s, d) => s + d.events.length, 0);
  const done  = groups.reduce((s, d) => s + d.events.filter(e => e.done).length, 0);

  const root = `<div class="mm-node mm-root">
    <div class="mm-root-title">${esc(secName(uiState.modSec))}</div>
    <div class="mm-root-sub">${groups.length} 个条目组 · ${done}/${total} 事件完成</div>
  </div>`;

  const kids = groups.map(d => `<li>${groupNode(d, edit)}</li>`).join('');
  const empty = `<div class="mm-children"><ul><li>
    <div class="mm-node mm-empty">${edit ? '还没有内容，点上方「＋ 新增条目组」' : '还没有内容'}</div>
  </li></ul></div>`;

  return `<div class="mm-bar">
      <span class="hint">点击条目组折叠/展开 · 点击事件打开阅读面板</span>
      <div class="spacer" style="flex:1"></div>
      <button onclick="modFoldAll(true)">全部折叠</button>
      <button onclick="modFoldAll(false)">全部展开</button>
      ${edit ? `<button class="primary" onclick="modGroupAdd()">＋ 新增条目组</button>` : ''}
    </div>
    <div class="mm">
      <div class="mm-row">${root}${groups.length ? `<div class="mm-children"><ul>${kids}</ul></div>` : empty}</div>
    </div>`;
}

function groupNode(d, edit) {
  const isFold = folded.has(d.id);
  const n  = d.events.length;
  const dn = d.events.filter(e => e.done).length;
  const all = n > 0 && dn === n;

  const node = `<div class="mm-node mm-group${all ? ' all-done' : ''}" onclick="modToggleFold('${d.id}')">
    <span class="mm-caret">${n ? (isFold ? '▸' : '▾') : '•'}</span>
    <div class="mm-group-main">
      <b>${esc(d.title)}</b>
      <small>${n ? `${dn}/${n}` : '无事件'}</small>
    </div>
    ${edit ? `<button class="mm-edit" title="在编辑视图中修改" onclick="event.stopPropagation();modGoEdit()">✎</button>` : ''}
  </div>`;

  if (!n || isFold) return `<div class="mm-row">${node}</div>`;

  return `<div class="mm-row">${node}
    <div class="mm-children"><ul>
      ${d.events.map(e => `<li>${eventNode(d.id, e)}</li>`).join('')}
    </ul></div>
  </div>`;
}

function eventNode(did, e) {
  const sel = reader && reader.eid === e.id;
  const ex  = excerpt(e.detail);
  return `<div class="mm-node mm-event${e.done ? ' done' : ''}${sel ? ' sel' : ''}"
      onclick="modOpenReader('${did}','${e.id}')">
    <div class="mm-ev-head">
      <i class="mm-dot"></i>
      <span class="mm-ev-title">${esc(e.title) || '（未命名事件）'}</span>
      ${e.time ? `<span class="mm-ev-time">${esc(e.time)}</span>` : ''}
    </div>
    ${ex ? `<div class="mm-ev-excerpt">${esc(ex)}</div>` : ''}
  </div>`;
}

// ════════════════════════════════════════════════════════════
// 阅读面板
// ════════════════════════════════════════════════════════════
// 把正文按行拆成段落；{{玩家名}} 高亮
function paragraphs(text) {
  const lines = String(text || '').split(/\r?\n/);
  const out = [];
  lines.forEach(l => {
    const t = l.trim();
    if (t) out.push(`<p>${parseText(esc(t))}</p>`);
    else if (out.length && out[out.length - 1] !== '<div class="rd-gap"></div>') out.push('<div class="rd-gap"></div>');
  });
  return out.join('') || '<p class="hint">（这个事件还没有详情）</p>';
}

function flatEvents() {
  return curGroups().flatMap(d => d.events.map(e => ({ did: d.id, eid: e.id })));
}

function renderReader() {
  const page = document.getElementById('pageModule');
  if (!page) return;
  let el = document.getElementById('modReader');

  if (!reader) {
    el?.remove();
    page.classList.remove('reader-open');
    return;
  }

  const d = dayById(reader.did), e = evById(reader.did, reader.eid);
  if (!d || !e) { reader = null; el?.remove(); page.classList.remove('reader-open'); return; }

  const list = flatEvents();
  const idx  = list.findIndex(x => x.eid === reader.eid);
  const prev = list[idx - 1], next = list[idx + 1];
  const edit = uiState.edit;

  if (!el) {
    el = document.createElement('aside');
    el.id = 'modReader';
    page.appendChild(el);
  }
  const keep = el.querySelector('.rd-body')?.scrollTop || 0;

  el.innerHTML = `
    <div class="rd-head">
      <div class="rd-crumb">${esc(secName(uiState.modSec))} › ${esc(d.title)}</div>
      <button class="rd-close" title="关闭 (Esc)" onclick="modCloseReader()">✕</button>
    </div>
    <div class="rd-titlebar">
      <h2 class="${e.done ? 'done' : ''}">${esc(e.title) || '（未命名事件）'}</h2>
      ${e.time ? `<span class="rd-time">🕐 ${esc(e.time)}</span>` : ''}
    </div>
    <div class="rd-body">${paragraphs(e.detail)}</div>
    <div class="rd-foot">
      <button ${prev ? '' : 'disabled'} onclick="modReaderStep(-1)">← 上一条</button>
      <span class="rd-pos">${idx + 1} / ${list.length}</span>
      <button ${next ? '' : 'disabled'} onclick="modReaderStep(1)">下一条 →</button>
      <div class="spacer" style="flex:1"></div>
      <button onclick="copyEventDetail('${e.id}')">📋 复制</button>
      <button onclick="modEvDone('${d.id}','${e.id}',${!e.done})">${e.done ? '↩ 取消完成' : '✔ 标记完成'}</button>
      ${edit ? `<button onclick="modGoEdit()">✎ 编辑</button>` : ''}
    </div>`;
  el.querySelector('.rd-body').scrollTop = keep;
  page.classList.add('reader-open');
}

// ════════════════════════════════════════════════════════════
// 编辑视图（表单）
// ════════════════════════════════════════════════════════════
function listHtml(groups) {
  return `<div class="mod-list">` +
    (groups.length
      ? groups.map(groupHtml).join('')
      : `<p class="hint" style="text-align:center;margin-top:60px">
           「${esc(secName(uiState.modSec))}」还没有内容，点下方按钮新增。<br>
           也可以在工作台「日程推进与事件表」里把某个 Day 归属到这里。</p>`) +
    `<button class="primary" style="align-self:stretch;padding:10px" onclick="modGroupAdd()">＋ 新增条目组</button></div>`;
}

function groupHtml(d) {
  const evs = d.events.length
    ? d.events.map(e => evEditHtml(d.id, e)).join('')
    : '<p class="hint">暂无事件</p>';

  return `<div class="mod-group">
    <div class="mod-group-head">
      <input type="text" class="mod-group-title" value="${esc(d.title)}" placeholder="条目组标题"
        oninput="modGroupTitle('${d.id}',this.value)">
      <span class="hint">${d.events.length} 个事件</span>
      <div class="spacer" style="flex:1"></div>
      <select onchange="modGroupMove('${d.id}',this.value)" title="移动到其它板块">
        <option value="">📅 仅日程时间线</option>
        ${MOD_SECTIONS.map(([k, l]) =>
          `<option value="${k}" ${d.section === k ? 'selected' : ''}>📑 ${l}</option>`).join('')}
      </select>
      <button class="danger" onclick="modGroupDel('${d.id}')">删除</button>
    </div>
    <div class="mod-events">${evs}</div>
    <button onclick="modEvAdd('${d.id}')">＋ 添加事件</button>
  </div>`;
}

function evEditHtml(did, e) {
  return `<div class="item${e.done ? ' done' : ''}" style="padding:12px;background:var(--card);border:1px solid var(--line);border-radius:8px">
    <div class="row" style="display:flex;gap:8px;align-items:center;margin-bottom:8px">
      <input type="checkbox" style="width:18px;height:18px;cursor:pointer" ${e.done ? 'checked' : ''}
        onchange="modEvDone('${did}','${e.id}',this.checked)">
      <input type="text" style="width:130px;flex:none" value="${esc(e.time)}" placeholder="时间/触发"
        oninput="modEvUpd('${did}','${e.id}','time',this.value)">
      <input type="text" style="flex:1;font-weight:bold" value="${esc(e.title)}" placeholder="事件标题"
        oninput="modEvUpd('${did}','${e.id}','title',this.value)">
      <button class="danger" onclick="modEvDel('${did}','${e.id}')">✕</button>
    </div>
    <textarea style="width:100%;min-height:120px;box-sizing:border-box;line-height:1.7" placeholder="事件详情..."
      oninput="modEvUpd('${did}','${e.id}','detail',this.value)">${esc(e.detail)}</textarea>
  </div>`;
}

// ════════════════════════════════════════════════════════════
// 操作
// ════════════════════════════════════════════════════════════
export function switchModTab(sec) { uiState.modSec = sec; reader = null; renderModule(); }
export function setModView(v)     { uiState.modView = v; renderModule(); }
export function modGoEdit()       { uiState.modView = 'list'; reader = null; renderModule(); }

export function modToggleFold(id) {
  folded.has(id) ? folded.delete(id) : folded.add(id);
  renderModule();
}
export function modFoldAll(v) {
  curGroups().forEach(d => v ? folded.add(d.id) : folded.delete(d.id));
  renderModule();
}

export function modOpenReader(did, eid) { reader = { did, eid }; renderModule(); }
export function modCloseReader()        { reader = null; renderModule(); }
export function modReaderStep(step) {
  if (!reader) return;
  const list = flatEvents();
  const i = list.findIndex(x => x.eid === reader.eid) + step;
  if (i < 0 || i >= list.length) return;
  reader = { did: list[i].did, eid: list[i].eid };
  // 确保目标所在条目组是展开的
  folded.delete(reader.did);
  const body = document.getElementById('modReader')?.querySelector('.rd-body');
  if (body) body.scrollTop = 0;
  renderModule();
  const rb = document.getElementById('modReader')?.querySelector('.rd-body');
  if (rb) rb.scrollTop = 0;
}

export function modGroupAdd() {
  const d = newDay(D.days.length, uiState.modSec);
  d.title = '新条目';
  D.days.push(d);
  save(); renderModule();
}

export function modGroupTitle(id, v) {
  const d = dayById(id); if (!d) return;
  d.title = v.trim() || '未命名';
  lazySave();
}

export function modGroupMove(id, sec) {
  const d = dayById(id); if (!d) return;
  d.section = sec;
  save(); renderModule();
}

export function modGroupDel(id) {
  if (D.days.length <= 1) { toast('至少保留一个 Day'); return; }
  const idx = D.days.findIndex(d => d.id === id); if (idx < 0) return;
  if (!confirm(`删除「${D.days[idx].title}」及其全部事件？\n（工作台日程里的该 Day 也会一并删除）`)) return;
  D.days.splice(idx, 1);
  if (idx < D.curDay) D.curDay--;
  else if (idx === D.curDay) D.curDay = Math.min(D.curDay, D.days.length - 1);
  uiState.dayView = Math.min(uiState.dayView, D.days.length - 1);
  save(); renderModule();
}

export function modEvAdd(did) {
  dayById(did)?.events.push({ id: uid(), time: '', title: '', detail: '', done: false });
  save(); renderModule();
}
export function modEvDel(did, eid) {
  const d = dayById(did); if (!d) return;
  d.events = d.events.filter(e => e.id !== eid);
  save(); renderModule();
}
export function modEvDone(did, eid, v) {
  const e = evById(did, eid); if (!e) return;
  e.done = v; save(); renderModule();
}
export function modEvUpd(did, eid, k, v) {
  const e = evById(did, eid); if (!e) return;
  e[k] = v; lazySave();
}

// ── 联动：任何地方 save() 都会触发重绘（编辑中的输入框不打断）──
window.addEventListener('trpg-ui-update', () => {
  if (!isActive()) return;
  if (document.getElementById('modBody')?.contains(document.activeElement)) return;
  renderModule();
});
window.addEventListener('trpg-data-loaded',      renderModule);
window.addEventListener('trpg-module-tab-shown', renderModule);

// Esc 关闭阅读面板（不影响输入框，也不与使用引导冲突）
window.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !reader || !isActive()) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  modCloseReader();
});

Object.assign(window, {
  renderModule, switchModTab, setModView, modGoEdit,
  modToggleFold, modFoldAll,
  modOpenReader, modCloseReader, modReaderStep,
  modGroupAdd, modGroupTitle, modGroupMove, modGroupDel,
  modEvAdd, modEvDel, modEvDone, modEvUpd
});