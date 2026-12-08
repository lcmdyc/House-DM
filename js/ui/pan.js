// js/ui/pan.js — 通用「网格画布拖拽平移」工具
// 用事件委托绑定，容器内容被重渲染后依然有效。
// 当前由模组导图使用；工作台地图（map.js）也可迁移到这里。

const BASE_SKIP =
  'button, input, select, textarea, a, label, [draggable="true"], [data-no-pan]';

const num = value => Number.isFinite(Number(value)) ? Number(value) : 0;

// 把平移量同时应用到内容层与网格背景
export function applyPanTransform(wrap, inner, pan) {
  if (!wrap || !inner) return;
  inner.style.transform = `translate(${num(pan.x)}px,${num(pan.y)}px)`;
  wrap.style.backgroundPosition = `${num(pan.x)}px ${num(pan.y)}px`;
}

/**
 * surface：画布容器的选择器
 * getPan() -> {x,y}；setPan(x, y, wrap) 负责保存并应用
 * exclude：额外不触发拖拽的选择器（如节点）
 */
export function bindPanSurface({
  surface, getPan, setPan, exclude = '', wheel = true, threshold = 4
}) {
  const skip = [BASE_SKIP, exclude].filter(Boolean).join(',');
  const find = target => target?.closest?.(surface) || null;
  let drag = null;

  function end() {
    if (!drag) return;
    drag.wrap.classList.remove('dragging');
    drag = null;
  }

  document.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || event.isPrimary === false) return;
    const wrap = find(event.target);
    if (!wrap || event.target.closest(skip)) return;
    const pan = getPan();
    drag = {
      id: event.pointerId, wrap,
      sx: event.clientX, sy: event.clientY,
      px: num(pan.x), py: num(pan.y), moved: false
    };
  });

  window.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.sx;
    const dy = event.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < threshold) return;
    drag.moved = true;
    drag.wrap.classList.add('dragging');
    setPan(drag.px + dx, drag.py + dy, drag.wrap);
  });

  window.addEventListener('pointerup', event => {
    if (drag && event.pointerId === drag.id) end();
  });
  window.addEventListener('pointercancel', event => {
    if (drag && event.pointerId === drag.id) end();
  });
  window.addEventListener('blur', end);

  if (!wheel) return;
  document.addEventListener('wheel', event => {
    const wrap = find(event.target);
    if (!wrap || event.ctrlKey || event.metaKey) return;
    if (event.target.closest('input, textarea, select')) return;
    if (!event.deltaX && !event.deltaY) return;
    event.preventDefault();

    // deltaMode：0 像素、1 行、2 页
    const scale = event.deltaMode === 1 ? 16 :
      event.deltaMode === 2 ? Math.max(1, wrap.clientHeight) : 1;
    const dx = num(event.deltaX) * scale;
    const dy = num(event.deltaY) * scale;
    const horizontal = event.shiftKey && !dx;
    const pan = getPan();
    setPan(
      num(pan.x) - (horizontal ? dy : dx),
      num(pan.y) - (horizontal ? 0 : dy),
      wrap
    );
  }, { passive: false });
}
