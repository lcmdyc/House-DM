// js/marker.js — 地图标记、类型管理与统一拖拽委托
import { D, uid, esc } from '../base/data.js';
import { uiState, save, toast } from '../core.js';

const byId = id => document.getElementById(id);
const sameId = (a, b) => String(a) === String(b);
const getMarker = id => D.markers.find(marker => sameId(marker.id, id));

const PRESET_MARKERS = [
  { label: '镜子', text: '镜', color: '#4aa8d8', preset: true },
  { label: '陷阱', text: '阱', color: '#e0605e', preset: true },
  { label: '线索', text: '索', color: '#e8a13a', preset: true },
  { label: '关键NPC', text: 'N', color: '#b27cd8', preset: true },
  { label: '危险', text: '！', color: '#d9534f', preset: true },
  { label: '出口', text: '出', color: '#4cc9a0', preset: true }
];

let barManageMode = false;
let activeDrag = null;
let initialized = false;
let panObserver = null;

const safeColor = value =>
  /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(value))
    ? String(value)
    : '#e0605e';

const finite = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

function ensureMarkers() {
  // 存档主要由 data.js 迁移；保留旧业务入口的字段补齐。
  D.markers ??= [];
  D.markerTypes ??= [];
  D.removedPresets ??= [];
}

function visibleTypes() {
  ensureMarkers();
  return [
    ...PRESET_MARKERS.filter(type => !D.removedPresets.includes(type.label)),
    ...D.markerTypes.map(type => ({ ...type, preset: false }))
  ];
}

function syncPan() {
  const layer = byId('markerLayer');
  if (!layer) return;
  layer.style.transform =
    `translate(${finite(uiState.pan?.x)}px, ${finite(uiState.pan?.y)}px)`;
}

function persist() {
  try {
    save();
    return true;
  } catch (error) {
    console.error('地图标记保存失败：', error);
    toast('标记修改未保存，请勿刷新；先导出备份');
    return false;
  }
}

// ── 标记层 ────────────────────────────────────────────────

export function renderMarkerLayer() {
  ensureMarkers();
  syncPan();

  const layer = byId('markerLayer');
  if (!layer || activeDrag) return;

  layer.innerHTML = D.markers.map(marker => {
    const label = String(marker.label || '标记');
    const text = String(marker.text || [...label][0] || '?');
    const color = safeColor(marker.color);

    return `<div class="map-marker"
      data-id="${esc(marker.id)}"
      data-label="${esc(label)}"
      style="left:${finite(marker.x)}px;top:${finite(marker.y)}px;background:${color};border-color:${color};touch-action:none"
      title="${esc(label)}">
      <span class="map-marker-text">${esc(text)}</span>
      <button type="button" class="map-marker-del"
        data-marker-delete
        title="删除此标记" aria-label="删除${esc(label)}">✕</button>
    </div>`;
  }).join('');
}

// ── 标记拖动 ──────────────────────────────────────────────

/**
 * commit：保存最终位置；
 * cancel：恢复起点；
 * discard：远端数据替换，不再修改旧标记。
 */
function finishDrag(mode = 'cancel') {
  const drag = activeDrag;
  if (!drag) return;

  // 先清空状态，释放捕获时触发的事件不能重复结束拖动。
  activeDrag = null;

  const current = getMarker(drag.marker.id);
  const stillCurrent = current === drag.marker;

  // 移动只更新临时坐标；取消时不修改 D，也不覆盖其他保存。
  // 正常结束前检查原坐标是否被其他操作改变。
  const positionUnchanged = stillCurrent &&
    finite(current.x) === drag.x && finite(current.y) === drag.y;

  drag.element.style.zIndex = '';
  drag.element.style.opacity = '';
  drag.element.style.cursor = '';

  try {
    if (drag.element.hasPointerCapture(drag.pointerId)) {
      drag.element.releasePointerCapture(drag.pointerId);
    }
  } catch (error) {
    console.warn('释放标记指针捕获失败：', error);
  }

  if (mode === 'commit' && positionUnchanged &&
      (drag.current.x !== drag.x || drag.current.y !== drag.y)) {
    current.x = drag.current.x;
    current.y = drag.current.y;
    persist();
  }

  renderMarkerLayer();
}

