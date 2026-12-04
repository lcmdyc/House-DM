// js/relation.js — 关系图谱、Canvas 交互与可取消自动布局
import { D, uid, esc, pname, pcolor, characterName } from './data.js';
import { save, toast, uiState, createLazySave } from './core.js';

const byId = id => document.getElementById(id);
const sameId = (a, b) => String(a) === String(b);
const own = (object, key) =>
  Object.prototype.hasOwnProperty.call(object, key);

const REL_STYLES = {
  normal:  { label: '普通', color: '#888888', dash: false },
  ally:    { label: '盟友', color: '#4cc9a0', dash: false },
  hostile: { label: '敌对', color: '#e0605e', dash: false },
  family:  { label: '亲属', color: '#e8a13a', dash: false },
  secret:  { label: '秘密', color: '#b27cd8', dash: true }
};

const REL_DIRS = { one: '单向 →', both: '双向 ↔' };
const lazySave = createLazySave(600);
const boundCanvases = new WeakSet();

let relView = { panX: 0, panY: 0, zoom: 1 };
let defStyle = 'normal';
let defDir = 'one';
let activePopupEdgeId = null;
let hoveredEdgeId = null;

let frameId = null;
let centerFrame = null;
let pointer = null;
let layout = null;
let edgePaths = [];
let nodeDims = new Map();
let renderPositions = new Map();
let centeredCanvas = null;

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function safeColor(value, fallback = '#888888') {
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(value))
    ? String(value) : fallback;
}

