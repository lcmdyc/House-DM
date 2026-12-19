// js/map.js — 地图渲染、平移、房间操作与门配置
import {
  D, room, at, sideOf, SIDES, OPP, DOOR_T,
  doorSym, blankRoom, playersIn, esc, isGot, hbOrderAdd
} from '../base/data.js';
import {
  uiState, save, toast, chipHtml, createLazySave
} from '../core.js';

const byId = id => document.getElementById(id);
const sameId = (a, b) => String(a) === String(b);
const getRoom = id => D.rooms.find(value => sameId(value.id, id));
const lazySave = createLazySave(500);

// 与当前 map.css 的 .cell 宽度一致。
const CELL_WIDTH = 140;

const PAN_EXCLUSIONS = [
  'button', 'input', 'select', 'textarea', 'a',
  '.add', '.empty', '.dr', '.map-marker',
  '#markerLayer', '#markerBar'
].join(',');

let initialized = false;
let drag = null;
let suppressClick = false;
let suppressTimer = null;
let lastGridMarkup = '';

const finite = value => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const safeColor = value =>
  /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(value))
    ? String(value)
    : '#b27cd8';

const validSide = side => SIDES.some(([key]) => key === side);
const validDoor = type =>
  Object.prototype.hasOwnProperty.call(DOOR_T, type);

// ── 平移与居中 ────────────────────────────────────────────

function applyPan() {
  const wrap = byId('mapWrap');
  const grid = byId('grid');
  if (!wrap || !grid) return;

  uiState.pan ??= { x: 0, y: 0 };
  uiState.pan.x = finite(uiState.pan.x);
  uiState.pan.y = finite(uiState.pan.y);

  const { x, y } = uiState.pan;
  grid.style.transform = `translate(${x}px,${y}px)`;
  wrap.style.backgroundPosition = `${x}px ${y}px`;

  // 同步现有标记层；marker.js 的观察器仍可保持兼容。
  const layer = byId('markerLayer');
  if (layer) layer.style.transform = `translate(${x}px,${y}px)`;
}

export function centerView() {
  const wrap = byId('mapWrap');
  const grid = byId('grid');
  if (!wrap || !grid || !wrap.clientWidth || !wrap.clientHeight) return;

  uiState.pan ??= { x: 0, y: 0 };
  uiState.pan.x = Math.round((wrap.clientWidth - grid.offsetWidth) / 2);
  uiState.pan.y = Math.round((wrap.clientHeight - grid.offsetHeight) / 2);
  applyPan();
}

function clearClickSuppression() {
  clearTimeout(suppressTimer);
  suppressTimer = null;
  suppressClick = false;
}

function finishPan(allowClickSuppression = false) {
  const moved = !!drag?.moved;
  drag = null;
  byId('mapWrap')?.classList.remove('dragging');

  clearClickSuppression();
  if (allowClickSuppression && moved) {
    // 浏览器随后产生的 click 不能打开刚拖过的房间。
    suppressClick = true;
    suppressTimer = setTimeout(clearClickSuppression, 400);
  }
}

