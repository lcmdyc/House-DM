// 合并自：components/characterCard.js, components/characterDetail.js
// 由 reorganize.py 生成：原模块已合并，导入路径已更新。

import { D, esc } from '../base/data.js';
import { save, remapPlayerReferences, roomSel, copyHtml, copyListHtml } from '../core.js';

// ═══════ 源自 js/components/characterCard.js ═══════
// js/card.js — 公共角色卡片与拖拽排序

const DRAG_FORMAT = 'application/x-house-dm-card';
const CONTROL_SELECTOR = 'button, input, select, textarea, a';

let activeDrag = null;
let controlPointerCard = null;

// ════════════════════════════════════════════════════════════
// 1. 公共角色排序
// ════════════════════════════════════════════════════════════

export function moveEntityCard(type, sourceId, targetId, after = false) {
  if (String(sourceId) === String(targetId)) return false;

  if (type === 'player') {
    const from = Number(sourceId);
    const target = Number(targetId);
    const count = D.players.length;

    if (
      !Number.isInteger(from) ||
      !Number.isInteger(target) ||
      from < 0 || from >= count ||
      target < 0 || target >= count
    ) {
      return false;
    }

    // 用旧索引描述新顺序，随后生成“旧索引 → 新索引”的映射。
    const order = Array.from({ length: count }, (_, index) => index);
    order.splice(from, 1);

    const targetPosition = order.indexOf(target);
    order.splice(targetPosition + (after ? 1 : 0), 0, from);

    if (order.every((oldIndex, newIndex) => oldIndex === newIndex)) {
      return false;
    }

    const players = D.players.slice();
    const backgrounds = D.bg.slice();

    D.players.splice(0, count, ...order.map(index => players[index]));
    D.bg.splice(0, count, ...order.map(index => backgrounds[index]));

    remapPlayerReferences(new Map(
      order.map((oldIndex, newIndex) => [oldIndex, newIndex])
    ));

    save();
    return true;
  }

  if (type === 'npc') {
    const from = D.npcs.findIndex(npc =>
      String(npc.id) === String(sourceId)
    );
    const target = D.npcs.findIndex(npc =>
      String(npc.id) === String(targetId)
    );

    if (from < 0 || target < 0) return false;

    const order = D.npcs.slice();
    const [moved] = order.splice(from, 1);
    const targetPosition = order.findIndex(npc =>
      String(npc.id) === String(targetId)
    );

    order.splice(targetPosition + (after ? 1 : 0), 0, moved);

    if (order.every((npc, index) => npc === D.npcs[index])) {
      return false;
    }

    // NPC 使用稳定 ID，排序不需要重映射引用。
    D.npcs.splice(0, D.npcs.length, ...order);
    save();
    return true;
  }

  return false;
}

// ════════════════════════════════════════════════════════════
// 2. 拖拽公共处理
// ════════════════════════════════════════════════════════════

function clearDropMarks() {
  document.querySelectorAll(
    '[data-entity-card].drag-over-top, [data-entity-card].drag-over-bottom'
  ).forEach(card => {
    card.classList.remove('drag-over-top', 'drag-over-bottom');
  });
}

function finishDrag() {
  clearDropMarks();

  if (activeDrag?.element) {
    activeDrag.element.style.opacity = '';
  }

  activeDrag = null;
  controlPointerCard = null;
}

function readDragData(event) {
  if (activeDrag) {
    return { type: activeDrag.type, id: activeDrag.id };
  }

  try {
    const serialized = event.dataTransfer?.getData(DRAG_FORMAT);
    if (!serialized) return null;

    const payload = JSON.parse(serialized);
    if (!['player', 'npc'].includes(payload?.type)) return null;
    if (payload.id === undefined || payload.id === null) return null;

    return payload;
  } catch (error) {
    console.warn('无效的角色拖拽数据：', error);
    return null;
  }
}

export function onCardDragStart(event, type, id) {
  const card = event.target.closest?.('[data-entity-card]');

  if (
    !card ||
    !event.dataTransfer ||
    card === controlPointerCard ||
    event.target.closest?.(CONTROL_SELECTOR)
  ) {
    event.preventDefault();
    return;
  }

  event.stopPropagation();

  activeDrag = { type, id, element: card };
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(
    DRAG_FORMAT,
    JSON.stringify({ type, id })
  );
  // 保留纯文本格式，方便浏览器显示拖拽内容。
  event.dataTransfer.setData('text/plain', String(id));

  card.style.opacity = '0.5';
}

export function onCardDragEnd() {
  finishDrag();
}

