// js/players.js — 玩家管理、角色资料与通用实体详情
import {
  D, uid, esc, blankBg, cardUsed,
  pname, pcolor, rname, characterName
} from './data.js';
import {
  uiState, save, toast, addLog, roomSel,
  switchTab, switchLibTab, getAllItems, toggleItemOwner,
  parseText, copyHtml, copyListHtml,
  remapPlayerReferences, createLazySave
} from './core.js';
import { renderAttrChips, renderNumAttrRows } from './attr.js';

const byId = id => document.getElementById(id);
const lazySave = createLazySave(500);

function playerIndex(value) {
  const index = Number(value);
  return Number.isInteger(index) && index >= 0 && index < D.players.length
    ? index
    : null;
}

function validColor(value) {
  return /^#[0-9a-f]{6}$/i.test(String(value)) ? value : '#888888';
}

function showDialog(id) {
  const dialog = byId(id);
  if (dialog && !dialog.open) dialog.showModal();
}

function refreshPlayerPanels() {
  renderStrip();
  updatePlayerBar();

  if (byId('libTabBg')?.classList.contains('on')) renderBg();
  if (byId('playersDlg')?.open) renderPlayersBox();
  if (byId('stripDlg')?.open) renderStripCfg();
}

// ── 玩家快捷栏 ────────────────────────────────────────────

export function renderStrip() {
  const strip = byId('strip');
  if (!strip) return;

  strip.innerHTML = `
    <div class="sthead">
      <span style="margin-right:auto">👥 玩家属性</span>
      <button type="button" title="设置显示属性" onclick="openStripCfg()">⚙</button>
    </div>` + D.players.map((_, index) => {
    const bg = D.bg[index];
    if (!bg) return '';

    const chips =
      renderAttrChips('player', index, D.cardCfg.attrs, bg.card.vals) +
      renderAttrChips('preset', index, bg.presetAttrs || []);

    const name = D.ui.showChar !== false
      ? characterName(index) || pname(index)
      : pname(index);

    return `<div class="pc${bg.dead ? ' dead' : ''}"
      style="border-top-color:${esc(pcolor(index))}"
      onclick="openBg(${index})">
      <div class="pn-row">
        <span class="pn">${esc(name)}${bg.dead
          ? ' <span class="dead-badge">💀</span>' : ''}</span>
        <select class="prm" aria-label="所在房间"
          onclick="event.stopPropagation()"
          onchange="setPlayerRoom(${index},this.value)">
          ${roomSel(bg.roomId)}
        </select>
      </div>
      ${chips ? `<div class="as">${chips}</div>` : ''}
    </div>`;
  }).join('');
}

export function setPlayerRoom(value, roomId) {
  const index = playerIndex(value);
  if (index === null) return;
  if (roomId && !D.rooms.some(room => room.id === roomId)) return;

  const bg = D.bg[index];
  const old = bg.roomId || '';
  if (old === roomId) return;

  bg.roomId = roomId;
  addLog(
    'move',
    `${pname(index)}：${rname(old)} → ${rname(roomId)}`,
    pcolor(index)
  );
  save();
}

// ── 玩家增删、复制与人数设置 ──────────────────────────────

function nextCopyName(sourceName) {
  const base = sourceName.replace(/[A-Z]$/, '') || sourceName || '玩家';

  for (let code = 65; code <= 90; code++) {
    const name = base + String.fromCharCode(code);
    if (!D.players.includes(name)) return name;
  }

  let suffix = 2;
  while (D.players.includes(`${base} 副本${suffix}`)) suffix++;
  return `${base} 副本${suffix}`;
}

