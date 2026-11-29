// js/players.js — 玩家状态条 + 背景资料库 + 车卡系统 (ES6 Module)
import { D, uid, esc, blankBg, cardUsed, pname, pcolor, rname } from './data.js';
import { uiState, save, toast, copyText, addLog, roomSel,
         switchTab, switchLibTab, getAllItems, toggleItemOwner,
         parseText, copyHtml, copyListHtml } from './core.js';
import { renderAttrChips } from './attr.js';
import { renderEntityCard } from './card.js';

window.addEventListener('trpg-ui-update', () => {
  renderStrip();
  updatePlayerBar();
  const focused  = document.activeElement;
  const bgMain   = document.getElementById('bgMain');
  if (document.getElementById('libTabBg')?.classList.contains('on')) {
    if (!bgMain?.contains(focused)) renderBg();
  }
  const playersBox = document.getElementById('playersBox');
  if (document.getElementById('playersDlg')?.open) {
    if (!playersBox?.contains(focused)) renderPlayersBox();
  }
});

window.addEventListener('trpg-data-loaded', () => { renderStrip(); updatePlayerBar(); });
window.addEventListener('trpg-lib-tab-changed', e => { if (e.detail.sub === 'bg') renderBg(); });

// ════════════════════════════════════════════════════════════
// 玩家快捷栏
// ════════════════════════════════════════════════════════════
export function renderStrip() {
  const s = document.getElementById('strip');
  if (!s || !D) return;

  let html = `<div class="sthead">
    <span style="margin-right:auto">👥 玩家属性</span>
    <button title="设置显示哪些属性" onclick="openStripCfg()">⚙</button>
  </div>`;

  html += D.players.map((_, i) => {
    const b = D.bg[i]; if (!b) return '';
    const cardChipsHtml   = renderAttrChips('player', i, D.cardCfg?.attrs || [], b.card.vals);
    const presetChipsHtml = renderAttrChips('preset', i, b.presetAttrs || []);
    const allChips        = cardChipsHtml + presetChipsHtml;
    const dispName        = b.card?.name?.trim() || pname(i);

    return `<div class="pc${b.dead ? ' dead' : ''}" style="border-top-color:${pcolor(i)}" onclick="openBg(${i})">
      <div class="pn-row">
        <span class="pn">${esc(dispName)}${b.dead ? ' <span class="dead-badge">💀</span>' : ''}</span>
        <select class="prm" onclick="event.stopPropagation()" onchange="setPlayerRoom(${i},this.value)">
          ${roomSel(b.roomId)}
        </select>
      </div>
      ${allChips ? `<div class="as">${allChips}</div>` : ''}
    </div>`;
  }).join('');

  s.innerHTML = html;
}

export function setPlayerRoom(i, rid) {
  const old = D.bg[i].roomId || '';
  if (old === rid) return;
  D.bg[i].roomId = rid;
  addLog('move', `${pname(i)}：${rname(old)} → ${rname(rid)}`, pcolor(i));
  save();
}

export function duplicatePlayer(i) {
  const srcName = D.players[i];
  const base    = srcName.replace(/[A-Z]$/, '');
  const used    = D.players.filter(n => n.replace(/[A-Z]$/, '') === base)
                           .map(n => n.slice(base.length))
                           .filter(s => /^[A-Z]$/.test(s));
  const suffix  = String.fromCharCode(
    [...Array(26)].map((_, k) => 65 + k).find(c => !used.includes(String.fromCharCode(c)))
  );
  const srcBg   = JSON.parse(JSON.stringify(D.bg[i]));
  srcBg.roomId  = '';
  srcBg.dead    = false;
  if (Array.isArray(srcBg.presetAttrs))
    srcBg.presetAttrs = srcBg.presetAttrs.map(a => ({ ...a, id: uid() }));
  const newIdx  = i + 1;
  D.players.splice(newIdx, 0, base + suffix);
  D.bg.splice(newIdx, 0, srcBg);
  const fix = idx => idx >= newIdx ? idx + 1 : idx;
  D.pool.forEach(it => { it.owners = it.owners.map(fix); });
  D.rooms.forEach(r => r.items.forEach(it => { it.owners = it.owners.map(fix); }));
  uiState.bgSel = newIdx;
  save();
  toast(`✅ 已复制「${srcName}」→「${base + suffix}」`);
}

export function updatePlayerBar() {
  const btn = document.getElementById('playersBtn');
  if (btn) btn.textContent = `👥 玩家(${D.players.length})`;
}

