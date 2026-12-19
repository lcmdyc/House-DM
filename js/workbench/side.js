// HOUSE_DM_UI_COMPLETE_FIX_V1
// js/side.js — 房间侧栏、固定实体、物资与安全拖拽
import {
  D, pname, pcolor, esc, newEntity, uid, newAction, newOutcome
} from '../base/data.js';
import {
  uiState, save, toast, copyText, addLog,
  newItem, getItem, toggleItemOwner, createLazySave
} from '../core.js';

import { ENT_MARK } from '../base/entries.js';
const byId = id => document.getElementById(id);
const sameId = (a, b) => String(a) === String(b);
const getRoom = id => D.rooms.find(value => sameId(value.id, id));
const lazySave = createLazySave(600);

const ROOM_FIELDS = ['name', 'desc', 'dm', 'poolNote'];
const ITEM_FIELDS = ['name', 'desc', 'cond'];
const ENTITY_FIELDS = ['name', 'category', 'disposition', 'desc', 'dmNote'];
const CATEGORIES = [
  ['npc', 'NPC'], ['monster', '怪物'],
  ['trap', '陷阱/机关'], ['object', '交互物件']
];
const DRAG_FORMAT = 'application/x-house-dm-side';

let activeDrag = null;

function indexOf(list, value) {
  if (value === '' || value == null || typeof value === 'boolean') return null;
  const index = Number(value);
  return Number.isInteger(index) && index >= 0 && index < (list?.length || 0)
    ? index : null;
}

function colorOf(value, fallback = '#888888') {
  let hex = String(value || '');
  if (/^#[0-9a-f]{3}$/i.test(hex)) {
    hex = '#' + [...hex.slice(1)].map(char => char + char).join('');
  }
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex : fallback;
}

function roomName(id) {
  return id === '' || id == null
    ? '未定位'
    : getRoom(id)?.name || '未命名';
}

function currentEntity() {
  const selected = uiState.selEntity;
  const value = getRoom(uiState.sel);
  const entity = selected && value?.entities.find(item =>
    sameId(item.id, selected.id)
  );
  uiState.selEntity = entity || null;
  return entity || null;
}

function editing(element) {
  const focused = document.activeElement;
  return !!element?.contains(focused) &&
    !!focused?.matches?.('input, textarea, select, [contenteditable="true"]');
}

function flushEdits() {
  return lazySave.flush();
}

function refreshPanels(force = false) {
  renderSide(force);
  renderEntitySide(force);
}

function commit() {
  lazySave.cancel();
  let saved = true;
  try {
    save();
  } catch (error) {
    saved = false;
    // 修改仍在内存中，安排一次重试，错误提示由 core.save 提供。
    lazySave();
  }
  refreshPanels(true);
  return saved;
}

function button(action, label, attrs = '') {
  return `<button type="button" data-side-action="${action}" ${attrs}>${label}</button>`;
}

function textInput(binding, value, attrs = '') {
  return `<input type="text" ${binding} value="${esc(value)}" ${attrs}>`;
}

function textarea(binding, value, attrs = '') {
  return `<textarea ${binding} ${attrs}>${esc(value)}</textarea>`;
}

function copyValue(value, empty, success) {
  const text = String(value ?? '');
  if (!text.trim()) return toast(empty);
  copyText(text).then(ok => toast(ok ? success : '复制失败'));
}

// ── 复制：保留旧接口 ──────────────────────────────────────

export function copyDesc(id) {
  const item = getItem(id);
  if (!item) return false;
  copyValue(item.desc, '这张卡没有描述', '📋 已复制描述');
  return true;
}

export function copyRoomDesc() {
  const value = getRoom(uiState.sel);
  if (!value) return false;
  copyValue(value.desc, '房间还没有描述', '📋 已复制房间描述');
  return true;
}

export function copyEntityDesc() {
  const entity = currentEntity();
  if (!entity) return false;
  copyValue(entity.desc, '该实体还没有外观与台词', '📋 已复制外观台词');
  return true;
}

export function copyEntityOutcome(ai, oi) {
  const entity = currentEntity();
  const actionIndex = indexOf(entity?.actions, ai);
  if (actionIndex === null) return false;
  const action = entity.actions[actionIndex];
  const outcomeIndex = indexOf(action.outcomes, oi);
  if (outcomeIndex === null) return false;

  const outcome = action.outcomes[outcomeIndex];
  const text = String(outcome.result || '').trim() ||
    String(outcome.cond || '').trim();
  copyValue(
    text, '该条目没有内容',
    `📋 已复制触发 #${actionIndex + 1} · 条目 ${outcomeIndex + 1}`
  );
  return true;
}

// ── 角色定位与死亡状态 ────────────────────────────────────

export function setPlayerRoomFromRoom(value, rid) {
  const index = indexOf(D.players, value);
  const target = getRoom(rid);
  if (index === null || !target || !D.bg[index]) return false;

  const bg = D.bg[index];
  const old = bg.roomId || '';
  bg.roomId = sameId(old, target.id) ? '' : target.id;
  addLog(
    'move',
    `${pname(index)}：${roomName(old)} → ${roomName(bg.roomId)}`,
    pcolor(index)
  );
  commit();
  return true;
}