export function duplicatePlayer(value) {
  const index = playerIndex(value);
  if (index === null) return;

  lazySave.flush();

  const oldCount = D.players.length;
  const sourceName = pname(index);
  const name = nextCopyName(sourceName);
  const copy = JSON.parse(JSON.stringify(D.bg[index]));
  const inserted = index + 1;

  copy.replayId = uid();
  copy.roomId = '';
  copy.dead = false;
  copy.presetAttrs = (copy.presetAttrs || [])
    .map(attr => ({ ...attr, id: uid() }));

  // 全局车卡属性 ID 必须保持一致，只有专属属性生成新 ID。
  D.players.splice(inserted, 0, name);
  D.bg.splice(inserted, 0, copy);

  remapPlayerReferences(new Map(
    Array.from({ length: oldCount }, (_, oldIndex) => [
      oldIndex,
      oldIndex >= inserted ? oldIndex + 1 : oldIndex
    ])
  ));

  // 不给新玩家复制物资归属、关系或图谱位置。
  uiState.bgSel = inserted;
  save();
  refreshPlayerPanels();
  toast(`✅ 已复制「${sourceName}」→「${name}」`);
}

export function addPlayer() {
  lazySave.flush();

  const index = D.players.length;
  D.players.push(`玩家${index + 1}`);
  D.bg.push(blankBg(index));

  save();
  refreshPlayerPanels();
}

export function removePlayer(value) {
  const index = playerIndex(value);
  if (index === null) return;
  if (D.players.length <= 1) return toast('至少保留1名玩家');

  if (!confirm(
    `确定移除「${pname(index)}」？\n该玩家的物资归属、关系及图谱位置会一并清理。`
  )) return;

  lazySave.flush();

  const oldCount = D.players.length;
  D.players.splice(index, 1);
  D.bg.splice(index, 1);

  const mapping = new Map();
  for (let oldIndex = 0; oldIndex < oldCount; oldIndex++) {
    if (oldIndex !== index) {
      mapping.set(oldIndex, oldIndex > index ? oldIndex - 1 : oldIndex);
    }
  }

  remapPlayerReferences(mapping);
  save();
  refreshPlayerPanels();
}

export function setPlayerCount(value) {
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 1) {
    return toast('人数必须是大于等于1的整数');
  }

  const oldCount = D.players.length;
  if (count === oldCount) return;

  if (count < oldCount && !confirm(
    `人数将从 ${oldCount} 人减少到 ${count} 人。\n末尾玩家及其关联数据会被移除，确定继续？`
  )) return;

  lazySave.flush();

  if (count > oldCount) {
    for (let index = oldCount; index < count; index++) {
      D.players.push(`玩家${index + 1}`);
      D.bg.push(blankBg(index));
    }
  } else {
    D.players.splice(count);
    D.bg.splice(count);
    remapPlayerReferences(new Map(
      Array.from({ length: count }, (_, index) => [index, index])
    ));
  }

  save();
  refreshPlayerPanels();
}

export function editPlayerMeta(value, field, input) {
  const index = playerIndex(value);
  if (index === null) return;

  if (field === 'name') {
    D.players[index] = String(input).trim() || `玩家${index + 1}`;
  } else if (field === 'color') {
    D.bg[index].color = validColor(input);
  } else {
    return;
  }

  save();
  renderBgNav();
}

export function updatePlayerBar() {
  const button = byId('playersBtn');
  if (button) button.textContent = `👥 玩家(${D.players.length})`;
}

export function openPlayers() {
  renderPlayersBox();
  showDialog('playersDlg');
}

export function closePlayers() {
  lazySave.flush();
  byId('playersDlg')?.close();
}

export function renderPlayersBox() {
  const box = byId('playersBox');
  if (!box) return;

  const count = byId('plCount');
  if (count) count.textContent = `共 ${D.players.length} 人`;

  box.innerHTML = D.players.map((_, index) => `
    <div class="player-row" style="border-left:3px solid ${esc(pcolor(index))}">
      <input type="text" value="${esc(pname(index))}" placeholder="玩家姓名"
        onchange="editPlayerMeta(${index},'name',this.value)">
      <input type="color" value="${validColor(pcolor(index))}"
        onchange="editPlayerMeta(${index},'color',this.value)">
      <button type="button" class="danger"
        onclick="removePlayer(${index})"
        ${D.players.length <= 1 ? 'disabled' : ''}>✕</button>
    </div>`).join('');
}

// ── 玩家资料库 ────────────────────────────────────────────

