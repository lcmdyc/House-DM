// js/handbook.js — 手册生成与导出 (ES6 Module)
import { D, esc, pname, pcolor, rname, playersIn, doorSym, DOOR_T, DOOR_S, SIDES, at, cardUsed, isGot } from './data.js';
import { HB_CSS, HB_DUP } from './handbook-css.js';

// ════════════════════════════════════════════════════════════
// 1. 基础 HTML 渲染辅助函数
// ════════════════════════════════════════════════════════════
const typeL = t => t === 'clue' ? '线索' : t === 'skill' ? '技能' : '道具';
const hLines = n => '<div class="ln"></div>'.repeat(n);
const hTxt = (s, n = 3, cls = '') => s && String(s).trim() ? `<div class="tx ${cls}">${esc(s)}</div>` : `<div>${hLines(n)}</div>`;
const hBx = on => `<i class="box ${on ? 'ck' : ''}"></i>`;

function bgBlock(i, sv) {
  const b = D.bg[i];
  return `<div class="lb">预设身份</div>${hTxt(b.identity, 4)}
    <div class="lb">技能 / 道具</div>` +
    (b.skills.length
      ? `<ul class="tight" style="list-style:disc;padding-left:18px">${b.skills.map(s => `<li class="pre">${esc(s)}</li>`).join('')}</ul>`
      : '<p class="note">（无）</p>') +
    `<div class="lb">角色目的</div>` +
    (b.goals.length
      ? `<ul class="tight" style="list-style:none;padding:0">${b.goals.map(g => `<li>${hBx(false)}<span class="pre">${esc(g)}</span></li>`).join('')}</ul>`
      : '<p class="note">（无）</p>');
}

// ✅ 修复：改读 b.textAttrs（label/val），不再引用已迁移的旧字段 infoFields/items/other
function cardBlock(i, sv) {
  const b = D.bg[i];
  const c = b.card;
  const cfg = D.cardCfg;

  // ── 数值属性行 ──
  let attrRows = '';
  for (let k = 0; k < cfg.attrs.length; k += 2) {
    const a = cfg.attrs[k], b2 = cfg.attrs[k + 1];
    attrRows += `<tr>
      <td class="k">${esc(a.name)}</td>
      <td class="v">${sv ? (+c.vals[a.id] || 0) : ''}</td>
      ${b2
        ? `<td class="k">${esc(b2.name)}</td><td class="v">${sv ? (+c.vals[b2.id] || 0) : ''}</td>`
        : '<td class="k"></td><td class="v"></td>'}
    </tr>`;
  }

  // ── 文本属性行（从 textAttrs 读）──
  const textAttrs = b.textAttrs || [];
  let infoRows = '';
  if (textAttrs.length) {
    for (let k = 0; k < textAttrs.length; k += 2) {
      const fa = textAttrs[k], fb = textAttrs[k + 1];
      infoRows += `<tr>
        <td class="k">${esc(fa.label)}</td>
        <td class="v">${sv ? esc(fa.val) : ''}</td>
        ${fb
          ? `<td class="k">${esc(fb.label)}</td><td class="v">${sv ? esc(fb.val) : ''}</td>`
          : '<td class="k"></td><td class="v"></td>'}
      </tr>`;
    }
  } else {
    infoRows = `<tr><td class="k">（无文本属性）</td><td class="v" colspan="3"></td></tr>`;
  }

  // ── 技能/道具（从 skills 读）──
  const skillsHtml = b.skills.length
    ? `<ul class="tight" style="list-style:disc;padding-left:18px">${b.skills.map(s => `<li class="pre">${esc(s)}</li>`).join('')}</ul>`
    : '<p class="note">（无）</p>';

  return `<h3 class="sub" style="margin-top:14px">车卡</h3>
    <table class="sheet">
      <tr><td class="k">姓名</td><td class="v" colspan="3">${sv ? esc(c.info?.name || D.players[i]) : ''}</td></tr>
      ${infoRows}
    </table>
    <div class="lb">可分配属性点数：${cfg.points} 点${sv ? `（已用 ${cardUsed(c)}，剩余 ${cfg.points - cardUsed(c)}）` : ''}</div>
    <table class="sheet">${attrRows}</table>
    <div class="lb">技能 / 道具</div>${sv ? skillsHtml : hLines(3)}`;
}

