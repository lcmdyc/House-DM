// js/moduleItems.js — 模组事项页（多级导图 + 互斥分支 + 条件/结果条目 + 可编辑阅读面板 + 可折叠编辑视图）
import { D, uid, esc, newDay, MOD_SECTIONS } from './data.js';
import { uiState, save, toast, parseText, copyText } from './core.js';

uiState.modView = uiState.modView || 'map';   // 'map' | 'list'
const folded  = new Set();                     // 导图中已折叠的条目组 / 事件 id
const efold   = new Set();                     // 编辑视图中已折叠的条目组 / 事件 id
let reader = null;                             // { did, eid }
let lostMap = new Map();                       // dayId -> Set(已失去的事件 id)
let readerDirty = false;

const dayById  = id => D.days.find(d => d.id === id);
const isActive = () => document.getElementById('tabModule')?.classList.contains('on');
const secName  = k => MOD_SECTIONS.find(s => s[0] === k)?.[1] || '';
const curGroups = () => D.days.filter(d => d.section === uiState.modSec);

let updTimer = null;
const lazySave = () => { clearTimeout(updTimer); updTimer = setTimeout(save, 600); };

const excerpt = (t, n = 60) => {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n) + '…' : s;
};

// ════════════════════════════════════════════════════════════
// 树工具
// ════════════════════════════════════════════════════════════
export function modFindEv(did, eid) {
  const d = dayById(did); if (!d) return null;
  const rec = (list, parent, path, anc) => {
    for (const e of list) {
      if (e.id === eid) return { ev: e, parent, list, path, anc };
      const r = rec(e.children || [], e, [...path, e.title || '未命名'], [...anc, e.id]);
      if (r) return r;
    }
    return null;
  };
  return rec(d.events, d, [], []);
}
const evById = (did, eid) => modFindEv(did, eid)?.ev;

/** 已失去的事件：互斥节点下，已有一个子事件完成时，其余未完成分支（含后代）失去 */
function lostSet(day) {
  const lost = new Set();
  const rec = (node, inherited) => {
    const list = node.events || node.children || [];
    const win = node.exclusive ? list.find(c => c.done) : null;
    list.forEach(c => {
      const loses = inherited || !!(win && !c.done);
      if (loses) lost.add(c.id);
      rec(c, loses);
    });
  };
  rec(day, false);
  return lost;
}

function stats(list, lost) {
  let n = 0, dn = 0;
  const rec = l => l.forEach(e => {
    if (!lost.has(e.id)) { n++; if (e.done) dn++; }
    rec(e.children || []);
  });
  rec(list);
  return { n, dn };
}

function allEvIds(list, out = []) {
  list.forEach(e => { out.push(e.id); allEvIds(e.children || [], out); });
  return out;
}

/** 导图节点摘要：优先用描述，没有则取第一个有内容的条目 */
function nodeExcerpt(e) {
  if (String(e.detail || '').trim()) return excerpt(e.detail);
  const en = (e.entries || []).find(x => x.cond || x.result);
  if (!en) return '';
  return excerpt((en.cond ? '【条件】' + en.cond + ' ' : '') + (en.result ? '【结果】' + en.result : ''));
}

export function modUnfold(id) { folded.delete(id); }

