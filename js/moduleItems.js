// js/moduleItems.js — 模组导图、编辑视图与事件阅读面板
import { D, uid, esc, newDay, newEvent, MOD_SECTIONS } from './data.js';
import {
  uiState, save, toast, parseText, copyText,
  createLazySave, dayById, findEvent, findEventAnywhere,
  flattenEvents, eventStats, lostEventIds, setEventDone,
  withDayIndexFix, breakAttrLogMerge
} from './core.js';

const byId = id => document.getElementById(id);
const folded = new Set();
const efold = new Set();
const lazySave = createLazySave(600);

let reader = null; // { did, eid }

uiState.modView ??= 'map';

const isActive = () => byId('tabModule')?.classList.contains('on');
const secName = key => MOD_SECTIONS.find(([id]) => id === key)?.[1] || '';
const validSection = key => MOD_SECTIONS.some(([id]) => id === key);
const curGroups = () => D.days.filter(day => day.section === uiState.modSec);

function excerpt(value, length = 60) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > length ? text.slice(0, length) + '…' : text;
}

function nodeExcerpt(event) {
  if (String(event.detail || '').trim()) return excerpt(event.detail);
  const entry = (event.entries || []).find(value => value.cond || value.result);
  return entry ? excerpt([
    entry.cond ? `【条件】${entry.cond}` : '',
    entry.result ? `【结果】${entry.result}` : ''
  ].filter(Boolean).join(' ')) : '';
}

function allEvIds(events) {
  return flattenEvents(events || []).map(({ e }) => e.id);
}

function ctx(dayId, eventId = '') {
  return `data-did="${esc(dayId)}"${eventId ? ` data-eid="${esc(eventId)}"` : ''}`;
}

function action(name, label, attrs = '') {
  return `<button type="button" data-mod-action="${name}" ${attrs}>${label}</button>`;
}

function field(name, value, { area = false, attrs = '' } = {}) {
  return area
    ? `<textarea data-mod-field="${name}" ${attrs}>${esc(value)}</textarea>`
    : `<input type="text" data-mod-field="${name}" value="${esc(value)}" ${attrs}>`;
}

function editFocused() {
  const focused = document.activeElement;
  return !!(
    byId('modBody')?.contains(focused) ||
    byId('modReader')?.contains(focused)
  ) && !!focused?.matches?.('input, textarea, select, [contenteditable="true"]');
}

// 与 moduleDrag.js 保持兼容。
export function modFindEv(did, eid) {
  return findEvent(did, eid);
}

export function modUnfold(id) {
  folded.delete(id);
}

const evById = (did, eid) => findEvent(did, eid)?.ev;

function syncReader() {
  if (!reader) return;
  const found = findEvent(reader.did, reader.eid) ||
    findEventAnywhere(reader.eid);

  if (!found || found.day.section !== uiState.modSec) {
    reader = null;
  } else {
    reader.did = found.day.id;
  }
}

function flatCurrentEvents() {
  return curGroups().flatMap(day =>
    flattenEvents(day.events).map(({ e }) => ({
      did: day.id, eid: e.id
    }))
  );
}

// ── 主渲染入口 ────────────────────────────────────────────

export function renderModule() {
  const tabs = byId('modTabs');
  const body = byId('modBody');
  if (!tabs || !body) return;

  if (!validSection(uiState.modSec)) uiState.modSec = 'intro';
  if (!['map', 'list'].includes(uiState.modView)) uiState.modView = 'map';

  const edit = uiState.edit;
  const view = edit ? uiState.modView : 'map';

  tabs.innerHTML = MOD_SECTIONS.map(([key, label]) => {
    const count = D.days.filter(day => day.section === key).length;
    return `<button type="button"
      class="mod-tab${key === uiState.modSec ? ' on' : ''}"
      data-sec="${key}" data-mod-action="tab">
      ${esc(label)}${count ? `<span class="mod-count">${count}</span>` : ''}
    </button>`;
  }).join('') + (edit ? `
    <div class="spacer" style="flex:1"></div>
    <div class="mod-viewsw">
      ${action('view-map', '🗺 导图', `class="${view === 'map' ? 'on' : ''}"`)}
      ${action('view-list', '✏️ 编辑', `class="${view === 'list' ? 'on' : ''}"`)}
    </div>` : '');

  if (view !== 'map') reader = null;
  syncReader();

  const scroll = { x: body.scrollLeft, y: body.scrollTop };
  const groups = curGroups();

  body.innerHTML = view === 'map'
    ? mapHtml(groups, edit)
    : listHtml(groups);

  body.scrollLeft = scroll.x;
  body.scrollTop = scroll.y;
  renderReader();
}

