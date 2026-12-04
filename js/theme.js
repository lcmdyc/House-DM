// HOUSE_DM_UI_COMPLETE_FIX_V1
// js/theme.js — 主题切换 (ES6 Module)
import { toast } from './core.js';

export const THEMES = {
  dark: {
    '--bg': '#171c1a',
    '--panel': '#1c221f',
    '--card': '#232b26',
    '--card-hover': '#2a352e',
    '--line': '#354139',
    '--text': '#e1e8df',
    '--mute': '#a0ad9d',

    '--accent': '#9bbca5',
    '--accent-rgb': '155,188,165',

    '--danger': '#e2978b',
    '--item': '#8abbd0',
    '--clue': '#d8b477',
    '--npc': '#bba5ce',

    '--door': '#c8ae82',
    '--open': '#97c5a2',
    '--lock': '#e2978b',
    '--out': '#b8aa97',
    '--in': '#a0afd5',

    '--map-grid': 'rgba(155,188,165,0.045)'
  },
  light: {
    '--bg': '#f5f5f3',
    '--panel': '#fafaf8',
    '--card': '#ffffff',
    '--card-hover': '#f0f4ec',
    '--line': '#e0e6dc',
    '--text': '#29372f',
    '--mute': '#6f7c69',

    '--accent': '#416958',
    '--accent-rgb': '65,105,88',

    '--danger': '#ad514a',
    '--item': '#287b9b',
    '--clue': '#986b2f',
    '--npc': '#806397',

    '--door': '#947344',
    '--open': '#397653',
    '--lock': '#ad514a',
    '--out': '#796d5c',
    '--in': '#596fa1',

    '--map-grid': 'rgba(65,105,88,0.045)'
  }
};

export function applyTheme(t) {
  t = (t === 'light') ? 'light' : 'dark';
  const root = document.documentElement;
  const previousTheme = root.getAttribute('data-theme');
  
  // 行内 style 优先级最高，直接覆盖任何 CSS 文件
  Object.entries(THEMES[t]).forEach(([k, v]) => root.style.setProperty(k, v));
  root.setAttribute('data-theme', t);
  if (previousTheme !== t) {
    window.dispatchEvent(new CustomEvent('trpg-theme-changed', {
      detail: { theme: t, previousTheme }
    }));
  }
  
  try { localStorage.setItem('trpg_theme', t); } catch(_) {}
  
  const btn = document.getElementById('themeBtn');
  if (btn) btn.textContent = t === 'light' ? '☀️ 浅色' : '🌙 深色';
}

export function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme') || 'dark';
  const next = cur === 'light' ? 'dark' : 'light';
  applyTheme(next);
  toast(`已切换为 ${next === 'light' ? '☀️ 浅色' : '🌙 深色'} 配色`);
}

// ════════════════════════════════════════════════════════════
// 初始化与挂载
// ════════════════════════════════════════════════════════════
let stored = 'dark';
try { 
  const v = localStorage.getItem('trpg_theme'); 
  if (v === 'light' || v === 'dark') stored = v; 
} catch(_) {}

applyTheme(stored);

// 绑定按钮，只绑一次 (type="module" 脚本执行时 DOM 已就绪)
const themeBtn = document.getElementById('themeBtn');
if (themeBtn) themeBtn.addEventListener('click', toggleTheme);

// 挂载到 window 以防 HTML 中有内联调用
window.toggleTheme = toggleTheme;