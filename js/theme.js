// HOUSE_DM_SKINS_V1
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
