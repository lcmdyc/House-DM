// HOUSE_DM_ATTR_SUM_SCROLL_V2
// js/handbook.js — 手册生成、内容范围控制与打印导出
import {
  D, esc, pname, pcolor, characterName,
  doorSym, DOOR_T, DOOR_S, SIDES, cardUsed, isGot
} from '../base/data.js';
import {
  toast, flattenEvents, lostEventIds, getAllItems, moduleFileBase
} from '../core.js';
import { HB_CSS, HB_DUP, dmBookCss, DM_MODULE_STYLE } from './dialog-css.js';
import { listOf } from '../base/entries.js';

const byId = id => document.getElementById(id);
const sameId = (a, b) => String(a) === String(b);
const array = value => Array.isArray(value) ? value : [];
const text = value => String(value ?? '');
const hasText = value => text(value).trim().length > 0;
const roomById = id => D.rooms.find(room => sameId(room.id, id));

let hbMode = 'dm';


// HOUSE_DM_DETAIL_POLISH_V2
const DM_DETAIL_CSS = `
.dm-item{
  margin:4mm 0 5mm;
  padding:0 0 3mm;
  border-bottom:.5pt solid #c5c5c5;
  break-inside:auto;page-break-inside:auto;
}
.dm-item-head{
  margin:0 0 2mm;
  font-family:"Noto Sans SC","Microsoft YaHei",sans-serif;
  font-size:11pt;line-height:1.5;
  break-after:avoid-page;page-break-after:avoid;
}
.dm-item-kind{
  display:inline-block;margin-right:2mm;
  padding:.3mm 1.5mm;
  border:.5pt solid #888;border-radius:.7mm;
  font-size:8pt;font-weight:normal;vertical-align:1pt;
  color:#444;
}
.dm-item-desc{
  white-space:pre-wrap;overflow-wrap:anywhere;word-break:normal;
  font-size:10.5pt;line-height:1.75;
  orphans:3;widows:3;
}
.dm-item-condition{
  margin-top:2.5mm;padding:2mm 3mm;
  border-left:1.5pt solid #999;background:#f4f4f4;
  font-size:9pt;line-height:1.6;
  white-space:pre-wrap;overflow-wrap:anywhere;
  break-inside:auto;
}
.dm-item-condition b{
  font-family:"Noto Sans SC","Microsoft YaHei",sans-serif;
  font-size:8.5pt;
}
.dm-doors{
  margin:1.5mm 0 3mm;
  border-top:.5pt solid #ccc;border-bottom:.5pt solid #ccc;
  padding:1mm 0;
  font-size:9pt;line-height:1.55;
}
.dm-door{
  margin:0;padding:.8mm 0;
  overflow-wrap:anywhere;
  break-inside:avoid-page;page-break-inside:avoid;
}
.dm-door b{margin-right:1.5mm}
.dm-door-note{color:#555;font-size:8.5pt}
.dm-static-map{
  margin:3mm 0 4mm;
  break-inside:avoid-page;page-break-inside:avoid;
}
.dm-static-map svg{
  display:block;width:100%;height:auto;
  max-height:170mm!important;
  background:#fff!important;border:none!important;
}
.dm-map-legend{
  margin:2mm 0 5mm;color:#555;
  font-size:8pt;line-height:1.5;
}
`;

const EXTRA_CSS = `
  .warning{border:1px solid #999;padding:8px 10px;margin:8px 0;color:#555}
  .lost{color:#777;background:#f3f3f3}
  .status{font-size:11px;color:#666}
  svg{display:block}
  .tx,.pre,td{overflow-wrap:anywhere}
  @media print{body{padding:0}.warning{break-inside:avoid}}
`;

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function safeColor(value, fallback = '#888888') {
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(text(value))
    ? text(value) : fallback;
}

function checked(id, fallback) {
  return byId(id)?.checked ?? fallback;
}

function getHbOpts() {
  if (hbMode === 'pl') {
    return {
      _mode: 'pl',
      bg: checked('hpBg', true),
      fill: checked('hpFill', true),
      split: checked('hpSplit', true),
      npcPub: false,
      dup: false
    };
  }
  return {
    _mode: 'dm',
    dm: checked('hbDM', true),
    pl: checked('hbPl', true),
    st: checked('hbSt', true),
    dup: checked('hbDup', true)
  };
}

const typeLabel = type =>
  type === 'clue' ? '线索' : type === 'skill' ? '技能' : '道具';

const lines = count =>
  '<div class="ln"></div>'.repeat(Math.max(0, Math.trunc(count)));

const box = on => `<i class="box${on ? ' ck' : ''}"></i>`;

function textBox(value, count = 3, cls = '') {
  return hasText(value)
    ? `<div class="tx${cls ? ' ' + cls : ''}">${esc(value)}</div>`
    : `<div>${lines(count)}</div>`;
}

function dot(color) {
  return `<i class="dot" style="background:${safeColor(color)}"></i>`;
}

function table(headings, rows) {
  return `<table><thead><tr>${headings.map(heading =>
    `<th>${esc(heading)}</th>`
  ).join('')}</tr></thead><tbody>${rows.map(row =>
    `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`
  ).join('')}</tbody></table>`;
}

function section(title, content) {
  return `<section class="ch"><div class="part">${esc(title)}</div>${content}</section>`;
}

// HOUSE_DM_HB_TAGS_V1：多条「若」「则」逐条输出，各带【若】【则】抬头
function outcomesHtml(list) {
  return array(list).map(outcome => {
    const rows = [
      ...listOf(outcome, 'cond').filter(hasText).map(v => ['若', v]),
      ...listOf(outcome, 'result').filter(hasText).map(v => ['则', v])
    ];
    return rows.length
      ? `<div class="hb-outcome">${rows.map(([label, value]) =>
          `<div class="hb-outcome-row"><b>【${label}】</b>${esc(value)}</div>`
        ).join('')}</div>`
      : '';
  }).join('');
}


