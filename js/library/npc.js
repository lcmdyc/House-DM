// HOUSE_DM_UI_COMPLETE_FIX_V1
import { syncNpcGlobalAttrs } from '../base/utils.js';
// js/npc.js — NPC 快捷栏、对象库与详情
import { D, uid, esc, rname } from '../base/data.js';
import {
  uiState, save, toast, addLog, roomSel,
  switchTab, switchLibTab, copyHtml
} from '../core.js';
import { renderAttrChips, renderNumAttrRows } from '../ui/attributes.js';
import { renderEntityCard } from '../ui/character.js';
import { renderEntityDetailHtml } from './players.js';
import { setAttrValue, isAttrValueUpdating } from '../ui/attributes.js';

const byId = id => document.getElementById(id);
const sameId = (a, b) => String(a) === String(b);
const getNpc = id => D.npcs.find(npc => sameId(npc.id, id));

const safeColor = value =>
  /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(value))
    ? String(value)
    : '#b27cd8';

const CATEGORY_LABELS = {
  npc: 'NPC', monster: '怪物', other: '其他'
};

const CATEGORY_ICONS = {
  npc: '🧑 NPC', monster: '👹 怪物', other: '◆ 其他'
};

// JSON 字面量先交给 card.js 做 HTML 属性转义。
// 不把用户输入直接拼入单引号包裹的 JavaScript。
const jsId = id => JSON.stringify(id);

function showDialog(id) {
  const dialog = byId(id);
  if (dialog && !dialog.open) dialog.showModal();
}

function visibleIds() {
  D.ui.npcVisible ??= [];
  return D.ui.npcVisible;
}

function redrawLibrary() {
  renderNpcStrip();
  renderNpcLib();
  if (byId('npcStripDlg')?.open) renderNpcStripCfg();
}

function validIndex(list, value) {
  const index = Number(value);
  return Number.isInteger(index) && index >= 0 && index < list.length
    ? index
    : null;
}

// ── NPC 工厂、复制与删除 ───────────────────────────────────

export function newNpc() {
  const npc = {
    id: uid(),
    name: '新NPC',
    category: 'npc',
    disposition: '中立',
    color: '#b27cd8',
    roomId: '',
    dead: false,
    desc: '',
    dmNote: '',
    gender: '',
    skills: [],
    goals: [],
    textAttrs: [],
    dialogues: [],
    attrs: [
      { id: uid(), name: 'HP', val: '10', show: true },
      { id: uid(), name: 'AC', val: '10', show: true }
    ]
  };
  return syncNpcGlobalAttrs(npc, npcGlobalDefinitions());
}

function nextCopyName(sourceName) {
  const base = String(sourceName || 'NPC').replace(/ [A-Z]$/, '');

  for (let code = 65; code <= 90; code++) {
    const candidate = `${base} ${String.fromCharCode(code)}`;
    if (!D.npcs.some(npc => npc.name === candidate)) return candidate;
  }

  let suffix = 2;
  while (D.npcs.some(npc => npc.name === `${base} 副本${suffix}`)) suffix++;
  return `${base} 副本${suffix}`;
}

export function duplicateNpc(id) {
  const source = getNpc(id);
  if (!source) return;

  const copy = JSON.parse(JSON.stringify(source));
  copy.id = uid();
  copy.name = nextCopyName(source.name);
  copy.roomId = '';
  copy.dead = false;
  copy.attrs = (copy.attrs || []).map(attr => ({ ...attr, id: uid() }));

  const index = D.npcs.indexOf(source);
  D.npcs.splice(index + 1, 0, copy);
  uiState.selNpcId = copy.id;

  // 不复制快捷栏选中状态、关系、位置或图谱隐藏状态。
  save();
  redrawLibrary();
  toast(`📋 已复制为「${copy.name}」`);
}

export function addNpcToLib() {
  const npc = newNpc();
  D.npcs.push(npc);
  uiState.selNpcId = npc.id;
  save();
  redrawLibrary();
}

