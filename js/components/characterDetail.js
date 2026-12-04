
// 玩家与 NPC 共用的详情展示组件。
// 仅生成 HTML，业务修改仍由原业务模块处理。
import { D, esc } from '../data.js';
import { roomSel, copyHtml, copyListHtml } from '../core.js';

const validColor = value =>
  /^#[0-9a-f]{6}$/i.test(String(value)) ? value : '#888888';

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
            <span>📋 模组预设</span><span class="ds-badge">注意甄别哪些可直接发送给玩家</span>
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