export function openBg(value) {
  const index = value === undefined
    ? playerIndex(uiState.bgSel)
    : playerIndex(value);

  if (index !== null) uiState.bgSel = index;

  lazySave.flush();
  switchTab('library');
  switchLibTab('bg');
}

export function selectPlayer(value) {
  const index = playerIndex(value);
  if (index === null) return;

  lazySave.flush();
  uiState.bgSel = index;
  renderBg();
}

export function togglePlayerDeadLib(value) {
  const index = playerIndex(value);
  if (index === null) return;

  const bg = D.bg[index];
  bg.dead = !bg.dead;
  save();
  refreshPlayerPanels();
  toast(bg.dead
    ? `💀 ${pname(index)} 已标记死亡`
    : `✅ ${pname(index)} 已取消死亡标记`);
}

// card.js 使用事件委托处理排序。
// 此处只保留数值索引构成的旧操作回调，不拼入用户文本。
export function renderBgNav() {
  const nav = byId('bgNav');
  if (!nav) return;

  // renderEntityCard 通过静态导入获得，见文件末尾导入声明。
  nav.innerHTML = D.players.map((_, index) => {
    const bg = D.bg[index];
    return renderEntityCard({
      id: index,
      dragType: 'player',
      name: characterName(index) || pname(index),
      color: pcolor(index),
      badge: bg.ho || '玩家',
      roomId: bg.roomId,
      isDead: bg.dead,
      isSelected: uiState.bgSel === index,
      rooms: D.rooms,
      onSelect: `selectPlayer(${index})`,
      onRoomChange: `setPlayerRoom(${index},this.value)`,
      onDuplicate: `duplicatePlayer(${index})`,
      onDelete: `removePlayer(${index})`,
      onToggleDead: `togglePlayerDeadLib(${index})`
    });
  }).join('');
}

export function renderBg() {
  const main = byId('bgMain');
  if (!main) return;

  if (playerIndex(uiState.bgSel) === null) uiState.bgSel = 0;
  renderBgNav();

  const index = uiState.bgSel;
  const bg = D.bg[index];
  if (!bg) {
    main.innerHTML = '<p class="hint">暂无玩家</p>';
    return;
  }

  main.innerHTML = renderEntityDetailHtml({
    entityType: 'player',
    idx: index,
    name: characterName(index),
    gender: bg.gender,
    hoLabel: '身份类型(HO)',
    hoVal: bg.ho,
    disposition: bg.disposition,
    color: bg.color,
    roomId: bg.roomId,
    identity: bg.identity,
    skills: bg.skills,
    goals: bg.goals,
    dmNote: bg.dmNote,
    textAttrs: bg.textAttrs,
    numAttrsHtml: renderPlayerNumAttrs(index, bg, uiState.edit),
    itemsHtml: renderItemsCard(index, uiState.edit),
    isEdit: uiState.edit
  });
}

// ── 公共数值属性组件接入 ──────────────────────────────────

function renderPlayerNumAttrs(index, bg, edit) {
  const globalRows = renderNumAttrRows({
    type: 'player',
    entityId: index,
    attrs: D.cardCfg.attrs,
    values: bg.card.vals,
    isEdit: edit,
    updateFn: 'playerCardAttrEdit',
    deleteFn: 'playerCardAttrDelete',
    showVisibility: true,
    onStructureChange: 'renderBg',
    emptyText: '暂无全局属性'
  });

  const presetRows = renderNumAttrRows({
    type: 'preset',
    entityId: index,
    attrs: bg.presetAttrs || [],
    isEdit: edit,
    updateFn: 'playerPresetAttrEdit',
    deleteFn: 'playerPresetAttrDelete',
    showVisibility: true,
    onStructureChange: 'renderBg',
    emptyText: '暂无专属属性'
  });

  const used = cardUsed(bg.card);

  return `
    <div class="hint">全局属性 · 已用 ${esc(used)} /
      ${esc(D.cardCfg.points)} 点，剩余 ${esc(D.cardCfg.points - used)} 点</div>
    ${globalRows}
    <div class="hint" style="margin-top:10px">玩家专属属性</div>
    ${presetRows}
    ${edit ? `
      <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
        <button type="button" class="u-btn-sm"
          onclick="addCardAttr();renderBg()">＋ 添加全局属性</button>
        <button type="button" class="u-btn-sm"
          onclick="addPlayerPresetAttr(${index})">＋ 添加专属属性</button>
      </div>` : ''}`;
}

