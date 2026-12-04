// js/card.js — 公共角色卡片与拖拽排序
import { D, esc } from '../data.js';
import { save, remapPlayerReferences } from '../core.js';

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
