#!/usr/bin/env python3
"""1) 删除手册页的「分两栏／分页」功能（js/handbookPage.js）
   2) 把界面「深色／浅色」按钮改成 10 套风格的下拉菜单（js/theme.js + css/skins.css）
任何一步检查失败都不会写入文件。
运行：python apply_skins_remove_columns.py
"""
import re, sys, shutil, time, subprocess, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HB = ROOT / "js" / "handbookPage.js"
TH = ROOT / "js" / "theme.js"
SK = ROOT / "css" / "skins.css"

THEME_JS = r'''// HOUSE_DM_SKINS_V1
// js/theme.js — 界面风格（配色）切换。
// data-theme 仍然只有 dark / light，既有样式继续按它工作；
// data-skin 记录具体风格；非原版风格额外带 data-tint，由 css/skins.css 接管细节。
import { toast } from './core.js';

const KEY = 'trpg_theme';
const SERIF = '"Noto Serif SC","Source Han Serif SC","Songti SC","STSong","SimSun",serif';
const MONO = '"Courier New","Noto Sans Mono CJK SC","NSimSun","SimSun",monospace';
const GEORGIA = 'Georgia,"Palatino Linotype","Noto Serif SC","Songti SC",serif';

export const SKINS = {
  dark: {
    name: '🌙 深色（原版）', base: 'dark',
    c: {
      bg: '#171c1a', panel: '#1c221f', card: '#232b26', hover: '#2a352e',
      line: '#354139', text: '#e1e8df', mute: '#a0ad9d', accent: '#9bbca5',
      danger: '#e2978b', item: '#8abbd0', clue: '#d8b477', npc: '#bba5ce',
      door: '#c8ae82', open: '#97c5a2', lock: '#e2978b', out: '#b8aa97',
      in: '#a0afd5', grid: 'rgba(155,188,165,0.045)'
    }
  },
  light: {
    name: '☀️ 浅色（原版）', base: 'light',
    c: {
      bg: '#f5f5f3', panel: '#fafaf8', card: '#ffffff', hover: '#f0f4ec',
      line: '#e0e6dc', text: '#29372f', mute: '#6f7c69', accent: '#416958',
      danger: '#ad514a', item: '#287b9b', clue: '#986b2f', npc: '#806397',
      door: '#947344', open: '#397653', lock: '#ad514a', out: '#796d5c',
      in: '#596fa1', grid: 'rgba(65,105,88,0.045)'
    }
  },
  cyber: {
    name: '🔷 科技未来', base: 'dark',
    c: {
      bg: '#0a0e16', panel: '#0e1420', card: '#131b2a', hover: '#1a2436',
      line: '#223049', text: '#d4e4f4', mute: '#7d92ad', accent: '#00c8e6',
      danger: '#ff6b7b', item: '#4db8ff', clue: '#ffc857', npc: '#b58cff',
      door: '#d9a85c', open: '#3ee0a8', lock: '#ff6b7b', out: '#a6a08f',
      in: '#7f8dff'
    }
  },
  neon: {
    name: '🌆 霓虹赛博', base: 'dark',
    c: {
      bg: '#0c0914', panel: '#120d20', card: '#1a1330', hover: '#241a42',
      line: '#36264f', text: '#f1e8ff', mute: '#a08cc6', accent: '#ff3fa4',
      danger: '#ff5470', item: '#2fe3ff', clue: '#ffd447', npc: '#b777ff',
      door: '#ffb36b', open: '#34ffb0', lock: '#ff5470', out: '#b5a3c9',
      in: '#7d8bff'
    }
  },
  minimal: {
    name: '⬜ 简约', base: 'light',
    c: {
      bg: '#f5f5f5', panel: '#fafafa', card: '#ffffff', hover: '#f0f0f0',
      line: '#e3e3e3', text: '#1f1f1f', mute: '#777777', accent: '#2b2b2b',
      danger: '#c0392b', item: '#2b7bb9', clue: '#a8741a', npc: '#7b5ea7',
      door: '#8a6d3b', open: '#2e8b57', lock: '#c0392b', out: '#777777',
      in: '#4a62b5'
    }
  },
  ancient: {
    name: '🏮 古风', base: 'light', font: SERIF,
    c: {
      bg: '#ede1c3', panel: '#f4ead0', card: '#faf2dc', hover: '#f0e3c2',
      line: '#d6c59a', text: '#2c2118', mute: '#7a6850', accent: '#9b2d20',
      danger: '#b03a2e', item: '#3b7a86', clue: '#a97b12', npc: '#7a5a8c',
      door: '#8a6a3a', open: '#4a7c59', lock: '#9b2d20', out: '#7a6a55',
      in: '#4a6a9a'
    }
  },
  western: {
    name: '🎩 欧美', base: 'light', font: GEORGIA,
    c: {
      bg: '#f6f1e6', panel: '#faf6ec', card: '#fffdf7', hover: '#f3ecdb',
      line: '#ddd0b4', text: '#29251f', mute: '#6e6556', accent: '#7b1e2e',
      danger: '#a3322f', item: '#2f6f8f', clue: '#9a6b14', npc: '#6e4a8a',
      door: '#8c6a3a', open: '#3d7a52', lock: '#a3322f', out: '#6e6556',
      in: '#42619b'
    }
  },
  gothic: {
    name: '🦇 哥特恐怖', base: 'dark', font: SERIF,
    c: {
      bg: '#0f0c0b', panel: '#161111', card: '#1e1716', hover: '#2a1f1d',
      line: '#3a2a27', text: '#dacfc1', mute: '#8f8274', accent: '#c0303b',
      danger: '#e0605e', item: '#6fa3b5', clue: '#c9a45c', npc: '#a88cba',
      door: '#b8955a', open: '#6fae88', lock: '#e0605e', out: '#9b8b7a',
      in: '#8a96cf'
    }
  },
  typewriter: {
    name: '⌨️ 复古打字机', base: 'light', font: MONO,
    c: {
      bg: '#e8e2d0', panel: '#eee8d6', card: '#f5f0e0', hover: '#ece5cf',
      line: '#b9b29a', text: '#2a2a28', mute: '#6b685d', accent: '#2d4a6b',
      danger: '#a02a2a', item: '#2d6b8a', clue: '#8f6a12', npc: '#6a4f87',
      door: '#7f6a3c', open: '#3c7a4e', lock: '#a02a2a', out: '#6b685d',
      in: '#3d5a99'
    }
  },
  grimoire: {
    name: '📜 魔法书', base: 'dark', font: SERIF,
    c: {
      bg: '#1a130c', panel: '#221810', card: '#2b2015', hover: '#37291b',
      line: '#4b3722', text: '#ecdcc0', mute: '#a28b69', accent: '#d4a63a',
      danger: '#d9695a', item: '#78b0c4', clue: '#e0b84d', npc: '#b896c9',
      door: '#c9a063', open: '#7fb585', lock: '#d9695a', out: '#a89478',
      in: '#8f9fd6'
    }
  }
};

// 兼容旧导出名。
export const THEMES = SKINS;

const MAP = {
  bg: '--bg', panel: '--panel', card: '--card', hover: '--card-hover',
  line: '--line', text: '--text', mute: '--mute', accent: '--accent',
  danger: '--danger', item: '--item', clue: '--clue', npc: '--npc',
  door: '--door', open: '--open', lock: '--lock', out: '--out',
  in: '--in', grid: '--map-grid'
};

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

// 在给定底色上选黑或白文字。
function ink(hex) {
  const [r, g, b] = rgb(hex).map(v => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#14181c' : '#ffffff';
}

let current = 'dark';

export function setSkin(id) {
  const key = Object.hasOwn(SKINS, id) ? id : 'dark';
  const skin = SKINS[key];
  const root = document.documentElement;
  const previousSkin = root.getAttribute('data-skin');
  const previousBase = root.getAttribute('data-theme');

  // 行内变量优先级最高，直接覆盖任何 CSS 文件。
  for (const [name, property] of Object.entries(MAP)) {
    if (skin.c[name]) root.style.setProperty(property, skin.c[name]);
  }
  const [r, g, b] = rgb(skin.c.accent);
  root.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`);
  if (!skin.c.grid) {
    root.style.setProperty('--map-grid', `rgba(${r},${g},${b},0.045)`);
  }
  root.style.setProperty('--s-onaccent', ink(skin.c.accent));
  root.style.setProperty('--s-onopen', ink(skin.c.open));
  if (skin.font) root.style.setProperty('--s-font', skin.font);
  else root.style.removeProperty('--s-font');

  root.setAttribute('data-theme', skin.base);
  root.setAttribute('data-skin', key);
  if (key === 'dark' || key === 'light') root.removeAttribute('data-tint');
  else root.setAttribute('data-tint', '1');
  root.style.colorScheme = skin.base;

  current = key;
  try { localStorage.setItem(KEY, key); } catch (_) { /* 忽略 */ }

  const select = document.getElementById('themeSelect');
  if (select && select.value !== key) select.value = key;

  if (previousSkin !== key || previousBase !== skin.base) {
    window.dispatchEvent(new CustomEvent('trpg-theme-changed', {
      detail: {
        theme: skin.base, skin: key,
        previousTheme: previousBase, previousSkin
      }
    }));
  }
  return key;
}

// 旧入口：app.js 启动时会用 data-theme（dark/light）调用它。
// 若当前风格的底色与传入值一致，就保持当前风格，不被重置。
export function applyTheme(name) {
  if ((name === 'dark' || name === 'light') &&
      SKINS[current]?.base === name) {
    return setSkin(current);
  }
  return setSkin(name);
}

export function toggleTheme() {
  const keys = Object.keys(SKINS);
  const next = keys[(keys.indexOf(current) + 1) % keys.length];
  setSkin(next);
  toast(`🎨 已切换风格：${SKINS[next].name.replace(/^\S+\s/, '')}`);
}

function ensureSkinCss() {
  if (document.querySelector('link[data-house-dm-skins]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.dataset.houseDmSkins = 'true';
  link.href = new URL('../css/skins.css?v=1', import.meta.url).href;
  document.head.append(link);
}

function mountSelect() {
  if (document.getElementById('themeSelect')) return;
  const select = document.createElement('select');
  select.id = 'themeSelect';
  select.setAttribute('aria-label', '界面风格');
  select.innerHTML = Object.entries(SKINS).map(([key, skin]) =>
    `<option value="${key}">${skin.name}</option>`).join('');
  select.value = current;
  select.addEventListener('change', () => {
    const key = setSkin(select.value);
    toast(`🎨 已切换风格：${SKINS[key].name.replace(/^\S+\s/, '')}`);
  });

  const label = document.createElement('label');
  label.className = 'hint';
  label.title = '切换界面风格';
  label.style.cssText = 'display:inline-flex;align-items:center;gap:4px';
  label.append('🎨 风格 ', select);

  const old = document.getElementById('themeBtn');
  if (old) old.replaceWith(label);
  else document.querySelector('header')?.append(label);
}

let stored = 'dark';
try {
  const value = localStorage.getItem(KEY);
  if (Object.hasOwn(SKINS, value)) stored = value;
} catch (_) { /* 忽略 */ }

ensureSkinCss();
setSkin(stored);
mountSelect();

window.toggleTheme = toggleTheme;
window.setSkin = setSkin;
'''

