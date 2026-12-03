// js/tour.js — 新手引导系统 (ES6 Module)
import { uiState } from './core.js';

// ════════════════════════════════════════════════════════════
// 1. 引导步骤定义
// ════════════════════════════════════════════════════════════
const STEPS = [

  // ── Step 0：欢迎 ──
  {
    target: null,
    title: '👋 欢迎使用 DM 工具！',
    desc: '这是一个为 TRPG 桌游主持人（KP/DM）设计的带团辅助工具。请注意，这个网页**不要**共享给你的PL。\n\n接下来用约 1 分钟带你了解核心功能，随时可以点「跳过」退出。',
    position: 'center',
  },

  // ── Step 1：编辑模式 vs 带团模式 ──
  {
    target: '#modeBtn',
    title: '✏️ 编辑模式 vs 👁️ 带团模式',
    desc: '这是最重要的切换按钮。\n\n• <b>编辑模式</b>：准备剧本时使用，可新增/删除/修改所有内容\n• <b>带团模式</b>：正式开团时使用，界面只读，点击文本块即可一键复制台词给玩家\n\n两种模式下界面行为差异较大，请根据场景切换。',
    position: 'bottom',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
    },
  },

  // ── Step 2：日程推进 ──
  {
    target: '#dayBtn',
    title: '📅 日程推进与事件表',
    desc: '点击这里打开日程面板。\n\n• 可按天（Day N）组织事件，勾选已完成事件\n• 支持拖拽排序，可顺延未完成事件到下一天\n• 「Day 结束 ▶」按钮一键推进到下一天\n• 每个 Day 可归属到「模组事项」的某个板块，两边数据实时同步\n\n建议开团前把剧情梳理成事件表，带团时按天推进。',
    position: 'bottom',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
    },
  },

  // ── Step 3：玩家管理 ──
  {
    target: '#playersBtn',
    title: '👥 玩家队伍设置',
    desc: '点击这里管理玩家人数与颜色。\n\n• 可增减玩家数量，修改玩家名称\n• 每位玩家有独立的代表色，用于地图标记和日志区分\n• 玩家数据与车卡、背景、物资分配全部联动',
    position: 'bottom',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
    },
  },

  // ── Step 4：物资总览 ──
  {
    target: 'button[onclick="openSummary()"]',
    title: '🎒 物资总览池',
    desc: '点击这里查看全局物资。\n\n• 所有房间的道具与线索汇总在此\n• 可搜索、筛选、修改物资，一键移动到指定房间\n• 点击玩家名字标签即可分配物资给该玩家\n• 支持「已消耗」状态标记',
    position: 'bottom',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
    },
  },

  // ── Step 5：玩家属性快捷栏 ──
  {
    target: '#strip',
    title: '👥 玩家属性快捷栏',
    desc: '工作台最左侧是玩家快捷栏。\n\n• 每张卡片显示该玩家的关键数值（力量、理智等）\n• <b>鼠标滚轮悬停在数值上即可快速 ±1</b>，操作会自动记入日志\n• 下拉框可快速移动玩家到指定房间\n• 点击卡片跳转到该玩家的详细资料\n• 点击 ⚙ 可设置显示哪些属性列',
    position: 'right',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
    },
  },

  // ── Step 6：NPC 快捷栏 ──
  {
    target: '#npcStrip',
    title: '👾 NPC 属性快捷栏',
    desc: '玩家栏右侧是 NPC 快捷栏。\n\n• 在对象库 NPC 详情中勾选「侧栏显示」后，NPC 才会出现在这里\n• 同样支持滚轮快速调整 HP 等数值\n• 下拉框可快速移动 NPC 到指定房间\n• 点击 ⚙ 管理显示的 NPC 列表',
    position: 'right',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
    },
  },

  // ── Step 7：地图画布 ──
  {
    target: '#centerBtn',
    title: '🗺️ 地图画布',
    desc: '中央是地图画布，所有房间都在这里。\n\n• <b>编辑模式</b>下：悬停房间边缘出现「+」按钮，点击新建相邻房间\n• 拖拽画布空白处平移视角；滚轮上下滚动；Shift+滚轮左右移动\n• 点击房间卡片打开右侧详情栏\n• 房间卡片上会显示玩家头像、NPC 图标、物资数量\n• 点击「⌖ 视角居中」可一键回到地图中心',
    position: 'top-center',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
    },
  },

  // ── Step 8：地图标记 ──
  {
    target: '#markerBar',
    title: '📌 地图标记栏',
    desc: '地图顶部中央是标记栏。\n\n• 点击预设按钮（镜子、陷阱、线索等）可在画布中央放置一个标记图钉\n• 标记可拖拽移动到任意位置，悬停显示名称\n• 悬停标记后点击右上角红色 ✕ 可删除\n• 点击「＋ 自定义」可创建自己的标记类型\n• 点击「✎ 管理」可删除不需要的标记类型（包括预设）',
    position: 'bottom',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
    },
  },

  // ── Step 9：房间详情侧栏 ──
  {
    target: null,
    title: '🚪 房间详情栏',
    desc: '点击任意房间卡片后，右侧会弹出详情栏。\n\n• <b>📍 此处角色</b>：点击玩家/NPC 名字快速移入或移出该房间\n• <b>🎭 实体/遭遇</b>：放置 NPC、陷阱、交互物件，可配置触发行为\n• <b>🎒 物资池</b>：线索与道具，带团模式下点击即可复制描述\n• <b>🚪 门与通道</b>：配置房间之间的连接方式（门/锁/单向等）\n• <b>🔒 DM 专属内容</b>：只有 DM 能看到的备注',
    position: 'center',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
      setTimeout(() => {
        const rooms = Array.from(document.querySelectorAll('.room'));
        const target = rooms.find(el => {
          const stat = el.querySelector('.stat');
          return stat && stat.textContent.trim() !== '—';
        }) || rooms[0];
        if (target) target.click();
      }, 400);
    },
  },

  // ── Step 10：模组事项 ──
  {
    target: '#tabModule',
    title: '📑 模组事项',
    desc: '这里集中管理模组本身的内容，分为四个板块：\n\n• <b>模组简介</b> / <b>模组规则</b> / <b>模组真相</b> / <b>结局线路</b>\n• 每个板块由若干「条目组」组成，条目组里是事件\n• <b>与工作台「日程推进与事件表」共用同一份数据</b>，任意一边修改，另一边立即同步\n• 在日程弹窗里也可以把某个 Day 归属到这些板块',
    position: 'bottom',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
    },
  },

  // ── Step 11：对象库入口 ──
  {
    target: '#tabLibrary',
    title: '🗃️ 对象库',
    desc: '点击这里进入对象库。\n\n对象库包含三大板块：\n• <b>📜 玩家背景/车卡</b>：管理每位玩家的角色信息与数值\n• <b>👾 NPC/怪物档案</b>：管理所有 NPC 和怪物\n• <b>🕸 关系图谱</b>：可视化角色关系网络',
    position: 'bottom',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
    },
  },

  // ── Step 12：玩家背景/车卡 ──
  {
    target: '#libTabBg',
    title: '📜 玩家背景 / 车卡',
    desc: '这里管理每位玩家的角色信息。\n\n• <b>模组预设</b>：身份背景、技能道具、角色目的（由KP填写）\n• 带团模式下，每条内容都是独立的可点击复制块\n• <b>数值属性</b>：滚轮或点击 ± 快速调整，操作自动记录日志\n• <b>文本属性</b>：自定义字段，如外貌、经历、对话台词等\n• <b>🎒 线索/道具栏</b>：显示该玩家持有的所有物资',
    position: 'bottom',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('library');
      if (typeof window.switchLibTab === 'function') window.switchLibTab('bg');
    },
  },

  // ── Step 13：NPC/怪物 ──
  {
    target: '#libTabNpc',
    title: '👾 NPC / 怪物档案',
    desc: '这里管理所有 NPC 和怪物。\n\n• 左侧列表可搜索、筛选，支持拖拽排序\n• 右侧详情与玩家背景结构相同：数值属性、文本属性、DM备注\n• <b>数值属性</b>（HP/AC等）可在带团时用滚轮实时调整\n• 带团模式下，台词/描述点击即可一键复制\n• 点击 💀 可标记死亡状态，地图和侧栏同步显示',
    position: 'bottom',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('library');
      if (typeof window.switchLibTab === 'function') window.switchLibTab('npc');
    },
  },

  // ── Step 14：关系图谱 ──
  {
    target: '#libTabRelation',
    title: '🕸 关系图谱',
    desc: '可视化角色关系网络。\n\n• <b>编辑模式</b>下：从一个节点拖向另一个节点即可创建连线\n• 支持盟友、敌对、亲属、秘密等多种关系类型，可设置单向/双向\n• 点击连线可编辑关系描述\n• 点击「✨ 自动布局」一键整理图谱\n• 左侧可控制哪些角色显示在图谱中',
    position: 'bottom',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('library');
      if (typeof window.switchLibTab === 'function') window.switchLibTab('relation');
    },
  },

  // ── Step 15：完成 ──
  {
    target: null,
    title: '🎉 引导完成！',
    desc: '你已经了解了 DM 工具的全部核心功能。\n\n💡 <b>几个小提示</b>：\n• 数据自动保存在浏览器本地，建议定期点「💾 导出备份」\n• 点「📦 模组库」可一键载入预制模组，无需从零开始\n• 日志系统会自动记录所有属性变化和移动操作\n• 随时可从顶栏「❓ 使用引导」重新查看本引导\n\n祝带团顺利！🎲',
    position: 'center',
  },
];

