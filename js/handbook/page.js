// HOUSE_DM_HANDBOOK_PAGE_V1
// 独立「手册」页：可编辑的 DM 模组文件，文档与存档双向联动。
import { D, esc, pname, pcolor, characterName, MOD_SECTIONS, SIDES, DOOR_T, doorSym, hbOrderedRooms } from '../base/data.js';
import { listOf, setList, ENT_MARK } from '../base/entries.js';
import { uiState, toast, flattenEvents, createLazySave, moduleFileBase } from '../core.js';
import { getCurrentSkin, normalizeSkinKey } from '../ui/theme.js';
import { TYPE_PROFILES, ensureProfileFonts, profileFontLinksHtml } from '../ui/fonts.js';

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
.hbp-author{font-size:12pt;letter-spacing:2pt;color:#444;margin:4mm 0 0}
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
.hbp-svgwrap{margin:2mm 0 4mm;break-inside:avoid-page;page-break-inside:avoid}
.hbp-svgwrap svg{display:block;width:100%;height:auto;max-height:165mm}
.hbp-legend{margin:2mm 0 5mm;color:#555;font-size:8pt;line-height:1.5}

.hbp-note,.hbp-dm{border:.75pt dashed #b03030;background:#fff;color:#a02424;font-style:italic;
  padding:2.5mm 3.5mm;margin:3mm 0;border-radius:.8mm;break-inside:avoid-page;page-break-inside:avoid}
.hbp-note::before,.hbp-dm-lab{content:"DM 提示";display:block;margin-bottom:1mm;
  font:bold 8pt "Noto Sans SC","Microsoft YaHei",sans-serif;font-style:normal;letter-spacing:1pt;color:#b03030}
.hbp-dm-lab{content:none}
.hbp-note p,.hbp-dm .hbp-prose p{text-indent:0;text-align:left;margin:0 0 1mm}
.hbp-dm .hbp-line{font-style:italic}
.hbp-entry{padding:1.5mm 0;border-bottom:.5pt dashed #e0a0a0}
.hbp-entry:last-child{border-bottom:none}
.hbp-row{display:flex;gap:2mm;align-items:baseline}
.hbp-row>.hbp-prose,.hbp-row>.hbp-line{flex:1;min-width:0}
.hbp-tag{flex:none;font:bold 8.5pt sans-serif;font-style:normal;color:#fff;padding:0 1.8mm;border-radius:2mm}
.hbp-c{background:#b03030}.hbp-r{background:#2f7d5b}
.hbp-actt{font-weight:700;margin:1mm 0}

/* HOUSE_DM_HB_NPC_IMAGE_V1 */
.hbp-npcimg{margin:2mm 0 3mm;text-align:center;break-inside:avoid-page;page-break-inside:avoid}
.hbp-npcimg img{display:inline-block;max-width:100%;max-height:70mm;border:.5pt solid #bbb;border-radius:1mm}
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

// HOUSE_DM_HB_HIERARCHY_V1
// 层级缩进：条目组 > 事件 > 子事件逐级内缩，并用左侧细线引导；房间内的实体、物资同样内缩。
const HIER_CSS = `
.hbp-paper .hbp-day>.hbp-h3{margin-left:0}
.hbp-paper .hbp-ev{position:relative;margin-left:3mm;padding-left:3mm;border-left:.75pt solid var(--rule,#cfcfcf)}
.hbp-paper .hbp-ev.hbp-d0{margin-left:3mm}
.hbp-paper .hbp-ev.hbp-d1{margin-left:9mm;border-left-width:.75pt}
.hbp-paper .hbp-ev.hbp-d2{margin-left:15mm}
.hbp-paper .hbp-ev.hbp-d3{margin-left:21mm}
.hbp-paper .hbp-ev.hbp-d1 .hbp-h4,
.hbp-paper .hbp-ev.hbp-d2 .hbp-h4,
.hbp-paper .hbp-ev.hbp-d3 .hbp-h4{font-size:10.5pt}
.hbp-paper .hbp-ev.hbp-d2 .hbp-h4,
.hbp-paper .hbp-ev.hbp-d3 .hbp-h4{font-size:10pt}
.hbp-paper .hbp-ev>.hbp-prose,
.hbp-paper .hbp-ev>.hbp-timeline,
.hbp-paper .hbp-ev>.hbp-dm{margin-left:2.5mm}
.hbp-paper .hbp-room>.hbp-lab{margin-left:0}
.hbp-paper .hbp-room .hbp-prose,
.hbp-paper .hbp-room>.hbp-dm,
.hbp-paper .hbp-room>.hbp-doors{margin-left:3mm}
.hbp-paper .hbp-entity,
.hbp-paper .hbp-item{margin-left:3mm;padding-left:3mm;border-left:.75pt solid var(--rule,#cfcfcf)}
.hbp-paper .hbp-entity .hbp-prose,
.hbp-paper .hbp-entity .hbp-dm,
.hbp-paper .hbp-item .hbp-prose,
.hbp-paper .hbp-item .hbp-dm{margin-left:2.5mm}
.hbp-paper .hbp-act{margin-left:2.5mm}
.hbp-paper .hbp-player .hbp-prose,
.hbp-paper .hbp-npc .hbp-prose,
.hbp-paper .hbp-player .hbp-list,
.hbp-paper .hbp-npc .hbp-list,
.hbp-paper .hbp-player .hbp-kv,
.hbp-paper .hbp-npc .hbp-kv{margin-left:3mm}
.hbp-paper .hbp-player>.hbp-dm,
.hbp-paper .hbp-npc>.hbp-dm{margin-left:3mm}
/* HOUSE_DM_HB_NESTED_NOTE_V1 — DM 框内的 * 提示不再套第二层框 */
.hbp-paper[data-hbp-theme] .hbp-dm .hbp-note{
  border:0;border-left:0;background:transparent;border-radius:0;
  padding:0;margin:0 0 1mm;box-shadow:none}
.hbp-paper[data-hbp-theme] .hbp-dm .hbp-note::before{display:none}
.hbp-paper[data-hbp-theme] .hbp-dm .hbp-note p{
  margin:0 0 1mm;text-indent:0}
`;

const CHROME_CSS = `
#pageHandbook{min-width:0;min-height:0}
.hbp-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 16px;flex:none;
  background:var(--panel);border-bottom:1px solid var(--line)}
.hbp-bar label{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--mute)}
.hbp-banner{flex:none;padding:6px 16px;font-size:12px;color:var(--mute);background:var(--card);
  border-bottom:1px solid var(--line)}
.hbp-scroll{flex:1;min-height:0;overflow:auto;padding:24px;background:var(--bg)}
.hbp-body{flex:1;min-height:0;display:flex;overflow:hidden}
.hbp-body .hbp-scroll{flex:1;min-width:0}
.hbp-nav{width:230px;flex:none;display:flex;flex-direction:column;min-height:0;
  background:var(--panel);border-right:1px solid var(--line)}
.hbp-body.nav-off .hbp-nav{display:none}
.hbp-nav-head{flex:none;display:flex;flex-direction:column;gap:8px;padding:12px;
  border-bottom:1px solid var(--line)}
.hbp-nav-head b{font-size:13px;color:var(--accent)}
.hbp-nav-head input{width:100%}
.hbp-nav-list{flex:1;min-height:0;overflow-y:auto;padding:8px;display:flex;
  flex-direction:column;gap:2px;scrollbar-width:thin}
.hbp-nav-item{display:block;width:100%;text-align:left;justify-content:flex-start;
  white-space:normal;overflow-wrap:anywhere;line-height:1.45;font-size:12px;
  padding:5px 8px;border:none;border-left:2px solid transparent;border-radius:4px;
  background:transparent;color:var(--mute);box-shadow:none}
.hbp-nav-item:hover{background:var(--card-hover);color:var(--text);transform:none}
.hbp-nav-item.lv0{font-weight:700;color:var(--text);margin-top:6px}
.hbp-nav-item.lv1{padding-left:18px}
.hbp-nav-item.lv2{padding-left:30px;font-size:11.5px}
.hbp-nav-item.on{border-left-color:var(--accent);background:rgba(var(--accent-rgb),.12);
  color:var(--accent)}
.hbp-nav-item[hidden]{display:none}
.hbp-nav-empty{padding:12px;font-size:12px;color:var(--mute)}
`;

// ── 正文标记 ↔ 文本 ───────────────────────────────────────

function proseHtml(value, markup, dm) {
  const out = [];
  let note = [];
  const flush = () => {
    if (note.length && dm) out.push('<div class="hbp-note">' + note.join('') + '</div>');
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
  const inner = kind === 'line' ? esc(val) : proseHtml(val, kind === 'prose', ctx.dm);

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

function dmBox(ctx, label, inner) {
  if (!inner) return '';
  if (!ctx.edit && !ctx.dm) return '';
  return '<div class="hbp-dm"><div class="hbp-dm-lab" style="content:none;display:block;margin-bottom:1mm;' +
    'font:bold 8pt sans-serif;font-style:normal;letter-spacing:1pt;color:#b03030">' +
    esc(label) + '</div>' + inner + '</div>';
}

function listHtml(ctx, arr) {
  const items = (arr || []).map((_, k) =>
    fld(ctx, 'ml', () => arr[k], v => { arr[k] = v; })).filter(Boolean);
  return items.length
    ? '<ul class="hbp-list">' + items.map(x => '<li>' + x + '</li>').join('') + '</ul>' : '';
}

// HOUSE_DM_HB_TAGS_V1
// 每一条「当」「则」各占一行，各带自己的抬头标签；编辑时逐条写回存档。
function entryRows(ctx, n) {
  const rows = kind => listOf(n, kind).map((_, i) => {
    const f = fld(ctx, 'ml',
      () => listOf(n, kind)[i] ?? '',
      v => {
        const list = listOf(n, kind);
        list[i] = v;
        setList(n, kind, list);
      });
    if (!f) return '';
    const cond = kind === 'cond';
    return '<div class="hbp-row"><b class="hbp-tag hbp-' + (cond ? 'c' : 'r') + '">' +
      (cond ? ENT_MARK.cond : ENT_MARK.result) + '</b>' + f + '</div>';
  }).join('');

  const html = rows('cond') + rows('result');
  return html ? '<div class="hbp-entry">' + html + '</div>' : '';
}

// ── 章节 ──────────────────────────────────────────────────

function chModule(ctx) {
  const label = k => MOD_SECTIONS.find(([key]) => key === k)?.[1] || k;
  const order = ['intro', 'truth', 'rules', 'endings']
    .filter(k => ctx.edit || ctx.dm || !['truth', 'endings'].includes(k))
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
          detail + dmBox(ctx, '当／则 条目', entries) + '</article>';
      }).join('');
      const dayTitle = fld(ctx, 'line', () => day.title, v => { day.title = v; },
        { tag: 'h3', cls: 'hbp-h3' });
      return '<div class="hbp-day">' + dayTitle + events + '</div>';
    }).join('');

    return '<section class="hbp-board"><h2 class="hbp-board-t">' + esc(name) + '</h2>' + (key === 'endings' ? hbpFlows(days) : '') + body + '</section>';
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
  return '<div class="hbp-entity"><h4 class="hbp-h4">' + /* HOUSE_DM_ENTITY_NO_PREFIX_V1 */
    name + '</h4>' + desc + dmBox(ctx, '触发行为', acts) + dmBox(ctx, '实体互动相关DM备注', note) + '</div>';
}

function itemHtml(ctx, it) {
  const name = fld(ctx, 'line', () => it.name, v => { it.name = v; });
  const desc = fld(ctx, 'prose', () => it.desc, v => { it.desc = v; });
  const cond = fld(ctx, 'ml', () => it.cond, v => { it.cond = v; });
  return '<div class="hbp-item"><h4 class="hbp-h4"><span class="hbp-kind">' +
    (it.type === 'clue' ? '线索' : '道具') + '</span>' + name + '</h4>' +
    desc + dmBox(ctx, '获取条件／DM 提示', cond) + '</div>';
}

function chRooms(ctx) {
  const rooms = hbpOrderedRooms();
  return rooms.map((r, i) => {
    const name = fld(ctx, 'line', () => r.name, v => { r.name = v; });
    const desc = fld(ctx, 'prose', () => r.desc, v => { r.desc = v; });
    const ents = (r.entities || []).map(e => entityHtml(ctx, e)).join('');
    const dm = fld(ctx, 'prose', () => r.dm, v => { r.dm = v; });
    const pool = fld(ctx, 'prose', () => r.poolNote, v => { r.poolNote = v; });
    const items = (r.items || []).map(it => itemHtml(ctx, it)).join('');

    return '<section class="hbp-room">' +
      '<h3 class="hbp-h3"><span class="hbp-no">' + (i + 1) + '</span>' + name + '</h3>' +
      '<div class="hbp-meta2">坐标 (' + esc(r.x) + ',' + esc(r.y) + ')</div>' +
      sec('场景描述（可念给玩家）', desc) +
      sec('固定实体／遭遇', ents) +
      dmBox(ctx, 'DM 专属内容', dm) +
      dmBox(ctx, '物资判定／备注', pool) +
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
      sec('角色目的', listHtml(ctx, bg.goals)) + sec('数值属性', playerAttrLine(bg)) + dmBox(ctx, 'DM 备注', dm) + '</section>';
  }).join('');
}

function pairRows(ctx, list) {
  return (list || []).map(p => {
    const l = fld(ctx, 'line', () => p.label, v => { p.label = v; });
    const v = fld(ctx, 'ml', () => p.val, x => { p.val = x; });
    return (l || v) ? '<div class="hbp-kv"><b>' + (l || '') + '</b>' + (l && v ? '：' : '') + (v || '') + '</div>' : '';
  }).join('');
}

function npcAttrLine(n) {
  const list = (n.attrs || []).filter(a => a.show !== false || true);
  return list.length ? '<div class="hbp-kv">' + list.map(a =>
    '<b>' + esc(a.name) + '</b> ' + esc(a.val)).join('　') + '</div>' : '';
}

function playerAttrLine(bg) {
  const g = (D.cardCfg?.attrs || []).map(a =>
    '<b>' + esc(a.name) + '</b> ' + esc(bg.card?.vals?.[a.id] ?? 0));
  const p = (bg.presetAttrs || []).map(a =>
    '<b>' + esc(a.name) + '</b> ' + esc(a.val ?? 0));
  const all = [...g, ...p];
  return all.length ? '<div class="hbp-kv">' + all.join('　') + '</div>' : '';
}

// HOUSE_DM_HB_NPC_IMAGE_V1
const HB_IMG_RE = /^data:image\/(?:png|jpe?g|webp|gif);base64,/i;
function npcImageHtml(n) {
  const src = text(n.image);
  if (!HB_IMG_RE.test(src)) return '';
  return '<div class="hbp-npcimg"><img src="' + esc(src) + '" alt="' + esc(n.name || 'NPC') + '"></div>';
}

function chNpcs(ctx) {
  return D.npcs.map(n => {
    const name = fld(ctx, 'line', () => n.name, v => { n.name = v; });
    const desc = fld(ctx, 'prose', () => n.desc, v => { n.desc = v; });
    const dm = fld(ctx, 'prose', () => n.dmNote, v => { n.dmNote = v; });
    return '<section class="hbp-npc"><h3 class="hbp-h3">' + name + '</h3>' +
      '<div class="hbp-meta2">' + esc(CAT[n.category] || '其他') + ' · 立场：' + esc(n.disposition || '中立') + '</div>' + npcAttrLine(n) + npcImageHtml(n) +
      sec('外观与描述', desc) + sec('技能／道具', listHtml(ctx, n.skills)) +
      sec('文本属性', pairRows(ctx, n.textAttrs)) + sec('预设对话', pairRows(ctx, n.dialogues)) +
      dmBox(ctx, 'DM 备注', dm) + '</section>';
  }).join('');
}

// HOUSE_DM_HANDBOOK_FIGURES_V2
// 手册中的静态图（内联 SVG）：地图、关系图、结局路线图。只读存档，不修改数据。
const HBP_FONT = "'Noto Sans SC','Microsoft YaHei','PingFang SC',sans-serif";

const hbpColor = (v, f) =>
  /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(text(v)) ? text(v) : f;

function hbpInk(color) {
  let h = hbpColor(color, '#888888').slice(1);
  if (h.length === 3) h = [...h].map(c => c + c).join('');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#1d1d1d' : '#ffffff';
}

function hbpWrap(value, perLine, maxLines) {
  const chars = [...text(value).replace(/\s+/g, ' ').trim()];
  const lines = [];
  for (let i = 0; i < chars.length && lines.length < maxLines; i += perLine) {
    lines.push(chars.slice(i, i + perLine).join(''));
  }
  if (chars.length > perLine * maxLines && lines.length) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = last.slice(0, -1) + '…';
  }
  return lines;
}

// ── 地图 ──
function chMap() {
  const rooms = hbpOrderedRooms();
  if (!rooms.length) return '';
  if (rooms.some(r => !Number.isSafeInteger(Number(r.x)) || !Number.isSafeInteger(Number(r.y)))) {
    return '<p>地图坐标含无效数值，无法生成静态地图；房间正文仍保留。</p>';
  }
  const xs = rooms.map(r => Number(r.x));
  const ys = rooms.map(r => Number(r.y));
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const cw = 150, ch = 108, gap = 16, pad = 18;
  const W = (maxX - minX + 1) * (cw + gap) - gap + pad * 2;
  const H = (maxY - minY + 1) * (ch + gap) - gap + pad * 2;

  const body = rooms.map((room, index) => {
    const x = pad + (Number(room.x) - minX) * (cw + gap);
    const y = pad + (Number(room.y) - minY) * (ch + gap);
    const lines = hbpWrap(room.name || '未命名', 9, 3);
    const size = lines.length > 2 ? 11 : 12;
    const lh = size * 1.35;
    const top = y + 60 - (lines.length - 1) * lh / 2;

    const doorSvg = SIDES.filter(([side]) => room.doors?.[side]).map(([side]) => {
      const type = Object.prototype.hasOwnProperty.call(DOOR_T, room.doors[side].t)
        ? room.doors[side].t : 'door';
      const at = {
        N: [x + cw / 2, y], S: [x + cw / 2, y + ch],
        E: [x + cw, y + ch / 2], W: [x, y + ch / 2]
      }[side];
      const dark = type === 'lock';
      return '<rect x="' + (at[0] - 9) + '" y="' + (at[1] - 9) + '" width="18" height="18"' +
        ' fill="' + (dark ? '#333' : '#fff') + '" stroke="#333"' +
        (type === 'open' ? ' stroke-dasharray="3 2"' : '') + '/>' +
        '<text x="' + at[0] + '" y="' + (at[1] + 4) + '" text-anchor="middle" font-size="11"' +
        ' fill="' + (dark ? '#fff' : '#222') + '">' + esc(doorSym(type, side)) + '</text>';
    }).join('');

    return '<g><rect x="' + x + '" y="' + y + '" width="' + cw + '" height="' + ch +
      '" rx="4" fill="#fafafa" stroke="#444" stroke-width="1.5"/>' +
      '<text x="' + (x + 12) + '" y="' + (y + 22) + '" font-size="12" font-weight="bold" fill="#555">' +
      (index + 1) + '</text>' +
      '<text text-anchor="middle" font-size="' + size + '" fill="#222">' +
      lines.map((line, i) => '<tspan x="' + (x + cw / 2) + '" y="' + (top + i * lh) + '">' +
        esc(line) + '</tspan>').join('') + '</text>' + doorSvg + '</g>';
  }).join('');

  return '<div class="hbp-svgwrap"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H +
    '" width="100%" role="img" aria-label="房间平面图" style="font-family:' + HBP_FONT + '">' +
    body + '</svg></div>' +
    '<p class="hbp-legend">上北下南，左西右东；编号对应下方场景。门＝双向门；通＝敞开通道；' +
    '锁＝锁住的门；箭头＝单向通行。未标记的边为墙。</p>';
}

// ── 关系图 ──
const HBP_REL = {
  normal: { label: '普通', color: '#777777', dash: false },
  ally: { label: '盟友', color: '#2f9e7a', dash: false },
  hostile: { label: '敌对', color: '#d04a48', dash: false },
  family: { label: '亲属', color: '#c98a1f', dash: false },
  secret: { label: '秘密', color: '#8e5db3', dash: true }
};

function hbpEdgeEnd(c, o, hw, hh) {
  const dx = o.x - c.x, dy = o.y - c.y;
  if (!dx && !dy) return { x: c.x, y: c.y };
  const t = Math.min(
    dx ? (hw + 3) / Math.abs(dx) : Infinity,
    dy ? (hh + 3) / Math.abs(dy) : Infinity, 1);
  return { x: c.x + dx * t, y: c.y + dy * t };
}

function chRelations(ctx) {
  const key = (type, id) => type === 'player' ? 'p_' + id : 'n_' + id;
  const hidden = D.ui?.relHidden || {};
  const nodes = [
    ...D.players.map((_, i) => ({
      id: key('player', i),
      name: characterName(i) ? characterName(i) + '(' + pname(i) + ')' : pname(i),
      color: hbpColor(pcolor(i), '#888888'), dead: !!D.bg[i]?.dead
    })),
    ...D.npcs.map(n => ({
      id: key('npc', n.id), name: text(n.name || '未知'),
      color: hbpColor(n.color, '#b27cd8'), dead: !!n.dead
    }))
  ].filter(n => !hidden[n.id]);
  if (!nodes.length) return '<p>没有可见的关系节点。</p>';

  const byKey = new Map(nodes.map(n => [n.id, n]));
  const pos = new Map();
  nodes.forEach((n, i) => {
    const s = D.ui?.relPositions?.[n.id];
    const x = Number(s?.x), y = Number(s?.y);
    const a = i * Math.PI * 2 / nodes.length;
    pos.set(n.id, Number.isFinite(x) && Number.isFinite(y)
      ? { x, y } : { x: 400 + Math.cos(a) * 260, y: 300 + Math.sin(a) * 200 });
    n.hw = Math.max(40, [...n.name].length * 13 + 24) / 2;
  });

  const exists = k => k.startsWith('p_')
    ? D.players[Number(k.slice(2))] !== undefined
    : D.npcs.some(n => 'n_' + n.id === k);
  let skipped = 0;
  const rels = [];
  for (const r of D.relations) {
    const a = key(r.fromType, r.fromId), b = key(r.toType, r.toId);
    if (!ctx.dm && r.style === 'secret') continue;
    if (a === b) continue;
    if (!byKey.has(a) || !byKey.has(b)) {
      if (!exists(a) || !exists(b)) skipped++;
      continue;
    }
    rels.push({ r, a, b, style: HBP_REL[r.style] ? r.style : 'normal' });
  }
  if (!rels.length) return '<p>没有纳入导出的关系。</p>';

  const groups = new Map();
  rels.forEach(item => {
    const k = [item.a, item.b].sort().join('|');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(item);
  });

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  nodes.forEach(n => {
    const p = pos.get(n.id);
    minX = Math.min(minX, p.x - n.hw); maxX = Math.max(maxX, p.x + n.hw);
    minY = Math.min(minY, p.y - 18); maxY = Math.max(maxY, p.y + 18);
  });

  const used = new Set(rels.map(i => i.style));
  const defs = '<defs>' + Object.entries(HBP_REL).filter(([k]) => used.has(k)).map(([k, s]) =>
    '<marker id="hbp-arr-' + k + '" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11"' +
    ' refX="10" refY="5.5" orient="auto-start-reverse"><path d="M0 0 L11 5.5 L0 11 Z" fill="' +
    s.color + '"/></marker>').join('') + '</defs>';

  let edges = '';
  for (const list of groups.values()) {
    list.forEach((item, i) => {
      const s = HBP_REL[item.style];
      const A = pos.get(item.a), B = pos.get(item.b);
      const na = byKey.get(item.a), nb = byKey.get(item.b);
      const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1;
      const sign = item.a < item.b ? 1 : -1;
      const shift = (i - (list.length - 1) / 2) * 16 * sign;
      const ox = -dy / len * shift, oy = dx / len * shift;
      const A2 = { x: A.x + ox, y: A.y + oy }, B2 = { x: B.x + ox, y: B.y + oy };
      const p1 = hbpEdgeEnd(A2, B2, na.hw, 16);
      const p2 = hbpEdgeEnd(B2, A2, nb.hw, 16);
      edges += '<line x1="' + p1.x + '" y1="' + p1.y + '" x2="' + p2.x + '" y2="' + p2.y +
        '" stroke="' + s.color + '" stroke-width="2"' +
        (s.dash ? ' stroke-dasharray="8 6"' : '') +
        ' marker-end="url(#hbp-arr-' + item.style + ')"' +
        (item.r.dir === 'both' ? ' marker-start="url(#hbp-arr-' + item.style + ')"' : '') + '/>';
      const label = text(item.r.label);
      if (label) {
        const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
        const lw = [...label].length * 12 + 16;
        minX = Math.min(minX, mx - lw / 2); maxX = Math.max(maxX, mx + lw / 2);
        edges += '<rect x="' + (mx - lw / 2) + '" y="' + (my - 10) + '" width="' + lw +
          '" height="20" rx="10" fill="#fff" stroke="' + s.color + '"/>' +
          '<text x="' + mx + '" y="' + my + '" fill="' + s.color + '" font-size="11"' +
          ' text-anchor="middle" dominant-baseline="central">' + esc(label) + '</text>';
      }
    });
  }

  const nodeSvg = nodes.map(n => {
    const p = pos.get(n.id);
    const fill = n.dead ? '#999999' : n.color;
    return '<rect x="' + (p.x - n.hw) + '" y="' + (p.y - 16) + '" width="' + n.hw * 2 +
      '" height="32" rx="16" fill="' + fill + '" stroke="#fff" stroke-width="3"/>' +
      '<text x="' + p.x + '" y="' + p.y + '" fill="' + hbpInk(fill) + '" font-size="13"' +
      ' font-weight="bold" text-anchor="middle" dominant-baseline="central">' + esc(n.name) + '</text>';
  }).join('');

  const w = Math.max(400, maxX - minX + 80), h = Math.max(300, maxY - minY + 80);
  const legend = Object.entries(HBP_REL)
    .filter(([k]) => used.has(k)).map(([, s]) => s.label + (s.dash ? '（虚线）' : '')).join(' · ');

  return '<div class="hbp-svgwrap"><svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
    (minX - 40) + ' ' + (minY - 40) + ' ' + w + ' ' + h + '" width="100%" role="img"' +
    ' aria-label="人物关系图" style="font-family:' + HBP_FONT + '">' +
    defs + edges + nodeSvg + '</svg></div>' +
    '<p class="hbp-legend">关系类型：' + esc(legend) + '。箭头表示方向；节点位置沿用“关系图谱”页保存的布局。' +
    (skipped ? '有 ' + skipped + ' 条关系引用了不存在的对象，已在图中跳过（存档未改动）。' : '') + '</p>';
}

// ── 结局路线图 ──
function hbpFlow(day) {
  const W = 176, H = 58, CG = 46, RG = 14, pad = 12;
  let row = 0;
  const all = [];

  function place(item, depth, root) {
    const node = {
      depth, root, kids: [],
      title: root ? (item.title || '未命名条目组') : (item.title || '未命名事件'),
      sub: [root ? '' : text(item.time).trim(), item.exclusive ? '⑂ 子分支择一' : '']
        .filter(Boolean).join(' · ')
    };
    all.push(node);
    const kids = (root ? item.events : item.children) || [];
    if (depth < 12 && Array.isArray(kids)) {
      kids.forEach(k => node.kids.push(place(k, depth + 1, false)));
    }
    node.y = node.kids.length
      ? (node.kids[0].y + node.kids[node.kids.length - 1].y) / 2 : row++;
    return node;
  }

  if (!Array.isArray(day.events) || !day.events.length) return '';
  place(day, 0, true);

  const maxDepth = Math.max(...all.map(n => n.depth));
  const width = (maxDepth + 1) * W + maxDepth * CG + pad * 2;
  const height = (row - 1) * (H + RG) + H + pad * 2;
  const px = n => pad + n.depth * (W + CG);
  const py = n => pad + n.y * (H + RG);

  let links = '', boxes = '';
  all.forEach(n => {
    n.kids.forEach(k => {
      const x1 = px(n) + W, y1 = py(n) + H / 2, x2 = px(k), y2 = py(k) + H / 2;
      const xm = x1 + CG / 2;
      links += '<path d="M' + x1 + ' ' + y1 + ' H' + xm + ' V' + y2 + ' H' + x2 +
        '" fill="none" stroke="#777" stroke-width="1.5"/>';
    });
    const end = !n.root && !n.kids.length;
    const fill = n.root ? '#222' : end ? '#fff' : '#f3f3f3';
    const stroke = n.root ? '#222' : end ? '#222' : '#888';
    const ink = n.root ? '#fff' : '#1d1d1d';
    const lines = hbpWrap(n.title, 12, 2);
    const sub = hbpWrap(n.sub, 15, 1)[0] || '';
    boxes += '<rect x="' + px(n) + '" y="' + py(n) + '" width="' + W + '" height="' + H +
      '" rx="8" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (end ? 2.5 : 1.5) + '"/>' +
      lines.map((line, i) => '<text x="' + (px(n) + 10) + '" y="' + (py(n) + 19 + i * 16) +
        '" font-size="13" font-weight="bold" fill="' + ink + '">' + esc(line) + '</text>').join('') +
      (sub ? '<text x="' + (px(n) + 10) + '" y="' + (py(n) + H - 8) + '" font-size="10" fill="' +
        (n.root ? '#ccc' : '#666') + '">' + esc(sub) + '</text>' : '');
  });

  return '<div class="hbp-lab">' + esc(day.title || '未命名条目组') + ' · 路线图</div>' +
    '<div class="hbp-svgwrap"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + width + ' ' + height +
    '" width="100%" role="img" aria-label="结局路线图" style="font-family:' + HBP_FONT + '">' +
    links + boxes + '</svg></div>';
}

function hbpFlows(days) {
  const charts = days.map(hbpFlow).join('');
  return charts
    ? charts + '<p class="hbp-legend">深色＝条目组；粗框＝终点（没有后续分支）；⑂＝子分支择一。下方为可编辑的路线正文。</p>'
    : '';
}

const NUM = ['一', '二', '三', '四', '五', '六', '七', '八'];

// HOUSE_DM_HB_MERGE_V1
function hbpAuthor(ctx) {
  const f = fld(ctx, 'line', () => D.author, v => {
    D.author = v.trim();
    const input = byId('modAuthor');
    if (input && document.activeElement !== input) input.value = D.author;
  });
  return f ? '<div class="hbp-author">作者：' + f + '</div>' : '';
}

function buildDoc(edit, dm) {
  const ctx = { edit, dm, B: [] };
  const title = fld(ctx, 'line', () => D.title, v => {
    D.title = v;
    const input = byId('modTitle');
    if (input && document.activeElement !== input) input.value = v;
  });

  const chapters = [['模组事项', () => chModule(ctx)]];
  if (D.rooms.length) chapters.push(['地图与场景', () => chMap() + chRooms(ctx)]);
  chapters.push(['对象库 · 玩家角色', () => chPlayers(ctx)]);
  if (D.npcs.length) chapters.push(['对象库 · NPC／怪物', () => chNpcs(ctx)]);
  if (D.relations.length) chapters.push(['对象库 · 关系图谱', () => chRelations(ctx)]);

  const bodies = chapters.map(([label, build], i) =>
    '<section class="hbp-ch"><h2 class="hbp-part">' + NUM[i] + '　' + esc(label) + '</h2>' + build() + '</section>');

  const html =
    '<section class="hbp-cover"><h1>' + (title || '未命名模组') + '</h1>' +
    hbpAuthor(ctx) + '<div class="hbp-sub">DM 模组文件</div>' +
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
    ? '✏️ 编辑模式：点击文字即可修改，改动实时写回模组数据。行首 * 为 DM 提示红框；行首 # / ## / ### 为小标题。增删条目、事件、房间请在对应页面操作。'
    : '👁️ 带团模式：本页只读。切换到编辑模式后才能修改文字。';
}

const docClass = () => 'hbp-paper hbp-' + paper + (uiState.edit ? ' hbp-edit' : '');

// HOUSE_DM_HBP_UNIFIED_THEMES_V2
// 手册风格：支持「auto（跟随界面风格）」及全部 10 套独立书稿模板，与 UI 共享 fonts.js 字体引擎。
const THEMES = {
  auto: '🔗 跟随界面风格（自动）',
  dark: '🌲 森系暗夜',
  light: '🌿 森系纸面',
  minimal: '⬜ 现代极简',
  tech: '🔷 科技未来',
  neon: '🌆 霓虹赛博',
  ancient: '🏮 东方古风',
  western: '🎩 古典欧美',
  gothic: '🦇 哥特恐怖',
  typewriter: '⌨️ 复古打字机',
  grimoire: '📜 秘法典籍'
};

const HBP_PROFILE_BY_THEME = {
  dark: 'archive',
  light: 'archive',
  minimal: 'modern',
  tech: 'tech',
  neon: 'tech',
  ancient: 'ancient',
  western: 'editorial',
  gothic: 'editorial',
  typewriter: 'typewriter',
  grimoire: 'ancient'
};

let themeMode = 'auto';
try {
  const saved = localStorage.getItem('house_dm_hbp_theme');
  if (saved && Object.hasOwn(THEMES, saved)) themeMode = saved;
} catch (e) { /* 忽略 */ }

function resolvedTheme() {
  return themeMode === 'auto'
    ? normalizeSkinKey(getCurrentSkin?.() || document.documentElement.getAttribute('data-skin') || 'dark')
    : themeMode;
}

function themeVarCss() {
  const active = resolvedTheme();
  const profileKey = HBP_PROFILE_BY_THEME[active] || 'archive';
  const p = TYPE_PROFILES[profileKey] || TYPE_PROFILES.archive;
  return `.hbp-paper[data-hbp-theme="${active}"]{--f-body:${p.body};--f-head:${p.head};--f-mono:${p.mono}}`;
}

function themeLinks() {
  const active = resolvedTheme();
  const profileKey = HBP_PROFILE_BY_THEME[active] || 'archive';
  return profileFontLinksHtml(profileKey);
}

function applyTheme() {
  const active = resolvedTheme();
  const profileKey = HBP_PROFILE_BY_THEME[active] || 'archive';
  ensureProfileFonts(profileKey);

  const doc = byId('hbpDoc');
  if (doc) doc.dataset.hbpTheme = active;

  let vars = byId('hbpThemeVars');
  if (!vars) {
    vars = document.createElement('style');
    vars.id = 'hbpThemeVars';
    document.head.append(vars);
  }
  vars.textContent = themeVarCss();
}

const THEME_CSS = `
.hbp-paper[data-hbp-theme]{
  background:var(--paper);color:var(--ink);
  font-family:var(--f-body);line-height:var(--lh);
  border:1px solid var(--frame-bd, transparent);
  box-shadow:var(--page-shadow, 0 8px 32px rgba(0,0,0,.32));
  font-kerning:normal;text-rendering:optimizeLegibility;
  transition:background-color .22s ease, color .22s ease, border-color .22s ease;
}
.hbp-paper[data-hbp-theme] :is(h1,h2,h3,h4,.hbp-part,.hbp-board-t,.hbp-h,.hbp-lab,.hbp-sub){
  font-family:var(--f-head);color:var(--ink-h);
}
.hbp-paper[data-hbp-theme] .hbp-prose p{text-align:var(--ta);text-wrap:pretty;line-break:strict}
.hbp-paper[data-hbp-theme] :is(.hbp-line,.hbp-kv b,.hbp-timeline){font-family:inherit}
.hbp-paper[data-hbp-theme] :is(.hbp-meta2,.hbp-timeline){font-family:var(--f-mono, inherit);font-size:8.5pt}
.hbp-paper[data-hbp-theme] :is(.hbp-part,.hbp-board-t,.hbp-h3,.hbp-prose .hbp-h){font-style:var(--hs)}
.hbp-paper[data-hbp-theme] .hbp-cover{
  border:var(--cover-bd);box-shadow:var(--glow);
  background:var(--cover-bg, transparent);border-radius:var(--cover-r, 0);
}
.hbp-paper[data-hbp-theme] .hbp-cover h1{letter-spacing:var(--ls);font-style:var(--hs)}
.hbp-paper[data-hbp-theme] .hbp-sub{color:var(--accent);font-weight:600}
.hbp-paper[data-hbp-theme] :is(.hbp-meta,.hbp-author,.hbp-meta2,.hbp-timeline,.hbp-legend){color:var(--ink2)}
.hbp-paper[data-hbp-theme] .hbp-part{
  letter-spacing:var(--ls);border-color:var(--accent);
  text-shadow:var(--glow);background:var(--part-bg, transparent);
}
.hbp-paper[data-hbp-theme] .hbp-board-t::after{border-bottom-color:var(--accent)}
.hbp-paper[data-hbp-theme] .hbp-h3{border-bottom-color:var(--rule)}
.hbp-paper[data-hbp-theme] .hbp-h4{border-left-color:var(--accent)}
.hbp-paper[data-hbp-theme] .hbp-d1 .hbp-h4,
.hbp-paper[data-hbp-theme] :is(.hbp-d2,.hbp-d3) .hbp-h4{border-left-color:var(--rule)}
.hbp-paper[data-hbp-theme] .hbp-lab{color:var(--accent)}
.hbp-paper[data-hbp-theme] .hbp-doors{color:var(--ink2);border-color:var(--rule)}
.hbp-paper[data-hbp-theme] :is(.hbp-entity,.hbp-item){border-bottom-color:var(--rule)}
.hbp-paper[data-hbp-theme] .hbp-no{background:var(--accent);color:var(--on-accent, var(--paper));border-radius:var(--radius)}
.hbp-paper[data-hbp-theme] .hbp-kind{border-color:var(--rule);color:var(--ink2);background:var(--tag-bg, transparent)}
.hbp-paper[data-hbp-theme] :is(.hbp-note,.hbp-dm){
  background:var(--note-bg);color:var(--note);
  border-color:var(--note-bd, var(--note));
  border-left-width:2.2pt;border-left-style:solid;
}
.hbp-paper[data-hbp-theme] .hbp-note::before{color:var(--note)}
.hbp-paper[data-hbp-theme] .hbp-dm-lab{color:var(--note)!important}
.hbp-paper[data-hbp-theme] .hbp-entry{border-bottom-color:var(--rule)}
.hbp-paper[data-hbp-theme] .hbp-c{background:var(--note);color:var(--on-note, #fff)}
.hbp-paper[data-hbp-theme] .hbp-r{background:var(--ok, #2f7d5b);color:var(--on-ok, #fff)}
.hbp-paper[data-hbp-theme].hbp-edit .hbp-f:hover{background:color-mix(in srgb, var(--accent) 10%, transparent)}
.hbp-paper[data-hbp-theme].hbp-edit .hbp-f:focus{background:var(--focus);outline-color:var(--accent)}
.hbp-paper[data-hbp-theme] .hbp-line:empty::before{color:var(--ink2)}
.hbp-paper[data-hbp-theme] .hbp-svgwrap{
  background:var(--fig-bg, transparent);padding:var(--fig-pad, 0);
  border-radius:2mm;border:var(--fig-bd, none);
}

/* 1. 森系暗夜（与 UI dark 配对：温润暗色审阅稿） */
.hbp-paper[data-hbp-theme=dark]{
  --paper:#1b221f;--ink:#d8e2d9;--ink-h:#eef5ee;--ink2:#8fa192;--accent:#8fb89c;--on-accent:#142018;
  --rule:#2f3d35;--note:#e2b97e;--note-bg:#25221c;--note-bd:#6e5a3b;--on-note:#1b1610;
  --ok:#6cb388;--on-ok:#102016;--focus:#232e29;--frame-bd:#2d3b33;
  --fig-bg:#f4f6f2;--fig-pad:3mm;--lh:1.95;--hs:normal;--ls:2.5pt;--ta:justify;
  --cover-bd:1.2pt solid #4c6655;--cover-bg:linear-gradient(180deg,rgba(143,184,156,.05),transparent);
  --glow:none;--radius:50%}

/* 2. 森系纸面（与 UI light 配对：自然鼠尾草绿书稿） */
.hbp-paper[data-hbp-theme=light]{
  --paper:#fcfdfb;--ink:#253229;--ink-h:#16221a;--ink2:#647567;--accent:#3b6854;--on-accent:#ffffff;
  --rule:#d7e2d3;--note:#8c5d28;--note-bg:#faf5eb;--note-bd:#decba8;--on-note:#ffffff;
  --ok:#2f7a52;--on-ok:#ffffff;--focus:#f1f6ee;--frame-bd:#dce5d8;
  --lh:1.95;--hs:normal;--ls:2.5pt;--ta:justify;
  --cover-bd:1.5pt solid #3b6854;--cover-bg:linear-gradient(180deg,#f5f9f3,#fcfdfb);
  --glow:none;--radius:50%}

/* 3. 现代极简（与 UI minimal 配对：瑞士网格无衬线出版物） */
.hbp-paper[data-hbp-theme=minimal]{
  --paper:#ffffff;--ink:#27272a;--ink-h:#09090b;--ink2:#71717a;--accent:#18181b;--on-accent:#ffffff;
  --rule:#e4e4e7;--note:#b91c1c;--note-bg:#fef2f2;--note-bd:#fca5a5;--on-note:#ffffff;
  --ok:#15803d;--on-ok:#ffffff;--focus:#f4f4f5;--frame-bd:#e4e4e7;
  --lh:1.9;--hs:normal;--ls:2pt;--ta:justify;
  --cover-bd:1pt solid #18181b;--glow:none;--radius:4px}

/* 4. 科技未来（与 UI tech 配对：Geist 战术简报终端） */
.hbp-paper[data-hbp-theme=tech]{
  --paper:#0d141f;--ink:#cde0f2;--ink-h:#eef8ff;--ink2:#7892ad;--accent:#00c8e8;--on-accent:#06131a;
  --rule:#1f3147;--note:#ff7b8b;--note-bg:#1c141c;--note-bd:#6e2f3d;--on-note:#1a080c;
  --ok:#2ee5a8;--on-ok:#061f16;--focus:#132030;--frame-bd:#1e324a;
  --fig-bg:#eef4fa;--fig-pad:3mm;--lh:1.88;--hs:normal;--ls:4pt;--ta:left;
  --cover-bd:1pt solid #00c8e8;--cover-bg:radial-gradient(circle at 50% 0%,rgba(0,200,232,.09),transparent 70%);
  --glow:0 0 14px rgba(0,200,232,.28);--radius:2px}

/* 5. 霓虹赛博（与 UI neon 配对：夜之城高反差数据板） */
.hbp-paper[data-hbp-theme=neon]{
  --paper:#110c1d;--ink:#eadfff;--ink-h:#ffffff;--ink2:#9c86c4;--accent:#ff3ea5;--on-accent:#ffffff;
  --rule:#332354;--note:#ffd43b;--note-bg:#211926;--note-bd:#7a6220;--on-note:#1c1504;
  --ok:#2effad;--on-ok:#072116;--focus:#1d1433;--frame-bd:#3a2761;
  --fig-bg:#f5f0ff;--fig-pad:3mm;--lh:1.88;--hs:normal;--ls:4pt;--ta:left;
  --cover-bd:1.2pt solid #ff3ea5;--cover-bg:linear-gradient(160deg,rgba(255,62,165,.10),rgba(38,230,255,.05));
  --glow:0 0 16px rgba(255,62,165,.32);--radius:2px}

/* 6. 东方古风（与 UI ancient 配对：霞鹜文楷宣纸线装卷宗） */
.hbp-paper[data-hbp-theme=ancient]{
  --paper:#f6eedb;--ink:#2b2017;--ink-h:#170f08;--ink2:#756049;--accent:#9a2b1f;--on-accent:#fbf5e8;
  --rule:#d4c09b;--note:#9a2b1f;--note-bg:#fbf4e4;--note-bd:#cfa093;--on-note:#ffffff;
  --ok:#3f7852;--on-ok:#ffffff;--focus:#fcf6e8;--frame-bd:#d6c39e;
  --lh:2.05;--hs:normal;--ls:5pt;--ta:justify;
  --cover-bd:3pt double #9a2b1f;--glow:none;--radius:2px}

/* 7. 古典欧美（与 UI western 配对：汇文明朝 + Playfair 维多利亚调查手记） */
.hbp-paper[data-hbp-theme=western]{
  --paper:#faf6ed;--ink:#26211c;--ink-h:#120f0c;--ink2:#6b6052;--accent:#7a1f2e;--on-accent:#ffffff;
  --rule:#d6c7ad;--note:#7a1f2e;--note-bg:#fdfaf2;--note-bd:#cca3aa;--on-note:#ffffff;
  --ok:#35754d;--on-ok:#ffffff;--focus:#fffcf2;--frame-bd:#dcd0ba;
  --lh:1.9;--hs:italic;--ls:2pt;--ta:justify;
  --cover-bd:3pt double #7a1f2e;--glow:none;--radius:50%}

/* 8. 哥特恐怖（与 UI gothic 配对：黑曜羊皮与猩红批注） */
.hbp-paper[data-hbp-theme=gothic]{
  --paper:#151010;--ink:#ded2c3;--ink-h:#f5eadc;--ink2:#918173;--accent:#c9323d;--on-accent:#ffffff;
  --rule:#3b2929;--note:#ef8683;--note-bg:#221516;--note-bd:#703134;--on-note:#1c090a;
  --ok:#68ab83;--on-ok:#0e1c14;--focus:#211717;--frame-bd:#3d2a2a;
  --fig-bg:#f4efe9;--fig-pad:3mm;--lh:1.98;--hs:italic;--ls:3.5pt;--ta:justify;
  --cover-bd:1.5pt solid #c9323d;--glow:0 0 16px rgba(201,50,61,.28);--radius:50%}

/* 9. 复古打字机（与 UI typewriter 配对：Maple Mono 机密调查档案袋） */
.hbp-paper[data-hbp-theme=typewriter]{
  --paper:#f0eadb;--ink:#222220;--ink-h:#0f0f0e;--ink2:#636057;--accent:#2b4c6f;--on-accent:#ffffff;
  --rule:#bdb6a2;--note:#9e2a2b;--note-bg:#f7f3e6;--note-bd:#c99696;--on-note:#ffffff;
  --ok:#36754a;--on-ok:#ffffff;--focus:#faf6ea;--frame-bd:#c7c0ac;
  --lh:1.88;--hs:normal;--ls:1pt;--ta:left;
  --cover-bd:1.2pt dashed #2b4c6f;--glow:none;--radius:0}

/* 10. 秘法典籍（与 UI grimoire 配对：鎏金黑胡桃羊皮魔导书） */
.hbp-paper[data-hbp-theme=grimoire]{
  --paper:#1c150e;--ink:#eadbc2;--ink-h:#fbf0da;--ink2:#a38d6d;--accent:#d6a63e;--on-accent:#1c1408;
  --rule:#463420;--note:#e69b7a;--note-bg:#281c13;--note-bd:#754a35;--on-note:#1c0f08;
  --ok:#7cb584;--on-ok:#101f13;--focus:#291f14;--frame-bd:#4a3724;
  --fig-bg:#f7f1e3;--fig-pad:3mm;--lh:2.02;--hs:normal;--ls:4pt;--ta:justify;
  --cover-bd:3pt double #d6a63e;--cover-bg:radial-gradient(circle at 50% 25%,rgba(214,166,62,.08),transparent 70%);
  --glow:0 0 14px rgba(214,166,62,.22);--radius:2px}

/* 打印与导出 PDF 时：深色书稿自动切换为白底黑字省墨高清模式，保留主题代表色点缀 */
@media print{
  .hbp-paper[data-hbp-theme=dark],
  .hbp-paper[data-hbp-theme=tech],
  .hbp-paper[data-hbp-theme=neon],
  .hbp-paper[data-hbp-theme=gothic],
  .hbp-paper[data-hbp-theme=grimoire]{
    --paper:#ffffff;--ink:#1f1f1f;--ink-h:#0f0f0f;--ink2:#555555;--rule:#cccccc;
    --note-bg:#fff9f9;--note:#9e2424;--note-bd:#d48a8a;--on-note:#ffffff;
    --cover-bg:transparent;--frame-bd:transparent;--glow:none;--fig-bg:transparent;--fig-pad:0;
  }
  .hbp-paper[data-hbp-theme=dark]{--accent:#2f5c46;--on-accent:#ffffff}
  .hbp-paper[data-hbp-theme=tech]{--accent:#006d85;--on-accent:#ffffff}
  .hbp-paper[data-hbp-theme=neon]{--accent:#b01e68;--on-accent:#ffffff}
  .hbp-paper[data-hbp-theme=grimoire]{--accent:#8a6214;--on-accent:#ffffff}
}
`;

function render() {
  const doc = byId('hbpDoc');
  const scroller = byId('hbpScroll');
  if (!doc || !scroller) return;
  const top = scroller.scrollTop;
  const built = buildDoc(uiState.edit, true);
  bindings = built.B;
  doc.className = docClass();
  doc.innerHTML = built.html;
  scroller.scrollTop = top;
  dirty = false;
  updateBanner();
  buildNav();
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

// HOUSE_DM_EXPORT_NAV_V1
// 导出 HTML 的目录侧栏：样式与脚本都内嵌，导出文件可离线使用。
function exportNavCss() {
const width = paper === 'a4' ? 210 : 176;
return '@media screen{' +
  'body.hbx{background:#e6e6e3;font-family:"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif}' +
  '#hbxNav{position:fixed;left:0;top:0;bottom:0;width:250px;display:flex;flex-direction:column;' +
  'background:#f7f7f5;border-right:1px solid #d0d0cc;color:#333;z-index:10;font-size:13px}' +
  '#hbxHead{flex:none;padding:12px;border-bottom:1px solid #d9d9d5;display:flex;flex-direction:column;gap:8px}' +
  '#hbxHead b{font-size:14px}' +
  '#hbxTheme{width:100%;padding:5px 8px;border:1px solid #c8c8c4;border-radius:5px;font:inherit;background:#fff;color:#222}' +
  '#hbxQ{width:100%;padding:5px 8px;border:1px solid #c8c8c4;border-radius:5px;font:inherit;background:#fff;color:#222}' +
  '#hbxList{flex:1;min-height:0;overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:2px}' +
  '#hbxList button{display:block;width:100%;text-align:left;border:none;border-left:2px solid transparent;' +
  'background:transparent;color:#555;font:inherit;font-size:12px;line-height:1.45;padding:5px 8px;' +
  'border-radius:4px;cursor:pointer;white-space:normal;overflow-wrap:anywhere}' +
  '#hbxList button:hover{background:#ebebe7;color:#111}' +
  '#hbxList button.lv0{font-weight:700;color:#222;margin-top:6px}' +
  '#hbxList button.lv1{padding-left:18px}' +
  '#hbxList button.lv2{padding-left:30px;font-size:11.5px}' +
  '#hbxList button.on{border-left-color:#b8651b;background:#f1e6d8;color:#8a4a10}' +
  '#hbxList button[hidden]{display:none}' +
  '#hbxToggle{position:fixed;left:258px;top:10px;z-index:11;border:1px solid #c8c8c4;background:#fff;' +
  'color:#333;border-radius:5px;padding:4px 9px;cursor:pointer;font-size:12px}' +
  '#hbxMain{margin-left:250px;padding:24px 16px}' +
  'body.hbx .hbp-paper{width:' + width + 'mm!important;max-width:100%;padding:16mm 16mm 18mm 22mm!important;' +
  'margin:0 auto!important;box-shadow:0 4px 24px rgba(0,0,0,.25)!important}' +
  'body.hbx.nonav #hbxNav{display:none}' +
  'body.hbx.nonav #hbxMain{margin-left:0}' +
  'body.hbx.nonav #hbxToggle{left:10px}' +
  '}' +
  '@media print{#hbxNav,#hbxToggle{display:none!important}#hbxMain{margin:0;padding:0}}';
}

const EXPORT_NAV_JS = [
'(function(){',
'var doc=document.querySelector(".hbp-paper"),list=document.getElementById("hbxList"),',
'q=document.getElementById("hbxQ"),items=[];',
'if(!doc||!list)return;',
'var cover=doc.querySelector(".hbp-cover");',
'if(cover)items.push({el:cover,lv:0,label:"封面"});',
'doc.querySelectorAll(".hbp-part,.hbp-board-t,.hbp-h3").forEach(function(el){',
' var lv=el.classList.contains("hbp-part")?0:el.classList.contains("hbp-board-t")?1:el.closest(".hbp-board")?2:1;',
' var c=el.cloneNode(true),no=c.querySelector(".hbp-no"),n=no?no.textContent.trim():"";',
' if(no)no.remove();',
' var l=c.textContent.replace(/\\s+/g," ").trim()||"（未命名）";',
' items.push({el:el,lv:lv,label:n?n+" "+l:l});',
'});',
'items.forEach(function(it){',
' var b=document.createElement("button");b.type="button";b.className="lv"+it.lv;',
' b.textContent=it.label;b.title=it.label;',
' b.onclick=function(){it.el.scrollIntoView({behavior:"smooth",block:"start"});};',
' list.appendChild(b);it.btn=b;',
'});',
'q.oninput=function(){var s=q.value.trim().toLowerCase();',
' items.forEach(function(it){it.btn.hidden=!!s&&it.label.toLowerCase().indexOf(s)<0;});};',
'var tick=false;',
'function sync(){tick=false;var cur=0;',
' if(window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-4&&window.scrollY>0)cur=items.length-1;',
' else items.forEach(function(it,i){if(it.el.getBoundingClientRect().top<=60)cur=i;});',
' items.forEach(function(it,i){it.btn.classList.toggle("on",i===cur);});',
' var on=items[cur]&&items[cur].btn;',
' if(on&&!on.hidden){var t=on.offsetTop,bt=t+on.offsetHeight;',
'  if(t<list.scrollTop)list.scrollTop=t-8;else if(bt>list.scrollTop+list.clientHeight)list.scrollTop=bt-list.clientHeight+8;}',
'}',
'window.addEventListener("scroll",function(){if(!tick){tick=true;requestAnimationFrame(sync);}},{passive:true});',
'document.getElementById("hbxToggle").onclick=function(){document.body.classList.toggle("nonav");};',
'var tsel=document.getElementById("hbxTheme");',
'if(tsel){var t0=tsel.value;',
' try{var ts=localStorage.getItem("hbx_theme");if(ts){tsel.value=ts;if(tsel.value!==ts)tsel.value=t0;}}catch(e){}',
' doc.setAttribute("data-hbp-theme",tsel.value);',
' tsel.onchange=function(){doc.setAttribute("data-hbp-theme",tsel.value);try{localStorage.setItem("hbx_theme",tsel.value);}catch(e){}};',
'}',
'sync();',
'})();'
].join('\n');

// HOUSE_DM_EXPORT_THEME_V1
// 导出文件内置全部书稿风格：字体变量与字体链接都带全，风格由文件内下拉框切换。
const exportThemeKeys = () => Object.keys(THEMES).filter(k => k !== 'auto');

function allThemeVarCss() {
  return exportThemeKeys().map(k => {
    const p = TYPE_PROFILES[HBP_PROFILE_BY_THEME[k] || 'archive'] || TYPE_PROFILES.archive;
    return '.hbp-paper[data-hbp-theme="' + k + '"]{--f-body:' + p.body +
      ';--f-head:' + p.head + ';--f-mono:' + p.mono + '}';
  }).join('');
}

function allThemeLinks() {
  const profiles = [...new Set(exportThemeKeys().map(k => HBP_PROFILE_BY_THEME[k] || 'archive'))];
  return profiles.map(key => profileFontLinksHtml(key)).join('');
}

function hbxThemeOptions() {
  const active = resolvedTheme();
  return exportThemeKeys().map(k =>
    '<option value="' + k + '"' + (k === active ? ' selected' : '') + '>' +
    esc(THEMES[k].replace(/^\S+\s/, '')) + '</option>').join('');
}

function standaloneHtml() {
const dm = byId('hbpDM')?.checked !== false;
const { html } = buildDoc(false, dm);
const title = text(D.title || '手册');
return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>' +
  esc(title) + ' · DM 模组文件</title>' + allThemeLinks() + '<style>' + DOC_CSS + THEME_CSS + HIER_CSS +
  allThemeVarCss() + exportCss() + exportNavCss() + '</style></head><body class="hbx">' +
  '<nav id="hbxNav" aria-label="目录导航"><div id="hbxHead"><b>目录</b>' +
  '<select id="hbxTheme" aria-label="切换风格">' + hbxThemeOptions() + '</select>' +
  '<input type="text" id="hbxQ" placeholder="筛选标题…" aria-label="筛选目录"></div>' +
  '<div id="hbxList"></div></nav>' +
  '<button type="button" id="hbxToggle" title="显示／隐藏目录">☰ 目录</button>' +
  '<div id="hbxMain"><div data-hbp-theme="' + resolvedTheme() + '" class="hbp-paper hbp-' + paper + '">' +
  html + '</div></div><script>' + EXPORT_NAV_JS + '</' + 'script></body></html>';
}

// HOUSE_DM_EXPORT_WORD_V1
// 导出 Word：HTML + 内嵌 PNG 图，包装成 MHTML 并以 .doc 保存（Word / WPS 可直接打开）。
const WORD_CSS = `
body{font-family:"SimSun","Songti SC","Noto Serif SC",serif;font-size:10.5pt;line-height:1.8;color:#202020}
h1,h2,h3,h4,.hbp-part,.hbp-board-t,.hbp-h,.hbp-lab,.hbp-sub{font-family:"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif;color:#171717}
.hbp-cover{border:1pt solid #333;padding:60pt 20pt;text-align:center;margin-bottom:20pt}
.hbp-cover h1{font-size:28pt;font-style:italic;margin:0 0 12pt}
.hbp-sub{font-size:14pt;letter-spacing:4pt;color:#444;margin:12pt 0}
.hbp-author,.hbp-meta{font-size:10pt;color:#555;text-align:center}
.hbp-toc li{list-style:none;margin:0 0 4pt}
.hbp-ch{page-break-before:always}
.hbp-part{text-align:center;font-style:italic;font-weight:bold;font-size:20pt;border-top:.75pt solid #222;border-bottom:.75pt solid #222;padding:6pt 0;margin:0 0 16pt}
.hbp-board-t{text-align:center;font-style:italic;font-size:17pt;margin:18pt 0 10pt}
.hbp-h3{font-style:italic;font-size:13pt;border-bottom:.5pt solid #aaa;margin:14pt 0 6pt}
.hbp-h4{font-size:11pt;border-left:2.5pt solid #333;padding-left:6pt;margin:8pt 0 4pt}
.hbp-d1{margin-left:16pt}.hbp-d2,.hbp-d3{margin-left:30pt}
.hbp-timeline,.hbp-meta2,.hbp-legend{font-size:9pt;color:#555;font-style:italic}
.hbp-lab{font-size:9pt;font-weight:bold;color:#444;margin:10pt 0 3pt}
.hbp-prose p{margin:0 0 4pt;text-indent:2em;text-align:justify}
.hbp-ml p,.hbp-row p,.hbp-note p,.hbp-dm p{text-indent:0}
p.hbp-gap{margin:0;height:6pt;font-size:4pt}
.hbp-note,.hbp-dm{border:.75pt dashed #b03030;color:#a02424;font-style:italic;padding:5pt 8pt;margin:6pt 0}
.hbp-dm-lab{font-size:8pt;font-weight:bold;font-style:normal;color:#b03030}
.hbp-entry{border-bottom:.5pt dashed #e0a0a0;padding:3pt 0}
.hbp-list{margin:0 0 4pt;padding-left:18pt}
.hbp-kv{margin:0 0 3pt}
.hbp-no{font-weight:bold}
.hbp-kind{font-size:8pt;border:.5pt solid #888;padding:0 3pt;color:#444}
.hbp-entity,.hbp-item{margin:6pt 0 8pt 8pt;padding-left:8pt;border-left:.75pt solid #cfcfcf}
.hbp-doors{font-size:9pt;color:#444}
img{display:block;margin:6pt auto}
`;

const b64 = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(s).replace(/(.{76})/g, '$1\r\n');
};

async function svgToPng(svg) {
  const vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
  const w = vb[2] > 0 ? vb[2] : 800;
  const h = vb[3] > 0 ? vb[3] : 600;
  const copy = svg.cloneNode(true);
  copy.setAttribute('width', w);
  copy.setAttribute('height', h);
  copy.removeAttribute('style');
  const xml = new XMLSerializer().serializeToString(copy);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; img.src = url; });
    const scale = Math.min(2, 1600 / w);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(ok => canvas.toBlob(ok, 'image/png'));
    return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// HOUSE_DM_HB_NPC_IMAGE_V1 — Word 不支持 WebP，统一转 PNG
async function dataUrlToPng(src) {
  const img = new Image();
  await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; img.src = src; });
  const w = img.naturalWidth || 1, h = img.naturalHeight || 1;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0);
  const blob = await new Promise(ok => canvas.toBlob(ok, 'image/png'));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h };
}

