// js/ui/autosize.js — 全站 textarea 自动高度（唯一入口）
// 空内容 = 一行；有内容 = 撑开到完整显示。
// 范围只在 SCOPE 里维护；样式由 CSS 的 textarea[data-autosize] 统一控制。
// 用镜像文本框测高，真实文本框不会先塌缩，滚动位置不会跳动。

const SCOPE = [
  '#pageModule',   // 模组事项：编辑视图 + 阅读面板
  '#pageLibrary',  // 对象库：玩家背景／NPC／关系图谱
  '#side',         // 工作台：房间侧栏
  '#entitySide',   // 工作台：实体侧栏
  '#dayDlg'        // 日程弹窗
];
const SCOPE_CSS = SCOPE.join(',');
const TEXTAREAS = SCOPE.map(s => `${s} textarea`).join(',');

const prepared = new WeakSet();
let mirror = null;

function getMirror() {
  if (mirror?.isConnected) return mirror;
  mirror = document.createElement('textarea');
  mirror.setAttribute('aria-hidden', 'true');
  mirror.tabIndex = -1;
  mirror.rows = 1;
  mirror.style.cssText =
    'position:absolute;left:-9999px;top:0;height:0;min-height:0;' +
    'visibility:hidden;overflow:hidden;resize:none;pointer-events:none;';
  document.body.append(mirror);
  return mirror;
}

function measure(el) {
  const cs = getComputedStyle(el);
  const box = getMirror();
  const props = [
    'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing',
    'lineHeight', 'textIndent', 'textTransform', 'wordBreak',
    'overflowWrap', 'whiteSpace', 'tabSize',
    'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight',
    'borderTopWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderRightWidth'
  ];
  props.forEach(p => { box.style[p] = cs[p]; });
  box.style.boxSizing = 'border-box';
  box.style.width = `${el.offsetWidth}px`;
  box.value = el.value;
  const border = (parseFloat(cs.borderTopWidth) || 0) +
    (parseFloat(cs.borderBottomWidth) || 0);
  return Math.ceil(box.scrollHeight + border);
}

export function fitTextarea(el) {
  if (!(el instanceof HTMLTextAreaElement)) return;

  if (!prepared.has(el)) {
    prepared.add(el);
    el.rows = 1;
    el.setAttribute('data-autosize', '');   // 交给 CSS 取消固定高度与拖拽手柄
  }
  // 隐藏页签里没有尺寸，跳过；显示时由页签事件再算
  if (!el.getClientRects().length) return;
  el.style.height = `${measure(el)}px`;
}

export function fitAll() {
  document.querySelectorAll(TEXTAREAS).forEach(fitTextarea);
}

let started = false;

export function initAutosize() {
  if (started) return;
  started = true;

  let frame = null;
  const schedule = () => {
    if (frame != null) return;
    frame = requestAnimationFrame(() => { frame = null; fitAll(); });
  };

  document.addEventListener('input', event => {
    const el = event.target;
    if (el instanceof HTMLTextAreaElement && el.closest(SCOPE_CSS)) fitTextarea(el);
  });

  // 只关心「新增了文本框」或「弹窗开关」，自己改 style 不会触发
  const hasTextarea = node => node.nodeType === 1 &&
    (node.matches('textarea') || !!node.querySelector('textarea'));
  new MutationObserver(records => {
    if (records.some(r => r.type === 'attributes' ||
        [...r.addedNodes].some(hasTextarea))) schedule();
  }).observe(document.body, {
    childList: true, subtree: true,
    attributes: true, attributeFilter: ['open']
  });

  [
    'resize', 'trpg-tab-changed', 'trpg-lib-tab-changed',
    'trpg-module-tab-shown', 'trpg-mode-changed', 'trpg-theme-changed'
  ].forEach(name => window.addEventListener(name, schedule));
  document.fonts?.ready?.then(schedule);
  schedule();
}