// ════════════════════════════════════════════════════════════
// 2. 引导状态
// ════════════════════════════════════════════════════════════
let currentStep = 0;
let overlay = null;
let bubble = null;
let highlight = null;
let isRunning = false;

// ════════════════════════════════════════════════════════════
// 3. DOM 构建
// ════════════════════════════════════════════════════════════
function buildDOM() {
  overlay = document.createElement('div');
  overlay.id = 'tourOverlay';
  overlay.innerHTML = `
    <div class="tour-mask tour-mask-top"></div>
    <div class="tour-mask-mid">
      <div class="tour-mask tour-mask-left"></div>
      <div class="tour-mask-hole"></div>
      <div class="tour-mask tour-mask-right"></div>
    </div>
    <div class="tour-mask tour-mask-bottom"></div>
  `;
  document.body.appendChild(overlay);

  highlight = document.createElement('div');
  highlight.id = 'tourHighlight';
  document.body.appendChild(highlight);

  bubble = document.createElement('div');
  bubble.id = 'tourBubble';
  document.body.appendChild(bubble);
}

function removeDOM() {
  overlay?.remove();   overlay = null;
  highlight?.remove(); highlight = null;
  bubble?.remove();    bubble = null;
}

// ════════════════════════════════════════════════════════════
// 4. 步骤渲染
// ════════════════════════════════════════════════════════════
function renderStep(idx) {
  const step = STEPS[idx];
  const total = STEPS.length;
  const isFirst = idx === 0;
  const isLast  = idx === total - 1;

  if (step.before) {
    step.before();
    setTimeout(() => positionStep(idx), 120);
  } else {
    positionStep(idx);
  }

  bubble.innerHTML = `
    <div class="tour-bubble-header">
      <span class="tour-title">${step.title}</span>
      <button class="tour-skip" onclick="window.tourSkip()">跳过引导</button>
    </div>
    <div class="tour-desc">${step.desc.replace(/\n/g, '<br>')}</div>
    <div class="tour-footer">
      <span class="tour-progress">${idx + 1} / ${total}</span>
      <div class="tour-btns">
        ${!isFirst ? `<button class="tour-btn-prev" onclick="window.tourPrev()">← 上一步</button>` : ''}
        <button class="tour-btn-next ${isLast ? 'tour-btn-finish' : ''}" onclick="window.tourNext()">
          ${isLast ? '✅ 完成' : '下一步 →'}
        </button>
      </div>
    </div>
  `;
}