function positionOf(value) {
  if (!value || typeof value !== 'object') return null;
  const x = Number(value.x);
  const y = Number(value.y);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

function ensureUI() {
  D.ui ??= {};
  D.ui.relPositions ??= {};
  D.ui.relHidden ??= {};
  D.relations ??= [];
}

function nodeKey(type, id) {
  return type === 'player' ? `p_${id}` : `n_${id}`;
}

function relNodes() {
  return [
    ...D.players.map((_, index) => {
      const bg = D.bg[index];
      const name = characterName(index);
      return {
        id: nodeKey('player', index),
        type: 'player',
        rawId: index,
        name: name ? `${name}(${pname(index)})` : pname(index),
        color: safeColor(pcolor(index)),
        dead: !!bg?.dead
      };
    }),
    ...D.npcs.map(npc => ({
      id: nodeKey('npc', npc.id),
      type: 'npc',
      rawId: npc.id,
      name: String(npc.name || '未知'),
      color: safeColor(npc.color, '#b27cd8'),
      dead: !!npc.dead
    }))
  ];
}

function visibleNodes() {
  return relNodes().filter(node => !D.ui.relHidden?.[node.id]);
}

function getRelation(id) {
  return D.relations.find(relation => sameId(relation.id, id));
}

function activePage() {
  const page = byId('pageLibrary');
  const subpage = byId('libPageRelation');
  return !!page && !!subpage &&
    byId('tabLibrary')?.classList.contains('on') &&
    byId('libTabRelation')?.classList.contains('on') &&
    page.style.display !== 'none' &&
    subpage.style.display !== 'none';
}

function canAnimate() {
  return activePage() && document.visibilityState !== 'hidden';
}

function focusedIn(element) {
  return !!element?.contains(document.activeElement) &&
    !!document.activeElement?.matches?.('input, textarea, select');
}

function persist() {
  try {
    save();
    return true;
  } catch (error) {
    // core.save 已提示失败；保留内存修改，并允许后续重试。
    lazySave();
    return false;
  }
}

function commit() {
  lazySave.cancel();
  const saved = persist();
  refreshUI(true);
  return saved;
}

function flushEdits() {
  return lazySave.flush();
}

function themeColor(name, fallback) {
  return getComputedStyle(document.body).getPropertyValue(name).trim() ||
    fallback;
}

// ── 页面外壳与关系编辑组件 ────────────────────────────────

function action(name, label, attrs = '') {
  return `<button type="button" data-rel-action="${name}" ${attrs}>${label}</button>`;
}

function shellHtml() {
  return `<div class="rel-layout" data-rel-shell>
    <div class="rel-sidebar-left">
      <div class="rel-header"><h3>👁️ 显示对象</h3></div>
      <div id="relLeftList" class="rel-content rel-no-padding"></div>
    </div>

    <div id="relCanvasWrap" class="rel-canvas-wrap">
      <canvas id="relCanvas" class="rel-canvas"
        style="touch-action:none"></canvas>
      <div class="rel-controls">
        <div class="rel-controls-row">
          ${action('center', '⌖ 居中', 'class="rel-btn"')}
          ${action('layout', '✨ 自动布局', 'class="rel-btn"')}
        </div>
        <div id="editModePanel" class="rel-panel rel-flex-col">
          <div class="rel-panel-title">左键连线 · 右键拖动排布</div>
          <div class="rel-panel-title">新建连线默认关系：</div>
          <div id="defStyleTags" class="rel-tags"></div>
          <div class="rel-panel-title mt-4">新建连线默认箭头：</div>
          <div id="defDirTags" class="rel-tags"></div>
        </div>
      </div>
      <div id="relEdgePopup" class="rel-popup"
        style="display:none;width:320px"></div>
    </div>

    <div class="rel-sidebar-right">
      <div class="rel-header">
        <h3>🔗 关系列表</h3>
        ${action('add', '＋ 新增', 'class="primary rel-btn-add"')}
      </div>
      <div id="relList" class="rel-content"></div>
    </div>
  </div>`;
}

function tagButtons(field, current, compact = false, defaults = false) {
  const entries = field === 'style' ? REL_STYLES : REL_DIRS;
  const baseColor = REL_STYLES[
    field === 'style' ? current : defStyle
  ]?.color || REL_STYLES.normal.color;

  return Object.entries(entries).map(([key, value]) => {
    const selected = current === key;
    const color = field === 'style' ? value.color : baseColor;
    return action(
      defaults ? `default-${field}` : 'edit-tag',
      field === 'style' ? value.label : value,
      `class="rel-tag${compact ? ' rel-tag-sm' : ''}"
       data-rel-field="${field}" data-rel-value="${key}"
       style="background:${selected ? color : 'var(--card)'};
         color:${selected ? '#fff' : 'var(--mute)'};
         border-color:${selected ? color : 'var(--line)'}"`
    );
  }).join('');
}

function nodeOptions(type, id, nodes) {
  const current = nodes.find(node =>
    node.type === type && sameId(node.rawId, id)
  );

  return (current ? '' : '<option value="" selected>（对象不存在）</option>') +
    nodes.map(node => {
      // JSON 数组避免 NPC ID 含 "|" 时被 split 截断。
      const value = JSON.stringify([node.type, node.rawId]);
      return `<option value="${esc(value)}"
        ${node === current ? 'selected' : ''}>${esc(node.name)}</option>`;
    }).join('');
}

function relationEditor(relation, compact = false, nodes = relNodes()) {
  const styleKey = own(REL_STYLES, relation.style)
    ? relation.style : 'normal';
  const dir = own(REL_DIRS, relation.dir) ? relation.dir : 'one';
  const style = REL_STYLES[styleKey];

  // 方向标签使用当前关系颜色，不改变全局默认类型。
  const directions = Object.entries(REL_DIRS).map(([key, label]) =>
    action('edit-tag', label, `
      class="rel-tag${compact ? ' rel-tag-sm' : ''}"
      data-rel-field="dir" data-rel-value="${key}"
      style="background:${dir === key ? style.color : 'var(--card)'};
        color:${dir === key ? '#fff' : 'var(--mute)'};
        border-color:${dir === key ? style.color : 'var(--line)'}"
    `)
  ).join('');

  return `<div data-relation-id="${esc(relation.id)}">
    <div class="rel-card-row">
      <select class="rel-card-select" data-rel-node="from"
        aria-label="关系起点">
        ${nodeOptions(relation.fromType, relation.fromId, nodes)}
      </select>
      <span class="rel-card-arrow" style="color:${style.color}">
        ${dir === 'both' ? '↔' : '→'}
      </span>
      <select class="rel-card-select" data-rel-node="to"
        aria-label="关系终点">
        ${nodeOptions(relation.toType, relation.toId, nodes)}
      </select>
    </div>
    <div class="rel-tags">${tagButtons('style', styleKey, compact)}</div>
    <div class="rel-tags mb-10">${directions}</div>
    <div class="rel-card-row mb-0">
      <input type="text"
        class="rel-card-input${compact ? ' rel-popup-input' : ''}"
        data-rel-label value="${esc(relation.label)}"
        placeholder="关系描述（如：旧友）">
      ${action('delete', '✕ 删除', 'class="danger rel-btn-danger"')}
    </div>
  </div>`;
}

function renderConnectPanel() {
  const styles = byId('defStyleTags');
  const directions = byId('defDirTags');
  if (styles) styles.innerHTML = tagButtons('style', defStyle, false, true);
  if (directions) directions.innerHTML = tagButtons('dir', defDir, false, true);
  const panel = byId('editModePanel');
  if (panel) panel.style.display = uiState.edit ? 'flex' : 'none';
}

export function setDefStyle(key) {
  if (!own(REL_STYLES, key)) return false;
  defStyle = key;
  renderConnectPanel();
  return true;
}

export function setDefDir(key) {
  if (!own(REL_DIRS, key)) return false;
  defDir = key;
  renderConnectPanel();
  return true;
}

export function renderLeftSidebar() {
  const element = byId('relLeftList');
  if (!element) return;
  const scroll = element.scrollTop;
  element.innerHTML = relNodes().map(node => `
    <div class="rel-char-item" data-rel-action="node-toggle"
      data-node-id="${esc(node.id)}">
      <div class="rel-char-name">
        <span class="rel-char-color" style="background:${node.color}"></span>
        ${esc(node.name)}
      </div>
      <input type="checkbox" data-rel-visible
        data-node-id="${esc(node.id)}"
        aria-label="显示${esc(node.name)}"
        ${D.ui.relHidden[node.id] ? '' : 'checked'}>
    </div>`).join('');
  element.scrollTop = scroll;
}

export function renderRelList(force = false) {
  const element = byId('relList');
  if (!element || (force !== true && focusedIn(element))) return;
  const scroll = element.scrollTop;
  const nodes = relNodes();

  element.innerHTML = D.relations.length
    ? D.relations.map(relation =>
        `<div class="rel-card">${relationEditor(relation, false, nodes)}</div>`
      ).join('')
    : '<p class="rel-list-hint">暂无关系，点击右上角新增</p>';
  element.scrollTop = scroll;
}

function refreshUI(force = false) {
  engineInvalidate();
  if (!byId('relCanvas')) return;
  ensureUI();
  renderLeftSidebar();
  renderRelList(force);
  renderConnectPanel();

  if (!uiState.edit) hideEdgePopup();
  else if (activePopupEdgeId != null) {
    if (!getRelation(activePopupEdgeId)) hideEdgePopup();
    else if (force === true || !focusedIn(byId('relEdgePopup'))) {
      showEdgePopup(activePopupEdgeId);
    }
  }
  drawRelCanvas();
}

function ensurePositions() {
  ensureUI();
  const nodes = relNodes();
  const wrap = byId('relCanvasWrap');
  const width = wrap?.clientWidth || 800;
  const height = wrap?.clientHeight || 600;
  let changed = false;

  nodes.forEach((node, index) => {
    if (positionOf(D.ui.relPositions[node.id])) return;
    const angle = index * Math.PI * (3 - Math.sqrt(5));
    const radius = 80 + Math.sqrt(index) * 45;
    D.ui.relPositions[node.id] = {
      x: width / 2 + Math.cos(angle) * radius,
      y: height / 2 + Math.sin(angle) * radius
    };
    changed = true;
  });

  if (changed) persist();
  return changed;
}

export function renderRelationLib() {
  const page = byId('libPageRelation');
  if (!page || !activePage()) return;
  ensureUI();

  page.parentElement?.classList.add('rel-page-wrapper');
  if (!page.querySelector('[data-rel-shell]')) {
    cancelPointer();
    cancelLayout();
    page.innerHTML = shellHtml();
  }

  const canvas = byId('relCanvas');
  bindCanvas(canvas);
  const changed = ensurePositions();
  refreshUI();

  if (centeredCanvas !== canvas || changed) {
    cancelAnimationFrame(centerFrame);
    centerFrame = requestAnimationFrame(() => {
      centerFrame = null;
      if (!activePage() || byId('relCanvas') !== canvas) return;
      relCenterView();
      centeredCanvas = canvas;
    });
  }
  syncAnimation();
}

// ── 关系业务操作 ──────────────────────────────────────────

export function toggleRelNode(id) {
  ensureUI();
  const node = relNodes().find(value => sameId(value.id, id));
  if (!node) return false;
  cancelPointer();
  cancelLayout();
  D.ui.relHidden[node.id] = !D.ui.relHidden[node.id];
  commit();
  return true;
}

export function addRelation() {
  ensureUI();
  const nodes = relNodes();
  if (nodes.length < 2) {
    toast('至少需要2个角色才能建立关系');
    return false;
  }

  D.relations.push({
    id: uid(),
    fromType: nodes[0].type, fromId: nodes[0].rawId,
    toType: nodes[1].type, toId: nodes[1].rawId,
    label: '', style: 'normal', dir: 'one'
  });
  commit();
  return true;
}

export function delRelation(id) {
  const relation = getRelation(id);
  if (!relation) return false;
  D.relations.splice(D.relations.indexOf(relation), 1);
  if (sameId(activePopupEdgeId, relation.id)) hideEdgePopup();
  cancelLayout();
  commit();
  return true;
}

export function relEdit(id, field, input) {
  const relation = getRelation(id);
  if (!relation || !['style', 'dir', 'label'].includes(field)) return false;
  if (field === 'style' && !own(REL_STYLES, input)) return false;
  if (field === 'dir' && !own(REL_DIRS, input)) return false;

  const value = String(input ?? '');
  if (relation[field] === value) return false;
  relation[field] = value;
  commit();
  return true;
}

export function relEditNode(id, side, input) {
  const relation = getRelation(id);
  if (!relation || !['from', 'to'].includes(side)) return false;

  let parsed;
  try {
    parsed = JSON.parse(String(input));
  } catch (error) {
    // 兼容旧内联调用的 "type|id" 格式，仅按第一个 "|" 分隔。
    const text = String(input);
    const split = text.indexOf('|');
    if (split < 0) return false;
    parsed = [text.slice(0, split), text.slice(split + 1)];
  }

  if (!Array.isArray(parsed) || parsed.length !== 2) return false;
  const node = relNodes().find(value =>
    value.type === parsed[0] && sameId(value.rawId, parsed[1])
  );
  if (!node) return false;

  if (relation[`${side}Type`] === node.type &&
      sameId(relation[`${side}Id`], node.rawId)) return false;

  relation[`${side}Type`] = node.type;
  relation[`${side}Id`] = node.rawId;
  cancelLayout();
  commit();
  return true;
}

// ── 连线弹窗 ──────────────────────────────────────────────

export function showEdgePopup(id, screenX = null, screenY = null) {
  if (!uiState.edit) return false;
  const popup = byId('relEdgePopup');
  const relation = getRelation(id);
  if (!popup || !relation) {
    hideEdgePopup();
    return false;
  }

  activePopupEdgeId = relation.id;
  popup.innerHTML = `
    <div class="rel-popup-header">
      <span class="rel-popup-title">编辑关系</span>
      ${action('popup-close', '✕', 'class="rel-popup-close"')}
    </div>
    ${relationEditor(relation, true)}`;
  popup.style.display = 'block';

  const wrap = byId('relCanvasWrap');
  if (wrap && screenX != null && screenY != null) {
    const width = popup.offsetWidth || 320;
    const height = popup.offsetHeight || 240;
    const maxLeft = Math.max(8, wrap.clientWidth - width - 8);
    const maxTop = Math.max(8, wrap.clientHeight - height - 8);

    let left = finite(screenX) + 10;
    if (left > maxLeft) left = finite(screenX) - width - 10;
    popup.style.left = `${Math.max(8, Math.min(left, maxLeft))}px`;
    popup.style.top =
      `${Math.max(8, Math.min(finite(screenY) - 20, maxTop))}px`;
  } else if (!popup.style.left) {
    popup.style.left = '12px';
    popup.style.top = '12px';
  }
  return true;
}

export function hideEdgePopup() {
  activePopupEdgeId = null;
  const popup = byId('relEdgePopup');
  if (popup) popup.style.display = 'none';
}

// ── 自动布局：仅点击按钮时计算 ─────────────────────

// HOUSE_DM_REL_OUTER_LAYOUT_V1
function galaxyLayout(sim,nodes,links) {
  const ctx=byId('relCanvas')?.getContext('2d');
  if(!ctx||!nodes.length) return;

  const dims=new Map();
  const adjacency=new Map(nodes.map(n=>[n.id,new Set()]));
  const lengths=new Map();
  const pairKey=(a,b)=>JSON.stringify([a,b].sort());

  ctx.save();
  ctx.font='bold 14px sans-serif';
  for(const n of nodes) {
    dims.set(n.id,{
      w:Math.max(40,ctx.measureText(n.name).width+24),h:32
    });
  }
  for(const [a,b] of links) {
    if(a===b||!adjacency.has(a)||!adjacency.has(b)) continue;
    adjacency.get(a).add(b);
    adjacency.get(b).add(a);
  }
  ctx.font='bold 12px sans-serif';
  for(const r of D.relations) {
    const a=nodeKey(r.fromType,r.fromId);
    const b=nodeKey(r.toType,r.toId);
    if(a===b||!dims.has(a)||!dims.has(b)) continue;
    const key=pairKey(a,b);
    const length=(dims.get(a).w+dims.get(b).w)/2+
      ctx.measureText(String(r.label||'')).width+125;
    lengths.set(key,Math.max(length,lengths.get(key)||0));
  }
  ctx.restore();

  const degree=new Map(
    nodes.map(n=>[n.id,adjacency.get(n.id).size])
  );
  const remaining=new Set(nodes.map(n=>n.id));
  const components=[];
  while(remaining.size) {
    const seed=remaining.values().next().value;
    const queue=[seed],ids=[];
    remaining.delete(seed);
    for(let i=0;i<queue.length;i++) {
      const id=queue[i];
      ids.push(id);
      for(const k of adjacency.get(id)) {
        if(remaining.delete(k)) queue.push(k);
      }
    }
    components.push(ids);
  }
  components.sort((a,b)=>b.length-a.length);

  const packed=[];
  for(const ids of components) {
    const sorted=ids.slice().sort((a,b)=>
      degree.get(b)-degree.get(a)||a.localeCompare(b)
    );
    const hub=sorted[0];
    const maxDegree=Math.max(1,degree.get(hub));
    const depth=new Map([[hub,0]]);
    const parent=new Map();
    const queue=[hub];

    for(let i=0;i<queue.length;i++) {
      const next=[...adjacency.get(queue[i])].sort((a,b)=>
        degree.get(b)-degree.get(a)||a.localeCompare(b)
      );
      for(const k of next) {
        if(depth.has(k)) continue;
        depth.set(k,depth.get(queue[i])+1);
        parent.set(k,queue[i]);
        queue.push(k);
      }
    }

    // Give each branch its own angular sector.
    const children=new Map(ids.map(id=>[id,[]]));
    for(const [id,p] of parent) children.get(p).push(id);
    const weights=new Map();
    for(let i=queue.length-1;i>=0;i--) {
      const id=queue[i];
      weights.set(id,Math.max(
        1,children.get(id).reduce((s,k)=>s+weights.get(k),0)
      ));
    }

    const angles=new Map([[hub,-Math.PI/2]]);
    const sectors=new Map([[hub,{
      start:-Math.PI/2,end:Math.PI*1.5
    }]]);
    for(const id of queue) {
      const list=relShuffleBranches(children.get(id));
      const sector=sectors.get(id);
      let cursor=sector.start;
      const total=list.reduce((s,k)=>s+weights.get(k),0)||1;
      for(const k of list) {
        const span=(sector.end-sector.start)*weights.get(k)/total;
        angles.set(k,cursor+span/2+(Math.random()-.5)*span*.28);
        sectors.set(k,{start:cursor,end:cursor+span});
        cursor+=span;
      }
    }

    // More nodes require a wider outer ring.
    const outerRadius=Math.max(
      340,
      Math.sqrt(ids.length)*125,
      ids.filter(id=>degree.get(id)<=1)
        .reduce((s,id)=>s+dims.get(id).w+80,0)/(Math.PI*2)
    );
    const targetRadius=new Map();
    const positions=new Map();

    for(const id of queue) {
      if(id===hub) {
        targetRadius.set(id,0);
        positions.set(id,{x:0,y:0,vx:0,vy:0});
        continue;
      }
      const d=degree.get(id);
      const low=d<=1;
      const importance=d/maxDegree;
      const layer=depth.get(id);
      let radius=low
        ?Math.min(240,outerRadius*.55)+(layer-1)*100
        :Math.max(190,(1-importance)*outerRadius*.75)+
          (layer-1)*120;

      const p=parent.get(id);
      const edgeLength=lengths.get(pairKey(id,p))||220;
      radius=Math.max(
        radius,(targetRadius.get(p)||0)+edgeLength*.65
      );
      radius*=.92+Math.random()*.16;
        targetRadius.set(id,radius);
      const angle=angles.get(id);
      positions.set(id,{
        x:Math.cos(angle)*radius,
        y:Math.sin(angle)*radius,vx:0,vy:0
      });
    }

    const pairs=[];
    const seen=new Set();
    for(const a of ids) {
      for(const b of adjacency.get(a)) {
        const key=pairKey(a,b);
        if(seen.has(key)) continue;
        seen.add(key);
        pairs.push([a,b,lengths.get(key)||220]);
      }
    }

    // Relax only when auto-layout is requested.
    // No physics is added to idle or drag rendering.
    const deadline=performance.now()+Math.min(
      300,80+ids.length*3
    );
    for(let step=0;step<150;step++) {
      if(performance.now()>deadline) break;

      for(let i=0;i<ids.length;i++) {
        for(let j=i+1;j<ids.length;j++) {
          const ai=ids[i],bi=ids[j];
          const a=positions.get(ai),b=positions.get(bi);
          let dx=b.x-a.x,dy=b.y-a.y;
          let distance=Math.hypot(dx,dy);
          if(distance<.01) {
            const angle=(i+j+1)*2.399963;
            dx=Math.cos(angle);dy=Math.sin(angle);distance=1;
          }
          let force=Math.min(
            12,22000/Math.max(400,distance*distance)
          );
          const minX=(dims.get(ai).w+dims.get(bi).w)/2+70;
          if(Math.abs(dx)<minX&&Math.abs(dy)<100) force+=16;
          a.vx-=dx/distance*force;
          a.vy-=dy/distance*force;
          b.vx+=dx/distance*force;
          b.vy+=dy/distance*force;
        }
      }

      for(const [ai,bi,length] of pairs) {
        const a=positions.get(ai),b=positions.get(bi);
        const dx=b.x-a.x,dy=b.y-a.y;
        const distance=Math.hypot(dx,dy)||1;
        // Leaf links do not pull peripheral nodes back to the center.
        const leaf=degree.get(ai)<=1||degree.get(bi)<=1;
        const force=(distance-length)*(leaf?.045:.015);
        a.vx+=dx/distance*force;
        a.vy+=dy/distance*force;
        b.vx-=dx/distance*force;
        b.vy-=dy/distance*force;
      }

      for(const id of ids) {
        const p=positions.get(id);
        if(id===hub) {
          p.x=0;p.y=0;p.vx=0;p.vy=0;
          continue;
        }

        const radius=Math.hypot(p.x,p.y)||1;
        const desired=targetRadius.get(id);
        const low=degree.get(id)<=1;
        // Low-degree nodes strongly retain their outer placement.
        const radial=(desired-radius)*(low?.004:.015);
        p.vx+=p.x/radius*radial;
        p.vy+=p.y/radius*radial;

        // Keep branches separated without rigidly fixing coordinates.
        const angle=angles.get(id);
        const tx=Math.cos(angle)*desired;
        const ty=Math.sin(angle)*desired;
        p.vx+=(tx-p.x)*.002;
        p.vy+=(ty-p.y)*.002;

        const speed=Math.hypot(p.vx,p.vy);
        if(speed>14) {
          p.vx*=14/speed;p.vy*=14/speed;
        }
        p.x+=p.vx;p.y+=p.vy;
        p.vx*=.6;p.vy*=.6;

        /* Low-degree nodes have no minimum outer radius. */
      }
    }

    // HOUSE_DM_REL_LOCAL_CENTERS_V1
    // Secondary hubs sit among their direct neighbors.
    // Only runs during explicit auto-layout.
    const secondaryHubs=ids.filter(id=>
      id!==hub&&degree.get(id)>=3
    ).sort((a,b)=>
      degree.get(b)-degree.get(a)||a.localeCompare(b)
    );

    const hubOrigins=new Map(secondaryHubs.map(id=>{
      const p=positions.get(id);
      return [id,{x:p.x,y:p.y}];
    }));

    for(let pass=0;pass<18;pass++) {
      const proposals=new Map();

      for(const id of secondaryHubs) {
        const neighbors=[...adjacency.get(id)].filter(
          k=>positions.has(k)
        );
        if(!neighbors.length) continue;

        let x=0,y=0,total=0;
        for(const k of neighbors) {
          const p=positions.get(k);
          // Slightly favor stronger connected centers,
          // without letting the global hub dominate.
          const weight=k===hub
            ?1.25
            :degree.get(k)>degree.get(id)?1.15:1;
          x+=p.x*weight;
          y+=p.y*weight;
          total+=weight;
        }

        x/=total;
        y/=total;

        const origin=hubOrigins.get(id);
        const p=positions.get(id);

        // Most of the target comes from neighbor placement.
        // Keep a small branch anchor to reduce hub collapse.
        const tx=x*.90+origin.x*.10;
        const ty=y*.90+origin.y*.10;
        proposals.set(id,{
          x:p.x+(tx-p.x)*.35,
          y:p.y+(ty-p.y)*.35
        });
      }

      // Simultaneous updates avoid dependence on iteration order.
      for(const [id,next] of proposals) {
        Object.assign(positions.get(id),{
          x:next.x,y:next.y,vx:0,vy:0
        });
      }
    }
    // HOUSE_DM_REL_SHORT_LEAVES_V1
    // Place degree-one nodes near their only neighbor.
    // Keep an outward direction without forcing a distant outer ring.
    for(const id of ids) {
      if(id===hub||degree.get(id)!==1) continue;
      const neighbor=adjacency.get(id).values().next().value;
      const anchor=positions.get(neighbor);
      const p=positions.get(id);
      if(!anchor||!p) continue;

      const center=positions.get(hub);
      let dx=anchor.x-center.x,dy=anchor.y-center.y;
      if(Math.hypot(dx,dy)<1) {
        dx=p.x-anchor.x;
        dy=p.y-anchor.y;
      }
      if(Math.hypot(dx,dy)<1) {
        const angle=angles.get(id)||0;
        dx=Math.cos(angle);
        dy=Math.sin(angle);
      }

      // Small variation supports repeated layout attempts.
      const angle=Math.atan2(dy,dx)+(Math.random()-.5)*.65;
      const length=Math.max(
        150,(lengths.get(pairKey(id,neighbor))||220)-35
      );
      p.x=anchor.x+Math.cos(angle)*length;
      p.y=anchor.y+Math.sin(angle)*length;
      p.vx=0;
      p.vy=0;
    }
    // Final rectangle separation; prefer moving low-degree nodes.
    for(let pass=0;pass<45;pass++) {
      let changed=false;
      for(let i=0;i<ids.length;i++) {
        for(let j=i+1;j<ids.length;j++) {
          const ai=ids[i],bi=ids[j];
          const a=positions.get(ai),b=positions.get(bi);
          const dx=b.x-a.x,dy=b.y-a.y;
          const ox=(dims.get(ai).w+dims.get(bi).w)/2+
            65-Math.abs(dx);
          const oy=95-Math.abs(dy);
          if(ox<=0||oy<=0) continue;
          changed=true;
          const axis=ox<oy?'x':'y';
          const amount=(axis==='x'?ox:oy)+1;
          const sign=Math.sign(axis==='x'?dx:dy)||1;
          if(ai===hub) b[axis]+=sign*amount;
          else if(bi===hub) a[axis]-=sign*amount;
          else if(degree.get(ai)<degree.get(bi)) {
            a[axis]-=sign*amount;
          } else if(degree.get(bi)<degree.get(ai)) {
            b[axis]+=sign*amount;
          } else {
            a[axis]-=sign*amount/2;
            b[axis]+=sign*amount/2;
          }
        }
      }
      if(!changed) break;
    }

    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const id of ids) {
      const p=positions.get(id),d=dims.get(id);
      minX=Math.min(minX,p.x-d.w/2);
      maxX=Math.max(maxX,p.x+d.w/2);
      minY=Math.min(minY,p.y-16);
      maxY=Math.max(maxY,p.y+16);
    }
    packed.push({
      ids,positions,minX,minY,w:maxX-minX,h:maxY-minY
    });
  }

  const area=packed.reduce((s,c)=>s+(c.w+220)*(c.h+220),0);
  const rowLimit=Math.max(1100,Math.sqrt(area)*1.3);
  let x=0,y=0,rowHeight=0;
  for(const c of packed) {
    if(x&&x+c.w>rowLimit) {
      x=0;y+=rowHeight+220;rowHeight=0;
    }
    for(const id of c.ids) {
      const p=c.positions.get(id);
      Object.assign(sim.get(id),{
        x:p.x-c.minX+x,y:p.y-c.minY+y,vx:0,vy:0
      });
    }
    x+=c.w+220;
    rowHeight=Math.max(rowHeight,c.h);
  }
}