SKINS_CSS = r'''/* HOUSE_DM_SKINS_V1
 仅在 html[data-tint]（非原版深／浅色风格）时生效。
 需要浏览器支持 color-mix()：Chrome 111+ / Edge 111+ / Firefox 113+ / Safari 16.2+。 */

html[data-tint]{
  --s-input:color-mix(in srgb,var(--bg) 60%,var(--card));
  --s-hover:color-mix(in srgb,var(--card) 82%,var(--accent) 18%);
  --s-sel:color-mix(in srgb,var(--card) 74%,var(--accent) 26%);
  --s-hi:color-mix(in srgb,var(--line) 45%,var(--accent) 55%);
  --s-scroll:color-mix(in srgb,var(--line) 60%,var(--mute) 40%);
  --s-dialog:color-mix(in srgb,var(--panel) 55%,var(--card) 45%);
  --dark-soft:color-mix(in srgb,var(--bg) 40%,var(--card) 60%);
  --dark-warm:color-mix(in srgb,var(--card) 88%,#c9a050 12%);
  --paper-soft:color-mix(in srgb,var(--bg) 40%,var(--card) 60%);
  --paper-green:var(--s-hover);
  --paper-warm:color-mix(in srgb,var(--card) 88%,#c9a050 12%);
}

/* ── 字体 ── */
html[data-tint] body{font-family:var(--s-font,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif)}
html[data-tint] :is(button,input,textarea,select){font-family:inherit}

/* ── 输入控件（不加 !important，保留透明输入框的原设计） ── */
[data-tint] :is(textarea,input[type="text"],input:not([type]),input[type="number"],select){
  background:var(--s-input);border-color:var(--line)}
[data-tint] :is(input,textarea,select):focus{border-color:var(--s-hi)}
html[data-tint] ::placeholder{color:var(--mute);opacity:.8}
html[data-tint] select option{background:var(--card);color:var(--text)}

/* ── 按钮 ── */
html[data-tint] button:hover:not(.pbtn):not(.cbtn){border-color:var(--s-hi)!important}
html[data-tint] button.primary{background:var(--accent)!important;border-color:var(--accent)!important;color:var(--s-onaccent)!important}
html[data-tint] button.primary:hover{background:var(--accent)!important;border-color:var(--accent)!important;filter:brightness(1.12)!important}
html[data-tint] :is(#modeBtn,.rd-foot button).on{
  background:color-mix(in srgb,var(--card) 80%,var(--accent) 20%)!important;
  border-color:var(--s-hi)!important;color:var(--accent)!important}
html[data-tint] button.danger{color:var(--danger)!important;
  border-color:color-mix(in srgb,var(--line) 50%,var(--danger))!important}
html[data-tint] button.danger:hover{
  background:color-mix(in srgb,var(--card) 82%,var(--danger))!important;border-color:var(--danger)!important}

/* ── 顶栏、页签、工具栏 ── */
html[data-tint] body>header,
html[data-tint] #tabBar,
html[data-tint] :is(#wbToolbar,#libToolbar,#npcLibToolbar,#modTabs){background:var(--panel)!important}
html[data-tint] #tabBar .tab-btn.on{color:var(--accent)!important;border-bottom-color:var(--accent)!important}
html[data-tint] #tabBar .tab-btn:hover{background:var(--s-hover)!important}
html[data-tint] #libToolbar .lib-tab.on,
html[data-tint] #modTabs .mod-tab.on{
  background:var(--s-sel)!important;border-color:var(--s-hi)!important;color:var(--accent)!important}
html[data-tint] #modTabs .mod-viewsw button.on{background:var(--accent)!important;color:var(--s-onaccent)!important}

/* ── 悬停与选中 ── */
html[data-tint] :is(.room:hover,.pc:hover,.nc:hover,.item.compact:hover,.rel-char-item:hover,
  .marker-bar-btn:hover,.rd-entry:hover,.u-copy-text:hover,[data-entity-card]:hover){background:var(--s-hover)!important}
html[data-tint] :is(.room.sel,[data-entity-card].sel,.mm-event.sel,.rs-entry.on,.item.day-card.on){background:var(--s-sel)!important}
html[data-tint] .room{border-color:var(--line)!important}
html[data-tint] .room:hover{border-color:var(--s-hi)!important}
html[data-tint] .room.sel{border-color:var(--accent)!important}
html[data-tint] [data-entity-card].sel{
  border-top-color:var(--accent)!important;border-right-color:var(--accent)!important;border-bottom-color:var(--accent)!important}
html[data-tint] .rd-entry:hover{border-color:var(--s-hi)!important}
html[data-tint] .item:not(.tag):hover{
  border-top-color:var(--s-hi)!important;border-right-color:var(--s-hi)!important;border-bottom-color:var(--s-hi)!important}

/* ── 文本块、阅读面板 ── */
html[data-tint] .u-copy-text{color:var(--text)!important}
html[data-tint] .u-copy-text:hover{border-color:var(--s-hi)!important}
html[data-tint] .u-copy-text:hover::after{background:var(--s-sel)!important;color:var(--accent)!important}
html[data-tint] .rd-body{color:var(--text)!important}
html[data-tint] #modReader{background:var(--panel)!important;border-left-color:var(--line)!important}
html[data-tint] .rd-foot{background:var(--card)!important}
html[data-tint] :is(.rd-entry,.ent-card,.out-card,.act-item){background:var(--card)!important;border-color:var(--line)!important}
html[data-tint] .rd-entry-no{background:var(--accent)!important;color:var(--s-onaccent)!important}
html[data-tint] :is(.rd-ent-tag.cond,.oc-tag.cond){background:var(--accent)!important;color:var(--s-onaccent)!important}
html[data-tint] :is(.rd-ent-tag.result,.oc-tag.result){background:var(--open)!important;color:var(--s-onopen)!important}
html[data-tint] .mm-root{background:var(--accent)!important;border-color:var(--accent)!important;color:var(--s-onaccent)!important}

/* ── 详情分组 ── */
html[data-tint] .detail-section-head .ds-badge{background:var(--s-hover)!important;color:var(--mute)!important}
html[data-tint] .detail-section.preset>.detail-section-head{color:var(--accent)!important}
html[data-tint] .detail-section.preset>.detail-section-head .ds-badge{
  background:color-mix(in srgb,var(--card) 80%,var(--accent) 20%)!important;color:var(--accent)!important}
html[data-tint][data-theme="dark"] .dm-only .ds-badge{
  background:color-mix(in srgb,var(--card) 80%,#c9a050 20%)!important;color:var(--dark-warm-text)!important}
html[data-tint][data-theme="light"] .dm-only .ds-badge{
  background:color-mix(in srgb,var(--card) 80%,#c9a050 20%)!important;color:var(--paper-warm-text)!important}
html[data-tint] .u-num-ctrl{background:var(--s-input)!important;border-color:var(--line)!important}
html[data-tint] .u-num-ctrl input{border-left-color:var(--line)!important;border-right-color:var(--line)!important}
html[data-tint] .attr-editor-row,
html[data-tint] .u-text-attr-row{border-bottom-color:var(--line)!important}

/* ── 标签 ── */
html[data-tint] .tag.item{background:color-mix(in srgb,var(--card) 82%,var(--item))!important;color:var(--item)!important}
html[data-tint] .tag.clue{background:color-mix(in srgb,var(--card) 82%,var(--clue))!important;color:var(--clue)!important}
html[data-tint] .tag.npc{background:color-mix(in srgb,var(--card) 82%,var(--npc))!important;color:var(--npc)!important}
html[data-tint] .remain.ok{background:color-mix(in srgb,var(--card) 82%,var(--open))!important;color:var(--open)!important}

/* ── 快捷栏、地图、日志、物资 ── */
html[data-tint] :is(.pc,.nc) select.prm{background:var(--s-input)!important;border-color:var(--line)!important}
html[data-tint] :is(.pc,.nc) .as span:hover{background:var(--s-sel)!important}
html[data-tint] [data-entity-card] select{background:var(--s-input)!important;border-color:var(--line)!important}
html[data-tint] #markerBar{background:var(--card)!important;border-color:var(--line)!important}
html[data-tint] .marker-bar-btn{background:var(--s-input)!important}
html[data-tint] .dr{background:var(--card)!important}
html[data-tint] .lg{background:var(--s-input)!important}
html[data-tint] .lg.day{background:var(--s-sel)!important}
html[data-tint] .prow2{background:var(--card)!important}

/* ── 弹窗、提示、引导 ── */
html[data-tint] dialog{background:var(--s-dialog)!important;border-color:var(--line)!important}
html[data-tint] #toast{background:var(--card)!important;border-color:var(--accent)!important}
html[data-tint] #tourBubble{background:var(--panel)!important}
html[data-tint] #tourBubble::before{background:var(--panel)!important}
html[data-tint] .tour-btn-next{background:var(--accent)!important;border-color:var(--accent)!important;color:var(--s-onaccent)!important}
html[data-tint] .tour-btn-finish{background:var(--open)!important;border-color:var(--open)!important;color:var(--s-onopen)!important}

/* ── 滚动条、关系图背景 ── */
html[data-tint] ::-webkit-scrollbar-thumb{background:var(--s-scroll)!important}
html[data-tint] ::-webkit-scrollbar-thumb:hover{background:var(--mute)!important}
html[data-tint] :is(#bgMain,#npcLibDetail) .detail-col{scrollbar-color:var(--s-scroll) transparent!important}
html[data-tint] .rel-canvas-wrap{background-color:var(--bg)!important;
  background-image:radial-gradient(var(--line) 1px,transparent 1px)!important}
'''


