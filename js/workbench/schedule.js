// js/schedule.js — 日程、事件树、互斥分支与拖拽排序
import { D, esc, newDay, newEvent, dayLabel, MOD_SECTIONS } from '../base/data.js';
import {
  uiState, save, toast, addLog, copyText, parseText,
  createLazySave, findEvent, findEventAnywhere,
  eventStats, lostEventIds, setEventDone, withDayIndexFix
} from '../core.js';

import { ENT_MARK } from '../base/entries.js';
const byId = id => document.getElementById(id);
const lazySave = createLazySave(700);
const dayById = id => D.days.find(day => String(day.id) === String(id));
const sectionLabel = key =>
  MOD_SECTIONS.find(section => section[0] === key)?.[1] || '';

let drag = null;

function validDayIndex(value) {
  const index = Number(value);
  return Number.isInteger(index) && index >= 0 && index < D.days.length
    ? index
    : null;
}

function viewedDay() {
  return D.days[uiState.dayView];
}

function getEvent(id) {
  const day = viewedDay();
  return (day && findEvent(day.id, id)) || findEventAnywhere(id);
}

function keepViewValid() {
  if (validDayIndex(uiState.dayView) === null) {
    uiState.dayView = Math.min(
      Math.max(0, Number(uiState.dayView) || 0),
      Math.max(0, D.days.length - 1)
    );
  }
}

function button(action, label, attributes = '') {
  return `<button type="button" data-schedule-action="${action}"
    ${attributes}>${label}</button>`;
}

// ── 工具栏与弹窗 ──────────────────────────────────────────

export function updateDayBar() {
  const label = dayLabel(D.curDay);
  const dayButton = byId('dayBtn');
  const endButton = byId('endDayBtn');

  if (dayButton) dayButton.textContent = `📅 ${label}`;
  if (endButton) endButton.textContent = `${label} 结束 ▶`;
}

export function openDays() {
  lazySave.flush();
  uiState.dayView = D.curDay;
  renderDays();

  const dialog = byId('dayDlg');
  if (dialog && !dialog.open) dialog.showModal();
}

export function selectScheduleDay(id) {
  const day = dayById(id);
  if (!day) return;

  lazySave.flush();
  uiState.dayView = D.days.indexOf(day);
  renderDays();
}

// ── 左侧导航 ──────────────────────────────────────────────

function renderDayNav() {
  const nav = byId('dayNav');
  if (!nav) return;

  nav.innerHTML = D.days.map((day, index) => {
    const stats = eventStats(day);

    return `<div
      class="item day-card${index === uiState.dayView ? ' on' : ''}${index === D.curDay ? ' cur' : ''}"
      data-schedule-day="${esc(day.id)}"
      data-schedule-drop="day"
      style="padding:10px;cursor:pointer;border-radius:6px">
      <div class="row" style="gap:4px;display:flex;align-items:center">
        ${uiState.edit ? `
          <span class="drag-handle" draggable="true"
            data-schedule-drag="day" data-day-id="${esc(day.id)}"
            title="拖拽排序">⠿</span>` : ''}
        <b style="font-size:13.5px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
          ${esc(dayLabel(index))}
        </b>
        ${day.section ? `
          <span class="badge2" style="font-size:10px;padding:1px 6px">
            ${esc(sectionLabel(day.section))}
          </span>` : ''}
        <span style="font-size:12px;color:var(--mute)">
          ${index === D.curDay ? '🚩' : day.ended ? '✔' : ''}
          ${stats.n ? `${stats.dn}/${stats.n}` : ''}
        </span>
      </div>
    </div>`;
  }).join('') + (uiState.edit
    ? button('day-add', '＋ 新增一天',
        'class="primary" style="margin-top:6px;width:100%"')
    : '');
}

// ── 事件树渲染 ────────────────────────────────────────────

