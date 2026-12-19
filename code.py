#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
HOUSE_DM_ICONS_V1 — 用 Remix Icon 取代全站 emoji

做了什么：
  1. 新增 js/ui/icons.js（运行时把 DOM 里的 emoji 换成 Remix Icon；
     option / title / placeholder 里的 emoji 直接去掉）
  2. js/app.js          引入 ./ui/icons.js
  3. index.html         引入 remixicon.css（CDN，固定 4.6.0）
  4. js/handbook/dialog.js、page.js  导出手册里的 emoji 去掉（导出文档没有图标字体）

用法：在项目根目录（或其上一级）运行  python apply_remixicon.py
特性：先校验再写入；可重复运行；保留 CRLF/LF；UTF-8。
"""
import re
import sys
from pathlib import Path

MARK = "HOUSE_DM_ICONS_V1"
REMIX_URL = "https://cdn.jsdelivr.net/npm/remixicon@4.6.0/fonts/remixicon.css"

# ───────────────────────── icons.js 内容 ─────────────────────────
ICONS_JS = r'''// HOUSE_DM_ICONS_V1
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
  '🔔': 'notification-3-line'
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
'''

# ───────────────────────── 工具函数 ─────────────────────────
def find_root():
    cwd = Path.cwd()
    cands = [cwd] + sorted(p for p in cwd.iterdir() if p.is_dir())
    for c in cands:
        if (c / "js" / "app.js").is_file() and (c / "index.html").is_file():
            return c
    sys.exit("错误：找不到含 js/app.js 与 index.html 的项目目录，请在项目根目录运行。")


def read(path):
    with open(path, "r", encoding="utf-8", newline="") as f:
        return f.read()


def write(path, text):
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)


def eol_of(text):
    return "\r\n" if "\r\n" in text else "\n"


def exact(text, old, new, expected, label):
    """锚点替换：数量不对报错；已应用则跳过。"""
    n = text.count(old)
    if n == 0:
        if new and new in text:
            return text, False
        raise RuntimeError(f"{label}：找不到锚点 {old!r}")
    if n != expected:
        raise RuntimeError(f"{label}：锚点 {old!r} 出现 {n} 次，预期 {expected} 次")
    return text.replace(old, new), True


# ───────────────────────── 主流程 ─────────────────────────
def main():
    root = find_root()
    print(f"项目目录：{root}")
    changes = {}  # path -> new text
    errors = []

    app_path = root / "js" / "app.js"
    html_path = root / "index.html"
    icons_path = root / "js" / "ui" / "icons.js"
    dialog_path = root / "js" / "handbook" / "dialog.js"
    page_path = root / "js" / "handbook" / "page.js"

    for p in (app_path, html_path, dialog_path, page_path):
        if not p.is_file():
            errors.append(f"缺少文件：{p}")
    if errors:
        sys.exit("\n".join(errors))

    # 1) icons.js
    app_text = read(app_path)
    eol = eol_of(app_text)
    icons_new = ICONS_JS.replace("\r\n", "\n").replace("\n", eol)
    if not icons_path.is_file() or read(icons_path) != icons_new:
        changes[icons_path] = icons_new

    # 2) app.js
    try:
        if "./ui/icons.js" not in app_text:
            pat = re.compile(r"^import '\./ui/stable\.js';[^\r\n]*", re.M)
            found = pat.findall(app_text)
            if len(found) != 1:
                raise RuntimeError(f"app.js：stable.js 导入锚点出现 {len(found)} 次，预期 1 次")
            app_new = pat.sub(
                lambda m: m.group(0) + eol + f"// {MARK}" + eol + "import './ui/icons.js';",
                app_text, count=1)
            changes[app_path] = app_new
    except RuntimeError as e:
        errors.append(str(e))

    # 3) index.html
    try:
        html_text = read(html_path)
        if "remixicon" not in html_text:
            pat = re.compile(r'^([ \t]*)(<link rel="stylesheet" href="css/base\.css[^\r\n]*)(?=\r?\n)', re.M)
            found = pat.findall(html_text)
            if len(found) != 1:
                raise RuntimeError(f"index.html：base.css 链接锚点出现 {len(found)} 次，预期 1 次")
            heol = eol_of(html_text)
            html_new = pat.sub(
                lambda m: (f"{m.group(1)}<!-- {MARK} Remix Icon -->{heol}"
                           f'{m.group(1)}<link rel="stylesheet" href="{REMIX_URL}">{heol}'
                           f"{m.group(1)}{m.group(2)}"),
                html_text, count=1)
            changes[html_path] = html_new
    except RuntimeError as e:
        errors.append(str(e))

    # 4) 导出手册：去掉 emoji（导出文档没有图标字体）
    try:
        t = read(dialog_path)
        flag = False
        for old, new, cnt in [
            ("🔒 DM 备注", "DM 备注", 3),
            ("🔒 DM 专属内容", "DM 专属内容", 1),
            ("🔒 实体互动相关DM备注", "实体互动相关DM备注", 1),
            ("🎭 固定实体 / 遭遇", "固定实体 / 遭遇", 1),
            ("💀 已死亡", "已死亡", 1),
            ("📍 ${esc(roomName(npc.roomId))}", "当前位置：${esc(roomName(npc.roomId))}", 1),
        ]:
            t, ch = exact(t, old, new, cnt, "dialog.js")
            flag = flag or ch
        if flag:
            changes[dialog_path] = t
    except RuntimeError as e:
        errors.append(str(e))

    try:
        t = read(page_path)
        t, ch = exact(t, '<div id="hbxHead"><b>📑 目录</b>',
                      '<div id="hbxHead"><b>目录</b>', 1, "page.js")
        if ch:
            changes[page_path] = t
    except RuntimeError as e:
        errors.append(str(e))

    if errors:
        print("校验失败，未写入任何文件：")
        for e in errors:
            print("  -", e)
        sys.exit(1)

    if not changes:
        print("无需改动（已应用过）。")
        return
    for path, text in changes.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        write(path, text)
    print("已改动：")
    for path in changes:
        print("  -", path.relative_to(root))


if __name__ == "__main__":
    main()