function backgroundBlock(index) {
  const bg = D.bg[index];
  const skills = array(bg.skills);
  const goals = array(bg.goals);

  return `<div class="lb">预设身份</div>${textBox(bg.identity, 4)}
    <div class="lb">技能 / 道具</div>
    ${skills.length ? `<ul class="tight">${skills.map(value =>
      `<li class="pre">${esc(value)}</li>`
    ).join('')}</ul>` : '<p class="note">（无）</p>'}
    <div class="lb">角色目的</div>
    ${goals.length ? `<ul class="tight" style="list-style:none;padding:0">
      ${goals.map(value =>
        `<li>${box(false)}<span class="pre">${esc(value)}</span></li>`
      ).join('')}</ul>` : '<p class="note">（无）</p>'}`;
}

function pairedRows(attrs, filled, nameOf, valueOf) {
  let html = '';
  for (let index = 0; index < attrs.length; index += 2) {
    const left = attrs[index];
    const right = attrs[index + 1];
    html += `<tr>
      <td class="k">${esc(nameOf(left))}</td>
      <td class="v">${filled ? esc(valueOf(left)) : ''}</td>
      ${right
        ? `<td class="k">${esc(nameOf(right))}</td>
           <td class="v">${filled ? esc(valueOf(right)) : ''}</td>`
        : '<td class="k"></td><td class="v"></td>'}
    </tr>`;
  }
  return html;
}

function cardBlock(index, filled) {
  const bg = D.bg[index];
  const card = bg.card;
  const cfg = D.cardCfg;
  const textAttrs = array(bg.textAttrs);
  const presets = array(bg.presetAttrs);
  const skills = array(bg.skills);
  const used = cardUsed(card);

  return `<h3 class="sub">车卡</h3>
    <table class="sheet">
      <tr><td class="k">姓名</td><td class="v" colspan="3">
        ${filled ? esc(characterName(index) || pname(index)) : ''}
      </td></tr>
      <tr><td class="k">性别</td><td class="v">
        ${filled ? esc(bg.gender) : ''}
      </td><td class="k">身份类型 / HO</td><td class="v">
        ${filled ? esc(bg.ho) : ''}
      </td></tr>
      ${textAttrs.length
        ? pairedRows(textAttrs, filled, attr => attr.label, attr => attr.val)
        : '<tr><td class="k">文本属性</td><td class="v" colspan="3"></td></tr>'}
    </table>
    <div class="lb">全局属性${filled ? ` · 合计 ${esc(used)} 点` : ' · 合计：________ 点'}</div>
    <table class="sheet">
      ${pairedRows(array(cfg.attrs), filled, attr => attr.name,
        attr => finite(card.vals?.[attr.id])) ||
        '<tr><td>（无全局属性）</td></tr>'}
    </table>
    ${presets.length ? `<div class="lb">角色专属属性</div>
      <table class="sheet">${pairedRows(presets, filled,
        attr => attr.name, attr => attr.val)}</table>` : ''}
    <div class="lb">技能 / 道具</div>
    ${filled
      ? skills.length ? `<ul class="tight">${skills.map(value =>
          `<li class="pre">${esc(value)}</li>`
        ).join('')}</ul>` : '<p class="note">（无）</p>'
      : lines(3)}`;
}

// ── 日程与事件 ────────────────────────────────────────────

function includedDays(options) {
  return D.days.filter(day =>
    options.dm || !['truth', 'endings'].includes(day.section)
  );
}

function buildDays(options, days) {
  if (!days.length) return '<p class="note">没有纳入本次导出的日程。</p>';

  return days.map(day => {
    const lost = lostEventIds(day);
    const events = flattenEvents(day.events);
    const rows = events.map(({ e: event, depth }) => {
      const excluded = lost.has(event.id);
      const status = options.st && excluded ? '【已失去】' : '';
      const branch = event.exclusive ? '【子分支择一】' : '';
      const indent = depth ? '　'.repeat(depth - 1) + '└ ' : '';
      return [
        box(options.st && event.done),
        esc(event.time),
        `${esc(indent)}<b>${esc(event.title || '（未命名）')}</b>
          <span class="status">${status}${branch}</span>`,
        `${hasText(event.detail) ? `<div class="pre">${esc(event.detail)}</div>` : ''}
          ${options.dm ? outcomesHtml(event.entries) : ''}`
      ];
    });

    rows.push(['', '', '', ''], ['', '', '', '']);
    return `<div class="day-block">
      <div class="day-title">${esc(day.title || '未命名日程')}
        ${day.exclusive ? ' · 顶层分支择一' : ''}
      </div>
      ${table(['✓', '时间 / 触发', '事件', '详情 / 条目'], rows)}
    </div>`;
  }).join('');
}

// ── NPC 档案 ──────────────────────────────────────────────

function categoryLabel(category) {
  return category === 'monster' ? '怪物' :
    category === 'npc' ? 'NPC' : '其他';
}

function roomName(id) {
  return id === '' || id == null
    ? '未定位' : roomById(id)?.name || '未命名';
}