async function wordFile() {
  const dm = byId('hbpDM')?.checked !== false;
  const box = document.createElement('div');
  box.innerHTML = buildDoc(false, dm).html;

  // Word 不支持 flex：把「当／则」的标记并入正文第一行
  box.querySelectorAll('.hbp-row').forEach(row => {
    const tag = row.querySelector(':scope > .hbp-tag');
    const body = tag?.nextElementSibling;
    if (!tag || !body) return;
    const cond = tag.classList.contains('hbp-c');
    tag.removeAttribute('class');
    tag.setAttribute('style', 'font-style:normal;color:' + (cond ? '#b03030' : '#2f7d5b'));
    (body.querySelector('p') || body).prepend(tag, ' ');
  });

  // SVG → PNG（Word 不支持 SVG）
  const parts = [];
    let failed = 0; // HOUSE_DM_EXPORT_WORD_V2
  const svgs = [...box.querySelectorAll('svg')];
  for (let i = 0; i < svgs.length; i++) {
    try {
      const png = await svgToPng(svgs[i]);
      const name = 'fig' + (i + 1) + '.png';
      parts.push({ name, bytes: png.bytes });
      const img = document.createElement('img');
      img.setAttribute('src', name);
      img.setAttribute('width', 500);
      img.setAttribute('height', Math.round(500 * png.h / png.w));
      svgs[i].replaceWith(img);
    } catch (error) {
      failed++;
        console.warn('[word] 图像转换失败：', error);
      svgs[i].remove();
    }
  }

  // HOUSE_DM_HB_NPC_IMAGE_V1
  const npcImgs = [...box.querySelectorAll('.hbp-npcimg img')];
  for (let i = 0; i < npcImgs.length; i++) {
    try {
      const png = await dataUrlToPng(npcImgs[i].getAttribute('src'));
      const name = 'npc' + (i + 1) + '.png';
      parts.push({ name, bytes: png.bytes });
      const w = Math.min(png.w, 300);
      npcImgs[i].setAttribute('src', name);
      npcImgs[i].setAttribute('width', w);
      npcImgs[i].setAttribute('height', Math.round(w * png.h / png.w));
    } catch (error) {
      failed++;
      console.warn('[word] NPC 图片转换失败：', error);
      npcImgs[i].remove();
    }
  }

  if (failed) toast('有 ' + failed + ' 张图转换失败，详见控制台');
    const [pw, ph] = paper === 'a4' ? ['21cm', '29.7cm'] : ['17.6cm', '25cm'];
  const title = text(D.title || '手册');
  const html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" ' +
    'xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
    '<head><meta charset="utf-8"><title>' + esc(title) + '</title>' +
    '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->' +
    '<style><!--' + WORD_CSS +
    '@page WordSection1{size:' + pw + ' ' + ph + ';margin:1.6cm 1.6cm 1.8cm 2.2cm}' +
    'div.WordSection1{page:WordSection1}--></style></head>' +
    '<body><div class="WordSection1">' + box.innerHTML + '</div></body></html>';

  const boundary = '----=_NextPart_hdm_' + Date.now().toString(36);
  const L = [
    'MIME-Version: 1.0',
    'Content-Type: multipart/related; boundary="' + boundary + '"; type="text/html"',
    '',
    '--' + boundary,
    'Content-Type: text/html; charset="utf-8"',
    'Content-Transfer-Encoding: base64',
    'Content-Location: file:///C:/hdm/doc.htm',
    '',
    b64(new TextEncoder().encode(html))
  ];
  for (const part of parts) {
    L.push('--' + boundary, 'Content-Type: image/png', 'Content-Transfer-Encoding: base64',
      'Content-Location: file:///C:/hdm/' + part.name, '', b64(part.bytes));
  }
  L.push('--' + boundary + '--', '');
  return new Blob([L.join('\r\n')], { type: 'application/msword' });
}

