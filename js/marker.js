// js/marker.js — 地图标记系统
import { D, uid, esc } from './data.js';
import { uiState, save, toast } from './core.js';

// ════════════════════════════════════════════════════════════
// 1. 数据迁移
// ════════════════════════════════════════════════════════════
function ensureMarkers() {
  if (!Array.isArray(D.markers))     D.markers     = [];
  if (!Array.isArray(D.markerTypes)) D.markerTypes = [];
}

// ════════════════════════════════════════════════════════════
// 2. 标记层渲染（编辑/带团模式均可拖拽）
// ════════════════════════════════════════════════════════════
export function renderMarkerLayer() {
  ensureMarkers();
  const layer = document.getElementById('markerLayer');
  if (!layer) return;

  layer.style.transform = `translate(${uiState.pan?.x ?? 0}px, ${uiState.pan?.y ?? 0}px)`;

  layer.innerHTML = D.markers.map(m => `
    <div class="map-marker"
         data-id="${m.id}"
         data-label="${esc(m.label)}"
         style="left:${m.x}px; top:${m.y}px; background:${m.color}; border-color:${m.color};"
         title="${esc(m.label)}">
      <span class="map-marker-text">${esc(m.text || m.label?.[0] || '?')}</span>
      <button class="map-marker-del"
              onclick="event.stopPropagation();deleteMarker('${m.id}')"
              title="删除此标记">✕</button>
    </div>
  `).join('');

  layer.querySelectorAll('.map-marker').forEach(el => bindMarkerDrag(el));
}

// ════════════════════════════════════════════════════════════
// 3. 拖拽（不区分模式，始终可用）
// ════════════════════════════════════════════════════════════
function bindMarkerDrag(el) {
  let dragging = false, startX, startY, origX, origY;
  const id = el.dataset.id;

  el.addEventListener('pointerdown', e => {
    if (e.target.classList.contains('map-marker-del')) return;
    e.stopPropagation();
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    const m = D.markers.find(x => x.id === id);
    if (!m) return;
    origX = m.x;
    origY = m.y;
    el.setPointerCapture(e.pointerId);
    el.style.zIndex  = 999;
    el.style.opacity = '0.8';
    el.style.cursor  = 'grabbing';
  });

  el.addEventListener('pointermove', e => {
    if (!dragging) return;
    const m = D.markers.find(x => x.id === id);
    if (!m) return;
    m.x = origX + (e.clientX - startX);
    m.y = origY + (e.clientY - startY);
    el.style.left = m.x + 'px';
    el.style.top  = m.y + 'px';
  });

  el.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    el.style.zIndex  = '';
    el.style.opacity = '';
    el.style.cursor  = '';
    save();
  });
}

// ════════════════════════════════════════════════════════════
// 4. 新增标记实例（放置在画布可视中心）
// ════════════════════════════════════════════════════════════
export function addMarker(label, text, color) {
  ensureMarkers();
  const wrap = document.getElementById('mapWrap');
  const panX = uiState.pan?.x ?? 0;
  const panY = uiState.pan?.y ?? 0;
  const cx = (wrap ? wrap.clientWidth  / 2 : 400) - panX;
  const cy = (wrap ? wrap.clientHeight / 2 : 300) - panY;
  D.markers.push({
    id:    uid(),
    label: label || '标记',
    text:  text  || (label ? [...label][0] : '?'),
    color: color || '#e0605e',
    x: cx - 13,
    y: cy - 13,
  });
  save();
  renderMarkerLayer();
  if (typeof toast === 'function') toast(`📌 「${label}」已放置在画布中心，可拖拽定位`);
}

// ════════════════════════════════════════════════════════════
// 5. 删除标记实例
// ════════════════════════════════════════════════════════════
export function deleteMarker(id) {
  D.markers = D.markers.filter(x => x.id !== id);
  save();
  renderMarkerLayer();
}

// ════════════════════════════════════════════════════════════
// 6. 菜单栏状态：是否处于管理模式
// ════════════════════════════════════════════════════════════
let barManageMode = false;

export function toggleMarkerBarManage() {
  barManageMode = !barManageMode;
  renderMarkerBar();
}

// ════════════════════════════════════════════════════════════
// 7. 预设类型（内置，可被用户删除后存入 D.removedPresets）
// ════════════════════════════════════════════════════════════
const PRESET_MARKERS = [
  { label: '镜子',    text: '镜', color: '#4aa8d8', preset: true },
  { label: '陷阱',    text: '阱', color: '#e0605e', preset: true },
  { label: '线索',    text: '索', color: '#e8a13a', preset: true },
  { label: '关键NPC', text: 'N',  color: '#b27cd8', preset: true },
  { label: '危险',    text: '！', color: '#d9534f', preset: true },
  { label: '出口',    text: '出', color: '#4cc9a0', preset: true },
];