function buildNpcs(options) {
  if (!D.npcs.length) return '<p class="note">暂无 NPC / 怪物。</p>';

  const cards = D.npcs.map(npc => {
    const category = ['npc', 'monster', 'other'].includes(npc.category)
      ? npc.category : 'other';
    const dispositionClass = ['友好', '中立', '敌对'].includes(npc.disposition)
      ? npc.disposition : '';
    // 保留部分有内容的条目，不要求标题和值同时非空。
    const texts = [...array(npc.textAttrs), ...array(npc.dialogues)]
      .filter(value => hasText(value.label) || hasText(value.val));

    return `<div class="npc-card ${category}">
      <div class="npc-card-title">
        ${dot(npc.color)}${esc(npc.name)}
        <span class="npc-badge ${category}">${categoryLabel(npc.category)}</span>
        <span class="npc-disp ${dispositionClass}">${esc(npc.disposition)}</span>
        ${options.st && npc.dead ? '<span class="status">💀 已死亡</span>' : ''}
        ${options.st ? `<span class="status">📍 ${esc(roomName(npc.roomId))}</span>` : ''}
      </div>
      ${array(npc.attrs).length ? `<div class="pre">
        ${npc.attrs.map(attr =>
          `<b>${esc(attr.name)}</b> ${esc(attr.val)}`
        ).join('　　')}
      </div>` : ''}
      <div class="lb">外观与描述（可念给玩家）</div>${textBox(npc.desc, 2)}
      ${texts.length ? `<div class="lb">文本属性 / 预设对话</div>
        ${table(['类目 / 触发', '内容'], texts.map(value => [
          esc(value.label || '—'), `<div class="pre">${esc(value.val)}</div>`
        ]))}` : ''}
      ${array(npc.skills).length ? `<div class="lb">技能 / 道具</div>
        <div class="pre">${npc.skills.map(esc).join('<br>')}</div>` : ''}
      ${options.dm ? `<div class="lb">🔒 DM 备注</div>
        ${textBox(npc.dmNote, 2, 'dm')}
        ${array(npc.goals).length ? `<div class="lb">角色目的</div>
          <div class="pre">${npc.goals.map(esc).join('<br>')}</div>` : ''}` : ''}
    </div>`;
  }).join('');

  return cards + `<h3 class="sub">NPC 快查总表</h3>` +
    table(
      ['#', '名称', '类型', '立场', ...(options.st ? ['当前位置'] : []), '属性摘要'],
      D.npcs.map((npc, index) => [
        String(index + 1),
        `${dot(npc.color)}<b>${esc(npc.name)}</b>`,
        categoryLabel(npc.category),
        esc(npc.disposition),
        ...(options.st ? [esc(roomName(npc.roomId))] : []),
        array(npc.attrs).slice(0, 3).map(attr =>
          `${esc(attr.name)}: ${esc(attr.val)}`
        ).join(' / ') || '—'
      ])
    );
}

// ── 关系图谱：临时位置不写入存档 ───────────────────────────

const REL_STYLES = {
  normal: { color: '#888888', dash: false },
  ally: { color: '#4cc9a0', dash: false },
  hostile: { color: '#e0605e', dash: false },
  family: { color: '#e8a13a', dash: false },
  secret: { color: '#b27cd8', dash: true }
};

function relationKey(type, id) {
  return type === 'player' ? `p_${id}` : `n_${id}`;
}

function buildRelations(options) {
  const relations = D.relations.filter(relation =>
    options.dm || relation.style !== 'secret'
  );
  if (!relations.length) return '<p class="note">没有纳入导出的关系。</p>';

  const allNodes = [
    ...D.players.map((_, index) => ({
      id: relationKey('player', index),
      name: characterName(index)
        ? `${characterName(index)}(${pname(index)})` : pname(index),
      color: safeColor(pcolor(index)),
      dead: options.st && !!D.bg[index]?.dead
    })),
    ...D.npcs.map(npc => ({
      id: relationKey('npc', npc.id),
      name: text(npc.name || '未知'),
      color: safeColor(npc.color, '#b27cd8'),
      dead: options.st && !!npc.dead
    }))
  ];
  const nodes = allNodes.filter(node => !D.ui.relHidden?.[node.id]);
  if (!nodes.length) return '<p class="note">没有可见的关系节点。</p>';

  const positions = new Map();
  nodes.forEach((node, index) => {
    const stored = D.ui.relPositions?.[node.id];
    const x = Number(stored?.x);
    const y = Number(stored?.y);
    const angle = index * Math.PI * 2 / nodes.length;
    positions.set(node.id, Number.isFinite(x) && Number.isFinite(y)
      ? { x, y }
      : { x: 400 + Math.cos(angle) * 260, y: 300 + Math.sin(angle) * 200 });
  });

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  nodes.forEach(node => {
    const point = positions.get(node.id);
    const halfWidth = Math.max(40, [...node.name].length * 13 + 24) / 2;
    minX = Math.min(minX, point.x - halfWidth);
    maxX = Math.max(maxX, point.x + halfWidth);
    minY = Math.min(minY, point.y - 20);
    maxY = Math.max(maxY, point.y + 20);
  });

  const definitions = `<defs>${Object.entries(REL_STYLES).map(([key, style]) =>
    `<marker id="hb-arr-${key}" markerWidth="10" markerHeight="10"
      refX="9" refY="5" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 Z" fill="${style.color}"/>
    </marker>`
  ).join('')}</defs>`;

  const edges = relations.map(relation => {
    const from = positions.get(relationKey(relation.fromType, relation.fromId));
    const to = positions.get(relationKey(relation.toType, relation.toId));
    if (!from || !to) return '';
    const key = Object.prototype.hasOwnProperty.call(REL_STYLES, relation.style)
      ? relation.style : 'normal';
    const style = REL_STYLES[key];
    const midX = (from.x + to.x) / 2;
    const midY = (from.y + to.y) / 2;
    const label = text(relation.label);
    const labelWidth = [...label].length * 12 + 16;

    // 将长关系标签也计入视口范围。
    if (label) {
      minX = Math.min(minX, midX - labelWidth / 2);
      maxX = Math.max(maxX, midX + labelWidth / 2);
    }

    return `<line x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}"
      stroke="${style.color}" stroke-width="2.5"
      ${style.dash ? 'stroke-dasharray="8 6"' : ''}
      marker-end="url(#hb-arr-${key})"
      ${relation.dir === 'both' ? `marker-start="url(#hb-arr-${key})"` : ''}/>
      ${label ? `<rect x="${midX - labelWidth / 2}" y="${midY - 10}"
        width="${labelWidth}" height="20" rx="10"
        fill="#fff" stroke="${style.color}"/>
        <text x="${midX}" y="${midY}" fill="${style.color}"
          font-size="11" text-anchor="middle" dominant-baseline="central">
          ${esc(label)}
        </text>` : ''}`;
  }).join('');

  const nodeHtml = nodes.map(node => {
    const point = positions.get(node.id);
    const width = Math.max(40, [...node.name].length * 13 + 24);
    return `<rect x="${point.x - width / 2}" y="${point.y - 16}"
      width="${width}" height="32" rx="16"
      fill="${node.dead ? '#888888' : node.color}"
      stroke="#fff" stroke-width="3" opacity="${node.dead ? '0.6' : '1'}"/>
      <text x="${point.x}" y="${point.y}" fill="#fff"
        font-size="13" font-weight="bold" text-anchor="middle"
        dominant-baseline="central">${esc(node.name)}</text>`;
  }).join('');

  const width = Math.max(400, maxX - minX + 80);
  const height = Math.max(300, maxY - minY + 80);

  return `<svg xmlns="http://www.w3.org/2000/svg"
    viewBox="${minX - 40} ${minY - 40} ${width} ${height}"
    width="100%" style="max-height:800px;border:1px solid #ddd;
      background:#fafafa;font-family:sans-serif">
    ${definitions}${edges}${nodeHtml}
  </svg>`;
}