// ── 导图视图 ──────────────────────────────────────────────

function mapHtml(groups, edit) {
  const summary = groups.reduce((total, day) => {
    const stats = eventStats(day);
    total.n += stats.n;
    total.dn += stats.dn;
    return total;
  }, { n: 0, dn: 0 });

  const root = `<div class="mm-node mm-root">
    <div class="mm-root-title">${esc(secName(uiState.modSec))}</div>
    <div class="mm-root-sub">
      ${groups.length} 个条目组 · ${summary.dn}/${summary.n} 事件完成
    </div>
  </div>`;

  const children = groups.length
    ? groups.map(day => {
        const stats = eventStats(day);
        return `<li>${groupNode(day, edit, stats)}</li>`;
      }).join('')
    : `<li><div class="mm-node mm-empty">
        ${edit ? '还没有内容，点上方「＋ 新增条目组」' : '还没有内容'}
      </div></li>`;

  return `<div class="mm-bar">
    <span class="hint">
      点击条目组折叠 · 点击事件打开阅读面板
      ${edit ? ' · 拖拽事件：中部变成子事件，上／下沿排序；条目组可拖到板块页签' : ''}
    </span>
    <div class="spacer" style="flex:1"></div>
    ${action('fold-all', '全部折叠')}
    ${action('unfold-all', '全部展开')}
    ${edit ? action('group-add', '＋ 新增条目组', 'class="primary"') : ''}
  </div>
  <div class="mm">
    <div class="mm-row">
      ${root}
      <div class="mm-children"><ul>${children}</ul></div>
    </div>
  </div>`;
}

function groupNode(day, edit, stats) {
  const fold = folded.has(day.id);
  const count = day.events.length;
  const complete = stats.n > 0 && stats.n === stats.dn;

  const node = `<div class="mm-node mm-group${complete ? ' all-done' : ''}"
    ${ctx(day.id)}
    ${edit ? 'draggable="true" data-drag="group"' : ''}
    data-mod-action="fold-group">
    <span class="mm-caret">${count ? fold ? '▸' : '▾' : '•'}</span>
    <div class="mm-group-main">
      <b>${esc(day.title || '未命名')}
        ${day.exclusive ? '<span class="mm-excl-tag">⑂ 择一</span>' : ''}
      </b>
      <small>${stats.n ? `${stats.dn}/${stats.n}` : '无事件'}</small>
    </div>
    ${edit ? action('go-edit', '✎', 'class="mm-edit" title="在编辑视图修改"') : ''}
  </div>`;

  return `<div class="mm-row">${node}
    ${count && !fold ? `
      <div class="mm-children"><ul>
        ${day.events.map(event => `
          <li>${eventItem(day.id, event, edit, stats.lost)}</li>`).join('')}
      </ul></div>` : ''}
  </div>`;
}

function eventItem(did, event, edit, lost) {
  const children = event.children || [];
  const selected = reader?.did === did && reader?.eid === event.id;
  const excluded = lost.has(event.id);
  const preview = nodeExcerpt(event);

  const node = `<div
    class="mm-node mm-event${event.done ? ' done' : ''}${excluded ? ' lost' : ''}${selected ? ' sel' : ''}"
    ${ctx(did, event.id)}
    ${edit ? 'draggable="true" data-drag="event"' : ''}
    data-mod-action="reader-open">
    <div class="mm-ev-head">
      <i class="mm-dot"></i>
      <span class="mm-ev-title">${esc(event.title || '未命名事件')}</span>
      ${excluded ? '<span class="mm-lost-tag">已失去</span>' : ''}
      ${event.exclusive ? '<span class="mm-excl-tag">⑂ 择一</span>' : ''}
      ${(event.entries || []).length ? `
        <span class="mm-ent-tag">☰${event.entries.length}</span>` : ''}
      <span class="mm-ev-time" ${event.time ? '' : 'hidden'}>${esc(event.time)}</span>
      ${children.length ? `
        <span class="mm-ev-caret" data-mod-action="fold-event"
          title="折叠／展开子事件">
          ${folded.has(event.id) ? '▸' : '▾'}${children.length}
        </span>` : ''}
    </div>
    <div class="mm-ev-excerpt" ${preview ? '' : 'hidden'}>${esc(preview)}</div>
  </div>`;

  return `<div class="mm-row">${node}
    ${children.length && !folded.has(event.id) ? `
      <div class="mm-children"><ul>
        ${children.map(child => `
          <li>${eventItem(did, child, edit, lost)}</li>`).join('')}
      </ul></div>` : ''}
  </div>`;
}

