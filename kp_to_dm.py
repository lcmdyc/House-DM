#!/usr/bin/env python3
"""模组名旁新增作者输入框；导出文件名为 模组名by作者名。
修改 index.html、js/core.js、js/handbookPage.js（后者可选）。
运行：python add_author_field.py
"""
import sys, shutil, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FILES = {
    "html": ROOT / "index.html",
    "core": ROOT / "js" / "core.js",
    "hbp": ROOT / "js" / "handbookPage.js",
}
MARK = "HOUSE_DM_AUTHOR_V1"

for key in ("html", "core"):
    if not FILES[key].exists():
        sys.exit(f"找不到 {FILES[key]}，请把脚本放在项目根目录")

def read(p):
    raw = p.read_bytes().decode("utf-8")
    bom = raw.startswith("\ufeff")
    if bom:
        raw = raw[1:]
    return raw.replace("\r\n", "\n"), bom, "\r\n" in raw

def write(p, text, bom, crlf):
    if crlf:
        text = text.replace("\n", "\r\n")
    if bom:
        text = "\ufeff" + text
    p.write_bytes(text.encode("utf-8"))

def once(text, old, new, label):
    n = text.count(old)
    if n != 1:
        sys.exit(f"[{label}] 期望精确匹配 1 处，实际 {n} 处；未写入任何文件。")
    return text.replace(old, new)

html, hb, hc = read(FILES["html"])
core, cb, cc = read(FILES["core"])
if "modAuthor" in html or MARK in core:
    sys.exit("已经添加过作者字段，无需重复运行")

# ── index.html ──
html = once(html,
    '<input type="text" id="modTitle" class="title" placeholder="模组名称">',
    '<input type="text" id="modTitle" class="title" placeholder="模组名称">\n'
    '    <span class="hint">by</span>\n'
    '    <input type="text" id="modAuthor" class="title" placeholder="作者" style="width:110px" aria-label="模组作者">',
    "作者输入框")

# ── core.js ──
core = once(core,
    "export function exportData() {",
    "// " + MARK + "\n"
    "export function moduleFileBase() {\n"
    "  const clean = value => String(value ?? '').trim().replace(/[\\\\/:*?\"<>|]/g, '_');\n"
    "  const title = clean(D.title) || '未命名模组';\n"
    "  const author = clean(D.author);\n"
    "  return author ? `${title}by${author}` : title;\n"
    "}\n\n"
    "export function exportData() {",
    "文件名函数")
core = once(core, "`${name}_${time}.json`", "`${moduleFileBase()}.json`", "导出文件名")

core = once(core,
    "  byId('logTabs')?.addEventListener('click', event => {",
    "  const author = byId('modAuthor');\n"
    "  if (author) {\n"
    "    author.value = String(D.author ?? '');\n"
    "    author.onchange = event => {\n"
    "      D.author = event.target.value.trim();\n"
    "      event.target.value = D.author;\n"
    "      save();\n"
    "      toast('✅ 作者已保存');\n"
    "    };\n"
    "  }\n\n"
    "  byId('logTabs')?.addEventListener('click', event => {",
    "作者绑定")

core = once(core,
    "  if (title) title.value = D.title || '未命名模组';\n  if (byId('logDlg')?.open) renderLog();",
    "  if (title) title.value = D.title || '未命名模组';\n"
    "  const authorBox = byId('modAuthor');\n"
    "  if (authorBox) authorBox.value = String(D.author ?? '');\n"
    "  if (byId('logDlg')?.open) renderLog();",
    "数据载入同步")

# ── handbookPage.js（可选）──
hbp_out = None
if FILES["hbp"].exists():
    hp, pb, pc = read(FILES["hbp"])
    try:
        hp = once(hp,
            "import { uiState, toast, flattenEvents, createLazySave } from './core.js';",
            "import { uiState, toast, flattenEvents, createLazySave, moduleFileBase } from './core.js';",
            "手册导入")
        hp = once(hp, "a.download = name + '_DM模组文件.html';",
                  "a.download = moduleFileBase() + '_DM模组文件.html';", "手册文件名")
        hbp_out = (hp, pb, pc)
    except SystemExit as e:
        print("提示：手册页下载文件名未修改：", e)

backup = ROOT.parent / f"{ROOT.name}-author-backups" / time.strftime("%Y%m%d-%H%M%S")
(backup / "js").mkdir(parents=True, exist_ok=True)
shutil.copy2(FILES["html"], backup / "index.html")
shutil.copy2(FILES["core"], backup / "js" / "core.js")
write(FILES["html"], html, hb, hc)
write(FILES["core"], core, cb, cc)
if hbp_out:
    shutil.copy2(FILES["hbp"], backup / "js" / "handbookPage.js")
    write(FILES["hbp"], *hbp_out)
print("已添加作者字段，并更新导出文件名。")
print(f"备份在：{backup}")