#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
update_tour_readme.py
放在项目根目录（与 index.html 同级）运行：  python update_tour_readme.py
1) 替换 js/ui/tour.js 中的引导步骤（保留其余逻辑不变）
2) 重写 README.md
原文件会先备份为 *.bak_tour / *.bak_readme
"""
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parent

# ════════════════════════════════════════════════════════════
# 一、tour.js：替换 switchPage … STEPS 整段
# ════════════════════════════════════════════════════════════
NEW_STEPS = r'''function switchPage(tab, sub = null) {
  window.switchTab?.(tab);
  if (sub) window.switchLibTab?.(sub);
}

const workbench = () => switchPage('workbench');
const modulePage = () => switchPage('module');
const handbookPage = () => switchPage('handbook');
const replayPage = () => switchPage('replay');
const library = sub => () => switchPage('library', sub);

const STEPS = [
  {
    target: null,
    title: '👋 欢迎使用 DM 工具！',
    desc: '这是为 TRPG 桌游主持人（DM）设计的带团辅助工具，分为 <b>工作台 / 模组事项 / 对象库 / 手册 / 回放</b> 五个页面。<b>不要把整个页面共享给玩家。</b>\n\n接下来了解核心功能。随时可点击「跳过引导」或按 Esc 退出；按 N / P 可下一步 / 上一步。',
    position: 'center'
  },
  {
    target: '#modeBtn',
    title: '✏️ 编辑模式 vs 👁️ 带团模式',
    desc: '这是备团与正式带团之间的切换按钮。\n\n• <b>编辑模式</b>：新增、删除、拖拽排序，修改剧情结构与资料\n• <b>带团模式</b>：减少结构编辑入口，描述和台词点击即可复制\n• 带团时仍可调整属性、角色位置、物资归属与消耗状态、事件完成状态\n• 手册页在编辑模式下可直接改文字，带团模式下只读\n\n<b>带团模式不是完全只读，也不是玩家界面。</b>',
    position: 'bottom',
    before: workbench
  },
  {
    target: '#themeSelect',
    title: '🎨 界面风格',
    desc: '顶栏的风格下拉框可切换 <b>10 种界面风格</b>：深色 / 浅色（原版）、科技未来、霓虹赛博、简约、古风、欧美、哥特恐怖、复古打字机、魔法书。\n\n• 风格会记住，下次打开自动恢复\n• 关系图谱、回放画面会跟随风格配色\n• 手册页的排版风格是独立的，在手册页内单独选择',
    position: 'bottom',
    before: workbench
  },
  {
    target: '#dayBtn',
    title: '📅 日程推进与事件表',
    desc: '点击这里打开日程面板。\n\n• 按 Day 组织事件，勾选已完成事件\n• 编辑时可拖拽 ⠿ 排序，也可设置 Day 归属的模组事项板块\n• 「Day 结束 ▶」用于推进日程，可把未完成的顶层事件顺延到下一天\n• 日程与「模组事项」页<b>共用同一份事件数据</b>\n• 互斥分支选定后，其他分支显示「已失去」；取消该分支全部完成状态后可恢复',
    position: 'bottom',
    before: workbench
  },
  {
    target: '#playersBtn',
    title: '👥 玩家队伍设置',
    desc: '点击这里管理玩家人数、名称与代表色。\n\n• 增减玩家，修改玩家标签\n• 每位玩家有独立代表色，用于地图、日志、关系图区分\n• 玩家资料与车卡、背景、物资和关系图谱联动\n• 角色详情里可设置「棋子字」，决定地图房间卡上的显示字\n\n删除玩家前建议先导出备份。',
    position: 'bottom',
    before: workbench
  },
  {
    target: [
      '#summaryBtn',
      '#poolBtn',
      'button[onclick*="openSummary("]'
    ],
    title: '🎒 物资总览池',
    desc: '这里汇总房间物资与未分配物资。\n\n• 搜索、按道具 / 线索筛选、直接编辑\n• 把物资移动到指定房间或回到未分配池\n• 玩家持有情况会显示在每条物资上\n• 房间侧栏和玩家详情里也可点玩家标签分配、标记「已消耗」',
    position: 'bottom',
    before: workbench
  },
  {
    target: '#strip',
    title: '👥 玩家属性快捷栏',
    desc: '工作台左侧是玩家快捷栏。\n\n• 显示配置好的关键数值属性（含全局属性与专属属性）\n• <b>鼠标悬停在数值上滚动滚轮</b>，快速 ±1 并记入日志；连续同向调整会合并成一条\n• 房间下拉框用于角色定位\n• 点击卡片进入玩家详情，点 ⚙ 配置显示哪些属性',
    position: 'right',
    before: workbench
  },
  {
    target: '#npcStrip',
    title: '👾 NPC 属性快捷栏',
    desc: 'NPC 快捷栏显示被勾选的 NPC / 怪物。\n\n• 点 ⚙ 选择要显示的对象\n• 数值同样支持滚轮快速调整\n• 房间下拉框用于 NPC 定位\n• 点击卡片跳转到 NPC 档案\n\n没有勾选对象时，快捷栏为空。',
    position: 'right',
    before: workbench
  },
  {
    target: '#centerBtn',
    title: '🗺️ 地图画布',
    desc: '中央画布展示房间与角色位置。\n\n• 编辑模式下，在房间边缘点击「+」新建相邻房间\n• 拖拽空白处平移，滚轮上下移动，Shift + 滚轮左右移动\n• 点击房间打开详情侧栏，房间卡显示玩家棋子与 NPC 小圆点\n• 「⌖ 视角居中」回到地图中心',
    position: 'top-center',
    before: workbench
  },
  {
    target: '#markerBar',
    title: '📌 地图标记栏',
    desc: '用图钉提示镜子、陷阱、线索等位置。\n\n• 点击标记类型，在画布中央放置图钉，再拖到合适位置\n• 悬停图钉查看名称，点右上 ✕ 删除\n• 「＋ 自定义」创建新类型\n• 「✎ 管理」删除不需要的类型（已放置的图钉不受影响）',
    position: 'bottom',
    before: workbench
  },
  {
    target: null,
    title: '🚪 房间详情栏',
    desc: '点击任意房间卡片，右侧会打开详情栏（本步骤不自动打开）。\n\n• <b>📍 此处角色</b>：点击移入 / 移出玩家和 NPC，小圆点处可标记死亡\n• <b>🎭 实体 / 遭遇</b>：配置固定实体、属性，以及「若 / 则」触发行为\n• <b>🎒 物资池</b>：管理物资，带团时点击卡片复制描述\n• <b>🚪 门与通道</b>：双向门、敞开通道、锁门、单向门\n• <b>🔒 DM 专属内容</b>：记录幕后信息',
    position: 'center',
    before: workbench
  },
  {
    target: '#tabModule',
    title: '📑 模组事项',
    desc: '集中整理 <b>模组简介 / 真相 / 规则 / 结局线路</b> 四个板块。\n\n• <b>🗺 导图视图</b>：思维导图画布，拖空白处平移，点条目组折叠，点事件打开右侧阅读面板\n• <b>✏️ 编辑视图</b>（仅编辑模式）：按条目组 → 事件 → 子事件逐层编辑\n• 与工作台日程共用同一份事件数据',
    position: 'bottom',
    before: modulePage
  },
  {
    target: '#modTabs',
    title: '🧩 事件、条目与拖拽',
    desc: '• 每个事件含时间、描述，以及多个「<b>若 / 则</b>」条目；一个条目里可以添加多条「若」和多条「则」\n• 阅读面板里点条目复制全部「则」，点某一条「则」只复制该条\n• 描述支持 <code>{{玩家名}}</code> 自动着色\n• 拖 ⠿ 或导图节点：<b>中部=变成子事件，上 / 下沿=调整顺序</b>；条目组可拖到上方板块页签换板块\n• 「⑂ 择一」可把同级分支设为互斥\n• 阅读面板按 Esc 关闭',
    position: 'bottom',
    before: modulePage
  },
  {
    target: '#tabLibrary',
    title: '🗃️ 对象库',
    desc: '对象库集中管理角色资料：\n\n• <b>📜 玩家背景 / 车卡</b>\n• <b>👾 NPC / 怪物</b>\n• <b>🕸 关系图谱</b>\n\n列表中的角色卡可拖拽排序；详情页分三栏，每栏独立滚动，文本框会随内容自动增高。',
    position: 'bottom',
    before: workbench
  },
  {
    target: '#libTabBg',
    title: '📜 玩家背景 / 车卡',
    desc: '管理每位玩家的角色资料。\n\n• <b>模组预设栏</b>：身份背景、技能 / 道具、角色目的（注意甄别哪些可发给玩家）\n• <b>数值属性</b>：全局属性（所有玩家共有）与角色专属属性，可单独设置是否在侧栏显示\n• <b>DM 专属栏</b>：DM 备注，不发给玩家\n• 文本属性、线索 / 道具栏、所在房间、死亡标记、复制角色\n• 带团时点文本块即可复制',
    position: 'bottom',
    before: library('bg')
  },
  {
    target: '#libTabNpc',
    title: '👾 NPC / 怪物档案',
    desc: '管理 NPC 和怪物。\n\n• 搜索、按类型筛选，拖拽排序，复制 NPC\n• <b>NPC 全局属性</b>：名称与侧栏显示统一，数值各自独立；也可添加 NPC 专属属性\n• 预设对话、文本属性、DM 备注\n• <b>☁️ 云对象库</b>：从仓库 presets/npcs 导入预设 NPC / 怪物，也可把当前 NPC 导出为预设文件\n• 可标记死亡、配置在侧栏显示',
    position: 'bottom',
    before: library('npc')
  },
  {
    target: '#libTabRelation',
    title: '🕸 关系图谱',
    desc: '可视化角色关系网络。\n\n• <b>编辑模式</b>：左键从一个节点拖向另一个节点创建关系；点击连线编辑\n• <b>带团模式</b>：拖动节点调整位置\n• 关系类型：普通 / 盟友 / 敌对 / 亲属 / 秘密；单向或双向箭头\n• 右键拖动节点排布，拖空白处平移，滚轮缩放\n• 「✨ 自动布局」会生成 3 个候选并择优；Esc 可取消\n• 左侧控制节点显示，右侧维护关系列表',
    position: 'bottom',
    before: library('relation')
  },
  {
    target: '#tabHandbook',
    title: '📖 手册（DM 模组文件）',
    desc: '把整个模组排成一本可打印的 <b>DM 模组文件</b>。\n\n• 章节：模组事项 → 地图与场景 → 玩家角色 → NPC／怪物 → 关系图谱，附静态平面图、关系图与结局路线图\n• <b>编辑模式下点文字直接修改</b>，实时写回模组数据\n• 正文：行首 <b>*</b> = DM 提示红框；行首 <b>#</b> / <b>##</b> / <b>###</b> = 小标题\n• 纸张 B5 / A4，6 种排版风格，左侧目录可筛选跳转\n• 「🔢 场景排序」只改手册里的场景序号，不影响地图\n• 「导出包含 DM 内容」取消后仍可能剧透，发放前请人工审查\n• 「👥 玩家发放版」生成不含 DM 内容的玩家文件，需分别发放',
    position: 'bottom',
    before: handbookPage
  },
  {
    target: '#tabReplay',
    title: '🎬 回放工作室',
    desc: '把带团日志变成可播放的回放。\n\n• 「从原始日志生成副本」：副本<b>独立保存</b>，不改原始记录，也不联机同步\n• 播放 / 单步 / 拖进度条，0.5×～4× 倍速，镜头可跟踪角色\n• 右侧编辑每条日志的文字、时长、颜色与状态变化，可新增文字条目、调整顺序\n• 「导出回放存档」备份副本；「导出视频」实时录制无声 WebM / MP4，录制时请保持页面在前台\n• 回放存档与模组备份不能互相导入',
    position: 'bottom',
    before: replayPage
  },
  {
    target: null,
    title: '🎉 引导完成！',
    desc: '你已了解主要操作。\n\n• 数据保存在当前浏览器中，请定期<b>导出备份</b>（文件名为「模组名by作者」）\n• 📦 模组库可载入预制内容，载入前先备份\n• 📜 日志可按类型筛选、复制；回放依赖这些记录\n• 联机会同步完整存档，仅邀请共同主持的 DM；同时编辑可能互相覆盖\n• 顶栏「❓ 使用引导」可重新查看\n\n祝带团顺利！🎲',
    position: 'center'
  }
];
'''

def patch_tour():
    path = ROOT / 'js' / 'ui' / 'tour.js'
    if not path.exists():
        print('✗ 找不到', path)
        return
    text = path.read_text(encoding='utf-8')
    start = text.find('function switchPage(')
    end = text.find('const STORAGE_KEY')
    if start < 0 or end < 0 or end < start:
        print('✗ tour.js 结构与预期不符，未修改')
        return
    shutil.copy2(path, path.with_suffix('.js.bak_tour'))
    text = text[:start] + NEW_STEPS + '\n' + text[end:]
    path.write_text(text, encoding='utf-8')
    print('✓ 已更新', path)


# ════════════════════════════════════════════════════════════
# 二、README.md
# ════════════════════════════════════════════════════════════
README = r'''# 🎲 House-DM · TRPG 模组 DM 工作台

一个运行在**纯浏览器**里的 TRPG（桌面角色扮演游戏）DM 辅助工具。无需安装、无需服务器，打开即用。

> 🔗 在线访问：[https://lcmdyc.github.io/House-DM](https://lcmdyc.github.io/House-DM)
>
> 🔗 最新功能测试版：[https://rawcdn.githack.com/lcmdyc/House-DM/backup-latest/index.html](https://rawcdn.githack.com/lcmdyc/House-DM/backup-latest/index.html)

---

## ✨ 功能总览

页面分为五个页签：**🎲 工作台 / 📑 模组事项 / 🗃️ 对象库 / 📖 手册 / 🎬 回放**。

### 🎲 工作台

| 功能 | 说明 |
|---|---|
| ✏️ / 👁️ 双模式 | **编辑模式**用于备团；**带团模式**减少结构编辑入口，文本块点击即可复制台词 |
| 🗺️ 地图画布 | 自由绘制房间，拖拽平移、滚轮移动（Shift+滚轮横移）；编辑模式下悬停边缘点「+」新建相邻房间 |
| 📌 地图标记 | 可拖拽图钉（镜子/陷阱/线索等），支持自定义与管理标记类型 |
| 🚪 房间侧栏 | 此处角色、实体/遭遇、物资池、门与通道（双向/敞开/锁门/单向）、DM 专属内容 |
| 🎭 实体/遭遇 | 房间固定实体，配置属性与「若/则」触发行为，带团时点击复制 |
| 👥 玩家快捷栏 | 左侧常驻玩家属性卡，**悬停数值滚轮 ±1**，自动记入日志，连续同向调整合并为一条 |
| 👾 NPC 快捷栏 | 勾选要显示的 NPC / 怪物，同样支持滚轮调整 |
| 📅 日程推进 | 按 Day 组织事件，拖拽排序、勾选完成、互斥分支、未完成事件顺延 |
| 🎒 物资总览 | 全局物资池，搜索/筛选，移动到房间，分配归属，标记消耗 |
| 📜 运行日志 | 记录属性变化、移动、物资、日程，按类型筛选与复制 |

### 📑 模组事项

| 功能 | 说明 |
|---|---|
| 四个板块 | 模组简介 / 模组真相 / 模组规则 / 结局线路 |
| 🗺 导图视图 | 思维导图画布，拖拽平移，条目组可折叠；点击事件打开右侧阅读面板 |
| ✏️ 编辑视图 | 条目组 → 事件 → 子事件逐层编辑，文本框随内容自动增高 |
| 若 / 则条目 | 每个事件可有多个条目，每个条目可含多条「若」「则」；阅读时点击复制「则」 |
| 拖拽 | 拖 ⠿ 或导图节点：中部变子事件，上/下沿调整顺序；条目组可拖到板块页签换板块；条目可跨事件拖动 |
| 互斥分支 | 「⑂ 择一」后，选定一个分支，其余显示「已失去」 |
| 文本着色 | 描述中的 `{{玩家名}}` 自动显示为玩家代表色 |

事件数据与工作台日程**共用同一份**。

### 🗃️ 对象库

| 功能 | 说明 |
|---|---|
| 📜 玩家背景/车卡 | 三栏详情：模组预设（身份/技能/目的）、数值属性（全局 + 专属）、DM 专属、文本属性、线索/道具栏；可设置地图「棋子字」 |
| 👾 NPC/怪物 | 搜索、类型筛选、拖拽排序、复制；**NPC 全局属性**（名称与侧栏显示统一、数值独立）与专属属性；预设对话 |
| ☁️ 云对象库 | 从仓库 `presets/npcs/` 导入预设 NPC/怪物；可把当前 NPC 导出为预设文件 |
| 🕸 关系图谱 | Canvas 关系网络：5 种关系类型、单/双向箭头、拖拽连线、自动布局（3 候选择优）、缩放平移 |

### 📖 手册（DM 模组文件）

| 功能 | 说明 |
|---|---|
| 一本可打印的 DM 文件 | 模组事项 → 地图与场景 → 玩家角色 → NPC/怪物 → 关系图谱；含静态平面图、关系图、结局路线图 |
| 文档即编辑器 | 编辑模式下点文字直接修改，实时写回存档；带团模式只读 |
| 正文标记 | 行首 `*` = DM 提示红框；行首 `#` / `##` / `###` = 小标题 |
| 纸张与风格 | B5 / A4；简约、科技未来、古风、欧美、哥特恐怖、复古打字机 |
| 目录导航 | 左侧目录可筛选、点击跳转、随滚动高亮 |
| 场景排序 | 拖拽调整手册内的场景序号，不影响地图 |
| 导出 | 🖨 打印 / PDF、⬇ 下载 HTML；「👥 玩家发放版」生成不含 DM 内容的玩家文件 |

> ⚠️ 取消「导出包含 DM 内容」后仍可能含剧透，发放前请人工审查。

### 🎬 回放工作室

| 功能 | 说明 |
|---|---|
| 独立副本 | 「从原始日志生成副本」，副本独立保存，不改原始记录，不联机同步 |
| 播放控制 | 播放/暂停、单步、进度条、0.5×～4× 倍速、镜头跟踪角色 |
| 编辑条目 | 修改文字、类型、Day、时长、颜色、跟踪角色与状态变化，新增/删除/调序，带引用检查 |
| 导出 | 回放存档（JSON）；实时录制无声视频（WebM/MP4，720p/1080p，录制时请保持前台） |

> 回放存档与模组备份格式不同，不能互相导入。

### 🛠️ 其他工具

| 功能 | 说明 |
|---|---|
| 🎨 界面风格 | 10 种：深色/浅色（原版）、科技未来、霓虹赛博、简约、古风、欧美、哥特恐怖、复古打字机、魔法书 |
| 📦 模组库 | 在线浏览并一键载入预制模组（载入会覆盖当前数据） |
| 🔗 多人协作 | 基于 PeerJS 的 P2P 同步，复制邀请链接给共同主持的 DM |
| ❓ 新手引导 | 交互式引导，首次访问自动触发；Esc 退出，N/P 前后切换；可从顶栏重新查看 |
| 💾 备份/导入 | 导出 JSON（文件名为「模组名by作者」），可导入恢复；支持重置 |

---

## 📁 项目结构

```
House-DM/
├── index.html                 # 主页面（所有弹窗内联）
├── css/
│   ├── base.css               # 变量、reset、按钮/表单、布局、弹窗、日志、杂项
│   ├── workbench.css          # 地图、标记、玩家/NPC 快捷栏、物资/日程卡片
│   ├── library.css            # 玩家背景、NPC 档案、统一详情面板、关系图谱
│   ├── pages.css              # 模组事项、回放、新手引导、宽屏约束与编辑视图
│   ├── theme-light.css        # 浅色主题细节
│   ├── theme-dark.css         # 深色主题细节
│   └── theme-common.css       # 通用修正 + 非原版风格（color-mix）覆盖
├── js/
│   ├── app.js                 # 入口：明确的初始化流程，兼容旧内联调用
│   ├── core.js                # 保存、日志、页签、模式切换、导入导出、模组库
│   ├── p2p.js                 # PeerJS 多人协作
│   ├── base/
│   │   ├── data.js            # 数据工厂、存档迁移、本地存储、查询函数
│   │   ├── state.js           # 界面临时状态、事件树/互斥分支
│   │   ├── utils.js           # 公共工具、toast/复制、NPC 全局属性同步
│   │   └── entries.js         # 「若/则」多条目工具
│   ├── workbench/
│   │   ├── map.js             # 地图渲染、平移、房间与门
│   │   ├── marker.js          # 地图标记
│   │   ├── side.js            # 房间侧栏、实体侧栏、物资
│   │   ├── schedule.js        # 日程
│   │   └── pool.js            # 物资总览
│   ├── modpage/
│   │   ├── items.js           # 导图、编辑视图、阅读面板
│   │   └── drag.js            # 导图/编辑视图拖拽
│   ├── library/
│   │   ├── players.js         # 玩家快捷栏与资料库
│   │   ├── npc.js             # NPC 快捷栏与档案
│   │   ├── presets.js         # 云对象库
│   │   ├── relation.js        # 关系图谱
│   │   └── relation-layout.js # 自动布局
│   ├── handbook/
│   │   ├── page.js            # 手册页（可编辑文档）
│   │   ├── dialog.js          # 玩家发放版 / 旧导出弹窗
│   │   └── dialog-css.js      # 打印样式
│   ├── replay/
│   │   ├── model.js           # 回放数据格式、校验、状态记录
│   │   └── studio.js          # 回放工作室与视频录制
│   └── ui/
│       ├── attributes.js      # 属性展示/编辑组件与滚轮调整
│       ├── character.js       # 角色卡片、详情模板
│       ├── autosize.js        # 文本框自动高度
│       ├── pan.js             # 画布平移工具
│       ├── theme.js           # 界面风格
│       └── tour.js            # 新手引导
├── modules/                   # 模组库（index.json + *.json）
└── presets/npcs/              # 云对象库预设（index.json + *.json）
```

---

## 💾 数据说明

- 所有数据保存在浏览器 `localStorage`（键名 `trpg_module_v1`）；回放副本单独保存（`house_dm_replay_draft_v3`）
- **清除浏览器数据会导致丢失**，请定期「💾 导出备份」
- 若本地存档读取失败，程序会**阻止自动覆盖**，请先保留原数据再显式导入或重置
- 存档含自动迁移逻辑，旧版存档可直接兼容

---

## 📦 模组库

点击顶栏「📦 模组库」，浏览并「⬇️ 载入此模组」。

> ⚠️ 载入会覆盖当前数据，请先导出备份。

### 提交新模组

1. 「💾 导出备份」得到 `xxx.json`
2. 上传到仓库 `modules/`
3. 在 `modules/index.json` 追加：

```json
{
"name": "模组名称",
"desc": "简介",
"players": "3-5人",
"duration": "约3小时",
"tags": ["恐怖", "解谜"],
"file": "modules/xxx.json",
"author": "作者名",
"version": "1.0"
}
```

## ☁️ 云对象库（NPC 预设）

1. 在 NPC 档案选中对象，点「☁️ 云对象库 → ⬆ 导出选中NPC为预设」，得到 `名称.json`，同时复制 index 条目
2. 将文件放入 `presets/npcs/`，并把条目加入 `presets/npcs/index.json`
3. 其他人打开云对象库即可搜索并导入

---

## 🔗 多人协作

1. 点「🔗 启动多人协作」，复制邀请链接
2. 共同主持的 DM 打开链接，加入者会载入房主存档
3. 基于 [PeerJS](https://peerjs.com/)，纯 P2P

> ⚠️ 协作同步的是**完整 DM 存档**，不要把链接发给玩家；同时编辑可能互相覆盖。

---

## 🚀 本地运行

```bash
npx serve .
# 或
python -m http.server 5500
```

直接双击 `index.html` 会因浏览器安全策略导致 ES Module 加载失败，**必须通过 HTTP 服务访问**。
'''

def write_readme():
    path = ROOT / 'README.md'
    if path.exists():
        shutil.copy2(path, path.with_suffix('.md.bak_readme'))
    path.write_text(README, encoding='utf-8')
    print('✓ 已更新', path)


if __name__ == '__main__':
    patch_tour()
    write_readme()
    print('完成。刷新页面后，点击顶栏「❓ 使用引导」查看新版引导。')