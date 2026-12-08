// js/tour.js — 新手引导、可取消步骤任务与视口定位
// 保留现有 CSS、全局入口及 ES Module 导出接口。

function switchPage(tab, sub = null) {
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
    desc: '顶栏的风格下拉框可切换 <b>10 种界面风格</b>：深色 / 浅色（原版）、科技未来、霓虹赛博、简约、古风、欧美、哥特恐怖、复古打字机、魔法书。\n\n• 风格会记住，下次打开自动恢复\n• 关系图谱、回放画面会跟随风格配色\n• 手册页默认「🔗 跟随界面风格」自动同步同系书稿排版与 ZeoSeven 字体，也可在手册页内单独锁定某一种印刷风格',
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
    desc: '把整个模组排成一本可打印的 <b>DM 模组文件</b>。\n\n• 章节：模组事项 → 地图与场景 → 玩家角色 → NPC／怪物 → 关系图谱，附静态平面图、关系图与结局路线图\n• <b>编辑模式下点文字直接修改</b>，实时写回模组数据\n• 正文：行首 <b>*</b> = DM 提示红框；行首 <b>#</b> / <b>##</b> / <b>###</b> = 小标题\n• 纸张 B5 / A4，内置与 UI 同源的 10 套书稿风格（默认自动跟随界面风格），左侧目录可筛选跳转\n• 「🔢 场景排序」只改手册里的场景序号，不影响地图\n• 「导出包含 DM 内容」取消后仍可能剧透，发放前请人工审查\n• 「👥 玩家发放版」生成不含 DM 内容的玩家文件，需分别发放',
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

const STORAGE_KEY = 'trpg_tour_done';
const MAX_RETRIES = 6;
const RETRY_DELAY = 150;
const PAGE_DELAY = 120;
const PAD = 12;

let currentStep = 0;
let isRunning = false;
let initialized = false;
let revision = 0;
let autoTimer = null;
let stepTimer = null;
let positionFrame = null;
let listeners = null;
let resizeObserver = null;
let observedTarget = null;
let previousFocus = null;

let overlay = null;
let highlight = null;
let bubble = null;
let masks = null;

function clearAutoStart() {
  if (autoTimer != null) clearTimeout(autoTimer);
  autoTimer = null;
}

function clearStepTasks() {
  revision++;
  if (stepTimer != null) clearTimeout(stepTimer);
  if (positionFrame != null) cancelAnimationFrame(positionFrame);
  stepTimer = null;
  positionFrame = null;
  resizeObserver?.disconnect();
  observedTarget = null;
}

function valid(token) {
  return isRunning && token === revision &&
    !!overlay?.isConnected && !!bubble?.isConnected;
}

function completed() {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch (error) {
    console.warn('[tour] 无法读取引导完成状态：', error);
    // 无法确认访问历史时，不自动弹出；手动入口仍可用。
    return true;
  }
}

function rememberCompletion() {
  try {
    localStorage.setItem(STORAGE_KEY, '1');
  } catch (error) {
    console.warn('[tour] 无法保存引导完成状态：', error);
  }
}

function buildDOM() {
  overlay = document.createElement('div');
  overlay.id = 'tourOverlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.innerHTML = `
    <div class="tour-mask tour-mask-top"></div>
    <div class="tour-mask-mid">
      <div class="tour-mask tour-mask-left"></div>
      <div class="tour-mask-hole"></div>
      <div class="tour-mask tour-mask-right"></div>
    </div>
    <div class="tour-mask tour-mask-bottom"></div>`;

  highlight = document.createElement('div');
  highlight.id = 'tourHighlight';
  highlight.setAttribute('aria-hidden', 'true');
  highlight.style.pointerEvents = 'none';

  bubble = document.createElement('div');
  bubble.id = 'tourBubble';
  bubble.setAttribute('role', 'dialog');
  bubble.setAttribute('aria-labelledby', 'tourStepTitle');
  bubble.setAttribute('aria-describedby', 'tourStepDesc');
  bubble.tabIndex = -1;
  bubble.style.boxSizing = 'border-box';
  bubble.style.overflowY = 'auto';

  // 定位始终使用视口坐标。
  overlay.style.position = 'fixed';
  highlight.style.position = 'fixed';
  bubble.style.position = 'fixed';

  document.body.append(overlay, highlight, bubble);
  masks = {
    top: overlay.querySelector('.tour-mask-top'),
    mid: overlay.querySelector('.tour-mask-mid'),
    left: overlay.querySelector('.tour-mask-left'),
    hole: overlay.querySelector('.tour-mask-hole'),
    right: overlay.querySelector('.tour-mask-right'),
    bottom: overlay.querySelector('.tour-mask-bottom')
  };
  masks.mid.style.display = 'flex';

  bubble.addEventListener('click', event => {
    const button = event.target.closest?.('[data-tour-action]');
    if (!button || !bubble?.contains(button)) return;
    event.preventDefault();
    if (button.dataset.tourAction === 'next') tourNext();
    else if (button.dataset.tourAction === 'prev') tourPrev();
    else tourSkip();
  });

  listeners = new AbortController();
  const signal = listeners.signal;
  document.addEventListener('keydown', onKeyDown, {
    capture: true, signal
  });
  document.addEventListener('scroll', schedulePosition, {
    capture: true, passive: true, signal
  });
  window.addEventListener('resize', schedulePosition, { signal });
  window.visualViewport?.addEventListener('resize', schedulePosition, {
    signal
  });
  window.visualViewport?.addEventListener('scroll', schedulePosition, {
    signal
  });

  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(schedulePosition);
  }
}

function removeDOM() {
  listeners?.abort();
  listeners = null;
  resizeObserver?.disconnect();
  resizeObserver = null;
  observedTarget = null;

  overlay?.remove();
  highlight?.remove();
  bubble?.remove();
  overlay = null;
  highlight = null;
  bubble = null;
  masks = null;
}

function viewport() {
  return {
    width: Math.max(1, window.innerWidth),
    height: Math.max(1, window.innerHeight)
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(value, Math.max(min, max)));
}

function fitBubble() {
  const { width, height } = viewport();
  bubble.style.width = `${Math.max(1, Math.min(340, width - PAD * 2))}px`;
  bubble.style.maxWidth = `${Math.max(1, width - PAD * 2)}px`;
  bubble.style.maxHeight = `${Math.max(1, height - PAD * 2)}px`;
  bubble.style.transform = 'none';
  return bubble.getBoundingClientRect();
}

function centerBubble() {
  const { width, height } = viewport();
  const size = fitBubble();
  bubble.style.left = `${Math.max(0, (width - size.width) / 2)}px`;
  bubble.style.top = `${Math.max(0, (height - size.height) / 2)}px`;
  bubble.dataset.arrow = 'none';
}

function setMask(x, y, width, height) {
  const view = viewport();
  const right = Math.max(0, view.width - x - width);
  const bottom = Math.max(0, view.height - y - height);

  masks.top.style.cssText = `width:${view.width}px;height:${y}px;flex-shrink:0`;
  masks.mid.style.height = `${height}px`;
  masks.mid.style.flexShrink = '0';
  masks.left.style.cssText = `width:${x}px;height:${height}px;flex-shrink:0`;
  masks.hole.style.cssText = `width:${width}px;height:${height}px;flex-shrink:0`;
  masks.right.style.cssText = `width:${right}px;height:${height}px;flex-shrink:0`;
  masks.bottom.style.cssText =
    `width:${view.width}px;height:${bottom}px;flex-shrink:0`;
}

function setMaskFull() {
  const view = viewport();
  // 用实际遮罩覆盖视口，而不是把透明洞扩大到整屏。
  setMask(0, view.height, 0, 0);
  highlight.style.display = 'none';
}

function clippedRect(rect) {
  const { width, height } = viewport();
  const left = clamp(rect.left - 6, 0, width);
  const top = clamp(rect.top - 6, 0, height);
  const right = clamp(rect.right + 6, 0, width);
  const bottom = clamp(rect.bottom + 6, 0, height);
  return {
    left, top, right, bottom,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top)
  };
}

function placeBubble(rect, position) {
  const view = viewport();
  const size = fitBubble();
  const gap = 14;
  let left = rect.left;
  let top = rect.bottom + gap;
  let arrow = 'top';

  if (position === 'top-center') {
    left = (view.width - size.width) / 2;
    top = 80;
    arrow = 'none';
  } else if (position === 'bottom') {
    if (top + size.height > view.height - PAD) {
      top = rect.top - size.height - gap;
      arrow = 'bottom';
    }
  } else if (position === 'top') {
    top = rect.top - size.height - gap;
    arrow = 'bottom';
    if (top < PAD) {
      top = rect.bottom + gap;
      arrow = 'top';
    }
  } else if (position === 'right') {
    left = rect.right + gap;
    top = rect.top;
    arrow = 'left';
    if (left + size.width > view.width - PAD) {
      left = rect.left - size.width - gap;
      arrow = 'right';
    }
  } else if (position === 'left') {
    left = rect.left - size.width - gap;
    top = rect.top;
    arrow = 'right';
    if (left < PAD) {
      left = rect.right + gap;
      arrow = 'left';
    }
  } else {
    centerBubble();
    return;
  }

  const fittedLeft = clamp(left, PAD, view.width - size.width - PAD);
  const fittedTop = clamp(top, PAD, view.height - size.height - PAD);
  // 移动后箭头方向可能已不准确，隐藏而不是指向错误位置。
  if (fittedLeft !== left || fittedTop !== top) arrow = 'none';
  bubble.style.left = `${fittedLeft}px`;
  bubble.style.top = `${fittedTop}px`;
  bubble.dataset.arrow = arrow;
}

function findTarget(step) {
  const selectors = Array.isArray(step.target) ? step.target : [step.target];
  for (const selector of selectors) {
    if (!selector) continue;
    try {
      const elements = document.querySelectorAll(selector);
      for (const element of elements) {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        if (rect.width > 0 && rect.height > 0 &&
            style.visibility !== 'hidden' && style.display !== 'none') {
          return element;
        }
      }
    } catch (error) {
      console.warn('[tour] 无效目标选择器：', selector, error);
    }
  }
  return null;
}

function observeTarget(element) {
  if (!resizeObserver || observedTarget === element) return;
  resizeObserver.disconnect();
  observedTarget = element;
  if (element) resizeObserver.observe(element);
}

function positionStep(token, retry = 0, allowRetry = true) {
  if (!valid(token)) return;
  const step = STEPS[currentStep];

  if (!step.target || step.position === 'center') {
    observeTarget(null);
    setMaskFull();
    centerBubble();
    return;
  }

  const element = findTarget(step);
  const rect = element?.getBoundingClientRect();
  const visible = rect && clippedRect(rect);

  if (!visible?.width || !visible?.height) {
    observeTarget(element);
    setMaskFull();
    centerBubble();

    if (allowRetry && retry < MAX_RETRIES) {
      if (stepTimer != null) clearTimeout(stepTimer);
      stepTimer = setTimeout(() => {
        stepTimer = null;
        positionStep(token, retry + 1);
      }, RETRY_DELAY);
    } else if (allowRetry) {
      const note = bubble.querySelector('.tour-target-note');
      if (note) note.hidden = false;
      centerBubble();
    }
    return;
  }

  if (stepTimer != null) clearTimeout(stepTimer);
  stepTimer = null;
  const note = bubble.querySelector('.tour-target-note');
  if (note) note.hidden = true;
  observeTarget(element);

  setMask(visible.left, visible.top, visible.width, visible.height);
  highlight.style.display = 'block';
  highlight.style.left = `${visible.left}px`;
  highlight.style.top = `${visible.top}px`;
  highlight.style.width = `${visible.width}px`;
  highlight.style.height = `${visible.height}px`;
  placeBubble(visible, step.position);
}

function schedulePosition() {
  if (!isRunning || positionFrame != null) return;
  const token = revision;
  positionFrame = requestAnimationFrame(() => {
    positionFrame = null;
    // 滚动和尺寸变化只重新定位，不开启新的重试链。
    positionStep(token, 0, false);
  });
}

function renderStep(index) {
  clearStepTasks();
  const token = revision;
  const step = STEPS[index];
  const last = index === STEPS.length - 1;

  // 内容来自本文件静态配置，不插入存档中的用户 HTML。
  bubble.innerHTML = `
    <div class="tour-bubble-header">
      <span class="tour-title" id="tourStepTitle">${step.title}</span>
      <button type="button" class="tour-skip"
        data-tour-action="skip">跳过引导</button>
    </div>
    <div class="tour-desc" id="tourStepDesc">
      ${step.desc.replace(/\n/g, '<br>')}
    </div>
    <p class="tour-target-note" hidden
      style="font-size:12px;color:#888">
      当前界面未显示对应控件，可继续阅读并进入下一步。
    </p>
    <div class="tour-footer">
      <span class="tour-progress">${index + 1} / ${STEPS.length}</span>
      <div class="tour-btns">
        ${index ? `<button type="button" class="tour-btn-prev"
          data-tour-action="prev">← 上一步</button>` : ''}
        <button type="button"
          class="tour-btn-next${last ? ' tour-btn-finish' : ''}"
          data-tour-action="next">${last ? '✅ 完成' : '下一步 →'}</button>
      </div>
    </div>`;

  bubble.scrollTop = 0;
  setMaskFull();
  centerBubble();

  try {
    step.before?.();
  } catch (error) {
    console.warn('[tour] 步骤准备失败，将继续展示说明：', error);
  }

  // 页面切换可能触发其他模块渲染，定位任务由当前步骤令牌保护。
  stepTimer = setTimeout(() => {
    stepTimer = null;
    positionStep(token);
  }, step.before ? PAGE_DELAY : 0);

  bubble.querySelector('[data-tour-action="next"]')?.focus({
    preventScroll: true
  });
}

export function tourStart() {
  clearAutoStart();
  if (isRunning || !document.body) return;
  previousFocus = document.activeElement;
  isRunning = true;
  currentStep = 0;
  buildDOM();
  renderStep(0);
}

export function tourNext() {
  if (!isRunning) return;
  if (currentStep >= STEPS.length - 1) {
    tourEnd();
    return;
  }
  renderStep(++currentStep);
}

export function tourPrev() {
  if (!isRunning || currentStep === 0) return;
  renderStep(--currentStep);
}

export function tourSkip() {
  clearAutoStart();
  if (isRunning) tourEnd();
}

function tourEnd({ remember = true, returnToWorkbench = true } = {}) {
  if (!isRunning) return;
  isRunning = false;
  clearAutoStart();
  clearStepTasks();
  removeDOM();

  if (remember) rememberCompletion();
  if (returnToWorkbench) {
    try {
      workbench();
    } catch (error) {
      console.warn('[tour] 返回工作台失败：', error);
    }
  }

  const focus = previousFocus;
  previousFocus = null;
  if (returnToWorkbench && focus?.isConnected &&
      focus.getClientRects().length) {
    focus.focus?.({ preventScroll: true });
  }
}

function onKeyDown(event) {
  if (!isRunning || event.isComposing) return;
  const key = event.key.toLowerCase();

  // 即使焦点位于输入框，Esc 仍可退出引导。
  if (key === 'escape') {
    event.preventDefault();
    event.stopImmediatePropagation();
    tourSkip();
    return;
  }

  if (event.ctrlKey || event.metaKey || event.altKey ||
      document.activeElement?.matches?.(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"])'
      )) return;

  if (key === 'n' || key === 'p') {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) key === 'n' ? tourNext() : tourPrev();
  }
}

// 由 app.js 的明确初始化清单调用，不使用函数名前缀扫描。
export function initTour() {
  if (initialized) return;
  initialized = true;
  if (isRunning || completed()) return;

  autoTimer = setTimeout(() => {
    autoTimer = null;
    if (isRunning || completed() ||
        document.visibilityState === 'hidden' ||
        document.querySelector('dialog[open]')) return;
    tourStart();
  }, 600);
}

// 页面退出只清理，不写“已完成”，也不主动切换页面。
window.addEventListener('pagehide', () => {
  clearAutoStart();
  tourEnd({ remember: false, returnToWorkbench: false });
});

Object.assign(window, {
  tourStart, tourNext, tourPrev, tourSkip
});