async function downloadWord() {
  flushNow();
  toast('正在生成 Word 文档…');
  try {
    const blob = await wordFile();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = moduleFileBase() + '_DM模组文件.doc';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    toast('📄 已发起 Word 下载');
  } catch (error) {
    console.error('[word] 导出失败：', error);
    toast('Word 导出失败，请查看控制台；存档未修改');
  }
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
  a.download = moduleFileBase() + '_DM模组文件.html';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  toast('📄 已发起下载');
}

// ── 挂载 ──────────────────────────────────────────────────

// HOUSE_DM_HANDBOOK_NAV_V1
// 左侧目录导航：只读取预览文档中的标题，不修改文档内容与存档。
let navItems = [];
let navFilter = '';
let navTicking = false;
let navActive = -1;
const NAV_KEY = 'house_dm_hbp_nav_off';

function navLabel(el) {
  const copy = el.cloneNode(true);
  const no = copy.querySelector('.hbp-no');
  const number = no ? no.textContent.trim() : '';
  if (no) no.remove();
  const label = copy.textContent.replace(/\s+/g, ' ').trim() || '（未命名）';
  return number ? number + ' ' + label : label;
}

function applyNavFilter() {
  const list = byId('hbpNavList');
  if (!list) return;
  let shown = 0;
  list.querySelectorAll('[data-nav]').forEach(button => {
    const item = navItems[Number(button.dataset.nav)];
    const match = !navFilter || (item && item.label.toLowerCase().includes(navFilter));
    button.hidden = !match;
    if (match) shown++;
  });
  let empty = list.querySelector('.hbp-nav-empty');
  if (!shown && navItems.length) {
    if (!empty) {
      empty = document.createElement('div');
      empty.className = 'hbp-nav-empty';
      empty.textContent = '没有匹配的标题';
      list.append(empty);
    }
  } else if (empty) {
    empty.remove();
  }
}