// ── 条件／结果条目 ────────────────────────────────────────

function paragraphs(value) {
  return String(value || '').split(/\r?\n/).map(line =>
    line.trim()
      ? `<p>${parseText(esc(line.trim()))}</p>`
      : '<div class="rd-gap"></div>'
  ).join('');
}

function entriesRead(did, event) {
  const entries = (event.entries || []).filter(entry => entry.cond || entry.result);
  if (!entries.length) return '';

  const inline = value => parseText(esc(value)).replace(/\n/g, '<br>');

  return `<div class="rd-entries">${entries.map((entry, index) => `
    <div class="rd-entry" ${ctx(did, event.id)}
      data-nid="${esc(entry.id)}" data-mod-action="entry-copy"
      role="button" tabindex="0" title="点击复制结果">
      <div class="rd-entry-no">${index + 1}</div>
      <div class="rd-entry-main">
        ${entry.cond ? `
          <div class="rd-ent-row">
            <span class="rd-ent-tag cond">条件</span>
            <div>${inline(entry.cond)}</div>
          </div>` : ''}
        ${entry.result ? `
          <div class="rd-ent-row">
            <span class="rd-ent-tag result">结果</span>
            <div>${inline(entry.result)}</div>
          </div>` : ''}
      </div>
    </div>`).join('')}</div>`;
}

function entriesEdit(did, event) {
  return `<div class="ent-list" ${ctx(did, event.id)}>
    ${(event.entries || []).map((entry, index) => `
      <div class="ent-card" data-nid="${esc(entry.id)}">
        <div class="ent-head">
          <span class="ent-no">条目 ${index + 1}</span>
          ${action('entry-delete', '✕', 'class="danger" title="删除条目"')}
        </div>
        <label class="ent-lab cond">条件</label>
        <textarea class="ent-ta" data-mod-entry-field="cond"
          placeholder="什么情况下触发…">${esc(entry.cond)}</textarea>
        <label class="ent-lab result">结果</label>
        <textarea class="ent-ta" data-mod-entry-field="result"
          placeholder="会发生什么…">${esc(entry.result)}</textarea>
      </div>`).join('')}
    ${action('entry-add', '＋ 添加条目（条件／结果）')}
  </div>`;
}

// ── 阅读面板 ──────────────────────────────────────────────