// HOUSE_DM_REL_ENGINE_REBUILD_V1
// Cached model; O(nodes + edges) geometry during drag.
// No live force simulation or per-frame graph serialization.
const NEIGHBOR_PULL=.10;
const NEIGHBOR_LIMIT=24;
let engineModel=null;
let engineDirty=true;
let labelPlacementDirty=true;

function engineInvalidate() {
  if(pointer) cancelPointer();
  if(layout) cancelLayout();
  engineDirty=true;
  labelPlacementDirty=true;
    syncAnimation();
}

function engineSprite(text,w,h,color,bg,node=false,dead=false) {
  const canvas=document.createElement('canvas');
  const scale=2;
  canvas.width=Math.ceil((w+8)*scale);
  canvas.height=Math.ceil((h+8)*scale);
  const ctx=canvas.getContext('2d');
  ctx.scale(scale,scale);
  const cx=(w+8)/2,cy=(h+8)/2;
  pillPath(ctx,cx,cy,w,h,node?h/2:6);
  ctx.fillStyle=node?color:bg;
  ctx.globalAlpha=dead?.6:1;
  ctx.fill();
  ctx.globalAlpha=1;
  ctx.strokeStyle=node?bg:color;
  ctx.lineWidth=node?3:1.2;
  ctx.stroke();
  ctx.font=node?'bold 14px sans-serif':'bold 12px sans-serif';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillStyle=node?'#ffffff':color;
  ctx.fillText(text,cx,cy+1);
  return {canvas,w:w+8,h:h+8};
}

