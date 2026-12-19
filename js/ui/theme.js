// HOUSE_DM_UNIFIED_DESIGN_V2
// js/ui/theme.js — 界面风格（配色 + 字体）统一管理系统
// 与手册页共享 10 套美学体系与 ZeoSeven 字体配置。
import { toast } from '../core.js';
import { TYPE_PROFILES, ensureProfileFonts } from './fonts.js';

const KEY = 'trpg_theme';

// 10 套全站统一美学主题（键名与手册完全对齐；保留 cyber 别名兼容旧存档）
export const SKINS = {
  dark: {
    name: '🌲 森系暗夜', base: 'dark', profile: 'archive',
    c: {
      bg: '#141917', panel: '#1a211e', card: '#212a26', hover: '#29352f',
      line: '#33423a', text: '#e3eae2', mute: '#94a597', accent: '#8fb89c',
      danger: '#e08679', item: '#7bb5cc', clue: '#dbb46c', npc: '#b89ed0',
      door: '#c7ab7c', open: '#7ec498', lock: '#e08679', out: '#b3a592',
      in: '#93a6d6', grid: 'rgba(143,184,156,0.045)'
    }
  },
  light: {
    name: '🌿 森系纸面', base: 'light', profile: 'archive',
    c: {
      bg: '#f2f4ef', panel: '#f8faf6', card: '#ffffff', hover: '#ebf1e7',
      line: '#d8e2d4', text: '#233028', mute: '#667668', accent: '#3b6854',
      danger: '#b84a42', item: '#267596', clue: '#9c6a22', npc: '#7a5996',
      door: '#8e6d3b', open: '#2f7a52', lock: '#b84a42', out: '#756958',
      in: '#4d669e', grid: 'rgba(59,104,84,0.045)'
    }
  },
  minimal: {
    name: '⬜ 现代极简', base: 'light', profile: 'modern',
    c: {
      bg: '#f4f4f5', panel: '#fafafa', card: '#ffffff', hover: '#efeff1',
      line: '#e2e2e6', text: '#18181b', mute: '#71717a', accent: '#27272a',
      danger: '#dc2626', item: '#0284c7', clue: '#ca8a04', npc: '#7c3aed',
      door: '#854d0e', open: '#16a34a', lock: '#dc2626', out: '#71717a',
      in: '#4f46e5'
    }
  },
  tech: {
    name: '🔷 科技未来', base: 'dark', profile: 'tech',
    c: {
      bg: '#090d14', panel: '#0e1520', card: '#131d2b', hover: '#1a273a',
      line: '#23344d', text: '#d8e8f8', mute: '#7a93b0', accent: '#00c8e8',
      danger: '#ff6478', item: '#38b6ff', clue: '#ffc845', npc: '#a985ff',
      door: '#daa858', open: '#2ee5a8', lock: '#ff6478', out: '#8e9aaf',
      in: '#6e85ff'
    }
  },
  neon: {
    name: '🌆 霓虹赛博', base: 'dark', profile: 'tech',
    c: {
      bg: '#0b0813', panel: '#120d1f', card: '#1a132d', hover: '#251b3f',
      line: '#38285c', text: '#f2e8ff', mute: '#9d88c4', accent: '#ff3ea5',
      danger: '#ff4f6d', item: '#26e6ff', clue: '#ffd43b', npc: '#bd7aff',
      door: '#ffae5c', open: '#2effad', lock: '#ff4f6d', out: '#b09ec7',
      in: '#7888ff'
    }
  },
  ancient: {
    name: '🏮 东方古风', base: 'light', profile: 'ancient',
    c: {
      bg: '#ece0c6', panel: '#f4ead4', card: '#faf3e3', hover: '#efe2c4',
      line: '#d5c29d', text: '#2b2017', mute: '#78644e', accent: '#9a2b1f',
      danger: '#b33628', item: '#2f6f7e', clue: '#a67614', npc: '#735085',
      door: '#876536', open: '#3f7852', lock: '#9a2b1f', out: '#786652',
      in: '#436291'
    }
  },
  western: {
    name: '🎩 古典欧美', base: 'light', profile: 'editorial',
    c: {
      bg: '#f3ede0', panel: '#f9f5eb', card: '#fffdf8', hover: '#efe7d6',
      line: '#d9cbb2', text: '#26211c', mute: '#6e6355', accent: '#7a1f2e',
      danger: '#a62c29', item: '#2b6a8a', clue: '#9c6b16', npc: '#694685',
      door: '#8a6638', open: '#35754d', lock: '#a62c29', out: '#6e6355',
      in: '#3e5c96'
    }
  },
  gothic: {
    name: '🦇 哥特恐怖', base: 'dark', profile: 'editorial',
    c: {
      bg: '#0e0b0b', panel: '#161111', card: '#1f1717', hover: '#2b1f1f',
      line: '#3d2b2b', text: '#e2d7c9', mute: '#948476', accent: '#c9323d',
      danger: '#e35d5b', item: '#6ba3b8', clue: '#cfa657', npc: '#ad8cc2',
      door: '#bd9658', open: '#68ab83', lock: '#e35d5b', out: '#9c8b7a',
      in: '#8795cf'
    }
  },
  typewriter: {
    name: '⌨️ 复古打字机', base: 'light', profile: 'typewriter',
    c: {
      bg: '#e5dfd0', panel: '#ede8da', card: '#f5f1e4', hover: '#e8e2d2',
      line: '#bfb8a4', text: '#242422', mute: '#66635a', accent: '#2b4c6f',
      danger: '#9e2a2b', item: '#286684', clue: '#8c6815', npc: '#644a80',
      door: '#7a653a', open: '#36754a', lock: '#9e2a2b', out: '#66635a',
      in: '#3a5794'
    }
  },
  grimoire: {
    name: '📜 秘法典籍', base: 'dark', profile: 'ancient',
    c: {
      bg: '#16110c', panel: '#1f1710', card: '#281e15', hover: '#34271b',
      line: '#4a3724', text: '#eee0c6', mute: '#a38d6d', accent: '#d6a63e',
      danger: '#dc6858', item: '#74b0c7', clue: '#e6bc4c', npc: '#bc96cf',
      door: '#cca162', open: '#7cb584', lock: '#dc6858', out: '#a89376',
      in: '#8d9ed6'
    }
  }
};