function setNavActive(index) {
  const list = byId('hbpNavList');
  if (!list || index === navActive) return;
  navActive = index;
  list.querySelectorAll('.hbp-nav-item').forEach(button => {
    button.classList.toggle('on', Number(button.dataset.nav) === index);
  });
  const current = list.querySelector('.hbp-nav-item.on');
  if (current && !current.hidden) {
    const top = current.offsetTop;
    const bottom = top + current.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top - 8;
    else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight + 8;
    }
  }
}

function navSync() {
  navTicking = false;
  const scroller = byId('hbpScroll');
  if (!scroller || !navItems.length) return;
  let current = 0;
  if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4 &&
      scroller.scrollTop > 0) {
    current = navItems.length - 1;
  } else {
    const base = scroller.getBoundingClientRect().top + 40;
    navItems.forEach((item, index) => {
      if (item.el.isConnected && item.el.getBoundingClientRect().top <= base) {
        current = index;
      }
    });
  }
  setNavActive(current);
}

function navJump(index) {
  const item = navItems[index];
  const scroller = byId('hbpScroll');
  if (!item || !item.el.isConnected || !scroller) return;
  const top = item.el.getBoundingClientRect().top -
    scroller.getBoundingClientRect().top + scroller.scrollTop - 16;
  scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

function buildNav() {
  const list = byId('hbpNavList');
  const doc = byId('hbpDoc');
  if (!list || !doc) return;
  const keep = list.scrollTop;

  navItems = [];
  const cover = doc.querySelector('.hbp-cover');
  if (cover) navItems.push({ el: cover, level: 0, label: '封面' });

  doc.querySelectorAll('.hbp-part, .hbp-board-t, .hbp-h3').forEach(el => {
    const level = el.classList.contains('hbp-part') ? 0
      : el.classList.contains('hbp-board-t') ? 1
      : el.closest('.hbp-board') ? 2 : 1;
    navItems.push({ el, level, label: navLabel(el) });
  });

  list.innerHTML = navItems.map((item, index) =>
    '<button type="button" class="hbp-nav-item lv' + item.level +
    '" data-nav="' + index + '" title="' + esc(item.label) + '">' +
    esc(item.label) + '</button>').join('');

  navActive = -1;
  applyNavFilter();
  list.scrollTop = keep;
  navSync();
}

function bindNav() {
  const nav = byId('hbpNav');
  if (!nav || nav.dataset.ready) return;
  nav.dataset.ready = '1';

  nav.innerHTML =
    '<div class="hbp-nav-head"><b>📑 目录</b>' +
    '<input type="text" id="hbpNavQ" placeholder="筛选标题…" aria-label="筛选目录"></div>' +
    '<div id="hbpNavList" class="hbp-nav-list"></div>';

  nav.addEventListener('click', event => {
    const button = event.target.closest?.('[data-nav]');
    if (button) navJump(Number(button.dataset.nav));
  });

  byId('hbpNavQ').addEventListener('input', event => {
    navFilter = event.target.value.trim().toLowerCase();
    applyNavFilter();
  });

  byId('hbpScroll')?.addEventListener('scroll', () => {
    if (navTicking) return;
    navTicking = true;
    requestAnimationFrame(navSync);
  }, { passive: true });

  // 工具栏开关
  const body = nav.parentElement;
  const bar = document.querySelector('#pageHandbook .hbp-bar');
  if (bar && body) {
    try {
      if (localStorage.getItem(NAV_KEY) === '1') body.classList.add('nav-off');
    } catch (error) { /* 忽略 */ }

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.id = 'hbpNavToggle';
    toggle.title = '显示／隐藏目录';
    toggle.textContent = '☰ 目录';
    toggle.addEventListener('click', () => {
      const off = body.classList.toggle('nav-off');
      try { localStorage.setItem(NAV_KEY, off ? '1' : '0'); } catch (error) { /* 忽略 */ }
      if (!off) navSync();
    });
    const title = bar.querySelector('b');
    if (title) title.after(toggle); else bar.prepend(toggle);
  }

  buildNav();
}

// HOUSE_DM_HB_ROOM_ORDER_V1
// 手册场景排序：只改变手册里的序号与顺序，不改房间坐标，不影响地图功能。
const hbpOrderedRooms = hbOrderedRooms;

function hbpOrderRows() {
  const box = byId('hbpOrderList');
  if (!box) return;
  const rooms = hbpOrderedRooms();
  box.innerHTML = rooms.length ? rooms.map((r, i) =>
    '<div data-room="' + esc(r.id) + '" draggable="true" style="display:flex;align-items:center;gap:8px;cursor:grab;' +
    'padding:6px 8px;border:1px solid var(--line);border-radius:6px;background:var(--card)">' +
    '<span title="拖动排序" style="flex:none;color:var(--mute);font-size:16px;line-height:1;user-select:none">⠿</span>' +
    '<span class="hbp-no" style="flex:none;background:var(--accent);color:#fff">' + (i + 1) + '</span>' +
    '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
    esc(r.name || '未命名') + ' <span class="hint">(' + esc(r.x) + ',' + esc(r.y) + ')</span></span>' +
    '<button type="button" data-ord="top" title="置顶"' + (i ? '' : ' disabled') + '>⇱</button>' +
    '<button type="button" data-ord="up" title="上移"' + (i ? '' : ' disabled') + '>↑</button>' +
    '<button type="button" data-ord="down" title="下移"' + (i < rooms.length - 1 ? '' : ' disabled') + '>↓</button>' +
      '<button type="button" data-ord="bottom" title="置底"' + (i < rooms.length - 1 ? '' : ' disabled') + '>⇲</button>' +
    '</div>').join('') : '<p class="hint">还没有房间。</p>';
}

function hbpSetOrder(ids) {
  D.hbRoomOrder = ids;
  try { window.save(); } catch (error) { console.error(error); }
  hbpOrderRows();
}

// HOUSE_DM_HB_ROOM_DRAG_V1
// 场景排序弹窗：拖拽排序。事件委托在弹窗上，只处理 [data-room] 行。
function hbpBindOrderDrag(dlg) {
  if (dlg.dataset.dragReady) return;
  dlg.dataset.dragReady = '1';
  let dragId = null;

  const rowOf = target => target.closest?.('#hbpOrderList [data-room]');
  const clearMarks = () => dlg.querySelectorAll('#hbpOrderList [data-room]').forEach(el => {
    el.style.boxShadow = '';
    el.style.opacity = '';
  });
  const after = (event, row) => {
    const rect = row.getBoundingClientRect();
    return event.clientY > rect.top + rect.height / 2;
  };

  dlg.addEventListener('dragstart', event => {
    const row = rowOf(event.target);
    if (!row || !event.dataTransfer) return;
    dragId = row.dataset.room;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', dragId);
    setTimeout(() => { if (dragId !== null) row.style.opacity = '.4'; }, 0);
  });

  dlg.addEventListener('dragover', event => {
    if (dragId === null) return;
    const row = rowOf(event.target);
    if (!row) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    clearMarks();
    const source = dlg.querySelector('#hbpOrderList [data-room="' + CSS.escape(dragId) + '"]');
    if (source) source.style.opacity = '.4';
    if (row.dataset.room === dragId) return;
    row.style.boxShadow = after(event, row)
      ? '0 3px 0 var(--accent)' : '0 -3px 0 var(--accent)';
  });

  dlg.addEventListener('drop', event => {
    if (dragId === null) return;
    const row = rowOf(event.target);
    if (!row) return;
    event.preventDefault();
    const moved = dragId;
    const targetId = row.dataset.room;
    const below = after(event, row);
    dragId = null;
    clearMarks();
    if (moved === targetId) return;

    const ids = hbpOrderedRooms().map(r => String(r.id));
    const from = ids.indexOf(String(moved));
    if (from < 0 || !ids.includes(String(targetId))) return;
    ids.splice(from, 1);
    const to = ids.indexOf(String(targetId)) + (below ? 1 : 0);
    ids.splice(to, 0, String(moved));
    hbpSetOrder(ids);
  });

  dlg.addEventListener('dragend', () => {
    dragId = null;
    clearMarks();
  });
}

function openRoomOrder() {
  let dlg = byId('hbpOrderDlg');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'hbpOrderDlg';
    dlg.style.cssText = 'width:480px;max-width:94vw';
    dlg.innerHTML =
      '<div class="tabs"><b style="color:var(--accent);font-size:15px">🔢 手册场景排序</b>' +
      '<div class="spacer"></div>' +
      '<button type="button" data-ord="reset" title="恢复为按坐标排序">恢复默认</button>' +
      '<button type="button" data-ord="close">✕ 完成</button></div>' +
      '<p class="hint" style="margin:0 0 8px">只改变手册里的场景序号与顺序，不影响地图、房间位置和其他功能。新增房间排在最后。</p>' +
      '<div id="hbpOrderList" style="display:flex;flex-direction:column;gap:6px;max-height:60vh;overflow-y:auto;padding-right:4px"></div>';
    document.body.append(dlg);
    dlg.addEventListener('click', event => {
      const button = event.target.closest?.('[data-ord]');
      if (!button) return;
      const act = button.dataset.ord;
      if (act === 'close') return dlg.close();
      if (act === 'reset') {
        D.hbRoomOrder = [];
        try { window.save(); } catch (error) { console.error(error); }
        return hbpOrderRows();
      }
      const id = button.closest('[data-room]')?.dataset.room;
      const ids = hbpOrderedRooms().map(r => String(r.id));
      const i = ids.indexOf(String(id));
      if (i < 0) return;
      const [moved] = ids.splice(i, 1);
      const to = act === 'top' ? 0 : act === 'bottom' ? ids.length : act === 'up' ? Math.max(0, i - 1) : Math.min(ids.length, i + 1);
      ids.splice(to, 0, moved);
      hbpSetOrder(ids);
    });
  }
  hbpBindOrderDrag(dlg);
  hbpOrderRows();
  if (!dlg.open) dlg.showModal();
}