export function onCardDrop(event, targetType, targetId) {
  const payload = readDragData(event);
  if (!payload || payload.type !== targetType) return;

  event.preventDefault();
  event.stopPropagation();

  const card = event.currentTarget?.matches?.('[data-entity-card]')
    ? event.currentTarget
    : event.target.closest?.('[data-entity-card]');

  const rect = card?.getBoundingClientRect();
  const after = rect
    ? event.clientY > rect.top + rect.height / 2
    : false;

  // 保存会重新渲染卡片，先清除旧 DOM 的拖拽状态。
  finishDrag();

  moveEntityCard(
    payload.type,
    payload.id,
    targetId,
    after
  );
}

// ════════════════════════════════════════════════════════════
// 3. 卡片 HTML
// ════════════════════════════════════════════════════════════

function safeColor(value) {
  // 当前角色颜色来自颜色选择器，支持三位和六位十六进制颜色。
  return /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(String(value))
    ? String(value)
    : '#888888';
}

function translucentColor(color, opacity = 0.14) {
  let hex = color.slice(1);
  if (hex.length === 3) {
    hex = [...hex].map(char => char + char).join('');
  }

  const number = parseInt(hex, 16);
  return `rgba(${number >> 16},${(number >> 8) & 255},${number & 255},${opacity})`;
}

// 仅兼容旧业务模块生成的回调代码，不接受用户输入作为代码。
const legacyHandler = (name, source) =>
  source ? `${name}="${esc(source)}"` : '';

function actionButton({
  title,
  text,
  callback,
  danger = false,
  dead = false
}) {
  const handler = callback
    ? `event.stopPropagation();${callback}`
    : 'event.stopPropagation()';

  return `<button type="button"
    class="${danger ? 'danger' : ''}"
    title="${esc(title)}"
    aria-label="${esc(title)}"
    style="padding:2px 6px;font-size:11px;${dead
      ? 'background:rgba(217,83,79,.15);border-color:var(--danger);color:var(--danger);'
      : ''}"
    ${legacyHandler('onclick', handler)}>
    ${text}
  </button>`;
}

export function renderEntityCard({
  id,
  dragType,
  name = '',
  color,
  badge = '',
  disposition = '',
  roomId = '',
  isDead = false,
  isSelected = false,
  rooms = [],
  onSelect = '',
  onRoomChange = '',
  onDuplicate = '',
  onDelete = '',
  onToggleDead = ''
}) {
  const resolvedColor = safeColor(color);

  const roomOptions =
    '<option value="">📍 未定位</option>' +
    rooms.map(room => `
      <option value="${esc(room.id)}"
        ${room.id === roomId ? 'selected' : ''}>
        ${esc(room.name || '未命名')}
      </option>`
    ).join('');

  return `<div
    class="npc-card${isSelected ? ' sel' : ''}${isDead ? ' dead' : ''}"
    data-entity-card
    data-card-type="${esc(dragType)}"
    data-card-id="${esc(id)}"
    draggable="true"
    style="border-left:4px solid ${resolvedColor};padding:6px 8px;margin-bottom:6px;gap:6px;${isDead ? 'opacity:.6;' : ''}"
    ${legacyHandler('onclick', onSelect)}>

    <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;min-width:0">
      <div class="nc-name"
        title="${esc(name)}"
        style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px">
        ${esc(name || '未命名')}${isDead ? ' 💀' : ''}
      </div>

      <div style="display:flex;align-items:center;gap:4px;flex-shrink:0">
        ${disposition ? `
          <span class="hint">${esc(disposition)}</span>` : ''}
        ${badge ? `
          <span style="background:${translucentColor(resolvedColor)};color:${resolvedColor};padding:1px 4px;border-radius:3px;font-size:11px">
            ${esc(badge)}
          </span>` : ''}
      </div>
    </div>

    <div style="display:flex;align-items:center;gap:4px;min-width:0">
      <select
        aria-label="${esc(name || '角色')}所在房间"
        style="flex:1;min-width:0;width:0;font-size:11px;padding:2px"
        onclick="event.stopPropagation()"
        ${legacyHandler('onchange', onRoomChange)}>
        ${roomOptions}
      </select>

      ${actionButton({
        title: isDead ? '取消死亡' : '标记死亡',
        text: '💀',
        callback: onToggleDead,
        dead: isDead
      })}

      ${actionButton({
        title: '复制',
        text: '⧉',
        callback: onDuplicate
      })}

      ${actionButton({
        title: '删除',
        text: '✕',
        callback: onDelete,
        danger: true
      })}
    </div>
  </div>`;
}

// ════════════════════════════════════════════════════════════
// 4. 事件委托
// ════════════════════════════════════════════════════════════

document.addEventListener('pointerdown', event => {
  controlPointerCard = event.target.closest?.(CONTROL_SELECTOR)
    ? event.target.closest?.('[data-entity-card]')
    : null;
}, true);