export function deleteNpc(id) {
  const npc = getNpc(id);
  if (!npc) return;

  if (!confirm(
    `确认删除「${npc.name || '未命名NPC'}」？\n关联关系、图谱位置和快捷栏配置会一并清理。`
  )) return;

  const index = D.npcs.indexOf(npc);
  D.npcs.splice(index, 1);

  D.ui.npcVisible = visibleIds().filter(value => !sameId(value, npc.id));

  D.relations = D.relations.filter(relation =>
    !(
      relation.fromType === 'npc' && sameId(relation.fromId, npc.id)
    ) && !(
      relation.toType === 'npc' && sameId(relation.toId, npc.id)
    )
  );

  const nodeId = `n_${npc.id}`;
  if (D.ui.relPositions) delete D.ui.relPositions[nodeId];
  if (D.ui.relHidden) delete D.ui.relHidden[nodeId];

  if (sameId(uiState.selNpcId, npc.id)) {
    uiState.selNpcId =
      D.npcs[Math.min(index, D.npcs.length - 1)]?.id ?? null;
  }

  save();
  redrawLibrary();
}

// ── NPC 快捷栏 ────────────────────────────────────────────

export function renderNpcStrip() {
  const strip = byId('npcStrip');
  if (!strip) return;

  const ids = visibleIds();
  const list = D.npcs.filter(npc =>
    ids.some(id => sameId(id, npc.id))
  );

  strip.innerHTML = `
    <div class="sthead">
      <span style="margin-right:auto">👾 NPC</span>
      <button type="button" title="选择显示的NPC"
        onclick="openNpcStripCfg()">⚙</button>
    </div>` + (list.length ? list.map(npc => {
    const chips = renderAttrChips('npc', npc.id, npc.attrs || []);

    return `<div class="nc${npc.dead ? ' dead' : ''}"
      data-npc-open="${esc(npc.id)}"
      style="border-left-color:${safeColor(npc.color)}">
      <div class="pn">
        ${esc(npc.name || '未命名NPC')}
        ${npc.dead ? '<span class="dead-badge">💀 已死亡</span>' : ''}
      </div>
      <div class="cn">
        ${CATEGORY_ICONS[npc.category] || CATEGORY_ICONS.other}
        · ${esc(npc.disposition)}
      </div>
      <select class="prm" aria-label="NPC所在房间"
        data-npc-room="${esc(npc.id)}">
        ${roomSel(npc.roomId)}
      </select>
      ${chips ? `<div class="as">${chips}</div>` : ''}
    </div>`;
  }).join('') : `
    <p class="hint npc-strip-empty">点击 ⚙ 选择要显示的NPC</p>`);
}

export function goNpcDetail(id) {
  const npc = getNpc(id);
  if (!npc) return;
  uiState.selNpcId = npc.id;
  switchTab('library');
  switchLibTab('npc');
}

// 只重绘配置内容，不负责打开弹窗。
export function renderNpcStripCfg() {
  const box = byId('npcStripCfgBox');
  if (!box) return;

  const ids = visibleIds();
  box.innerHTML = D.npcs.length ? D.npcs.map(npc => `
    <label class="npc-vis-row">
      <input type="checkbox" class="npc-vis-chk"
        data-npc-visible="${esc(npc.id)}"
        ${ids.some(id => sameId(id, npc.id)) ? 'checked' : ''}>
      <span class="npc-vis-label"
        style="border-left-color:${safeColor(npc.color)}">
        ${esc(npc.name || '未命名NPC')}
        <small class="npc-vis-type">
          ${CATEGORY_LABELS[npc.category] || '其他'}
        </small>
      </span>
    </label>`).join('') : `
    <p class="hint npc-cfg-empty">还没有NPC，请先在对象库中新增。</p>`;
}

export function openNpcStripCfg() {
  renderNpcStripCfg();
  showDialog('npcStripDlg');
}

export function npcVisToggle(id, checked) {
  const npc = getNpc(id);
  if (!npc) return;

  const ids = visibleIds();
  D.ui.npcVisible = ids.filter(value => !sameId(value, npc.id));
  if (checked) D.ui.npcVisible.push(npc.id);
  save();
}