function engineEnsure(ctx) {
  if(!engineDirty&&engineModel) return engineModel;
  ensureUI();
  const nodes=visibleNodes();
  const bg=themeColor('--bg','#ffffff');
  const mute=themeColor('--mute','#888888');
  const map=new Map();
  const dims=new Map();
  const adj=new Map();
  ctx.save();
  ctx.font='bold 14px sans-serif';
  nodes.forEach((n,i)=>{
    const w=Math.max(40,ctx.measureText(n.name).width+24);
    const dim={w,h:32};
    dims.set(n.id,dim);
    map.set(n.id,{
      ...n,phase:i*2.3999632297,
      sprite:engineSprite(
        n.name,w,32,n.dead?mute:n.color,bg,true,n.dead
      )
    });
    adj.set(n.id,new Set());
  });

  const edges=[];
  const groups=new Map();
  ctx.font='bold 12px sans-serif';
  for(const relation of D.relations) {
    const from=nodeKey(relation.fromType,relation.fromId);
    const to=nodeKey(relation.toType,relation.toId);
    if(!map.has(from)||!map.has(to)) continue;
    const style=REL_STYLES[relation.style]||REL_STYLES.normal;
    const text=String(relation.label||'');
    const w=text?ctx.measureText(text).width+16:0;
    const pair=JSON.stringify([from,to].sort());
    const edge={
      id:relation.id,from,to,style,dir:relation.dir,text,w,
      lane:0,labelDx:0,labelDy:0,
      sprite:text?engineSprite(text,w,20,style.color,bg):null
    };
    edges.push(edge);
    if(!groups.has(pair)) groups.set(pair,[]);
    groups.get(pair).push(edge);
    if(from!==to) {
      adj.get(from).add(to);
      adj.get(to).add(from);
    }
  }
  for(const group of groups.values()) {
    group.forEach((e,i)=>{
      e.lane=i;
      e.shift=Math.max(-10,Math.min(
        10,(i-(group.length-1)/2)*6
      ));
      e.labelDy=(i-(group.length-1)/2)*25;
    });
  }
  ctx.restore();
  nodeDims=dims;
  engineModel={
    nodes:[...map.values()],map,adj,edges,bg,mute
  };
  engineDirty=false;
  labelPlacementDirty=true;
  return engineModel;
}