export function openPlayers()  { renderPlayersBox(); document.getElementById('playersDlg').showModal(); }
export function closePlayers() { document.getElementById('playersDlg').close(); }

export function renderPlayersBox() {
  const box = document.getElementById('playersBox'); if (!box) return;
  const cnt = document.getElementById('plCount');
  if (cnt) cnt.textContent = `共 ${D.players.length} 人`;
  box.innerHTML = D.players.map((_, i) => {
    const b = D.bg[i];
    return `<div class="player-row" style="border-left:3px solid ${pcolor(i)}">
      <input type="text" value="${esc(pname(i))}" placeholder="玩家姓名"
        onchange="D.players[${i}]=this.value;save();window.dispatchEvent(new Event('trpg-ui-update'))">
      <input type="color" value="${b.color}"
        onchange="D.bg[${i}].color=this.value;save();window.dispatchEvent(new Event('trpg-ui-update'))">
      <button class="danger" onclick="removePlayer(${i})" ${D.players.length <= 1 ? 'disabled' : ''}>✕</button>
    </div>`;
  }).join('');
}

export function addPlayer() {
  const i = D.players.length;
  D.players.push('玩家' + (i + 1));
  if (!D.bg[i]) D.bg[i] = blankBg(i);
  save();
}

export function removePlayer(i) {
  if (D.players.length <= 1) { toast('至少保留1名玩家'); return; }
  if (!confirm(`确定移除「${pname(i)}」？`)) return;
  D.players.splice(i, 1);
  D.bg.splice(i, 1);
  const total = D.players.length;
  D.pool.forEach(it => { it.owners = it.owners.filter(o => o >= 0 && o < total); });
  D.rooms.forEach(r => r.items.forEach(it => { it.owners = it.owners.filter(o => o >= 0 && o < total); }));
  if (uiState.bgSel >= total) uiState.bgSel = total - 1;
  save();
}

export function setPlayerCount(n) {
  n = Math.max(1, +n);
  while (D.players.length < n) {
    const i = D.players.length;
    D.players.push('玩家' + (i + 1));
    if (!D.bg[i]) D.bg[i] = blankBg(i);
  }
  D.players.length = n;
  D.bg.length = n;
  const total = D.players.length;
  D.pool.forEach(it => { it.owners = it.owners.filter(o => o >= 0 && o < total); });
  D.rooms.forEach(r => r.items.forEach(it => { it.owners = it.owners.filter(o => o >= 0 && o < total); }));
  if (uiState.bgSel >= total) uiState.bgSel = total - 1;
  save();
}

export function openBg(i) {
  uiState.bgSel = (i !== undefined) ? i : uiState.bgSel;
  switchTab('library');
  switchLibTab('bg');
}

export function togglePlayerDeadLib(i) {
  D.bg[i].dead = !D.bg[i].dead;
  save();
  toast(D.bg[i].dead ? `💀 ${pname(i)} 已标记死亡` : `✅ ${pname(i)} 已取消死亡标记`);
  renderBgNav();
}

// ════════════════════════════════════════════════════════════
// 资料库左侧导航
// ════════════════════════════════════════════════════════════
export function renderBgNav() {
  const navEl = document.getElementById('bgNav'); if (!navEl) return;
  navEl.innerHTML = D.players.map((_, idx) => {
    const bg       = D.bg[idx];
    const dispName = bg.card?.name?.trim() || pname(idx);
    return renderEntityCard({
      id: idx, dragType: 'player',
      name: dispName, color: pcolor(idx),
      badge: bg.ho || '玩家', disposition: '',
      roomId: bg.roomId, isDead: bg.dead,
      isSelected: uiState.bgSel === idx,
      rooms: D.rooms,
      onSelect:    `uiState.bgSel=${idx};renderBg()`,
      onRoomChange:`setPlayerRoom(${idx},this.value)`,
      onDuplicate: `duplicatePlayer(${idx})`,
      onDelete:    `removePlayer(${idx})`,
      onToggleDead:`togglePlayerDeadLib(${idx})`
    });
  }).join('');
}