export function npcStripCheckAll(value) {
  D.ui.npcVisible = value ? D.npcs.map(npc => npc.id) : [];
  save();
  renderNpcStripCfg();
}

// ── NPC 对象库 ────────────────────────────────────────────

export function renderNpcLib() {
  const listElement = byId('npcLibList');
  if (!listElement) return;

  const query = (byId('npcLibQ')?.value || '').trim().toLowerCase();
  const category = byId('npcLibCat')?.value || '';

  const list = D.npcs.filter(npc =>
    (!category || npc.category === category) &&
    (!query || [npc.name, npc.desc].some(value =>
      String(value || '').toLowerCase().includes(query)
    ))
  );

  listElement.innerHTML = list.length ? list.map(npc => {
    const id = jsId(npc.id);
    return renderEntityCard({
      id: npc.id,
      dragType: 'npc',
      name: npc.name,
      color: safeColor(npc.color),
      badge: CATEGORY_LABELS[npc.category] || '其他',
      disposition: npc.disposition,
      roomId: npc.roomId,
      isDead: npc.dead,
      isSelected: sameId(uiState.selNpcId, npc.id),
      rooms: D.rooms,
      onSelect: `selectNpc(${id})`,
      onRoomChange: `npcSetRoom(${id},this.value)`,
      onDuplicate: `duplicateNpc(${id})`,
      onDelete: `deleteNpc(${id})`,
      onToggleDead: `toggleNpcDead(${id})`
    });
  }).join('') : `
    <p class="hint npc-lib-empty">
      ${D.npcs.length ? '没有匹配的NPC/怪物' : '暂无NPC/怪物，点击左上角新增'}
    </p>`;

  // 用户正在输入详情时只刷新列表，保护焦点和未提交的输入。
  if (!isAttrValueUpdating() &&
      !byId('npcLibDetail')?.contains(document.activeElement)) {
    renderNpcDetail();
  }
}

export function selectNpc(id) {
  const npc = getNpc(id);
  if (!npc) return;
  uiState.selNpcId = npc.id;
  renderNpcLib();
  renderNpcDetail();
}

// ── 预设对话 ──────────────────────────────────────────────

function renderDialoguesHtml(npc, edit) {
  const rows = (npc.dialogues || []).map((dialogue, index) => edit ? `
    <div class="u-text-attr-row">
      <input class="u-input" placeholder="触发条件"
        value="${esc(dialogue.label)}"
        data-npc-dialogue-field="label"
        data-npc-id="${esc(npc.id)}" data-dialogue-index="${index}"
        style="width:80px;font-weight:bold;padding:4px 6px">
      <textarea class="u-textarea" placeholder="对话内容…"
        data-npc-dialogue-field="val"
        data-npc-id="${esc(npc.id)}" data-dialogue-index="${index}"
        style="flex:1;min-height:36px;padding:4px 6px">${esc(dialogue.val)}</textarea>
      <button type="button" class="u-del-btn"
        data-npc-dialogue-action="remove"
        data-npc-id="${esc(npc.id)}" data-dialogue-index="${index}">✕</button>
    </div>` : `
    <div class="u-field" style="margin-bottom:8px">
      <label>${esc(dialogue.label || '无标题')}</label>
      ${copyHtml(dialogue.val)}
    </div>`).join('');

  return `<div class="detail-section preset">
    <div class="detail-section-head">
      <span>💬 预设对话</span>
      <span class="ds-badge">可发给玩家</span>
    </div>
    <div style="display:flex;flex-direction:column;gap:6px">
      ${rows || '<p class="hint">暂无预设对话</p>'}
    </div>
    ${edit ? `
      <button type="button" class="u-btn-sm" style="margin-top:4px"
        data-npc-dialogue-action="add"
        data-npc-id="${esc(npc.id)}">＋ 添加对话</button>` : ''}
  </div>`;
}

export function npcDialogueAdd(id) {
  const npc = getNpc(id);
  if (!npc) return;
  npc.dialogues ??= [];
  npc.dialogues.push({ label: '', val: '' });
  save();
  renderNpcDetail();
}