export function playerCardAttrEdit(entityId, index, field, value) {
  const attr = D.cardCfg.attrs[index];
  if (!attr || !['name', 'show'].includes(field)) return;
  attr[field] = field === 'show' ? !!value : String(value);
  save();
}

export function playerCardAttrDelete(entityId, index) {
  const attr = D.cardCfg.attrs[index];
  if (!attr) return;
  if (!confirm(
    `删除「${attr.name || '未命名属性'}」？\n此为全局属性，将影响所有玩家车卡。`
  )) return;
  delCardAttr(index);
}

export function playerPresetAttrEdit(value, index, field, input) {
  const player = playerIndex(value);
  const attr = player === null ? null : D.bg[player].presetAttrs?.[index];
  if (!attr || !['name', 'show'].includes(field)) return;

  attr[field] = field === 'show' ? !!input : String(input);
  save();
}

export function playerPresetAttrDelete(value, index) {
  const player = playerIndex(value);
  if (player === null || !D.bg[player].presetAttrs?.[index]) return;

  D.bg[player].presetAttrs.splice(index, 1);
  save();
}

export function addPlayerPresetAttr(value) {
  const index = playerIndex(value);
  if (index === null) return;

  D.bg[index].presetAttrs ??= [];
  D.bg[index].presetAttrs.push({
    id: uid(), name: '新属性', val: 0, show: true
  });
  save();
  renderBg();
}

// ── 玩家物资栏 ────────────────────────────────────────────

function renderItemsCard(index, edit) {
  const all = getAllItems();
  const owned = all.filter(item => item.owners.includes(index));
  const available = all.filter(item => !item.owners.includes(index));

  const picker = edit ? `
    <select class="u-select" data-player-item-pick="${index}">
      <option value="">＋ 分配现有物资给TA…</option>
      ${available.map(item => `
        <option value="${esc(item.id)}">
          ${esc(item.name || '未命名物资')}
        </option>`).join('')}
    </select>` : '';

  const rows = owned.map(item => `
    <div class="u-item-row"
      style="flex-direction:column;align-items:stretch;gap:6px;${item.consumed ? 'opacity:.6;' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
        <span style="font-weight:bold;color:var(--${item.type === 'clue' ? 'clue' : 'item'})">
          ${esc(item.name || '未命名物资')}
          ${item.consumed ? '<span class="hint">（已消耗）</span>' : ''}
        </span>
        <div style="display:flex;gap:6px">
          <button type="button" class="u-btn-sm"
            data-player-item-action="consume"
            data-item-id="${esc(item.id)}" data-player-index="${index}">
            ${item.consumed ? '恢复' : '消耗'}
          </button>
          ${edit ? `
            <button type="button" class="u-btn-sm"
              data-player-item-action="remove"
              data-item-id="${esc(item.id)}" data-player-index="${index}">
              移除
            </button>` : ''}
        </div>
      </div>
      ${item.desc ? copyHtml(item.desc) : ''}
    </div>`).join('');

  return picker + `
    <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
      ${rows || '<p class="hint">暂无持有物资</p>'}
    </div>`;
}

// ── 玩家 / NPC 共用详情模板 ───────────────────────────────

function fieldControl(field, value, {
  edit = true, textarea = false, live = false
} = {}) {
  const attrs = `data-detail-field="${field}"${live ? ' data-detail-live' : ''}`;
  return textarea
    ? `<textarea class="u-textarea" ${attrs}
        ${edit ? '' : 'disabled'}>${esc(value)}</textarea>`
    : `<input ${attrs} value="${esc(value)}" ${edit ? '' : 'disabled'}>`;
}