// ════════════════════════════════════════════════════════════
// 2. 章节构建辅助
// ════════════════════════════════════════════════════════════
function buildDaySection(o, chNum) {
  let h = `<section class="ch"><div class="part">${chNum}　日程与事件</div>`;
  if (!D.days || !D.days.length) {
    h += '<p class="note">尚未创建任何日程。</p></section>';
    return h;
  }
  D.days.forEach((d, i) => {
    h += `<div class="day-block"><div class="day-title">${esc(d.title || ('Day ' + (i + 1)))}</div>`;
    if (d.events && d.events.length) {
      h += `<table><tr><th class="c" style="width:28px">✓</th><th style="width:70px">时间</th><th style="width:26%">事件</th><th>详情 / 触发条件</th></tr>` +
        d.events.map(e =>
          `<tr><td class="c">${hBx(o.st && e.done)}</td><td>${esc(e.time)}</td><td><b>${esc(e.title) || '（未命名）'}</b></td><td class="pre">${esc(e.detail)}</td></tr>`
        ).join('') +
        `<tr><td class="c">${hBx(false)}</td><td></td><td></td><td></td></tr>
         <tr><td class="c">${hBx(false)}</td><td></td><td></td><td></td></tr>
        </table>`;
    } else {
      h += `<table><tr><th class="c" style="width:28px">✓</th><th style="width:70px">时间</th><th style="width:26%">事件</th><th>详情 / 触发条件</th></tr>
        <tr><td class="c">${hBx(false)}</td><td></td><td></td><td></td></tr>
        <tr><td class="c">${hBx(false)}</td><td></td><td></td><td></td></tr>
        <tr><td class="c">${hBx(false)}</td><td></td><td></td><td></td></tr>
      </table>`;
    }
    h += '</div>';
  });
  h += '</section>';
  return h;
}

function buildNpcSection(o, chNum) {
  let h = `<section class="ch"><div class="part">${chNum}　NPC / 怪物档案</div>`;
  const npcs = (D.npcs || []);
  if (!npcs.length) {
    h += '<p class="note">本模组尚未创建任何 NPC 或怪物。</p></section>';
    return h;
  }
  const groups = [
    { key: 'npc',     label: '🧑 NPC',  badge: 'npc'     },
    { key: 'monster', label: '👹 怪物', badge: 'monster' },
    { key: 'other',   label: '◆ 其他', badge: 'other'   },
  ];
  groups.forEach(g => {
    const list = npcs.filter(n => n.category === g.key);
    if (!list.length) return;
    h += `<h3 class="sub">${g.label}（${list.length}）</h3>`;
    list.forEach(n => {
      const roomName = n.roomId ? rname(n.roomId) : '未定位';
      const attrStr = (n.attrs || []).map(a => `<b>${esc(a.name)}</b> ${esc(a.val)}`).join('　　');
      const dispClass = ['友好', '中立', '敌对'].includes(n.disposition) ? n.disposition : '';
      h += `<div class="npc-card ${g.key}">
        <div class="npc-card-title">
          <i class="npc-color-dot" style="background:${n.color || '#b27cd8'}"></i>
          ${esc(n.name)}
          <span class="npc-badge ${g.badge}">${g.label.replace(/^[^ ]+ /, '')}</span>
          <span class="npc-disp ${dispClass}">${esc(n.disposition)}</span>
          <span style="font-size:11px;color:#666;font-weight:normal;margin-left:auto">📍 ${esc(roomName)}</span>
        </div>`;
      if (n.attrs && n.attrs.length) {
        h += `<div style="font-size:12px;margin-bottom:5px;padding:4px 6px;background:#f5f5f5;border-radius:3px">${attrStr}</div>`;
      }
      if (n.desc && n.desc.trim()) {
        h += `<div class="lb">外观与描述（可念给玩家）</div><div class="tx">${esc(n.desc)}</div>`;
      } else {
        h += `<div class="lb">外观与描述（可念给玩家）</div>${hLines(2)}`;
      }
      if (o.dm) {
        if (n.dmNote && n.dmNote.trim()) {
          h += `<div class="lb">🔒 DM 备注（动机 / 隐藏信息）</div><div class="tx dm">${esc(n.dmNote)}</div>`;
        } else {
          h += `<div class="lb">🔒 DM 备注（动机 / 隐藏信息）</div>${hLines(2)}`;
        }
      }
      // textAttrs 对话台词
      const dialogs = (n.textAttrs || []).filter(t => t.label && t.val);
      if (dialogs.length) {
        h += `<div class="lb">文本属性 / 台词</div>
          <table><tr><th style="width:30%">类目</th><th>内容</th></tr>` +
          dialogs.map(t =>
            `<tr><td style="color:#555">${esc(t.label) || '—'}</td><td class="pre">${esc(t.val) || '—'}</td></tr>`
          ).join('') + '</table>';
      }
      h += '</div>';
    });
  });
  h += `<h3 class="sub" style="margin-top:20px">NPC 快查总表</h3>
    <table><tr><th class="c" style="width:20px">#</th><th>名称</th><th style="width:40px">类型</th><th style="width:50px">立场</th><th style="width:30%">当前位置</th><th>属性摘要</th></tr>` +
    npcs.map((n, i) => {
      const attrVals = (n.attrs || []).slice(0, 3).map(a => esc(a.val)).join(' / ') || '—';
      const catLabel = n.category === 'monster' ? '怪物' : n.category === 'npc' ? 'NPC' : '其他';
      return `<tr>
        <td class="c">${i + 1}</td>
        <td><i class="npc-color-dot" style="background:${n.color || '#b27cd8'}"></i><b>${esc(n.name)}</b></td>
        <td>${catLabel}</td>
        <td>${esc(n.disposition)}</td>
        <td>${esc(n.roomId ? rname(n.roomId) : '未定位')}</td>
        <td>${attrVals}</td>
      </tr>`;
    }).join('') + '</table>';
  h += '</section>';
  return h;
}