function entriesHtml(event) {
  const entries = (event.entries || [])
    .filter(entry => entry.cond || entry.result);

  if (!entries.length) return '';

  return `<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
    ${entries.map((entry, index) => `
      <div style="border-top:1px dashed var(--line);padding-top:6px;font-size:12px;white-space:pre-wrap;word-break:break-word">
        <b>条目 ${index + 1}</b>
        ${entry.cond ? `<div>${ENT_MARK.cond} ${parseText(esc(entry.cond))}</div>` : ''}
        ${entry.result ? `<div>${ENT_MARK.result} ${parseText(esc(entry.result))}</div>` : ''}
      </div>`).join('')}
  </div>`;
}

function eventHtml(day, event, lost, depth = 0) {
  const excluded = lost.has(event.id);
  const edit = uiState.edit;
  const children = event.children || [];
  const disabled = excluded && !event.done ? 'disabled' : '';

  const dragHandle = edit ? `
    <span class="drag-handle" draggable="true"
      data-schedule-drag="event"
      data-day-id="${esc(day.id)}"
      data-event-id="${esc(event.id)}"
      title="同级事件拖拽排序">⠿</span>` : '';

  const status = `
    ${excluded ? '<span class="badge2">🔒 已失去</span>' : ''}
    ${event.exclusive ? '<span class="badge2">⑂ 子分支择一</span>' : ''}`;

  const head = edit ? `
    <div class="row" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">
      ${dragHandle}
      <input type="checkbox" aria-label="事件完成状态"
        data-schedule-done ${event.done ? 'checked' : ''} ${disabled}>
      <input type="text" style="width:110px;flex:none"
        data-schedule-event-field="time"
        value="${esc(event.time)}" placeholder="时间／触发条件">
      <input type="text" style="flex:1;min-width:100px;font-weight:bold"
        data-schedule-event-field="title"
        value="${esc(event.title)}" placeholder="事件标题">
      ${status}
      ${button('event-child-add', '＋子', 'title="添加子事件"')}
      ${button('event-delete', '✕', 'class="danger" title="删除事件"')}
    </div>
    <textarea style="width:100%;min-height:60px;box-sizing:border-box;resize:vertical"
      data-schedule-event-field="detail"
      placeholder="事件详情…">${esc(event.detail)}</textarea>
    <label class="chkrow" style="padding:6px 0 0">
      <input type="checkbox" data-schedule-exclusive
        ${event.exclusive ? 'checked' : ''}>
      <span>⑂ 子分支择一</span>
    </label>` : `
    <div style="display:flex;gap:12px;justify-content:space-between;align-items:flex-start">
      <div style="flex:1;min-width:0">
        <b style="${event.done ? 'text-decoration:line-through;' : ''}">
          ${esc(event.title || '未命名事件')}
        </b>
        ${status}
        ${event.time ? `<div class="hint">🕐 ${esc(event.time)}</div>` : ''}
        ${event.detail ? `
          <div style="font-size:13px;line-height:1.6;white-space:pre-wrap;word-break:break-word">
            ${parseText(esc(event.detail))}
          </div>` : ''}
      </div>
      <div style="display:flex;gap:6px;flex-shrink:0">
        ${button('event-copy', '📋', 'title="复制事件内容"')}
        ${button('event-toggle',
          event.done ? '↩ 取消' : excluded ? '🔒 已失去' : '✔ 完成',
          disabled)}
      </div>
    </div>`;

  return `<div style="margin-left:${depth ? 18 : 0}px">
    <div class="item${event.done ? ' done' : ''}${excluded ? ' lost' : ''}"
      data-schedule-drop="event"
      data-day-id="${esc(day.id)}"
      data-event-id="${esc(event.id)}"
      style="padding:12px;background:var(--card);border:1px solid var(--line);border-radius:8px">
      ${head}
      ${entriesHtml(event)}
    </div>
    ${children.length ? `
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
        ${children.map(child => eventHtml(day, child, lost, depth + 1)).join('')}
      </div>` : ''}
  </div>`;
}

