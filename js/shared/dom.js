// 公共界面工具：提示、复制、弹窗。
import { byId } from './utils.js';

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