function renderReader() {
  const page = byId('pageModule');
  if (!page) return;

  let element = byId('modReader');
  const found = reader && findEvent(reader.did, reader.eid);

  if (!found) {
    reader = null;
    element?.remove();
    page.classList.remove('reader-open');
    return;
  }

  const { ev: event, day, path } = found;
  const lost = lostEventIds(day).has(event.id);
  const list = flatCurrentEvents();
  const index = list.findIndex(value =>
    value.did === reader.did && value.eid === reader.eid
  );
  const edit = uiState.edit;

  if (!element) {
    element = document.createElement('aside');
    element.id = 'modReader';
    page.appendChild(element);
  }

  const scroll = element.querySelector('.rd-body')?.scrollTop || 0;
  const crumb = [secName(uiState.modSec), day.title, ...path].map(esc).join(' › ');

  const title = edit ? `
    <div class="rd-titlebar rd-titlebar-edit">
      ${field('title', event.title, {
        attrs: 'class="rd-in-title" placeholder="事件标题"'
      })}
      <div class="rd-edit-row">
        ${field('time', event.time, {
          attrs: 'class="rd-in-time" placeholder="时间／触发条件"'
        })}
        ${lost ? '<span class="mm-lost-tag">🔒 已失去</span>' : ''}
        ${event.done ? '<span class="mm-excl-tag">已完成</span>' : ''}
      </div>
    </div>` : `
    <div class="rd-titlebar">
      <h2 class="${event.done || lost ? 'done' : ''}">
        ${esc(event.title || '未命名事件')}
      </h2>
      ${lost ? '<span class="rd-time">🔒 已失去</span>' : ''}
      ${event.exclusive ? '<span class="rd-time">⑂ 子分支择一</span>' : ''}
      ${event.time ? `<span class="rd-time">🕐 ${esc(event.time)}</span>` : ''}
    </div>`;

  const readContent = paragraphs(event.detail) + entriesRead(day.id, event);

  element.innerHTML = `<div ${ctx(day.id, event.id)}
    style="display:flex;flex-direction:column;flex:1;min-height:0;min-width:0;overflow:hidden">
    <div class="rd-head">
      <div class="rd-crumb">${crumb}${edit ? ' · 编辑中' : ''}</div>
      ${action('reader-close', '✕', 'class="rd-close" title="关闭（Esc）"')}
    </div>
    ${title}
    ${edit ? `
      <div class="rd-body rd-body-edit">
        <label class="ent-lab">描述</label>
        ${field('detail', event.detail, {
          area: true,
          attrs: 'class="rd-textarea" placeholder="事件描述…（空行分段）"'
        })}
        <label class="ent-lab">条目</label>
        ${entriesEdit(day.id, event)}
      </div>` : `
      <div class="rd-body">
        ${readContent || '<p class="hint">这个事件还没有详情</p>'}
      </div>`}
    <div class="rd-foot">
      ${action('reader-prev', '← 上一条', index > 0 ? '' : 'disabled')}
      <span class="rd-pos">${index + 1} / ${list.length}</span>
      ${action('reader-next', '下一条 →', index < list.length - 1 ? '' : 'disabled')}
      <div class="spacer" style="flex:1"></div>
      ${action('event-copy', '📋 复制')}
      ${action('event-toggle',
        event.done ? '↩ 取消完成' : lost ? '🔒 已失去' : '✔ 标记完成',
        lost && !event.done ? 'disabled' : '')}
      ${edit ? `
        ${action('event-child-add', '＋ 子事件')}
        ${action('exclusive-toggle',
          `⑂ 子分支择一：${event.exclusive ? '开' : '关'}`,
          `class="${event.exclusive ? 'on' : ''}"`)}
        ${action('event-delete', '🗑 删除', 'class="danger"')}` : ''}
    </div>
  </div>`;

  const body = element.querySelector('.rd-body');
  if (body) body.scrollTop = scroll;
  page.classList.add('reader-open');
}

// ── 编辑视图 ──────────────────────────────────────────────

function listHtml(groups) {
  return `<div class="mod-list">
    ${groups.length ? `
      <div class="mod-list-bar">
        <span class="hint">折叠暂时不编辑的事件；折叠父事件会收起子事件</span>
        <div class="spacer" style="flex:1"></div>
        ${action('efold-all', '全部折叠')}
        ${action('eunfold-all', '全部展开')}
      </div>
      ${groups.map(groupHtml).join('')}` : `
      <p class="hint" style="text-align:center;margin-top:60px">
        「${esc(secName(uiState.modSec))}」还没有内容。
        也可以在工作台日程中设置 Day 的归属板块。
      </p>`}
    ${action('group-add', '＋ 新增条目组',
      'class="primary" style="align-self:stretch;padding:10px"')}
  </div>`;
}

function groupHtml(day) {
  const fold = efold.has(day.id);
  const lost = lostEventIds(day);
  const anyOpen = allEvIds(day.events).some(id => !efold.has(id));

  return `<div class="mod-group" ${ctx(day.id)}>
    <div class="mod-group-head">
      ${action('efold-group', fold ? '▸' : '▾', 'class="efold-btn"')}
      ${field('group-title', day.title, {
        attrs: 'class="mod-group-title" placeholder="条目组标题"'
      })}
      <span class="hint">${day.events.length} 个顶层事件</span>
      <label class="chkrow" style="padding:0">
        <input type="checkbox" data-mod-exclusive ${day.exclusive ? 'checked' : ''}>
        <span>⑂ 子分支择一</span>
      </label>
      <div class="spacer" style="flex:1"></div>
      ${day.events.length
        ? action(anyOpen ? 'efold-group-events' : 'eunfold-group-events',
            anyOpen ? '折叠本组事件' : '展开本组事件')
        : ''}
      <select data-mod-section title="移动到其他板块">
        <option value="">📅 仅日程时间线</option>
        ${MOD_SECTIONS.map(([key, label]) => `
          <option value="${key}" ${day.section === key ? 'selected' : ''}>
            📑 ${esc(label)}
          </option>`).join('')}
      </select>
      ${action('group-delete', '删除', 'class="danger"')}
    </div>
    ${fold ? `
      <div class="ev-sum">已折叠 · ${day.events.length} 个顶层事件</div>` : `
      <div class="mod-events">
        ${day.events.map(event => evEditHtml(day.id, event, lost)).join('') ||
          '<p class="hint">暂无事件</p>'}
      </div>
      ${action('event-add', '＋ 添加事件')}`}
  </div>`;
}