document.addEventListener('pointerup', () => {
  controlPointerCard = null;
}, true);

document.addEventListener('pointercancel', () => {
  controlPointerCard = null;
}, true);

document.addEventListener('dragstart', event => {
  const card = event.target.closest?.('[data-entity-card]');
  if (!card) return;

  onCardDragStart(
    event,
    card.dataset.cardType,
    card.dataset.cardId
  );
});

document.addEventListener('dragover', event => {
  const card = event.target.closest?.('[data-entity-card]');
  if (!card || !activeDrag) return;
  if (card.dataset.cardType !== activeDrag.type) return;

  event.preventDefault();
  event.stopPropagation();
  event.dataTransfer.dropEffect = 'move';

  clearDropMarks();

  if (String(card.dataset.cardId) === String(activeDrag.id)) return;

  const rect = card.getBoundingClientRect();
  const after = event.clientY > rect.top + rect.height / 2;
  card.classList.add(after ? 'drag-over-bottom' : 'drag-over-top');
});

document.addEventListener('dragleave', event => {
  const card = event.target.closest?.('[data-entity-card]');
  if (!card || card.contains(event.relatedTarget)) return;

  card.classList.remove('drag-over-top', 'drag-over-bottom');
});

document.addEventListener('drop', event => {
  const card = event.target.closest?.('[data-entity-card]');
  if (!card) return;

  onCardDrop(
    event,
    card.dataset.cardType,
    card.dataset.cardId
  );
});

document.addEventListener('dragend', finishDrag);
window.addEventListener('blur', finishDrag);

Object.assign(window, {
  onCardDragStart,
  onCardDragEnd,
  onCardDrop,
  moveEntityCard
});

// ═══════ 源自 js/components/characterDetail.js ═══════
// 玩家与 NPC 共用的详情展示组件。
// 仅生成 HTML，业务修改仍由原业务模块处理。

const validColor = value =>
  /^#[0-9a-f]{6}$/i.test(String(value)) ? value : '#888888';

function fieldControl(field, value, {
  edit = true, textarea = false, live = false
} = {}) {
  const attrs = `data-detail-field="${field}"${live ? ' data-detail-live' : ''}`;
  return textarea
    ? `<textarea class="u-textarea" ${attrs}
        ${edit ? '' : 'disabled'}>${esc(value)}</textarea>`
    : `<input ${attrs} value="${esc(value)}" ${edit ? '' : 'disabled'}>`;
}

function listEditor(key, list, edit) {
  if (!edit) return copyListHtml(list || []);

  return (list || []).map((value, index) => `
    <div class="u-row" style="align-items:flex-start">
      <textarea class="u-input" rows="2"
        style="flex:1;resize:vertical;min-height:36px"
        data-detail-list="${key}" data-detail-index="${index}">${esc(value)}</textarea>
      <button type="button" class="u-del-btn"
        data-detail-action="list-remove"
        data-detail-list="${key}" data-detail-index="${index}">✕</button>
    </div>`).join('');
}

function listAddButton(key, edit) {
  return edit ? `<button type="button" class="u-btn-sm"
    data-detail-action="list-add" data-detail-list="${key}">＋ 添加</button>` : '';
}

function textAttrsEditor(list, edit) {
  return (list || []).map((attr, index) => edit ? `
    <div class="u-text-attr-row">
      <input class="u-input" placeholder="类目" value="${esc(attr.label)}"
        data-detail-text-field="label" data-detail-index="${index}"
        style="width:70px;font-weight:bold;padding:4px 6px">
      <textarea class="u-textarea" placeholder="内容…"
        data-detail-text-field="val" data-detail-index="${index}"
        style="flex:1;min-height:28px;padding:4px 6px">${esc(attr.val)}</textarea>
      <button type="button" class="u-del-btn"
        data-detail-action="text-remove" data-detail-index="${index}">✕</button>
    </div>` : `
    <div class="u-field" style="margin-bottom:8px">
      <label>${esc(attr.label || '未命名类目')}</label>${copyHtml(attr.val)}
    </div>`).join('');
}

