#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
House-DM 编辑卡顿 / 突然位移 修复脚本
用法：python fix_edit_jank.py [项目根目录]
不传参数时，依次在脚本所在目录、当前目录、其下的 House-DM-backup-latest 中查找 js/app.js。
可重复运行：已应用的补丁会自动跳过。
"""
import sys
from pathlib import Path

STABLE_JS = r"""// js/ui/stable.js — 稳定重绘层（HOUSE_DM_STABLE_RENDER_V1）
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
"""

# (相对路径, 说明, 旧文本, 新文本)
PATCHES = [
    ("js/app.js", "加载稳定重绘层",
     "import * as data from './base/data.js';",
     "import './ui/stable.js';   // HOUSE_DM_STABLE_RENDER_V1\nimport * as data from './base/data.js';"),

    ("js/workbench/side.js", "房间侧栏：松开鼠标后再重绘",
     """  // 延后重绘，避免失焦时移除随后要点击的按钮。
  setTimeout(() => {
    if (!currentRoot(root) || editing(root) || activeDrag) return;
    flushEdits();
    refreshPanels();
  }, 0);""",
     """  // 等鼠标松开后再重绘，避免 mousedown 时重建 DOM 导致按钮点击丢失。
  window.houseDmAfterRelease(() => {
    if (!currentRoot(root) || editing(root) || activeDrag) return;
    flushEdits();
    refreshPanels();
  });"""),

    ("js/modpage/items.js", "模组页：失焦只在确有改动时重绘",
     """  // 延迟到焦点转移完成，不阻断随后发生的按钮点击。
  setTimeout(() => {
    if (isActive() && !editFocused()) {
      flushEdits();
      renderModule();
    }
  }, 0);""",
     """  // 等鼠标松开后再处理；只有保存过或曾跳过重绘时才重绘。
  window.houseDmAfterRelease(() => {
    if (isActive() && !editFocused()) {
      flushEdits();
      if (renderSkipped) {
        renderSkipped = false;
        renderModule();
      }
    }
  });"""),

    ("js/modpage/items.js", "模组页：记录被跳过的重绘",
     """window.addEventListener('trpg-ui-update', () => {
  if (isActive() && !editFocused()) renderModule();
});""",
     """let renderSkipped = false;