export function npcDialogueEdit(id, value, field, input) {
  const npc = getNpc(id);
  if (!npc || !['label', 'val'].includes(field)) return;

  const index = validIndex(npc.dialogues || [], value);
  if (index === null) return;

  npc.dialogues[index][field] = String(input);
  save();
}

export function npcDialogueDel(id, value) {
  const npc = getNpc(id);
  if (!npc) return;

  const index = validIndex(npc.dialogues || [], value);
  if (index === null) return;

  npc.dialogues.splice(index, 1);
  save();
  renderNpcDetail();
}

// ── 详情与公共属性 ────────────────────────────────────────

export function renderNpcDetail() {
  const element = byId('npcLibDetail');
  if (!element) return;

  const npc = getNpc(uiState.selNpcId);
  if (!npc) {
    element.innerHTML = `
      <div class="npc-detail-empty">← 从左侧选择一个 NPC/怪物</div>`;
    return;
  }

  const edit = uiState.edit;

  const numAttrsHtml = renderNpcScopedAttrs(npc, edit);

  element.innerHTML = renderEntityDetailHtml({
    entityType: 'npc',
    entityId: npc.id,
    idx: D.npcs.indexOf(npc),
    name: npc.name,
    gender: npc.gender,
    hoLabel: '身份类型',
    hoVal: npc.category,
    disposition: npc.disposition,
    color: npc.color,
    roomId: npc.roomId,
    identity: npc.desc,
    skills: npc.skills || [],
    goals: npc.goals || [],
    dmNote: npc.dmNote,
    textAttrs: npc.textAttrs || [],
    numAttrsHtml,
    itemsHtml: '',
    col3Html: renderNpcImageHtml(npc, edit) + renderDialoguesHtml(npc, edit),
    isEdit: edit
  });
}

export function npcAttrEdit(id, value, field, input) {
  const npc = getNpc(id);
  if (!npc) return;

  const index = validIndex(npc.attrs || [], value);
  if (index === null) return;
  const attr = npc.attrs[index];
  if (attr.globalId != null && field !== 'val')
    return npcGlobalAttrEdit(id, value, field, input);
  if (field !== 'val' && !uiState.edit) return;

  // 旧调用仍可传 val，但数值必须经过统一校验和日志逻辑。
  if (field === 'val') {
    return setAttrValue('npc', npc.id, attr.id, input);
  }

  if (!['name', 'show'].includes(field)) return;
  attr[field] = field === 'show' ? !!input : String(input);
  save();
}

export function npcAttrAdd(id) {
  if (!uiState.edit) return;
  const npc = getNpc(id);
  if (!npc) return;

  npc.attrs ??= [];
  npc.attrs.push({ id: uid(), name: '新属性', val: '0', show: true });
  save();
  renderNpcDetail();
}

export function npcAttrDel(id, value) {
  if (!uiState.edit) return;
  const npc = getNpc(id);
  if (!npc) return;

  const index = validIndex(npc.attrs || [], value);
  if (index === null) return;

  if (npc.attrs[index].globalId != null)
    return npcGlobalAttrDel(id, value);
  npc.attrs.splice(index, 1);
  save();
  // attr.js 删除回调之后调用 renderNpcDetail，避免重复重绘。
}

// ── 兼容原业务入口 ────────────────────────────────────────

// HOUSE_DM_NPC_IMAGE_V1
// NPC 图片：上传后缩小到最长边 480px，转 WebP 的 data URL 存入 npc.image。
const NPC_IMAGE_RE = /^data:image\/(?:png|jpe?g|webp|gif);base64,/i;
const NPC_IMAGE_MAX_CHARS = 900000;

function npcImageCompress(file) {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const longest = Math.max(img.naturalWidth, img.naturalHeight) || 1;
        const scale = Math.min(1, 480 / longest);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/webp', 0.85));
      } catch (error) {
        reject(error);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('图片无法读取'));
    };
    img.src = url;
  });
}

