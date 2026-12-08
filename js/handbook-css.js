// js/handbook-css.js — 手册打印样式常量 (ES6 Module)

export const HB_CSS = `
@page{size:A4;margin:16mm 15mm}
*{box-sizing:border-box}
body{margin:0;padding:14px;color:#1d1d1d;background:#fff;font:13px/1.65 "Songti SC","Noto Serif SC","Source Han Serif SC","SimSun","STSong",serif}
h1,h2,h3,h4{font-family:"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif;margin:0}
.pg,.rm,.player,.hp,.hpb{break-before:page;page-break-before:always}
.ch{break-before:page;page-break-before:always}
.f{break-before:auto!important;page-break-before:auto!important}
.cover{height:240mm;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;border:3px double #333;padding:20mm}
.cover h1{font-size:40px;letter-spacing:6px;margin-bottom:14px}
.cover .sub{font-size:18px;letter-spacing:8px;color:#444;margin-bottom:40px}
.cover .meta{font-size:13px;color:#555;line-height:2}
.cover .dm{margin-top:40px;font-size:12px;color:#777;border-top:1px solid #aaa;padding-top:8px}
.part{font-size:22px;border-bottom:3px solid #222;padding-bottom:6px;margin-bottom:12px;letter-spacing:2px}
h3.sub{font-size:15px;margin:14px 0 6px;padding-left:8px;border-left:5px solid #222}
table{width:100%;border-collapse:collapse;margin:6px 0 10px;font-size:12px}
th,td{border:1px solid #666;padding:4px 7px;vertical-align:top;text-align:left}
th{background:#eee;font-family:"PingFang SC","Microsoft YaHei",sans-serif;font-weight:bold;white-space:nowrap}
td.c,th.c{text-align:center}
tr{break-inside:avoid}
.pre{white-space:pre-wrap;word-break:break-all}
.box{display:inline-block;width:12px;height:12px;border:1.5px solid #222;vertical-align:-2px;margin-right:4px}
.box.ck{background:#222}
.ln{border-bottom:1px solid #999;height:24px}
.tx{white-space:pre-wrap;word-break:break-all;border:1px solid #bbb;padding:6px 9px;min-height:30px;background:#fafafa}
.tx.dm{border:1.5px dashed #222;background:#f3f3f3}
.lb{font-family:"PingFang SC","Microsoft YaHei",sans-serif;font-size:11px;font-weight:bold;color:#444;margin:8px 0 2px;letter-spacing:1px}
.rm h2{font-size:20px;display:flex;align-items:center;gap:10px;margin-bottom:4px}
.no{display:inline-flex;align-items:center;justify-content:center;min-width:30px;height:30px;padding:0 6px;border-radius:50%;background:#222;color:#fff;font-size:15px}
.meta2{font-size:11.5px;color:#444;margin-bottom:4px}
.map{display:grid;gap:14px;margin:14px 8px}
.mc{border:2px solid #222;min-height:84px;padding:20px 22px;font-family:"PingFang SC","Microsoft YaHei",sans-serif;font-size:11.5px;position:relative}
.mc.e{border:1px dotted #ddd}
.mc b{display:inline-flex;width:20px;height:20px;border-radius:50%;background:#222;color:#fff;align-items:center;justify-content:center;font-size:11px;margin-right:4px}
.mc .pl{margin-top:3px;font-size:10.5px;color:#444}
.hd{position:absolute;width:16px;height:16px;border:1.5px solid #000;background:#fff;font:bold 10px/13px "PingFang SC","Microsoft YaHei",sans-serif;text-align:center;font-style:normal;color:#000}
.hd.lock{background:#000;color:#fff}.hd.open{border-style:dashed}.hd.out,.hd.in{background:#ccc}
.hd.N{top:3px;left:calc(50% - 8px)}.hd.S{bottom:3px;left:calc(50% - 8px)}.hd.E{right:3px;top:calc(50% - 8px)}.hd.W{left:3px;top:calc(50% - 8px)}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;border:1px solid #333;margin-right:3px;vertical-align:0}
.player h2,.hp h2,.hpb h2{font-size:20px;border-bottom:2px solid #222;padding-bottom:4px;margin-bottom:8px}
.ph{display:flex;justify-content:space-between;font:11px "PingFang SC","Microsoft YaHei",sans-serif;color:#666;border-bottom:1px solid #aaa;margin-bottom:8px;padding-bottom:2px}
.sheet td.k{background:#f0f0f0;width:16%;font-family:"PingFang SC","Microsoft YaHei",sans-serif;font-weight:bold;white-space:nowrap}
.sheet td.v{width:34%;height:28px}
.note{color:#666;font-size:11.5px}
.toc td.n{width:36px;text-align:center}
.tight{margin:0;padding-left:18px}
.hb-entity{border:1px solid #444;border-radius:4px;padding:8px 10px;margin-top:8px;background:#fdfdfd;break-inside:avoid}
.hb-entity-title{font-size:14px;font-weight:bold;color:#222;margin-bottom:4px;display:flex;justify-content:space-between}
.npc-card{border:1px solid #555;border-radius:4px;padding:10px 12px;margin-top:10px;break-inside:avoid;position:relative}
.npc-card.monster{border-color:#a00;background:#fff8f8}
.npc-card.other{border-color:#777;background:#f8f8f8}
.npc-card-title{font-size:15px;font-weight:bold;display:flex;align-items:center;gap:8px;margin-bottom:5px}
.npc-badge{display:inline-block;font-size:10px;padding:1px 6px;border-radius:10px;background:#333;color:#fff;font-family:"PingFang SC","Microsoft YaHei",sans-serif;vertical-align:1px}
.npc-badge.monster{background:#a00}
.npc-badge.other{background:#777}
.npc-disp{display:inline-block;font-size:11px;padding:1px 6px;border-radius:10px;border:1px solid #888;color:#444;font-family:"PingFang SC","Microsoft YaHei",sans-serif}
.npc-disp.友好{border-color:#4aa8d8;color:#1a6a9a}
.npc-disp.敌对{border-color:#a00;color:#a00}
.npc-color-dot{display:inline-block;width:12px;height:12px;border-radius:50%;border:1px solid #aaa;vertical-align:-2px;margin-right:3px}
.day-block{border:1px solid #bbb;border-radius:4px;padding:8px 12px;margin-top:10px;break-inside:avoid}
.day-title{font-size:15px;font-weight:bold;font-family:"PingFang SC","Microsoft YaHei",sans-serif;margin-bottom:5px}

/* HOUSE_DM_HB_OUTCOME_COMPACT_V1 */
.hb-outcome{
  margin:0;padding:0;
  white-space:normal;
}
.hb-outcome + .hb-outcome{
  margin-top:12px;padding-top:12px;
  border-top:1px dashed #aaa;
}
.hb-outcome-row{
  margin:0;padding:0;
  white-space:pre-wrap;
  overflow-wrap:anywhere;word-break:normal;
  line-height:1.5;
}
.hb-outcome-row + .hb-outcome-row{
  margin-top:6px;
}
`;