function listEditor(key, list, edit) {
  if (!edit) return copyListHtml(list || []);

  return (list || []).map((value, index) => `
    <div class="u-row" style="align-items:flex-start">
      <textarea class="u-input" rows="2"
        style="flex:1;resize:vertical;min-height:36px"
        data-detail-list="${key}" data-detail-index="${index}">${esc(value)}</textarea>
      <button type="button" class="u-del-btn"
        data-detail-action="list-remove"
        data-detail-list="${key}" data-detail-index="${index}">✕</button>
    </div>`).join('');
}

function listAddButton(key, edit) {
  return edit ? `<button type="button" class="u-btn-sm"
    data-detail-action="list-add" data-detail-list="${key}">＋ 添加</button>` : '';
}

function textAttrsEditor(list, edit) {
  return (list || []).map((attr, index) => edit ? `
    <div class="u-text-attr-row">
      <input class="u-input" placeholder="类目" value="${esc(attr.label)}"
        data-detail-text-field="label" data-detail-index="${index}"
        style="width:70px;font-weight:bold;padding:4px 6px">
      <textarea class="u-textarea" placeholder="内容…"
        data-detail-text-field="val" data-detail-index="${index}"
        style="flex:1;min-height:28px;padding:4px 6px">${esc(attr.val)}</textarea>
      <button type="button" class="u-del-btn"
        data-detail-action="text-remove" data-detail-index="${index}">✕</button>
    </div>` : `
    <div class="u-field" style="margin-bottom:8px">
      <label>${esc(attr.label || '未命名类目')}</label>${copyHtml(attr.val)}
    </div>`).join('');
}