// ── 地图、房间与固定实体 ───────────────────────────────────

// HOUSE_DM_HB_ROOM_ORDER_V1
function hbOrderedRooms() {
  const base = D.rooms.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const saved = Array.isArray(D.hbRoomOrder) ? D.hbRoomOrder.map(String) : [];
  if (!saved.length) return base;
  const rank = new Map(saved.map((id, i) => [id, i]));
  const known = base.filter(r => rank.has(String(r.id)))
    .sort((a, b) => rank.get(String(a.id)) - rank.get(String(b.id)));
  return [...known, ...base.filter(r => !rank.has(String(r.id)))];
}

function roomContext() {
  const rooms = hbOrderedRooms();
  const numbers = new Map(rooms.map((room, index) => [text(room.id), index + 1]));
  const coordinates = new Map();
  rooms.forEach(room => {
    const key = `${room.x},${room.y}`;
    if (!coordinates.has(key)) coordinates.set(key, room);
  });
  return { rooms, numbers, coordinates };
}

function roomNumber(context, room) {
  return context.numbers.get(text(room.id)) || '—';
}

function neighbor(context, room, dx, dy) {
  return context.coordinates.get(`${room.x + dx},${room.y + dy}`);
}

function doors(room) {
  return SIDES.filter(([side]) => room.doors?.[side]);
}

function doorType(door) {
  return Object.prototype.hasOwnProperty.call(DOOR_T, door?.t)
    ? door.t : 'door';
}

function playersHere(room) {
  return D.players.map((_, index) => index).filter(index =>
    sameId(D.bg[index]?.roomId, room.id)
  );
}


function buildMap(options, context) {
  const { rooms } = context;
  if (!rooms.length) return '<p class="note">尚未创建房间。</p>';
  if (rooms.some(room =>
    !Number.isSafeInteger(Number(room.x)) ||
    !Number.isSafeInteger(Number(room.y))
  )) {
    return '<p class="warning">地图坐标含非整数或无效数值，无法生成静态地图。房间正文仍保留。</p>';
  }

  const xs = rooms.map(room => Number(room.x));
  const ys = rooms.map(room => Number(room.y));
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const cellW = 150, cellH = 108, gap = 16, pad = 18;
  const width = (maxX - minX + 1) * (cellW + gap) - gap + pad * 2;
  const height = (maxY - minY + 1) * (cellH + gap) - gap + pad * 2;

  // 不遍历空格、不读取棋子、图钉或实时角色位置。
  const roomSvg = rooms.map(room => {
    const x = pad + (Number(room.x) - minX) * (cellW + gap);
    const y = pad + (Number(room.y) - minY) * (cellH + gap);
    const name = String(room.name || '未命名');
    const characters = [...name];
    const perLine = 10;
    const nameLines = [];
    for (let i = 0; i < characters.length; i += perLine) {
      nameLines.push(characters.slice(i, i + perLine).join(''));
    }
    const fontSize = nameLines.length > 3
      ? Math.max(5, Math.min(12, 48 / nameLines.length))
      : 12;
    const lineHeight = fontSize * 1.35;
    const startY = y + 62 - (nameLines.length - 1) * lineHeight / 2;

    const doorSvg = doors(room).map(([side]) => {
      const type = doorType(room.doors[side]);
      const positions = {
        N: [x + cellW / 2, y],
        S: [x + cellW / 2, y + cellH],
        E: [x + cellW, y + cellH / 2],
        W: [x, y + cellH / 2]
      };
      const [dx, dy] = positions[side];
      return `<rect x="${dx - 9}" y="${dy - 9}"
        width="18" height="18" fill="#fff" stroke="#333" stroke-width="1"/>
        <text x="${dx}" y="${dy + 4}" text-anchor="middle"
          font-size="11" fill="#222">${esc(doorSym(type, side))}</text>`;
    }).join('');

    return `<g>
      <title>${esc(roomNumber(context, room))} · ${esc(name)}</title>
      <rect x="${x}" y="${y}" width="${cellW}" height="${cellH}"
        rx="3" fill="#fafafa" stroke="#444" stroke-width="1.5"/>
      <text x="${x + 13}" y="${y + 23}"
        font-size="12" font-weight="bold" fill="#555">
        ${esc(roomNumber(context, room))}
      </text>
      <text text-anchor="middle" font-size="${fontSize}" fill="#222">
        ${nameLines.map((line, i) =>
          `<tspan x="${x + cellW / 2}" y="${startY + i * lineHeight}">
            ${esc(line)}
          </tspan>`).join('')}
      </text>
      ${doorSvg}
    </g>`;
  }).join('');

  return `<div class="dm-static-map">
    <svg xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 ${width} ${height}"
      width="100%" preserveAspectRatio="xMidYMid meet"
      role="img" aria-label="模组静态房间地图"
      style="font-family:'Microsoft YaHei','Noto Sans SC',sans-serif">
      ${roomSvg}
    </svg>
  </div>
  <p class="dm-map-legend">
    上北下南，左西右东。编号对应下方场景正文。
    门＝双向门；通＝敞开通道；锁＝锁住的门；箭头＝单向通行。
    未标记的边为墙；门也可通往外部。
  </p>`;
}