// HOUSE_DM_HBP_LIVE_FORMAT_V1
// 编辑模式下让 * / # 格式及时显示。只重绘文档，不改存档结构。
let liveTimer = null;
let fieldTouched = false;
let composing = false;
document.addEventListener('compositionstart', () => { composing = true; });
document.addEventListener('compositionend', () => { composing = false; });

function reformatField(el) {
  if (!el || !el.isConnected || el.dataset.k !== 'prose' || !uiState.edit) return;
  el.innerHTML = proseHtml(readProse(el), true, true);
}

function caretAtEnd(el) {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return false;
  const range = document.createRange();
  range.setStart(sel.anchorNode, sel.anchorOffset);
  range.setEnd(el, el.childNodes.length);
  return range.toString().replace(/\s+/g, '') === '';
}

function placeCaretAtEnd(el) {
  let node = el;
  while (node.lastChild) node = node.lastChild;
  const range = document.createRange();
  if (node.nodeType === 3) range.setStart(node, node.textContent.length);
  else if (node.nodeName === 'BR') range.setStartBefore(node);
  else range.selectNodeContents(node);
  range.collapse(true);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

const HAS_MARKUP = /(^|\n)\s*([*＊]|#{1,3}\s)/;

function scheduleLiveFormat(el) {
  clearTimeout(liveTimer);
  if (el.dataset.k !== 'prose') return;
  const id = el.dataset.b;
  liveTimer = setTimeout(() => {
    if (composing || !uiState.edit || !el.isConnected ||
        document.activeElement !== el || !caretAtEnd(el)) return;
    const raw = readProse(el);
    if (!HAS_MARKUP.test(raw)) return;
    const html = proseHtml(raw, true, true);
    if (html === el.innerHTML) return;
    el.innerHTML = html;
    placeCaretAtEnd(el);
  }, 1200);
}

// 玩家发放版：复用原弹窗，只保留玩家模式。
function openPlayerHandout() {
  flushNow();
  window.openHandbook?.();
  window.setHbMode?.('pl');
  ['hbTabDm', 'hbTabPl'].forEach(id => { const b = byId(id); if (b) b.style.display = 'none'; });
}

function mount() {
  if (mounted) return;
  const tabBar = byId('tabBar');
  if (!tabBar) return;
  mounted = true;

  const style = document.createElement('style');
  style.id = 'hbpStyle';
  style.textContent = CHROME_CSS + DOC_CSS + THEME_CSS + HIER_CSS;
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
    '<b style="color:var(--accent)">📖 DM 模组文件</b>' +
    '<label>纸张 <select id="hbpPaper"><option value="b5">B5 176×250</option><option value="a4">A4 210×297</option></select></label>' +
    '<label>风格 <select id="hbpTheme">' + Object.entries(THEMES).map(([k, v]) =>
      '<option value="' + k + '">' + v + '</option>').join('') + '</select></label>' +
    '<label><input type="checkbox" id="hbpDM" checked>导出包含 DM 内容</label>' +
    '<div class="spacer"></div>' +
    '<button type="button" data-hbp-act="roomorder" title="指定房间在手册中的序号与顺序">🔢 场景排序</button>' +
    '<button type="button" data-hbp-act="player" title="生成可单独发给玩家的版本（不含 DM 内容）">👥 玩家发放版</button>' +
    '<button type="button" data-hbp-act="print">🖨 打印/PDF</button>' +
    '<button type="button" data-hbp-act="word" title="导出为 Word 可编辑文档（.doc）">📝 导出 Word</button>' +
    '<button type="button" class="primary" data-hbp-act="download">⬇ 下载 HTML</button>' +
    '</div><div id="hbpBanner" class="hbp-banner"></div>' +
    '<div class="hbp-body"><aside id="hbpNav" class="hbp-nav" aria-label="目录导航"></aside>' +
    '<div id="hbpScroll" class="hbp-scroll"><div id="hbpDoc" class="hbp-paper hbp-b5"></div></div></div>';
  const replayPage = byId('pageReplay');
  if (replayPage) replayPage.after(page); else document.body.append(page);

  // 手册入口已迁出工作台。
  document.querySelector('#wbToolbar button[onclick*="openHandbook"]')?.remove();

  try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) { /* 忽略 */ }

  page.addEventListener('click', event => {
    const button = event.target.closest?.('[data-hbp-act]');
    if (!button) return;
    const act = button.dataset.hbpAct;
    if (act === 'roomorder') openRoomOrder();
    else if (act === 'refresh') { flushNow(); render(); }
    else if (act === 'print') printDoc();
    else if (act === 'download') downloadDoc();
    else if (act === 'word') downloadWord();
    else if (act === 'player') openPlayerHandout();
  });
  byId('hbpPaper').addEventListener('change', event => {
    paper = event.target.value === 'a4' ? 'a4' : 'b5';
    byId('hbpDoc').className = docClass();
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
    fieldTouched = true;
    lazy();
    scheduleLiveFormat(el);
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
    clearTimeout(liveTimer);
    reformatField(event.target.closest('.hbp-f'));
    window.houseDmAfterRelease(() => {
      if (editingNow()) return;
      flushNow();
      if (isActive() && (fieldTouched || dirty)) {
        fieldTouched = false;
        render();
      }
    });
  });

  const themeSelect = byId('hbpTheme');
  if (themeSelect) {
    themeSelect.value = themeMode;
    themeSelect.addEventListener('change', event => {
      themeMode = Object.hasOwn(THEMES, event.target.value) ? event.target.value : 'auto';
      try { localStorage.setItem('house_dm_hbp_theme', themeMode); } catch (e) { /* 忽略 */ }
      applyTheme();
    });
  }
  applyTheme();
  updateBanner();
  bindNav();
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

window.addEventListener('trpg-theme-changed', () => {
  if (themeMode === 'auto') applyTheme();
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