function evEditHtml(did, event, lost, depth = 0) {
  const fold = efold.has(event.id);
  const excluded = lost.has(event.id);
  const children = event.children || [];

  return `<div class="mod-ev-wrap" ${ctx(did, event.id)}
    style="margin-left:${depth ? 22 : 0}px">
    <div class="item${fold ? ' folded' : ''}${event.done ? ' done' : ''}${excluded ? ' lost' : ''}"
      style="padding:12px;background:var(--card);border:1px solid var(--line);border-radius:8px">
      <div class="row" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">
        ${action('efold-event', fold ? '▸' : '▾', 'class="efold-btn"')}
        <input type="checkbox" data-mod-done ${event.done ? 'checked' : ''}
          ${excluded && !event.done ? 'disabled' : ''}>
        ${field('time', event.time, {
          attrs: 'style="width:130px;flex:none" placeholder="时间／触发"'
        })}
        ${field('title', event.title, {
          attrs: 'style="flex:1;min-width:100px;font-weight:bold" placeholder="事件标题"'
        })}
        ${excluded ? '<span class="mm-lost-tag">已失去</span>' : ''}
        ${event.exclusive ? '<span class="mm-excl-tag">⑂ 择一</span>' : ''}
        ${action('event-child-add', '＋子')}
        ${action('event-delete', '✕', 'class="danger"')}
      </div>

      ${fold ? `
        <div class="ev-sum">
          ${esc(nodeExcerpt(event) || '无描述')}
          · ${(event.entries || []).length} 个条目
          ${children.length ? ` · ${children.length} 个子事件` : ''}
        </div>` : `
        ${field('detail', event.detail, {
          area: true,
          attrs: 'style="width:100%;min-height:90px;box-sizing:border-box;line-height:1.7" placeholder="事件描述…"'
        })}
        ${entriesEdit(did, event)}
        <label class="chkrow" style="padding:6px 0 0">
          <input type="checkbox" data-mod-exclusive
            ${event.exclusive ? 'checked' : ''}>
          <span>⑂ 子分支择一</span>
        </label>`}
    </div>

    ${!fold ? children.map(child =>
      evEditHtml(did, child, lost, depth + 1)
    ).join('') : ''}
  </div>`;
}

// ── 视图、折叠与阅读导航 ──────────────────────────────────

function flushEdits() {
  lazySave.flush();
}

export function switchModTab(section) {
  if (!validSection(section)) return;
  flushEdits();
  if (uiState.modSec !== section) breakAttrLogMerge();
  uiState.modSec = section;
  reader = null;
  renderModule();
}

export function setModView(view) {
  if (!['map', 'list'].includes(view)) return;
  flushEdits();
  uiState.modView = view;
  if (view === 'list') reader = null;
  renderModule();
}

export function modGoEdit() {
  setModView('list');
}

export function modToggleFold(id) {
  flushEdits();
  folded.has(id) ? folded.delete(id) : folded.add(id);
  renderModule();
}

export function modFoldAll(value) {
  flushEdits();
  curGroups().forEach(day => {
    value ? folded.add(day.id) : folded.delete(day.id);
    allEvIds(day.events).forEach(id =>
      value ? folded.add(id) : folded.delete(id)
    );
  });
  renderModule();
}

export function modEfold(id) {
  flushEdits();
  efold.has(id) ? efold.delete(id) : efold.add(id);
  renderModule();
}

export function modEfoldGroup(did, value) {
  const day = dayById(did);
  if (!day) return;
  flushEdits();
  allEvIds(day.events).forEach(id =>
    value ? efold.add(id) : efold.delete(id)
  );
  efold.delete(did);
  renderModule();
}

