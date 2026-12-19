#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
HOUSE_DM_EXPORT_WORD_V2 — 修复导出 Word 看不到图片
只修改 js/handbook/page.js（需先应用过 HOUSE_DM_EXPORT_WORD_V1）。先校验后写入；可重复运行。
"""
import sys
from pathlib import Path

MARK = "HOUSE_DM_EXPORT_WORD_V2"

EDITS = [
    ("const parts = [];",
     "const parts = [];" + "{EOL}" + "    let failed = 0; // " + MARK),
    ("const name = 'file:///C:/hdm/fig' + (i + 1) + '.png';",
     "const name = 'fig' + (i + 1) + '.png';"),
    ("console.warn('[word] 图像转换失败：', error);",
     "failed++;{EOL}        console.warn('[word] 图像转换失败：', error);"),
    ("const [pw, ph] = paper === 'a4'",
     "if (failed) toast('有 ' + failed + ' 张图转换失败，详见控制台');{EOL}    const [pw, ph] = paper === 'a4'"),
    ("'Content-Location: ' + part.name",
     "'Content-Location: file:///C:/hdm/' + part.name"),
]


def main():
    cwd = Path.cwd()
    path = next((c / "js" / "handbook" / "page.js"
                 for c in [cwd] + sorted(p for p in cwd.iterdir() if p.is_dir())
                 if (c / "js" / "handbook" / "page.js").is_file()), None)
    if not path:
        sys.exit("错误：找不到 js/handbook/page.js")
    with open(path, "r", encoding="utf-8", newline="") as f:
        text = f.read()
    if MARK in text:
        print("无需改动（已应用过）。")
        return
    if "HOUSE_DM_EXPORT_WORD_V1" not in text:
        sys.exit("校验失败：请先应用导出 Word 的脚本。")
    eol = "\r\n" if "\r\n" in text else "\n"
    for old, new in EDITS:
        n = text.count(old)
        if n != 1:
            sys.exit(f"校验失败，未写入任何文件：锚点出现 {n} 次，预期 1 次：{old!r}")
    for old, new in EDITS:
        text = text.replace(old, new.replace("{EOL}", eol))
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)
    print("已改动：\n  -", path.relative_to(path.parents[2]))


if __name__ == "__main__":
    main()