function ownerText(item, options) {
  if (!options.st) return '';
  return `${item.consumed ? '已消耗 ' : ''}` +
    array(item.owners).map(index => esc(pname(index))).join('、');
}


function itemTable(items, options) {
  return items.map(item => `
    <article class="dm-item">
      <h4 class="dm-item-head">
        <span class="dm-item-kind">${esc(typeLabel(item.type))}</span>
        ${esc(item.name || '未命名物资')}
      </h4>
      ${hasText(item.desc)
        ? `<div class="dm-item-desc dm-prose">${dmProse(item.desc)}</div>`
        : '<p class="note">（暂无描述）</p>'}
      ${options.dm && hasText(item.cond)
        ? `<div class="dm-item-condition"><b>获取条件／DM 提示</b>
${esc(item.cond)}</div>` : ''}
    </article>`).join('');
}

function dmCompactDoorsHtml(room, options, context) {
  const exits = doors(room);
  if (!exits.length) return '<p class="note">无门，封闭空间。</p>';
  return `<div class="dm-doors">${exits.map(([side, label, dx, dy]) => {
    const door = room.doors[side];
    const type = doorType(door);
    const target = neighbor(context, room, dx, dy);
    const destination = target
      ? `${roomNumber(context, target)} · ${target.name || '未命名'}`
      : '外部／未绘制区域';
    const verb = type === 'in' ? '来自' : '通往';
    return `<div class="dm-door">
      <b>${esc(label)}</b>${esc(DOOR_T[type])} · ${verb} ${esc(destination)}
      ${options.dm && hasText(door.note)
        ? `<span class="dm-door-note"> — ${esc(door.note)}</span>` : ''}
    </div>`;
  }).join('')}</div>`;
}

function entityBlock(entity, options) {
  return `<div class="hb-entity">
    <div class="hb-entity-title">
      <span>【${esc(text(entity.category || 'npc').toUpperCase())}】${esc(entity.name)}</span>
      <span>态度：${esc(entity.disposition)}</span>
    </div>
    ${hasText(entity.desc) ? `<div class="pre"><b>外观 / 台词：</b>${esc(entity.desc)}</div>` : ''}
    ${array(entity.attrs).length ? `<div class="pre"><b>属性：</b>
      ${entity.attrs.map(attr =>
        `${esc(attr.name)}: ${esc(attr.val)}`
      ).join('　')}
    </div>` : ''}
    ${options.dm && array(entity.actions).length
      ? table(['交互 / 触发时机', '若与则'], entity.actions.map(action => [
          `<b>${esc(action.trigger)}</b>`,
          outcomesHtml(action.outcomes) || '（无）'
        ])) : ''}
    ${options.dm && hasText(entity.dmNote)
      ? `<div class="lb">🔒 幕后备注</div>${textBox(entity.dmNote, 1, 'dm')}` : ''}
  </div>`;
}

function buildRooms(options, context) {
  if (!context.rooms.length) return '<p class="note">尚未创建房间。</p>';

  return context.rooms.map((room, index) => {
    const here = options.st ? playersHere(room) : [];
    const exits = doors(room);

    return `<div class="rm${index ? '' : ' f'}">
      <h2><span class="no">${roomNumber(context, room)}</span>${esc(room.name || '未命名')}</h2>
      <div class="meta2">坐标 ${esc(`(${room.x},${room.y})`)}
        ${here.length ? `　｜　当前在此：${here.map(value => esc(pname(value))).join('、')}` : ''}
      </div>
      <div class="lb">场景描述（可念给玩家）</div>${hasText(room.desc) ? `<div class="dm-prose dm-prose-box">${dmProse(room.desc)}</div>` : textBox(room.desc)}
      ${array(room.entities).length ? `<div class="lb">🎭 固定实体 / 遭遇</div>
        ${room.entities.map(entity => entityBlock(entity, options)).join('')}` : ''}
      ${options.dm ? `<div class="lb">🔒 DM 专属内容</div>${textBox(room.dm, 3, 'dm')}
        <div class="lb">物资判定 / 备注</div>${textBox(room.poolNote, 1)}` : ''}
      <div class="lb">门与通道</div>
      ${dmCompactDoorsHtml(room, options, context)}
      <div class="lb">物资清单</div>
      ${room.items.length ? itemTable(room.items, options)
        : '<p class="note">（此房间没有物资）</p>'}
      <div class="lb">本房间记录</div>${lines(3)}
    </div>`;
  }).join('');
}