export function modEfoldAll(value) {
  flushEdits();
  curGroups().forEach(day => {
    allEvIds(day.events).forEach(id =>
      value ? efold.add(id) : efold.delete(id)
    );
    efold.delete(day.id);
  });
  renderModule();
}

export function modOpenReader(did, eid) {
  if (!evById(did, eid)) return;
  flushEdits();
  if (!reader ||
      String(reader.did) !== String(did) ||
      String(reader.eid) !== String(eid)) {
    breakAttrLogMerge();
  }
  reader = { did, eid };
  renderModule();
}

export function modCloseReader() {
  flushEdits();
  reader = null;
  renderModule();
}

export function modReaderStep(step) {
  if (!reader) return;
  const list = flatCurrentEvents();
  const current = list.findIndex(value =>
    value.did === reader.did && value.eid === reader.eid
  );
  const next = list[current + step];
  if (!next) return;

  flushEdits();
  breakAttrLogMerge();
  reader = { ...next };
  folded.delete(reader.did);
  findEvent(reader.did, reader.eid)?.anc.forEach(id => folded.delete(id));
  renderModule();

  const body = byId('modReader')?.querySelector('.rd-body');
  if (body) body.scrollTop = 0;
}

// ── 复制 ──────────────────────────────────────────────────

export function modCopyEvent(did, eid) {
  const event = evById(did, eid);
  if (!event) return;

  const entries = (event.entries || []).filter(entry => entry.cond || entry.result)
    .map((entry, index) => [
      `${index + 1}.`,
      entry.cond ? `【条件】${entry.cond}` : '',
      entry.result ? `【结果】${entry.result}` : ''
    ].filter(Boolean).join('\n'));

  const text = [
    event.title || '未命名事件',
    event.time ? `时间：${event.time}` : '',
    event.detail,
    entries.join('\n\n')
  ].filter(Boolean).join('\n\n');

  copyText(text).then(ok => toast(ok ? '📋 已复制事件内容' : '复制失败'));
}

export function modEntryCopy(did, eid, nid) {
  const entry = evById(did, eid)?.entries?.find(value => value.id === nid);
  if (!entry) return;
  const text = String(entry.result || entry.cond || '').trim();
  if (!text) return toast('该条目没有内容');
  copyText(text).then(ok => toast(ok ? '📋 已复制条目内容' : '复制失败'));
}

// ── 条目组操作 ────────────────────────────────────────────

function commit() {
  // 当前内存已经包含全部编辑结果，不再保留重复保存定时器。
  lazySave.cancel();
  save();
  renderModule();
}

function forgetIds(ids) {
  ids.forEach(id => {
    folded.delete(id);
    efold.delete(id);
  });
}

export function modGroupAdd() {
  if (!uiState.edit) return;
  const day = newDay(D.days.length, uiState.modSec);
  day.title = '新条目';
  D.days.push(day);
  commit();
}

export function modGroupTitle(id, value) {
  if (!uiState.edit) return;
  const day = dayById(id);
  if (!day) return;
  day.title = String(value);
  lazySave();
}

export function modGroupMove(id, section) {
  if (!uiState.edit) return;
  if (section && !validSection(section)) return;
  const day = dayById(id);
  if (!day) return;
  day.section = section;
  commit();
}

export function modGroupDel(id) {
  if (!uiState.edit) return;
  if (D.days.length <= 1) return toast('至少保留一个 Day');
  const day = dayById(id);
  if (!day) return;

  if (!confirm(
    `删除「${day.title || '未命名'}」及其全部事件？\n工作台中的该 Day 也会一并删除。`
  )) return;

  forgetIds([day.id, ...allEvIds(day.events)]);
  withDayIndexFix(() => D.days.splice(D.days.indexOf(day), 1));
  commit();
}

// ── 事件与条目操作 ────────────────────────────────────────

export function modEvAdd(did, parentEid) {
  if (!uiState.edit) return;
  const day = dayById(did);
  if (!day) return;

  const parent = parentEid ? evById(did, parentEid) : null;
  if (parentEid && !parent) return;

  const event = newEvent();
  if (parent) {
    parent.children ??= [];
    parent.children.push(event);
    folded.delete(parentEid);
    efold.delete(parentEid);
    if (uiState.modView === 'map') reader = { did, eid: event.id };
  } else {
    day.events.push(event);
  }

  folded.delete(did);
  efold.delete(did);
  commit();
}

