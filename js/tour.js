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
    desc: '这是一个为 TRPG 桌游主持人（KP/DM）设计的带团辅助工具。\n\n接下来用约 1 分钟带你了解核心功能，随时可以点「跳过」退出。',
    position: 'center',
  },

  // ── Step 1：编辑模式 vs 带团模式 ──
  {
    target: '#modeBtn',
    title: '✏️ 编辑模式 vs 👁️ 带团模式',
    desc: '这是模式切换按钮。\n\n• 编辑模式：准备剧本时使用，可新增/删除/修改所有内容\n• 带团模式：正式开团时使用，界面更简洁，内容只读，点击即可复制台词',
    position: 'bottom',
  },

  // ── Step 2：日程推进 ──
  {
    target: '#dayBtn',
    title: '📅 日程推进与事件表',
    desc: '点击这里打开日程面板。\n\n这里存放模组背景、KP带团须知、每日事件表。\n开团前把剧情梳理成「Day N」的事件列表，带团时按天推进，勾选已完成的事件。',
    position: 'bottom',
    before: () => {
      // 确保在工作台页
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
    },
  },

  // ── Step 3：资料库入口 ──
  {
    target: '#tabLibrary',
    title: '📖 资料库',
    desc: '点击这里进入资料库。\n\n资料库包含三大板块：玩家背景/车卡、NPC/怪物档案、关系图谱。',
    position: 'bottom',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
    },
  },

  // ── Step 4：玩家背景/车卡 ──
  {
    target: '#libTabBg',
    title: '📜 玩家背景 / 车卡',
    desc: '这里管理每位玩家的角色信息。\n\n• 模组预设：身份背景、技能道具、角色目的（由KP填写，带团模式下玩家可点击复制）\n• 数值属性：力量、理智等数值，滚轮或点击±快速调整\n• 文本属性：自定义字段，如外貌、经历等',
    position: 'bottom',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('library');
      if (typeof window.switchLibTab === 'function') window.switchLibTab('bg');
    },
  },

  // ── Step 5：NPC/怪物 ──
  {
    target: '#libTabNpc',
    title: '👾 NPC / 怪物档案',
    desc: '这里管理所有 NPC 和怪物。\n\n• 数值属性（HP/AC等）可在带团时用滚轮实时调整\n• 勾选「侧栏显示」后，NPC 会出现在工作台右侧快捷栏\n• 带团模式下点击台词/描述即可一键复制给玩家念',
    position: 'bottom',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('library');
      if (typeof window.switchLibTab === 'function') window.switchLibTab('npc');
    },
  },

  // ── Step 6：关系图谱 ──
  {
    target: '#libTabRelation',
    title: '🕸 关系图谱',
    desc: '可视化角色关系网络。\n\n• 编辑模式下：从一个节点拖向另一个节点即可创建连线\n• 支持盟友、敌对、亲属、秘密等多种关系类型\n• 点击「✨ 自动布局」一键整理图谱',
    position: 'bottom',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('library');
      if (typeof window.switchLibTab === 'function') window.switchLibTab('relation');
    },
  },

  // ── Step 7：玩家属性快捷栏 ──
  {
    target: '#strip',
    title: '👥 玩家属性快捷栏',
    desc: '工作台左侧是玩家属性快捷栏。\n\n• 每张卡片显示该玩家的关键数值\n• 鼠标滚轮悬停在数值上即可快速 ±1\n• 点击卡片跳转到该玩家的详细资料\n• 点击 ⚙ 可设置显示哪些属性',
    position: 'right',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
    },
  },

  // ── Step 8：NPC 快捷栏 ──
  {
    target: '#npcStrip',
    title: '👾 NPC 属性快捷栏',
    desc: '玩家栏右侧是 NPC 快捷栏。\n\n• 在资料库中勾选「侧栏显示」后 NPC 会出现在这里\n• 同样支持滚轮快速调整 HP 等数值\n• 点击 ⚙ 管理显示的 NPC 列表',
    position: 'right',
    before: () => {
      if (typeof window.switchTab === 'function') window.switchTab('workbench');
    },
  },

// ── Step 9：地图画布 ──
{
  target: '#centerBtn',
  title: '🗺️ 地图画布',
  desc: '中央是地图画布。\n\n• 编辑模式下：悬停房间边缘出现「+」按钮，点击新建相邻房间\n• 拖拽画布空白处平移视角，滚轮缩放\n• 点击房间卡片打开右侧详情栏\n• 点击左下角「⌖ 视角居中」可一键回到地图中心',
  position: 'center',   // 👈 直接居中，彻底避免溢出
  before: () => {
    if (typeof window.switchTab === 'function') window.switchTab('workbench');
  },
},