// ── 玩家页与附录 ──────────────────────────────────────────

function buildPlayers(options) {
  return D.players.map((_, index) => {
    const bg = D.bg[index];
    return `<div class="player${index ? '' : ' f'}">
      <h2>${dot(bg.color)}${esc(pname(index))}
        ${options.st && characterName(index)
          ? `<span style="font-size:14px;font-weight:normal">（${esc(characterName(index))}）</span>` : ''}
      </h2>
      ${backgroundBlock(index)}${cardBlock(index, options.st)}
      ${options.dm && hasText(bg.dmNote) ? `<div class="lb">🔒 DM 备注</div>
        ${textBox(bg.dmNote, 2, 'dm')}` : ''}
    </div>`;
  }).join('');
}

function buildAppendix(options, context) {
  const items = [
    ...context.rooms.flatMap(room => room.items.map(item => ({ item, room }))),
    ...D.pool.map(item => ({ item, room: null }))
  ];

  const itemSummary = items.length ? table(
    ['✓', '类型', '名称', '所在房间',
      ...(options.dm ? ['获取条件'] : []),
      ...(options.st ? ['获得者'] : [])],
    items.map(({ item, room }) => [
      box(options.st && isGot(item)),
      typeLabel(item.type),
      `<b>${esc(item.name || '（未命名）')}</b>`,
      room ? `${roomNumber(context, room)} ${esc(room.name)}` : '未分配',
      ...(options.dm ? [`<div class="pre">${esc(item.cond)}</div>`] : []),
      ...(options.st ? [ownerText(item, options)] : [])
    ])
  ) : '<p class="note">（暂无物资）</p>';

  const attrs = array(D.cardCfg.attrs);
  const tracking = table(
    ['玩家', ...attrs.map(attr => attr.name)],
    D.players.map((_, index) => [
      `${dot(pcolor(index))}${esc(pname(index))}`,
      ...attrs.map(attr => options.st
        ? esc(finite(D.bg[index].card.vals?.[attr.id])) : '')
    ])
  );

  const presetTracking = D.players.map((_, index) => {
    const presets = array(D.bg[index].presetAttrs);
    return presets.length ? `<h4>${esc(pname(index))} · 专属属性</h4>` +
      table(['属性', '当前值 / 记录'], presets.map(attr => [
        esc(attr.name), options.st ? esc(attr.val) : ''
      ])) : '';
  }).join('');

  return `<h3 class="sub">A. 物资总表</h3>${itemSummary}
    <h3 class="sub">B. 玩家属性追踪表</h3>
    <p class="note">带团时可在格子内手写当前数值。</p>
    ${tracking}${presetTracking}
    <h3 class="sub">C. 事件记录</h3>
    ${table(['Day', '时间', '事件 / 玩家行动 / 备注'],
      Array.from({ length: 14 }, () => [
        '<div style="height:22px"></div>', '', ''
      ]))}`;
}

// ── 文档组合 ──────────────────────────────────────────────

function documentHtml(title, body, options) {
  return `<!DOCTYPE html>
    <html lang="zh-CN"><head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <title>${esc(title)}</title>
      <style>${HB_CSS}${options.dup && !options._dmBook ? HB_DUP : ''}${EXTRA_CSS}${options._dmBook ? DM_DETAIL_CSS : ''}${options._dmBook ? dmBookCss(options._dmPaper) : ''}${options._dmBook ? DM_MODULE_STYLE : ''}</style>
    </head><body class="${options.dup ? 'dup' : ''}">${body}</body></html>`;
}

function chapterNumber(index) {
  return ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'][index] ||
    String(index + 1);
}


// HOUSE_DM_MODULE_STYLE_V1
// 正文分段：空行分段；* 开头为 DM 提示；#/##/### 为小标题。
function dmProse(value) {
  const out = [];
  let note = [];
  const flush = () => {
    if (!note.length) return;
    out.push(`<div class="dm-note">${note.map(line =>
      `<p>${esc(line)}</p>`).join('')}</div>`);
    note = [];
  };

  for (const raw of text(value).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) { flush(); continue; }

    const star = /^[*＊]\s*(.*)$/.exec(line);
    if (star) { if (star[1]) note.push(star[1]); continue; }

    flush();
    const head = /^(#{1,3})\s+(.+)$/.exec(line);
    out.push(head
      ? `<p class="dm-h dm-h${head[1].length}">${esc(head[2])}</p>`
      : `<p>${esc(line)}</p>`);
  }
  flush();
  return out.join('');
}

// HOUSE_DM_B5_BOOK_V1
function dmEventBookHtml(days, options) {
  if (!days.length) return '<p class="note">（暂无内容）</p>';
  return days.map(day => {
    const events = flattenEvents(day.events);
    return `<div class="day-block">
      <h3 class="day-title">${esc(day.title || '未命名条目组')}
        ${day.exclusive ? '<span class="dm-event-tags"> · 顶层分支择一</span>' : ''}
      </h3>
      ${events.length ? events.map(({ e: event, depth, path }) => `
        <article class="dm-event${depth ? ' dm-event-depth' : ''}">
          ${depth ? `<div class="dm-event-time">${path.map(esc).join(' › ')}</div>` : ''}
          <h4 class="dm-event-title">${esc(event.title || '未命名事件')}
            ${event.exclusive
              ? '<span class="dm-event-tags"> · 子分支择一</span>' : ''}
          </h4>
          ${hasText(event.time)
            ? `<div class="dm-event-time">时间／触发：${esc(event.time)}</div>` : ''}
          ${hasText(event.detail)
            ? `<div class="dm-prose">${dmProse(event.detail)}</div>` : ''}
          ${options.dm ? `<div class="dm-event-entries">
            ${outcomesHtml(event.entries)}
          </div>` : ''}
        </article>`).join('') : '<p class="note">（暂无事件）</p>'}
    </div>`;
  }).join('');
}

