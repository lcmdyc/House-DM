// js/handbook.js — 手册生成、内容范围控制与打印导出
import {
  D, esc, pname, pcolor, characterName,
  doorSym, DOOR_T, DOOR_S, SIDES, cardUsed, isGot
} from './data.js';
import {
  toast, flattenEvents, lostEventIds, getAllItems
} from './core.js';
import { HB_CSS, HB_DUP } from './handbook-css.js';

const byId = id => document.getElementById(id);
const sameId = (a, b) => String(a) === String(b);
const array = value => Array.isArray(value) ? value : [];
const text = value => String(value ?? '');
const hasText = value => text(value).trim().length > 0;
const roomById = id => D.rooms.find(room => sameId(room.id, id));

let hbMode = 'dm';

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
  return `<table><tr>${headings.map(heading =>
    `<th>${esc(heading)}</th>`
  ).join('')}</tr>${rows.map(row =>
    `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`
  ).join('')}</table>`;
}

function section(title, content) {
  return `<section class="ch"><div class="part">${esc(title)}</div>${content}</section>`;
}

function outcomesHtml(list) {
  return array(list).filter(outcome =>
    hasText(outcome.cond) || hasText(outcome.result)
  ).map((outcome, index) => `
    <div class="pre" style="${index
      ? 'border-top:1px dashed #aaa;margin-top:3px;padding-top:3px' : ''}">
      ${hasText(outcome.cond) ? `<b>【条件】</b>${esc(outcome.cond)}` : ''}
      ${hasText(outcome.cond) && hasText(outcome.result) ? '<br>' : ''}
      ${hasText(outcome.result) ? `<b>【结果】</b>${esc(outcome.result)}` : ''}
    </div>`).join('');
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
    <div class="lb">可分配属性点数：${esc(cfg.points)} 点
      ${filled ? `（已用 ${esc(used)}，剩余 ${esc(cfg.points - used)}）` : ''}
    </div>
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

function roomContext() {
  const rooms = D.rooms.slice().sort((a, b) => a.y - b.y || a.x - b.x);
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
  const { rooms, coordinates } = context;
  if (!rooms.length) return '<p class="note">尚未创建房间。</p>';

  const xs = rooms.map(room => room.x);
  const ys = rooms.map(room => room.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const columns = maxX - minX + 1;
  const rows = maxY - minY + 1;
  let map = '';

  // 异常或极稀疏坐标不生成巨量空格；房间索引仍完整导出。
  if (Number.isInteger(columns) && Number.isInteger(rows) &&
      columns > 0 && rows > 0 && columns * rows <= 2500) {
    map = `<div class="map" style="grid-template-columns:repeat(${columns},minmax(0,1fr))">`;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const room = coordinates.get(`${x},${y}`);
        if (!room) {
          map += '<div class="mc e"></div>';
          continue;
        }
        const here = options.st ? playersHere(room) : [];
        map += `<div class="mc"><b>${roomNumber(context, room)}</b>${esc(room.name || '未命名')}
          ${here.length ? `<div class="pl">${here.map(index =>
            `${dot(pcolor(index))}${esc(pname(index))}`
          ).join('　')}</div>` : ''}
          ${doors(room).map(([side]) => {
            const type = doorType(room.doors[side]);
            return `<i class="hd ${type} ${side}">${doorSym(type, side)}</i>`;
          }).join('')}
        </div>`;
      }
    }
    map += '</div>';
  } else {
    map = '<p class="warning">地图坐标范围过大或含非整数坐标，本次仅导出房间索引。</p>';
  }

  return map + `<p class="note">
    上北下南，左西右东。门＝双向门；通＝敞开通道；锁＝锁住的门；
    箭头＝单向通行。没有标记的边是墙，门也可通往外部。
  </p><h3 class="sub">房间索引</h3>` +
    table(['编号', '房间', '坐标', '门与出口', '实体', '物资'],
      rooms.map(room => [
        String(roomNumber(context, room)),
        `<b>${esc(room.name || '未命名')}</b>`,
        esc(`(${room.x},${room.y})`),
        doors(room).map(([side, label, dx, dy]) => {
          const type = doorType(room.doors[side]);
          const target = neighbor(context, room, dx, dy);
          return esc(`${label}${DOOR_S[type]}${type === 'in' ? '←' : '→'}${
            target ? roomNumber(context, target) : '外'
          }`);
        }).join('　') || '无',
        String(array(room.entities).length),
        String(array(room.items).length)
      ]));
}

function ownerText(item, options) {
  if (!options.st) return '';
  return `${item.consumed ? '已消耗 ' : ''}` +
    array(item.owners).map(index => esc(pname(index))).join('、');
}