// ════════════════════════════════════════════════════════════
// 资料库主面板
// ════════════════════════════════════════════════════════════
export function renderBg() {
  const navEl  = document.getElementById('bgNav');
  const mainEl = document.getElementById('bgMain');
  if (!navEl || !mainEl) return;
  if (!D.bg[uiState.bgSel]) uiState.bgSel = 0;

  const b = D.bg[uiState.bgSel];
  if (b.textAttrs?.some(t => t.label === '性别' || t.label === '姓名'))
    b.textAttrs = b.textAttrs.filter(t => t.label !== '性别' && t.label !== '姓名');

  renderBgNav();

  const i      = uiState.bgSel;
  const isEdit = uiState.edit;

  mainEl.innerHTML = renderEntityDetailHtml({
    entityType:   'player',
    idx:           i,
    name:          b.card?.name || '',
    gender:        b.gender,
    hoLabel:       '身份类型(HO)',
    hoVal:         b.ho || '',
    disposition:   b.disposition,
    color:         b.color,
    roomId:        b.roomId,
    identity:      b.identity,
    skills:        b.skills,
    goals:         b.goals,
    dmNote:        b.dmNote,
    textAttrs:     b.textAttrs || [],
    numAttrsHtml:  renderPlayerNumAttrs(i, b, isEdit),
    itemsHtml:     renderItemsCard(i, isEdit),
    isEdit,
  });
}

// ════════════════════════════════════════════════════════════
// 数值属性区（车卡全局属性 + 玩家专属属性，全部可增删）
// ════════════════════════════════════════════════════════════
function renderPlayerNumAttrs(i, b, isEdit) {
  const cardRows = D.cardCfg.attrs.map((a, aidx) => `
    <div class="u-row">
      <input class="u-input" value="${esc(a.name)}"
        onchange="D.cardCfg.attrs[${aidx}].name=this.value;save();renderBg()"
        style="flex:1" ${isEdit ? '' : 'disabled'}>
      <div class="u-num-ctrl">
        <button onclick="window.onWheelAdj({isUp:false},'player',${i},'${a.id}')">-</button>
        <input value="${+b.card.vals[a.id] || 0}"
          onwheel="window.onWheelAdj(event,'player',${i},'${a.id}')"
          onchange="D.bg[${i}].card.vals['${a.id}']=this.value;save();window.dispatchEvent(new Event('trpg-ui-update'))">
        <button onclick="window.onWheelAdj({isUp:true},'player',${i},'${a.id}')">+</button>
      </div>
      ${isEdit
        ? `<button class="u-del-btn" title="删除此属性（影响所有玩家）"
             onclick="if(confirm('删除「${esc(a.name)}」？\\n此为全局属性，将影响所有玩家车卡。'))
               {delCardAttr(${aidx});renderBg()}">✕</button>`
        : '<button class="u-del-btn" style="visibility:hidden">✕</button>'}
    </div>`).join('');

  const presetRows = (b.presetAttrs || []).map((a, idx) => `
    <div class="u-row">
      <input class="u-input" value="${esc(a.name)}"
        onchange="D.bg[${i}].presetAttrs[${idx}].name=this.value;save();window.dispatchEvent(new Event('trpg-ui-update'))"
        style="flex:1" ${isEdit ? '' : 'disabled'}>
      <div class="u-num-ctrl">
        <button onclick="window.onWheelAdj({isUp:false},'preset',${i},'${a.id}')">-</button>
        <input value="${+a.val || 0}"
          onwheel="window.onWheelAdj(event,'preset',${i},'${a.id}')"
          onchange="D.bg[${i}].presetAttrs[${idx}].val=this.value;save();window.dispatchEvent(new Event('trpg-ui-update'))">
        <button onclick="window.onWheelAdj({isUp:true},'preset',${i},'${a.id}')">+</button>
      </div>
      ${isEdit
        ? `<button class="u-del-btn"
             onclick="D.bg[${i}].presetAttrs.splice(${idx},1);save();renderBg()">✕</button>`
        : '<button class="u-del-btn" style="visibility:hidden">✕</button>'}
    </div>`).join('');

  const addBtns = isEdit ? `
    <div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap">
      <button class="u-btn-sm" title="添加到所有玩家车卡"
        onclick="D.cardCfg.attrs.push({id:uid(),name:'新属性',show:true});save();renderBg()">
        + 添加全局属性
      </button>
      <button class="u-btn-sm" title="仅添加到当前玩家"
        onclick="if(!D.bg[${i}].presetAttrs)D.bg[${i}].presetAttrs=[];
                 D.bg[${i}].presetAttrs.push({id:uid(),name:'新属性',val:0,show:true});
                 save();renderBg()">
        + 添加专属属性
      </button>
    </div>` : '';

  return cardRows + presetRows + addBtns;
}

// ════════════════════════════════════════════════════════════
// 道具栏（玩家）
// ════════════════════════════════════════════════════════════
function renderItemsCard(i, isEdit) {
  const owned = getAllItems().filter(it => it.owners.includes(i));
  const sel   = isEdit
    ? `<select class="u-select" onchange="if(this.value){toggleItemOwner(this.value,${i});this.value='';renderBg()}">
         <option value="">+ 分配现有物资给TA...</option>
         ${getAllItems().map(it => `<option value="${it.id}">${esc(it.name)}</option>`).join('')}
       </select>`
    : '';
  const rows = owned.map(it => `
    <div class="u-item-row" style="flex-direction:column;align-items:stretch;gap:6px;${it.consumed ? 'opacity:0.6;' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span style="font-weight:bold;color:var(--${it.type === 'clue' ? 'clue' : 'item'})">
          ${esc(it.name)}
          ${it.consumed ? '<span style="font-size:11px;color:var(--mute);font-weight:normal">(已消耗)</span>' : ''}
        </span>
        <div style="display:flex;gap:6px;">
          <button class="u-btn-sm" onclick="window.toggleConsumed('${it.id}');renderBg()">${it.consumed ? '恢复' : '消耗'}</button>
          ${isEdit ? `<button class="u-btn-sm" onclick="toggleItemOwner('${it.id}',${i});renderBg()">移除</button>` : ''}
        </div>
      </div>
      ${it.desc
        ? `<div style="font-size:12px;color:var(--mute);background:rgba(0,0,0,0.15);padding:6px 8px;border-radius:4px;white-space:pre-wrap;word-break:break-word">${parseText(esc(it.desc))}</div>`
        : ''}
    </div>`).join('');
  return sel + `<div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">${rows}</div>`;
}