function buildRelSection(o, chNum) {
  let h = `<section class="ch"><div class="part">${chNum}　关系图谱</div>`;
  if (!D.relations || !D.relations.length) {
    return h + '<p class="note">尚未建立任何关系。</p></section>';
  }

  const players = (D.players || []).map((_, i) => {
    const b = D.bg[i];
    const dispName = (b && b.card && b.card.name) ? `${b.card.name}(${pname(i)})` : pname(i);
    return { id: `p_${i}`, type: 'player', rawId: i, name: dispName, color: pcolor(i), dead: b && b.dead };
  });
  const npcs = (D.npcs || []).map((n, i) => {
    const rawId = n.id !== undefined ? n.id : i;
    return { id: `n_${rawId}`, type: 'npc', rawId: rawId, name: n.name || '未知', color: n.color || '#b27cd8', dead: n.dead };
  });
  const allNodes = [...players, ...npcs];
  const nodes = allNodes.filter(n => !(D.ui?.relHidden?.[n.id]));

  if (!nodes.length) return h + '<p class="note">没有可见的关系节点。</p></section>';

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const pos = D.ui?.relPositions || {};
  nodes.forEach(n => {
    const p = pos[n.id] || { x: 400, y: 300 };
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  });
  if (minX === Infinity) { minX = 0; maxX = 800; minY = 0; maxY = 600; }

  const pad = 60;
  const width  = Math.max(maxX - minX + pad * 2, 400);
  const height = Math.max(maxY - minY + pad * 2, 300);
  const vbX = minX - pad;
  const vbY = minY - pad;

  const REL_STYLES = {
    normal:  { color: '#888888', dash: false },
    ally:    { color: '#4cc9a0', dash: false },
    hostile: { color: '#e0605e', dash: false },
    family:  { color: '#e8a13a', dash: false },
    secret:  { color: '#b27cd8', dash: true  },
  };

  let defs = `<defs>`;
  Object.entries(REL_STYLES).forEach(([k, v]) => {
    defs += `<marker id="arr_${k}" markerWidth="10" markerHeight="10" refX="26" refY="5" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="${v.color}" />
    </marker>`;
  });
  defs += `</defs>`;

  let edgesHtml = '';
  D.relations.forEach(r => {
    const fk = r.fromType === 'player' ? `p_${r.fromId}` : `n_${r.fromId}`;
    const tk = r.toType   === 'player' ? `p_${r.toId}`   : `n_${r.toId}`;
    if (D.ui?.relHidden?.[fk] || D.ui?.relHidden?.[tk]) return;
    const fp = pos[fk], tp = pos[tk];
    if (!fp || !tp) return;

    const st = REL_STYLES[r.style] || REL_STYLES.normal;
    const isDash = st.dash ? 'stroke-dasharray="8,6"' : '';
    const markerEnd   = `marker-end="url(#arr_${r.style})"`;
    const markerStart = r.dir === 'both' ? `marker-start="url(#arr_${r.style})"` : '';
    const mx = (fp.x + tp.x) / 2;
    const my = (fp.y + tp.y) / 2;

    edgesHtml += `<line x1="${fp.x}" y1="${fp.y}" x2="${tp.x}" y2="${tp.y}" stroke="${st.color}" stroke-width="2.5" ${isDash} ${markerEnd} ${markerStart} />`;
    if (r.label) {
      const lw = r.label.length * 12 + 16;
      edgesHtml += `<rect x="${mx - lw/2}" y="${my - 10}" width="${lw}" height="20" rx="10" fill="#fff" stroke="${st.color}" stroke-width="1.5" />`;
      edgesHtml += `<text x="${mx}" y="${my}" fill="${st.color}" font-size="11" font-weight="bold" text-anchor="middle" dominant-baseline="central">${esc(r.label)}</text>`;
    }
  });

  let nodesHtml = '';
  nodes.forEach(n => {
    const p = pos[n.id] || { x: 400, y: 300 };
    const w  = Math.max(40, n.name.length * 13 + 24);
    const nh = 32;
    const rx = p.x - w / 2;
    const ry = p.y - nh / 2;
    const fill = n.dead ? '#888' : n.color;
    const op   = n.dead ? '0.6' : '1';

    nodesHtml += `<rect x="${rx}" y="${ry}" width="${w}" height="${nh}" rx="16" fill="${fill}" stroke="#fff" stroke-width="3" opacity="${op}" style="filter:drop-shadow(0px 1px 2px rgba(0,0,0,0.3))" />`;
    nodesHtml += `<text x="${p.x}" y="${p.y}" fill="#fff" font-size="13" font-weight="bold" text-anchor="middle" dominant-baseline="central" style="text-shadow:0px 1px 2px rgba(0,0,0,0.5)">${esc(n.name)}</text>`;
  });

  h += `<svg viewBox="${vbX} ${vbY} ${width} ${height}" width="100%" height="auto" style="max-height:800px; border:1px solid #ddd; border-radius:8px; background:#fafafa; margin-top:10px; font-family:sans-serif;">
    ${defs}${edgesHtml}${nodesHtml}
  </svg></section>`;

  return h;
}