export function setNpcRoomFromRoom(id, rid) {
  const npc = D.npcs.find(value => sameId(value.id, id));
  const target = getRoom(rid);
  if (!npc || !target) return false;

  const old = npc.roomId || '';
  npc.roomId = sameId(old, target.id) ? '' : target.id;
  addLog(
    'move',
    `${npc.name}：${roomName(old)} → ${roomName(npc.roomId)}`,
    colorOf(npc.color, '#b27cd8')
  );
  commit();
  return true;
}

export function togglePlayerDead(value) {
  const index = indexOf(D.players, value);
  if (index === null || !D.bg[index]) return false;
  const bg = D.bg[index];
  bg.dead = !bg.dead;
  const saved = commit();
  if (saved) toast(bg.dead
    ? `💀 ${pname(index)} 已标记死亡`
    : `✅ ${pname(index)} 已取消死亡标记`);
  return true;
}

function roomCharsHtml(value) {
  function characterButton(type, id, name, roomId, dead, color) {
    const here = sameId(roomId, value.id);
    const away = !here && roomId !== '' && roomId != null;
    const c = colorOf(color, type === 'npc' ? '#b27cd8' : '#888888');
    const title = here
      ? `${name}（点击移出房间）`
      : away
        ? `${name}（当前在：${roomName(roomId)}，点击移入此房间）`
        : `${name}（未定位，点击移入此房间）`;

    return button('character-room', `
      <i class="cdot" style="background:${away ? c + '66' : c}"></i>
      ${esc(name)}
      <span class="${dead ? 'dead-mark' : 'dead-mark-off'}"
        data-side-action="character-dead"
        title="${dead ? '取消死亡' : '标记死亡'}">
        ${dead ? '💀' : '·'}
      </span>`, `
      class="pbtn${type === 'npc' ? ' npc-char-btn' : ''}${here ? ' on' : ''}${away ? ' pbtn-away' : ''}${dead ? ' dead' : ''}"
      data-character-type="${type}" data-character-id="${esc(id)}"
      title="${esc(title)}"
      style="border-color:${here ? c : c + (away ? '55' : '88')};${here ? `background:${c};color:#111;` : away ? 'color:var(--mute);' : ''}"
    `);
  }

  const players = D.players.map((_, index) => {
    const bg = D.bg[index];
    return characterButton(
      'player', index, pname(index), bg.roomId, bg.dead, pcolor(index)
    );
  }).join('');

  const npcs = D.npcs.map(npc => characterButton(
    'npc', npc.id, npc.name, npc.roomId, npc.dead, npc.color
  )).join('');

  return `<div style="display:flex;flex-direction:column;gap:8px">
    ${[['玩家', players], ['NPC', npcs]].map(([label, html]) => `
      <div style="display:flex;gap:8px;align-items:flex-start">
        <span class="sec" style="margin:0;padding:3px 8px;font-size:11px;flex-shrink:0">${label}</span>
        <div class="status players-status" style="margin:0;padding:0">
          ${html || `<span class="hint players-empty">无${label}</span>`}
        </div>
      </div>`).join('')}
  </div>`;
}

// ── 房间与物资 HTML ───────────────────────────────────────

function dragHandle(type, id) {
  return `<span class="drag-handle" draggable="true"
    data-side-drag="${type}" data-id="${esc(id)}"
    title="拖拽排序">⠿</span>`;
}

function entityListCard(value) {
  const list = value.entities.map(entity => {
    const selected = sameId(uiState.selEntity?.id, entity.id);
    const summary = entity.attrs.slice(0, 3)
      .map(attr => `${attr.name}:${attr.val}`).join(' / ') || '无属性';

    return `<div class="item compact npc${selected ? ' entity-sel' : ''}"
      data-id="${esc(entity.id)}" data-side-entity="${esc(entity.id)}"
      ${uiState.edit ? 'data-side-drop="entity"' : ''}
      data-side-action="entity-open">
      <div class="row">
        ${uiState.edit ? dragHandle('entity', entity.id) : ''}
        <span class="tag static npc">${esc(entity.disposition || '中立')}</span>
        <div class="memo">
          <b>${esc(entity.name || '未命名实体')}</b>
          <span class="cd">${esc(String(entity.category || 'npc').toUpperCase())} · ${esc(summary)}</span>
        </div>
        <span class="entity-arrow">详情 ❯</span>
      </div>
    </div>`;
  }).join('');

  return `<div class="card"><h3>🎭 实体/遭遇 (${value.entities.length})
    ${uiState.edit ? button('entity-add', '＋ 新建实体', 'class="primary"') : ''}
  </h3>${list || '<p class="hint">当前房间无固定实体</p>'}</div>`;
}

function descCard(value) {
  if (uiState.edit) return `<div class="card"><h3>📖 房间描述</h3>
    ${textarea('data-side-room-field="desc"', value.desc, 'placeholder="写下对这个房间的描述…"')}
  </div>`;

  return `<div class="item compact rd" data-side-action="room-copy">
    <div class="row">
      <span class="tag static" style="background:var(--accent);color:#fff">房间</span>
      <div class="memo"><b>${esc(value.name || '未命名')}</b>
        <span class="cd ${String(value.desc).trim() ? '' : 'emp'}">
          ${String(value.desc).trim() ? esc(value.desc) : '（暂无描述）'}
        </span>
      </div><span class="copyi">📋</span>
    </div>
  </div>`;
}

function ownerButtons(item) {
  return D.players.map((_, index) => {
    const on = item.owners.some(value => Number(value) === index);
    const c = colorOf(pcolor(index));
    return button('item-owner', esc(pname(index)), `
      class="pbtn${on ? ' on' : ''}"
      data-player-index="${index}"
      style="${on ? `background:${c};border-color:${c};color:#111` : `border-color:${c}88`}"
    `);
  }).join('') + button(
    'item-consume', item.consumed ? '已消耗' : '消耗',
    `class="cbtn${item.consumed ? ' on' : ''}"`
  );
}

function itemHtml(item) {
  const clue = item.type === 'clue';
  return `<div class="item${clue ? ' clue' : ''}${item.consumed ? ' consumed' : ''}"
    data-id="${esc(item.id)}" data-side-item="${esc(item.id)}"
    data-side-drop="item">
    <div class="row">
      ${dragHandle('item', item.id)}
      ${button('item-type', clue ? '线索' : '道具',
        `class="tag ${clue ? 'clue' : 'item'}"`)}
      ${textInput('data-side-item-field="name"', item.name, 'placeholder="物资名称"')}
      ${button('item-delete', '🗑', 'class="danger"')}
    </div>
    <label class="s">描述</label>
    ${textarea('data-side-item-field="desc"', item.desc, 'class="item-desc"')}
    <label class="s">获取条件／DM 提示</label>
    ${textarea('data-side-item-field="cond"', item.cond, 'class="item-cond" placeholder="如：侦查 DC15"')}
    <div class="status">${ownerButtons(item)}</div>
  </div>`;
}

function itemCompact(item) {
  const clue = item.type === 'clue';
  return `<div class="item compact${clue ? ' clue' : ''}${item.consumed ? ' consumed' : ''}"
    data-side-item="${esc(item.id)}" data-side-action="item-copy">
    <div class="row">
      <span class="tag static ${clue ? 'clue' : 'item'}">${clue ? '线索' : '道具'}</span>
      <div class="memo"><b>${esc(item.name || '（未命名）')}</b>
        ${item.cond ? `<span class="cd">条件: ${esc(item.cond)}</span>` : ''}
        ${item.desc ? `<span class="desc-p">${esc(item.desc)}</span>` : ''}
      </div><span class="copyi">📋</span>
    </div>
    <div class="status">${ownerButtons(item)}</div>
  </div>`;
}

export function renderSide(force = false) {
  const side = byId('side');
  if (!side) return;
  const value = getRoom(uiState.sel);
  if (!value) {
    side.classList.remove('open');
    side.innerHTML = '';
    delete side.dataset.roomId;
    uiState.selEntity = null;
    renderEntitySide(true);
    return;
  }

  currentEntity();
  const sameTarget = sameId(side.dataset.roomId, value.id);
  const sameView = sameId(side.dataset.roomId, value.id) &&
    side.dataset.editMode === String(uiState.edit);

  // 强制重绘用于结构变化；普通保存保护当前输入与拖拽。
  if (force !== true && sameView && (editing(side) || activeDrag)) return;

  const scroll = side.scrollTop;
  side.dataset.roomId = String(value.id);
  side.dataset.editMode = String(uiState.edit);
  side.classList.add('open');

  const items = uiState.edit ? value.items : [
    ...value.items.filter(item => !item.consumed),
    ...value.items.filter(item => item.consumed)
  ];

  side.innerHTML = `
    <div class="sidehead">
      ${textInput('data-side-room-field="name"', value.name, 'placeholder="房间名"')}
      ${uiState.edit ? button('room-delete', '删除', 'class="danger"') : ''}
      ${button('room-close', '✕')}
    </div>
    <div class="card"><h3>📍 此处角色</h3>${roomCharsHtml(value)}</div>
    ${descCard(value)}
    ${entityListCard(value)}
    ${typeof window.doorsCard === 'function' ? window.doorsCard(value) : ''}
    <div class="card dm-only"><h3>🔒 DM 专属内容</h3>
      ${textarea('data-side-room-field="dm"', value.dm, 'placeholder="陷阱、NPC、隐藏机关…"')}
    </div>
    <div class="card"><h3>🎒 物资池
      ${uiState.edit ? button('item-add', '＋ 添加物资', 'class="primary"')
        : '<span class="hint">点击卡片复制描述</span>'}
    </h3>
      <label class="s">整体判定条件</label>
      ${textarea('data-side-room-field="poolNote"', value.poolNote,
        'class="pool-note" placeholder="如：搜索检定 DC12…"')}
      <div id="items">
        ${items.map(uiState.edit ? itemHtml : itemCompact).join('') ||
          '<p class="hint">暂无物资</p>'}
      </div>
    </div>`;
  side.scrollTop = sameTarget ? scroll : 0;
}

export function closeSide() {
  flushEdits();
  handleCardDragEnd();
  uiState.sel = null;
  uiState.selEntity = null;
  refreshPanels(true);
  window.renderMap?.();
}

export function upd(field, input) {
  const value = getRoom(uiState.sel);
  if (!value || !ROOM_FIELDS.includes(field)) return false;
  if (field === 'desc' && !uiState.edit) return false;
  value[field] = String(input ?? '');
  lazySave();
  return true;
}

// ── 物资操作 ──────────────────────────────────────────────

export function addItem() {
  const value = getRoom(uiState.sel);
  if (!uiState.edit || !value) return false;
  value.items.push(newItem());
  commit();
  return true;
}

export function delItem(id) {
  const value = getRoom(uiState.sel);
  const item = value?.items.find(entry => sameId(entry.id, id));
  if (!uiState.edit || !item) return false;
  // 保留原房间物资删除的无确认行为。
  value.items.splice(value.items.indexOf(item), 1);
  commit();
  return true;
}

export function itemType(id) {
  const item = getItem(id);
  if (!uiState.edit || !item) return false;
  item.type = item.type === 'clue' ? 'item' : 'clue';
  commit();
  return true;
}

export function itemUpd(id, field, input) {
  const item = getItem(id);
  if (!uiState.edit || !item || !ITEM_FIELDS.includes(field)) return false;
  item[field] = String(input ?? '');
  lazySave();
  return true;
}

export function toggleOwner(id, index) {
  // 公共函数负责验证、归属切换、日志与保存，不重复实现。
  try {
    const changed = toggleItemOwner(id, index);
    if (changed) refreshPanels(true);
    return changed;
  } catch (error) {
    lazySave();
    refreshPanels(true);
    return false;
  }
}

export function toggleConsumed(id) {
  const item = getItem(id);
  if (!item) return false;
  item.consumed = !item.consumed;
  addLog('item',
    `「${item.name || '未命名'}」${item.consumed ? '已消耗' : '恢复未消耗'}`);
  commit();
  return true;
}

// ── 实体选择与编辑 ────────────────────────────────────────

export function openEntity(id) {
  const value = getRoom(uiState.sel);
  const entity = value?.entities.find(entry => sameId(entry.id, id));
  if (!entity) return false;
  flushEdits();
  uiState.selEntity = entity;
  refreshPanels(true);
  return true;
}

export function closeEntitySide() {
  flushEdits();
  uiState.selEntity = null;
  refreshPanels(true);
}

export function createEntity() {
  const value = getRoom(uiState.sel);
  if (!uiState.edit || !value) return false;
  const entity = newEntity();
  value.entities.push(entity);
  uiState.selEntity = entity;
  commit();
  return true;
}

export function deleteCurEntity() {
  const value = getRoom(uiState.sel);
  const entity = currentEntity();
  if (!uiState.edit || !value || !entity) return false;
  if (!confirm('确定删除该实体？')) return false;
  value.entities.splice(value.entities.indexOf(entity), 1);
  uiState.selEntity = null;
  commit();
  return true;
}

function updateEntity(field, input) {
  const entity = currentEntity();
  if (!entity || !ENTITY_FIELDS.includes(field)) return false;
  if (!uiState.edit && ['name', 'category', 'desc'].includes(field)) return false;
  if (field === 'category' && !CATEGORIES.some(([key]) => key === input)) {
    return false;
  }
  entity[field] = String(input ?? '');
  lazySave();
  return true;
}

function updateEntityAttr(index, field, input) {
  const entity = currentEntity();
  const position = indexOf(entity?.attrs, index);
  if (position === null || !['name', 'val'].includes(field)) return false;
  if (field === 'name' && !uiState.edit) return false;
  // 固定实体属性保留文本值，不强行套用玩家点数规则。
  entity.attrs[position][field] = String(input ?? '');
  lazySave();
  return true;
}

function entityAction(ai) {
  const entity = currentEntity();
  const index = indexOf(entity?.actions, ai);
  return index === null ? null : entity.actions[index];
}

function entityOutcome(ai, oi) {
  const action = entityAction(ai);
  const index = indexOf(action?.outcomes, oi);
  return index === null ? null : action.outcomes[index];
}

export function entActAdd() {
  const entity = currentEntity();
  if (!uiState.edit || !entity) return false;
  entity.actions.push(newAction());
  commit();
  return true;
}

export function entActDel(ai) {
  const entity = currentEntity();
  const index = indexOf(entity?.actions, ai);
  if (!uiState.edit || index === null) return false;
  const action = entity.actions[index];
  if ((action.trigger || action.outcomes.some(outcome => outcome.cond || outcome.result)) &&
      !confirm('删除这个触发行为及其全部条目？')) return false;
  entity.actions.splice(index, 1);
  commit();
  return true;
}

export function entActUpd(ai, input) {
  const action = entityAction(ai);
  if (!uiState.edit || !action) return false;
  action.trigger = String(input ?? '');
  lazySave();
  return true;
}

export function entOutAdd(ai) {
  const action = entityAction(ai);
  if (!uiState.edit || !action) return false;
  action.outcomes ??= [];
  action.outcomes.push(newOutcome());
  commit();
  return true;
}

export function entOutDel(ai, oi) {
  const action = entityAction(ai);
  const index = indexOf(action?.outcomes, oi);
  if (!uiState.edit || index === null) return false;
  const outcome = action.outcomes[index];
  if ((outcome.cond || outcome.result) && !confirm('删除这个条目？')) return false;
  action.outcomes.splice(index, 1);
  commit();
  return true;
}

export function entOutUpd(ai, oi, field, input) {
  const outcome = entityOutcome(ai, oi);
  if (!uiState.edit || !outcome || !['cond', 'result'].includes(field)) return false;
  outcome[field] = String(input ?? '');
  lazySave();
  return true;
}

// ── 实体详情 HTML ─────────────────────────────────────────

function entityDescBox(entity) {
  if (uiState.edit) return `<div class="card"><h3>📖 外观与台词</h3>
    ${textarea('data-side-entity-field="desc"', entity.desc,
      'placeholder="念给玩家的外观…"')}
  </div>`;
  return `<div class="item compact en-copy" data-side-action="entity-copy">
    <div class="row">
      <span class="tag static npc">台词/描述</span>
      <div class="memo"><b>${esc(entity.name)} 的呈现</b>
        <span class="cd ${String(entity.desc).trim() ? '' : 'emp'}">
          ${String(entity.desc).trim() ? esc(entity.desc) : '（暂无描述）'}
        </span>
      </div><span class="copyi">📋</span>
    </div>
  </div>`;
}

function entityActionsBox(entity) {
  const acts = entity.actions.map((action, ai) => {
    if (!uiState.edit) {
      const outcomes = action.outcomes.map((outcome, oi) =>
        outcome.cond || outcome.result ? `
        <div class="item compact en-copy act"
          data-side-action="outcome-copy" data-ai="${ai}" data-oi="${oi}">
          <div class="row"><div class="memo">
            ${outcome.cond ? `<span class="cd"><b class="oc-tag cond" title="当">${ENT_MARK.cond}</b>${esc(outcome.cond)}</span>` : ''}
            ${outcome.result ? `<span class="cd"><b class="oc-tag result" title="则">${ENT_MARK.result}</b>${esc(outcome.result)}</span>` : ''}
          </div><span class="copyi">📋</span></div>
        </div>` : ''
      ).join('');
      return `<div class="act-group">
        <div class="act-group-head">
          <span class="tag static act-tag">触发 #${ai + 1}</span>
          <b>${esc(action.trigger || '（未设定）')}</b>
        </div>${outcomes || '<p class="hint">（暂无后果）</p>'}
      </div>`;
    }

    const outcomes = action.outcomes.map((outcome, oi) => `
      <div class="out-card" data-oi="${oi}">
        <div class="out-head"><span class="out-no">条目 ${oi + 1}</span>
          ${button('outcome-delete', '✕', 'class="danger act-del" title="删除此条目"')}
        </div>
        <label class="out-lab cond" title="当">${ENT_MARK.cond}</label>
        ${textarea('data-side-outcome-field="cond"', outcome.cond,
          'class="out-ta" placeholder="如：敏捷检定成功 / 持有钥匙…"')}
        <label class="out-lab result" title="则">${ENT_MARK.result}</label>
        ${textarea('data-side-outcome-field="result"', outcome.result,
          'class="out-ta" placeholder="会发生什么…"')}
      </div>`).join('');

    return `<div class="act-item" data-ai="${ai}">
      <div class="act-head"><span class="act-idx">触发 #${ai + 1}</span>
        ${textInput('data-side-action-trigger', action.trigger, 'placeholder="触发时机"')}
        ${button('action-delete', '✕', 'class="danger act-del"')}
      </div>
      ${outcomes || '<p class="hint">暂无条目</p>'}
      ${button('outcome-add', '＋ 添加条目（当 / 则）')}
    </div>`;
  }).join('');

  return `<div class="card${uiState.edit ? '' : ' entity-actions-card'}">
    <h3>⚡ ${uiState.edit ? '触发行为' : '触发后果'}
      ${uiState.edit ? button('action-add', '＋ 添加行为', 'class="primary"')
        : '<span class="hint">点击条目复制则内容</span>'}
    </h3>${acts || '<p class="hint">暂未配置</p>'}
  </div>`;
}

export function renderEntitySide(force = false) {
  const side = byId('entitySide');
  if (!side) return;
  const entity = currentEntity();
  const value = getRoom(uiState.sel);

  if (!entity || !value) {
    side.classList.remove('open');
    side.innerHTML = '';
    delete side.dataset.entityId;
    delete side.dataset.roomId;
    return;
  }

  const sameTarget = sameId(side.dataset.entityId, entity.id) &&
    sameId(side.dataset.roomId, value.id);
  const sameView = sameId(side.dataset.entityId, entity.id) &&
    sameId(side.dataset.roomId, value.id) &&
    side.dataset.editMode === String(uiState.edit);
  if (force !== true && sameView && editing(side)) return;

  const scroll = side.scrollTop;
  side.dataset.entityId = String(entity.id);
  side.dataset.roomId = String(value.id);
  side.dataset.editMode = String(uiState.edit);
  side.classList.add('open');

  const disabled = uiState.edit ? '' : 'disabled';
  const attrs = entity.attrs.map((attr, index) => `
    <div class="entity-attr-row" data-attr-index="${index}">
      ${textInput('data-side-entity-attr="name"', attr.name,
        `class="entity-attr-name" placeholder="属性名" ${disabled}`)}
      ${textInput('data-side-entity-attr="val"', attr.val,
        'class="entity-attr-val" placeholder="值"')}
      ${uiState.edit ? button('entity-attr-delete', '✕', 'class="danger"') : ''}
    </div>`).join('');

  side.innerHTML = `
    <div class="sidehead">
      <b class="entity-side-title">🎭 实体详情</b><div class="spacer"></div>
      ${uiState.edit ? button('entity-delete', '删除实体', 'class="danger"') : ''}
      ${button('entity-close', '✕')}
    </div>
    <div class="card">
      <div class="entity-name-row">
        ${textInput('data-side-entity-field="name"', entity.name,
          `placeholder="实体名称" ${disabled}`)}
        <select class="entity-cat-sel" data-side-entity-field="category" ${disabled}>
          ${CATEGORIES.map(([key, label]) =>
            `<option value="${key}" ${entity.category === key ? 'selected' : ''}>${label}</option>`
          ).join('')}
          ${CATEGORIES.some(([key]) => key === entity.category) ? '' :
            `<option value="${esc(entity.category)}" selected>${esc(entity.category)}</option>`}
        </select>
      </div>
      <div class="entity-disp-row">
        <span class="entity-disp-label">初始态度：</span>
        ${textInput('data-side-entity-field="disposition"', entity.disposition, 'placeholder="态度"')}
      </div>
    </div>
    ${entityDescBox(entity)}
    <div class="card"><h3>📊 属性
      ${uiState.edit ? button('entity-attr-add', '＋ 属性') : ''}
    </h3>${attrs || '<p class="hint">暂无属性</p>'}</div>
    ${entityActionsBox(entity)}
    <div class="card dm-only"><h3>🔒 DM 备注</h3>
      ${textarea('data-side-entity-field="dmNote"', entity.dmNote,
        'placeholder="战术策略、动机…"')}
    </div>`;
  side.scrollTop = sameTarget ? scroll : 0;
}

// ── 拖拽：保留旧入口，同时支持新的 data-* 委托 ─────────────

function cardFromEvent(event) {
  if (event.currentTarget?.matches?.('.item')) return event.currentTarget;
  return event.target.closest?.('[data-side-drop]');
}

function clearDragMarks() {
  document.querySelectorAll('#side .item').forEach(element =>
    element.classList.remove('drag-over-top', 'drag-over-bottom', 'dragging')
  );
}

export function handleCardDragEnd() {
  clearDragMarks();
  activeDrag = null;
  uiState.dragType = null;
  uiState.dragSourceId = null;
}

export function handleHandleDragStart(event, type, id) {
  handleCardDragEnd();
  if (!uiState.edit || !event.dataTransfer ||
      !['item', 'entity', 'day', 'event'].includes(type)) {
    event.preventDefault();
    return false;
  }

  const value = getRoom(uiState.sel);
  if (['item', 'entity'].includes(type)) {
    const list = type === 'item' ? value?.items : value?.entities;
    if (!list?.some(entry => sameId(entry.id, id))) {
      event.preventDefault();
      return false;
    }
  }

  event.stopPropagation();
  const card = event.target.closest?.('.item');
  const state = {
    type, id: String(id), room: value,
    element: card || event.target
  };
  activeDrag = state;
  uiState.dragType = type;
  uiState.dragSourceId = String(id);
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(DRAG_FORMAT, JSON.stringify({ type, id }));
  event.dataTransfer.setData('text/plain', String(id));

  setTimeout(() => {
    if (activeDrag === state && card?.isConnected) card.classList.add('dragging');
  }, 0);
  return true;
}

function validDrop(card, type, targetId) {
  if (!uiState.edit || !activeDrag || activeDrag.type !== type) return false;
  if (sameId(activeDrag.id, targetId)) return false;
  if (['day', 'event'].includes(type)) return true;
  if (!['item', 'entity'].includes(type)) return false;

  const value = getRoom(uiState.sel);
  if (!value || value !== activeDrag.room ||
      !activeDrag.element.isConnected || !byId('side')?.contains(card)) return false;

  const list = type === 'item' ? value.items : value.entities;
  return list.some(entry => sameId(entry.id, activeDrag.id)) &&
    list.some(entry => sameId(entry.id, targetId));
}

export function handleCardDragOver(event) {
  const card = cardFromEvent(event);
  const type = card?.dataset.sideDrop || activeDrag?.type;
  const targetId = card?.dataset.id;
  if (!card || !validDrop(card, type, targetId)) return;

  event.preventDefault();
  event.stopPropagation();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  clearDragMarks();

  const rect = card.getBoundingClientRect();
  card.classList.add(event.clientY < rect.top + rect.height / 2
    ? 'drag-over-top' : 'drag-over-bottom');
}

export function handleCardDragLeave(event) {
  const card = cardFromEvent(event);
  if (!card || (event.relatedTarget && card.contains(event.relatedTarget))) return;
  card.classList.remove('drag-over-top', 'drag-over-bottom');
}

export function handleCardDrop(event, type, targetId) {
  const card = cardFromEvent(event);
  const source = activeDrag;
  const valid = !!card && validDrop(card, type, targetId);
  const rect = card?.getBoundingClientRect();
  const before = !!rect && event.clientY < rect.top + rect.height / 2;

  event.preventDefault();
  event.stopPropagation();

  if (!valid) {
    handleCardDragEnd();
    return false;
  }

  if (['day', 'event'].includes(type)) {
    // 旧日程接口读取 uiState，调用结束后再清理。
    try {
      window.handleScheduleDrop?.(event, type, targetId, before);
    } finally {
      handleCardDragEnd();
    }
    return true;
  }

  const list = type === 'item' ? source.room.items : source.room.entities;
  const moved = list.find(entry => sameId(entry.id, source.id));
  const target = list.find(entry => sameId(entry.id, targetId));
  const from = list.indexOf(moved);
  const to = list.indexOf(target);
  handleCardDragEnd();

  if (!moved || !target || from < 0 || to < 0) return false;
  if ((before && from === to - 1) || (!before && from === to + 1)) return false;

  // 使用副本计算顺序；验证完成前不从原列表摘下源卡片。
  const order = list.slice();
  order.splice(from, 1);
  order.splice(order.indexOf(target) + (before ? 0 : 1), 0, moved);
  list.splice(0, list.length, ...order);
  commit();
  return true;
}

// ── 侧栏事件委托 ──────────────────────────────────────────

function sideRoot(target) {
  return target.closest?.('#side, #entitySide');
}

function currentRoot(root) {
  const value = getRoom(uiState.sel);
  if (!value || !sameId(root.dataset.roomId, value.id)) return false;
  return root.id !== 'entitySide' ||
    sameId(root.dataset.entityId, currentEntity()?.id);
}

function writeInput(target) {
  const root = sideRoot(target);
  if (!root || !currentRoot(root)) return false;

  if (root.id === 'side') {
    if (target.hasAttribute('data-side-room-field')) {
      return upd(target.dataset.sideRoomField, target.value);
    }
    if (target.hasAttribute('data-side-item-field')) {
      const id = target.closest('[data-side-item]')?.dataset.sideItem;
      return itemUpd(id, target.dataset.sideItemField, target.value);
    }
    return false;
  }

  if (target.hasAttribute('data-side-entity-field')) {
    return updateEntity(target.dataset.sideEntityField, target.value);
  }
  if (target.hasAttribute('data-side-entity-attr')) {
    return updateEntityAttr(
      target.closest('[data-attr-index]')?.dataset.attrIndex,
      target.dataset.sideEntityAttr, target.value
    );
  }

  const ai = target.closest('[data-ai]')?.dataset.ai;
  const oi = target.closest('[data-oi]')?.dataset.oi;
  if (target.hasAttribute('data-side-action-trigger')) {
    return entActUpd(ai, target.value);
  }
  if (target.hasAttribute('data-side-outcome-field')) {
    return entOutUpd(ai, oi, target.dataset.sideOutcomeField, target.value);
  }
  return false;
}

document.addEventListener('input', event => writeInput(event.target));

document.addEventListener('change', event => {
  if (writeInput(event.target)) flushEdits();
});

document.addEventListener('click', event => {
  const target = event.target;
  const root = sideRoot(target);
  if (!root || !currentRoot(root)) return;

  // 点击拖拽把手不打开实体。
  if (target.closest?.('[data-side-drag]')) {
    event.stopPropagation();
    return;
  }

  const element = target.closest?.('[data-side-action]');
  if (!element || !root.contains(element)) return;
  const action = element.dataset.sideAction;

  // 带团模式的物资状态区空白不触发复制。
  if (action === 'item-copy' && target.closest('.status')) return;

  event.preventDefault();
  event.stopPropagation();

  const itemId = element.closest('[data-side-item]')?.dataset.sideItem;
  const entityId = element.closest('[data-side-entity]')?.dataset.sideEntity;
  const ai = element.closest('[data-ai]')?.dataset.ai;
  const oi = element.closest('[data-oi]')?.dataset.oi;

  switch (action) {
    case 'room-close': return closeSide();
    case 'room-delete':
      if (uiState.edit) {
        flushEdits();
        handleCardDragEnd();
        window.delRoom?.(uiState.sel);
      }
      return;
    case 'room-copy': return copyRoomDesc();
    case 'item-add': return addItem();
    case 'item-delete': return delItem(itemId);
    case 'item-type': return itemType(itemId);
    case 'item-copy': return copyDesc(itemId);
    case 'item-owner': return toggleOwner(itemId, element.dataset.playerIndex);
    case 'item-consume': return toggleConsumed(itemId);
    case 'entity-open': return openEntity(entityId);
    case 'entity-add': return createEntity();
    case 'entity-close': return closeEntitySide();
    case 'entity-delete': return deleteCurEntity();
    case 'entity-copy': return copyEntityDesc();
    case 'action-add': return entActAdd();
    case 'action-delete': return entActDel(ai);
    case 'outcome-add': return entOutAdd(ai);
    case 'outcome-delete': return entOutDel(ai, oi);
    case 'outcome-copy': return copyEntityOutcome(ai, oi);
    case 'character-room':
    case 'character-dead': {
      const character = element.closest('[data-character-type]');
      if (!character) return;
      const type = character.dataset.characterType;
      const id = character.dataset.characterId;
      if (action === 'character-room') {
        return type === 'player'
          ? setPlayerRoomFromRoom(id, uiState.sel)
          : setNpcRoomFromRoom(id, uiState.sel);
      }
      if (type === 'player') return togglePlayerDead(id);
      flushEdits();
      window.toggleNpcDead?.(id);
      refreshPanels(true);
      return;
    }
    case 'entity-attr-add': {
      const entity = currentEntity();
      if (!uiState.edit || !entity) return;
      entity.attrs.push({ id: uid(), name: '新属性', val: '', show: true });
      return commit();
    }
    case 'entity-attr-delete': {
      const entity = currentEntity();
      const index = indexOf(entity?.attrs,
        element.closest('[data-attr-index]')?.dataset.attrIndex);
      if (!uiState.edit || index === null) return;
      entity.attrs.splice(index, 1);
      return commit();
    }
  }
});

document.addEventListener('dragstart', event => {
  const handle = event.target.closest?.('#side [data-side-drag]');
  if (handle) handleHandleDragStart(
    event, handle.dataset.sideDrag, handle.dataset.id
  );
});

document.addEventListener('dragover', event => {
  if (activeDrag && event.target.closest?.('#side [data-side-drop]')) {
    handleCardDragOver(event);
  }
});

document.addEventListener('dragleave', event => {
  if (activeDrag && event.target.closest?.('#side [data-side-drop]')) {
    handleCardDragLeave(event);
  }
});

document.addEventListener('drop', event => {
  if (!activeDrag) return;
  const card = event.target.closest?.('#side [data-side-drop]');
  if (card) handleCardDrop(event, card.dataset.sideDrop, card.dataset.id);
  else handleCardDragEnd();
});

document.addEventListener('dragend', () => {
  if (activeDrag) handleCardDragEnd();
});

document.addEventListener('focusout', event => {
  const root = sideRoot(event.target);
  if (!root) return;
  // 等鼠标松开后再重绘，避免 mousedown 时重建 DOM 导致按钮点击丢失。
  window.houseDmAfterRelease(() => {
    if (!currentRoot(root) || editing(root) || activeDrag) return;
    flushEdits();
    refreshPanels();
  });
});

// ── 数据与生命周期 ────────────────────────────────────────

window.addEventListener('trpg-ui-update', () => {
  if (activeDrag && (!uiState.edit ||
      getRoom(uiState.sel) !== activeDrag.room)) handleCardDragEnd();
  refreshPanels();
});

window.addEventListener('trpg-data-loaded', () => {
  lazySave.cancel();
  handleCardDragEnd();
  currentEntity();
  refreshPanels(true);
});

window.addEventListener('trpg-tab-changed', event => {
  if (event.detail?.tab !== 'workbench') {
    handleCardDragEnd();
    flushEdits();
  }
});

window.addEventListener('blur', () => {
  if (activeDrag) handleCardDragEnd();
});

window.addEventListener('pagehide', () => {
  handleCardDragEnd();
  flushEdits();
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && activeDrag) handleCardDragEnd();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    handleCardDragEnd();
    flushEdits();
  }
});

Object.assign(window, {
  copyDesc, copyRoomDesc, copyEntityDesc, copyEntityOutcome,
  handleHandleDragStart, handleCardDragOver, handleCardDragLeave,
  handleCardDragEnd, handleCardDrop,
  setPlayerRoomFromRoom, setNpcRoomFromRoom, togglePlayerDead,
  upd, addItem, delItem, itemType, itemUpd, toggleOwner, toggleConsumed,
  openEntity, closeEntitySide, createEntity, deleteCurEntity,
  entActAdd, entActDel, entActUpd, entOutAdd, entOutDel, entOutUpd,
  renderSide, renderEntitySide, closeSide
});

// HOUSE_DM_MODE_SYNC_V1
window.addEventListener('trpg-mode-changed', () => {
  handleCardDragEnd();
  refreshPanels(true);
});