// ════════════════════════════════════════════════════════════
// 通用实体详情 HTML 模板（三栏布局）
// col3Html: 第三栏自定义内容（玩家传线索/道具栏，NPC传预设对话栏）
// ════════════════════════════════════════════════════════════
function renderEntityDetailHtml({
  entityType, idx,
  name, gender, hoLabel, hoVal, disposition, color, roomId,
  identity, skills, goals, dmNote, textAttrs,
  numAttrsHtml, itemsHtml, col3Html,
  isEdit,
}) {
  const pfx   = entityType === 'player' ? `D.bg[${idx}]` : `D.npcs[${idx}]`;
  const save_ = entityType === 'player' ? 'renderBg()' : 'renderNpcDetail()';

  // 玩家：第三栏用线索/道具栏；NPC：第三栏用调用方传入的 col3Html
  const thirdColContent = entityType === 'player'
    ? `<div class="detail-section preset">
         <div class="detail-section-head">
           <span>🎒 线索/道具栏</span>
           <span class="ds-badge">可发给玩家</span>
         </div>
         ${itemsHtml}
       </div>`
    : (col3Html || '');

  // ── 顶部信息条字段 ──
  const nameInput = entityType === 'player'
    ? `<div class="ib-field" style="min-width:110px">
         <label>角色姓名(PC)</label>
         <input value="${esc(name)}"
           oninput="${pfx}.card.name=this.value;window.renderBgNav?.();window.renderStrip?.()"
           onchange="save()" ${isEdit ? '' : 'disabled'}>
       </div>`
    : `<div class="ib-field" style="min-width:110px">
         <label>姓名</label>
         <input value="${esc(name)}"
           onchange="${pfx}.name=this.value;save();window.dispatchEvent(new Event('trpg-ui-update'))"
           ${isEdit ? '' : 'disabled'}>
       </div>`;

  const hoInput = entityType === 'player'
    ? `<div class="ib-field" style="min-width:90px">
         <label>${hoLabel}</label>
         <input value="${esc(hoVal)}"
           oninput="${pfx}.ho=this.value;window.renderBgNav?.()"
           onchange="save()" ${isEdit ? '' : 'disabled'}>
       </div>`
    : `<div class="ib-field" style="min-width:80px">
         <label>身份类型</label>
         <select onchange="${pfx}.category=this.value;save();window.dispatchEvent(new Event('trpg-ui-update'))" ${isEdit ? '' : 'disabled'}>
           <option value="npc"     ${hoVal === 'npc'     ? 'selected' : ''}>NPC</option>
           <option value="monster" ${hoVal === 'monster' ? 'selected' : ''}>怪物</option>
           <option value="other"   ${hoVal === 'other'   ? 'selected' : ''}>其他</option>
         </select>
       </div>`;

  const colorOnChange = entityType === 'player'
    ? `oninput="${pfx}.color=this.value;window.renderBgNav?.();window.renderStrip?.()" onchange="save()"`
    : `onchange="${pfx}.color=this.value;save();window.dispatchEvent(new Event('trpg-ui-update'))"`;

  const roomOnChange = entityType === 'player'
    ? `setPlayerRoom(${idx},this.value)`
    : `npcSetRoom('${entityType === 'npc' ? hoVal : ''}',this.value)`;

  // ── 技能/目的行 ──
  const skillRows = isEdit
    ? (skills || []).map((s, si) => `
        <div class="u-row" style="align-items:flex-start">
          <textarea class="u-input" rows="2" style="flex:1;resize:vertical;min-height:36px"
            oninput="${pfx}.skills[${si}]=this.value;save()">${esc(s)}</textarea>
          <button class="u-del-btn"
            onclick="${pfx}.skills.splice(${si},1);save();${save_}">✕</button>
        </div>`).join('')
    : copyListHtml(skills);

  const goalRows = isEdit
    ? (goals || []).map((g, gi) => `
        <div class="u-row" style="align-items:flex-start">
          <textarea class="u-input" rows="2" style="flex:1;resize:vertical;min-height:36px"
            oninput="${pfx}.goals[${gi}]=this.value;save()">${esc(g)}</textarea>
          <button class="u-del-btn"
            onclick="${pfx}.goals.splice(${gi},1);save();${save_}">✕</button>
        </div>`).join('')
    : copyListHtml(goals);

  // ── 文本属性行 ──
  const textAttrRows = (textAttrs || []).map((t, ti) => isEdit
    ? `<div class="u-text-attr-row">
         <input class="u-input" placeholder="类目" value="${esc(t.label)}"
           onchange="${pfx}.textAttrs[${ti}].label=this.value;save()"
           style="width:70px;font-weight:bold;padding:4px 6px">
         <textarea class="u-textarea" placeholder="内容..."
           onchange="${pfx}.textAttrs[${ti}].val=this.value;save()"
           style="flex:1;min-height:28px;padding:4px 6px">${esc(t.val || '')}</textarea>
         <button class="u-del-btn"
           onclick="${pfx}.textAttrs.splice(${ti},1);save();${save_}">✕</button>
       </div>`
    : `<div class="u-field" style="margin-bottom:8px">
         <label>${esc(t.label)}</label>${copyHtml(t.val)}
       </div>`
  ).join('');

  return `
    <!-- 顶部信息条 -->
    <div class="detail-info-bar">
      <input type="color" value="${esc(color)}" ${colorOnChange}
        style="width:28px;height:28px;padding:2px;border:none;border-radius:50%;cursor:pointer;background:none;flex:none"
        ${isEdit ? '' : 'disabled'}>
      ${nameInput}
      <div class="ib-field" style="min-width:60px">
        <label>性别</label>
        <input value="${esc(gender)}"
          onchange="${pfx}.gender=this.value;save()"
          ${isEdit ? '' : 'disabled'}>
      </div>
      ${hoInput}
      <div class="ib-field" style="min-width:60px">
        <label>立场</label>
        <input value="${esc(disposition)}"
          onchange="${pfx}.disposition=this.value;save();window.dispatchEvent(new Event('trpg-ui-update'))"
          ${isEdit ? '' : 'disabled'}>
      </div>
      <div class="ib-sep"></div>
      <div class="ib-field" style="min-width:130px">
        <label>当前所在房间</label>
        <select onchange="${roomOnChange}">${roomSel(roomId)}</select>
      </div>
      <div class="ib-actions">
        ${entityType === 'player'
          ? `<button onclick="togglePlayerDeadLib(${idx})">${D?.bg?.[idx]?.dead ? '✅ 取消死亡' : '💀 标记死亡'}</button>
             <button onclick="duplicatePlayer(${idx})">⧉ 复制</button>`
          : `<button onclick="toggleNpcDead('${D?.npcs?.[idx]?.id}')">${D?.npcs?.[idx]?.dead ? '✅ 取消死亡' : '💀 标记死亡'}</button>
             <button onclick="duplicateNpc('${D?.npcs?.[idx]?.id}')">⧉ 复制</button>`
        }
      </div>
    </div>

    <!-- 三栏内容 -->
    <div class="detail-3col">

      <!-- 第一栏：模组预设内容 -->
      <div class="detail-col">
        <div class="detail-section preset">
          <div class="detail-section-head">
            <span>📋 模组预设</span>
            <span class="ds-badge">可发给玩家</span>
          </div>
          <div class="u-field"><label>身份背景</label>
            ${isEdit
              ? `<textarea class="u-textarea"
                   onchange="${pfx}.identity=this.value;save()">${esc(identity)}</textarea>`
              : copyHtml(identity)}
          </div>
          <div class="u-field"><label>技能/道具
            ${isEdit ? `<button class="u-btn-sm"
              onclick="${pfx}.skills.push('');save();${save_}">+ 添加</button>` : ''}
          </label>${skillRows}</div>
          <div class="u-field"><label>角色目的
            ${isEdit ? `<button class="u-btn-sm"
              onclick="${pfx}.goals.push('');save();${save_}">+ 添加</button>` : ''}
          </label>${goalRows}</div>
        </div>

        <div class="detail-section normal">
          <div class="detail-section-head"><span>📊 数值属性</span></div>
          ${numAttrsHtml}
        </div>
      </div>

      <!-- 第二栏：DM 专属 + 文本属性 -->
      <div class="detail-col">
        <div class="detail-section dm-only">
          <div class="detail-section-head">
            <span>🔒 DM 专属</span>
            <span class="ds-badge">不发给玩家</span>
          </div>
          <div class="u-field"><label>DM 备注</label>
            ${isEdit
              ? `<textarea class="u-textarea" placeholder="DM 专属备注..."
                   onchange="${pfx}.dmNote=this.value;save()">${esc(dmNote)}</textarea>`
              : copyHtml(dmNote, '暂无备注')}
          </div>
        </div>

        <div class="detail-section normal">
          <div class="detail-section-head">
            <span>📝 文本属性</span>
            ${isEdit ? `<button class="u-btn-sm"
              onclick="${pfx}.textAttrs.push({label:'',val:''});save();${save_}">+ 添加</button>` : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">${textAttrRows}</div>
        </div>
      </div>

      <!-- 第三栏：玩家=线索/道具栏，NPC=预设对话栏（由调用方传入） -->
      <div class="detail-col">
        ${thirdColContent}
      </div>

    </div>`;
}