export function renderEntityDetailHtml({
  entityType, idx, entityId,
  name = '', gender = '', hoLabel = '身份类型', hoVal = '',
  disposition = '', color = '#888888', roomId = '',
  identity = '', skills = [], goals = [], dmNote = '', textAttrs = [],
  numAttrsHtml = '', itemsHtml = '', col3Html = '', isEdit = true
}) {
  const isPlayer = entityType === 'player';
  // 兼容当前 npc.js 只传 idx 的接口，但事件绑定保存稳定 NPC ID。
  const id = isPlayer ? idx : entityId ?? D.npcs[idx]?.id;
  const entity = isPlayer
    ? D.bg[idx]
    : D.npcs.find(npc => String(npc.id) === String(id));

  const disabled = isEdit ? '' : 'disabled';
  const descriptionField = isPlayer ? 'identity' : 'desc';

  const hoControl = isPlayer
    ? fieldControl('ho', hoVal, { edit: isEdit, live: true })
    : `<select data-detail-field="category" ${disabled}>
        ${[['npc', 'NPC'], ['monster', '怪物'], ['other', '其他']]
          .map(([value, label]) => `
            <option value="${value}" ${value === hoVal ? 'selected' : ''}>
              ${label}
            </option>`).join('')}
      </select>`;

  const thirdColumn = isPlayer ? `
    <div class="detail-section preset">
      <div class="detail-section-head">
        <span>🎒 线索/道具栏</span><span class="ds-badge">可发给玩家</span>
      </div>
      ${itemsHtml}
    </div>` : col3Html;

  return `<div data-entity-detail
    data-detail-type="${isPlayer ? 'player' : 'npc'}"
    data-detail-id="${esc(id)}"
    style="display:flex;flex-direction:column;flex:1;min-height:0;min-width:0;overflow:hidden">

    <div class="detail-info-bar">
      <input type="color" data-detail-field="color" data-detail-live
        value="${validColor(color)}" ${disabled}
        style="width:28px;height:28px;padding:2px;border:none;border-radius:50%;cursor:pointer;background:none;flex:none">

      <div class="ib-field" style="min-width:110px">
        <label>${isPlayer ? '角色姓名(PC)' : '姓名'}</label>
        ${fieldControl('name', name, { edit: isEdit, live: true })}
      </div>

      <div class="ib-field" style="min-width:60px">
        <label>性别</label>
        ${fieldControl('gender', gender, { edit: isEdit })}
      </div>

      <div class="ib-field" style="min-width:90px">
        <label>${esc(hoLabel)}</label>${hoControl}
      </div>

      <div class="ib-field" style="min-width:60px">
        <label>立场</label>
        ${fieldControl('disposition', disposition, { edit: isEdit })}
      </div>

      <div class="ib-sep"></div>
      <div class="ib-field" style="min-width:130px">
        <label>当前所在房间</label>
        <select data-detail-room>${roomSel(roomId)}</select>
      </div>

      <div class="ib-actions">
        <button type="button" data-detail-action="dead">
          ${entity?.dead ? '✅ 取消死亡' : '💀 标记死亡'}
        </button>
        <button type="button" data-detail-action="duplicate">⧉ 复制</button>
      </div>
    </div>

    <div class="detail-3col">
      <div class="detail-col">
        <div class="detail-section preset">
          <div class="detail-section-head">
            <span>📋 模组预设</span><span class="ds-badge">可发给玩家</span>
          </div>

          <div class="u-field">
            <label>${isPlayer ? '身份背景' : '外观与描述'}</label>
            ${isEdit
              ? fieldControl(descriptionField, identity, { textarea: true })
              : copyHtml(identity)}
          </div>

          <div class="u-field">
            <label>技能/道具 ${listAddButton('skills', isEdit)}</label>
            ${listEditor('skills', skills, isEdit)}
          </div>

          <div class="u-field">
            <label>角色目的 ${listAddButton('goals', isEdit)}</label>
            ${listEditor('goals', goals, isEdit)}
          </div>
        </div>

        <div class="detail-section normal">
          <div class="detail-section-head"><span>📊 数值属性</span></div>
          ${numAttrsHtml}
        </div>
      </div>

      <div class="detail-col">
        <div class="detail-section dm-only">
          <div class="detail-section-head">
            <span>🔒 DM 专属</span><span class="ds-badge">不发给玩家</span>
          </div>
          <div class="u-field">
            <label>DM 备注</label>
            ${isEdit
              ? fieldControl('dmNote', dmNote, { textarea: true })
              : copyHtml(dmNote, '暂无备注')}
          </div>
        </div>

        <div class="detail-section normal">
          <div class="detail-section-head">
            <span>📝 文本属性</span>
            ${isEdit ? `<button type="button" class="u-btn-sm"
              data-detail-action="text-add">＋ 添加</button>` : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${textAttrsEditor(textAttrs, isEdit)}
          </div>
        </div>
      </div>

      <div class="detail-col">${thirdColumn}</div>
    </div>
  </div>`;
}

// ── 通用详情数据操作 ──────────────────────────────────────

function detailContext(element) {
  const root = element.closest?.('[data-entity-detail]');
  if (!root) return null;

  const type = root.dataset.detailType;
  const id = root.dataset.detailId;

  if (type === 'player') {
    const index = playerIndex(id);
    return index === null ? null : {
      root, type, id: index, entity: D.bg[index]
    };
  }

  const entity = D.npcs.find(npc => String(npc.id) === id);
  return entity ? { root, type: 'npc', id: entity.id, entity } : null;
}

function redrawDetail(context) {
  if (context.type === 'player') {
    renderBg();
  } else {
    // 结构变化不能被 renderNpcLib 的输入焦点保护跳过。
    window.renderNpcLib?.();
    window.renderNpcDetail?.();
  }
}

function writeDetailInput(target, context) {
  if (!uiState.edit) return false;

  const { entity, type } = context;
  const field = target.dataset.detailField;
  const list = target.dataset.detailList;
  const textField = target.dataset.detailTextField;
  const index = Number(target.dataset.detailIndex);

  if (field) {
    const allowed = type === 'player'
      ? ['name', 'gender', 'ho', 'disposition', 'color', 'identity', 'dmNote']
      : ['name', 'gender', 'category', 'disposition', 'color', 'desc', 'dmNote'];

    if (!allowed.includes(field)) return false;

    const value = field === 'color' ? validColor(target.value) : target.value;
    if (type === 'player' && field === 'name') {
      entity.card.name = value;
      entity.card.info ??= {};
      entity.card.info.name = value;
    } else {
      entity[field] = value;
    }
    return true;
  }

  if (['skills', 'goals'].includes(list)) {
    if (!Number.isInteger(index) || !entity[list]?.hasOwnProperty(index)) return false;
    entity[list][index] = target.value;
    return true;
  }

  if (['label', 'val'].includes(textField) && entity.textAttrs?.[index]) {
    entity.textAttrs[index][textField] = target.value;
    return true;
  }

  return false;
}