export const HB_DUP = `
@page :right{margin:16mm 15mm 16mm 22mm}
@page :left{margin:16mm 22mm 16mm 15mm}
@page{@bottom-center{content:counter(page);font:10px sans-serif;color:#666}}
body.dup .ch,body.dup .hp{break-before:right;page-break-before:right}
body.dup .f{break-before:auto!important;page-break-before:auto!important}
`;

// 正常打印纸张：B5 176×250mm / A4 210×297mm。
// HOUSE_DM_HB_PAPER_B5_A4_V1
export function kpBookCss(paper = 'b5') {
  const isA4 = paper === 'a4';
  const width = isA4 ? 210 : 176;
  const height = isA4 ? 297 : 250;
  return `
@page {
  size:${width}mm ${height}mm;
  margin:16mm 16mm 18mm 22mm;
}
@page :left {
  margin:16mm 22mm 18mm 16mm;
}
@page :right {
  margin:16mm 16mm 18mm 22mm;
}
html{background:#fff}
body{
  padding:0;margin:0;background:#fff;color:#202020;
  font:10.5pt/1.65 "Noto Serif SC","Source Han Serif SC",
    "Songti SC","SimSun","STSong",serif;
  -webkit-print-color-adjust:exact;print-color-adjust:exact;
}
*,*::before,*::after{box-sizing:border-box}
h1,h2,h3,h4{
  font-family:"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif;
  color:#171717;overflow-wrap:anywhere;
  break-after:avoid-page;page-break-after:avoid;
}
p{orphans:3;widows:3}
.ch{
  break-before:page!important;page-break-before:always!important;
}
body.dup .ch,body.dup .hp{
  break-before:page!important;page-break-before:always!important;
}
.ch.f,.f{
  break-before:auto!important;page-break-before:auto!important;
}
.cover{
  height:auto;min-height:190mm;
  padding:14mm 8mm;border:1pt solid #333;
  display:flex;flex-direction:column;justify-content:center;
  break-after:page;page-break-after:always;
}
.cover h1{font-size:28pt;letter-spacing:2pt;line-height:1.35}
.cover .sub{font-size:14pt;letter-spacing:3pt;margin-bottom:16mm}
.cover .meta{font-size:9pt}
.cover .dm{font-size:8.5pt;margin-top:12mm}
.part{
  font-size:19pt;line-height:1.4;letter-spacing:1pt;
  border-bottom:1.5pt solid #222;padding-bottom:3mm;margin-bottom:6mm;
}
h2{font-size:15pt;line-height:1.4}
h3.sub{
  font-size:12pt;line-height:1.45;
  margin:6mm 0 3mm;padding-left:3mm;border-left:3pt solid #444;
}
h4{font-size:10.5pt;margin:4mm 0 2mm}
.kp-board+.kp-board{break-before:page;page-break-before:always}
.kp-board-title{font-size:16pt;margin-bottom:4mm}
.kp-intro{font-size:9pt;color:#555;margin-bottom:5mm}
.day-block{
  border:none;border-top:1pt solid #777;border-radius:0;
  padding:4mm 0 0;margin:5mm 0 0;
  break-inside:auto;
}
.day-title{font-size:12pt;line-height:1.4;margin-bottom:3mm}
.kp-event{
  margin:0 0 4mm;padding:0 0 3mm;
  border-bottom:.5pt solid #ddd;break-inside:auto;
}
.kp-event-title{font-size:10.5pt;line-height:1.45;margin:0 0 1.5mm}
.kp-event-time{font-size:8.5pt;color:#666;margin-bottom:1.5mm}
.kp-event .pre{line-height:1.7}
.kp-event-entries{margin-top:2.5mm;font-size:9.5pt}
.kp-event-depth{
  padding-left:3mm;border-left:.5pt solid #bbb;
}
.kp-event-tags{font-size:8pt;font-weight:normal;color:#555}
.rm,.player,.hp,.hpb{
  break-before:page;page-break-before:always;
}
.rm h2,.player h2,.hp h2,.hpb h2{
  font-size:15pt;line-height:1.4;margin-bottom:4mm;
}
.rm h2{display:block}
.no{
  min-width:7mm;height:7mm;font-size:10pt;
  margin-right:2mm;vertical-align:middle;
}
.lb{
  font-size:9pt;line-height:1.5;letter-spacing:.3pt;
  margin:4mm 0 1.5mm;break-after:avoid-page;
}
.tx{
  padding:2.5mm 3mm;background:#fff;border:.5pt solid #aaa;
  min-height:0;line-height:1.65;break-inside:auto;
}
.tx.dm{background:#f5f5f5;border:.75pt dashed #666}
.pre,.tx,td,th,.note{
  overflow-wrap:anywhere;word-break:normal;
}
table{
  width:100%;table-layout:fixed;border-collapse:collapse;
  font-size:8.5pt;line-height:1.5;margin:2mm 0 4mm;
}
th,td{padding:1.5mm 2mm;border:.5pt solid #999}
th{background:#ededed;white-space:normal}
tr{break-inside:avoid;page-break-inside:avoid}
thead{display:table-header-group}
.sheet td.k{width:18%;white-space:normal}
.sheet td.v{width:32%;height:8mm}
.sheet{font-size:9pt}
.npc-card,.hb-entity{
  border:.6pt solid #888;border-radius:1mm;
  padding:3mm;margin-top:4mm;background:#fff;
  break-inside:auto;page-break-inside:auto;
}
.npc-card-title,.hb-entity-title{
  display:block;font-size:11pt;line-height:1.5;
  break-after:avoid-page;page-break-after:avoid;
}
.npc-badge,.npc-disp{font-size:8pt}
.note,.status,.meta2{font-size:8.5pt;line-height:1.5}
.warning{font-size:9pt;padding:3mm}
.map{gap:3mm;margin:4mm 0}
.mc{
  min-width:0;min-height:20mm;padding:5mm 2mm;
  font-size:7.5pt;line-height:1.4;overflow-wrap:anywhere;
  break-inside:avoid;page-break-inside:avoid;
}
.mc b{width:4.5mm;height:4.5mm;font-size:7pt}
.hd{width:3.5mm;height:3.5mm;font-size:6.5pt;line-height:3mm}
.hd.N{top:.5mm;left:calc(50% - 1.75mm)}
.hd.S{bottom:.5mm;left:calc(50% - 1.75mm)}
.hd.E{right:.5mm;top:calc(50% - 1.75mm)}
.hd.W{left:.5mm;top:calc(50% - 1.75mm)}
svg{
  width:100%;height:auto;max-height:170mm!important;
  break-inside:avoid;page-break-inside:avoid;
}
.ln{height:7mm}
.tight{padding-left:5mm}
@media screen{
  body{
    max-width:${width - 38}mm;margin:10mm auto;padding:0 4mm;
  }
  .ch{margin-top:12mm}
  .cover{min-height:175mm}
}
@media print{
  body{padding:0;margin:0;max-width:none}
}
`;
}