// 导出供 npc.js 复用
export { renderEntityDetailHtml };

// ════════════════════════════════════════════════════════════
// 车卡配置
// ════════════════════════════════════════════════════════════
export function openCardCfg()    { document.getElementById('cardCfgDlg').showModal(); }

export function addCardAttr() {
  D.cardCfg.attrs.push({ id: uid(), name: '新属性', show: true });
  save();
}

export function delCardAttr(idx) {
  const aid = D.cardCfg.attrs[idx].id;
  D.cardCfg.attrs.splice(idx, 1);
  D.bg.forEach(b => { delete b.card.vals[aid]; });
  save();
}

export function openStripCfg()  { renderStripCfg(); document.getElementById('stripDlg').showModal(); }

export function renderStripCfg() {
  const box = document.getElementById('stripCfgBox'); if (!box) return;
  box.innerHTML =
    `<label class="chkrow">
       <input type="checkbox" ${D.ui.showChar ? 'checked' : ''}
         onchange="D.ui.showChar=this.checked;save()">
       <span>显示角色姓名</span>
     </label>` +
    D.cardCfg.attrs.map(a =>
      `<label class="chkrow">
         <input type="checkbox" ${a.show ? 'checked' : ''}
           onchange="attrShow('${a.id}',this.checked)">
         <span>${esc(a.name) || '（未命名）'}</span>
       </label>`
    ).join('');
}

export function attrShow(id, v) {
  const a = D.cardCfg.attrs.find(a => a.id === id);
  if (a) { a.show = v; save(); renderStripCfg(); }
}

export function stripAll(v) {
  D.cardCfg.attrs.forEach(a => a.show = v);
  save();
  renderStripCfg();
}

Object.assign(window, {
  openStripCfg, attrShow, stripAll, setPlayerRoom, duplicatePlayer,
  openPlayers, closePlayers, addPlayer, removePlayer, setPlayerCount,
  openBg, renderBg, renderBgNav, togglePlayerDeadLib,
  openCardCfg, addCardAttr, delCardAttr,
  renderEntityDetailHtml
});