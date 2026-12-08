// 合并自：components/attributes.js, wheel.js
// 由 reorganize.py 生成：原模块已合并，导入路径已更新。

import { esc, D, pname, pcolor } from '../base/data.js';
import { sameId } from '../base/utils.js';
import { save, toast, addAttrLog } from '../core.js';

// ═══════ 源自 js/components/attributes.js ═══════
// js/attr.js — 公共属性展示与编辑组件

// ════════════════════════════════════════════════════════════
// 1. 公共组件工具
// ════════════════════════════════════════════════════════════

const visibleAttrs = attrs =>
  (Array.isArray(attrs) ? attrs : []).filter(attr => attr.show !== false);

function valueOf(attr, values) {
  return values ? (values[attr.id] ?? 0) : (attr.val ?? 0);
}

function numericValue(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function bindingHtml(type, entityId, attrId) {
  return `data-attr-type="${esc(type)}"
    data-entity-id="${esc(entityId)}"
    data-attr-id="${esc(attrId)}"`;
}

function callbackHtml(updateFn, deleteFn, index) {
  return `data-attr-index="${index}"
    data-attr-update="${esc(updateFn || '')}"
    data-attr-delete="${esc(deleteFn || '')}"`;
}

// ════════════════════════════════════════════════════════════
// 2. 快捷栏属性展示
// ════════════════════════════════════════════════════════════

export function renderAttrChips(type, entityId, attrs, values = null) {
  return visibleAttrs(attrs).map(attr => {
    const value = valueOf(attr, values);
    const isZero = Number.isFinite(Number(value)) && Number(value) === 0;

    return `<span class="${isZero ? 'z' : ''}"
      ${bindingHtml(type, entityId, attr.id)}
      data-attr-wheel
      title="${esc(attr.name)}（滚轮增减）">
      <i>${esc(attr.name)}</i><b>${esc(value)}</b>
    </span>`;
  }).join('');
}

// ════════════════════════════════════════════════════════════
// 3. 统一数值控件
// ════════════════════════════════════════════════════════════

export function renderAttrNumber(type, entityId, attr, values = null) {
  const binding = bindingHtml(type, entityId, attr.id);
  const value = numericValue(valueOf(attr, values));

  return `<div class="u-num-ctrl"
  ${binding} data-attr-wheel data-wheel-control
  title="${esc(attr.name)}（滚轮增减）">
    <button type="button" ${binding} data-attr-step="-1"
      aria-label="${esc(attr.name)}减少1">−</button>
    <input type="text" inputmode="decimal"
      ${binding} data-attr-value data-attr-wheel
      value="${esc(value)}"
      aria-label="${esc(attr.name)}数值"
      title="${esc(attr.name)}（滚轮增减）">
    <button type="button" ${binding} data-attr-step="1"
      aria-label="${esc(attr.name)}增加1">＋</button>
  </div>`;
}

// ════════════════════════════════════════════════════════════
// 4. 通用属性行
// ════════════════════════════════════════════════════════════

// updateFn / deleteFn 是全局函数名称，不是 JavaScript 源代码。
// updateFn(entityId, index, field, value)
// deleteFn(entityId, index)
//
// onStructureChange 可选：增删后需要重绘时调用的全局函数名称。
export function renderNumAttrRows({
  type,
  entityId,
  attrs = [],
  values = null,
  isEdit = true,
  updateFn = '',
  deleteFn = '',
  showVisibility = false,
  onStructureChange = '',
  emptyText = '暂无属性',
  sourceIndices = null
}) {
  if (!attrs.length) {
    return `<p class="hint">${esc(emptyText)}</p>`;
  }

  return attrs.map((attr, index) => {
    const binding = bindingHtml(type, entityId, attr.id);
    const callbacks = callbackHtml(
      updateFn, deleteFn, sourceIndices?.[index] ?? index
    );

    return `<div class="u-row attr-editor-row"
      ${binding} ${callbacks}
      data-attr-refresh="${esc(onStructureChange)}"
      style="min-width:0;flex-wrap:wrap">
      <input type="text" class="u-input attr-name"
        data-attr-field="name"
        value="${esc(attr.name)}"
        placeholder="属性名"
        aria-label="属性名"
        style="flex:1;min-width:70px;width:0"
        ${isEdit && updateFn ? '' : 'disabled'}>

      ${renderAttrNumber(type, entityId, attr, values)}

      ${isEdit && showVisibility && updateFn ? `
        <label class="hint"
          style="display:flex;align-items:center;gap:4px;cursor:pointer">
          <input type="checkbox" data-attr-field="show"
            ${attr.show !== false ? 'checked' : ''}>
          侧栏显示
        </label>` : ''}

      ${isEdit && deleteFn ? `
        <button type="button" class="u-del-btn"
          data-attr-remove
          aria-label="删除${esc(attr.name)}"
          title="删除此属性">✕</button>` : ''}
    </div>`;
  }).join('');
}

// 兼容旧接口；值调整统一走 wheel.js，名称/显示状态仍调用业务回调。
export function renderAttrEditRows(
  type,
  entityId,
  attrs,
  updateFnName,
  delFnName
) {
  return renderNumAttrRows({
    type,
    entityId,
    attrs: attrs || [],
    updateFn: updateFnName,
    deleteFn: delFnName,
    showVisibility: true,
    emptyText: '暂无属性，点击＋添加'
  });
}

// ════════════════════════════════════════════════════════════
// 5. 事件委托
// ════════════════════════════════════════════════════════════

function getBinding(element) {
  return {
    type: element.dataset.attrType,
    entityId: element.dataset.entityId,
    attrId: element.dataset.attrId
  };
}

function invokeGlobal(name, ...args) {
  // 只接受明确的全局函数名，不使用 eval 或 Function。
  if (!name || !/^[A-Za-z_$][\w$]*$/.test(name)) return false;
  const callback = window[name];
  if (typeof callback !== 'function') {
    console.warn(`属性组件回调不存在：${name}`);
    return false;
  }
  callback(...args);
  return true;
}

// HOUSE_DM_ATTR_WHEEL_FIX_V1
document.addEventListener('wheel', event => {
  // 保留浏览器缩放操作。
  if (event.ctrlKey || event.metaKey) return;

  const target = event.target.closest?.('[data-attr-wheel]');
  if (!target || !event.deltaY) return;

  const { type, entityId, attrId } = getBinding(target);
  if (!type || entityId == null || attrId == null) return;

  // 仅阻止属性控件内的默认滚动，不影响其他位置。
  event.preventDefault();
  event.stopPropagation();

  onWheelAdj(event, type, entityId, attrId);
}, { passive: false, capture: true });

document.addEventListener('click', event => {
  const step = event.target.closest?.('[data-attr-step]');
  if (step) {
    event.preventDefault();
    event.stopPropagation();

    const { type, entityId, attrId } = getBinding(step);
    onWheelAdj(
      { isUp: Number(step.dataset.attrStep) > 0 },
      type,
      entityId,
      attrId
    );
    return;
  }

  const remove = event.target.closest?.('[data-attr-remove]');
  if (!remove) return;

  event.preventDefault();
  event.stopPropagation();

  const row = remove.closest('.attr-editor-row');
  if (!row) return;

  const { entityId } = getBinding(row);
  const index = Number(row.dataset.attrIndex);

  if (invokeGlobal(row.dataset.attrDelete, entityId, index)) {
    invokeGlobal(row.dataset.attrRefresh);
  }
});

document.addEventListener('change', event => {
  const target = event.target;

  if (target.matches?.('[data-attr-value]')) {
    event.stopPropagation();
    const { type, entityId, attrId } = getBinding(target);
    setAttrValue(type, entityId, attrId, target.value);
    return;
  }

  if (!target.matches?.('[data-attr-field]')) return;

  const row = target.closest('.attr-editor-row');
  if (!row) return;

  event.stopPropagation();

  const field = target.dataset.attrField;
  const value = field === 'show' ? target.checked : target.value;
  const { entityId } = getBinding(row);

  invokeGlobal(
    row.dataset.attrUpdate,
    entityId,
    Number(row.dataset.attrIndex),
    field,
    value
  );
});

// ═══════ 源自 js/wheel.js ═══════
// HOUSE_DM_ATTR_SUM_SCROLL_V2

// js/wheel.js — 玩家、NPC、专属属性的统一数值调整

// ════════════════════════════════════════════════════════════
// 1. 属性定位
// ════════════════════════════════════════════════════════════

function resolveAttr(type, entityId, attrId) {
  if (type === 'player') {
    const index = Number(entityId);
    const bg = D.bg[index];
    const attr = D.cardCfg.attrs.find(value => sameId(value.id, attrId));
    if (!bg?.card?.vals || !attr) return null;

    return {
      subject: D.bg[index],
      attribute: attr,
      name: attr.name,
      owner: pname(index),
      color: pcolor(index),
      read: () => bg.card.vals[attrId],
      write: value => { bg.card.vals[attrId] = value; }
    };
  }

  if (type === 'preset') {
    const index = Number(entityId);
    const attr = D.bg[index]?.presetAttrs?.find(value => sameId(value.id, attrId));
    if (!attr) return null;

    return {
      subject: D.bg[index],
      attribute: attr,
      name: attr.name,
      owner: pname(index),
      color: pcolor(index),
      read: () => attr.val,
      write: value => { attr.val = value; }
    };
  }

  if (type === 'npc') {
    // 兼容旧存档中数值型 NPC ID，以及内联事件传入的字符串 ID。
    const npc = D.npcs.find(value => String(value.id) === String(entityId));
    const attr = npc?.attrs?.find(value => sameId(value.id, attrId));
    if (!attr) return null;

    return {
      subject: npc,
      attribute: attr,
      name: attr.name,
      owner: `[NPC]${npc.name}`,
      color: npc.color || '#b27cd8',
      read: () => attr.val,
      write: value => { attr.val = String(value); }
    };
  }

  return null;
}


// ════════════════════════════════════════════════════════════
// 2. 输入框同步
// ════════════════════════════════════════════════════════════

// 后续属性组件使用 data 属性。
// 迁移期间同时兼容原页面的 onwheel 内联事件。
function getInputBinding(input) {
  if (input.dataset.attrType) {
    return {
      type: input.dataset.attrType,
      entityId: input.dataset.entityId,
      attrId: input.dataset.attrId
    };
  }

  const source = input.getAttribute('onwheel') || '';
  const match = source.match(
    /(?:window\.)?onWheelAdj\s*\(\s*event\s*,\s*['"]([^'"]+)['"]\s*,\s*(?:['"]([^'"]+)['"]|(\d+))\s*,\s*['"]([^'"]+)['"]/
  );

  return match ? {
    type: match[1],
    entityId: match[2] ?? match[3],
    attrId: match[4]
  } : null;
}

export function syncAttrInputs(type, entityId, attrId, value) {
  document.querySelectorAll(
    'input[data-attr-type], input[onwheel]'
  ).forEach(input => {
    const binding = getInputBinding(input);
    if (
      binding?.type === type &&
      String(binding.entityId) === String(entityId) &&
      sameId(binding.attrId, attrId)
    ) {
      input.value = String(value);
    }
  });
}

// ════════════════════════════════════════════════════════════
// 3. 统一调整与直接设值
// ════════════════════════════════════════════════════════════

// 返回 true 表示修改成功；false 表示未修改。
// HOUSE_DM_UI_COMPLETE_FIX_V1
let attrValueUpdateDepth = 0;
export function isAttrValueUpdating() {
  return attrValueUpdateDepth > 0;
}

export function setAttrValue(type, entityId, attrId, value) {
  const attr = resolveAttr(type, entityId, attrId);
  if (!attr) return false;

  const parsed = Number(value);
  const current = numericValue(attr.read());

  if (!Number.isFinite(parsed)) {
    toast('请输入有效数值');
    syncAttrInputs(type, entityId, attrId, current);
    return false;
  }

  const next = Math.max(0, parsed);

  if (next === current) {
    syncAttrInputs(type, entityId, attrId, current);
    return false;
  }

  attr.write(next);

  addAttrLog({
    kind: type,
    entityId,
    attrId,
    subject: attr.subject,
    attribute: attr.attribute,
    owner: attr.owner,
    name: attr.name,
    color: attr.color,
    before: current,
    after: next
  });

  // 先更新现有输入框，再保存；保存事件可能重建部分 DOM。
  syncAttrInputs(type, entityId, attrId, next);
  attrValueUpdateDepth++;
  try {
    save();
  } finally {
    attrValueUpdateDepth--;
  }
  return true;
}

export function adjustAttr(type, entityId, attrId, delta) {
  const attr = resolveAttr(type, entityId, attrId);
  const change = Number(delta);
  if (!attr || !Number.isFinite(change) || change === 0) return false;

  return setAttrValue(
    type,
    entityId,
    attrId,
    numericValue(attr.read()) + change
  );
}

// 保留旧版业务模块使用的导出名称。
export const adjPlayerAttr = (index, attrId, delta) =>
  adjustAttr('player', index, attrId, delta);

export const adjNpcAttr = (id, attrId, delta) =>
  adjustAttr('npc', id, attrId, delta);

export const adjPresetAttr = (index, attrId, delta) =>
  adjustAttr('preset', index, attrId, delta);

// ════════════════════════════════════════════════════════════
// 4. 滚轮 / 加减按钮入口
// ════════════════════════════════════════════════════════════

export function onWheelAdj(event, type, entityId, attrId) {
  // 按钮可能只传入 { isUp: true/false }，不能直接调用事件方法。
  event?.preventDefault?.();
  event?.stopPropagation?.();

  let delta;

  if (typeof event?.isUp === 'boolean') {
    delta = event.isUp ? 1 : -1;
  } else {
    const movement = Number(event?.deltaY);
    if (!Number.isFinite(movement) || movement === 0) return false;
    delta = movement < 0 ? 1 : -1;
  }

  return adjustAttr(type, entityId, attrId, delta);
}

Object.assign(window, {
  onWheelAdj,
  adjustAttr,
  setAttrValue,
  syncAttrInputs,
  adjPlayerAttr,
  adjNpcAttr,
  adjPresetAttr
});
