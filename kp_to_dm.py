#!/usr/bin/env python3
"""手册：把「模组真相」放到「模组规则」之前。
修改 js/handbook/page.js 与 js/handbook/dialog.js。
运行：python truth_before_rules.py   （放在项目根目录）
"""
import re, sys, shutil, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PAGE = ROOT / "js/handbook/page.js"
DLG = ROOT / "js/handbook/dialog.js"

def read(p):
    raw = p.read_bytes().decode("utf-8")
    bom = raw.startswith("\ufeff")
    raw = raw[1:] if bom else raw
    return raw.replace("\r\n", "\n"), bom, "\r\n" in raw

def write(p, text, bom, crlf):
    if crlf:
        text = text.replace("\n", "\r\n")
    p.write_bytes((("\ufeff" if bom else "") + text).encode("utf-8"))

for p in (PAGE, DLG):
    if not p.exists():
        sys.exit(f"找不到 {p.relative_to(ROOT)}，请把脚本放在项目根目录。")

page, pb, pc = read(PAGE)
dlg, db, dc = read(DLG)

page_new, n1 = re.subn(
    r"\['intro',\s*'rules',\s*'truth',\s*'endings'\]",
    "['intro', 'truth', 'rules', 'endings']", page)
if n1 != 1:
    sys.exit(f"page.js 匹配 {n1} 处（应为 1），未写入任何文件。")

pattern = re.compile(
    r"\['intro',\s*'模组简介'\],\s*"
    r"\['rules',\s*'模组规则'\],\s*"
    r"\.\.\.\(options\.dm \? \[\s*"
    r"\['truth',\s*'模组真相'\],\s*"
    r"\['endings',\s*'结局线路'\]\s*"
    r"\] : \[\]\),")
replacement = (
    "['intro', '模组简介'],\n"
    "    ...(options.dm ? [['truth', '模组真相']] : []),\n"
    "    ['rules', '模组规则'],\n"
    "    ...(options.dm ? [['endings', '结局线路']] : []),")
dlg_new, n2 = pattern.subn(replacement, dlg)
if n2 != 1:
    sys.exit(f"dialog.js 匹配 {n2} 处（应为 1），未写入任何文件。")

stamp = time.strftime("%Y%m%d-%H%M%S")
backup = ROOT.parent / f"{ROOT.name}-truth-backups" / stamp
backup.mkdir(parents=True)
shutil.copy2(PAGE, backup / "page.js")
shutil.copy2(DLG, backup / "dialog.js")

write(PAGE, page_new, pb, pc)
write(DLG, dlg_new, db, dc)
print("完成。备份在：", backup)