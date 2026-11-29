// js/npc.js — NPC侧栏 + NPC资料库 + NPC详情 (ES6 Module)
import { D, uid, esc, rname, pname } from './data.js';
import { uiState, save, toast, copyText, addLog, roomSel,
         switchTab, switchLibTab, getAllItems, toggleItemOwner,
         parseText, copyHtml, copyListHtml } from './core.js';
import { renderAttrChips } from './attr.js';
import { renderEntityCard } from './card.js';
import { renderEntityDetailHtml } from './players.js';

window.addEventListener('trpg-ui-update', () => {
  renderNpcStrip();
  const focused      = document.activeElement;
  const npcLibDetail = document.getElementById('npcLibDetail');
  if (document.getElementById('libTabNpc')?.classList.contains('on')) {
    if (!npcLibDetail?.contains(focused)) renderNpcLib();
  }
});
window.addEventListener('trpg-data-loaded', renderNpcStrip);
window.addEventListener('trpg-lib-tab-changed', e => { if (e.detail.sub === 'npc') renderNpcLib(); });

export function newNpc() {
  return {
    id: uid(), name: '新NPC', category: 'npc', disposition: '中立',
    color: '#b27cd8', roomId: '', desc: '', dmNote: '',
    gender: '', skills: [], goals: [], textAttrs: [],
    dialogues: [],   // 预设对话
    attrs: [
      { id: uid(), name: 'HP', val: '10', show: true },
      { id: uid(), name: 'AC', val: '10', show: true }
    ]
  };
}

export function duplicateNpc(id) {
  const src      = D.npcs.find(x => x.id === id); if (!src) return;
  const base     = src.name.replace(/ [A-Z]$/, '');
  const siblings = D.npcs.filter(n => n.id !== src.id && n.name.replace(/ [A-Z]$/, '') === base).length;
  const copy     = JSON.parse(JSON.stringify(src));
  copy.id        = uid();
  copy.name      = base + ' ' + String.fromCharCode(65 + siblings);
  copy.roomId    = '';
  copy.attrs.forEach(a => a.id = uid());
  D.npcs.splice(D.npcs.findIndex(x => x.id === id) + 1, 0, copy);
  uiState.selNpcId = copy.id;
  save();
  toast(`📋 已复制为「${copy.name}」`);
}

// ════════════════════════════════════════════════════════════
// NPC 快捷栏
// ════════════════════════════════════════════════════════════
export function renderNpcStrip() {
  const s = document.getElementById('npcStrip'); if (!s || !D) return;
  if (!Array.isArray(D.ui.npcVisible)) D.ui.npcVisible = [];
  const visible = D.npcs.filter(n => D.ui.npcVisible.includes(n.id));
  const cards   = visible.map(n => {
    const attrsHtml = renderAttrChips('npc', n.id, n.attrs);
    return `<div class="nc${n.dead ? ' dead' : ''}" style="border-left-color:${n.color||'#b27cd8'}" onclick="goNpcDetail('${n.id}')">
      <div class="pn">${esc(n.name)} ${n.dead ? '<span class="dead-badge">💀 已死亡</span>' : ''}</div>
      <div class="cn">${n.category==='monster'?'👹 怪物':n.category==='npc'?'🧑 NPC':'◆ 其他'} · ${esc(n.disposition)}</div>
      <select class="prm" onclick="event.stopPropagation()" onchange="npcSetRoom('${n.id}',this.value)">
        <option value="">📍 未定位</option>
        ${D.rooms.map(r=>`<option value="${r.id}"${r.id===n.roomId?' selected':''}>${esc(r.name||'未命名')} (${r.x},${r.y})</option>`).join('')}
      </select>
      ${attrsHtml ? `<div class="as">${attrsHtml}</div>` : ''}
    </div>`;
  }).join('');
  s.innerHTML = `<div class="sthead"><span style="margin-right:auto">👾 NPC</span><button title="设置显示哪些NPC" onclick="openNpcStripCfg()">⚙</button></div>
    ${visible.length ? cards : '<p class="hint npc-strip-empty">点击 ⚙ 选择要显示的NPC</p>'}`;
}

export function goNpcDetail(id) { uiState.selNpcId = id; switchTab('library'); switchLibTab('npc'); }

export function openNpcStripCfg() {
  const box = document.getElementById('npcStripCfgBox'); if (!box) return;
  box.innerHTML = D.npcs.length
    ? D.npcs.map(n => `
        <label class="npc-vis-row">
          <input type="checkbox" ${D.ui.npcVisible.includes(n.id)?'checked':''} onchange="npcVisToggle('${n.id}',this.checked)" class="npc-vis-chk">
          <span class="npc-vis-label" style="border-left-color:${n.color||'#b27cd8'}">${esc(n.name)}<small class="npc-vis-type">${n.category==='monster'?'怪物':'NPC'}</small></span>
        </label>`).join('')
    : '<p class="hint npc-cfg-empty">还没有NPC，请先在资料库中新增。</p>';
  document.getElementById('npcStripDlg').showModal();
}