function renderNpcImageHtml(npc, edit) {
  const image = NPC_IMAGE_RE.test(String(npc.image || '')) ? npc.image : '';
  if (!image && !edit) return '';

  const picture = image
    ? `<img src="${esc(image)}" alt="${esc(npc.name || 'NPC')}"
        style="display:block;max-width:100%;max-height:360px;margin:0 auto;border-radius:8px;border:1px solid var(--line)">`
    : '<p class="hint">暂无图片</p>';

  const buttons = edit ? `
    <div class="u-row" style="flex-wrap:wrap;margin-top:8px">
      <button type="button" class="u-btn-sm"
        data-npc-image-action="pick" data-npc-id="${esc(npc.id)}">
        ${image ? '更换图片' : '上传图片'}
      </button>
      ${image ? `<button type="button" class="u-btn-sm"
        data-npc-image-action="remove" data-npc-id="${esc(npc.id)}">移除</button>` : ''}
      <input type="file" accept="image/*" hidden
        data-npc-image-file data-npc-id="${esc(npc.id)}">
    </div>` : '';

  return `<div class="detail-section normal" data-npc-image-box>
    <div class="detail-section-head"><span>🖼 NPC 图片</span></div>
    ${picture}${buttons}
  </div>`;
}

export async function npcImageSet(id, file) {
  const npc = getNpc(id);
  if (!npc || !file) return false;
  if (!String(file.type).startsWith('image/')) {
    toast('请选择图片文件');
    return false;
  }
  if (file.size > 15 * 1024 * 1024) {
    toast('图片不能超过 15 MB');
    return false;
  }
  try {
    const url = await npcImageCompress(file);
    if (!NPC_IMAGE_RE.test(url) || url.length > NPC_IMAGE_MAX_CHARS) {
      toast('图片处理后仍然过大，请换一张较小的图');
      return false;
    }
    npc.image = url;
    save();
    renderNpcDetail();
    toast('NPC 图片已更新');
    return true;
  } catch (error) {
    console.error('NPC 图片读取失败：', error);
    toast('图片读取失败，存档未修改');
    return false;
  }
}

export function npcImageRemove(id) {
  const npc = getNpc(id);
  if (!npc || !npc.image) return false;
  npc.image = '';
  save();
  renderNpcDetail();
  return true;
}

document.addEventListener('click', event => {
  const button = event.target.closest?.('[data-npc-image-action]');
  if (!button) return;
  event.preventDefault();
  if (!uiState.edit) return;
  if (button.dataset.npcImageAction === 'pick') {
    button.closest('[data-npc-image-box]')
      ?.querySelector('input[type="file"]')?.click();
  } else if (button.dataset.npcImageAction === 'remove') {
    npcImageRemove(button.dataset.npcId);
  }
});

document.addEventListener('change', event => {
  const input = event.target;
  if (!input.matches?.('[data-npc-image-file]')) return;
  const file = input.files?.[0];
  const id = input.dataset.npcId;
  input.value = '';
  if (file && uiState.edit) npcImageSet(id, file);
});

export function npcEdit(id, field, input) {
  const npc = getNpc(id);
  if (!npc) return;

  if (field === 'roomId') return npcSetRoom(npc.id, input);

  // 兼容旧模板把 NPC 描述写入 identity 的调用。
  if (field === 'identity') field = 'desc';

  const allowed = [
    'name', 'gender', 'category', 'disposition',
    'color', 'desc', 'dmNote'
  ];
  if (!allowed.includes(field)) return;

  if (field === 'category' && !Object.hasOwn(CATEGORY_LABELS, input)) return;

  npc[field] = field === 'color' ? safeColor(input) : String(input);
  save();
}

export function npcSetRoom(id, roomId) {
  const npc = getNpc(id);
  if (!npc) return;
  if (roomId && !D.rooms.some(room => room.id === roomId)) return;

  const old = npc.roomId || '';
  if (old === roomId) return;

  npc.roomId = roomId;
  addLog(
    'move',
    `[NPC]${npc.name}：${rname(old)} → ${rname(roomId)}`,
    safeColor(npc.color)
  );
  save();
  window.renderSide?.();
}