function positionStep(idx) {
  const step = STEPS[idx];
  const el = step.target ? document.querySelector(step.target) : null;

  if (!el || step.position === 'center') {
    setMaskFull();
    highlight.style.display = 'none';
    centerBubble();
    return;
  }

  const rect = el.getBoundingClientRect();

  if (rect.width === 0 || rect.height === 0) {
    positionStep._retry = (positionStep._retry || 0) + 1;
    if (positionStep._retry <= 6) {
      setTimeout(() => positionStep(idx), 150);
      return;
    }
    positionStep._retry = 0;
    setMaskFull();
    highlight.style.display = 'none';
    centerBubble();
    return;
  }

  positionStep._retry = 0;

  const pad = 6;

  highlight.style.display = 'block';
  highlight.style.left   = (rect.left - pad) + 'px';
  highlight.style.top    = (rect.top  - pad) + 'px';
  highlight.style.width  = (rect.width  + pad * 2) + 'px';
  highlight.style.height = (rect.height + pad * 2) + 'px';

  setMaskAround(rect, pad);
  placeBubble(rect, step.position);
}

function setMaskFull() {
  const W = window.innerWidth, H = window.innerHeight;
  const top    = overlay.querySelector('.tour-mask-top');
  const left   = overlay.querySelector('.tour-mask-left');
  const right  = overlay.querySelector('.tour-mask-right');
  const bottom = overlay.querySelector('.tour-mask-bottom');
  const hole   = overlay.querySelector('.tour-mask-hole');
  top.style.cssText    = `height:0`;
  bottom.style.cssText = `height:0`;
  left.style.cssText   = `width:0`;
  right.style.cssText  = `width:0`;
  hole.style.cssText   = `width:${W}px; height:${H}px`;
}