function getVisiblePresets() {
  ensureMarkers();
  const removed = D.removedPresets || [];
  return PRESET_MARKERS.filter(p => !removed.includes(p.label));
}

export function deleteMarkerType(label, isPreset) {
  ensureMarkers();
  if (isPreset) {
    if (!Array.isArray(D.removedPresets)) D.removedPresets = [];
    if (!D.removedPresets.includes(label)) D.removedPresets.push(label);
  } else {
    D.markerTypes = D.markerTypes.filter(t => t.label !== label);
  }
  save();
  renderMarkerBar();
}

// ════════════════════════════════════════════════════════════
// 8. 菜单栏渲染
// ════════════════════════════════════════════════════════════
export function renderMarkerBar() {
  ensureMarkers();
  const el = document.getElementById('markerBarBtns');
  if (!el) return;

  const allTypes = [
    ...getVisiblePresets(),
    ...D.markerTypes,
  ];

  if (barManageMode) {
    el.innerHTML = allTypes.map(p => `
      <span class="marker-bar-item">
        <button class="marker-bar-btn manage"
                title="「${esc(p.label)}」">
          <i style="background:${p.color}">${esc(p.text)}</i>
          ${esc(p.label)}
        </button>
        <button class="marker-bar-item-del"
                onclick="deleteMarkerType('${esc(p.label)}',${!!p.preset})"
                title="删除此类型">✕</button>
      </span>
    `).join('');
  } else {
    el.innerHTML = allTypes.map(p => `
      <button class="marker-bar-btn"
              onclick="addMarker('${esc(p.label)}','${esc(p.text)}','${p.color}')"
              title="点击放置「${p.label}」标记">
        <i style="background:${p.color}">${esc(p.text)}</i>
        ${esc(p.label)}
      </button>
    `).join('');
  }

  const manageBtn = document.getElementById('markerBarManageBtn');
  if (manageBtn) {
    manageBtn.textContent = barManageMode ? '✓ 完成' : '✎ 管理';
    manageBtn.style.color = barManageMode ? 'var(--accent)' : '';
  }
}

// ════════════════════════════════════════════════════════════
// 9. 自定义类型弹窗
// ════════════════════════════════════════════════════════════
export function openMarkerCustom() {
  const lb = document.getElementById('mcLabel');
  const tx = document.getElementById('mcText');
  const cl = document.getElementById('mcColor');
  if (lb) lb.value = '';
  if (tx) tx.value = '';
  if (cl) cl.value = '#e0605e';
  document.getElementById('markerMgrDlg').showModal();
}

export function addCustomMarker() {
  ensureMarkers();
  const label = document.getElementById('mcLabel').value.trim();
  const text  = document.getElementById('mcText').value.trim();
  const color = document.getElementById('mcColor').value;
  if (!label) {
    if (typeof toast === 'function') toast('请填写标记名称');
    return;
  }
  const resolvedText = text || [...label][0];

  if (!D.markerTypes.find(t => t.label === label)) {
    D.markerTypes.push({ label, text: resolvedText, color });
  }

  addMarker(label, resolvedText, color);
  renderMarkerBar();
  save();
  document.getElementById('markerMgrDlg').close();
}

// ════════════════════════════════════════════════════════════
// 10. 监听画布平移，同步标记层位置
// ════════════════════════════════════════════════════════════
export function initMarker() {
  const grid = document.getElementById('grid');
  if (grid) {
    new MutationObserver(() => {
      const layer = document.getElementById('markerLayer');
      if (layer) {
        layer.style.transform =
          `translate(${uiState.pan?.x ?? 0}px, ${uiState.pan?.y ?? 0}px)`;
      }
    }).observe(grid, { attributes: true, attributeFilter: ['style'] });
  }

  // ── 修复：延迟两帧渲染，等地图 pan 状态与 centerView() 就绪后再同步标记位置 ──
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      renderMarkerLayer();
      renderMarkerBar();
    });
  });
}

// ════════════════════════════════════════════════════════════
// 11. 全局事件
// ════════════════════════════════════════════════════════════
window.addEventListener('trpg-ui-update',   () => renderMarkerLayer());
window.addEventListener('trpg-data-loaded', () => {
  // 同样延迟两帧，确保 trpg-data-loaded 后地图已完成初始平移
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      renderMarkerLayer();
      renderMarkerBar();
    });
  });
});

// ════════════════════════════════════════════════════════════
// 12. 挂载到 window
// ════════════════════════════════════════════════════════════
Object.assign(window, {
  addMarker,
  deleteMarker,
  deleteMarkerType,
  toggleMarkerBarManage,
  openMarkerCustom,
  addCustomMarker,
  renderMarkerLayer,
  renderMarkerBar,
});