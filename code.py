#!/usr/bin/env python3
# HOUSE_DM_ENTITY_NO_PREFIX_V1
# 去掉手册「固定实体／遭遇」标题里的【NPC】/【TRAP】等类别前缀。
# 在项目根目录运行；先校验锚点，数量不对则不写任何文件；可重复运行。
import sys
from pathlib import Path

def find_root():
    for p in [Path.cwd(), *Path.cwd().parents]:
        if (p / "js").is_dir():
            return p
    sys.exit("未找到含 js/ 的目录，请在项目根目录运行")

PATCHES = [
    (
        "js/handbook/page.js",
        "<h4 class=\"hbp-h4\">【' + esc(CAT[e.category] || e.category || '') + '】' +",
        "<h4 class=\"hbp-h4\">' + /* HOUSE_DM_ENTITY_NO_PREFIX_V1 */",
    ),
    (
        "js/handbook/dialog.js",
        "<span>【${esc(text(entity.category || 'npc').toUpperCase())}】${esc(entity.name)}</span>",
        "<span>${esc(entity.name)}</span><!-- HOUSE_DM_ENTITY_NO_PREFIX_V1 -->",
    ),
]

def main():
    root = find_root()
    plan, done = [], []
    for rel, old, new in PATCHES:
        path = root / rel
        if not path.exists():
            sys.exit(f"缺少文件：{rel}")
        raw = path.read_bytes().decode("utf-8")   # 保留原换行风格
        n_old, n_new = raw.count(old), raw.count(new)
        if n_old == 0 and n_new >= 1:
            done.append(rel)
            continue
        if n_old != 1:
            sys.exit(f"锚点数量异常（{rel}：期望 1，实际 {n_old}），未写入任何文件")
        plan.append((path, rel, raw.replace(old, new)))

    for path, rel, text in plan:
        path.write_bytes(text.encode("utf-8"))
    for rel in done:
        print(f"已是新版，跳过：{rel}")
    for _, rel, _ in plan:
        print(f"已修改：{rel}")
    if not plan:
        print("无需改动")

if __name__ == "__main__":
    main()