export function renderEntityDetailHtml({
  entityType, idx, entityId,
  name = '', gender = '', hoLabel = '身份类型', hoVal = '',
  disposition = '', color = '#888888', roomId = '',
  identity = '', skills = [], goals = [], dmNote = '', textAttrs = [],
  numAttrsHtml = '', itemsHtml = '', col3Html = '', isEdit = true
}) {
  const isPlayer = entityType === 'player';
  // 兼容当前 npc.js 只传 idx 的接口，但事件绑定保存稳定 NPC ID。
  const id = isPlayer ? idx : entityId ?? D.npcs[idx]?.id;
  const entity = isPlayer
    ? D.bg[idx]
    : D.npcs.find(npc => String(npc.id) === String(id));

  const disabled = isEdit ? '' : 'disabled';
  const descriptionField = isPlayer ? 'identity' : 'desc';

  const hoControl = isPlayer
    ? fieldControl('ho', hoVal, { edit: isEdit, live: true })
    : `<select data-detail-field="category" ${disabled}>
        ${[['npc', 'NPC'], ['monster', '怪物'], ['other', '其他']]
          .map(([value, label]) => `
            <option value="${value}" ${value === hoVal ? 'selected' : ''}>
              ${label}
            </option>`).join('')}
      </select>`;

  const thirdColumn = isPlayer ? `
    <div class="detail-section preset">
      <div class="detail-section-head">
        <span>🎒 线索/道具栏</span><span class="ds-badge">可发给玩家</span>
      </div>
      ${itemsHtml}
    </div>` : col3Html;

  return `<div data-entity-detail
    data-detail-type="${isPlayer ? 'player' : 'npc'}"
    data-detail-id="${esc(id)}"
    style="display:flex;flex-direction:column;flex:1;min-height:0;min-width:0;overflow:hidden">

    <div class="detail-info-bar">
      <input type="color" data-detail-field="color" data-detail-live
        value="${validColor(color)}" ${disabled}
        style="width:28px;height:28px;padding:2px;border:none;border-radius:50%;cursor:pointer;background:none;flex:none">

      <div class="ib-field" style="min-width:110px">
        <label>${isPlayer ? '角色姓名(PC)' : '姓名'}</label>
        ${fieldControl('name', name, { edit: isEdit, live: true })}
      </div>

      <div class="ib-field" style="min-width:60px">
        <label>性别</label>
        ${fieldControl('gender', gender, { edit: isEdit })}
      </div>

      <div class="ib-field" style="min-width:90px">
        <label>${esc(hoLabel)}</label>${hoControl}
      </div>

      <div class="ib-field" style="min-width:60px">
        <label>立场</label>
        ${fieldControl('disposition', disposition, { edit: isEdit })}
      </div>

      ${isPlayer ? `<div class="ib-field" style="min-width:60px;max-width:80px">
        <label title="地图房间卡上的棋子文字；留空则用玩家标签首字">棋子字</label>
        <input data-detail-field="chip" maxlength="2"
          value="${esc(entity?.chip ?? '')}"
          placeholder="${esc([...String(D.players[idx] ?? '').trim()][0] || '?')}"
          ${disabled}>
      </div>` : ''}

      <div class="ib-sep"></div>
      <div class="ib-field" style="min-width:130px">
        <label>当前所在房间</label>
        <select data-detail-room>${roomSel(roomId)}</select>
      </div>

      <div class="ib-actions">
        <button type="button" data-detail-action="dead">
          ${entity?.dead ? '✅ 取消死亡' : '💀 标记死亡'}
        </button>
        <button type="button" data-detail-action="duplicate">⧉ 复制</button>
      </div>
    </div>

    <div class="detail-3col">
      <div class="detail-col">
        <div class="detail-section preset">
          <div class="detail-section-head">
            <span>📋 模组预设</span><span class="ds-badge">注意甄别哪些可直接发送给玩家</span>
          </div>

          <div class="u-field">
            <label>${isPlayer ? '身份背景' : '外观与描述'}</label>
            ${isEdit
              ? fieldControl(descriptionField, identity, { textarea: true })
              : copyHtml(identity)}
          </div>

          <div class="u-field">
            <label>技能/道具 ${listAddButton('skills', isEdit)}</label>
            ${listEditor('skills', skills, isEdit)}
          </div>

          <div class="u-field">
            <label>角色目的 ${listAddButton('goals', isEdit)}</label>
            ${listEditor('goals', goals, isEdit)}
          </div>
        </div>

        <div class="detail-section normal">
          <div class="detail-section-head"><span>📊 数值属性</span></div>
          ${numAttrsHtml}
        </div>
      </div>

      <div class="detail-col">
        <div class="detail-section dm-only">
          <div class="detail-section-head">
            <span>🔒 DM 专属</span><span class="ds-badge">不发给玩家</span>
          </div>
          <div class="u-field">
            <label>DM 备注</label>
            ${isEdit
              ? fieldControl('dmNote', dmNote, { textarea: true })
              : copyHtml(dmNote, '暂无备注')}
          </div>
        </div>

        <div class="detail-section normal">
          <div class="detail-section-head">
            <span>📝 文本属性</span>
            ${isEdit ? `<button type="button" class="u-btn-sm"
              data-detail-action="text-add">＋ 添加</button>` : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${textAttrsEditor(textAttrs, isEdit)}
          </div>
        </div>
      </div>

      <div class="detail-col">${thirdColumn}</div>
    </div>
  </div>`;
}