export const THEMES = SKINS;

const LEGACY_MAP = { cyber: 'tech' };

const MAP = {
  bg: '--bg', panel: '--panel', card: '--card', hover: '--card-hover',
  line: '--line', text: '--text', mute: '--mute', accent: '--accent',
  danger: '--danger', item: '--item', clue: '--clue', npc: '--npc',
  door: '--door', open: '--open', lock: '--lock', out: '--out',
  in: '--in', grid: '--map-grid'
};

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

function ink(hex) {
  const [r, g, b] = rgb(hex).map(v => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#14181c' : '#ffffff';
}

// HOUSE_DM_DEFAULT_SKIN_V1：首次打开（无本地记录）时使用的风格
const DEFAULT_SKIN = 'western';
let current = DEFAULT_SKIN;

export function normalizeSkinKey(id) {
  const mapped = LEGACY_MAP[id] || id;
  return Object.hasOwn(SKINS, mapped) ? mapped : DEFAULT_SKIN;
}

export function getCurrentSkin() {
  return current;
}

export function setSkin(id) {
  const key = normalizeSkinKey(id);
  const skin = SKINS[key];
  const root = document.documentElement;
  const previousSkin = root.getAttribute('data-skin');
  const previousBase = root.getAttribute('data-theme');

  ensureProfileFonts(skin.profile);
  const typo = TYPE_PROFILES[skin.profile] || TYPE_PROFILES.archive;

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
  root.style.setProperty('--s-font', typo.ui);
  root.style.setProperty('--s-font-head', typo.head);
  root.style.setProperty('--s-font-mono', typo.mono);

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
  label.title = '切换界面与默认手册风格';
  label.style.cssText = 'display:inline-flex;align-items:center;gap:4px';
  label.append('🎨 风格 ', select);

  const old = document.getElementById('themeBtn');
  if (old) old.replaceWith(label);
  else document.querySelector('header')?.append(label);
}

let stored = DEFAULT_SKIN;
try {
  const value = localStorage.getItem(KEY);
  if (value) stored = normalizeSkinKey(value);
} catch (_) { /* 忽略 */ }

setSkin(stored);
mountSelect();

window.toggleTheme = toggleTheme;
window.setSkin = setSkin;