// HOUSE_DM_REL_NO_FLOAT_V1
function displayPosition(node) {
  if(pointer?.frozen) {
    return pointer.positions?.get(node.id)||
      pointer.frozen.get(node.id)||
      positionOf(D.ui.relPositions[node.id]);
  }
  if(layout) {
    return layout.current.get(node.id)||
      positionOf(D.ui.relPositions[node.id]);
  }
  return positionOf(D.ui.relPositions[node.id]);
}

export function relCenterView() {
  const canvas=byId('relCanvas');
  if(!canvas?.clientWidth||!canvas.clientHeight) return false;
  const ctx=canvas.getContext('2d');
  if(!ctx) return false;
  const model=engineEnsure(ctx);
  const positions=model.nodes.map(displayPosition).filter(Boolean);
  if(!positions.length) return false;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(let i=0;i<model.nodes.length;i++) {
    const n=model.nodes[i],p=displayPosition(n);
    if(!p) continue;
    const d=nodeDims.get(n.id);
    minX=Math.min(minX,p.x-d.w/2);
    maxX=Math.max(maxX,p.x+d.w/2);
    minY=Math.min(minY,p.y-16);
    maxY=Math.max(maxY,p.y+16);
  }
  const width=canvas.clientWidth,height=canvas.clientHeight;
  const pad=Math.min(70,width/4,height/4);
  relView.zoom=Math.max(.2,Math.min(
    1.5,(width-pad*2)/Math.max(1,maxX-minX),
    (height-pad*2)/Math.max(1,maxY-minY)
  ));
  relView.panX=width/2-(minX+maxX)/2*relView.zoom;
  relView.panY=height/2-(minY+maxY)/2*relView.zoom;
  drawRelCanvas();
  return true;
}

function zoomAt(nextZoom,sx,sy) {
  const next=Math.min(3,Math.max(.2,nextZoom));
  const ratio=next/relView.zoom;
  relView.panX=sx-(sx-relView.panX)*ratio;
  relView.panY=sy-(sy-relView.panY)*ratio;
  relView.zoom=next;
  drawRelCanvas();
}

export function relZoom(delta) {
  const canvas=byId('relCanvas');
  const change=Number(delta);
  if(!canvas||!Number.isFinite(change)) return false;
  zoomAt(relView.zoom+change,
    canvas.clientWidth/2,canvas.clientHeight/2);
  return true;
}

function screenPoint(event,canvas) {
  const rect=pointer?.canvas===canvas
    ?pointer.rect:canvas.getBoundingClientRect();
  return {x:event.clientX-rect.left,y:event.clientY-rect.top};
}

function toWorld(p) {
  return {
    x:(p.x-relView.panX)/relView.zoom,
    y:(p.y-relView.panY)/relView.zoom
  };
}

function cancelLayout() {
  layout=null;
  labelPlacementDirty=true;
}