export function initMapEvents() {
  if (initialized) return;
  const wrap = byId('mapWrap');
  if (!wrap) return;
  initialized = true;

  wrap.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || event.isPrimary === false) return;
    if (event.target.closest?.(PAN_EXCLUSIONS)) return;

    clearClickSuppression();
    drag = {
      pointerId: event.pointerId,
      sx: event.clientX,
      sy: event.clientY,
      px: finite(uiState.pan?.x),
      py: finite(uiState.pan?.y),
      moved: false
    };
  });

  window.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.pointerId) return;

    const dx = event.clientX - drag.sx;
    const dy = event.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;

    drag.moved = true;
    wrap.classList.add('dragging');
    uiState.pan.x = drag.px + dx;
    uiState.pan.y = drag.py + dy;
    applyPan();
  });

  window.addEventListener('pointerup', event => {
    if (drag && event.pointerId === drag.pointerId) finishPan(true);
  });

  window.addEventListener('pointercancel', event => {
    if (drag && event.pointerId === drag.pointerId) finishPan();
  });

  window.addEventListener('blur', () => finishPan());

  wrap.addEventListener('click', event => {
    if (!suppressClick) return;
    clearClickSuppression();
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  wrap.addEventListener('wheel', event => {
    // 不截获菜单、表单与图钉上的滚动或控件操作。
    if (event.target.closest?.(PAN_EXCLUSIONS)) return;
    if (!event.deltaX && !event.deltaY) return;

    event.preventDefault();

    // deltaMode：0 像素、1 行、2 页。
    const scale = event.deltaMode === 1 ? 16 :
      event.deltaMode === 2 ? Math.max(1, wrap.clientHeight) : 1;

    const dx = finite(event.deltaX) * scale;
    const dy = finite(event.deltaY) * scale;

    uiState.pan.x = finite(uiState.pan?.x) -
      (event.shiftKey && !dx ? dy : dx);
    uiState.pan.y = finite(uiState.pan?.y) -
      (event.shiftKey && !dx ? 0 : dy);
    applyPan();
  }, { passive: false });

  wrap.addEventListener('click', event => {
    const action = event.target.closest?.('[data-map-action]');
    if (action) {
      event.preventDefault();

      if (action.dataset.mapAction === 'first') {
        if (uiState.edit) addFirst();
      } else if (action.dataset.mapAction === 'add') {
        if (uiState.edit) {
          addRoom(
            action.dataset.roomId,
            Number(action.dataset.dx),
            Number(action.dataset.dy)
          );
        }
      }
      return;
    }

    const node = event.target.closest?.('.room[data-map-room]');
    if (node && !event.target.closest?.(PAN_EXCLUSIONS)) {
      selectRoom(node.dataset.mapRoom);
    }
  });
}

// ── 地图 HTML ─────────────────────────────────────────────

function doorTitle(side, door) {
  const label = SIDES.find(([key]) => key === side)?.[1] || side;
  return `${label}：${DOOR_T[door.t] || '门'}${door.note ? '：' + door.note : ''}`;
}

function doorsHtml(value) {
  return SIDES.filter(([side]) => value.doors[side]).map(([side]) => {
    const door = value.doors[side];
    const type = validDoor(door.t) ? door.t : 'door';
    return `<i class="dr ${type} ${side}"
      title="${esc(doorTitle(side, door))}">${doorSym(type, side)}</i>`;
  }).join('');
}

function addButton(value, cssClass, dx, dy) {
  if (at(value.x + dx, value.y + dy)) return '';
  return `<button type="button" class="add ${cssClass}"
    data-map-action="add"
    data-room-id="${esc(value.id)}"
    data-dx="${dx}" data-dy="${dy}"
    title="新增相邻房间" aria-label="新增相邻房间">+</button>`;
}

export function renderMap() {
  const grid = byId('grid');
  if (!grid) return;

  if (!D.rooms.length) {
    grid.style.display = 'block';
    grid.style.gridTemplateColumns = '';
    grid.innerHTML = `<div class="empty">
      <p>地图还是空的</p>
      ${uiState.edit ? `<button type="button" class="primary"
        data-map-action="first">＋ 创建第一个房间</button>` : ''}
    </div>`;
    uiState.lastMin = null;
    centerView();
    return;
  }

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  const coordinates = new Map();

  D.rooms.forEach(value => {
    minX = Math.min(minX, value.x);
    maxX = Math.max(maxX, value.x);
    minY = Math.min(minY, value.y);
    maxY = Math.max(maxY, value.y);
    const key = `${value.x},${value.y}`;
    // 与旧 at() 一样，同坐标优先使用第一间房。
    if (!coordinates.has(key)) coordinates.set(key, value);
  });

  const columns = maxX - minX + 1;
  const rows = maxY - minY + 1;
  const validCoordinates = D.rooms.every(value =>
    Number.isSafeInteger(value.x) && Number.isSafeInteger(value.y)
  );
  if (!validCoordinates || !Number.isSafeInteger(columns) ||
      !Number.isSafeInteger(rows) || columns < 1 || rows < 1 ||
      columns * rows > 2500) {
    // 保留全部原始数据，不静默截断或重排房间。
    grid.style.display = 'block';
    grid.style.gridTemplateColumns = '';
    grid.innerHTML = `<div class="empty">
      <p>地图暂未绘制：坐标必须是安全整数，且地图范围不能超过 2500 格。</p>
      <p class="hint">房间数据仍然保留。请先导出备份，再检查房间坐标。</p>
    </div>`;
    uiState.lastMin = null;
    centerView();
    return;
  }

  grid.style.display = 'grid';
  grid.style.gridTemplateColumns =
    `repeat(${columns},${CELL_WIDTH}px)`;

  const npcsByRoom = new Map();
  D.npcs.forEach(npc => {
    if (!npc.roomId) return;
    const key = String(npc.roomId);
    if (!npcsByRoom.has(key)) npcsByRoom.set(key, []);
    npcsByRoom.get(key).push(npc);
  });

  const html = [];
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const value = coordinates.get(`${x},${y}`);
      if (!value) {
        html.push('<div class="cell"></div>');
        continue;
      }

      const here = playersIn(value.id);
      const total = value.items.length;
      const got = value.items.filter(isGot).length;
      const entities = value.entities.length;
      const npcs = npcsByRoom.get(String(value.id)) || [];

      html.push(`<div class="cell" data-rid="${esc(value.id)}">
        <div class="room${sameId(uiState.sel, value.id) ? ' sel' : ''}"
          data-map-room="${esc(value.id)}">
          <div class="name">${esc(value.name || '未命名')}</div>
          <div class="pl">${here.map(chipHtml).join('')}</div>
          <div class="stat">
            <span>${entities ? `🎭 ${entities} ` : ''}</span>
            <span>${total ? `📦 ${got}/${total}` : '—'}</span>
          </div>
        </div>
        ${npcs.length ? `<div class="room-npcs">
          ${npcs.map(npc => `<i class="npc-chip"
            style="background:${safeColor(npc.color)}"
            title="${esc(npc.name)}">
            ${esc([...String(npc.name || '')][0] || '?')}
          </i>`).join('')}
        </div>` : ''}
        ${doorsHtml(value)}
        ${uiState.edit
          ? addButton(value, 't', 0, -1) +
            addButton(value, 'bm', 0, 1) +
            addButton(value, 'l', -1, 0) +
            addButton(value, 'r', 1, 0)
          : ''}
      </div>`);
    }
  }

  const markup = html.join('');
  if (markup !== lastGridMarkup ||
      !grid.firstElementChild?.classList.contains('cell')) {
    grid.innerHTML = markup;
    lastGridMarkup = markup;
  }

  if (!uiState.lastMin ||
      uiState.lastMin.minX !== minX ||
      uiState.lastMin.minY !== minY) {
    centerView();
    uiState.lastMin = { minX, minY };
  } else {
    applyPan();
  }
}