export function renderDays() {
  keepViewValid();
  renderDayNav();
  updateDayBar();

  const main = byId('dayMain');
  if (!main) return;

  const day = viewedDay();
  if (!day) {
    main.innerHTML = '<p class="hint">暂无日程</p>';
    return;
  }

  const keep = main.scrollTop;
  const index = uiState.dayView;
  const isCurrent = index === D.curDay;
  const edit = uiState.edit;
  const stats = eventStats(day);

  const sectionControl = edit ? `
    <select data-schedule-section title="归属模组事项板块">
      <option value="">📅 仅日程时间线</option>
      ${MOD_SECTIONS.map(([key, label]) => `
        <option value="${key}" ${day.section === key ? 'selected' : ''}>
          📑 ${esc(label)}
        </option>`).join('')}
    </select>` : day.section ? `
    <span class="badge2">📑 ${esc(sectionLabel(day.section))}</span>` : '';

  main.innerHTML = `
    <div data-schedule-view-day="${esc(day.id)}">
      <div class="dayhead" style="flex-wrap:wrap;gap:8px">
        ${edit ? `
          <input type="text" class="nm" data-schedule-day-title
            value="${esc(dayLabel(index))}" placeholder="Day 名称"
            style="width:200px;font-size:16px;font-weight:bold">`
          : `<span class="nm" style="font-size:18px;font-weight:bold">
              ${esc(dayLabel(index))}
            </span>`}
        <span class="badge2">
          ${isCurrent ? '🚩 当前日' : day.ended ? '✔ 已结束' : '未开始'}
        </span>
        ${sectionControl}
        <span class="hint">${stats.dn}/${stats.n} 事件完成</span>
        <div style="flex:1"></div>
        ${isCurrent
          ? button('day-end', `${esc(dayLabel(index))} 结束 ▶`, 'class="primary"')
          : button('day-current', '设为当前日')}
        ${edit && D.days.length > 1
          ? button('day-delete', '删除这一天', 'class="danger"') : ''}
      </div>

      ${edit ? `
        <label class="chkrow">
          <input type="checkbox" data-schedule-day-exclusive
            ${day.exclusive ? 'checked' : ''}>
          <span>⑂ 顶层事件择一</span>
        </label>
        <p class="hint">同级事件可拖拽排序；当／则条目请在“模组事项”中编辑。</p>` : ''}

      <div style="display:flex;flex-direction:column;gap:12px">
        ${day.events.length
          ? day.events.map(event => eventHtml(day, event, stats.lost)).join('')
          : '<p class="hint" style="text-align:center;margin-top:40px">这一天还没有事件</p>'}
      </div>

      ${edit ? button('event-add', '＋ 添加事件',
        'class="primary" style="margin-top:16px;width:100%;padding:10px"') : ''}
    </div>`;

  main.scrollTop = keep;
}

// ── 事件复制 ──────────────────────────────────────────────

export function copyEventDetail(id) {
  const found = getEvent(id);
  if (!found) return;
  const event = found.ev;

  const entries = (event.entries || [])
    .filter(entry => entry.cond || entry.result)
    .map((entry, index) => [
      `${index + 1}.`,
      entry.cond ? `【当】${entry.cond}` : '',
      entry.result ? `【则】${entry.result}` : ''
    ].filter(Boolean).join('\n'));

  const content = [
    event.title || '未命名事件',
    event.time ? `时间：${event.time}` : '',
    event.detail,
    entries.join('\n\n')
  ].filter(Boolean).join('\n\n');

  copyText(content).then(ok =>
    toast(ok ? '📋 已复制事件内容' : '复制失败')
  );
}

// ── 日程操作 ──────────────────────────────────────────────

export function setDayTitle(value, input) {
  const index = validDayIndex(value);
  if (index === null) return;

  D.days[index].title = String(input);
  lazySave();
  renderDayNav();
  updateDayBar();
}

export function setDaySection(value, section) {
  const index = validDayIndex(value);
  if (index === null) return;
  if (section && !MOD_SECTIONS.some(([key]) => key === section)) return;

  D.days[index].section = section;
  lazySave.cancel();
  save();
  renderDays();
}

export function addDay() {
  lazySave.flush();
  D.days.push(newDay(D.days.length));
  uiState.dayView = D.days.length - 1;
  save();
  renderDays();
}