// ════════════════════════════════════════════════════════════
// 3. DM 完整手册生成
// ════════════════════════════════════════════════════════════
function hbHtml(o) {
  const title = D.title || '未命名模组';
  const rooms = [...D.rooms].sort((a, b) => a.y - b.y || a.x - b.x);
  const num = new Map(rooms.map((r, i) => [r.id, i + 1]));
  const pn = i => esc(pname(i));
  const doorList = r => SIDES.filter(([s]) => r.doors[s]);
  const dShort = r => doorList(r).map(([s, l, dx, dy]) => {
    const t = r.doors[s].t, n = at(r.x + dx, r.y + dy);
    return `${l}${DOOR_S[t]}${t === 'in' ? '←' : '→'}${n ? num.get(n.id) : '外'}`;
  }).join('　') || '无';
  const today = new Date().toLocaleDateString('zh-CN');

  const hasNpc = (D.npcs || []).length > 0;
  const hasRel = (D.relations || []).length > 0;

  let chIdx = 1;
  const ch = () => ['一','二','三','四','五','六','七','八'][chIdx++ - 1] || String(chIdx - 1);

  let h = '';

  // 封面
  h += `<section class="cover"><h1>${esc(title)}</h1><div class="sub">DM 带团手册</div>
    <div class="meta">玩家 ${D.players.length} 人　·　房间 ${D.rooms.length} 间　·　共 ${D.days.length} 天<br>
    NPC/怪物 ${(D.npcs || []).length} 个　·　物资 ${D.pool.length + D.rooms.reduce((s, r) => s + r.items.length, 0)} 件<br>印制日期：${today}</div>
    <div class="dm">${o.dm ? '含 DM 专属内容，请勿向玩家展示' : '玩家可阅读版本'}</div></section>`;

  // 目录
  chIdx = 1;
  const tocRows = [
    [ch(), '日程与事件（每日事件表）'],
    hasNpc ? [ch(), 'NPC / 怪物档案（属性、描述、台词、DM备注）'] : null,
    hasRel ? [ch(), '关系图谱'] : null,
    [ch(), '地图总览（含门与通道）与房间索引'],
    [ch(), '房间详解（每间房：场景、实体/遭遇、门、DM 备注、物资）'],
    o.pl ? [ch(), '玩家角色（预设背景 + 车卡，每人一页）'] : null,
    [ch(), '附录：物资总表、属性追踪表、笔记页'],
  ].filter(Boolean);

  h += `<section class="ch"><div class="part">目 录</div>
    <table class="toc"><tr><th class="c">章节</th><th>内容</th></tr>
    ${tocRows.map(([n, l]) => `<tr><td class="n">${n}</td><td>${l}</td></tr>`).join('')}
    </table>
    <h3 class="sub">玩家一览</h3>
    <table><tr><th class="c">#</th><th>玩家</th><th>角色姓名</th><th>代表色</th>${o.st ? '<th>当前位置</th>' : ''}</tr>
    ${D.players.map((_, i) => `<tr><td class="c">${i + 1}</td><td>${pn(i)}</td><td>${esc(D.bg[i].card.info?.name || '')}</td>
      <td><i class="dot" style="background:${pcolor(i)}"></i>${pcolor(i)}</td>${o.st ? `<td>${D.bg[i].roomId ? num.get(D.bg[i].roomId) + ' ' + esc(rname(D.bg[i].roomId)) : '—'}</td>` : ''}</tr>`).join('')}
    </table></section>`;

  // 正文各章
  chIdx = 1;
  h += buildDaySection(o, ch());
  if (hasNpc) h += buildNpcSection(o, ch());
  if (hasRel) h += buildRelSection(o, ch());

  // 地图总览
  h += `<section class="ch"><div class="part">${ch()}　地图总览</div>`;
  if (!rooms.length) h += '<p class="note">尚未创建房间。</p>';
  else {
    const xs = rooms.map(r => r.x), ys = rooms.map(r => r.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    h += `<div class="map" style="grid-template-columns:repeat(${maxX - minX + 1},1fr)">`;
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const r = at(x, y);
      if (!r) { h += '<div class="mc e"></div>'; continue; }
      const here = o.st ? playersIn(r.id) : [];
      h += `<div class="mc"><b>${num.get(r.id)}</b>${esc(r.name) || '未命名'}${here.length ? `<div class="pl">${here.map(i => `<i class="dot" style="background:${pcolor(i)}"></i>${pn(i)}`).join('　')}</div>` : ''}
        ${doorList(r).map(([s]) => `<i class="hd ${r.doors[s].t} ${s}">${doorSym(r.doors[s].t, s)}</i>`).join('')}</div>`;
    }
    h += `</div><p class="note">上北下南，左西右东。房间内侧每条边正中的小方块即该方向的门：<b>门</b>＝双向门　<b>通</b>＝敞开通道（虚线）　<b>锁</b>＝锁住的门（黑底）　<b>箭头</b>＝单向门（灰底，箭头方向为通行方向）。没有标记的边是墙；门不一定通向另一个房间。</p>`;
    h += `<h3 class="sub">房间索引</h3><table><tr><th class="c">编号</th><th>房间</th><th>坐标</th><th>门与出口</th><th class="c">实体</th><th class="c">物资</th></tr>` +
      rooms.map(r => `<tr><td class="c">${num.get(r.id)}</td><td><b>${esc(r.name) || '未命名'}</b></td><td>(${r.x},${r.y})</td><td>${dShort(r)}</td><td class="c">${(r.entities || []).length}</td><td class="c">${r.items.length}</td></tr>`).join('') + '</table>';
  }
  h += '</section>';

  // 房间详解
  h += `<section class="ch"><div class="part">${ch()}　房间详解</div>`;
  if (!rooms.length) h += '<p class="note">尚未创建房间。</p>';
  rooms.forEach((r, idx) => {
    const here = o.st ? playersIn(r.id) : [];
    h += `<div class="rm ${idx ? '' : 'f'}"><h2><span class="no">${num.get(r.id)}</span>${esc(r.name) || '未命名'}</h2>
      <div class="meta2">坐标 (${r.x},${r.y})${here.length ? `　｜　当前在此：${here.map(pn).join('、')}` : ''}</div>
      <div class="lb">场景描述（可念给玩家）</div>${hTxt(r.desc, 3)}`;
    if ((r.entities || []).length) {
      h += `<div class="lb">🎭 场景固定实体 / 遭遇 / NPC</div>`;
      r.entities.forEach(en => {
        h += `<div class="hb-entity">
          <div class="hb-entity-title"><span>【${esc(en.category.toUpperCase())}】${esc(en.name)}</span><span>态度：${esc(en.disposition)}</span></div>
          ${en.desc ? `<div style="font-size:12px;color:#333;margin-bottom:4px"><b>外貌台词：</b>${esc(en.desc)}</div>` : ''}
          ${en.attrs.length ? `<div style="font-size:12px;margin-bottom:4px"><b>属性：</b>${en.attrs.map(a => `<u>${esc(a.name)}: ${esc(a.val)}</u>`).join('　')}</div>` : ''}
          ${en.actions.length ? `<table style="margin-top:4px"><tr><th style="width:30%">交互 / 触发时机</th><th>判定与后果反应</th></tr>${en.actions.map(act => `<tr><td><b>${esc(act.trigger)}</b></td><td class="pre">${esc(act.effect)}</td></tr>`).join('')}</table>` : ''}
          ${o.dm && en.dmNote ? `<div style="font-size:11.5px;color:#555;margin-top:2px">🔒 <b>幕后备注：</b>${esc(en.dmNote)}</div>` : ''}
        </div>`;
      });
    }
    if (o.dm) h += `<div class="lb">🔒 DM 专属内容</div>${hTxt(r.dm, 3, 'dm')}`;
    h += `<div class="lb">物资判定 / 备注</div>${hTxt(r.poolNote, 1)}`;
    h += `<div class="lb">门与通道</div>`;
    const dl = doorList(r);
    h += dl.length ? `<table><tr><th style="width:44px">方位</th><th style="width:100px">类型</th><th style="width:30%">通往</th><th>备注</th></tr>` +
      dl.map(([s, l, dx, dy]) => {
        const d = r.doors[s], n = at(r.x + dx, r.y + dy);
        return `<tr><td>${l}</td><td>${DOOR_T[d.t]}</td><td>${d.t === 'in' ? '来自 ' : ''}${n ? num.get(n.id) + ' ' + esc(n.name || '未命名') : '外部 / 未绘制区域'}</td><td class="pre">${esc(d.note)}</td></tr>`;
      }).join('') + '</table>'
      : '<p class="note">（没有门，封闭空间）</p>';
    h += `<div class="lb">物资清单</div>`;
    if (r.items.length) {
      h += `<table><tr><th class="c" style="width:28px">✓</th><th style="width:40px">类型</th><th style="width:18%">名称</th><th>描述</th><th style="width:22%">获取条件</th><th style="width:16%">${o.st ? '获得者' : '获得者（手写）'}</th></tr>` +
        r.items.map(i => `<tr><td class="c">${hBx(o.st && isGot(i))}</td><td>${typeL(i.type)}</td><td><b>${esc(i.name) || '（未命名）'}</b></td><td class="pre">${esc(i.desc)}</td><td class="pre">${esc(i.cond)}</td>
          <td>${o.st ? (i.consumed ? '已消耗 ' : '') + i.owners.map(pn).join('、') : ''}</td></tr>`).join('') + '</table>';
    } else h += '<p class="note">（此房间没有物资）</p>';
    h += '<div class="lb">本房间记录</div>' + hLines(3) + '</div>';
  });
  h += '</section>';

  // 玩家角色（可选）
  if (o.pl) {
    h += `<section class="ch"><div class="part">${ch()}　玩家角色</div>`;
    D.players.forEach((_, i) => {
      const b = D.bg[i], c = b.card;
      h += `<div class="player ${i ? '' : 'f'}"><h2><i class="dot" style="background:${b.color};width:14px;height:14px"></i> ${pn(i)}${c.info?.name && o.st ? `　<span style="font-size:14px;font-weight:normal">（${esc(c.info.name)}）</span>` : ''}</h2>
        ${bgBlock(i, o.st)}${cardBlock(i, o.st)}</div>`;
    });
    h += '</section>';
  }

  // 附录
  const all = [...D.rooms.flatMap(r => r.items.map(i => ({ i, r }))), ...D.pool.map(i => ({ i, r: null }))];
  h += `<section class="ch"><div class="part">${ch()}　附录</div>
    <h3 class="sub">A. 物资总表</h3>`;
  h += all.length
    ? `<table><tr><th class="c" style="width:28px">✓</th><th style="width:40px">类型</th><th style="width:20%">名称</th><th style="width:16%">所在房间</th><th>获取条件</th>${o.st ? '<th>获得者</th>' : ''}</tr>` +
      all.map(({ i, r }) => `<tr><td class="c">${hBx(o.st && isGot(i))}</td><td>${typeL(i.type)}</td><td><b>${esc(i.name) || '（未命名）'}</b></td><td>${r ? num.get(r.id) + ' ' + esc(r.name) : '未分配'}</td><td class="pre">${esc(i.cond)}</td>${o.st ? `<td>${(i.consumed ? '已消耗 ' : '') + i.owners.map(pn).join('、')}</td>` : ''}</tr>`).join('') + '</table>'
    : '<p class="note">（暂无物资）</p>';
  h += `<h3 class="sub">B. 玩家属性追踪表</h3><p class="note">带团时在格子里手写当前数值，随时涂改。</p>
    <table><tr><th>玩家</th>${D.cardCfg.attrs.map(a => `<th class="c">${esc(a.name)}</th>`).join('')}</tr>` +
    D.players.map((_, i) => `<tr><td><i class="dot" style="background:${pcolor(i)}"></i>${pn(i)}</td>${D.cardCfg.attrs.map(a => `<td class="c" style="height:30px">${o.st ? (+D.bg[i].card.vals[a.id] || 0) : ''}</td>`).join('')}</tr>`).join('') + '</table>';
  h += `<h3 class="sub">C. 事件记录</h3><table><tr><th style="width:60px">Day</th><th style="width:70px">时间</th><th>事件 / 玩家行动 / 备注</th></tr>` +
    Array.from({ length: 14 }, () => '<tr><td style="height:28px"></td><td></td><td></td></tr>').join('') + '</table></section>';
  h += `<section class="ch"><div class="part">笔记</div>${hLines(30)}</section>`;

  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>${esc(title)} · DM 带团手册</title><style>${HB_CSS}${o.dup ? HB_DUP : ''}</style></head><body class="${o.dup ? 'dup' : ''}">${h}</body></html>`;
}

// ════════════════════════════════════════════════════════════
// 4. 玩家发放版生成
// ════════════════════════════════════════════════════════════
function hpHtml(o) {
  const title = D.title || '未命名模组';
  const head = i => `<div class="ph"><span>${esc(title)}</span><span>玩家角色卡</span></div>
    <h2><i class="dot" style="background:${pcolor(i)};width:14px;height:14px"></i> ${esc(pname(i))}　<span style="font-size:13px;font-weight:normal">玩家姓名：${'＿'.repeat(6)}</span></h2>`;

  let pages = D.players.map((_, i) => {
    const bg   = o.bg ? bgBlock(i, false) : '';
    const card = cardBlock(i, o.fill);
    if (o.bg && o.split)
      return `<section class="hp ${i ? '' : 'f'}">${head(i)}<h3 class="sub">角色背景（请保密）</h3>${bg}</section>
              <section class="hpb">${head(i)}${card}</section>`;
    return `<section class="hp ${i ? '' : 'f'}">${head(i)}${bg}${card}</section>`;
  }).join('');

  if (o.npcPub && (D.npcs || []).length) {
    const pubNpcs = D.npcs.filter(n => n.desc && n.desc.trim());
    if (pubNpcs.length) {
      pages += `<section class="ch"><div class="part">已知人物</div>
        <p class="note" style="margin-bottom:12px">以下是玩家角色可能见到或听说过的人物外貌描述。</p>`;
      pubNpcs.forEach(n => {
        pages += `<div class="npc-card ${n.category}">
          <div class="npc-card-title">
            <i class="npc-color-dot" style="background:${n.color || '#b27cd8'}"></i>
            ${esc(n.name)}
            <span class="npc-disp ${['友好','中立','敌对'].includes(n.disposition) ? n.disposition : ''}">${esc(n.disposition)}</span>
          </div>
          <div class="tx">${esc(n.desc)}</div>
        </div>`;
      });
      pages += '</section>';
    }
  }

  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>${esc(title)} · 玩家发放版</title><style>${HB_CSS}${o.dup ? HB_DUP : ''}</style></head><body class="${o.dup ? 'dup' : ''}">${pages}</body></html>`;
}

