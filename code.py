#!/usr/bin/env python3
"""修复手册场景排序 hbRoomOrder：
1. data.js  : migrate() 校验/去重/清理失效 ID；新增共享 hbOrderedRooms()/hbOrderAdd()
2. page.js  : 删除重复实现，改用共享函数
3. dialog.js: 删除重复实现，改用共享函数
4. map.js   : 新增房间时写入排序数组；删除房间时清理 ID
用法：在项目根目录运行  python fix_hb_room_order.py
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if not (ROOT / "js").is_dir():
    ROOT = Path.cwd()
if not (ROOT / "js").is_dir():
    sys.exit("找不到 js 目录，请把脚本放在项目根目录运行")


def load(rel):
    p = ROOT / rel
    raw = p.read_text(encoding="utf-8", newline="")
    crlf = "\r\n" in raw
    return p, raw.replace("\r\n", "\n"), crlf


def save(p, text, crlf):
    if crlf:
        text = text.replace("\n", "\r\n")
    p.write_text(text, encoding="utf-8", newline="")


def replace_once(text, old, new, label, count=1):
    n = text.count(old)
    if n != count:
        sys.exit(f"[失败] {label}：期望匹配 {count} 处，实际 {n} 处")
    return text.replace(old, new)


# ───────────── data.js ─────────────
p, t, crlf = load("js/base/data.js")
if "hbOrderedRooms" in t:
    print("data.js 已修复，跳过")
else:
    t = replace_once(
        t,
        "    room.x = numberOr(room.x);\n    room.y = numberOr(room.y);\n  });\n",
        "    room.x = numberOr(room.x);\n    room.y = numberOr(room.y);\n  });\n"
        "\n"
        "  // 手册场景排序：去重，只保留仍存在的房间 ID\n"
        "  {\n"
        "    const roomIds = new Set(rooms.map(room => String(room.id)));\n"
        "    data.hbRoomOrder = [...new Set(\n"
        "      (Array.isArray(data.hbRoomOrder) ? data.hbRoomOrder : []).map(String)\n"
        "    )].filter(id => roomIds.has(id));\n"
        "  }\n",
        "data.js migrate",
    )
    t = t.rstrip("\n") + """

// ── 手册场景排序（共享：手册页与导出弹窗共用）──────────────
// 只影响手册里的序号与顺序，不改房间坐标。
export function hbOrderedRooms() {
const base = D.rooms.slice().sort((a, b) => a.y - b.y || a.x - b.x);
const saved = Array.isArray(D.hbRoomOrder) ? D.hbRoomOrder.map(String) : [];
if (!saved.length) return base;
const rank = new Map(saved.map((id, i) => [id, i]));
const known = base.filter(r => rank.has(String(r.id)))
  .sort((a, b) => rank.get(String(a.id)) - rank.get(String(b.id)));
return [...known, ...base.filter(r => !rank.has(String(r.id)))];
}

// 已有自定义排序时，新房间追加到末尾并记录，保证顺序确定。
export function hbOrderAdd(id) {
if (!Array.isArray(D.hbRoomOrder) || !D.hbRoomOrder.length) return;
const key = String(id);
if (!D.hbRoomOrder.map(String).includes(key)) D.hbRoomOrder.push(key);
}
"""
    save(p, t, crlf)
    print("data.js 已修复")


# ───────────── page.js ─────────────
p, t, crlf = load("js/handbook/page.js")
if "const hbpOrderedRooms = hbOrderedRooms" in t:
    print("page.js 已修复，跳过")
else:
    t = replace_once(
        t,
        "MOD_SECTIONS, SIDES, DOOR_T, doorSym } from '../base/data.js';",
        "MOD_SECTIONS, SIDES, DOOR_T, doorSym, hbOrderedRooms } from '../base/data.js';",
        "page.js import",
    )
    t, n = re.subn(
        r"function hbpOrderedRooms\(\) \{.*?\n\}\n",
        "const hbpOrderedRooms = hbOrderedRooms;\n",
        t, count=1, flags=re.S,
    )
    if n != 1:
        sys.exit("[失败] page.js：找不到 hbpOrderedRooms 函数")
    save(p, t, crlf)
    print("page.js 已修复")


# ───────────── dialog.js ─────────────
p, t, crlf = load("js/handbook/dialog.js")
if "hbOrderedRooms }" in t or "hbOrderedRooms\n}" in t:
    print("dialog.js 已修复，跳过")
else:
    t = replace_once(
        t,
        "cardUsed, isGot\n} from '../base/data.js';",
        "cardUsed, isGot, hbOrderedRooms\n} from '../base/data.js';",
        "dialog.js import",
    )
    t, n = re.subn(
        r"function hbOrderedRooms\(\) \{.*?\n\}\n\n?",
        "",
        t, count=1, flags=re.S,
    )
    if n != 1:
        sys.exit("[失败] dialog.js：找不到 hbOrderedRooms 函数")
    save(p, t, crlf)
    print("dialog.js 已修复")


# ───────────── map.js ─────────────
p, t, crlf = load("js/workbench/map.js")
if "hbOrderAdd" in t:
    print("map.js 已修复，跳过")
else:
    t = replace_once(
        t,
        "doorSym, blankRoom, playersIn, esc, isGot\n} from '../base/data.js';",
        "doorSym, blankRoom, playersIn, esc, isGot, hbOrderAdd\n} from '../base/data.js';",
        "map.js import",
    )
    t = replace_once(
        t,
        "D.rooms.push(value);",
        "D.rooms.push(value);\n  hbOrderAdd(value.id);",
        "map.js addFirst/addRoom",
        count=2,
    )
    t = replace_once(
        t,
        "  D.rooms.splice(D.rooms.indexOf(value), 1);\n",
        "  D.rooms.splice(D.rooms.indexOf(value), 1);\n"
        "  if (Array.isArray(D.hbRoomOrder)) {\n"
        "    D.hbRoomOrder = D.hbRoomOrder.filter(\n"
        "      roomId => String(roomId) !== String(value.id)\n"
        "    );\n"
        "  }\n",
        "map.js delRoom",
    )
    save(p, t, crlf)
    print("map.js 已修复")

print("\n全部完成。请强制刷新页面（Ctrl+F5）后测试。")