export function delDay() {
  const day = viewedDay();
  if (!day) return;
  if (D.days.length <= 1) return toast('至少保留一个 Day');

  if (!confirm(
    `删除「${dayLabel(uiState.dayView)}」及其全部事件？\n模组事项中的对应条目组也会删除。`
  )) return;

  lazySave.flush();
  withDayIndexFix(() => {
    D.days.splice(D.days.indexOf(day), 1);
  });
  save();
  renderDays();
}

export function setCur(value) {
  const index = validDayIndex(value);
  if (index === null) return;

  lazySave.flush();
  D.curDay = index;
  D.days[index].ended = false;
  uiState.dayView = index;

  addLog('day', `当前进度：${dayLabel(index)}`);
  save();
  renderDays();
  toast(`当前进度：${dayLabel(index)}`);
}

export function endDay() {
  const index = validDayIndex(D.curDay);
  if (index === null) return;
  const day = D.days[index];
  const stats = eventStats(day);
  const unfinished = stats.n - stats.dn;

  if (!confirm(
    `确认结束「${dayLabel(index)}」？` +
    (unfinished ? `\n还有 ${unfinished} 个可用事件未完成（包含子事件）。` : '')
  )) return;

  lazySave.flush();

  const lost = lostEventIds(day);
  // 只顺延未完成的可用顶层事件，整个子树一起移动。
  const candidates = day.events.filter(event =>
    !event.done && !lost.has(event.id)
  );
  const nextDay = D.days[index + 1];
  let carry = false;

  if (candidates.length) {
    if (day.exclusive || nextDay?.exclusive) {
      toast('互斥事件组不自动拆分顺延；未完成事件保留在原日程');
    } else {
      carry = confirm(
        `把 ${candidates.length} 个未完成顶层事件顺延到下一天？\n` +
        '其子事件和当／则条目将完整保留；子树内已完成状态不会重置。'
      );
    }
  }

  const oldLabel = dayLabel(index);
  addLog('day', `—— ${oldLabel} 结束 ——`);
  day.ended = true;

  if (!nextDay) D.days.push(newDay(D.days.length));
  const destination = D.days[index + 1];

  if (carry) {
    const ids = new Set(candidates.map(event => event.id));
    day.events = day.events.filter(event => !ids.has(event.id));
    destination.events.unshift(...candidates);
  }

  destination.ended = false;
  D.curDay = index + 1;
  uiState.dayView = D.curDay;

  save();
  renderDays();
  toast(`「${oldLabel}」已结束，进入「${dayLabel(D.curDay)}」`);
}

// ── 事件操作 ──────────────────────────────────────────────

export function evAdd(parentId) {
  const day = viewedDay();
  if (!day) return;

  const parent = parentId ? findEvent(day.id, parentId)?.ev : null;
  if (parentId && !parent) return;

  lazySave.flush();
  const event = newEvent();
  if (parent) {
    parent.children ??= [];
    parent.children.push(event);
  } else {
    day.events.push(event);
  }

  save();
  renderDays();
}

export function evDel(id) {
  const found = getEvent(id);
  if (!found) return;

  if (!confirm(
    `删除「${found.ev.title || '未命名事件'}」？` +
    ((found.ev.children || []).length ? '\n所有子事件也会删除。' : '')
  )) return;

  lazySave.flush();
  found.list.splice(found.list.indexOf(found.ev), 1);
  save();
  renderDays();
}

export function evUpd(id, field, input) {
  if (!['title', 'time', 'detail'].includes(field)) return;
  const found = getEvent(id);
  if (!found) return;

  found.ev[field] = String(input);
  lazySave();
}

export function evDone(id, value) {
  const found = getEvent(id);
  if (!found) return;

  lazySave.flush();
  if (setEventDone(found.day.id, found.ev.id, !!value)) save();
  renderDays();
}

function setExclusive(day, eventId, value) {
  const target = eventId ? findEvent(day.id, eventId)?.ev : day;
  if (!target) return;

  lazySave.flush();
  target.exclusive = !!value;
  save();
  renderDays();
}