function dmModuleBookHtml(options) {
  const boards = [
    ['intro', '模组简介'],
    ...(options.dm ? [['truth', '模组真相']] : []),
    ['rules', '模组规则'],
    ...(options.dm ? [['endings', '结局线路']] : []),
    ['', '其他日程与事件']
  ];
  return boards.map(([key, label]) => {
    const days = D.days.filter(day => (day.section || '') === key);
    if (!days.length) return '';
    return `<section class="dm-board">
      <h2 class="dm-board-title">${esc(label)}</h2>
      ${dmEventBookHtml(days, options)}
    </section>`;
  }).join('') || '<p class="note">没有纳入导出的模组事项。</p>';
}

// HOUSE_DM_HB_PAPER_B5_A4_V1
function dmBookControls() {
  if (byId('dmBookLayout')) return;
  const container = byId('hbOptDm');
  if (!container) return;
  const controls = document.createElement('div');
  controls.id = 'dmBookLayout';
  controls.style.cssText =
    'padding:10px 0;display:flex;flex-direction:column;gap:8px';
  controls.innerHTML = `
    <label>DM 手册纸张
      <select id="dmBookPaper">
        <option value="b5">B5：176 × 250 mm</option>
        <option value="a4">A4：210 × 297 mm</option>
      </select>
    </label>
    <span class="hint">
      正常打印版，无出血、无裁切参考框。
      打印时请选择对应纸张，建议缩放100%，关闭浏览器页眉和页脚。
    </span>`;
  container.appendChild(controls);
  controls.addEventListener('change', refreshHandbook);
}


function hbHtml(options) {
  const title = D.title || '未命名模组';
  const context = roomContext();
  // DM 书稿展示资料，而不是带团时的实时位置和完成状态。
  const bookOptions = { ...options, st: false };
  const chapters = [
    ['模组事项', () => dmModuleBookHtml(bookOptions)],
    ['地图与场景', () =>
      buildMap(bookOptions, context) +
      '<h3 class="sub">场景详解</h3>' +
      buildRooms(bookOptions, context)],
    ...(options.pl ? [
      ['对象库 · 玩家角色', () => buildPlayers(bookOptions)]
    ] : []),
    ...(D.npcs.length ? [
      ['对象库 · NPC／怪物', () => buildNpcs(bookOptions)]
    ] : []),
    ...(D.relations.length ? [
      ['对象库 · 关系图谱', () => buildRelations(bookOptions)]
    ] : [])
  ];

  // 对象档案应打印当前属性内容，但不显示动态位置、死亡或完成标记。
  const playerOptions = { ...bookOptions, st: true };
  if (options.pl) {
    const playerChapter = chapters.find(([label]) => label === '对象库 · 玩家角色');
    playerChapter[1] = () => D.players.map((_, index) => {
      const bg = D.bg[index];
      return `<div class="player${index ? '' : ' f'}">
        <h2>${dot(bg.color)}${esc(characterName(index) || pname(index))}
          <span style="font-size:9pt;font-weight:normal"> · ${esc(pname(index))}</span>
        </h2>
        ${backgroundBlock(index)}
        ${cardBlock(index, playerOptions.st)}
        ${options.dm && hasText(bg.dmNote)
          ? `<div class="lb">🔒 DM 备注</div>${textBox(bg.dmNote, 2, 'dm')}` : ''}
      </div>`;
    }).join('');
  }

  const notice = options.dm
    ? 'DM 专用文件，包含幕后信息与剧透，请勿直接发给玩家。'
    : '已排除指定幕后内容，但仍可能包含剧透，发放前请人工审查。';
  let body = `<section class="cover">
    <h1>${esc(title)}</h1>
    ${hasText(D.author) ? `<div class="meta" style="font-size:11pt;margin:-4mm 0 6mm">作者：${esc(D.author)}</div>` : ''}
    <div class="sub">DM 模组文件</div>
    <div class="meta">
      模组事项 · 地图与场景 · 对象库<br>
      玩家 ${D.players.length} 人 · 场景 ${D.rooms.length} 处<br>
      NPC／怪物 ${D.npcs.length} 个<br>
      整理日期：${esc(new Date().toLocaleDateString('zh-CN'))}
    </div>
    <div class="dm">${esc(notice)}</div>
  </section>`;
  body += section('目 录',
    table(['章节', '内容'], chapters.map(([label], index) => [
      chapterNumber(index), esc(label)
    ])) +
    `<p class="note">
      阅读顺序：模组事项 → 地图与场景 → 对象库。
      本目录不包含自动页码；交印前可在 PDF 排版工具中补充。
    </p>` +
    `<div class="warning">${esc(notice)}</div>`);
  body += chapters.map(([label, build], index) =>
    section(`${chapterNumber(index)}　${label}`, build())
  ).join('');
  body += section('DM 笔记', lines(18));
  return documentHtml(`${title} · DM 模组文件`, body, {
    ...options,
    _dmBook: true,
    _dmPaper: byId('dmBookPaper')?.value === 'a4' ? 'a4' : 'b5'
  });
}