export function modEvDel(did, eid) {
  if (!uiState.edit) return;
  const found = findEvent(did, eid);
  if (!found) return;

  if (!confirm(
    `删除「${found.ev.title || '未命名事件'}」？` +
    ((found.ev.children || []).length ? '\n子事件也会一并删除。' : '')
  )) return;

  const ids = [found.ev.id, ...allEvIds(found.ev.children)];
  forgetIds(ids);
  if (reader && ids.includes(reader.eid)) reader = null;
  found.list.splice(found.list.indexOf(found.ev), 1);
  commit();
}

export function modEvDone(did, eid, value) {
  if (!setEventDone(did, eid, !!value)) {
    renderModule();
    return;
  }
  commit();
}

export function modEvUpd(did, eid, fieldName, value) {
  if (!uiState.edit || !['title', 'time', 'detail'].includes(fieldName)) return;
  const event = evById(did, eid);
  if (!event) return;
  event[fieldName] = String(value);
  lazySave();
}

function updateMapNode(did, eid) {
  const event = evById(did, eid);
  if (!event) return;

  // 不把存档 ID 拼成 CSS 选择器。
  const node = Array.from(document.querySelectorAll('.mm-event[data-eid]'))
    .find(element =>
      element.dataset.did === String(did) &&
      element.dataset.eid === String(eid)
    );
  if (!node) return;

  const title = node.querySelector('.mm-ev-title');
  const time = node.querySelector('.mm-ev-time');
  const preview = node.querySelector('.mm-ev-excerpt');

  if (title) title.textContent = event.title || '未命名事件';
  if (time) {
    time.textContent = event.time;
    time.hidden = !event.time;
  }
  if (preview) {
    const text = nodeExcerpt(event);
    preview.textContent = text;
    preview.hidden = !text;
  }
}

export function modEvLive(did, eid, fieldName, value) {
  modEvUpd(did, eid, fieldName, value);
  updateMapNode(did, eid);
}

export function modEntryAdd(did, eid) {
  if (!uiState.edit) return;
  const event = evById(did, eid);
  if (!event) return;
  event.entries ??= [];
  event.entries.push({ id: uid(), cond: '', result: '' });
  commit();
}

export function modEntryDel(did, eid, nid) {
  if (!uiState.edit) return;
  const event = evById(did, eid);
  const entry = event?.entries?.find(value => value.id === nid);
  if (!entry) return;

  if ((entry.cond || entry.result) && !confirm('删除这个条目？')) return;
  event.entries.splice(event.entries.indexOf(entry), 1);
  commit();
}

export function modEntryUpd(did, eid, nid, fieldName, value) {
  if (!uiState.edit || !['cond', 'result'].includes(fieldName)) return;
  const entry = evById(did, eid)?.entries?.find(item => item.id === nid);
  if (!entry) return;

  entry[fieldName] = String(value);
  lazySave();
  updateMapNode(did, eid);
}

export function modExclusive(did, eid, value) {
  if (!uiState.edit) return;
  const target = eid ? evById(did, eid) : dayById(did);
  if (!target) return;

  target.exclusive = !!value;
  commit();
}

// ── 事件委托 ──────────────────────────────────────────────

function binding(element) {
  return {
    did: element.closest('[data-did]')?.dataset.did,
    eid: element.closest('[data-eid]')?.dataset.eid,
    nid: element.closest('[data-nid]')?.dataset.nid
  };
}

function inModule(element) {
  return !!element.closest?.('#pageModule');
}