def node_check(code, label):
    node = shutil.which("node")
    if not node:
        print(f"（未检测到 node，已跳过 {label} 的语法检查）")
        return
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "x.mjs"
        p.write_text(code, encoding="utf-8")
        r = subprocess.run([node, "--check", str(p)], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"{label} 语法检查失败，未写入任何文件：\n{r.stderr}")


def read_js(path):
    raw = path.read_bytes().decode("utf-8")
    bom = raw.startswith("\ufeff")
    if bom:
        raw = raw[1:]
    crlf = "\r\n" in raw
    return raw.replace("\r\n", "\n"), bom, crlf


def write_js(path, text, bom, crlf):
    out = text.replace("\n", "\r\n") if crlf else text
    path.write_bytes((("\ufeff" if bom else "") + out).encode("utf-8"))


for f in (HB, TH):
    if not f.exists():
        sys.exit(f"找不到 {f.relative_to(ROOT)}，请把脚本放在项目根目录")

# ── 1. 删除分栏 ─────────────────────────────────────────────
hb, hb_bom, hb_crlf = read_js(HB)
LEFT = re.compile(
    r"\bcols\b|paginate|hbpColsBtn|toggleCols|hbp-cols|hbp-pg|"
    r"fontRepage|hbpShell|hbpFreeze|house_dm_hbp_cols")