export function toggleNpcDead(id) {
  const npc = getNpc(id);
  if (!npc) return;

  npc.dead = !npc.dead;
  save();
  redrawLibrary();
  window.renderSide?.();

  toast(npc.dead
    ? `💀 ${npc.name} 已标记死亡`
    : `✅ ${npc.name} 已取消死亡标记`);
}

// ── 事件委托 ──────────────────────────────────────────────

document.addEventListener('click', event => {
  const target = event.target;

  const attrAdd = target.closest?.('[data-npc-attr-add]');
  if (attrAdd) {
    event.preventDefault();
    if (uiState.edit) npcAttrAdd(attrAdd.dataset.npcAttrAdd);
    return;
  }

  const dialogueButton = target.closest?.('[data-npc-dialogue-action]');
  if (dialogueButton) {
    event.preventDefault();
    if (!uiState.edit) return;

    const id = dialogueButton.dataset.npcId;
    if (dialogueButton.dataset.npcDialogueAction === 'add') {
      npcDialogueAdd(id);
    } else {
      npcDialogueDel(id, dialogueButton.dataset.dialogueIndex);
    }
    return;
  }

  const card = target.closest?.('[data-npc-open]');
  if (!card) return;

  // 属性加减和房间下拉不应触发打开详情。
  if (target.closest?.('button, input, select, textarea, [data-attr-wheel]')) {
    return;
  }
  goNpcDetail(card.dataset.npcOpen);
});

document.addEventListener('change', event => {
  const target = event.target;

  if (target.matches?.('[data-npc-room]')) {
    npcSetRoom(target.dataset.npcRoom, target.value);
    return;
  }

  if (target.matches?.('[data-npc-visible]')) {
    npcVisToggle(target.dataset.npcVisible, target.checked);
    return;
  }

  if (target.matches?.('[data-npc-dialogue-field]') && uiState.edit) {
    npcDialogueEdit(
      target.dataset.npcId,
      target.dataset.dialogueIndex,
      target.dataset.npcDialogueField,
      target.value
    );
  }
});

// ── 数据与界面联动 ────────────────────────────────────────

window.addEventListener('trpg-ui-update', () => {
  renderNpcStrip();

  if (byId('libTabNpc')?.classList.contains('on')) {
    renderNpcLib();
  }

  if (
    byId('npcStripDlg')?.open &&
    !byId('npcStripCfgBox')?.contains(document.activeElement)
  ) {
    renderNpcStripCfg();
  }
});

window.addEventListener('trpg-data-loaded', () => {
  renderNpcStrip();
  if (byId('libTabNpc')?.classList.contains('on')) {
    renderNpcLib();
    // 联机载入新对象后强制刷新详情，不能继续显示旧对象。
    renderNpcDetail();
  }
  if (byId('npcStripDlg')?.open) renderNpcStripCfg();
});

window.addEventListener('trpg-lib-tab-changed', event => {
  if (event.detail?.sub === 'npc') renderNpcLib();
});

Object.assign(window, {
  newNpc, duplicateNpc,
  renderNpcStrip, goNpcDetail,
  renderNpcStripCfg, openNpcStripCfg, npcVisToggle, npcStripCheckAll,
  renderNpcLib, selectNpc, addNpcToLib, deleteNpc,
  renderNpcDetail, npcEdit, npcSetRoom,
  npcAttrEdit, npcAttrAdd, npcAttrDel,
  npcGlobalAttrAdd, npcGlobalAttrEdit, npcGlobalAttrDel,
  npcDialogueAdd, npcDialogueEdit, npcDialogueDel,
  toggleNpcDead
});

// HOUSE_DM_MODE_SYNC_V1
window.addEventListener('trpg-mode-changed', () => {
  if (byId('libTabNpc')?.classList.contains('on')) {
    renderNpcLib();
    // 明确强制刷新，不沿用 renderNpcLib 的焦点保护。
    renderNpcDetail();
  }
  if (byId('npcStripDlg')?.open) renderNpcStripCfg();
});

