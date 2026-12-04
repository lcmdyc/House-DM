// HOUSE_DM_ATTR_SUM_SCROLL_V2
import { sameId } from './shared/utils.js';

// js/wheel.js — 玩家、NPC、专属属性的统一数值调整
import { D, pname, pcolor } from './data.js';
import { save, toast, addAttrLog } from './core.js';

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

function numericValue(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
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