function setMaskAround(rect, pad) {
  const W = window.innerWidth, H = window.innerHeight;
  const x1 = rect.left - pad, y1 = rect.top - pad;
  const x2 = rect.right + pad, y2 = rect.bottom + pad;
  const holeW = x2 - x1, holeH = y2 - y1;

  const top    = overlay.querySelector('.tour-mask-top');
  const left   = overlay.querySelector('.tour-mask-left');
  const right  = overlay.querySelector('.tour-mask-right');
  const bottom = overlay.querySelector('.tour-mask-bottom');
  const hole   = overlay.querySelector('.tour-mask-hole');

  top.style.cssText    = `height:${y1}px; width:${W}px`;
  bottom.style.cssText = `height:${Math.max(0, H - y2)}px; width:${W}px`;
  left.style.cssText   = `width:${x1}px; height:${holeH}px`;
  right.style.cssText  = `width:${Math.max(0, W - x2)}px; height:${holeH}px`;
  hole.style.cssText   = `width:${holeW}px; height:${holeH}px`;
}

function centerBubble() {
  bubble.style.left      = '50%';
  bubble.style.top       = '50%';
  bubble.style.transform = 'translate(-50%, -50%)';
  bubble.dataset.arrow   = 'none';
}

function placeBubble(rect, position) {
  const bW = 340, bH = 220;
  const W = window.innerWidth, H = window.innerHeight;
  const pad = 12;
  let left, top, arrow;

  bubble.style.transform = 'none';

  switch (position) {
    case 'top-center':
      bubble.style.left      = '50%';
      bubble.style.top       = '80px';
      bubble.style.transform = 'translateX(-50%)';
      bubble.dataset.arrow   = 'none';
      return;

    case 'bottom':
      left  = Math.min(Math.max(rect.left, pad), W - bW - pad);
      top   = rect.bottom + 14;
      arrow = 'top';
      if (top + bH > H - pad) { top = rect.top - bH - 14; arrow = 'bottom'; }
      break;

    case 'top':
      left  = Math.min(Math.max(rect.left, pad), W - bW - pad);
      top   = rect.top - bH - 14;
      arrow = 'bottom';
      if (top < pad) { top = rect.bottom + 14; arrow = 'top'; }
      break;

    case 'right':
      left  = rect.right + 14;
      top   = Math.min(Math.max(rect.top, pad), H - bH - pad);
      arrow = 'left';
      if (left + bW > W - pad) { left = rect.left - bW - 14; arrow = 'right'; }
      break;

    case 'left':
      left  = rect.left - bW - 14;
      top   = Math.min(Math.max(rect.top, pad), H - bH - pad);
      arrow = 'right';
      if (left < pad) { left = rect.right + 14; arrow = 'left'; }
      break;

    default:
      return centerBubble();
  }

  bubble.style.left    = left + 'px';
  bubble.style.top     = top  + 'px';
  bubble.dataset.arrow = arrow;
}

// ════════════════════════════════════════════════════════════
// 5. 控制函数
// ════════════════════════════════════════════════════════════
export function tourStart() {
  if (isRunning) return;
  isRunning = true;
  currentStep = 0;
  buildDOM();
  renderStep(0);
  bindKeyboard();
}

export function tourNext() {
  if (!isRunning) return;
  if (currentStep < STEPS.length - 1) {
    currentStep++;
    renderStep(currentStep);
  } else {
    tourEnd();
  }
}

export function tourPrev() {
  if (!isRunning) return;
  if (currentStep > 0) {
    currentStep--;
    renderStep(currentStep);
  }
}

export function tourSkip() {
  tourEnd();
}

function tourEnd() {
  isRunning = false;
  removeDOM();
  unbindKeyboard();
  localStorage.setItem('trpg_tour_done', '1');
  if (typeof window.switchTab === 'function') window.switchTab('workbench');
}

// ════════════════════════════════════════════════════════════
// 6. 键盘快捷键
// ════════════════════════════════════════════════════════════
function onKeyDown(e) {
  if (!isRunning) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  switch (e.key.toLowerCase()) {
    case 'n':
      e.preventDefault();
      tourNext();
      break;
    case 'p':
      e.preventDefault();
      tourPrev();
      break;
    case 'escape':
      e.preventDefault();
      tourSkip();
      break;
  }
}

function bindKeyboard() {
  document.addEventListener('keydown', onKeyDown);
}

function unbindKeyboard() {
  document.removeEventListener('keydown', onKeyDown);
}

// ════════════════════════════════════════════════════════════
// 7. 首次访问自动触发 —— 改为 initTour()，由 app.js 自动扫描调用
//    不再依赖 trpg-data-loaded 事件，彻底解决时序问题
// ════════════════════════════════════════════════════════════
export function initTour() {
  if (!localStorage.getItem('trpg_tour_done')) {
    setTimeout(tourStart, 600);
  }
}

// ════════════════════════════════════════════════════════════
// 8. 挂载全局
// ════════════════════════════════════════════════════════════
Object.assign(window, { tourStart, tourNext, tourPrev, tourSkip });