# -*- coding: utf-8 -*-
"""
House-DM：把手册独立成与工作台同级的「📖 手册」页，文档可直接编辑并与存档双向联动。

新建  js/handbookPage.js
修改  js/core.js   （switchTab 页面表增加 handbook，1 处）
修改  js/app.js    （增加 1 行 import）

独立脚本：全部检查通过后才备份并写入；失败自动回滚；可重复运行。
不修改 index.html、存档结构、CSS 文件、handbook.js。
"""
from pathlib import Path
from datetime import datetime
import re
import sys

MARK = "HOUSE_DM_HANDBOOK_PAGE_V1"

JS_SOURCE = r'''// HOUSE_DM_HANDBOOK_PAGE_V1
// 独立「手册」页：可编辑的 KP 模组文件，文档与存档双向联动。
import { D, esc, pname, characterName, MOD_SECTIONS, SIDES, DOOR_T } from './data.js';
import { uiState, toast, flattenEvents, createLazySave } from './core.js';

const PAGE_ID = 'pageHandbook';
const TAB_ID = 'tabHandbook';
const byId = id => document.getElementById(id);
const text = v => String(v ?? '');
const CAT = { npc: 'NPC', monster: '怪物', trap: '陷阱/机关', object: '交互物件', other: '其他' };

const lazy = createLazySave(600);
let bindings = [];
let paper = 'b5';
let dirty = true;
let suppress = false;
let mounted = false;

// 单行字段优先使用 plaintext-only；不支持时退回 true 并在读取时清洗。
let PLAIN = 'true';
try {
  const probe = document.createElement('div');
  probe.contentEditable = 'plaintext-only';
  if (probe.contentEditable === 'plaintext-only') PLAIN = 'plaintext-only';
} catch (error) { PLAIN = 'true'; }

// ── 样式 ──────────────────────────────────────────────────

const DOC_CSS = `
.hbp-paper{box-sizing:border-box;background:#fff;color:#202020;margin:0 auto;
  padding:16mm 16mm 18mm 22mm;box-shadow:0 4px 24px rgba(0,0,0,.35);
  font:10.5pt/1.85 "Noto Serif SC","Source Han Serif SC","Songti SC","SimSun","STSong",serif;
  user-select:text;-webkit-user-select:text;text-align:left;
  -webkit-print-color-adjust:exact;print-color-adjust:exact}
.hbp-paper.hbp-b5{width:176mm}
.hbp-paper.hbp-a4{width:210mm}
.hbp-paper *{box-sizing:border-box}
.hbp-paper h1,.hbp-paper h2,.hbp-paper h3,.hbp-paper h4{
  margin:0;color:#171717;font-family:"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif;
  break-after:avoid-page;page-break-after:avoid}

.hbp-cover{min-height:150mm;display:flex;flex-direction:column;justify-content:center;
  align-items:center;text-align:center;border:1pt solid #333;padding:14mm 8mm;margin-bottom:10mm}
.hbp-cover h1{font-size:28pt;letter-spacing:2pt;line-height:1.35;font-style:italic;font-weight:800}
.hbp-sub{font-size:14pt;letter-spacing:4pt;margin:6mm 0 12mm;color:#444}
.hbp-meta{font-size:9pt;color:#555;line-height:2}

.hbp-toc{margin:0 0 10mm}
.hbp-toc .hbp-part{margin-bottom:5mm}
.hbp-toc li{margin:0 0 1.5mm;list-style:none;text-indent:0}
.hbp-toc ul{padding:0;margin:0}

.hbp-ch{break-before:page;page-break-before:always;margin-top:14mm}
.hbp-part{text-align:center;font-style:italic;font-weight:800;font-size:20pt;
  letter-spacing:2pt;padding:3mm 0;margin:0 0 7mm;border-top:.75pt solid #222;
  border-bottom:.75pt solid #222;font-family:"Noto Sans SC","Microsoft YaHei",sans-serif}
.hbp-board-t{text-align:center;font-style:italic;font-weight:800;font-size:17pt;margin:8mm 0 5mm}
.hbp-board-t::after{content:"";display:block;width:24mm;margin:2mm auto 0;border-bottom:1.25pt solid #222}
.hbp-day{margin-top:6mm}
.hbp-h3{font-style:italic;font-weight:800;font-size:13pt;margin:0 0 3mm;
  padding-bottom:1mm;border-bottom:.5pt solid #aaa}
.hbp-h4{font-size:11pt;font-weight:800;margin:0 0 2mm;padding-left:2.5mm;border-left:2.5pt solid #333}
.hbp-ev{margin:0 0 5mm}
.hbp-d1{margin-left:4mm}.hbp-d1 .hbp-h4{border-left-color:#888;font-weight:700}
.hbp-d2,.hbp-d3{margin-left:8mm}.hbp-d2 .hbp-h4,.hbp-d3 .hbp-h4{border-left-color:#bbb;font-weight:700}
.hbp-timeline{font-style:italic;color:#555;font-size:9pt;margin:0 0 1.5mm}
.hbp-no{display:inline-flex;align-items:center;justify-content:center;min-width:7mm;height:7mm;
  margin-right:2mm;border-radius:50%;background:#222;color:#fff;font:10pt sans-serif;font-style:normal;
  vertical-align:middle}
.hbp-meta2{font-size:8.5pt;color:#666;margin:0 0 2mm}
.hbp-lab{font:bold 9pt "Noto Sans SC","Microsoft YaHei",sans-serif;color:#444;margin:4mm 0 1.5mm;letter-spacing:.3pt}
.hbp-doors{font-size:9pt;color:#444;margin:2mm 0;border-top:.5pt solid #ccc;border-bottom:.5pt solid #ccc;padding:1mm 0}
.hbp-kv{margin:0 0 1.5mm}.hbp-kv b{font-family:sans-serif;font-weight:700}
.hbp-list{margin:0 0 2mm;padding-left:6mm}.hbp-list li{margin:0 0 1mm}
.hbp-room,.hbp-npc,.hbp-player{margin:0 0 9mm}
.hbp-room+.hbp-room,.hbp-npc+.hbp-npc,.hbp-player+.hbp-player{break-before:page;page-break-before:always}
.hbp-entity,.hbp-item{margin:3mm 0 4mm;padding-bottom:2mm;border-bottom:.5pt dotted #aaa}
.hbp-kind{display:inline-block;margin-right:2mm;padding:0 1.5mm;border:.5pt solid #888;border-radius:.7mm;
  font-size:8pt;font-weight:400;color:#444;vertical-align:1pt;font-style:normal}

.hbp-prose p{margin:0 0 2mm;text-indent:2em;text-align:justify;overflow-wrap:anywhere;orphans:3;widows:3}
.hbp-prose p.hbp-gap{margin:0;height:.7em;overflow:hidden;text-indent:0}
.hbp-prose .hbp-h{text-indent:0;text-align:left;font-family:"Noto Sans SC","Microsoft YaHei",sans-serif;
  font-style:italic;font-weight:800;break-after:avoid-page}
.hbp-prose .hbp-h1{font-size:13pt;margin:5mm 0 2mm}
.hbp-prose .hbp-h2{font-size:11.5pt;margin:4mm 0 1.5mm}
.hbp-prose .hbp-h3{font-size:10.5pt;margin:3mm 0 1mm}
.hbp-ml p{text-indent:0}

.hbp-note,.hbp-kp{border:.75pt dashed #b03030;background:#fff;color:#a02424;font-style:italic;
  padding:2.5mm 3.5mm;margin:3mm 0;border-radius:.8mm;break-inside:avoid-page;page-break-inside:avoid}
.hbp-note::before,.hbp-kp-lab{content:"KP 提示";display:block;margin-bottom:1mm;
  font:bold 8pt "Noto Sans SC","Microsoft YaHei",sans-serif;font-style:normal;letter-spacing:1pt;color:#b03030}
.hbp-kp-lab{content:none}
.hbp-note p,.hbp-kp .hbp-prose p{text-indent:0;text-align:left;margin:0 0 1mm}
.hbp-kp .hbp-line{font-style:italic}
.hbp-entry{padding:1.5mm 0;border-bottom:.5pt dashed #e0a0a0}
.hbp-entry:last-child{border-bottom:none}
.hbp-row{display:flex;gap:2mm;align-items:baseline}
.hbp-row>.hbp-prose,.hbp-row>.hbp-line{flex:1;min-width:0}
.hbp-tag{flex:none;font:bold 8.5pt sans-serif;font-style:normal;color:#fff;padding:0 1.8mm;border-radius:2mm}
.hbp-c{background:#b03030}.hbp-r{background:#2f7d5b}
.hbp-actt{font-weight:700;margin:1mm 0}

.hbp-edit .hbp-f{min-height:1.4em;border-radius:2px;cursor:text;transition:background .15s}
.hbp-edit .hbp-f:hover{background:rgba(216,137,58,.09)}
.hbp-edit .hbp-f:focus{outline:1.5px solid #d8893a;background:#fffbeb}
.hbp-edit .hbp-line:empty::before{content:"（空）";color:#bbb;font-style:normal}
@media print{
  .hbp-paper{box-shadow:none;width:auto!important;padding:0!important;margin:0!important}
  .hbp-edit .hbp-f,.hbp-edit .hbp-f:hover{outline:none;background:none}
  .hbp-ch{margin-top:0}
}
`;

const CHROME_CSS = `
#pageHandbook{min-width:0;min-height:0}
.hbp-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 16px;flex:none;
  background:var(--panel);border-bottom:1px solid var(--line)}
.hbp-bar label{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--mute)}
.hbp-banner{flex:none;padding:6px 16px;font-size:12px;color:var(--mute);background:var(--card);
  border-bottom:1px solid var(--line)}
.hbp-scroll{flex:1;min-height:0;overflow:auto;padding:24px;background:var(--bg)}
`;

// ── 正文标记 ↔ 文本 ───────────────────────────────────────

function proseHtml(value, markup, kp) {
  const out = [];
  let note = [];
  const flush = () => {
    if (note.length && kp) out.push('<div class="hbp-note">' + note.join('') + '</div>');
    note = [];
  };
  for (const raw of text(value).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) { flush(); out.push('<p class="hbp-gap"><br></p>'); continue; }
    const star = markup ? /^[*＊]\s*(.*)$/.exec(line) : null;
    if (star) { if (star[1]) note.push('<p>' + esc(star[1]) + '</p>'); continue; }
    flush();
    const head = markup ? /^(#{1,3})\s+(.+)$/.exec(line) : null;
    out.push(head
      ? '<p class="hbp-h hbp-h' + head[1].length + '">' + esc(head[2]) + '</p>'
      : '<p>' + esc(line) + '</p>');
  }
  flush();
  if (!out.length) out.push('<p class="hbp-gap"><br></p>');
  return out.join('');
}

// 把编辑后的 DOM 还原成带 * / # 标记的纯文本。
function readProse(root) {
  const lines = [];
  const isBlock = n => n.nodeType === 1 && /^(P|DIV|H[1-6]|LI|UL|OL)$/.test(n.nodeName);
  const flat = n => {
    let s = '';
    n.childNodes.forEach(x => {
      if (x.nodeType === 3) s += x.textContent;
      else if (x.nodeName === 'BR') s += '\n';
      else if (x.nodeType === 1) s += flat(x);
    });
    return s.replace(/\u00a0/g, ' ');
  };
  const walk = (node, prefix) => {
    node.childNodes.forEach(c => {
      if (c.nodeType === 3) {
        const t = c.textContent.replace(/\u00a0/g, ' ').trim();
        if (t) lines.push(prefix + t);
        return;
      }
      if (c.nodeType !== 1) return;
      if (c.classList.contains('hbp-note')) { walk(c, '* '); return; }
      if (isBlock(c) && [...c.children].some(isBlock)) { walk(c, prefix); return; }
      const m = /\bhbp-h([123])\b/.exec(c.className || '');
      const pre = m ? '#'.repeat(Number(m[1])) + ' ' : prefix;
      const t = flat(c).trim();
      if (!t) { lines.push(''); return; }
      t.split('\n').forEach(part => lines.push(pre + part.trim()));
    });
  };
  walk(root, '');
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  return lines.join('\n');
}

// ── 字段绑定 ──────────────────────────────────────────────

// kind: line 单行 | prose 正文（支持 * 与 #）| ml 多行纯文本
function fld(ctx, kind, get, set, o = {}) {
  const tag = o.tag || (kind === 'line' ? 'span' : 'div');
  const val = text(get());
  const base = ((kind === 'line' ? 'hbp-line' : kind === 'ml' ? 'hbp-prose hbp-ml' : 'hbp-prose') +
    ' ' + (o.cls || '')).trim();
  const inner = kind === 'line' ? esc(val) : proseHtml(val, kind === 'prose', ctx.kp);

  if (!ctx.edit) {
    if (!val.trim()) return '';
    return '<' + tag + ' class="' + base + '">' + inner + '</' + tag + '>';
  }
  const id = ctx.B.push({ get, set }) - 1;
  return '<' + tag + ' class="hbp-f ' + base + '" data-b="' + id + '" data-k="' + kind +
    '" contenteditable="' + (kind === 'line' ? PLAIN : 'true') + '" spellcheck="false">' +
    inner + '</' + tag + '>';
}

const sec = (label, inner) => inner ? '<div class="hbp-lab">' + label + '</div>' + inner : '';

function kpBox(ctx, label, inner) {
  if (!inner) return '';
  if (!ctx.edit && !ctx.kp) return '';
  return '<div class="hbp-kp"><div class="hbp-kp-lab" style="content:none;display:block;margin-bottom:1mm;' +
    'font:bold 8pt sans-serif;font-style:normal;letter-spacing:1pt;color:#b03030">' +
    esc(label) + '</div>' + inner + '</div>';
}

function listHtml(ctx, arr) {
  const items = (arr || []).map((_, k) =>
    fld(ctx, 'ml', () => arr[k], v => { arr[k] = v; })).filter(Boolean);
  return items.length
    ? '<ul class="hbp-list">' + items.map(x => '<li>' + x + '</li>').join('') + '</ul>' : '';
}

function entryRows(ctx, n) {
  const c = fld(ctx, 'ml', () => n.cond, v => { n.cond = v; });
  const r = fld(ctx, 'ml', () => n.result, v => { n.result = v; });
  if (!c && !r) return '';
  return '<div class="hbp-entry">' +
    (c ? '<div class="hbp-row"><b class="hbp-tag hbp-c">若</b>' + c + '</div>' : '') +
    (r ? '<div class="hbp-row"><b class="hbp-tag hbp-r">则</b>' + r + '</div>' : '') +
    '</div>';
}

// ── 章节 ──────────────────────────────────────────────────

function chModule(ctx) {
  const label = k => MOD_SECTIONS.find(([key]) => key === k)?.[1] || k;
  const order = ['intro', 'rules', 'truth', 'endings']
    .filter(k => ctx.edit || ctx.kp || !['truth', 'endings'].includes(k))
    .map(k => [k, label(k)]);
  order.push(['', '其他日程与事件']);

  return order.map(([key, name]) => {
    const days = D.days.filter(d => (d.section || '') === key &&
      (key !== '' || flattenEvents(d.events).length));
    if (!days.length) return '';

    const body = days.map(day => {
      const events = flattenEvents(day.events).map(({ e, depth }) => {
        const title = fld(ctx, 'line', () => e.title, v => { e.title = v; },
          { tag: 'h4', cls: 'hbp-h4' });
        const time = fld(ctx, 'line', () => e.time, v => { e.time = v; });
        const detail = fld(ctx, 'prose', () => e.detail, v => { e.detail = v; });
        const entries = (e.entries || []).map(n => entryRows(ctx, n)).join('');
        return '<article class="hbp-ev hbp-d' + Math.min(depth, 3) + '">' +
          (title || '') +
          (time ? '<div class="hbp-timeline">时间／触发：' + time + '</div>' : '') +
          detail + kpBox(ctx, '若／则 条目', entries) + '</article>';
      }).join('');
      const dayTitle = fld(ctx, 'line', () => day.title, v => { day.title = v; },
        { tag: 'h3', cls: 'hbp-h3' });
      return '<div class="hbp-day">' + dayTitle + events + '</div>';
    }).join('');

    return '<section class="hbp-board"><h2 class="hbp-board-t">' + esc(name) + '</h2>' + body + '</section>';
  }).join('') || '<p>没有可显示的模组事项。</p>';
}

function entityHtml(ctx, e) {
  const name = fld(ctx, 'line', () => e.name, v => { e.name = v; });
  const desc = fld(ctx, 'prose', () => e.desc, v => { e.desc = v; });
  const acts = (e.actions || []).map(a => {
    const trig = fld(ctx, 'line', () => a.trigger, v => { a.trigger = v; });
    const outs = (a.outcomes || []).map(o => entryRows(ctx, o)).join('');
    return (trig || outs)
      ? '<div class="hbp-act">' + (trig ? '<div class="hbp-actt">触发：' + trig + '</div>' : '') + outs + '</div>'
      : '';
  }).join('');
  const note = fld(ctx, 'prose', () => e.dmNote, v => { e.dmNote = v; });
  return '<div class="hbp-entity"><h4 class="hbp-h4">【' + esc(CAT[e.category] || e.category || '') + '】' +
    name + '</h4>' + desc + kpBox(ctx, '触发行为', acts) + kpBox(ctx, '幕后备注', note) + '</div>';
}

function itemHtml(ctx, it) {
  const name = fld(ctx, 'line', () => it.name, v => { it.name = v; });
  const desc = fld(ctx, 'prose', () => it.desc, v => { it.desc = v; });
  const cond = fld(ctx, 'ml', () => it.cond, v => { it.cond = v; });
  return '<div class="hbp-item"><h4 class="hbp-h4"><span class="hbp-kind">' +
    (it.type === 'clue' ? '线索' : '道具') + '</span>' + name + '</h4>' +
    desc + kpBox(ctx, '获取条件／KP 提示', cond) + '</div>';
}

function chRooms(ctx) {
  const rooms = [...D.rooms].sort((a, b) => a.y - b.y || a.x - b.x);
  return rooms.map((r, i) => {
    const name = fld(ctx, 'line', () => r.name, v => { r.name = v; });
    const desc = fld(ctx, 'prose', () => r.desc, v => { r.desc = v; });
    const ents = (r.entities || []).map(e => entityHtml(ctx, e)).join('');
    const dm = fld(ctx, 'prose', () => r.dm, v => { r.dm = v; });
    const pool = fld(ctx, 'prose', () => r.poolNote, v => { r.poolNote = v; });
    const items = (r.items || []).map(it => itemHtml(ctx, it)).join('');
    const doors = SIDES.filter(([s]) => r.doors?.[s]).map(([s, label]) =>
      label + '：' + esc(DOOR_T[r.doors[s].t] || '门') +
      (r.doors[s].note ? '（' + esc(r.doors[s].note) + '）' : '')).join('　');

    return '<section class="hbp-room">' +
      '<h3 class="hbp-h3"><span class="hbp-no">' + (i + 1) + '</span>' + name + '</h3>' +
      '<div class="hbp-meta2">坐标 (' + esc(r.x) + ',' + esc(r.y) + ')</div>' +
      sec('场景描述（可念给玩家）', desc) +
      sec('固定实体／遭遇', ents) +
      kpBox(ctx, 'DM 专属内容', dm) +
      kpBox(ctx, '物资判定／备注', pool) +
      (doors ? '<div class="hbp-doors">门与通道：' + doors + '</div>' : '') +
      sec('物资清单', items) + '</section>';
  }).join('');
}

function chPlayers(ctx) {
  return D.players.map((_, i) => {
    const bg = D.bg[i];
    if (!bg) return '';
    const title = fld(ctx, 'line', () => pname(i),
      v => { D.players[i] = v.trim() || '玩家' + (i + 1); });
    const role = fld(ctx, 'line', () => characterName(i), v => {
      bg.card ??= {};
      bg.card.name = v;
      bg.card.info ??= {};
      bg.card.info.name = v;
    });
    const identity = fld(ctx, 'prose', () => bg.identity, v => { bg.identity = v; });
    const dm = fld(ctx, 'prose', () => bg.dmNote, v => { bg.dmNote = v; });
    return '<section class="hbp-player"><h3 class="hbp-h3">' + title + '</h3>' +
      (role ? '<div class="hbp-kv"><b>角色姓名：</b>' + role + '</div>' : '') +
      sec('身份背景', identity) + sec('技能／道具', listHtml(ctx, bg.skills)) +
      sec('角色目的', listHtml(ctx, bg.goals)) + kpBox(ctx, 'DM 备注', dm) + '</section>';
  }).join('');
}

function pairRows(ctx, list) {
  return (list || []).map(p => {
    const l = fld(ctx, 'line', () => p.label, v => { p.label = v; });
    const v = fld(ctx, 'ml', () => p.val, x => { p.val = x; });
    return (l || v) ? '<div class="hbp-kv"><b>' + (l || '') + '</b>' + (l && v ? '：' : '') + (v || '') + '</div>' : '';
  }).join('');
}

function chNpcs(ctx) {
  return D.npcs.map(n => {
    const name = fld(ctx, 'line', () => n.name, v => { n.name = v; });
    const desc = fld(ctx, 'prose', () => n.desc, v => { n.desc = v; });
    const dm = fld(ctx, 'prose', () => n.dmNote, v => { n.dmNote = v; });
    return '<section class="hbp-npc"><h3 class="hbp-h3">' + name + '</h3>' +
      '<div class="hbp-meta2">' + esc(CAT[n.category] || '其他') + ' · 立场：' + esc(n.disposition || '中立') + '</div>' +
      sec('外观与描述', desc) + sec('技能／道具', listHtml(ctx, n.skills)) +
      sec('文本属性', pairRows(ctx, n.textAttrs)) + sec('预设对话', pairRows(ctx, n.dialogues)) +
      kpBox(ctx, 'DM 备注', dm) + '</section>';
  }).join('');
}

const NUM = ['一', '二', '三', '四', '五', '六', '七', '八'];

function buildDoc(edit, kp) {
  const ctx = { edit, kp, B: [] };
  const title = fld(ctx, 'line', () => D.title, v => {
    D.title = v;
    const input = byId('modTitle');
    if (input && document.activeElement !== input) input.value = v;
  });

  const chapters = [['模组事项', () => chModule(ctx)]];
  if (D.rooms.length) chapters.push(['地图与场景', () => chRooms(ctx)]);
  chapters.push(['对象库 · 玩家角色', () => chPlayers(ctx)]);
  if (D.npcs.length) chapters.push(['对象库 · NPC／怪物', () => chNpcs(ctx)]);

  const bodies = chapters.map(([label, build], i) =>
    '<section class="hbp-ch"><h2 class="hbp-part">' + NUM[i] + '　' + esc(label) + '</h2>' + build() + '</section>');

  const html =
    '<section class="hbp-cover"><h1>' + (title || '未命名模组') + '</h1>' +
    '<div class="hbp-sub">KP 模组文件</div>' +
    '<div class="hbp-meta">玩家 ' + D.players.length + ' 人 · 场景 ' + D.rooms.length +
    ' 处 · NPC／怪物 ' + D.npcs.length + ' 个<br>整理日期：' +
    esc(new Date().toLocaleDateString('zh-CN')) + '</div></section>' +
    '<section class="hbp-toc"><h2 class="hbp-part">目　录</h2><ul>' +
    chapters.map(([label], i) => '<li>' + NUM[i] + '　' + esc(label) + '</li>').join('') +
    '</ul></section>' + bodies.join('');
  return { html, B: ctx.B };
}

// ── 渲染与保存 ────────────────────────────────────────────

const isActive = () => byId(TAB_ID)?.classList.contains('on');
const editingNow = () => {
  const a = document.activeElement;
  return !!a && !!byId('hbpDoc')?.contains(a) && !!a.closest?.('.hbp-f');
};

function updateBanner() {
  const el = byId('hbpBanner');
  if (!el) return;
  el.textContent = uiState.edit
    ? '✏️ 编辑模式：点击文字即可修改，改动实时写回模组数据。行首 * 为 KP 提示红框；行首 # / ## / ### 为小标题。增删条目、事件、房间请在对应页面操作。'
    : '👁️ 带团模式：本页只读。切换到编辑模式后才能修改文字。';
}

function render() {
  const doc = byId('hbpDoc');
  const scroller = byId('hbpScroll');
  if (!doc || !scroller) return;
  const top = scroller.scrollTop;
  const built = buildDoc(uiState.edit, true);
  bindings = built.B;
  doc.className = 'hbp-paper hbp-' + paper + (uiState.edit ? ' hbp-edit' : '');
  doc.innerHTML = built.html;
  scroller.scrollTop = top;
  dirty = false;
  updateBanner();
}

function flushNow() {
  suppress = true;
  try { lazy.flush(); } finally { suppress = false; }
}

// ── 导出 ──────────────────────────────────────────────────

function exportCss() {
  const [w, h] = paper === 'a4' ? [210, 297] : [176, 250];
  return '@page{size:' + w + 'mm ' + h + 'mm;margin:16mm 16mm 18mm 22mm;' +
    '@bottom-center{content:counter(page);font:9pt sans-serif;color:#777}}' +
    'body{margin:0;background:#fff}' +
    '.hbp-paper{width:auto!important;padding:0!important;box-shadow:none!important;margin:0!important}' +
    '.hbp-ch{margin-top:0!important}';
}

function standaloneHtml() {
  const kp = byId('hbpKP')?.checked !== false;
  const { html } = buildDoc(false, kp);
  const title = text(D.title || '手册');
  return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>' +
    esc(title) + ' · KP 模组文件</title><style>' + DOC_CSS + exportCss() +
    '</style></head><body><div class="hbp-paper hbp-' + paper + '">' + html + '</div></body></html>';
}

function printDoc() {
  flushNow();
  const popup = window.open('', '_blank');
  if (!popup) return toast('打印窗口被拦截，请允许本站弹出窗口后重试');
  popup.document.open();
  popup.document.write(standaloneHtml());
  popup.document.close();
  setTimeout(() => { try { popup.focus(); popup.print(); } catch (e) { /* 用户可手动 Ctrl+P */ } }, 700);
}

function downloadDoc() {
  flushNow();
  const name = text(D.title || '手册').replace(/[\\/:*?"<>|]/g, '_');
  const url = URL.createObjectURL(new Blob([standaloneHtml()], { type: 'text/html;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name + '_KP模组文件.html';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  toast('📄 已发起下载');
}

// ── 挂载 ──────────────────────────────────────────────────

function mount() {
  if (mounted) return;
  const tabBar = byId('tabBar');
  if (!tabBar) return;
  mounted = true;

  const style = document.createElement('style');
  style.id = 'hbpStyle';
  style.textContent = CHROME_CSS + DOC_CSS;
  document.head.append(style);

  const tab = document.createElement('button');
  tab.id = TAB_ID;
  tab.type = 'button';
  tab.className = 'tab-btn';
  tab.textContent = '📖 手册';
  tab.addEventListener('click', () => window.switchTab?.('handbook'));
  const replayTab = byId('tabReplay');
  if (replayTab) replayTab.before(tab); else tabBar.append(tab);

  const page = document.createElement('div');
  page.id = PAGE_ID;
  page.className = 'tab-page';
  page.style.display = 'none';
  page.innerHTML =
    '<div class="hbp-bar">' +
    '<b style="color:var(--accent)">📖 KP 模组文件</b>' +
    '<label>纸张 <select id="hbpPaper"><option value="b5">B5 176×250</option><option value="a4">A4 210×297</option></select></label>' +
    '<label><input type="checkbox" id="hbpKP" checked>导出包含 KP 内容</label>' +
    '<div class="spacer"></div>' +
    '<button type="button" data-hbp-act="refresh">🔄 刷新</button>' +
    '<button type="button" data-hbp-act="legacy" title="含静态地图与关系图谱的原导出窗口">🗺 完整导出（含地图／关系图）</button>' +
    '<button type="button" data-hbp-act="print">🖨 打印/PDF</button>' +
    '<button type="button" class="primary" data-hbp-act="download">⬇ 下载 HTML</button>' +
    '</div><div id="hbpBanner" class="hbp-banner"></div>' +
    '<div id="hbpScroll" class="hbp-scroll"><div id="hbpDoc" class="hbp-paper hbp-b5"></div></div>';
  const replayPage = byId('pageReplay');
  if (replayPage) replayPage.after(page); else document.body.append(page);

  // 手册入口已迁出工作台。
  document.querySelector('#wbToolbar button[onclick*="openHandbook"]')?.remove();

  try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) { /* 忽略 */ }

  page.addEventListener('click', event => {
    const button = event.target.closest?.('[data-hbp-act]');
    if (!button) return;
    const act = button.dataset.hbpAct;
    if (act === 'refresh') { flushNow(); render(); }
    else if (act === 'print') printDoc();
    else if (act === 'download') downloadDoc();
    else if (act === 'legacy') window.openHandbook?.();
  });
  byId('hbpPaper').addEventListener('change', event => {
    paper = event.target.value === 'a4' ? 'a4' : 'b5';
    byId('hbpDoc').className = 'hbp-paper hbp-' + paper + (uiState.edit ? ' hbp-edit' : '');
  });

  const doc = byId('hbpDoc');

  // 文档 → 系统
  doc.addEventListener('input', event => {
    const el = event.target.closest?.('.hbp-f');
    if (!el || !uiState.edit) return;
    const binding = bindings[Number(el.dataset.b)];
    if (!binding) return;
    const value = el.dataset.k === 'line'
      ? el.textContent.replace(/\u00a0/g, ' ').replace(/\s*\n\s*/g, ' ')
      : readProse(el);
    binding.set(value);
    lazy();
  });

  doc.addEventListener('paste', event => {
    const el = event.target.closest?.('.hbp-f');
    if (!el) return;
    event.preventDefault();
    let t = (event.clipboardData || window.clipboardData)?.getData('text/plain') || '';
    if (el.dataset.k === 'line') t = t.replace(/\s*\r?\n\s*/g, ' ');
    document.execCommand('insertText', false, t);
  });

  doc.addEventListener('keydown', event => {
    const el = event.target.closest?.('.hbp-f');
    if (!el) return;
    if (event.key === 'Enter' && el.dataset.k === 'line') {
      event.preventDefault();
      el.blur();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && ['b', 'i', 'u'].includes(event.key.toLowerCase())) {
      event.preventDefault();
    }
  });

  doc.addEventListener('drop', event => {
    if (event.target.closest?.('.hbp-f')) event.preventDefault();
  });

  // 离开字段后：立即保存并以规范格式重绘
  doc.addEventListener('focusout', event => {
    if (!event.target.closest?.('.hbp-f')) return;
    setTimeout(() => {
      if (editingNow()) return;
      flushNow();
      if (isActive()) render();
    }, 0);
  });

  updateBanner();
}

// 系统 → 文档
window.addEventListener('trpg-ui-update', () => {
  if (suppress) return;
  dirty = true;
  if (!isActive() || editingNow()) return;
  render();
});

window.addEventListener('trpg-data-loaded', () => {
  lazy.cancel();
  dirty = true;
  if (isActive()) render();
});

window.addEventListener('trpg-mode-changed', () => {
  dirty = true;
  if (isActive()) render();
  updateBanner();
});

window.addEventListener('trpg-tab-changed', event => {
  if (event.detail?.tab === 'handbook') {
    if (dirty) render();
  } else {
    flushNow();
  }
});

window.addEventListener('pagehide', flushNow);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushNow();
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mount, { once: true });
} else {
  mount();
}

export const renderHandbookPage = render;
Object.assign(window, { renderHandbookPage: render });
'''