function startDrag(event) {
  const element = event.target.closest?.('.map-marker[data-id]');
  if (!element || !byId('markerLayer')?.contains(element)) return;

  // 删除按钮与标记拖动都不能启动地图画布平移。
  event.stopPropagation();
  if (event.target.closest?.('[data-marker-delete]')) return;
  if (activeDrag || event.button !== 0 || event.isPrimary === false) return;

  const marker = getMarker(element.dataset.id);
  if (!marker) return;

  event.preventDefault();

  activeDrag = {
    marker,
    element,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    x: finite(marker.x),
    y: finite(marker.y),
    current: {
      x: finite(marker.x),
      y: finite(marker.y)
    }
  };

  try {
    element.setPointerCapture(event.pointerId);
  } catch (error) {
    // window 上仍监听 move/up，捕获失败时也能正常清理。
    console.warn('标记指针捕获失败：', error);
  }

  element.style.zIndex = '999';
  element.style.opacity = '0.8';
  element.style.cursor = 'grabbing';
}

function moveDrag(event) {
  const drag = activeDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;

  if (getMarker(drag.marker.id) !== drag.marker) {
    finishDrag('discard');
    return;
  }

  drag.current = {
    x: drag.x + event.clientX - drag.startX,
    y: drag.y + event.clientY - drag.startY
  };
  drag.element.style.left = `${drag.current.x}px`;
  drag.element.style.top = `${drag.current.y}px`;
}

// ── 新增与删除实例 ────────────────────────────────────────

function appendMarker(label, text, color) {
  ensureMarkers();

  const resolvedLabel = String(label || '标记');
  const wrap = byId('mapWrap');
  const x = (wrap ? wrap.clientWidth / 2 : 400) - finite(uiState.pan?.x);
  const y = (wrap ? wrap.clientHeight / 2 : 300) - finite(uiState.pan?.y);

  const marker = {
    id: uid(),
    label: resolvedLabel,
    text: String(text || [...resolvedLabel][0] || '?'),
    color: safeColor(color),
    x: x - 13,
    y: y - 13
  };

  D.markers.push(marker);
  return marker;
}

export function addMarker(label, text, color) {
  const marker = appendMarker(label, text, color);
  const saved = persist();
  renderMarkerLayer();

  if (saved) {
    toast(`📌 「${marker.label}」已放置在画布中心，可拖拽定位`);
  }
  return marker;
}

export function deleteMarker(id) {
  const marker = getMarker(id);
  if (!marker) return false;

  if (activeDrag?.marker === marker) finishDrag('cancel');

  D.markers.splice(D.markers.indexOf(marker), 1);
  persist();
  renderMarkerLayer();
  return true;
}

// ── 类型管理 ──────────────────────────────────────────────

export function toggleMarkerBarManage() {
  barManageMode = !barManageMode;
  renderMarkerBar();
}

export function deleteMarkerType(label, isPreset) {
  ensureMarkers();
  const name = String(label);

  if (isPreset) {
    if (!PRESET_MARKERS.some(type => type.label === name)) return false;
    if (D.removedPresets.includes(name)) return false;
    D.removedPresets.push(name);
  } else {
    const remaining = D.markerTypes.filter(type => type.label !== name);
    if (remaining.length === D.markerTypes.length) return false;
    D.markerTypes = remaining;
  }

  // 删除类型不删除已经放置的标记实例。
  persist();
  renderMarkerBar();
  return true;
}

export function renderMarkerBar() {
  const box = byId('markerBarBtns');
  if (!box) return;

  box.innerHTML = visibleTypes().map(type => {
    const label = String(type.label || '标记');
    const text = String(type.text || [...label][0] || '?');
    const color = safeColor(type.color);

    if (barManageMode) {
      return `<span class="marker-bar-item">
        <button type="button" class="marker-bar-btn manage"
          title="「${esc(label)}」">
          <i style="background:${color}">${esc(text)}</i>
          ${esc(label)}
        </button>
        <button type="button" class="marker-bar-item-del"
          data-marker-type-delete="${esc(label)}"
          data-marker-preset="${type.preset ? 'true' : 'false'}"
          title="删除此类型" aria-label="删除${esc(label)}类型">✕</button>
      </span>`;
    }

    return `<button type="button" class="marker-bar-btn"
      data-marker-add
      data-marker-label="${esc(label)}"
      data-marker-text="${esc(text)}"
      data-marker-color="${color}"
      title="点击放置「${esc(label)}」标记">
      <i style="background:${color}">${esc(text)}</i>
      ${esc(label)}
    </button>`;
  }).join('');

  const button = byId('markerBarManageBtn');
  if (button) {
    button.textContent = barManageMode ? '✓ 完成' : '✎ 管理';
    button.style.color = barManageMode ? 'var(--accent)' : '';
  }
}