document.addEventListener('click', event => {
  const element = event.target.closest?.('[data-mod-action]');
  if (!element || !inModule(element)) return;

  event.preventDefault();
  event.stopPropagation();

  const { did, eid, nid } = binding(element);
  const name = element.dataset.modAction;

  switch (name) {
    case 'tab': return switchModTab(element.dataset.sec);
    case 'view-map': return setModView('map');
    case 'view-list':
    case 'go-edit': return modGoEdit();
    case 'fold-group': return modToggleFold(did);
    case 'fold-event': return modToggleFold(eid);
    case 'fold-all': return modFoldAll(true);
    case 'unfold-all': return modFoldAll(false);
    case 'efold-group': return modEfold(did);
    case 'efold-event': return modEfold(eid);
    case 'efold-all': return modEfoldAll(true);
    case 'eunfold-all': return modEfoldAll(false);
    case 'efold-group-events': return modEfoldGroup(did, true);
    case 'eunfold-group-events': return modEfoldGroup(did, false);
    case 'reader-open': return modOpenReader(did, eid);
    case 'reader-close': return modCloseReader();
    case 'reader-prev': return modReaderStep(-1);
    case 'reader-next': return modReaderStep(1);
    case 'event-copy': return modCopyEvent(did, eid);
    case 'entry-copy': return modEntryCopy(did, eid, nid);
    case 'group-add': return modGroupAdd();
    case 'group-delete': return modGroupDel(did);
    case 'event-add': return modEvAdd(did);
    case 'event-child-add': return modEvAdd(did, eid);
    case 'event-delete': return modEvDel(did, eid);
    case 'entry-add': return modEntryAdd(did, eid);
    case 'entry-delete': return modEntryDel(did, eid, nid);
    case 'event-toggle': {
      const target = evById(did, eid);
      if (target) modEvDone(did, eid, !target.done);
      return;
    }
    case 'exclusive-toggle': {
      const target = evById(did, eid);
      if (target) modExclusive(did, eid, !target.exclusive);
      return;
    }
  }
});

document.addEventListener('input', event => {
  const element = event.target;
  if (!inModule(element) || !uiState.edit) return;
  const { did, eid, nid } = binding(element);

  if (element.matches?.('[data-mod-entry-field]')) {
    modEntryUpd(did, eid, nid, element.dataset.modEntryField, element.value);
  } else if (element.matches?.('[data-mod-field]')) {
    const name = element.dataset.modField;
    if (name === 'group-title') modGroupTitle(did, element.value);
    else modEvLive(did, eid, name, element.value);
  }
});

document.addEventListener('change', event => {
  const element = event.target;
  if (!inModule(element)) return;
  const { did, eid } = binding(element);

  if (element.matches?.('[data-mod-done]')) {
    modEvDone(did, eid, element.checked);
  } else if (element.matches?.('[data-mod-exclusive]')) {
    modExclusive(did, eid || '', element.checked);
  } else if (element.matches?.('[data-mod-section]')) {
    modGroupMove(did, element.value);
  } else if (element.matches?.('[data-mod-field], [data-mod-entry-field]')) {
    flushEdits();
  }
});

document.addEventListener('focusout', event => {
  if (!event.target.matches?.('[data-mod-field], [data-mod-entry-field]')) return;
  if (!inModule(event.target)) return;

  // 延迟到焦点转移完成，不阻断随后发生的按钮点击。
  setTimeout(() => {
    if (isActive() && !editFocused()) {
      flushEdits();
      renderModule();
    }
  }, 0);
});

document.addEventListener('keydown', event => {
  const entry = event.target.closest?.('[data-mod-action="entry-copy"]');
  if (entry && inModule(entry) &&
      (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    entry.click();
  }
});

window.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !reader || !isActive()) return;
  if (document.activeElement?.matches?.('input, textarea, select')) return;
  event.preventDefault();
  modCloseReader();
});

// ── 数据与界面联动 ────────────────────────────────────────

window.addEventListener('trpg-ui-update', () => {
  if (isActive() && !editFocused()) renderModule();
});

window.addEventListener('trpg-data-loaded', () => {
  // 远端载入新对象后，不再保留针对旧对象的保存定时器。
  lazySave.cancel();
  renderModule();
});

window.addEventListener('trpg-module-tab-shown', renderModule);
window.addEventListener('pagehide', flushEdits);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushEdits();
});

Object.assign(window, {
  renderModule, switchModTab, setModView, modGoEdit,
  modFindEv, modUnfold,
  modToggleFold, modFoldAll,
  modEfold, modEfoldGroup, modEfoldAll,
  modOpenReader, modCloseReader, modReaderStep,
  modCopyEvent, modEntryCopy,
  modGroupAdd, modGroupTitle, modGroupMove, modGroupDel,
  modEvAdd, modEvDel, modEvDone, modEvUpd, modEvLive, modExclusive,
  modEntryAdd, modEntryDel, modEntryUpd
});

// HOUSE_DM_MODE_SYNC_V1
window.addEventListener('trpg-mode-changed', () => {
  // renderModule 内部保留 folded / efold / 当前 reader。
  // 不调用 modOpenReader，因此不会重置当前事件。
  renderModule();
});