// ════════════════════════════════════════════════════════════
// 渲染入口
// ════════════════════════════════════════════════════════════
export function renderModule() {
  const tabs = document.getElementById('modTabs');
  const body = document.getElementById('modBody');
  if (!tabs || !body) return;

  readerDirty = false;
  lostMap = new Map(D.days.map(d => [d.id, lostSet(d)]));

  const edit = uiState.edit;
  const view = edit ? uiState.modView : 'map';

  tabs.innerHTML = MOD_SECTIONS.map(([k, l]) => {
    const n = D.days.filter(d => d.section === k).length;
    return `<button class="mod-tab${k === uiState.modSec ? ' on' : ''}" data-sec="${k}" onclick="switchModTab('${k}')">
      ${l}${n ? `<span class="mod-count">${n}</span>` : ''}</button>`;
  }).join('') + (edit ? `
    <div class="spacer" style="flex:1"></div>
    <div class="mod-viewsw">
      <button class="${view === 'map' ? 'on' : ''}"  onclick="setModView('map')">🗺 导图</button>
      <button class="${view === 'list' ? 'on' : ''}" onclick="setModView('list')">✏️ 编辑</button>
    </div>` : '');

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
  let total = 0, done = 0;
  groups.forEach(d => { const s = stats(d.events, lostMap.get(d.id)); total += s.n; done += s.dn; });

  const root = `<div class="mm-node mm-root">
    <div class="mm-root-title">${esc(secName(uiState.modSec))}</div>
    <div class="mm-root-sub">${groups.length} 个条目组 · ${done}/${total} 事件完成</div>
  </div>`;

  const kids = groups.map(d => `<li>${groupNode(d, edit)}</li>`).join('');
  const empty = `<div class="mm-children"><ul><li>
    <div class="mm-node mm-empty">${edit ? '还没有内容，点上方「＋ 新增条目组」' : '还没有内容'}</div>
  </li></ul></div>`;

  return `<div class="mm-bar">
      <span class="hint">点击条目组/▾折叠 · 点击事件打开阅读面板${edit ? '（可直接编辑） · 拖拽：事件中部=变成子事件，上/下沿=排序；条目组可拖到上方板块页签' : ''}</span>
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
  const s = stats(d.events, lostMap.get(d.id));
  const all = s.n > 0 && s.dn === s.n;
  const n = d.events.length;

  const dragAttr = edit ? `draggable="true" data-drag="group" data-did="${d.id}"` : '';
  const node = `<div class="mm-node mm-group${all ? ' all-done' : ''}" ${dragAttr} onclick="modToggleFold('${d.id}')">
    <span class="mm-caret">${n ? (isFold ? '▸' : '▾') : '•'}</span>
    <div class="mm-group-main">
      <b>${esc(d.title)}${d.exclusive ? ' <span class="mm-excl-tag" title="子分支互斥：完成其一，其余失去">⑂ 择一</span>' : ''}</b>
      <small>${s.n ? `${s.dn}/${s.n}` : '无事件'}</small>
    </div>
    ${edit ? `<button class="mm-edit" title="在编辑视图中修改" onclick="event.stopPropagation();modGoEdit()">✎</button>` : ''}
  </div>`;

  if (!n || isFold) return `<div class="mm-row">${node}</div>`;
  return `<div class="mm-row">${node}
    <div class="mm-children"><ul>
      ${d.events.map(e => `<li>${eventItem(d.id, e, edit)}</li>`).join('')}
    </ul></div>
  </div>`;
}

function eventItem(did, e, edit) {
  const kids = e.children || [];
  const node = eventNode(did, e, edit);
  if (!kids.length || folded.has(e.id)) return `<div class="mm-row">${node}</div>`;
  return `<div class="mm-row">${node}
    <div class="mm-children"><ul>
      ${kids.map(k => `<li>${eventItem(did, k, edit)}</li>`).join('')}
    </ul></div>
  </div>`;
}

function eventNode(did, e, edit) {
  const sel  = reader && reader.eid === e.id;
  const lost = lostMap.get(did)?.has(e.id);
  const kids = e.children || [];
  const ex   = nodeExcerpt(e);
  const nEnt = (e.entries || []).length;
  const dragAttr = edit ? `draggable="true" data-drag="event" data-did="${did}" data-eid="${e.id}"` : '';
  return `<div class="mm-node mm-event${e.done ? ' done' : ''}${lost ? ' lost' : ''}${sel ? ' sel' : ''}" ${dragAttr}
      onclick="modOpenReader('${did}','${e.id}')">
    <div class="mm-ev-head">
      <i class="mm-dot"></i>
      <span class="mm-ev-title">${esc(e.title) || '（未命名事件）'}</span>
      ${lost ? '<span class="mm-lost-tag">已失去</span>' : ''}
      ${e.exclusive ? '<span class="mm-excl-tag" title="子分支互斥">⑂ 择一</span>' : ''}
      ${nEnt ? `<span class="mm-ent-tag" title="${nEnt} 个条目">☰${nEnt}</span>` : ''}
      ${e.time ? `<span class="mm-ev-time">${esc(e.time)}</span>` : ''}
      ${kids.length ? `<span class="mm-ev-caret" title="折叠/展开子事件" onclick="event.stopPropagation();modToggleFold('${e.id}')">${folded.has(e.id) ? '▸' : '▾'}${kids.length}</span>` : ''}
    </div>
    ${ex ? `<div class="mm-ev-excerpt">${esc(ex)}</div>` : ''}
  </div>`;
}

// ════════════════════════════════════════════════════════════
// 条目（条件 / 结果）
// ════════════════════════════════════════════════════════════
function paragraphs(text) {
  const lines = String(text || '').split(/\r?\n/);
  const out = [];
  lines.forEach(l => {
    const t = l.trim();
    if (t) out.push(`<p>${parseText(esc(t))}</p>`);
    else if (out.length && out[out.length - 1] !== '<div class="rd-gap"></div>') out.push('<div class="rd-gap"></div>');
  });
  return out.join('');
}

/** 只读：条件 → 结果，每条结果可点击复制 */
function entriesRead(did, e) {
  const list = (e.entries || []).map((x, i) => ({ x, i })).filter(({ x }) => x.cond || x.result);
  if (!list.length) return '';
  const inl = t => parseText(esc(t)).replace(/\n/g, '<br>');
  return `<div class="rd-entries">` + list.map(({ x, i }, n) => `
    <div class="rd-entry" onclick="modEntryCopy('${did}','${e.id}','${x.id}')" title="点击复制结果">
      <div class="rd-entry-no">${n + 1}</div>
      <div class="rd-entry-main">
        ${x.cond   ? `<div class="rd-ent-row"><span class="rd-ent-tag cond">条件</span><div>${inl(x.cond)}</div></div>` : ''}
        ${x.result ? `<div class="rd-ent-row"><span class="rd-ent-tag result">结果</span><div>${inl(x.result)}</div></div>` : ''}
      </div>
    </div>`).join('') + `</div>`;
}

/** 可编辑：条目列表（阅读面板和编辑视图共用） */
function entriesEdit(did, e) {
  const cards = (e.entries || []).map((x, i) => `
    <div class="ent-card">
      <div class="ent-head">
        <span class="ent-no">条目 ${i + 1}</span>
        <button class="danger" title="删除此条目" onclick="modEntryDel('${did}','${e.id}','${x.id}')">✕</button>
      </div>
      <label class="ent-lab cond">条件</label>
      <textarea class="ent-ta" placeholder="什么情况下触发…"
        oninput="modEntryUpd('${did}','${e.id}','${x.id}','cond',this.value)">${esc(x.cond)}</textarea>
      <label class="ent-lab result">结果</label>
      <textarea class="ent-ta" placeholder="会发生什么…"
        oninput="modEntryUpd('${did}','${e.id}','${x.id}','result',this.value)">${esc(x.result)}</textarea>
    </div>`).join('');
  return `<div class="ent-list">${cards}
    <button onclick="modEntryAdd('${did}','${e.id}')">＋ 添加条目（条件 / 结果）</button></div>`;
}

// ════════════════════════════════════════════════════════════
// 阅读面板（编辑模式下可直接编辑）
// ════════════════════════════════════════════════════════════
function flatEvents() {
  const out = [];
  curGroups().forEach(d => {
    const rec = l => l.forEach(e => { out.push({ did: d.id, eid: e.id }); rec(e.children || []); });
    rec(d.events);
  });
  return out;
}

function renderReader() {
  const page = document.getElementById('pageModule');
  if (!page) return;
  let el = document.getElementById('modReader');

  if (!reader) { el?.remove(); page.classList.remove('reader-open'); return; }

  const d = dayById(reader.did), f = modFindEv(reader.did, reader.eid);
  if (!d || !f) { reader = null; el?.remove(); page.classList.remove('reader-open'); return; }
  const e = f.ev;
  const lost = lostMap.get(d.id)?.has(e.id);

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
  const crumb = [secName(uiState.modSec), d.title, ...f.path].map(esc).join(' › ');

  const titleBar = edit
    ? `<div class="rd-titlebar rd-titlebar-edit">
         <input type="text" class="rd-in-title" value="${esc(e.title)}" placeholder="事件标题"
           oninput="modEvLive('${d.id}','${e.id}','title',this.value)">
         <div class="rd-edit-row">
           <input type="text" class="rd-in-time" value="${esc(e.time)}" placeholder="时间 / 触发条件"
             oninput="modEvLive('${d.id}','${e.id}','time',this.value)">
           ${lost ? '<span class="mm-lost-tag">🔒 已失去</span>' : ''}
           ${e.done ? '<span class="mm-excl-tag">已完成</span>' : ''}
         </div>
       </div>`
    : `<div class="rd-titlebar">
         <h2 class="${e.done || lost ? 'done' : ''}">${esc(e.title) || '（未命名事件）'}</h2>
         ${lost ? '<span class="rd-time" style="border-color:var(--danger);color:var(--danger)">🔒 已失去</span>' : ''}
         ${e.exclusive ? '<span class="rd-time">⑂ 子分支择一</span>' : ''}
         ${e.time ? `<span class="rd-time">🕐 ${esc(e.time)}</span>` : ''}
       </div>`;

  const hasDetail = String(e.detail || '').trim();
  const readInner = (hasDetail ? paragraphs(e.detail) : '') + entriesRead(d.id, e);

  const bodyHtml = edit
    ? `<div class="rd-body rd-body-edit">
         <label class="ent-lab">描述</label>
         <textarea class="rd-textarea" placeholder="事件描述…（空行分段）"
           oninput="modEvLive('${d.id}','${e.id}','detail',this.value)">${esc(e.detail)}</textarea>
         <label class="ent-lab">条目</label>
         ${entriesEdit(d.id, e)}
       </div>`
    : `<div class="rd-body">${readInner || '<p class="hint">（这个事件还没有详情）</p>'}</div>`;

  el.innerHTML = `
    <div class="rd-head">
      <div class="rd-crumb">${crumb}${edit ? ' <span class="hint">· 编辑中</span>' : ''}</div>
      <button class="rd-close" title="关闭 (Esc)" onclick="modCloseReader()">✕</button>
    </div>
    ${titleBar}
    ${bodyHtml}
    <div class="rd-foot">
      <button ${prev ? '' : 'disabled'} onclick="modReaderStep(-1)">← 上一条</button>
      <span class="rd-pos">${idx + 1} / ${list.length}</span>
      <button ${next ? '' : 'disabled'} onclick="modReaderStep(1)">下一条 →</button>
      <div class="spacer" style="flex:1"></div>
      <button onclick="modCopyEvent('${d.id}','${e.id}')">📋 复制</button>
      <button ${lost && !e.done ? 'disabled' : ''} onclick="modEvDone('${d.id}','${e.id}',${!e.done})">${e.done ? '↩ 取消完成' : lost ? '🔒 已失去' : '✔ 标记完成'}</button>
      ${edit ? `
        <button onclick="modEvAdd('${d.id}','${e.id}')">＋ 子事件</button>
        <button class="${e.exclusive ? 'on' : ''}" title="完成其中一个子事件后，其余子分支变为已失去"
          onclick="modExclusive('${d.id}','${e.id}',${!e.exclusive})">⑂ 子分支择一：${e.exclusive ? '开' : '关'}</button>
        <button class="danger" onclick="modEvDel('${d.id}','${e.id}')">🗑 删除</button>` : ''}
    </div>`;
  const b = el.querySelector('.rd-body');
  if (b) b.scrollTop = keep;
  page.classList.add('reader-open');
}

// ════════════════════════════════════════════════════════════
// 编辑视图（可折叠）
// ════════════════════════════════════════════════════════════
function listHtml(groups) {
  const bar = groups.length ? `<div class="mod-list-bar">
      <span class="hint">▾/▸ 折叠不在编辑的支线，折叠后子事件也会一起收起</span>
      <div class="spacer" style="flex:1"></div>
      <button onclick="modEfoldAll(true)">全部折叠</button>
      <button onclick="modEfoldAll(false)">全部展开</button>
    </div>` : '';
  return `<div class="mod-list">` + bar +
    (groups.length
      ? groups.map(groupHtml).join('')
      : `<p class="hint" style="text-align:center;margin-top:60px">
           「${esc(secName(uiState.modSec))}」还没有内容，点下方按钮新增。<br>
           也可以在工作台「日程推进与事件表」里把某个 Day 归属到这里。</p>`) +
    `<button class="primary" style="align-self:stretch;padding:10px" onclick="modGroupAdd()">＋ 新增条目组</button></div>`;
}

function groupHtml(d) {
  const lost = lostMap.get(d.id);
  const gFold = efold.has(d.id);
  const evs = d.events.length
    ? d.events.map(e => evEditHtml(d.id, e, 0, lost)).join('')
    : '<p class="hint">暂无事件</p>';
  const anyOpen = allEvIds(d.events).some(id => !efold.has(id));

  return `<div class="mod-group">
    <div class="mod-group-head">
      <button class="efold-btn" title="折叠/展开整个条目组" onclick="modEfold('${d.id}')">${gFold ? '▸' : '▾'}</button>
      <input type="text" class="mod-group-title" value="${esc(d.title)}" placeholder="条目组标题"
        oninput="modGroupTitle('${d.id}',this.value)">
      <span class="hint">${d.events.length} 个顶层事件</span>
      <label class="chkrow" style="padding:0" title="完成其中一个事件后，其余顶层事件变为已失去">
        <input type="checkbox" ${d.exclusive ? 'checked' : ''} onchange="modExclusive('${d.id}','',this.checked)">
        <span>⑂ 子分支择一</span>
      </label>
      <div class="spacer" style="flex:1"></div>
      ${d.events.length ? `<button onclick="modEfoldGroup('${d.id}',${anyOpen})">${anyOpen ? '折叠本组事件' : '展开本组事件'}</button>` : ''}
      <select onchange="modGroupMove('${d.id}',this.value)" title="移动到其它板块">
        <option value="">📅 仅日程时间线</option>
        ${MOD_SECTIONS.map(([k, l]) =>
          `<option value="${k}" ${d.section === k ? 'selected' : ''}>📑 ${l}</option>`).join('')}
      </select>
      <button class="danger" onclick="modGroupDel('${d.id}')">删除</button>
    </div>
    ${gFold
      ? `<div class="ev-sum">已折叠 · ${d.events.length} 个顶层事件</div>`
      : `<div class="mod-events">${evs}</div>
         <button onclick="modEvAdd('${d.id}')">＋ 添加事件</button>`}
  </div>`;
}

function evEditHtml(did, e, depth, lost) {
  const isLost = lost.has(e.id);
  const fold   = efold.has(e.id);
  const kidsArr = e.children || [];
  const head = `
      <div class="row" style="display:flex;gap:8px;align-items:center;${fold ? '' : 'margin-bottom:8px'}">
        <button class="efold-btn" title="折叠/展开此事件" onclick="modEfold('${e.id}')">${fold ? '▸' : '▾'}</button>
        <input type="checkbox" style="width:18px;height:18px;cursor:pointer" ${e.done ? 'checked' : ''} ${isLost && !e.done ? 'disabled' : ''}
          onchange="modEvDone('${did}','${e.id}',this.checked)">
        <input type="text" style="width:130px;flex:none" value="${esc(e.time)}" placeholder="时间/触发"
          oninput="modEvUpd('${did}','${e.id}','time',this.value)">
        <input type="text" style="flex:1;font-weight:bold" value="${esc(e.title)}" placeholder="事件标题"
          oninput="modEvUpd('${did}','${e.id}','title',this.value)">
        ${isLost ? '<span class="mm-lost-tag">已失去</span>' : ''}
        ${e.exclusive ? '<span class="mm-excl-tag">⑂ 择一</span>' : ''}
        <button title="添加子事件（显示在导图右侧）" onclick="modEvAdd('${did}','${e.id}')">＋子</button>
        <button class="danger" onclick="modEvDel('${did}','${e.id}')">✕</button>
      </div>`;

  if (fold) {
    const ex = excerpt(e.detail, 80);
    const nEnt = (e.entries || []).length;
    return `<div class="mod-ev-wrap" style="margin-left:${depth ? 22 : 0}px">
      <div class="item folded${e.done ? ' done' : ''}${isLost ? ' lost' : ''}" style="padding:10px 12px;background:var(--card);border:1px solid var(--line);border-radius:8px">
        ${head}
        <div class="ev-sum">${ex ? esc(ex) : '（无描述）'}${nEnt ? ` · ${nEnt} 个条目` : ''}${kidsArr.length ? ` · 含 ${kidsArr.length} 个子事件` : ''}</div>
      </div>
    </div>`;
  }

  const kids = kidsArr.map(k => evEditHtml(did, k, depth + 1, lost)).join('');
  return `<div class="mod-ev-wrap" style="margin-left:${depth ? 22 : 0}px">
    <div class="item${e.done ? ' done' : ''}${isLost ? ' lost' : ''}" style="padding:12px;background:var(--card);border:1px solid var(--line);border-radius:8px">
      ${head}
      <textarea style="width:100%;min-height:90px;box-sizing:border-box;line-height:1.7" placeholder="事件描述..."
        oninput="modEvUpd('${did}','${e.id}','detail',this.value)">${esc(e.detail)}</textarea>
      ${entriesEdit(did, e)}
      <label class="chkrow" style="padding:6px 0 0">
        <input type="checkbox" ${e.exclusive ? 'checked' : ''} onchange="modExclusive('${did}','${e.id}',this.checked)">
        <span>⑂ 子分支择一（完成其中一个子事件后，其余子分支变为已失去）</span>
      </label>
    </div>
    ${kids}
  </div>`;
}

// ════════════════════════════════════════════════════════════
// 操作
// ════════════════════════════════════════════════════════════
export function switchModTab(sec) { uiState.modSec = sec; reader = null; renderModule(); }
export function setModView(v)     { uiState.modView = v; renderModule(); }
export function modGoEdit()       { uiState.modView = 'list'; reader = null; renderModule(); }

// 导图折叠
export function modToggleFold(id) {
  folded.has(id) ? folded.delete(id) : folded.add(id);
  renderModule();
}
export function modFoldAll(v) {
  curGroups().forEach(d => {
    v ? folded.add(d.id) : folded.delete(d.id);
    const rec = l => l.forEach(e => {
      if ((e.children || []).length) v ? folded.add(e.id) : folded.delete(e.id);
      rec(e.children || []);
    });
    rec(d.events);
  });
  renderModule();
}

// 编辑视图折叠
export function modEfold(id) {
  efold.has(id) ? efold.delete(id) : efold.add(id);
  renderModule();
}
export function modEfoldGroup(did, v) {
  const d = dayById(did); if (!d) return;
  allEvIds(d.events).forEach(id => v ? efold.add(id) : efold.delete(id));
  efold.delete(did);
  renderModule();
}
export function modEfoldAll(v) {
  curGroups().forEach(d => {
    allEvIds(d.events).forEach(id => v ? efold.add(id) : efold.delete(id));
    efold.delete(d.id);
  });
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
  folded.delete(reader.did);
  modFindEv(reader.did, reader.eid)?.anc.forEach(id => folded.delete(id));
  renderModule();
  const rb = document.getElementById('modReader')?.querySelector('.rd-body');
  if (rb) rb.scrollTop = 0;
}

export function modCopyEvent(did, eid) {
  const ev = evById(did, eid); if (!ev) return;
  const ents = (ev.entries || []).filter(x => x.cond || x.result)
    .map((x, i) => `${i + 1}. ${x.cond ? '【条件】' + x.cond : ''}${x.cond && x.result ? '\n   ' : ''}${x.result ? '【结果】' + x.result : ''}`);
  const txt = [
    ev.title || '（未命名）',
    ev.time ? `时间：${ev.time}` : '',
    ev.detail ? `\n${ev.detail}` : '',
    ents.length ? '\n' + ents.join('\n') : ''
  ].filter(Boolean).join('\n');
  copyText(txt).then(ok => toast(ok ? '📋 已复制事件内容' : '复制失败'));
}

/** 带团模式：点击单个条目，复制其【结果】 */
export function modEntryCopy(did, eid, nid) {
  const n = evById(did, eid)?.entries?.find(x => x.id === nid); if (!n) return;
  const txt = (n.result || n.cond || '').trim();
  if (!txt) { toast('该条目没有内容'); return; }
  copyText(txt).then(ok => toast(ok ? '📋 已复制结果' : '复制失败'));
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

/** 添加事件；parentEid 有值时添加为其子事件 */
export function modEvAdd(did, parentEid) {
  const d = dayById(did); if (!d) return;
  const ne = { id: uid(), time: '', title: '', detail: '', done: false, children: [], exclusive: false, entries: [] };
  if (parentEid) {
    const p = evById(did, parentEid); if (!p) return;
    (p.children = p.children || []).push(ne);
    folded.delete(parentEid);
    efold.delete(parentEid);
    if (uiState.edit && uiState.modView === 'map') reader = { did, eid: ne.id };
  } else {
    d.events.push(ne);
    efold.delete(did);
  }
  save(); renderModule();
}

export function modEvDel(did, eid) {
  const f = modFindEv(did, eid); if (!f) return;
  if ((f.ev.children || []).length && !confirm('该事件含有子事件，将一并删除。继续？')) return;
  f.list.splice(f.list.indexOf(f.ev), 1);
  if (reader && reader.eid === eid) reader = null;
  save(); renderModule();
}

export function modEvDone(did, eid, v) {
  const f = modFindEv(did, eid); if (!f) return;
  const day = dayById(did);
  const before = lostSet(day);
  if (v && before.has(eid)) { toast('该分支已失去，无法完成'); renderModule(); return; }
  f.ev.done = v;
  const after = lostSet(day);
  if (v && after.size > before.size) toast(`🔒 其余 ${after.size - before.size} 个分支已失去`);
  else if (!v && after.size < before.size) toast('↩ 已恢复被排除的分支');
  save(); renderModule();
}

export function modEvUpd(did, eid, k, v) {
  const e = evById(did, eid); if (!e) return;
  e[k] = v; lazySave();
}

/** 阅读面板里输入：写入数据，同时就地刷新导图节点，不重绘（保持输入焦点） */
export function modEvLive(did, eid, k, v) {
  modEvUpd(did, eid, k, v);
  readerDirty = true;
  const n = document.querySelector(`.mm-event[data-eid="${eid}"]`);
  if (!n) return;
  if (k === 'title') {
    const t = n.querySelector('.mm-ev-title');
    if (t) t.textContent = v || '（未命名事件）';
  } else if (k === 'detail') {
    const x = n.querySelector('.mm-ev-excerpt');
    if (x) x.textContent = excerpt(v);
  } else if (k === 'time') {
    const t = n.querySelector('.mm-ev-time');
    if (t) t.textContent = v;
  }
}

// ── 条目操作 ──
export function modEntryAdd(did, eid) {
  const e = evById(did, eid); if (!e) return;
  (e.entries = e.entries || []).push({ id: uid(), cond: '', result: '' });
  save(); renderModule();
}
export function modEntryDel(did, eid, nid) {
  const e = evById(did, eid); if (!e) return;
  const n = (e.entries || []).find(x => x.id === nid); if (!n) return;
  if ((n.cond || n.result) && !confirm('删除这个条目？')) return;
  e.entries = e.entries.filter(x => x.id !== nid);
  save(); renderModule();
}
export function modEntryUpd(did, eid, nid, k, v) {
  const n = evById(did, eid)?.entries?.find(x => x.id === nid); if (!n) return;
  n[k] = v; lazySave();
}

/** eid 为空表示条目组本身 */
export function modExclusive(did, eid, v) {
  const t = eid ? evById(did, eid) : dayById(did);
  if (!t) return;
  t.exclusive = !!v;
  save(); renderModule();
}

// ── 联动 ──
window.addEventListener('trpg-ui-update', () => {
  if (!isActive()) return;
  const a = document.activeElement;
  if (document.getElementById('modBody')?.contains(a)) return;
  if (document.getElementById('modReader')?.contains(a)) return;
  renderModule();
});
window.addEventListener('trpg-data-loaded',      renderModule);
window.addEventListener('trpg-module-tab-shown', renderModule);

document.addEventListener('focusout', e => {
  if (!readerDirty || !e.target.closest?.('#modReader')) return;
  if (e.relatedTarget) return;
  setTimeout(() => { if (readerDirty && isActive()) renderModule(); }, 50);
});

window.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !reader || !isActive()) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  modCloseReader();
});

Object.assign(window, {
  renderModule, switchModTab, setModView, modGoEdit,
  modToggleFold, modFoldAll, modUnfold,
  modEfold, modEfoldGroup, modEfoldAll,
  modOpenReader, modCloseReader, modReaderStep, modCopyEvent, modEntryCopy,
  modGroupAdd, modGroupTitle, modGroupMove, modGroupDel,
  modEvAdd, modEvDel, modEvDone, modEvUpd, modEvLive, modExclusive,
  modEntryAdd, modEntryDel, modEntryUpd
});