IMPORT_LINE = "import './handbookPage.js';   // 手册页（HOUSE_DM_HANDBOOK_PAGE_V1）"


def main():
    root = Path(__file__).resolve().parent
    app = root / "js" / "app.js"
    core = root / "js" / "core.js"
    for p in (app, core, root / "js" / "data.js", root / "index.html"):
        if not p.is_file():
            raise RuntimeError(f"找不到 {p.relative_to(root)}，请把脚本放在项目根目录后运行。")

    html = (root / "index.html").read_text("utf-8")
    for needed in ('id="tabBar"', 'id="pageReplay"', 'id="wbToolbar"'):
        if needed not in html:
            raise RuntimeError(f"index.html 缺少 {needed}，版本不匹配，未修改任何文件。")

    core_raw = core.read_bytes()
    core_src = core_raw.decode("utf-8")
    core_nl = "\r\n" if "\r\n" in core_src else "\n"
    app_raw = app.read_bytes()
    app_src = app_raw.decode("utf-8")
    app_nl = "\r\n" if "\r\n" in app_src else "\n"

    js_path = root / "js" / "handbookPage.js"
    js_old = js_path.read_bytes() if js_path.exists() else None
    if js_old is not None and MARK.encode() not in js_old:
        raise RuntimeError("js/handbookPage.js 已存在但不是本脚本生成的，已停止，未修改任何文件。")

    # ── core.js ──
    new_core = core_src
    core_done = "pageHandbook" in core_src
    if not core_done:
        pattern = re.compile(r"replay:\s*\[\s*'pageReplay'\s*,\s*'tabReplay'\s*\]")
        found = pattern.findall(core_src)
        if len(found) != 1:
            raise RuntimeError(
                f"core.js 中 replay 页面项匹配 {len(found)} 处，预期 1 处。"
                "未修改任何文件，请把 core.js 的 switchTab 函数贴给我。")
        replacement = ("replay: ['pageReplay', 'tabReplay']," + core_nl +
                       "    // " + MARK + core_nl +
                       "    handbook: ['pageHandbook', 'tabHandbook']")
        new_core = pattern.sub(lambda m: replacement, core_src, count=1)
        if new_core.count("pageHandbook") != 1:
            raise RuntimeError("core.js 修改核验失败，未修改任何文件。")

    # ── app.js ──
    new_app = app_src
    app_done = "handbookPage.js" in app_src
    if not app_done:
        pattern = re.compile(r"^([ \t]*import\s+['\"]\./moduleDrag\.js['\"]\s*;[^\r\n]*)$", re.M)
        matches = list(pattern.finditer(app_src))
        if len(matches) != 1:
            raise RuntimeError(
                f"app.js 中 moduleDrag 的 import 行匹配 {len(matches)} 处，预期 1 处。未修改任何文件。")
        end = matches[0].end()
        new_app = app_src[:end] + app_nl + IMPORT_LINE + app_src[end:]
        if new_app.count("handbookPage.js") != 1:
            raise RuntimeError("app.js 修改核验失败，未修改任何文件。")

    js_bytes = JS_SOURCE.replace("\r\n", "\n").encode("utf-8")
    # 去掉嵌入时引入的统一缩进
    lines = JS_SOURCE.split("\n")
    indent = min((len(l) - len(l.lstrip(" ")) for l in lines if l.strip()), default=0)
    if indent:
        js_bytes = "\n".join(l[indent:] if l.strip() else l for l in lines).encode("utf-8")
    if MARK.encode() not in js_bytes:
        raise RuntimeError("内置脚本异常，未修改任何文件。")

    # ── 备份 ──
    backup = (root.parent / f"{root.name}-handbook-page-backups"
              / datetime.now().strftime("%Y%m%d-%H%M%S-%f"))
    (backup / "js").mkdir(parents=True, exist_ok=False)
    (backup / "js" / "core.js").write_bytes(core_raw)
    (backup / "js" / "app.js").write_bytes(app_raw)
    if js_old is not None:
        (backup / "js" / "handbookPage.js").write_bytes(js_old)
    if ((backup / "js" / "core.js").read_bytes() != core_raw or
            (backup / "js" / "app.js").read_bytes() != app_raw):
        raise RuntimeError("备份核验失败，未修改任何文件。")

    # ── 写入 ──
    try:
        js_path.write_bytes(js_bytes)
        if not core_done:
            core.write_bytes(new_core.encode("utf-8"))
        if not app_done:
            app.write_bytes(new_app.encode("utf-8"))
        if (js_path.read_bytes() != js_bytes
                or core.read_bytes() != (new_core.encode("utf-8") if not core_done else core_raw)
                or app.read_bytes() != (new_app.encode("utf-8") if not app_done else app_raw)):
            raise RuntimeError("写入核验失败")
    except Exception as error:
        try:
            core.write_bytes(core_raw)
            app.write_bytes(app_raw)
            if js_old is None:
                js_path.unlink(missing_ok=True)
            else:
                js_path.write_bytes(js_old)
        except Exception as restore_error:
            raise RuntimeError(f"写入失败且恢复不完整：{restore_error}\n备份：{backup}") from error
        raise RuntimeError(f"写入失败，已回滚。\n备份：{backup}") from error

    print("\n完成：「📖 手册」页已安装。")
    print("  js/handbookPage.js  已写入")
    print(f"  js/core.js          {'已是最新' if core_done else '页面表已增加 handbook'}")
    print(f"  js/app.js           {'已是最新' if app_done else '已增加 1 行 import'}")
    print(f"\n备份位置：{backup}")
    print("\n下一步：浏览器 Ctrl+F5，顶部会出现「📖 手册」页签。")
    print("提醒：写入已核验，但可编辑文档的实际效果需要你在浏览器里验收。")
    print("      建议先导出一次存档再试编辑。")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"\n[停止] {error}", file=sys.stderr)
        sys.exit(1)