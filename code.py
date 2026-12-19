#!/usr/bin/env python3
"""HOUSE_DM_ENT_MARK_V1
「当／则」标签改为三角符号：当 = ▼（向下），则 = ▶（向右）。
- 新增共用常量 ENT_MARK（js/base/entries.js），各界面统一引用
- 只改显示，不改存档字段 cond / result
在项目根目录运行：python ent_mark_triangles.py
规则：先校验全部锚点，数量不对就报错退出且不写任何文件；幂等；保留换行风格。
"""
import sys
from pathlib import Path

# (相对 js/ 的文件, 旧文本, 新文本)
EDITS = [
    # ── 共用常量 ──
    ("base/entries.js",
     "const KEYS = { cond: 'conds', result: 'results' };",
     "const KEYS = { cond: 'conds', result: 'results' };\n"
     "\n"
     "// HOUSE_DM_ENT_MARK_V1 —「当／则」的显示符号（只影响界面，不影响存档）\n"
     "// ▶ 后加 U+FE0E，防止部分系统把它渲染成彩色 emoji\n"
     "export const ENT_MARK = { cond: '\\u25BC', result: '\\u25B6\\uFE0E' };"),

    # ── 手册页 ──
    ("handbook/page.js",
     "import { listOf, setList } from '../base/entries.js';",
     "import { listOf, setList, ENT_MARK } from '../base/entries.js';"),
    ("handbook/page.js",
     "(cond ? '当' : '则') + '</b>'",
     "(cond ? ENT_MARK.cond : ENT_MARK.result) + '</b>'"),

    # ── 模组事项页（阅读 / 编辑） ──
    ("modpage/items.js",
     "import { listOf, setList } from '../base/entries.js';",
     "import { listOf, setList, ENT_MARK } from '../base/entries.js';"),
    ("modpage/items.js",
     '<span class="rd-ent-tag cond">当</span>',
     '<span class="rd-ent-tag cond" title="当">${ENT_MARK.cond}</span>'),
    ("modpage/items.js",
     '<span class="rd-ent-tag result">则</span>',
     '<span class="rd-ent-tag result" title="则">${ENT_MARK.result}</span>'),
    ("modpage/items.js",
     '<span class="ent-tag ${kind}">${label}</span>',
     '<span class="ent-tag ${kind}" title="${label}">${ENT_MARK[kind]}</span>'),

    # ── 工作台实体侧栏 ──
    ("workbench/side.js",
     "const byId = id => document.getElementById(id);",
     "import { ENT_MARK } from '../base/entries.js';\n"
     "const byId = id => document.getElementById(id);"),
    ("workbench/side.js",
     '<b class="oc-tag cond">当</b>',
     '<b class="oc-tag cond" title="当">${ENT_MARK.cond}</b>'),
    ("workbench/side.js",
     '<b class="oc-tag result">则</b>',
     '<b class="oc-tag result" title="则">${ENT_MARK.result}</b>'),
    ("workbench/side.js",
     '<label class="out-lab cond">当</label>',
     '<label class="out-lab cond" title="当">${ENT_MARK.cond}</label>'),
    ("workbench/side.js",
     '<label class="out-lab result">则</label>',
     '<label class="out-lab result" title="则">${ENT_MARK.result}</label>'),

    # ── 日程弹窗 ──
    ("workbench/schedule.js",
     "const byId = id => document.getElementById(id);",
     "import { ENT_MARK } from '../base/entries.js';\n"
     "const byId = id => document.getElementById(id);"),
    ("workbench/schedule.js",
     "【当】${parseText(esc(entry.cond))}",
     "${ENT_MARK.cond} ${parseText(esc(entry.cond))}"),
    ("workbench/schedule.js",
     "【则】${parseText(esc(entry.result))}",
     "${ENT_MARK.result} ${parseText(esc(entry.result))}"),

    # ── 旧导出弹窗 / 玩家发放版 ──
    ("handbook/dialog.js",
     "import { listOf } from '../base/entries.js';",
     "import { listOf, ENT_MARK } from '../base/entries.js';"),
    ("handbook/dialog.js",
     "<b>【${label}】</b>",
     "<b>${label === '当' ? ENT_MARK.cond : ENT_MARK.result}</b>"),
]


def find_js_dir() -> Path:
    for base in [Path(".")] + [p for p in Path(".").iterdir() if p.is_dir()]:
        if (base / "js" / "base" / "entries.js").is_file():
            return base / "js"
    sys.exit("未找到 js/base/entries.js，请在项目根目录运行")


def main():
    js = find_js_dir()
    texts, crlf = {}, {}

    def load(rel):
        if rel not in texts:
            raw = (js / rel).read_bytes().decode("utf-8")
            crlf[rel] = "\r\n" in raw
            texts[rel] = raw.replace("\r\n", "\n")
        return texts[rel]

    plan = []
    for rel, old, new in EDITS:
        t = load(rel)
        if new in t:
            continue                      # 已应用
        n = t.count(old)
        if n != 1:
            sys.exit(f"[{rel}] 锚点匹配 {n} 处（应为 1）：{old[:50]!r}；未写入任何文件")
        plan.append((rel, old, new))

    if not plan:
        print("已全部应用，无需改动")
        return

    changed = set()
    for rel, old, new in plan:
        texts[rel] = texts[rel].replace(old, new, 1)
        changed.add(rel)

    for rel in sorted(changed):
        out = texts[rel].replace("\n", "\r\n") if crlf[rel] else texts[rel]
        (js / rel).write_bytes(out.encode("utf-8"))
        print("已修改：", js / rel)


if __name__ == "__main__":
    main()