window.addEventListener('trpg-ui-update', () => {
  if (!isActive()) return;
  if (editFocused()) {
    renderSkipped = true;
    return;
  }
  renderSkipped = false;
  renderModule();
});"""),

    ("js/workbench/pool.js", "物资总览：松开鼠标后再重绘",
     """    // 等待后续按钮点击，避免提前重建 DOM 导致点击丢失。
    setTimeout(() => {
      if (!dialog.open || editingRow()) return;
      flushEdits();
      renderPool();
    }, 0);""",
     """    // 等鼠标松开后再重绘，避免提前重建 DOM 导致点击丢失。
    window.houseDmAfterRelease(() => {
      if (!dialog.open || editingRow()) return;
      flushEdits();
      renderPool();
    });"""),

    ("js/library/relation.js", "关系图谱：松开鼠标后再重绘",
     """  setTimeout(() => {
    if (!activePage()) return;
    flushEdits();
    if (!focusedIn(byId('relList')) &&
        !focusedIn(byId('relEdgePopup'))) refreshUI();
  }, 0);""",
     """  window.houseDmAfterRelease(() => {
    if (!activePage()) return;
    flushEdits();
    if (!focusedIn(byId('relList')) &&
        !focusedIn(byId('relEdgePopup'))) refreshUI();
  });"""),

    ("js/library/players.js", "玩家详情：松开鼠标后再重绘",
     """  setTimeout(() => {
    if (!context.root.isConnected) return;
    if (context.root.contains(document.activeElement)) return;
    lazySave.flush();
    redrawDetail(context);
  }, 0);""",
     """  window.houseDmAfterRelease(() => {
    if (!context.root.isConnected) return;
    if (context.root.contains(document.activeElement)) return;
    lazySave.flush();
    redrawDetail(context);
  });"""),

    ("js/handbook/page.js", "手册：声明输入标记",
     "let liveTimer = null;\nlet composing = false;",
     "let liveTimer = null;\nlet fieldTouched = false;\nlet composing = false;"),

    ("js/handbook/page.js", "手册：记录字段已被修改",
     """    binding.set(value);
    lazy();
    scheduleLiveFormat(el);""",
     """    binding.set(value);
    fieldTouched = true;
    lazy();
    scheduleLiveFormat(el);"""),

    ("js/handbook/page.js", "手册：失焦只在有改动时整页重绘",
     """    setTimeout(() => {
      if (editingNow()) return;
      flushNow();
      if (isActive()) render();
    }, 0);""",
     """    window.houseDmAfterRelease(() => {
      if (editingNow()) return;
      flushNow();
      if (isActive() && (fieldTouched || dirty)) {
        fieldTouched = false;
        render();
      }
    });"""),

    ("js/handbook/page.js", "手册：实时格式化只重排当前字段",
     """    if (!HAS_MARKUP.test(readProse(el))) return;
    flushNow();
    render();
    const next = byId('hbpDoc')?.querySelector('.hbp-f[data-b="' + id + '"]');
    if (next) {
      next.focus();
      placeCaretAtEnd(next);
    }""",
     """    const raw = readProse(el);
    if (!HAS_MARKUP.test(raw)) return;
    const html = proseHtml(raw, true, true);
    if (html === el.innerHTML) return;
    el.innerHTML = html;
    placeCaretAtEnd(el);"""),

    ("js/workbench/map.js", "地图：声明上次内容缓存",
     "let suppressTimer = null;",
     "let suppressTimer = null;\nlet lastGridMarkup = '';"),

    ("js/workbench/map.js", "地图：内容相同则不重建",
     "  grid.innerHTML = html.join('');",
     """  const markup = html.join('');
  if (markup !== lastGridMarkup ||
      !grid.firstElementChild?.classList.contains('cell')) {
    grid.innerHTML = markup;
    lastGridMarkup = markup;
  }"""),
]


def find_root():
    if len(sys.argv) > 1:
        return Path(sys.argv[1]).resolve()
    here = Path(__file__).resolve().parent
    for c in (here, Path.cwd(), here / "House-DM-backup-latest",
              Path.cwd() / "House-DM-backup-latest"):
        if (c / "js" / "app.js").exists():
            return c
    return None


def read(path):
    raw = path.read_bytes().decode("utf-8")
    crlf = "\r\n" in raw
    return raw.replace("\r\n", "\n"), crlf


def write(path, text, crlf):
    if crlf:
        text = text.replace("\n", "\r\n")
    path.write_bytes(text.encode("utf-8"))


def main():
    root = find_root()
    if not root or not (root / "js" / "app.js").exists():
        print("找不到项目根目录（需包含 js/app.js），请把路径作为参数传入。")
        sys.exit(1)
    print(f"项目目录：{root}\n")

    stable = root / "js" / "ui" / "stable.js"
    stable.parent.mkdir(parents=True, exist_ok=True)
    stable.write_text(STABLE_JS, encoding="utf-8", newline="\n")
    print("✅ 已写入 js/ui/stable.js")

    files = {}
    failed = 0
    for rel, label, old, new in PATCHES:
        path = root / rel
        if not path.exists():
            print(f"❌ {rel}：文件不存在（{label}）")
            failed += 1
            continue
        if rel not in files:
            files[rel] = list(read(path))
        text = files[rel][0]
        if new in text:
            print(f"⏭  {rel}：{label}（已应用）")
            continue
        if text.count(old) != 1:
            print(f"❌ {rel}：{label}（匹配 {text.count(old)} 处，需恰好 1 处，请检查代码是否被改动过）")
            failed += 1
            continue
        files[rel][0] = text.replace(old, new)
        print(f"✅ {rel}：{label}")

    for rel, (text, crlf) in files.items():
        write(root / rel, text, crlf)

    print()
    if failed:
        print(f"完成，但有 {failed} 项未应用，请把上面 ❌ 的提示发给我。")
    else:
        print("全部完成。请强制刷新页面（Ctrl+F5）后测试。")


if __name__ == "__main__":
    main()