document.addEventListener('input', event => {
  const target = event.target;
  const context = detailContext(target);
  if (!context || !writeDetailInput(target, context)) return;

  lazySave();

  if (context.type === 'player' && target.hasAttribute('data-detail-live')) {
    renderBgNav();
    renderStrip();
  } else if (context.type === 'npc' && target.hasAttribute('data-detail-live')) {
    window.renderNpcStrip?.();
  }
});

document.addEventListener('change', event => {
  const target = event.target;

  if (target.matches?.('[data-player-item-pick]')) {
    const index = playerIndex(target.dataset.playerItemPick);
    const itemId = target.value;
    target.value = '';

    const item = getAllItems().find(value => String(value.id) === itemId);
    if (uiState.edit && index !== null && item && !item.owners.includes(index)) {
      toggleItemOwner(item.id, index);
      renderBg();
    }
    return;
  }

  const context = detailContext(target);
  if (!context) return;

  if (target.matches?.('[data-detail-room]')) {
    lazySave.flush();
    if (context.type === 'player') {
      setPlayerRoom(context.id, target.value);
    } else {
      window.npcSetRoom?.(context.id, target.value);
    }
    return;
  }

  if (writeDetailInput(target, context)) {
    lazySave.cancel();
    save();
    if (context.type === 'player') renderBgNav();
  }
});

document.addEventListener('click', event => {
  const itemButton = event.target.closest?.('[data-player-item-action]');
  if (itemButton) {
    event.preventDefault();
    const index = playerIndex(itemButton.dataset.playerIndex);
    const item = getAllItems().find(value =>
      String(value.id) === itemButton.dataset.itemId
    );
    if (index === null || !item || !item.owners.includes(index)) return;

    if (itemButton.dataset.playerItemAction === 'consume') {
      item.consumed = !item.consumed;
      addLog('item',
        `「${item.name || '未命名'}」${item.consumed ? '已消耗' : '恢复未消耗'}`,
        pcolor(index), `p:${D.bg[index].replayId}`);
      save();
      window.renderSide?.();
    } else if (uiState.edit) {
      toggleItemOwner(item.id, index);
      window.renderSide?.();
    }
    renderBg();
    return;
  }

  const button = event.target.closest?.('[data-detail-action]');
  if (!button) return;

  const context = detailContext(button);
  if (!context) return;
  event.preventDefault();
  lazySave.flush();

  const action = button.dataset.detailAction;
  const entity = context.entity;

  if (action === 'dead') {
    if (context.type === 'player') togglePlayerDeadLib(context.id);
    else {
      window.toggleNpcDead?.(context.id);
      redrawDetail(context);
    }
    return;
  }

  if (action === 'duplicate') {
    if (context.type === 'player') duplicatePlayer(context.id);
    else {
      window.duplicateNpc?.(context.id);
      redrawDetail(context);
    }
    return;
  }

  if (!uiState.edit) return;

  const list = button.dataset.detailList;
  const index = Number(button.dataset.detailIndex);

  if (action === 'list-add' && ['skills', 'goals'].includes(list)) {
    entity[list] ??= [];
    entity[list].push('');
  } else if (
    action === 'list-remove' &&
    ['skills', 'goals'].includes(list) &&
    Number.isInteger(index) && index >= 0 && index < entity[list].length
  ) {
    entity[list].splice(index, 1);
  } else if (action === 'text-add') {
    entity.textAttrs ??= [];
    entity.textAttrs.push({ label: '', val: '' });
  } else if (
    action === 'text-remove' &&
    Number.isInteger(index) && index >= 0 && index < entity.textAttrs.length
  ) {
    entity.textAttrs.splice(index, 1);
  } else {
    return;
  }

  save();
  redrawDetail(context);
});