// HOUSE_DM_REL_RANDOM_LAYOUT_V1
function relShuffleBranches(items) {
  const result=items.slice();
  for(let i=result.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}

function relRandomLayoutScore(sim,nodes,links) {
  const segments=[];
  const seen=new Set();
  for(const [a,b] of links) {
    if(a===b) continue;
    const key=JSON.stringify([a,b].sort());
    if(seen.has(key)) continue;
    seen.add(key);
    const p=sim.get(a),q=sim.get(b);
    if(p&&q) segments.push({a,b,p,q});
  }

  const orient=(a,b,c)=>
    (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const intersects=(a,b,c,d)=>{
    const u=orient(a,b,c),v=orient(a,b,d);
    const s=orient(c,d,a),t=orient(c,d,b);
    return ((u>0&&v<0)||(u<0&&v>0))&&
      ((s>0&&t<0)||(s<0&&t>0));
  };

  let crossings=0;
  // Bound scoring work for unusually large graphs.
  const limit=60000;
  let checks=0;
  outer:
  for(let i=0;i<segments.length;i++) {
    const a=segments[i];
    for(let j=i+1;j<segments.length;j++) {
      if(++checks>limit) break outer;
      const b=segments[j];
      if(a.a===b.a||a.a===b.b||
        a.b===b.a||a.b===b.b) continue;
      if(intersects(a.p,a.q,b.p,b.q)) crossings++;
    }
  }

  let collisions=0,closePenalty=0;
  checks=0;
  outerNodes:
  for(let i=0;i<nodes.length;i++) {
    const a=sim.get(nodes[i].id);
    if(!a) return Infinity;
    const da=nodeDims.get(nodes[i].id)||{w:90,h:32};
    for(let j=i+1;j<nodes.length;j++) {
      if(++checks>limit) break outerNodes;
      const b=sim.get(nodes[j].id);
      if(!b) return Infinity;
      const db=nodeDims.get(nodes[j].id)||{w:90,h:32};
      const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);
      if(dx<(da.w+db.w)/2+12&&dy<44) collisions++;
      if(dx<(da.w+db.w)/2+45&&dy<80) closePenalty++;
    }
  }

  // Prioritize node separation, then fewer edge crossings.
  return collisions*100000+crossings*1000+closePenalty;
}

function relChooseRandomLayout(sim,nodes,links) {
  let best=null,bestScore=Infinity;
  for(let attempt=0;attempt<3;attempt++) {
    const candidate=new Map(
      [...sim].map(([id,p])=>[id,{...p}])
    );
    galaxyLayout(candidate,nodes,links);
    if([...candidate.values()].some(p=>
      !Number.isFinite(p.x)||!Number.isFinite(p.y)
    )) continue;
    const score=relRandomLayoutScore(candidate,nodes,links);
    if(score<bestScore) {
      best=candidate;
      bestScore=score;
    }
  }
  if(best) {
    for(const [id,p] of best) Object.assign(sim.get(id),p);
  } else {
    // Let the existing validity check reject failed candidates.
    for(const p of sim.values()) p.x=NaN;
  }
}

export function relAutoLayout() {
  if(!canAnimate()) return false;
  cancelPointer();
  cancelLayout();
  ensurePositions();
  const canvas=byId('relCanvas');
  const ctx=canvas?.getContext('2d');
  if(!ctx) return false;
  const model=engineEnsure(ctx);
  const nodes=model.nodes;
  if(nodes.length<2) return false;
  const sim=new Map(),starts=new Map(),references=new Map();
  for(const node of nodes) {
    const p=displayPosition(node);
    starts.set(node.id,p);
    references.set(node.id,D.ui.relPositions[node.id]);
    sim.set(node.id,{...p,vx:0,vy:0});
  }
  const links=model.edges.filter(e=>e.from!==e.to)
    .map(e=>[e.from,e.to]);
  relChooseRandomLayout(sim,nodes,links);
  if([...sim.values()].some(p=>
    !Number.isFinite(p.x)||!Number.isFinite(p.y)
  )) {
    toast('自动布局已取消：计算结果无效');
    return false;
  }
  layout={
    starts,references,targets:sim,current:new Map(starts),
    startTime:performance.now(),nodes
  };
  syncAnimation();
  return true;
}

function updateLayout(now) {
  const state=layout;
  if(!state) return;
  if(!state.nodes.every(n=>
    D.ui.relPositions[n.id]===state.references.get(n.id)&&
    !D.ui.relHidden[n.id]
  )) {
    cancelLayout();
    return;
  }
  const progress=Math.min(1,Math.max(
    0,(now-state.startTime)/500
  ));
  const eased=1-Math.pow(1-progress,3);
  for(const n of state.nodes) {
    const a=state.starts.get(n.id),b=state.targets.get(n.id);
    state.current.set(n.id,{
      x:a.x+(b.x-a.x)*eased,y:a.y+(b.y-a.y)*eased
    });
  }
  if(progress<1) return;
  for(const n of state.nodes) {
    D.ui.relPositions[n.id]={...state.current.get(n.id)};
  }
  layout=null;
  labelPlacementDirty=true;
  if(persist()) toast('✨ 随机布局已更新 · 3个候选择优');
  relCenterView();
}

function pillPath(ctx,x,y,width,height,radius) {
  const l=x-width/2,t=y-height/2;
  ctx.beginPath();
  ctx.moveTo(l+radius,t);
  ctx.arcTo(l+width,t,l+width,t+height,radius);
  ctx.arcTo(l+width,t+height,l,t+height,radius);
  ctx.arcTo(l,t+height,l,t,radius);
  ctx.arcTo(l,t,l+width,t,radius);
  ctx.closePath();
}

function straightExit(center,dx,dy,dim,ox,oy) {
  const hw=dim.w/2+5,hh=dim.h/2+5;
  const tx=Math.abs(dx)<1e-8?Infinity:
    ((dx>0?hw:-hw)-ox)/dx;
  const ty=Math.abs(dy)<1e-8?Infinity:
    ((dy>0?hh:-hh)-oy)/dy;
  const t=Math.max(0,Math.min(tx,ty));
  return {
    x:center.x+ox+dx*t,
    y:center.y+oy+dy*t
  };
}

function engineRoutes(model) {
  const routes=[];
  for(const e of model.edges) {
    const a=renderPositions.get(e.from);
    const b=renderPositions.get(e.to);
    if(!a||!b) continue;
    const da=nodeDims.get(e.from),db=nodeDims.get(e.to);
    let points;
    if(e.from===e.to) {
      const gap=35+e.lane*22;
      points=[
        {x:a.x-da.w/4,y:a.y-21},
        {x:a.x-da.w/4,y:a.y-21-gap},
        {x:a.x+da.w/2+gap,y:a.y-21-gap},
        {x:a.x+da.w/2+gap,y:a.y},
        {x:a.x+da.w/2+5,y:a.y}
      ];
    } else {
      let dx=b.x-a.x,dy=b.y-a.y;
      const distance=Math.hypot(dx,dy);
      if(distance<.1) continue;
      dx/=distance;dy/=distance;
      const sign=e.from<e.to?1:-1;
      const shift=e.shift*sign;
      const ox=-dy*shift,oy=dx*shift;
      points=[
        straightExit(a,dx,dy,da,ox,oy),
        straightExit(b,-dx,-dy,db,ox,oy)
      ];
    }
    const s=points[0],t=points[1];
    const base=e.from===e.to
      ?{x:(points[1].x+points[2].x)/2,y:points[1].y}
      :{x:(s.x+t.x)/2,y:(s.y+t.y)/2};
    const x=base.x+e.labelDx,y=base.y+e.labelDy;
    routes.push({
      e,points,base,x,y,
      labelRect:e.text?{
        l:x-e.w/2,r:x+e.w/2,t:y-10,b:y+10
      }:null
    });
  }
  return routes;
}

function enginePlaceLabels(routes) {
  const boxes=[...renderPositions].map(([id,p])=>{
    const d=nodeDims.get(id);
    return {l:p.x-d.w/2-5,r:p.x+d.w/2+5,
      t:p.y-21,b:p.y+21};
  });
  const accepted=[];
  const overlap=(a,b)=>a.l<b.r+5&&a.r+5>b.l&&
    a.t<b.b+5&&a.b+5>b.t;
  // One bounded pass after model/layout/drag changes, never during drag.
  const deadline=performance.now()+12;
  for(const r of routes) {
    if(!r.labelRect) continue;
    if(performance.now()>deadline) break;
    const e=r.e;
    const origin=e.labelDy;
    let best=null;
    for(const delta of [0,-26,26,-52,52,-78,78]) {
      const y=r.base.y+origin+delta;
      const rect={
        l:r.base.x-e.w/2,r:r.base.x+e.w/2,
        t:y-10,b:y+10
      };
      if(!boxes.some(b=>overlap(rect,b))&&
         !accepted.some(b=>overlap(rect,b))) {
        best={y,rect};
        break;
      }
    }
    if(best) {
      e.labelDx=0;
      e.labelDy=best.y-r.base.y;
      r.x=r.base.x;r.y=best.y;r.labelRect=best.rect;
    }
    accepted.push(r.labelRect);
  }
  labelPlacementDirty=false;
}

function straightArrow(ctx,a,b) {
  const angle=Math.atan2(b.y-a.y,b.x-a.x);
  ctx.setLineDash([]);
  ctx.beginPath();ctx.moveTo(b.x,b.y);
  ctx.lineTo(b.x-11*Math.cos(angle-.45),
    b.y-11*Math.sin(angle-.45));
  ctx.lineTo(b.x-11*Math.cos(angle+.45),
    b.y-11*Math.sin(angle+.45));
  ctx.closePath();ctx.fill();
}

function engineDrawEdges(ctx,model) {
  const routes=engineRoutes(model);
  if(labelPlacementDirty&&!pointer&&!layout) {
    enginePlaceLabels(routes);
  }
  edgePaths=routes.map(r=>({
    id:r.e.id,points:r.points,labelRect:r.labelRect
  }));
  for(const r of routes) {
    const e=r.e,points=r.points;
    const selected=activePopupEdgeId!=null&&
      sameId(activePopupEdgeId,e.id);
    const hovered=hoveredEdgeId!=null&&
      sameId(hoveredEdgeId,e.id);
    ctx.strokeStyle=e.style.color;
    ctx.fillStyle=e.style.color;
    ctx.lineWidth=selected?3.5:hovered?3:2;
    ctx.lineJoin='round';
    ctx.lineCap='round';
    ctx.setLineDash(e.style.dash?[8,6]:[]);
    ctx.beginPath();
    ctx.moveTo(points[0].x,points[0].y);
    for(let i=1;i<points.length;i++) {
      ctx.lineTo(points[i].x,points[i].y);
    }
    ctx.stroke();
    straightArrow(ctx,points.at(-2),points.at(-1));
    if(e.dir==='both') straightArrow(ctx,points[1],points[0]);
  }
  ctx.setLineDash([]);
  for(const r of routes) {
    const sprite=r.e.sprite;
    if(!sprite) continue;
    if(Math.abs(r.e.labelDx)+Math.abs(r.e.labelDy)>2) {
      ctx.strokeStyle=r.e.style.color;
      ctx.lineWidth=1;
      ctx.globalAlpha=.5;
      ctx.beginPath();
      ctx.moveTo(r.base.x,r.base.y);ctx.lineTo(r.x,r.y);
      ctx.stroke();ctx.globalAlpha=1;
    }
    ctx.drawImage(sprite.canvas,
      r.x-sprite.w/2,r.y-sprite.h/2,sprite.w,sprite.h);
  }
}

export function drawRelCanvas() {
  const canvas=byId('relCanvas');
  if(!canvas||!canAnimate()) return;
  const wrap=byId('relCanvasWrap');
  const width=wrap?.clientWidth||0,height=wrap?.clientHeight||0;
  if(!width||!height) return;
  const ctx=canvas.getContext('2d');
  if(!ctx) return;
  // Cap backing resolution to avoid excessive high-DPI fill cost.
  const dpr=Math.min(2,Math.max(
    1,finite(window.devicePixelRatio,1)
  ));
  const pw=Math.round(width*dpr),ph=Math.round(height*dpr);
  if(canvas.width!==pw) canvas.width=pw;
  if(canvas.height!==ph) canvas.height=ph;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,width,height);
  const model=engineEnsure(ctx);
  renderPositions.clear();
  for(const n of model.nodes) {
    const p=displayPosition(n);
    if(p) renderPositions.set(n.id,p);
  }
  ctx.save();
  ctx.translate(relView.panX,relView.panY);
  ctx.scale(relView.zoom,relView.zoom);
  engineDrawEdges(ctx,model);
  if(pointer?.kind==='connect') {
    const a=renderPositions.get(pointer.node.id);
    if(a) {
      ctx.strokeStyle=REL_STYLES[defStyle].color;
      ctx.lineWidth=2.5;ctx.setLineDash([8,6]);
      ctx.beginPath();ctx.moveTo(a.x,a.y);
      ctx.lineTo(pointer.current.x,pointer.current.y);
      ctx.stroke();ctx.setLineDash([]);
    }
  }
  for(const n of model.nodes) {
    const p=renderPositions.get(n.id);
    if(!p) continue;
    const sprite=n.sprite;
    ctx.drawImage(sprite.canvas,
      p.x-sprite.w/2,p.y-sprite.h/2,sprite.w,sprite.h);
  }
  ctx.restore();
}

