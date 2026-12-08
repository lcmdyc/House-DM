// js/ui/autosize.js — 通用 textarea 自动高度
// 空内容 → 一行；有内容 → 撑开到完整显示。
// 用 MutationObserver + 事件委托，面板被重渲染后依然有效。
// 用法：watchAutosize('#pageModule')

const fitted = new WeakSet();

export function fitTextarea(el) {
  if (!(el instanceof HTMLTextAreaElement)) return;
  // 隐藏或折叠时 scrollHeight 为 0，跳过，稍后显示时再算
  if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') return;

  if (!fitted.has(el)) {
    el.rows = 1;
    el.style.resize = 'none';
    el.style.overflowY = 'hidden';
    fitted.add(el);
  }
  el.style.height = 'auto';
  const border = el.offsetHeight - el.clientHeight;
  el.style.height = `${el.scrollHeight + border}px`;
}

export function fitAll(root) {
  root?.querySelectorAll('textarea').forEach(fitTextarea);
}

export function watchAutosize(selector) {
  let frame = null;
  const schedule = () => {
    if (frame != null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      document.querySelectorAll(selector).forEach(fitAll);
    });
  };

  // 输入时立即调整当前框
  document.addEventListener('input', event => {
    if (event.target.matches?.('textarea') && event.target.closest(selector)) {
      fitTextarea(event.target);
    }
  });

  // 面板重渲染（子节点变化）后重新调整
  const root = document.querySelector(selector);
  if (root) {
    new MutationObserver(schedule)
      .observe(root, { childList: true, subtree: true });
  }

  // 切换页签、窗口缩放、字体加载、阅读面板展开改变宽度时重算
  window.addEventListener('resize', schedule);
  window.addEventListener('trpg-tab-changed', schedule);
  window.addEventListener('trpg-module-tab-shown', schedule);
  window.addEventListener('trpg-mode-changed', schedule);
  window.addEventListener('trpg-theme-changed', schedule);
  document.fonts?.ready?.then(schedule);
  schedule();
}