export function npcVisToggle(id, checked) {
  if (checked) { if (!D.ui.npcVisible.includes(id)) D.ui.npcVisible.push(id); }
  else D.ui.npcVisible = D.ui.npcVisible.filter(x => x !== id);
  save();
}
export function npcStripCheckAll(val) { D.ui.npcVisible = val ? D.npcs.map(n => n.id) : []; save(); openNpcStripCfg(); }

// ════════════════════════════════════════════════════════════
// NPC 资料库列表
// ════════════════════════════════════════════════════════════
export function renderNpcLib() {
  const q      = document.getElementById('npcLibQ')?.value  || '';
  const cat    = document.getElementById('npcLibCat')?.value || '';
  const list   = D.npcs.filter(n => {
    if (cat && n.category !== cat) return false;
    if (q && !n.name.includes(q) && !(n.desc||'').includes(q)) return false;
    return true;
  });
  const el       = document.getElementById('npcLibList');
  const detailEl = document.getElementById('npcLibDetail');
  if (!el || !detailEl) return;

  el.innerHTML = list.length
    ? list.map(n => renderEntityCard({
        id: n.id, dragType: 'npc',
        name: n.name, color: n.color||'#b27cd8',
        badge: n.category==='npc'?'NPC':n.category==='monster'?'怪物':'其他',
        disposition: n.disposition, roomId: n.roomId,
        isDead: n.dead, isSelected: uiState.selNpcId === n.id, rooms: D.rooms,
        onSelect:    `selectNpc('${n.id}')`,
        onRoomChange:`npcSetRoom('${n.id}',this.value)`,
        onDuplicate: `duplicateNpc('${n.id}')`,
        onDelete:    `deleteNpc('${n.id}')`,
        onToggleDead:`toggleNpcDead('${n.id}')`
      })).join('')
    : '<p class="hint npc-lib-empty">暂无NPC/怪物，点击左上角新增</p>';

  renderNpcDetail();
}

export function selectNpc(id)    { uiState.selNpcId = id; renderNpcLib(); }
export function addNpcToLib()    { const n = newNpc(); D.npcs.push(n); uiState.selNpcId = n.id; save(); }
export function deleteNpc(id) {
  if (!confirm('确认删除此NPC/怪物？')) return;
  D.npcs = D.npcs.filter(n => n.id !== id);
  D.ui.npcVisible = D.ui.npcVisible.filter(i => i !== id);
  if (uiState.selNpcId === id) uiState.selNpcId = D.npcs.length ? D.npcs[D.npcs.length - 1].id : null;
  save();
}

// ════════════════════════════════════════════════════════════
// 预设对话栏渲染
// ════════════════════════════════════════════════════════════
function renderDialoguesHtml(n, isEdit) {
  const nId    = n.id;
  const dlgs   = n.dialogues || [];
  const save_  = 'renderNpcDetail()';

  const rows = dlgs.map((d, di) => isEdit
    ? `<div class="u-text-attr-row">
         <input class="u-input" placeholder="触发条件" value="${esc(d.label)}"
           onchange="npcDialogueEdit('${nId}',${di},'label',this.value)"
           style="width:80px;font-weight:bold;padding:4px 6px">
         <textarea class="u-textarea" placeholder="对话内容..."
           onchange="npcDialogueEdit('${nId}',${di},'val',this.value)"
           style="flex:1;min-height:36px;padding:4px 6px">${esc(d.val || '')}</textarea>
         <button class="u-del-btn"
           onclick="npcDialogueDel('${nId}',${di});renderNpcDetail()">✕</button>
       </div>`
    : `<div class="u-field" style="margin-bottom:8px">
         <label>${esc(d.label) || '（无标题）'}</label>${copyHtml(d.val)}
       </div>`
  ).join('');

  const addBtn = isEdit
    ? `<button class="u-btn-sm" style="margin-top:4px"
         onclick="npcDialogueAdd('${nId}');renderNpcDetail()">+ 添加对话</button>`
    : '';

  return `<div class="detail-section preset">
    <div class="detail-section-head">
      <span>💬 预设对话</span>
      <span class="ds-badge">可发给玩家</span>
    </div>
    <div style="display:flex;flex-direction:column;gap:6px">${rows}</div>
    ${addBtn}
  </div>`;
}