// HOUSE_DM_KP_MODULE_STYLE_V1
// KP 模组文件的模组式排版：标题分级、首行缩进、KP 提示红框。
export const KP_MODULE_STYLE = `
@page{@bottom-center{content:counter(page);font:9pt sans-serif;color:#777}}

/* ── 章 / 板块 / 条目组标题 ── */
.part{
  text-align:center;font-style:italic;font-weight:800;
  font-size:20pt;letter-spacing:2pt;
  border-bottom:none;border-top:.75pt solid #222;
  padding:3mm 0;margin:0 0 7mm;
  box-shadow:inset 0 -.75pt 0 #222;
}
.kp-board-title{
  text-align:center;font-style:italic;font-weight:800;
  font-size:17pt;margin:8mm 0 5mm;letter-spacing:1pt;
}
.kp-board-title::after{
  content:"";display:block;width:24mm;margin:2mm auto 0;
  border-bottom:1.25pt solid #222;
}
.day-block{border-top:none;padding-top:0;margin-top:6mm}
h3.day-title{
  font-style:italic;font-weight:800;font-size:13pt;
  margin:0 0 3mm;padding-bottom:1mm;border-bottom:.5pt solid #aaa;
}
.kp-event{border-bottom:none;padding-bottom:1mm;margin-bottom:5mm}
h4.kp-event-title{
  font-size:11pt;font-weight:800;margin:0 0 2mm;
  padding-left:2.5mm;border-left:2.5pt solid #333;
}
.kp-event-depth{margin-left:2mm}
.kp-event-depth h4.kp-event-title{
  font-size:10.5pt;font-weight:700;border-left-color:#999;
}
.kp-event-time{font-style:italic}

/* ── 正文 ── */
.kp-prose{font-size:10.5pt;line-height:1.9}
.kp-prose p{
  margin:0 0 2mm;text-indent:2em;text-align:justify;
  overflow-wrap:anywhere;orphans:3;widows:3;
}
.kp-prose-box{padding:0}
.kp-prose .kp-h{
  text-indent:0;text-align:left;font-family:"Noto Sans SC","Microsoft YaHei",sans-serif;
  font-style:italic;font-weight:800;break-after:avoid-page;page-break-after:avoid;
}
.kp-prose .kp-h1{font-size:13pt;margin:5mm 0 2mm}
.kp-prose .kp-h2{font-size:11.5pt;margin:4mm 0 1.5mm}
.kp-prose .kp-h3{font-size:10.5pt;margin:3mm 0 1mm}

/* ── 给 KP 的提醒：红色虚线框 ── */
.kp-note,
.kp-event-entries .hb-outcome,
.kp-item-condition,
.tx.dm{
  border:.75pt dashed #b03030;border-left:.75pt dashed #b03030;
  background:#fff;color:#a02424;font-style:italic;
  padding:2.5mm 3.5mm;margin:3mm 0;border-radius:.8mm;
  break-inside:avoid-page;page-break-inside:avoid;
}
.kp-note::before,
.kp-event-entries .hb-outcome::before,
.kp-item-condition::before{
  content:"KP 提示";display:block;margin-bottom:1mm;
  font:bold 8pt "Noto Sans SC","Microsoft YaHei",sans-serif;
  font-style:normal;letter-spacing:1pt;color:#b03030;
}
.kp-item-condition b{display:none}
.kp-note p{margin:0 0 1mm;text-indent:0;text-align:left}
.kp-event-entries .hb-outcome + .hb-outcome{
  margin-top:3mm;padding-top:2.5mm;border-top:.75pt dashed #b03030;
}
.kp-event-entries .hb-outcome-row b{font-style:normal}

/* ── 物资 / 条目 ── */
.kp-item{border-bottom:.5pt dotted #aaa}
.kp-item-head{font-style:italic}
.kp-item-desc{text-indent:0}
`;