// ── 稳定 ID 排序 ──────────────────────────────────────────

function moveDay(sourceId, targetId, before) {
  const source = dayById(sourceId);
  const target = dayById(targetId);
  if (!source || !target || source === target) return false;

  lazySave.flush();
  withDayIndexFix(() => {
    D.days.splice(D.days.indexOf(source), 1);
    const targetIndex = D.days.indexOf(target);
    D.days.splice(targetIndex + (before ? 0 : 1), 0, source);
  });

  save();
  renderDays();
  return true;
}

function moveSiblingEvent(dayId, sourceId, targetId, before) {
  const day = dayById(dayId);
  if (!day || sourceId === targetId) return false;

  const source = findEvent(day.id, sourceId);
  const target = findEvent(day.id, targetId);
  if (!source || !target) return false;

  if (source.list !== target.list) {
    toast('日程面板只支持同级排序；跨组或调整父子关系请使用模组事项导图');
    return false;
  }

  lazySave.flush();
  source.list.splice(source.list.indexOf(source.ev), 1);
  const targetIndex = source.list.indexOf(target.ev);
  source.list.splice(targetIndex + (before ? 0 : 1), 0, source.ev);

  save();
  renderDays();
  return true;
}

// 保留 side.js 旧版拖拽路由调用的接口。
export function handleScheduleDrop(event, type, targetId, isTop) {
  if (type === 'day') {
    const from = validDayIndex(uiState.dragSourceId);
    const to = validDayIndex(targetId);
    if (from !== null && to !== null) {
      moveDay(D.days[from].id, D.days[to].id, !!isTop);
    }
  } else if (type === 'event') {
    const day = viewedDay();
    if (day) {
      moveSiblingEvent(
        day.id, String(uiState.dragSourceId), String(targetId), !!isTop
      );
    }
  }
}

function clearDragMarks() {
  document.querySelectorAll('[data-schedule-drop]').forEach(element => {
    element.classList.remove('drag-over-top', 'drag-over-bottom', 'dragging');
  });
}

function finishDrag() {
  clearDragMarks();
  drag = null;
}

function matchingDrop(target) {
  const drop = target.closest?.('[data-schedule-drop]');
  if (!drop || !drag || drop.dataset.scheduleDrop !== drag.type) return null;

  if (drag.type === 'event' && drop.dataset.dayId !== String(drag.dayId)) {
    return null;
  }
  return drop;
}

document.addEventListener('dragstart', event => {
  const handle = event.target.closest?.('[data-schedule-drag]');
  if (!handle) return;

  if (!uiState.edit || !event.dataTransfer) {
    event.preventDefault();
    return;
  }

  event.stopPropagation();
  drag = {
    type: handle.dataset.scheduleDrag,
    dayId: handle.dataset.dayId,
    eventId: handle.dataset.eventId
  };

  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(
    'application/x-house-dm-schedule',
    JSON.stringify(drag)
  );
  event.dataTransfer.setData('text/plain', drag.eventId || drag.dayId);
  handle.closest('[data-schedule-drop]')?.classList.add('dragging');
});

document.addEventListener('dragover', event => {
  const target = matchingDrop(event.target);
  if (!target) return;

  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  clearDragMarks();

  const rect = target.getBoundingClientRect();
  target.classList.add(event.clientY < rect.top + rect.height / 2
    ? 'drag-over-top' : 'drag-over-bottom');
});

document.addEventListener('dragleave', event => {
  const target = event.target.closest?.('[data-schedule-drop]');
  if (!target || target.contains(event.relatedTarget)) return;
  target.classList.remove('drag-over-top', 'drag-over-bottom');
});

document.addEventListener('drop', event => {
  const target = matchingDrop(event.target);
  if (!target) return;

  event.preventDefault();
  event.stopPropagation();

  const source = drag;
  const rect = target.getBoundingClientRect();
  const before = event.clientY < rect.top + rect.height / 2;
  const targetDayId = target.dataset.scheduleDay;
  const targetEventId = target.dataset.eventId;
  finishDrag();

  if (!uiState.edit) return;
  if (source.type === 'day') {
    moveDay(source.dayId, targetDayId, before);
  } else {
    moveSiblingEvent(source.dayId, source.eventId, targetEventId, before);
  }
});