// 编辑结束并离开详情区域后，刷新此前为保护焦点而跳过的界面。
document.addEventListener('focusout', event => {
  const context = detailContext(event.target);
  if (!context) return;
  if (event.relatedTarget && context.root.contains(event.relatedTarget)) return;

  setTimeout(() => {
    if (!context.root.isConnected) return;
    if (context.root.contains(document.activeElement)) return;
    lazySave.flush();
    redrawDetail(context);
  }, 0);
});

window.addEventListener('pagehide', () => lazySave.flush());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') lazySave.flush();
});

// ── 车卡配置与快捷栏配置 ──────────────────────────────────

export function openCardCfg() {
  showDialog('cardCfgDlg');
}

export function addCardAttr() {
  D.cardCfg.attrs.push({ id: uid(), name: '新属性', show: true });
  save();
}

export function delCardAttr(index) {
  const attr = D.cardCfg.attrs[index];
  if (!attr) return;

  D.cardCfg.attrs.splice(index, 1);
  D.bg.forEach(bg => { delete bg.card.vals[attr.id]; });
  save();
}

export function openStripCfg() {
  renderStripCfg();
  showDialog('stripDlg');
}

export function renderStripCfg() {
  const box = byId('stripCfgBox');
  if (!box) return;

  box.innerHTML = `
    <label class="chkrow">
      <input type="checkbox" ${D.ui.showChar !== false ? 'checked' : ''}
        onchange="D.ui.showChar=this.checked;save()">
      <span>显示角色姓名</span>
    </label>` + D.cardCfg.attrs.map((attr, index) => `
    <label class="chkrow">
      <input type="checkbox" ${attr.show !== false ? 'checked' : ''}
        onchange="playerCardAttrEdit(0,${index},'show',this.checked)">
      <span>${esc(attr.name || '未命名属性')}</span>
    </label>`).join('');
}

export function attrShow(id, value) {
  const attr = D.cardCfg.attrs.find(attr => attr.id === id);
  if (!attr) return;
  attr.show = !!value;
  save();
  renderStripCfg();
}

export function stripAll(value) {
  D.cardCfg.attrs.forEach(attr => { attr.show = !!value; });
  save();
  renderStripCfg();
}

// ── 界面更新监听 ──────────────────────────────────────────

window.addEventListener('trpg-ui-update', () => {
  renderStrip();
  updatePlayerBar();

  const focused = document.activeElement;
  if (byId('libTabBg')?.classList.contains('on')) {
    renderBgNav();
    if (!byId('bgMain')?.contains(focused)) renderBg();
  }

  if (
    byId('playersDlg')?.open &&
    !byId('playersBox')?.contains(focused)
  ) {
    renderPlayersBox();
  }
});

window.addEventListener('trpg-data-loaded', () => {
  // 联机替换数据后按新数据重绘，不能继续显示旧对象。
  lazySave.cancel();
  refreshPlayerPanels();
});

window.addEventListener('trpg-lib-tab-changed', event => {
  if (event.detail?.sub === 'bg') renderBg();
});

// 静态 import 可放在模块顶层任意位置；不依赖 window 挂载时序。
import { renderEntityCard } from './card.js';

Object.assign(window, {
  renderStrip, updatePlayerBar,
  setPlayerRoom, duplicatePlayer, editPlayerMeta,
  openPlayers, closePlayers, renderPlayersBox,
  addPlayer, removePlayer, setPlayerCount,
  openBg, selectPlayer, renderBg, renderBgNav, togglePlayerDeadLib,
  playerCardAttrEdit, playerCardAttrDelete,
  playerPresetAttrEdit, playerPresetAttrDelete, addPlayerPresetAttr,
  openCardCfg, addCardAttr, delCardAttr,
  openStripCfg, renderStripCfg, attrShow, stripAll,
  renderEntityDetailHtml
});