function hitNode(point) {
  const nodes=engineModel?.nodes||[];
  for(let i=nodes.length-1;i>=0;i--) {
    const n=nodes[i],p=renderPositions.get(n.id);
    const d=nodeDims.get(n.id);
    if(p&&d&&Math.abs(point.x-p.x)<=d.w/2+5&&
      Math.abs(point.y-p.y)<=d.h/2+5) return n;
  }
  return null;
}

function pointToSegment(p,a,b) {
  const dx=b.x-a.x,dy=b.y-a.y;
  const length=dx*dx+dy*dy;
  if(!length) return Math.hypot(p.x-a.x,p.y-a.y);
  const t=Math.min(1,Math.max(
    0,((p.x-a.x)*dx+(p.y-a.y)*dy)/length
  ));
  return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
}

function hitEdge(point) {
  for(let i=edgePaths.length-1;i>=0;i--) {
    const edge=edgePaths[i],box=edge.labelRect;
    if(box&&point.x>=box.l&&point.x<=box.r&&
      point.y>=box.t&&point.y<=box.b) return edge.id;
    for(let j=1;j<edge.points.length;j++) {
      if(pointToSegment(point,edge.points[j-1],edge.points[j])
        <10/relView.zoom) return edge.id;
    }
  }
  return null;
}

function releasePointer(state) {
  if(!state) return;
  state.canvas.style.cursor='default';
  window._dragNodeId=null;
  try {
    if(state.canvas.hasPointerCapture(state.pointerId)) {
      state.canvas.releasePointerCapture(state.pointerId);
    }
  } catch(error) {
    console.warn('释放关系图指针捕获失败：',error);
  }
}

function cancelPointer() {
  const state=pointer;
  pointer=null;
  if(state?.kind==='pan') relView={...state.startView};
  releasePointer(state);
  hoveredEdgeId=null;
  labelPlacementDirty=true;
    syncAnimation();
}

function movePointer(event) {
  const state=pointer;
  if(!state||event.pointerId!==state.pointerId) return;
  // Keep only the latest event. Geometry is applied once per frame.
  state.latest={
    x:event.clientX-state.rect.left,
    y:event.clientY-state.rect.top
  };
}

function applyPointer() {
  const state=pointer;
  if(!state) return;
  if(state.edit!==uiState.edit||!canAnimate()||
    byId('relCanvas')!==state.canvas) {
    cancelPointer();
    return;
  }
  const screen=state.latest;
  if(Math.hypot(screen.x-state.startScreen.x,
    screen.y-state.startScreen.y)>3) state.moved=true;
  if(!state.moved) return;
  if(state.kind==='pan') {
    relView.panX=state.startView.panX+
      screen.x-state.startScreen.x;
    relView.panY=state.startView.panY+
      screen.y-state.startScreen.y;
    return;
  }
  const world=toWorld(screen);
  if(state.kind==='connect') {
    state.current=world;
    return;
  }
  state.current={
    x:world.x+state.offset.x,y:world.y+state.offset.y
  };
  const dx=state.current.x-state.startPosition.x;
  const dy=state.current.y-state.startPosition.y;
  const distance=Math.hypot(dx,dy);
  const ratio=distance
    ?Math.min(NEIGHBOR_PULL,NEIGHBOR_LIMIT/distance):0;
  for(const id of state.affected) {
    const old=state.frozen.get(id);
    if(!old) continue;
    const weight=id===state.node.id?1:ratio;
    state.positions.set(id,{
      x:old.x+dx*weight,y:old.y+dy*weight
    });
  }
}

function finishPointer(event) {
  const state=pointer;
  if(!state||event.pointerId!==state.pointerId) return;
  movePointer(event);
  applyPointer();
  if(pointer!==state) return;
  const screen=state.latest;
  const world=toWorld(screen);
  // Refresh hit geometry while positions are still frozen.
  drawRelCanvas();
  const target=state.kind==='connect'?hitNode(world):null;
  const edge=!state.moved?hitEdge(world):null;
  pointer=null;
  releasePointer(state);
  labelPlacementDirty=true;

  if(state.moved&&state.kind==='node') {
    const valid=state.affected.every(id=>{
      const ref=state.references.get(id);
      const p=D.ui.relPositions[id];
      const before=state.saved.get(id);
      return p===ref&&before&&
        Number(p?.x)===before.x&&Number(p?.y)===before.y&&
        !D.ui.relHidden[id];
    });
    if(valid) {
      for(const id of state.affected) {
        const p=state.positions.get(id);
        if(p) D.ui.relPositions[id]={x:p.x,y:p.y};
      }
      persist();
    } else toast('布局数据已变化，本次拖动未保存');
  } else if(state.moved&&state.kind==='connect'&&
    uiState.edit&&target&&target.id!==state.node.id) {
    const source=engineModel?.map.get(state.node.id);
    if(source) {
      D.relations.push({
        id:uid(),
        fromType:source.type,fromId:source.rawId,
        toType:target.type,toId:target.rawId,
        label:'',style:defStyle,dir:defDir
      });
      if(commit()) toast(`已连接：${source.name} → ${target.name}`);
    }
  } else if(!state.moved&&state.button===0&&
    uiState.edit&&!state.node) {
    if(edge!=null) showEdgePopup(edge,screen.x,screen.y);
    else hideEdgePopup();
  }
  drawRelCanvas();
}

