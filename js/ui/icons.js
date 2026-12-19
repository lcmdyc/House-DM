// HOUSE_DM_ICONS_V1
// js/ui/icons.js — 用 Remix Icon（https://remixicon.com/）统一取代界面 emoji
// 机制：扫描 DOM 文本节点，把映射表里的 emoji 换成 <hdm-ico class="ri-xxx">；
//       <option>、title / placeholder / aria-label 里不能放图标，直接去掉 emoji。
// 新增图标只需改下面的 ICONS 表（值为 remixicon 的类名去掉 ri- 前缀）。

export const ICONS = {
  '🎲': 'dice-line',
  '✏': 'pencil-line',
  '👁': 'eye-line',
  '🌙': 'moon-line',
  '🔗': 'link',
  '📦': 'box-3-line',
  '❓': 'question-line',
  '💾': 'save-line',
  '📂': 'folder-open-line',
  '📅': 'calendar-line',
  '👥': 'group-line',
  '🎒': 'briefcase-line',
  '📜': 'file-list-3-line',
  '📖': 'book-open-line',
  '📑': 'bookmark-3-line',
  '🗃': 'archive-line',
  '🎬': 'movie-line',
  '⚙': 'settings-3-line',
  '🔄': 'refresh-line',
  '🖨': 'printer-line',
  '⬇': 'download-2-line',
  '⬆': 'upload-2-line',
  '📋': 'clipboard-line',
  '📌': 'pushpin-line',
  '🔒': 'lock-line',
  '🔓': 'lock-unlock-line',
  '🗺': 'map-2-line',
  '🕸': 'mind-map',
  '👾': 'ghost-line',
  '🧑': 'user-line',
  '👹': 'bug-line',
  '💀': 'skull-line',
  '✅': 'checkbox-circle-line',
  '✨': 'sparkling-2-line',
  '🎉': 'sparkling-line',
  '🚩': 'flag-line',
  '✔': 'check-line',
  '🎭': 'user-voice-line',
  '🚪': 'door-open-line',
  '🚶': 'walk-line',
  '🧩': 'puzzle-line',
  '📊': 'bar-chart-box-line',
  '📝': 'edit-box-line',
  '💬': 'chat-3-line',
  '📡': 'broadcast-line',
  '🟢': 'checkbox-blank-circle-fill',
  '⚡': 'flashlight-line',
  '🕐': 'time-line',
  '🎨': 'palette-line',
  '🔢': 'list-ordered',
  '☁': 'cloud-line',
  '⚠': 'error-warning-line',
  '🗑': 'delete-bin-line',
  '📄': 'file-text-line',
  '✍': 'quill-pen-line',
  '⏳': 'hourglass-line',
  '📍': 'map-pin-line',
  '📥': 'inbox-line',
  '👋': 'emotion-happy-line',
  '❌': 'close-circle-line',
  '✖': 'close-line',
  '🛠': 'tools-line',
  '🔔': 'notification-3-line',
  '🖼': 'image-line'
};

// 这些区域里的文字是用户内容或可编辑内容，不转换，避免改写用户数据
const SKIP = [
  'textarea', 'input', 'select', '[contenteditable]', '[data-keep-emoji]',
  '.hbp-paper', '.u-copy-text', '.rd-body', '.rd-entry-main', '.rd-titlebar',
  '.mm-ev-title', '.mm-ev-excerpt', '.mm-group-main',
  '.marker-bar-btn', '.map-marker', '.chip', '.npc-chip', '.as'
].join(',');

const KEYS = Object.keys(ICONS).sort((a, b) => b.length - a.length);
const MAP_SRC = '(' + KEYS.join('|') + ')\\uFE0F?';
const MAP_RE = new RegExp(MAP_SRC, 'gu');
const HAS_RE = new RegExp(MAP_SRC, 'u');
// 其余 emoji（不能放图标的位置）：保留 ▶ ↔ 等文字符号
const STRIP_RE = /(?![\u25B6\u2194\u2195\u00A9\u00AE])\p{Extended_Pictographic}\uFE0F?[ \t]?/gu;
const STRIP_TEST = /(?![\u25B6\u2194\u2195\u00A9\u00AE])\p{Extended_Pictographic}(?!\uFE0E)/u;
const ATTRS = ['title', 'placeholder', 'aria-label'];

export function iconHtml(emoji) {
  const key = String(emoji).replace(/\uFE0F/g, '');
  return ICONS[key]
    ? '<hdm-ico class="ri-' + ICONS[key] + ' house-ico" aria-hidden="true"></hdm-ico>'
    : emoji;
}

export function stripEmoji(text) {
  return String(text ?? '').replace(STRIP_RE, '');
}

function makeIcon(key) {
  const el = document.createElement('hdm-ico');
  el.className = 'ri-' + ICONS[key] + ' house-ico';
  el.setAttribute('aria-hidden', 'true');
  return el;
}

function convertText(node) {
  const parent = node.parentElement;
  if (!parent) return;
  const tag = parent.tagName;
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'TITLE') return;
  const text = node.nodeValue;
  if (!text) return;

  if (tag === 'OPTION' || tag === 'OPTGROUP') {
    const cleaned = text.replace(STRIP_RE, '');
    if (cleaned !== text) node.nodeValue = cleaned.replace(/^\s+/, '');
    return;
  }
  if (!HAS_RE.test(text)) return;
  if (parent.closest(SKIP)) return;

  const frag = document.createDocumentFragment();
  let last = 0;
  for (const m of text.matchAll(MAP_RE)) {
    if (m.index > last) frag.append(text.slice(last, m.index));
    frag.append(makeIcon(m[1]));
    last = m.index + m[0].length;
  }
  if (last < text.length) frag.append(text.slice(last));
  node.replaceWith(frag);
}

function stripAttrs(el) {
  if (!el.getAttribute) return;
  for (const name of ATTRS) {
    const value = el.getAttribute(name);
    if (value && STRIP_TEST.test(value)) {
      el.setAttribute(name, value.replace(STRIP_RE, '').trim());
    }
  }
}

export function scanIcons(root = document.body) {
  if (!root) return;
  if (root.nodeType === 3) return convertText(root);
  if (root.nodeType !== 1) return;
  const tag = root.tagName;
  if (tag === 'SCRIPT' || tag === 'STYLE') return;

  stripAttrs(root);
  root.querySelectorAll('[title],[placeholder],[aria-label]').forEach(stripAttrs);

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
  nodes.forEach(convertText);
}

function injectStyle() {
  if (document.getElementById('houseDmIconStyle')) return;
  const style = document.createElement('style');
  style.id = 'houseDmIconStyle';
  style.textContent =
    'hdm-ico.house-ico{display:inline-block;font-size:1.12em;line-height:1;' +
    'vertical-align:-.16em;font-style:normal;font-weight:normal}';
  document.head.append(style);
}

let started = false;
export function initIcons() {
  if (started || !document.body) return;
  started = true;
  injectStyle();
  scanIcons(document.body);

  // 之后所有动态渲染（innerHTML / textContent / toast）都在绘制前被转换
  new MutationObserver(records => {
    for (const r of records) {
      if (r.type === 'characterData') convertText(r.target);
      else if (r.type === 'attributes') stripAttrs(r.target);
      else r.addedNodes.forEach(n => scanIcons(n));
    }
  }).observe(document.body, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ATTRS
  });
}

window.houseDmIcons = { ICONS, iconHtml, stripEmoji, scanIcons };

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initIcons, { once: true });
} else {
  initIcons();
}