hb_new = hb

if LEFT.search(hb):
    def sub(pattern, repl, text, label, required=True):
        new, n = re.subn(pattern, repl, text, count=1)
        if required and n != 1:
            sys.exit(f"[{label}] 没有匹配到；未写入任何文件。")
        return new

    hb_new = sub(r"/\* HOUSE_DM_HBP_(?:COLUMNS|PAGES)_V1 \*/[\s\S]*?"
                 r"(?=@media print\{\s*\.hbp-paper\{box-shadow:none)",
                 "", hb_new, "分栏样式")
    hb_new = sub(r"let cols = false;[\s\S]*?function toggleCols\(\) \{[\s\S]*?\n\}\n",
                 "const docClass = () => 'hbp-paper hbp-' + paper + "
                 "(uiState.edit ? ' hbp-edit' : '');\n",
                 hb_new, "分栏变量与切换函数")
    hb_new = sub(r"// HOUSE_DM_HBP_PAGES_V\d\n[\s\S]*?(?=function render\(\) \{)",
                 "", hb_new, "分页代码")
    hb_new = sub(r"[ \t]*if \(cols\) paginateInto\(doc, built\.html\);\s*"
                 r"else doc\.innerHTML = built\.html;",
                 "  doc.innerHTML = built.html;", hb_new, "预览渲染")
    hb_new = sub(r"[ \t]*byId\('hbpColsBtn'\)\?\.classList\.toggle\('on', cols\);\n?",
                 "", hb_new, "按钮状态", required=False)
    hb_new = sub(r"let \{ html \} = buildDoc\(false, dm\);\s*"
                 r"if \(cols\) html = paginateHtml\(html\);",
                 "const { html } = buildDoc(false, dm);", hb_new, "导出分页")
    hb_new = sub(r"\s*\+\s*\(cols \? ' hbp-cols' : ''\)", "", hb_new,
                 "导出类名", required=False)
    hb_new = sub(r"[ \t]*'<button type=\"button\" id=\"hbpColsBtn\"[^\n]*\n",
                 "", hb_new, "工具栏按钮")
    hb_new = sub(r"[ \t]*else if \(act === 'cols'\) toggleCols\(\);\n",
                 "", hb_new, "按钮点击处理")

    left = [m.group(0) for m in LEFT.finditer(hb_new)]
    if left:
        sys.exit("删除后仍有残留，未写入任何文件：" + "、".join(sorted(set(left))) +
                 "\n请运行：Select-String -Path .\\js\\handbookPage.js "
                 "-Pattern 'cols|paginate|hbp-pg' 并把结果发给我。")
    node_check(hb_new, "handbookPage.js")
    print("handbookPage.js：分栏功能已从内存中清除，检查通过。")