// ── 房间操作 ──────────────────────────────────────────────

export function addFirst() {
  if (D.rooms.length) return false;
  const value = blankRoom(0, 0, '入口');
  D.rooms.push(value);
  hbOrderAdd(value.id);
  save();
  selectRoom(value.id);
  centerView();
  return true;
}

export function addRoom(id, dx, dy) {
  const source = getRoom(id);
  const side = sideOf(dx, dy);
  if (!source || !side) return false;
  if (at(source.x + dx, source.y + dy)) return false;

  const value = blankRoom(source.x + dx, source.y + dy);
  source.doors[side] = { t: 'door', note: '' };
  value.doors[OPP[side]] = { t: 'door', note: '' };
  D.rooms.push(value);
  hbOrderAdd(value.id);

  save();
  selectRoom(value.id);
  return true;
}

export function delRoom(id) {
  const value = getRoom(id);
  if (!value) return false;

  const hasPlayers = D.bg.some(bg => sameId(bg.roomId, value.id));
  const hasNpcs = D.npcs.some(npc => sameId(npc.roomId, value.id));

  if (!confirm(
    `确定删除「${value.name || '未命名房间'}」？` +
    (value.items.length ? '\n物资会回到未分配池。' : '') +
    (hasPlayers || hasNpcs ? '\n此处玩家和 NPC 会变成未定位。' : '') +
    (value.entities.length ? '\n房间内固定实体也会删除。' : '')
  )) return false;

  lazySave.cancel();
  D.pool.push(...value.items);

  [...D.bg, ...D.npcs].forEach(character => {
    if (sameId(character.roomId, value.id)) character.roomId = '';
  });

  D.rooms.splice(D.rooms.indexOf(value), 1);
  if (Array.isArray(D.hbRoomOrder)) {
    D.hbRoomOrder = D.hbRoomOrder.filter(
      roomId => String(roomId) !== String(value.id)
    );
  }

  if (sameId(uiState.sel, value.id)) {
    uiState.sel = null;
    uiState.selEntity = null;
  }

  // 自由图钉没有房间归属，不因删房间而删除。
  // 邻接房间的门仍保留，允许表示通往外部的出口。
  save();
  window.renderSide?.();
  window.renderEntitySide?.();
  return true;
}