// ════════════════════════════════════════════════════════════
// 5. 弹窗交互与导出
// ════════════════════════════════════════════════════════════
let hbOpts = { _mode: 'dm' };

function getHbOpts() {
  const mode = hbOpts._mode || 'dm';
  if (mode === 'dm') {
    return {
      dm:  document.getElementById('hbDM')?.checked  ?? true,
      pl:  document.getElementById('hbPl')?.checked  ?? true,
      st:  document.getElementById('hbSt')?.checked  ?? true,
      dup: document.getElementById('hbDup')?.checked ?? true,
      _mode: 'dm',
    };
  } else {
    return {
      bg:     document.getElementById('hpBg')?.checked    ?? true,
      fill:   document.getElementById('hpFill')?.checked  ?? true,
      split:  document.getElementById('hpSplit')?.checked ?? true,
      npcPub: false,
      dup:    false,
      _mode:  'pl',
    };
  }
}

export function openHandbook() {
  hbOpts._mode = 'dm';
  document.getElementById('hbTabDm').classList.add('on');
  document.getElementById('hbTabPl').classList.remove('on');
  document.getElementById('hbOptDm').style.display = '';
  document.getElementById('hbOptPl').style.display = 'none';
  refreshHandbook();
  document.getElementById('hbDlg').showModal();
}

