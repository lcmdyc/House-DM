// 合并自：shared/utils.js, shared/dom.js, shared/npcAttributes.js
// 由 reorganize.py 生成：原模块已合并，导入路径已更新。

// ═══════ 源自 js/shared/utils.js ═══════
// 公共纯工具
export const uid = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[char]);


export const byId = id => document.getElementById(id);
export const sameId = (a, b) => String(a) === String(b);
export const clone = value => JSON.parse(JSON.stringify(value));
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const own = (object, key) =>
  Object.prototype.hasOwnProperty.call(object, key);
export const obj = value =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
export const text = value => String(value ?? '');

export function safeColor(value, fallback = '#888888') {
  const source = String(value);
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(source)
    ? source : fallback;
}

export function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

// ═══════ 源自 js/shared/dom.js ═══════
// 公共界面工具：提示、复制、弹窗。

let toastTimer = null;

export function toast(message) {
  const element = byId('toast');
  if (!element) return;
  element.textContent = String(message ?? '');
  element.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('show'), 1800);
}


export async function copyText(value) {
  const text = String(value ?? '');
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (error) {
    console.warn('Clipboard API 失败，尝试兼容方式：', error);
  }

  // 弹窗打开时，把 textarea 放在弹窗内，避免焦点受模态限制。
  const parent = document.querySelector('dialog[open]') || document.body;
  const previousFocus = document.activeElement;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  parent.appendChild(textarea);
  textarea.focus();
  textarea.select();

  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (error) {
    console.warn('兼容复制失败：', error);
  } finally {
    textarea.remove();
    if (previousFocus?.isConnected) {
      previousFocus.focus?.({ preventScroll: true });
    }
  }
  return ok;
}


export function showDialog(id) {
  const dialog = byId(id);
  if (dialog && !dialog.open) dialog.showModal();
}

// ═══════ 源自 js/shared/npcAttributes.js ═══════
// HOUSE_DM_NPC_ATTRIBUTE_SCOPES_V1


export function syncNpcGlobalAttrs(npc, definitions = []) {
  if (!Array.isArray(npc.attrs)) npc.attrs = [];
  const definitionsById = new Map(
    definitions.map(attr => [String(attr.id), attr])
  );

  // 定义不存在时，保留数值并降为专属，不静默丢失数据。
  for (const attr of npc.attrs) {
    if (attr.globalId == null) continue;
    const definition = definitionsById.get(String(attr.globalId));
    if (!definition) {
      delete attr.globalId;
      continue;
    }
    attr.name = definition.name;
    attr.show = definition.show !== false;
  }

  for (const definition of definitions) {
    if (npc.attrs.some(attr =>
      attr.globalId != null && sameId(attr.globalId, definition.id)
    )) continue;

    // 每个 NPC 的实例 ID 独立；复制时保留实例与全局定义关联。
    npc.attrs.push({
      id: uid(), globalId: definition.id,
      name: definition.name, val: 0,
      show: definition.show !== false
    });
  }
  return npc;
}