// ── 自定义类型 ────────────────────────────────────────────

export function openMarkerCustom() {
  const label = byId('mcLabel');
  const text = byId('mcText');
  const color = byId('mcColor');
  if (label) label.value = '';
  if (text) text.value = '';
  if (color) color.value = '#e0605e';

  const dialog = byId('markerMgrDlg');
  if (dialog && !dialog.open) dialog.showModal();
  label?.focus();
}

export function addCustomMarker() {
  ensureMarkers();

  const labelInput = byId('mcLabel');
  const textInput = byId('mcText');
  const colorInput = byId('mcColor');
  if (!labelInput || !textInput || !colorInput) return false;

  const label = labelInput.value.trim();
  if (!label) {
    toast('请填写标记名称');
    labelInput.focus();
    return false;
  }

  const text = textInput.value.trim() || [...label][0];
  const color = safeColor(colorInput.value);

  // 同名自定义类型不重复创建，也不静默覆盖已有配置。
  if (!D.markerTypes.some(type => type.label === label)) {
    D.markerTypes.push({ label, text, color });
  }

  appendMarker(label, text, color);
  const saved = persist();
  renderMarkerLayer();
  renderMarkerBar();
  byId('markerMgrDlg')?.close();

  if (saved) toast(`📌 「${label}」已放置在画布中心，可拖拽定位`);
  return true;
}

// ── 初始化与地图平移同步 ──────────────────────────────────

export function initMarker() {
  if (initialized) return;
  const layer = byId('markerLayer');
  if (!layer) return;
  initialized = true;

  layer.addEventListener('pointerdown', startDrag);

  layer.addEventListener('click', event => {
    // 不让标记点击传到画布。
    event.stopPropagation();
    const button = event.target.closest?.('[data-marker-delete]');
    if (!button) return;
    const marker = button.closest('.map-marker[data-id]');
    if (marker) deleteMarker(marker.dataset.id);
  });

  layer.addEventListener('lostpointercapture', event => {
    if (activeDrag && event.pointerId === activeDrag.pointerId) {
      finishDrag('cancel');
    }
  });

  window.addEventListener('pointermove', moveDrag);

  window.addEventListener('pointerup', event => {
    if (!activeDrag || event.pointerId !== activeDrag.pointerId) return;
    // 纳入抬起时的最终坐标。
    moveDrag(event);
    finishDrag('commit');
  });

  window.addEventListener('pointercancel', event => {
    if (activeDrag && event.pointerId === activeDrag.pointerId) {
      finishDrag('cancel');
    }
  });

  window.addEventListener('blur', () => finishDrag('cancel'));
  window.addEventListener('pagehide', () => finishDrag('cancel'));

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && activeDrag) {
      event.preventDefault();
      finishDrag('cancel');
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') finishDrag('cancel');
  });

  const bar = byId('markerBar');
  bar?.addEventListener('pointerdown', event => {
    // 菜单栏按钮不能启动地图平移。
    event.stopPropagation();
  });

  byId('markerBarBtns')?.addEventListener('click', event => {
    const remove = event.target.closest?.('[data-marker-type-delete]');
    if (remove) {
      event.preventDefault();
      deleteMarkerType(
        remove.dataset.markerTypeDelete,
        remove.dataset.markerPreset === 'true'
      );
      return;
    }

    const add = event.target.closest?.('[data-marker-add]');
    if (!add || barManageMode) return;
    event.preventDefault();
    addMarker(
      add.dataset.markerLabel,
      add.dataset.markerText,
      add.dataset.markerColor
    );
  });

  const grid = byId('grid');
  if (grid) {
    panObserver = new MutationObserver(syncPan);
    panObserver.observe(grid, {
      attributes: true,
      attributeFilter: ['style']
    });
  }

  renderMarkerLayer();
  renderMarkerBar();
}

// ── 数据与界面更新 ────────────────────────────────────────

window.addEventListener('trpg-ui-update', () => {
  renderMarkerLayer();
  renderMarkerBar();
});

window.addEventListener('trpg-data-loaded', () => {
  // 远端替换数据时，不恢复旧坐标，也不保存旧对象。
  finishDrag('discard');
  renderMarkerLayer();
  renderMarkerBar();
});

Object.assign(window, {
  addMarker, deleteMarker, deleteMarkerType,
  toggleMarkerBarManage, openMarkerCustom, addCustomMarker,
  renderMarkerLayer, renderMarkerBar, initMarker
});