// js/tour.js — 新手引导、可取消步骤任务与视口定位
// 保留现有 CSS、全局入口及 ES Module 导出接口。

function switchPage(tab, sub = null) {
  window.switchTab?.(tab);
  if (sub) window.switchLibTab?.(sub);
}

const workbench = () => switchPage('workbench');
const library = sub => () => switchPage('library', sub);

const STEPS = [
  {
    target: null,
    title: '👋 欢迎使用 DM 工具！',
    desc: '这是为 TRPG 桌游主持人（KP / DM）设计的带团辅助工具。<b>不要把整个工作页面共享给玩家。</b>\n\n接下来了解核心功能。随时可点击「跳过引导」或按 Esc 退出。',
    position: 'center'
  },
  {
    target: '#modeBtn',
    title: '✏️ 编辑模式 vs 👁️ 带团模式',
    desc: '这是准备剧本与正式带团之间的切换按钮。\n\n• <b>编辑模式</b>：新增、删除和修改剧情结构与资料\n• <b>带团模式</b>：减少结构编辑入口，描述和台词常可点击复制\n• 带团时仍可调整属性、角色位置、物资归属、消耗状态和部分备注\n\n<b>带团模式不是完全只读，也不是玩家界面。</b>',
    position: 'bottom',
    before: workbench
  },
  {
    target: '#dayBtn',
    title: '📅 日程推进与事件表',
    desc: '点击这里打开日程面板。\n\n• 按 Day 组织事件，勾选已完成事件\n• 编辑时可拖拽排序，按需顺延未完成事件\n• 「Day 结束 ▶」用于推进日程\n• 日程与模组事项共用事件数据\n• 互斥分支选定后，其他分支显示「已失去」；取消该分支全部完成状态后可恢复',
    position: 'bottom',
    before: workbench
  },
  {
    target: '#playersBtn',
    title: '👥 玩家队伍设置',
    desc: '点击这里管理玩家人数与颜色。\n\n• 增减玩家数量，修改玩家名称\n• 每位玩家有独立代表色，用于地图与日志区分\n• 玩家资料与车卡、背景、物资和关系图谱联动\n\n删除玩家前建议先导出备份。',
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
    desc: '这里汇总房间物资与未分配物资。\n\n• 搜索、筛选和编辑线索 / 道具\n• 把物资移动到指定房间\n• 点击玩家标签分配或取消归属\n• 标记「已消耗」，保留物资记录',
    position: 'bottom',
    before: workbench
  },
  {
    target: '#strip',
    title: '👥 玩家属性快捷栏',
    desc: '工作台左侧是玩家快捷栏。\n\n• 显示配置好的关键数值属性\n• <b>鼠标悬停在数值上滚动滚轮</b>，快速调整并记录日志\n• 房间下拉框用于角色定位\n• 点击卡片查看详细资料\n• 点击 ⚙ 配置快捷栏显示内容',
    position: 'right',
    before: workbench
  },
  {
    target: '#npcStrip',
    title: '👾 NPC 属性快捷栏',
    desc: 'NPC 快捷栏显示已配置为侧栏显示的对象。\n\n• 在 NPC 详情或快捷栏管理中配置显示对象\n• 数值支持滚轮快速调整\n• 房间下拉框用于 NPC 定位\n• 点击卡片查看资料，点击 ⚙ 管理显示列表\n\n没有显示对象时，快捷栏可能为空。',
    position: 'right',
    before: workbench
  },
  {
    target: '#centerBtn',
    title: '🗺️ 地图画布',
    desc: '中央画布展示房间与角色位置。\n\n• 编辑模式下，在房间边缘点击「+」新建相邻房间\n• 拖拽空白处平移视角\n• 滚轮上下移动，Shift + 滚轮左右移动\n• 点击房间打开详情侧栏\n• 「⌖ 视角居中」用于回到地图中心\n\n地图平移与关系图谱缩放是不同的操作。',
    position: 'top-center',
    before: workbench
  },
  {
    target: '#markerBar',
    title: '📌 地图标记栏',
    desc: '使用标记图钉提示镜子、陷阱、线索等位置。\n\n• 点击标记类型，在画布中央放置图钉\n• 拖动图钉调整位置，悬停查看名称\n• 使用图钉删除按钮移除标记\n• 「＋ 自定义」创建类型\n• 「✎ 管理」管理现有标记类型',
    position: 'bottom',
    before: workbench
  },
  {
    target: null,
    title: '🚪 房间详情栏',
    desc: '点击任意房间卡片，右侧会打开详情栏。本步骤不自动打开房间。\n\n• <b>📍 此处角色</b>：移入 / 移出玩家和 NPC，切换死亡状态\n• <b>🎭 实体 / 遭遇</b>：配置固定实体、属性与触发行为\n• <b>🎒 物资池</b>：管理物资，带团时点击描述复制\n• <b>🚪 门与通道</b>：配置门、锁和单向通行\n• <b>🔒 DM 专属内容</b>：记录幕后信息\n\n这些内容仍在同一个 DM 页面中，不应向玩家共享整页。',
    position: 'center',
    before: workbench
  },
  {
    target: '#tabModule',
    title: '📑 模组事项',
    desc: '集中整理模组简介、规则、真相和结局线路。\n\n• 板块包含条目组，条目组内组织事件与子事件\n• 编辑时可调整顺序、条件和结果条目\n• <b>与日程共用同一份事件数据</b>\n• 可按需要配置互斥分支\n\n不要把含真相或结局的完整页面发给玩家。',
    position: 'bottom',
    before: workbench
  },
  {
    target: '#tabLibrary',
    title: '🗃️ 对象库',
    desc: '对象库集中管理角色资料。\n\n• <b>📜 玩家背景 / 车卡</b>：角色背景与数值\n• <b>👾 NPC / 怪物档案</b>：NPC 资料与台词\n• <b>🕸 关系图谱</b>：角色关系网络\n\n修改对象资料后，工作台中的相关展示会同步更新。',
    position: 'bottom',
    before: workbench
  },
  {
    target: '#libTabBg',
    title: '📜 玩家背景 / 车卡',
    desc: '这里管理每位玩家的角色资料。\n\n• 预设身份、技能 / 道具与角色目的\n• 全局数值属性和角色专属属性\n• 文本字段，如外貌、经历和台词\n• 玩家持有的线索 / 道具\n• 带团时可快速调整数值，复制支持复制的文本块\n\n角色背景可能需要分别保密。',
    position: 'bottom',
    before: library('bg')
  },
  {
    target: '#libTabNpc',
    title: '👾 NPC / 怪物档案',
    desc: '这里管理 NPC 和怪物。\n\n• 搜索、筛选与整理对象列表\n• 配置数值属性、文本属性、台词和 DM 备注\n• 带团时用滚轮快速调整数值\n• 点击支持复制的描述 / 台词块，一键复制\n• 标记死亡状态，或配置侧栏显示',
    position: 'bottom',
    before: library('npc')
  },
  {
    target: '#libTabRelation',
    title: '🕸 关系图谱',
    desc: '可视化角色关系网络。\n\n• <b>编辑模式</b>：从一个节点拖向另一个节点，创建关系；点击连线编辑\n• <b>带团模式</b>：拖动节点调整位置\n• 支持关系类型与单向 / 双向箭头\n• 拖动空白处平移，滚轮缩放\n• 自动布局整理图谱；按 Esc 可取消未完成的布局或拖动\n• 左侧控制节点显示，右侧维护关系列表',
    position: 'bottom',
    before: library('relation')
  },
  {
    target: null,
    title: '🎉 引导完成！',
    desc: '你已了解主要操作。\n\n• 数据保存在当前浏览器中，请定期<b>导出备份</b>\n• 模组库可载入预制内容，载入前先备份\n• 手册取消 DM 内容后仍可能剧透；玩家版也需人工审查并分别发放\n• 联机会同步完整存档，仅邀请共同主持的 DM；同时编辑可能互相覆盖\n• 顶栏「❓ 使用引导」可重新查看\n\n祝带团顺利！🎲',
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