export function setHbMode(mode) {
  hbOpts._mode = mode;
  document.getElementById('hbTabDm').classList.toggle('on', mode === 'dm');
  document.getElementById('hbTabPl').classList.toggle('on', mode === 'pl');
  document.getElementById('hbOptDm').style.display = mode === 'dm' ? '' : 'none';
  document.getElementById('hbOptPl').style.display = mode === 'pl' ? '' : 'none';
  refreshHandbook();
}

export function refreshHandbook() {
  const o = getHbOpts();
  const frame = document.getElementById('hbFrame');
  if (!frame) return;
  try {
    const html = o._mode === 'pl' ? hpHtml(o) : hbHtml(o);
    frame.srcdoc = html;
  } catch (e) {
    console.error('手册生成失败:', e);
  }
}

export function printHandbook() {
  const o = getHbOpts();
  const html = o._mode === 'pl' ? hpHtml(o) : hbHtml(o);
  const w = window.open('', '_blank');
  w.document.write(html);
  w.document.close();
  w.onload = () => w.print();
}

export function downloadHandbook() {
  const o = getHbOpts();
  const html = o._mode === 'pl' ? hpHtml(o) : hbHtml(o);
  const title = (D.title || '手册').replace(/[\\/:*?"<>|]/g, '_');
  const fname = o._mode === 'pl' ? `${title}_玩家版.html` : `${title}_DM手册.html`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  a.download = fname;
  a.click();
}

Object.assign(window, {
  openHandbook, setHbMode, refreshHandbook, printHandbook, downloadHandbook
});