// HOUSE_DM_NPC_ATTRIBUTE_SCOPES_V1
function npcGlobalDefinitions() {
  D.npcAttrCfg ??= { attrs: [] };
  return D.npcAttrCfg.attrs;
}

function syncAllNpcGlobals() {
  const definitions = npcGlobalDefinitions();
  D.npcs.forEach(npc => syncNpcGlobalAttrs(npc, definitions));
}

function npcScopeRows(npc, global, edit) {
  const indexed = (npc.attrs || []).map((attr, index) => ({ attr, index }))
    .filter(({attr}) => global
      ? attr.globalId != null
      : attr.globalId == null);

  return renderNumAttrRows({
    type: 'npc',
    entityId: npc.id,
    attrs: indexed.map(row => row.attr),
    sourceIndices: indexed.map(row => row.index),
    isEdit: edit,
    updateFn: global ? 'npcGlobalAttrEdit' : 'npcAttrEdit',
    deleteFn: global ? 'npcGlobalAttrDel' : 'npcAttrDel',
    showVisibility: true,
    onStructureChange: 'renderNpcDetail',
    emptyText: global ? '暂无 NPC 全局属性' : '暂无 NPC 专属属性'
  });
}

function renderNpcScopedAttrs(npc, edit) {
  return `
    <div class="hint">
      NPC 全局属性 · 名称与侧栏显示统一，数值各自独立
    </div>
    ${npcScopeRows(npc, true, edit)}
    <div class="hint" style="margin-top:10px">NPC 专属属性</div>
    ${npcScopeRows(npc, false, edit)}
    ${edit ? `
      <div class="u-row" style="flex-wrap:wrap;margin-top:8px">
        <button type="button" class="u-btn-sm"
          data-npc-global-add>＋ 添加 NPC 全局属性</button>
        <button type="button" class="u-btn-sm"
          data-npc-attr-add="${esc(npc.id)}">＋ 添加专属属性</button>
      </div>` : ''}
  `;
}

export function npcGlobalAttrAdd() {
  if (!uiState.edit) return;
  npcGlobalDefinitions().push({
    id: uid(), name: '新全局属性', show: true
  });
  syncAllNpcGlobals();
  save();
  redrawLibrary();
  renderNpcDetail();
}

export function npcGlobalAttrEdit(id, value, field, input) {
  if (!uiState.edit || !['name','show'].includes(field)) return;
  const npc = getNpc(id);
  const index = validIndex(npc?.attrs || [], value);
  const instance = index === null ? null : npc.attrs[index];
  if (instance?.globalId == null) return;
  const definition = npcGlobalDefinitions().find(attr =>
    sameId(attr.id, instance.globalId)
  );
  if (!definition) return;
  definition[field] = field === 'show' ? !!input : String(input);
  syncAllNpcGlobals();
  save();
}

export function npcGlobalAttrDel(id, value) {
  if (!uiState.edit) return;
  const npc = getNpc(id);
  const index = validIndex(npc?.attrs || [], value);
  const instance = index === null ? null : npc.attrs[index];
  if (instance?.globalId == null) return;
  const definitions = npcGlobalDefinitions();
  const position = definitions.findIndex(attr =>
    sameId(attr.id, instance.globalId)
  );
  if (position < 0) return;
  const definition = definitions[position];
  if (!confirm(
    `删除 NPC 全局属性「${definition.name || '未命名属性'}」？\n` +
    '将删除所有 NPC／怪物的该属性及当前数值，不影响玩家属性。'
  )) return;

  definitions.splice(position, 1);
  D.npcs.forEach(character => {
    character.attrs = (character.attrs || []).filter(attr =>
      attr.globalId == null || !sameId(attr.globalId, definition.id)
    );
  });
  save();
  // 公共属性组件随后强制刷新详情。
}

document.addEventListener('click', event => {
  const button = event.target.closest?.(
    '#npcLibDetail [data-npc-global-add]'
  );
  if (!button) return;
  event.preventDefault();
  if (uiState.edit) npcGlobalAttrAdd();
});