function hpHtml(options) {
  const title = D.title || '未命名模组';

  function header(index) {
    return `<div class="ph"><span>${esc(title)}</span><span>玩家角色卡</span></div>
      <h2>${dot(pcolor(index))}${esc(pname(index))}
        <span style="font-size:13px;font-weight:normal">
          玩家姓名：${'＿'.repeat(6)}
        </span>
      </h2>`;
  }

  let body = D.players.map((_, index) => {
    const background = options.bg ? backgroundBlock(index) : '';
    const card = cardBlock(index, options.fill);
    const first = index === 0 ? ' f' : '';

    if (options.bg && options.split) {
      return `<section class="hp${first}">
        ${header(index)}<h3 class="sub">角色背景（请保密）</h3>${background}
      </section>
      <section class="hpb">${header(index)}${card}</section>`;
    }
    return `<section class="hp${first}">
      ${header(index)}${background}${card}
    </section>`;
  }).join('');

  // 当前弹窗没有公开 NPC 选项，维持默认不导出。
  if (options.npcPub) {
    const npcs = D.npcs.filter(npc => hasText(npc.desc));
    if (npcs.length) body += section('已知人物', npcs.map(npc =>
      `<div class="npc-card"><div class="npc-card-title">
        ${dot(npc.color)}${esc(npc.name)}
      </div>${textBox(npc.desc)}</div>`
    ).join(''));
  }

  // 不导出地图、日程、关系、DM 备注或其他玩家的物资归属。
  // 本文件包含全部玩家页；应拆分后发给各自玩家。
  return documentHtml(`${title} · 玩家发放版`, body, options);
}

function generate(options = getHbOpts()) {
  return options._mode === 'pl' ? hpHtml(options) : hbHtml(options);
}

function generationError(error) {
  console.error('手册生成失败：', error);
  toast('手册生成失败，请查看控制台；原存档未修改');
}

// ── 弹窗交互 ──────────────────────────────────────────────

function updateModeUI() {
  byId('hbTabDm')?.classList.toggle('on', hbMode === 'dm');
  byId('hbTabPl')?.classList.toggle('on', hbMode === 'pl');
  const dm = byId('hbOptDm');
  const player = byId('hbOptPl');
  if (dm) dm.style.display = hbMode === 'dm' ? '' : 'none';
  if (player) player.style.display = hbMode === 'pl' ? '' : 'none';
}

export function openHandbook() {
  dmBookControls();
  hbMode = 'dm';
  updateModeUI();
  refreshHandbook();
  const dialog = byId('hbDlg');
  if (dialog && !dialog.open) dialog.showModal();
}

export function setHbMode(mode) {
  if (!['dm', 'pl'].includes(mode)) return false;
  hbMode = mode;
  updateModeUI();
  refreshHandbook();
  return true;
}

export function refreshHandbook() {
  const frame = byId('hbFrame');
  if (!frame) return false;
  try {
    frame.srcdoc = generate();
    return true;
  } catch (error) {
    generationError(error);
    // 不保留上一次完整 DM 预览，避免取消选项后误以为内容已更新。
    frame.srcdoc = documentHtml(
      '手册生成失败',
      '<p class="warning">手册生成失败，请检查控制台。此次预览不可用于导出。</p>',
      { dup: false }
    );
    return false;
  }
}

// ── 打印与下载 ────────────────────────────────────────────

export function printHandbook() {
  let html;
  try {
    html = generate();
  } catch (error) {
    generationError(error);
    return false;
  }

  // 同步打开窗口，保留用户点击手势，减少被浏览器拦截的概率。
  const popup = window.open('', '_blank');
  if (!popup) {
    toast('打印窗口被拦截，请允许本站弹出窗口后重试');
    return false;
  }

  let printed = false;
  let fallbackTimer = null;

  async function printReady() {
    if (printed || popup.closed) return;
    printed = true;
    clearTimeout(fallbackTimer);

    try {
      // 尽量等待字体排版完成，再进入打印。
      if (popup.document.fonts?.ready) {
        await Promise.race([
          popup.document.fonts.ready,
          new Promise(resolve => setTimeout(resolve, 1500))
        ]);
      }
      if (popup.closed) return;
      popup.focus();
      popup.print();
    } catch (error) {
      console.error('打开打印对话框失败：', error);
      toast('自动打印失败，请在手册窗口按 Ctrl+P / ⌘P');
    }
  }

  try {
    // 在写入之前注册，避免错过文档 load。
    popup.addEventListener('load', printReady, { once: true });
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    // 静态文档无外部资源，兼容某些浏览器未触发预期 load 的情况。
    fallbackTimer = setTimeout(printReady, 800);
    return true;
  } catch (error) {
    clearTimeout(fallbackTimer);
    console.error('打印文档创建失败：', error);
    toast('无法创建打印文档，请尝试下载 HTML 手册');
    popup.close();
    return false;
  }
}

export function downloadHandbook() {
  const options = getHbOpts();
  let html;
  try {
    html = generate(options);
  } catch (error) {
    generationError(error);
    return false;
  }

  const title = text(D.title || '手册').replace(/[\\/:*?"<>|]/g, '_');
  const suffix = options._mode === 'pl'
    ? '玩家版'
    : options.dm ? 'DM手册' : 'DM手册_排除指定幕后内容';

  let url = null;
  const anchor = document.createElement('a');
  try {
    url = URL.createObjectURL(new Blob([html], {
      type: 'text/html;charset=utf-8'
    }));
    anchor.href = url;
    anchor.download = `${moduleFileBase()}_${suffix}.html`;
    document.body.appendChild(anchor);
    anchor.click();
    toast('📄 已发起手册下载');
    return true;
  } catch (error) {
    console.error('手册下载失败：', error);
    toast('手册下载失败，请检查浏览器下载权限');
    return false;
  } finally {
    anchor.remove();
    if (url) {
      const objectUrl = url;
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    }
  }
}

window.addEventListener('trpg-data-loaded', () => {
  if (byId('hbDlg')?.open) refreshHandbook();
});

Object.assign(window, {
  openHandbook, setHbMode, refreshHandbook,
  printHandbook, downloadHandbook
});