document.addEventListener('dragend', finishDrag);
window.addEventListener('blur', finishDrag);

// ── 点击与输入事件委托 ────────────────────────────────────

document.addEventListener('click', event => {
  const target = event.target;
  const actionButton = target.closest?.('[data-schedule-action]');

  if (actionButton) {
    event.preventDefault();
    const action = actionButton.dataset.scheduleAction;
    const card = actionButton.closest('[data-event-id]');
    const eventId = card?.dataset.eventId;

    if (action === 'day-end') return endDay();
    if (action === 'day-current') return setCur(uiState.dayView);
    if (action === 'event-copy') return copyEventDetail(eventId);
    if (action === 'event-toggle') {
      const found = getEvent(eventId);
      if (found) evDone(eventId, !found.ev.done);
      return;
    }

    if (!uiState.edit) return;

    if (action === 'day-add') addDay();
    else if (action === 'day-delete') delDay();
    else if (action === 'event-add') evAdd();
    else if (action === 'event-child-add') evAdd(eventId);
    else if (action === 'event-delete') evDel(eventId);
    return;
  }

  const dayCard = target.closest?.('[data-schedule-day]');
  if (dayCard && !target.closest('input, select, textarea, button, .drag-handle')) {
    selectScheduleDay(dayCard.dataset.scheduleDay);
  }
});

document.addEventListener('input', event => {
  if (!uiState.edit) return;
  const target = event.target;

  if (target.matches?.('[data-schedule-day-title]')) {
    setDayTitle(uiState.dayView, target.value);
  } else if (target.matches?.('[data-schedule-event-field]')) {
    const card = target.closest('[data-event-id]');
    if (card) {
      evUpd(card.dataset.eventId, target.dataset.scheduleEventField, target.value);
    }
  }
});

document.addEventListener('change', event => {
  const target = event.target;
  const card = target.closest?.('[data-event-id]');

  if (target.matches?.('[data-schedule-done]')) {
    if (card) evDone(card.dataset.eventId, target.checked);
    return;
  }

  if (!uiState.edit) return;

  if (target.matches?.('[data-schedule-section]')) {
    setDaySection(uiState.dayView, target.value);
  } else if (target.matches?.('[data-schedule-exclusive]')) {
    const day = viewedDay();
    if (day && card) setExclusive(day, card.dataset.eventId, target.checked);
  } else if (target.matches?.('[data-schedule-day-exclusive]')) {
    const day = viewedDay();
    if (day) setExclusive(day, null, target.checked);
  } else if (target.matches?.(
    '[data-schedule-day-title], [data-schedule-event-field]'
  )) {
    // input 已更新内存；change 时立即保存，减少离开页面丢失的可能。
    lazySave.flush();
  }
});

// ── 更新监听 ──────────────────────────────────────────────

window.addEventListener('trpg-ui-update', () => {
  updateDayBar();
  if (!byId('dayDlg')?.open) return;

  if (byId('dayMain')?.contains(document.activeElement)) {
    renderDayNav();
  } else {
    renderDays();
  }
});

window.addEventListener('trpg-data-loaded', () => {
  lazySave.cancel();
  finishDrag();
  keepViewValid();
  updateDayBar();
  if (byId('dayDlg')?.open) renderDays();
});

window.addEventListener('pagehide', () => lazySave.flush());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') lazySave.flush();
});

Object.assign(window, {
  openDays, renderDays, updateDayBar, selectScheduleDay,
  setDayTitle, setDaySection, addDay, delDay, setCur, endDay,
  evAdd, evDel, evUpd, evDone, copyEventDetail,
  handleScheduleDrop
});

// HOUSE_DM_MODE_SYNC_V1
window.addEventListener('trpg-mode-changed', () => {
  finishDrag();
  updateDayBar();
  // 不调用 openDays，避免把 dayView 重置为当前日。
  if (byId('dayDlg')?.open) renderDays();
});
