#!/usr/bin/env python3
# HOUSE_DM_DEFAULT_SKIN_V1 — 默认风格改为古典欧美，并去掉风格名称里的括号说明
# 在项目根目录运行：python patch_default_skin.py
import sys
from pathlib import Path

MARK = 'HOUSE_DM_DEFAULT_SKIN_V1'
REL = 'js/ui/theme.js'

def find_root():
    for base in [Path.cwd(), *Path.cwd().iterdir()]:
        if base.is_dir() and (base / 'js' / 'ui' / 'theme.js').exists():
            return base
    sys.exit('未找到含 js/ui/theme.js 的目录，请在项目根目录运行')

EDITS = [
    ("name: '🌲 森系暗夜（默认）'", "name: '🌲 森系暗夜'"),
    ("name: '🌿 森系纸面（浅色）'", "name: '🌿 森系纸面'"),
    ("let current = 'dark';",
     "// HOUSE_DM_DEFAULT_SKIN_V1：首次打开（无本地记录）时使用的风格\n"
     "const DEFAULT_SKIN = 'western';\n"
     "let current = DEFAULT_SKIN;"),
    ("return Object.hasOwn(SKINS, mapped) ? mapped : 'dark';",
     "return Object.hasOwn(SKINS, mapped) ? mapped : DEFAULT_SKIN;"),
    ("let stored = 'dark';", "let stored = DEFAULT_SKIN;"),
]

def main():
    root = find_root()
    path = root / REL
    raw = path.read_bytes().decode('utf-8')
    eol = '\r\n' if '\r\n' in raw else '\n'
    src = raw.replace('\r\n', '\n')

    if MARK in src:
        print(f'跳过（已修复）：{REL}')
        return

    for anchor, _ in EDITS:
        n = src.count(anchor)
        if n != 1:
            sys.exit(f'锚点数量异常（{n}）：{anchor}\n未写入任何文件')

    for anchor, repl in EDITS:
        src = src.replace(anchor, repl, 1)

    path.write_bytes(src.replace('\n', eol).encode('utf-8'))
    print(f'改动文件：{REL}')

if __name__ == '__main__':
    main()