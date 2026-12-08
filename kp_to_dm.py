#!/usr/bin/env python3
"""手册页：增加「分两栏」开关。只修改 js/handbookPage.js。
运行：python add_handbook_columns.py
"""
import sys, shutil, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
T = ROOT / "js" / "handbookPage.js"
MARK = "HOUSE_DM_HBP_COLUMNS_V1"
if not T.exists():
    sys.exit("找不到 js/handbookPage.js，请把脚本放在项目根目录")

raw = T.read_bytes().decode("utf-8")
bom = raw.startswith("\ufeff")
if bom:
    raw = raw[1:]
crlf = "\r\n" in raw
s = raw.replace("\r\n", "\n")
if MARK in s:
    sys.exit("已添加过分栏功能，无需重复运行")

def once(t, old, new, label, count=1):
    n = t.count(old)
    if n != count:
        sys.exit(f"[{label}] 期望匹配 {count} 处，实际 {n} 处；未写入任何文件。请把当前 handbookPage.js 发给我核对。")
    return t.replace(old, new)

# 1. 样式
s = once(s, "@media print{\n  .hbp-paper{box-shadow:none;",
  "/* " + MARK + " */\n"
  ".hbp-paper.hbp-cols{font-size:9.5pt}\n"
  ".hbp-cols .hbp-ch{column-count:2;column-gap:8mm}\n"
  ".hbp-cols .hbp-part{column-span:all}\n"
  ".hbp-cols .hbp-svgwrap,.hbp-cols .hbp-legend{column-span:all}\n"
  ".hbp-cols .hbp-room+.hbp-room,.hbp-cols .hbp-npc+.hbp-npc,.hbp-cols .hbp-player+.hbp-player{\n"
  "  break-before:auto;page-break-before:auto}\n"
  ".hbp-cols .hbp-room,.hbp-cols .hbp-npc,.hbp-cols .hbp-player{margin-bottom:6mm}\n"
  ".hbp-cols .hbp-h3,.hbp-cols .hbp-h4{break-after:avoid}\n"
  ".hbp-cols .hbp-note,.hbp-cols .hbp-dm,.hbp-cols .hbp-entity,.hbp-cols .hbp-item{break-inside:avoid}\n"
  "@media print{\n  .hbp-paper{box-shadow:none;", "样式")

# 2. 状态与类名函数
s = once(s, "function render() {",
  "let cols = false;\n"
  "try { cols = localStorage.getItem('house_dm_hbp_cols') === '1'; } catch (e) { /* 忽略 */ }\n"
  "const docClass = () => 'hbp-paper hbp-' + paper +\n"
  "  (uiState.edit ? ' hbp-edit' : '') + (cols ? ' hbp-cols' : '');\n\n"
  "function toggleCols() {\n"
  "  cols = !cols;\n"
  "  try { localStorage.setItem('house_dm_hbp_cols', cols ? '1' : '0'); } catch (e) { /* 忽略 */ }\n"
  "  flushNow();\n"
  "  render();\n"
  "}\n\n"
  "function render() {", "状态函数")

# 3. 应用类名（render 与纸张切换共 2 处）
s = once(s, "'hbp-paper hbp-' + paper + (uiState.edit ? ' hbp-edit' : '')",
         "docClass()", "类名", count=2)

# 4. 按钮高亮同步
s = once(s, "  updateBanner();\n  buildNav();",
  "  byId('hbpColsBtn')?.classList.toggle('on', cols);\n  updateBanner();\n  buildNav();", "按钮同步")

# 5. 工具栏按钮
s = once(s, "'<div class=\"spacer\"></div>' +\n    '<button type=\"button\" data-hbp-act=\"roomorder\"",
  "'<button type=\"button\" id=\"hbpColsBtn\" data-hbp-act=\"cols\" title=\"正文分左右两栏（封面、目录、图表保持整行）\">▥ 分两栏</button>' +\n"
  "    '<div class=\"spacer\"></div>' +\n    '<button type=\"button\" data-hbp-act=\"roomorder\"", "工具栏")
s = once(s, "else if (act === 'print') printDoc();",
  "else if (act === 'cols') toggleCols();\n    else if (act === 'print') printDoc();", "点击动作")

# 6. 导出文档
s = once(s, "'</style></head><body><div class=\"hbp-paper hbp-' + paper + '\">'",
  "'</style></head><body><div class=\"hbp-paper hbp-' + paper + (cols ? ' hbp-cols' : '') + '\">'", "导出")

backup = ROOT.parent / f"{ROOT.name}-columns-backups" / time.strftime("%Y%m%d-%H%M%S")
(backup / "js").mkdir(parents=True, exist_ok=True)
shutil.copy2(T, backup / "js" / T.name)
out = s.replace("\n", "\r\n") if crlf else s
T.write_bytes((("\ufeff" if bom else "") + out).encode("utf-8"))
print("完成。备份在：", backup)