export function selectRoom(id) {
  const value = getRoom(id);
  if (!value) return false;

  lazySave.flush();
  uiState.sel = value.id;
  uiState.selEntity = null;

  renderMap();
  window.renderSide?.();
  window.renderEntitySide?.();
  return true;
}

// ── 门操作 ────────────────────────────────────────────────

export function setDoor(side, type) {
  const value = getRoom(uiState.sel);
  if (!value || !validSide(side) || (type && !validDoor(type))) return false;

  if (!type) {
    delete value.doors[side];
  } else {
    value.doors[side] = {
      t: type,
      note: value.doors[side]?.note || ''
    };
  }

  lazySave.cancel();
  save();
  window.renderSide?.();
  return true;
}

export function setDoorNote(side, input) {
  const value = getRoom(uiState.sel);
  if (!value || !validSide(side) || !value.doors[side]) return false;

  value.doors[side].note = String(input ?? '');
  lazySave();
  return true;
}

export function doorLock(side) {
  const value = getRoom(uiState.sel);
  if (!value || !validSide(side)) return false;
  const door = value.doors[side];
  if (!door || !['door', 'lock'].includes(door.t)) return false;

  door.t = door.t === 'lock' ? 'door' : 'lock';
  lazySave.cancel();
  save();
  window.renderSide?.();
  toast(door.t === 'lock' ? '🔒 已上锁' : '🔓 已开锁');
  return true;
}

// side.js 仍通过 doorsCard() 获取门配置 HTML。
// 内联回调仅使用 SIDES 中固定的方向常量，不拼入用户 ID。
export function doorsCard(value) {
  if (!value) return '';

  if (uiState.edit) {
    const rows = SIDES.map(([side, label, dx, dy]) => {
      const door = value.doors[side];
      const neighbor = at(value.x + dx, value.y + dy);

      return `<div class="drow">
        <b>${label}</b>
        <select onchange="setDoor('${side}',this.value)"
          aria-label="${label}侧门类型">
          <option value="">▭ 墙</option>
          ${Object.entries(DOOR_T).map(([type, name]) => `
            <option value="${type}"
              ${door?.t === type ? 'selected' : ''}>${name}</option>`
          ).join('')}
        </select>
        ${door ? `<input type="text" value="${esc(door.note)}"
          placeholder="备注" aria-label="${label}侧门备注"
          oninput="setDoorNote('${side}',this.value)">`
          : `<span class="hint">
              ${neighbor ? '邻接：' + esc(neighbor.name || '未命名') : '无邻接房间'}
            </span>`}
      </div>`;
    }).join('');

    return `<div class="card"><h3>🚪 门与通道</h3>${rows}</div>`;
  }

  const rows = SIDES.filter(([side]) => value.doors[side])
    .map(([side, label, dx, dy]) => {
      const door = value.doors[side];
      const type = validDoor(door.t) ? door.t : 'door';
      const neighbor = at(value.x + dx, value.y + dy);
      const destination = neighbor
        ? esc(neighbor.name || '未命名')
        : '外部';

      return `<div class="drow">
        <i class="dr ${type}" style="position:static;flex:none">
          ${doorSym(type, side)}
        </i>
        <span style="flex:1">
          ${label} · ${DOOR_T[type]}
          ${type === 'in' ? '←' : '→'} ${destination}
          ${door.note ? `<span class="hint">　${esc(door.note)}</span>` : ''}
        </span>
        ${['door', 'lock'].includes(type) ? `
          <button type="button" onclick="doorLock('${side}')">
            ${type === 'lock' ? '🔓 开锁' : '🔒 上锁'}
          </button>` : ''}
      </div>`;
    }).join('');

  return `<div class="card"><h3>🚪 门与通道</h3>
    ${rows || '<span class="hint">封闭空间</span>'}
  </div>`;
}

// ── 数据与页面生命周期 ────────────────────────────────────

window.addEventListener('trpg-ui-update', renderMap);

window.addEventListener('trpg-data-loaded', () => {
  lazySave.cancel();
  finishPan();
  renderMap();
});

window.addEventListener('trpg-tab-changed', event => {
  if (event.detail?.tab !== 'workbench') {
    finishPan();
    lazySave.flush();
  } else {
    applyPan();
  }
});

window.addEventListener('pagehide', () => {
  finishPan();
  lazySave.flush();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    finishPan();
    lazySave.flush();
  }
});

Object.assign(window, {
  centerView, initMapEvents, renderMap,
  addFirst, addRoom, delRoom, selectRoom,
  setDoor, setDoorNote, doorLock, doorsCard
});