// ── Step 10：房间详情（侧栏） ──
{
  target: null,          // 👈 不高亮任何元素
  title: '🚪 房间详情栏',
  desc: '点击任意房间卡片后，右侧会弹出详情栏。\n\n• 📍 此处角色：快速移动玩家/NPC 到该房间\n• 🎭 实体/遭遇：放置 NPC、陷阱、交互物件\n• 🎒 物资池：线索与道具，带团模式下点击即可复制描述\n• 🚪 门与通道：配置房间之间的连接方式',
  position: 'center',    // 👈 居中，彻底绕开坐标问题
  before: () => {
    if (typeof window.switchTab === 'function') window.switchTab('workbench');
    setTimeout(() => {
      const rooms = document.querySelectorAll('.room');
      let found = null;
      rooms.forEach(el => {
        const nameEl = el.querySelector('.rname, .room-name, [class*="name"]');
        if (nameEl && nameEl.textContent.includes('餐厅')) found = el;
      });
      if (found) found.click();
      else { const first = document.querySelector('.room'); if (first) first.click(); }
    }, 400);
  },
},



  // ── Step 11：完成 ──
  {
    target: null,
    title: '🎉 引导完成！',
    desc: '你已经了解了 DM 工具的核心功能。\n\n💡 小提示：\n• 数据自动保存在浏览器本地，建议定期点「💾 导出备份」\n• 点「📦 模组库」可一键载入预制模组\n• 随时可从顶栏「❓ 使用引导」重新查看本引导',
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
  // 遮罩层（四块拼成镂空效果）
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

  // 高亮边框
  highlight = document.createElement('div');
  highlight.id = 'tourHighlight';
  document.body.appendChild(highlight);

  // 气泡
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

  // 执行前置动作（切换页签等）
  if (step.before) {
    step.before();
    // 等待 DOM 更新后再定位
    setTimeout(() => positionStep(idx), 120);
  } else {
    positionStep(idx);
  }

  // 气泡内容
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
    // 居中显示，无高亮
    setMaskFull();
    highlight.style.display = 'none';
    centerBubble();
    return;
  }

  const rect = el.getBoundingClientRect();

  // 目标元素还没渲染好（宽高为0），最多重试 6 次，每次等 150ms
  if (rect.width === 0 || rect.height === 0) {
    positionStep._retry = (positionStep._retry || 0) + 1;
    if (positionStep._retry <= 6) {
      setTimeout(() => positionStep(idx), 150);
      return;
    }
    // 超过重试次数，降级为居中显示
    positionStep._retry = 0;
    setMaskFull();
    highlight.style.display = 'none';
    centerBubble();
    return;
  }

  // 渲染正常，重置重试计数
  positionStep._retry = 0;

  const pad = 6;

  // 高亮框
  highlight.style.display = 'block';
  highlight.style.left   = (rect.left - pad) + 'px';
  highlight.style.top    = (rect.top  - pad) + 'px';
  highlight.style.width  = (rect.width  + pad * 2) + 'px';
  highlight.style.height = (rect.height + pad * 2) + 'px';

  // 遮罩镂空
  setMaskAround(rect, pad);

  // 气泡定位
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
  const bW = 340, bH = 200; // 气泡预估尺寸
  const W = window.innerWidth, H = window.innerHeight;
  const pad = 12;
  let left, top, arrow;

  bubble.style.transform = 'none';

  switch (position) {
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
}

export function tourNext() {
  if (currentStep < STEPS.length - 1) {
    currentStep++;
    renderStep(currentStep);
  } else {
    tourEnd();
  }
}

export function tourPrev() {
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
  localStorage.setItem('trpg_tour_done', '1');
  // 回到工作台
  if (typeof window.switchTab === 'function') window.switchTab('workbench');
}

// ════════════════════════════════════════════════════════════
// 6. 自动触发（首次访问）
// ════════════════════════════════════════════════════════════
window.addEventListener('trpg-data-loaded', () => {
  const done = localStorage.getItem('trpg_tour_done');
  if (!done) {
    setTimeout(tourStart, 600);
  }
});

// ════════════════════════════════════════════════════════════
// 7. 挂载全局
// ════════════════════════════════════════════════════════════
Object.assign(window, { tourStart, tourNext, tourPrev, tourSkip });