function bindCanvas(canvas) {
  if(!canvas||boundCanvases.has(canvas)) return;
  boundCanvases.add(canvas);
  canvas.addEventListener('contextmenu',event=>{
    // Only the relationship canvas suppresses the browser menu.
    event.preventDefault();
  });

  canvas.addEventListener('pointerdown',event=>{
    if(!canAnimate()||pointer||event.isPrimary===false||
      (event.button!==0&&event.button!==2)) return;
    flushEdits();
    cancelLayout();
    drawRelCanvas();
    const rect=canvas.getBoundingClientRect();
    const screen={
      x:event.clientX-rect.left,y:event.clientY-rect.top
    };
    const world=toWorld(screen);
    const node=hitNode(world);
    const stored=node&&renderPositions.get(node.id);
    if(node&&!stored) return;
    const kind=node
      ?(uiState.edit&&event.button===0?'connect':'node')
      :'pan';
    const frozen=new Map(
      [...renderPositions].map(([id,p])=>[id,{...p}])
    );
    const affected=node
      ?[node.id,...(engineModel.adj.get(node.id)||[])]:[];
    const references=new Map(),saved=new Map();
    for(const id of affected) {
      references.set(id,D.ui.relPositions[id]);
      saved.set(id,positionOf(D.ui.relPositions[id]));
    }
    pointer={
      canvas,rect,pointerId:event.pointerId,button:event.button,
      edit:uiState.edit,kind,node,moved:false,
      startScreen:screen,latest:screen,startView:{...relView},
      frozen,positions:new Map(),affected,references,saved,
      startPosition:stored?{...stored}:world,
      current:kind==='connect'?world:(stored?{...stored}:world),
      offset:stored
        ?{x:stored.x-world.x,y:stored.y-world.y}:{x:0,y:0}
    };
    if(kind==='node') window._dragNodeId=node.id;
    hoveredEdgeId=null;
    canvas.style.cursor=kind==='connect'?'crosshair':
      kind==='node'?'grabbing':'move';
    event.preventDefault();
    try {canvas.setPointerCapture(event.pointerId);}
    catch(error) {
      console.warn('关系图指针捕获失败：',error);
    }
    syncAnimation();
  });

  canvas.addEventListener('pointermove',event=>{
    if(pointer) return;
    const world=toWorld(screenPoint(event,canvas));
    const node=hitNode(world);
    hoveredEdgeId=uiState.edit&&!node?hitEdge(world):null;
      syncAnimation();
    canvas.style.cursor=node
      ?(uiState.edit?'crosshair':'grab')
      :(hoveredEdgeId!=null?'pointer':'default');
  });
  canvas.addEventListener('pointerleave',()=>{
    if(!pointer) {
      hoveredEdgeId=null;canvas.style.cursor='default';
        syncAnimation();
    }
  });
  canvas.addEventListener('lostpointercapture',event=>{
    if(pointer&&event.pointerId===pointer.pointerId) {
      cancelPointer();
    }
  });
  canvas.addEventListener('wheel',event=>{
    if(!canAnimate()||pointer||!event.deltaY||event.ctrlKey) return;
    event.preventDefault();
    const p=screenPoint(event,canvas);
    zoomAt(relView.zoom+(event.deltaY>0?-.15:.15),p.x,p.y);
  },{passive:false});
}

window.addEventListener('pointermove',movePointer);
window.addEventListener('pointerup',finishPointer);
window.addEventListener('pointercancel',event=>{
  if(pointer&&event.pointerId===pointer.pointerId) cancelPointer();
});

function stopAnimation() {
  if(frameId!=null) cancelAnimationFrame(frameId);
  frameId=null;
}

function syncAnimation() {
  if(!canAnimate()) {
    stopAnimation();
    return;
  }
  if(frameId!=null) return;

  function tick(now) {
    frameId=null;
    if(!canAnimate()) return;
    applyPointer();
    updateLayout(now);
    drawRelCanvas();

    // Idle graph does not continually redraw.
    // Only active gestures and auto-layout need consecutive frames.
    if(canAnimate()&&(pointer||layout)) {
      frameId=requestAnimationFrame(tick);
    }
  }
  frameId=requestAnimationFrame(tick);
}

function suspend() {
  cancelPointer();
  cancelLayout();
  stopAnimation();
  cancelAnimationFrame(centerFrame);
  centerFrame=null;
  hideEdgePopup();
  flushEdits();
}

// ── 页面事件委托 ──────────────────────────────────────────

document.addEventListener('click', event => {
  const root = event.target.closest?.('#libPageRelation');
  if (!root) return;

  // checkbox 交给 change 处理，避免切换两次。
  if (event.target.matches?.('[data-rel-visible]')) {
    event.stopPropagation();
    return;
  }

  const element = event.target.closest?.('[data-rel-action]');
  if (!element || !root.contains(element)) return;
  event.preventDefault();
  event.stopPropagation();

  const id = element.closest('[data-relation-id]')?.dataset.relationId;
  switch (element.dataset.relAction) {
    case 'center': return relCenterView();
    case 'layout': return relAutoLayout();
    case 'add': return addRelation();
    case 'delete': return delRelation(id);
    case 'popup-close':
      flushEdits();
      return hideEdgePopup();
    case 'node-toggle': return toggleRelNode(element.dataset.nodeId);
    case 'default-style': return setDefStyle(element.dataset.relValue);
    case 'default-dir': return setDefDir(element.dataset.relValue);
    case 'edit-tag':
      return relEdit(id, element.dataset.relField, element.dataset.relValue);
  }
});

document.addEventListener('input', event => {
  const target = event.target;
  if (!target.matches?.('#libPageRelation [data-rel-label]')) return;
  const id = target.closest('[data-relation-id]')?.dataset.relationId;
  const relation = getRelation(id);
  if (!relation) return;
  relation.label = target.value;
  engineInvalidate();
  lazySave();
});

document.addEventListener('change', event => {
  const target = event.target;
  if (!target.closest?.('#libPageRelation')) return;
  const id = target.closest('[data-relation-id]')?.dataset.relationId;

  if (target.matches?.('[data-rel-visible]')) {
    const node = relNodes().find(value => value.id === target.dataset.nodeId);
    if (!node) return;
    cancelPointer();
    cancelLayout();
    D.ui.relHidden[node.id] = !target.checked;
    commit();
  } else if (target.matches?.('[data-rel-node]')) {
    relEditNode(id, target.dataset.relNode, target.value);
  } else if (target.matches?.('[data-rel-label]')) {
    const relation = getRelation(id);
    if (!relation) return;
    relation.label = target.value;
    engineInvalidate();
    lazySave();
    flushEdits();
  }
});

document.addEventListener('focusout', event => {
  if (!event.target.matches?.('#libPageRelation [data-rel-label]')) return;
  setTimeout(() => {
    if (!activePage()) return;
    flushEdits();
    if (!focusedIn(byId('relList')) &&
        !focusedIn(byId('relEdgePopup'))) refreshUI();
  }, 0);
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !activePage()) return;
  if (pointer || layout) {
    event.preventDefault();
    cancelPointer();
    cancelLayout();
    drawRelCanvas();
  } else if (activePopupEdgeId != null) {
    flushEdits();
    hideEdgePopup();
  }
});

// ── 保存、远端数据与页面切换 ────────────────────────────────

window.addEventListener('trpg-ui-update', () => {
  if (pointer && pointer.edit !== uiState.edit) cancelPointer();
  if (activePage()) {
    ensurePositions();
    refreshUI();
    syncAnimation();
  } else {
    suspend();
  }
});

window.addEventListener('trpg-data-loaded', () => {
  engineInvalidate();
  lazySave.cancel();
  cancelPointer();
  cancelLayout();
  hideEdgePopup();
  edgePaths = [];
  nodeDims.clear();
  renderPositions.clear();

  if (activePage()) {
    ensurePositions();
    refreshUI(true);
    syncAnimation();
  } else {
    stopAnimation();
  }
});

window.addEventListener('trpg-lib-tab-changed', event => {
  if (event.detail?.sub === 'relation' && activePage()) {
    renderRelationLib();
  } else {
    suspend();
  }
});

window.addEventListener('trpg-tab-changed', event => {
  if (event.detail?.tab === 'library' && activePage()) {
    renderRelationLib();
  } else {
    suspend();
  }
});

window.addEventListener('resize', () => {
  if (activePage()) drawRelCanvas();
});

window.addEventListener('blur', () => {
  cancelPointer();
  cancelLayout();
  flushEdits();
});

window.addEventListener('pagehide', suspend);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    suspend();
  } else if (activePage()) {
    renderRelationLib();
  }
});

Object.assign(window, {
  renderRelationLib, renderLeftSidebar, renderRelList,
  addRelation, delRelation, relEdit, relEditNode,
  relCenterView, relZoom, relAutoLayout, drawRelCanvas,
  showEdgePopup, hideEdgePopup,
  setDefStyle, setDefDir, toggleRelNode
});