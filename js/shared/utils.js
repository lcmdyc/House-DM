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
