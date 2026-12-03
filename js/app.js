// js/app.js — 模块入口与全局绑定

import * as data        from './data.js';
import * as core        from './core.js';
import * as theme       from './theme.js';
import * as p2p         from './p2p.js';
import * as map         from './map.js';
import * as side        from './side.js';
import * as npc         from './npc.js';
import * as players     from './players.js';
import * as schedule    from './schedule.js';
import * as pool        from './pool.js';
import * as relation    from './relation.js';
import * as handbook    from './handbook.js';
import * as wheel       from './wheel.js';
import * as tour        from './tour.js';
import * as marker      from './marker.js';
import * as moduleItems from './moduleItems.js';
import './moduleDrag.js';   // ★ 拖拽排序（副作用导入，无需放进 allModules）

const allModules = {
  data, core, theme, p2p, map, side, npc,
  players, schedule, pool, relation, handbook,
  wheel, tour, marker, moduleItems
};

// 1. 批量挂载所有模块导出到 window
Object.values(allModules).forEach(mod => Object.assign(window, mod));

window.addEventListener('DOMContentLoaded', () => {
  console.log('🚀 DM 工具模块加载完毕，开始初始化...');

  // 2. 自动扫描并调用所有 init* / bind* / setup* 函数
  Object.values(allModules).forEach(mod => {
    Object.keys(mod).forEach(fnName => {
      if (typeof mod[fnName] === 'function' &&
         (fnName.startsWith('init') || fnName.startsWith('bind') || fnName.startsWith('setup'))) {
        try {
          mod[fnName]();
          console.log(`✅ ${fnName}`);
        } catch(e) {
          console.warn(`⚠️ ${fnName}:`, e);
        }
      }
    });
  });

  // 3. 初始渲染
  ['loadData','init','renderMap','renderSide','renderStrip',
   'renderNpcStrip','renderDays','renderPool','renderModule'].forEach(fn => {
    if (typeof window[fn] === 'function') {
      try { window[fn](); }
      catch (e) { console.warn(`⚠️ ${fn}:`, e); }
    }
  });

  // 4. 显示默认页（工作台）并高亮页签
  try { core.switchTab('workbench'); }
  catch (e) { console.warn('⚠️ switchTab:', e); }

  window.dispatchEvent(new CustomEvent('trpg-data-loaded'));
  window.dispatchEvent(new CustomEvent('trpg-ui-update'));
});