// ════════════════════════════════════════════════════════════
// NPC 详情面板
// ════════════════════════════════════════════════════════════
export function renderNpcDetail() {
  const el   = document.getElementById('npcLibDetail'); if (!el) return;
  const nIdx = D.npcs.findIndex(x => x.id === uiState.selNpcId);
  if (nIdx === -1) { el.innerHTML = '<div class="npc-detail-empty">← 从左侧选择一个 NPC/怪物</div>'; return; }
  const n      = D.npcs[nIdx];
  const isEdit = uiState.edit;

  if (n.textAttrs?.some(t => t.label === '性别' || t.label === '姓名'))
    n.textAttrs = n.textAttrs.filter(t => t.label !== '性别' && t.label !== '姓名');

  // 确保 dialogues 字段存在
  if (!Array.isArray(n.dialogues)) n.dialogues = [];

  // 数值属性区（NPC 专用）
  const numAttrsHtml = (n.attrs || []).map((a, idx) => `
    <div class="u-row">
      <input class="u-input" value="${esc(a.name)}"
        onchange="npcAttrEdit('${n.id}',${idx},'name',this.value)" style="flex:1" ${isEdit?'':'disabled'}>
      <div class="u-num-ctrl">
        <button onclick="window.onWheelAdj({isUp:false},'npc','${n.id}','${a.id}')">-</button>
        <input value="${+a.val||0}"
          onwheel="window.onWheelAdj(event,'npc','${n.id}','${a.id}')"
          onchange="npcAttrEdit('${n.id}',${idx},'val',this.value)">
        <button onclick="window.onWheelAdj({isUp:true},'npc','${n.id}','${a.id}')">+</button>
      </div>
      ${isEdit
        ? `<button class="u-del-btn" onclick="npcAttrDel('${n.id}',${idx});renderNpcDetail()">✕</button>`
        : '<button class="u-del-btn" style="visibility:hidden">✕</button>'}
    </div>`).join('') +
    (isEdit ? `<button class="u-btn-sm" onclick="npcAttrAdd('${n.id}');renderNpcDetail()">+ 添加</button>` : '');

  el.innerHTML = renderEntityDetailHtml({
    entityType:  'npc',
    idx:          nIdx,
    name:         n.name,
    gender:       n.gender,
    hoLabel:      '身份类型',
    hoVal:        n.category,
    disposition:  n.disposition,
    color:        n.color,
    roomId:       n.roomId,
    identity:     n.desc,
    skills:       n.skills,
    goals:        n.goals,
    dmNote:       n.dmNote,
    textAttrs:    n.textAttrs || [],
    numAttrsHtml,
    itemsHtml:    '',   // NPC 不用道具栏，传空
    col3Html:     renderDialoguesHtml(n, isEdit),
    isEdit,
  });
}

export function npcEdit(id, field, val)          { const n = D.npcs.find(x=>x.id===id); if(!n) return; n[field]=val; save(); }
export function npcSetRoom(id, rid) {
  const n = D.npcs.find(x=>x.id===id); if(!n) return;
  const old = n.roomId;
  n.roomId  = rid;
  addLog('move', `[NPC]${n.name}：${rname(old)} → ${rname(rid)}`, n.color||'#b27cd8');
  save();
}
export function npcAttrEdit(id, idx, field, val) { const n=D.npcs.find(x=>x.id===id); if(!n) return; n.attrs[idx][field]=val; save(); }
export function npcAttrAdd(id)                   { const n=D.npcs.find(x=>x.id===id); if(!n) return; n.attrs.push({id:uid(),name:'新属性',val:'0',show:true}); save(); }
export function npcAttrDel(id, idx)              { const n=D.npcs.find(x=>x.id===id); if(!n) return; n.attrs.splice(idx,1); save(); }

// 预设对话 CRUD
export function npcDialogueAdd(id)               { const n=D.npcs.find(x=>x.id===id); if(!n) return; if(!n.dialogues)n.dialogues=[]; n.dialogues.push({label:'',val:''}); save(); }
export function npcDialogueEdit(id, idx, field, val) { const n=D.npcs.find(x=>x.id===id); if(!n) return; n.dialogues[idx][field]=val; save(); }
export function npcDialogueDel(id, idx)          { const n=D.npcs.find(x=>x.id===id); if(!n) return; n.dialogues.splice(idx,1); save(); }

export function toggleNpcDead(id) {
  const n = D.npcs.find(x=>x.id===id); if(!n) return;
  n.dead = !n.dead;
  save();
  toast(n.dead ? `💀 ${n.name} 已标记死亡` : `✅ ${n.name} 已取消死亡标记`);
  setTimeout(() => {
    window.renderSide?.();
    window.renderNpcLib?.();
  }, 0);
}

Object.assign(window, {
  goNpcDetail, openNpcStripCfg, npcVisToggle, npcStripCheckAll,
  selectNpc, addNpcToLib, deleteNpc, duplicateNpc,
  npcEdit, npcSetRoom, npcAttrEdit, npcAttrAdd, npcAttrDel,
  npcDialogueAdd, npcDialogueEdit, npcDialogueDel,
  toggleNpcDead, renderNpcLib, renderNpcDetail
});