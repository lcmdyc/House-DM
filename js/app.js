// js/app.js — 明确的初始化流程与旧 HTML 全局接口兼容
import './ui/stable.js';   // HOUSE_DM_STABLE_RENDER_V1
// HOUSE_DM_ICONS_V1
import './ui/icons.js';
import * as data from './base/data.js';
import * as core from './core.js';
import * as theme from './ui/theme.js';
import * as p2p from './p2p.js';
import * as map from './workbench/map.js';
import * as side from './workbench/side.js';
import * as npc from './library/npc.js';
import * as players from './library/players.js';
import * as schedule from './workbench/schedule.js';
import * as pool from './workbench/pool.js';
import * as relation from './library/relation.js';
import * as handbook from './handbook/dialog.js';
import * as wheel from './ui/attributes.js';
import * as tour from './ui/tour.js';
import * as marker from './workbench/marker.js';
import * as moduleItems from './modpage/items.js';

// 拖拽模块通过事件委托工作，无需额外初始化。
import './modpage/drag.js';
import './ui/backup.js';   // HOUSE_DM_BACKUP_MODE_V1 导出备份规则
// HOUSE_DM_AUTOSIZE_V2
import { initAutosize } from './ui/autosize.js';
initAutosize();
import './handbook/page.js';   // 手册页（HOUSE_DM_HANDBOOK_PAGE_V1）
import './library/presets.js';   // 云对象库（HOUSE_DM_NPC_PRESETS_V1）
// HOUSE_DM_REPLAY_V1
import { initReplay } from './replay/studio.js';

// attr.js、card.js 已由 players.js / npc.js 静态导入，
// 浏览器会确保同一个 ES Module 只执行一次。
const modules = {
  data,
  core,
  theme,
  p2p,
  map,
  side,
  npc,
  players,
  schedule,
  pool,
  relation,
  handbook,
  wheel,
  tour,
  marker,
  moduleItems
};

// ── 兼容现有 HTML 的全局函数 ──────────────────────────────

function exposeModules() {
  const owners = new Map();

  Object.entries(modules).forEach(([moduleName, exports]) => {
    Object.entries(exports).forEach(([name, value]) => {
      const previous = owners.get(name);

      if (previous && previous.value !== value) {
        console.warn(
          `[app] 全局导出重名：${previous.moduleName}.${name} 与 ` +
          `${moduleName}.${name}；沿用后者`
        );
      }

      // 保持原 app.js 的挂载顺序，兼容 window.D、
      // 内联事件及 attr.js 的全局业务回调。
      window[name] = value;
      owners.set(name, { moduleName, value });
    });
  });
}

exposeModules();

// ── 启动任务执行与错误记录 ────────────────────────────────

let started = false;

function runTask(name, callback, errors) {
  try {
    callback();
    return true;
  } catch (error) {
    errors.push({ name, error });
    console.error(`[app] ${name} 失败：`, error);
    return false;
  }
}

function runTasks(tasks, errors) {
  tasks.forEach(([name, callback]) => {
    runTask(name, callback, errors);
  });
}

function restoreTheme() {
  // theme.js 已在模块求值时应用主题。
  // 此处重用当前主题，确保 DOM 就绪后按钮文字也得到更新。
  theme.applyTheme(
    document.documentElement.getAttribute('data-theme') || 'dark'
  );
}

// ── 明确的启动流程 ────────────────────────────────────────

function startApp() {
  if (started) return;
  started = true;

  const errors = [];
  console.info('[app] 开始初始化 House-DM');

  // data.js 已在模块加载阶段读取并迁移本地数据。
  // 此处不能再次读取，也不调用不存在的 loadData / init。
  runTasks([
    ['初始化核心界面', core.initCore],
    ['初始化回放工作室', initReplay],
    ['恢复主题按钮', restoreTheme],
    ['绑定地图交互', map.initMapEvents],
    ['绑定物资搜索', pool.initPoolSearch]
  ], errors);

  // 先显示工作台，再计算地图尺寸，避免隐藏容器尺寸为零。
  runTask(
    '显示工作台',
    () => core.switchTab('workbench'),
    errors
  );

  runTasks([
    ['渲染玩家快捷栏', players.renderStrip],
    ['更新玩家人数按钮', players.updatePlayerBar],
    ['渲染 NPC 快捷栏', npc.renderNpcStrip],
    ['渲染地图', map.renderMap],
    ['渲染房间侧栏', side.renderSide],
    ['渲染实体侧栏', side.renderEntitySide],
    ['渲染日程', schedule.renderDays],
    ['渲染物资总览', pool.renderPool],
    ['渲染模组事项', moduleItems.renderModule],

    // 地图首次渲染可能调整 pan；
    // 标记层必须在地图之后初始化。
    ['初始化地图标记', marker.initMarker]
  ], errors);

  // 关系图谱与角色详情由页签切换事件按需渲染。
  // 不在工作台启动时创建隐藏的 Canvas 或写入随机图谱位置。

  // 基础界面先就绪，再启动可能接收远端存档的联机模块。
  runTasks([
    ['初始化多人协作', p2p.initP2PSync],
    ['初始化新手引导', tour.initTour]
  ], errors);

  if (errors.length) {
    console.warn(
      `[app] 初始化结束，${errors.length} 个任务失败：`,
      errors
    );
    core.toast('部分功能初始化失败，请查看控制台；不要重置存档');
  } else {
    console.info('[app] 初始化任务执行完毕');
  }

  // 仅表示入口同步初始化流程已结束。
  // 不表示 PeerJS 已连接，也不表示全部功能测试通过。
  // 不使用 trpg-data-loaded，避免把启动误当作远端数据替换。
  window.dispatchEvent(new CustomEvent('trpg-app-ready', {
    detail: {
      ok: errors.length === 0,
      failedTasks: errors.map(({ name }) => name)
    }
  }));
}

// 兼容普通 module 加载，以及 DOM 就绪后的动态导入。
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startApp, { once: true });
} else {
  startApp();
}
