#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
code.py — 将工作台侧栏（玩家属性 / NPC属性）改为一行 3 项数据，并防止长属性名折行撑高卡片
放在项目根目录（与 index.html 同级）运行：
    python code.py
"""

import re
import sys
from pathlib import Path

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

ROOT = Path(__file__).resolve().parent

PATCH_MARKER = '/* HOUSE_DM_STRIP_3COL_V1 */'

STRIP_3COL_CSS = """
/* HOUSE_DM_STRIP_3COL_V1 */
/* 玩家与 NPC 快捷栏：统一一行 3 项属性，单行省略不折行，大幅降低卡片纵向高度 */
#strip .sthead,
#npcStrip .sthead {
  width: 168px;
}

.pc,
.nc,
.npc-strip-empty {
  width: 168px;
}

.pc .pn-row select.prm {
  width: 56px;
}

:is(.pc, .nc) .as {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 2px 5px;
  font-size: 10.5px;
  margin-top: 2px;
}

:is(.pc, .nc) .as span {
  min-width: 0;
  gap: 2px;
  padding: 1px 2px;
  white-space: nowrap;
}

:is(.pc, .nc) .as span > i {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-style: normal;
}

:is(.pc, .nc) .as span > b {
  flex: none;
  font-variant-numeric: tabular-nums;
}
"""


def patch_workbench_css():
    path = ROOT / 'css' / 'workbench.css'
    if not path.exists():
        raise FileNotFoundError(f'找不到 {path}')

    src = path.read_text(encoding='utf-8').replace('\r\n', '\n')

    # 若此前打过同标记补丁，先替换更新，保证脚本可重复执行（幂等）
    if PATCH_MARKER in src:
        src = src[:src.index(PATCH_MARKER)].rstrip() + '\n' + STRIP_3COL_CSS.lstrip('\n')
    else:
        src = src.rstrip() + '\n\n' + STRIP_3COL_CSS.lstrip('\n')

    path.write_text(src, encoding='utf-8', newline='\n')
    print('✓ 已更新 css/workbench.css（侧栏一行 3 项属性 + 防折行截断）')


def bump_css_cache_version():
    """更新 index.html 中 workbench.css 的查询参数，避免浏览器缓存旧样式"""
    html_path = ROOT / 'index.html'
    if not html_path.exists():
        return
    html = html_path.read_text(encoding='utf-8').replace('\r\n', '\n')
    updated = re.sub(
        r'href="css/workbench\.css(?:\?[^"]*)?"',
        'href="css/workbench.css?v=strip-3col-1"',
        html
    )
    if updated != html:
        html_path.write_text(updated, encoding='utf-8', newline='\n')
        print('✓ 已刷新 index.html 中 workbench.css 的缓存版本号')


if __name__ == '__main__':
    patch_workbench_css()
    bump_css_cache_version()
    print('\n🎉 修改完成！刷新浏览器页面即可看到一行 3 项的紧凑侧栏效果。')