function itemTable(items, options) {
  return table(
    ['✓', '类型', '名称', '描述',
      ...(options.dm ? ['获取条件'] : []),
      options.st ? '获得者' : '获得者（手写）'],
    items.map(item => [
      box(options.st && isGot(item)),
      typeLabel(item.type),
      `<b>${esc(item.name || '（未命名）')}</b>`,
      `<div class="pre">${esc(item.desc)}</div>`,
      ...(options.dm ? [`<div class="pre">${esc(item.cond)}</div>`] : []),
      ownerText(item, options)
    ])
  );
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
      ? table(['交互 / 触发时机', '条件与结果'], entity.actions.map(action => [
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
      <div class="lb">场景描述（可念给玩家）</div>${textBox(room.desc)}
      ${array(room.entities).length ? `<div class="lb">🎭 固定实体 / 遭遇</div>
        ${room.entities.map(entity => entityBlock(entity, options)).join('')}` : ''}
      ${options.dm ? `<div class="lb">🔒 DM 专属内容</div>${textBox(room.dm, 3, 'dm')}
        <div class="lb">物资判定 / 备注</div>${textBox(room.poolNote, 1)}` : ''}
      <div class="lb">门与通道</div>
      ${exits.length ? table(['方位', '类型', '通往', ...(options.dm ? ['备注'] : [])],
        exits.map(([side, label, dx, dy]) => {
          const door = room.doors[side];
          const type = doorType(door);
          const target = neighbor(context, room, dx, dy);
          return [
            label, DOOR_T[type],
            `${type === 'in' ? '来自 ' : ''}${target
              ? `${roomNumber(context, target)} ${esc(target.name || '未命名')}`
              : '外部 / 未绘制区域'}`,
            ...(options.dm ? [`<div class="pre">${esc(door.note)}</div>`] : [])
          ];
        })) : '<p class="note">（没有门，封闭空间）</p>'}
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
      <style>${HB_CSS}${options.dup ? HB_DUP : ''}${EXTRA_CSS}</style>
    </head><body class="${options.dup ? 'dup' : ''}">${body}</body></html>`;
}

function chapterNumber(index) {
  return ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'][index] ||
    String(index + 1);
}

function hbHtml(options) {
  const title = D.title || '未命名模组';
  const context = roomContext();
  const days = includedDays(options);

  // 目录与正文使用同一份章节清单，避免编号不一致。
  const chapters = [
    ['日程与事件', () => buildDays(options, days)],
    ...(D.npcs.length ? [['NPC / 怪物档案', () => buildNpcs(options)]] : []),
    ...(D.relations.length ? [['关系图谱', () => buildRelations(options)]] : []),
    ['地图总览与房间索引', () => buildMap(options, context)],
    ['房间详解', () => buildRooms(options, context)],
    ...(options.pl ? [['玩家角色', () => buildPlayers(options)]] : []),
    ['附录', () => buildAppendix(options, context)]
  ];

  const omitted = D.days.length - days.length;
  const notice = options.dm
    ? '含 DM 专属内容，请勿向玩家展示。'
    : '已排除指定 DM 内容，但仍可能包含剧透；本手册不是玩家安全版本。';

  let body = `<section class="cover">
    <h1>${esc(title)}</h1><div class="sub">DM 带团手册</div>
    <div class="meta">
      玩家 ${D.players.length} 人 · 房间 ${D.rooms.length} 间<br>
      纳入日程 ${days.length} 组 · NPC / 怪物 ${D.npcs.length} 个<br>
      物资 ${getAllItems().length} 件<br>
      印制日期：${esc(new Date().toLocaleDateString('zh-CN'))}
    </div><div class="dm">${esc(notice)}</div>
  </section>`;

  body += section('目 录',
    table(['章节', '内容'], chapters.map(([label], index) => [
      chapterNumber(index), esc(label)
    ])) +
    (!options.dm ? `<div class="warning">
      本次排除：真相 / 结局板块、DM 备注、秘密关系、事件条件结果条目、
      实体触发后果、物资获取条件、房间物资判定备注和门备注。
      ${omitted ? `共排除 ${omitted} 个真相 / 结局条目组。` : ''}
      <br>普通日程标题与详情、地图、NPC 属性、角色背景和文本属性仍可能剧透。
      发给玩家请使用独立的“玩家发放版”，并人工审查内容。
    </div>` : '') +
    '<h3 class="sub">玩家一览</h3>' +
    table(['#', '玩家', '角色姓名', '代表色', ...(options.st ? ['当前位置'] : [])],
      D.players.map((_, index) => [
        String(index + 1), esc(pname(index)), esc(characterName(index)),
        `${dot(pcolor(index))}${esc(safeColor(pcolor(index)))}`,
        ...(options.st ? [esc(roomName(D.bg[index].roomId))] : [])
      ]))
  );

  body += chapters.map(([label, build], index) =>
    section(`${chapterNumber(index)}　${label}`, build())
  ).join('');
  body += section('笔记', lines(30));

  return documentHtml(`${title} · DM 带团手册`, body, options);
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
    anchor.download = `${title}_${suffix}.html`;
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