else:
    print("handbookPage.js：未发现分栏代码，跳过。")

# ── 2. 风格系统 ─────────────────────────────────────────────
th_old, th_bom, th_crlf = read_js(TH)
if "export function applyTheme" not in th_old:
    sys.exit("js/theme.js 不是预期的文件（缺少 applyTheme），未写入任何文件。")
node_check(THEME_JS, "theme.js")

# ── 3. 备份并写入 ───────────────────────────────────────────
stamp = time.strftime("%Y%m%d-%H%M%S")
backup = ROOT.parent / f"{ROOT.name}-skins-backups" / stamp
(backup / "js").mkdir(parents=True, exist_ok=True)
(backup / "css").mkdir(parents=True, exist_ok=True)
shutil.copy2(HB, backup / "js" / HB.name)
shutil.copy2(TH, backup / "js" / TH.name)
if SK.exists():
    shutil.copy2(SK, backup / "css" / SK.name)

if hb_new != hb:
    write_js(HB, hb_new, hb_bom, hb_crlf)
write_js(TH, THEME_JS, th_bom, th_crlf)
SK.write_text(SKINS_CSS, encoding="utf-8")

print("完成。备份在：", backup)
print("已写入：js/theme.js、css/skins.css" + ("、js/handbookPage.js" if hb_new != hb else ""))