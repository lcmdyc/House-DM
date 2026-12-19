// js/ui/stable.js — 稳定重绘层（HOUSE_DM_STABLE_RENDER_V1）
// 1) 稳定容器被重写 innerHTML 时：保留滚动位置、找回被重建的输入框焦点与光标；
// 2) 部分纯展示容器：内容完全相同则跳过重建（避免悬停闪动、横向滚动归零）；
// 3) houseDmAfterRelease：鼠标仍按下时，推迟失焦后的重绘，避免按钮点击丢失。
import { fitTextarea } from './autosize.js';

const ROOTS = new Set([
  'strip', 'npcStrip', 'bgNav', 'bgMain', 'npcLibList', 'npcLibDetail',
  'side', 'entitySide', 'dayNav', 'dayMain', 'poolList',
  'relLeftList', 'relList', 'modBody', 'logList'
]);
// 内容仅由数据生成、没有被其他代码直接改动 DOM 的容器
const SKIP_SAME = new Set([
  'strip', 'npcStrip', 'bgNav', 'npcLibList', 'dayNav', 'relLeftList'
]);

const FIELD = /^(INPUT|TEXTAREA|SELECT)$/;

function pathOf(root, node) {
  const path = [];
  for (let n = node; n && n !== root; n = n.parentElement) {
    const parent = n.parentElement;
    if (!parent) return null;
    path.push(Array.prototype.indexOf.call(parent.children, n));
  }
  return path.reverse();
}

function byPath(root, path) {
  let n = root;
  for (const i of path) {
    n = n?.children[i];
    if (!n) return null;
  }
  return n;
}

function signature(el) {
  return el.tagName + '|' + (el.type || '') + '|' +
    Array.from(el.attributes)
      .filter(a => a.name.startsWith('data-'))
      .map(a => a.name + '=' + a.value).join(';');
}

function context(root) {
  const d = root.querySelector('[data-entity-detail]');
  return (root.dataset.roomId || '') + '|' + (root.dataset.entityId || '') + '|' +
    (d ? d.dataset.detailType + ':' + d.dataset.detailId : '');
}

function snapshot(root) {
  const scrolls = [];
  if (root.scrollTop || root.scrollLeft) {
    scrolls.push({ p: [], l: root.scrollLeft, t: root.scrollTop });
  }
  root.querySelectorAll('*').forEach(el => {
    if (el.scrollTop || el.scrollLeft) {
      const p = pathOf(root, el);
      if (p) scrolls.push({ p, l: el.scrollLeft, t: el.scrollTop });
    }
  });

  let focus = null;
  const a = document.activeElement;
  if (a && a !== root && root.contains(a) && FIELD.test(a.tagName)) {
    const p = pathOf(root, a);
    if (p) {
      focus = { p, sig: signature(a), s: null, e: null, d: 'none' };
      try {
        focus.s = a.selectionStart;
        focus.e = a.selectionEnd;
        focus.d = a.selectionDirection || 'none';
      } catch (_) { /* 非文本控件 */ }
    }
  }
  return { scrolls, focus, key: context(root) };
}

function restore(root, snap) {
  const same = snap.key === context(root);
  // 先同步调整文本框高度，避免滚动位置被夹回
  root.querySelectorAll('textarea').forEach(fitTextarea);

  for (const s of snap.scrolls) {
    if (s.p.length && !same) continue;     // 切换到别的对象：子容器回到顶部
    const el = s.p.length ? byPath(root, s.p) : root;
    if (!el) continue;
    el.scrollLeft = s.l;
    el.scrollTop = s.t;
  }

  if (!same || !snap.focus) return;
  const active = document.activeElement;
  if (active && active !== document.body && root.contains(active)) return;
  const el = byPath(root, snap.focus.p);
  if (!el || !FIELD.test(el.tagName) || signature(el) !== snap.focus.sig) return;
  try {
    el.focus({ preventScroll: true });
    if (snap.focus.s != null) {
      el.setSelectionRange(snap.focus.s, snap.focus.e, snap.focus.d);
    }
  } catch (_) { /* 忽略 */ }
}

const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
if (desc?.set && !Element.prototype.__houseDmStable) {
  Object.defineProperty(Element.prototype, '__houseDmStable', { value: true });
  Object.defineProperty(Element.prototype, 'innerHTML', {
    configurable: true,
    enumerable: desc.enumerable,
    get: desc.get,
    set(value) {
      if (!ROOTS.has(this.id)) return desc.set.call(this, value);
      const html = String(value ?? '');

      if (SKIP_SAME.has(this.id) && this.__stableHtml === html &&
          (html === '' || this.firstChild)) return;

      let snap = null;
      try { snap = snapshot(this); } catch (e) { console.warn('[stable]', e); }
      desc.set.call(this, value);
      this.__stableHtml = html;
      if (snap) {
        try { restore(this, snap); } catch (e) { console.warn('[stable]', e); }
      }
    }
  });
}

// ── 鼠标按下期间不重绘 ─────────────────────────────────────
let down = false;
let queue = [];

function runJob(job) {
  if (job.done) return;
  job.done = true;
  try { job.fn(); } catch (e) { console.error(e); }
}

function release() {
  down = false;
  const jobs = queue;
  queue = [];
  if (jobs.length) setTimeout(() => jobs.forEach(runJob), 0);
}

window.addEventListener('pointerdown', () => { down = true; }, true);
['pointerup', 'pointercancel', 'dragend', 'drop', 'blur'].forEach(name =>
  window.addEventListener(name, release, true)
);

window.houseDmAfterRelease = fn => {
  if (!down) {
    setTimeout(fn, 0);
    return;
  }
  const job = { fn, done: false };
  queue.push(job);
  setTimeout(() => runJob(job), 1500);   // 兜底：松开事件丢失时仍会执行
};
