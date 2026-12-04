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

// ── 视角、缩放与临时坐标 ───────────────────────────────────

function displayPosition(node) {
  if (pointer?.kind === 'node' && pointer.node.id === node.id) {
    return pointer.current;
  }
  return layout?.current.get(node.id) ||
    positionOf(D.ui.relPositions[node.id]);
}

export function relCenterView() {
  const canvas = byId('relCanvas');
  if (!canvas || !canvas.clientWidth || !canvas.clientHeight) return false;
  const positions = visibleNodes().map(displayPosition).filter(Boolean);
  if (!positions.length) return false;

  const minX = Math.min(...positions.map(value => value.x));
  const maxX = Math.max(...positions.map(value => value.x));
  const minY = Math.min(...positions.map(value => value.y));
  const maxY = Math.max(...positions.map(value => value.y));
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const pad = Math.min(100, width / 4, height / 4);

  relView.zoom = Math.min(1.5, Math.max(0.2, Math.min(
    (width - pad * 2) / Math.max(1, maxX - minX),
    (height - pad * 2) / Math.max(1, maxY - minY)
  )));
  relView.panX = width / 2 - (minX + maxX) / 2 * relView.zoom;
  relView.panY = height / 2 - (minY + maxY) / 2 * relView.zoom;
  drawRelCanvas();
  return true;
}

function zoomAt(nextZoom, sx, sy) {
  const next = Math.min(3, Math.max(0.2, nextZoom));
  const ratio = next / relView.zoom;
  relView.panX = sx - (sx - relView.panX) * ratio;
  relView.panY = sy - (sy - relView.panY) * ratio;
  relView.zoom = next;
  drawRelCanvas();
}

export function relZoom(delta) {
  const canvas = byId('relCanvas');
  const change = Number(delta);
  if (!canvas || !Number.isFinite(change)) return false;
  zoomAt(
    relView.zoom + change,
    canvas.clientWidth / 2, canvas.clientHeight / 2
  );
  return true;
}

function screenPoint(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function toWorld(point) {
  return {
    x: (point.x - relView.panX) / relView.zoom,
    y: (point.y - relView.panY) / relView.zoom
  };
}

// ── 自动布局：模拟与动画均不提前写入 D ─────────────────────

function cancelLayout() {
  layout = null;
}

export function relAutoLayout() {
  if (!canAnimate()) return false;
  cancelPointer();
  cancelLayout();
  ensurePositions();

  const nodes = visibleNodes();
  if (nodes.length < 2) return false;

  const canvas = byId('relCanvas');
  const width = canvas?.clientWidth || 800;
  const height = canvas?.clientHeight || 600;
  const sim = new Map();
  const starts = new Map();
  const references = new Map();

  nodes.forEach(node => {
    const position = positionOf(D.ui.relPositions[node.id]);
    starts.set(node.id, position);
    references.set(node.id, D.ui.relPositions[node.id]);
    sim.set(node.id, { ...position, vx: 0, vy: 0 });
  });

  const links = D.relations.map(relation => [
    nodeKey(relation.fromType, relation.fromId),
    nodeKey(relation.toType, relation.toId)
  ]).filter(([from, to]) => from !== to && sim.has(from) && sim.has(to));

  for (let step = 0; step < 200; step++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = sim.get(nodes[i].id);
        const b = sim.get(nodes[j].id);
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let distance = Math.hypot(dx, dy);

        // 完全重叠时提供确定方向，避免零向量无法分离。
        if (distance < 0.01) {
          const angle = (i + j + 1) * 2.3999632297;
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          distance = 1;
        }

        const force = Math.min(100, 80000 / Math.max(25, distance * distance));
        const fx = dx / distance * force;
        const fy = dy / distance * force;
        a.vx += fx; a.vy += fy;
        b.vx -= fx; b.vy -= fy;
      }
    }

    links.forEach(([from, to]) => {
      const a = sim.get(from);
      const b = sim.get(to);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy) || 1;
      const force = (distance - 420) * 0.08;
      const fx = dx / distance * force;
      const fy = dy / distance * force;
      a.vx += fx; a.vy += fy;
      b.vx -= fx; b.vy -= fy;
    });

    sim.forEach(value => {
      value.vx += (width / 2 - value.x) * 0.015;
      value.vy += (height / 2 - value.y) * 0.015;
      // 限制单步位移，防止异常近距离产生数值爆炸。
      const speed = Math.hypot(value.vx, value.vy);
      if (speed > 80) {
        value.vx *= 80 / speed;
        value.vy *= 80 / speed;
      }
      value.x += value.vx;
      value.y += value.vy;
      value.vx *= 0.65;
      value.vy *= 0.65;
    });
  }

  if ([...sim.values()].some(value =>
    !Number.isFinite(value.x) || !Number.isFinite(value.y)
  )) {
    toast('自动布局已取消：计算结果无效');
    return false;
  }

  layout = {
    starts, references,
    targets: sim,
    current: new Map(starts),
    startTime: performance.now(),
    nodes
  };
  syncAnimation();
  return true;
}

function updateLayout(now) {
  const state = layout;
  if (!state) return;

  const valid = state.nodes.every(node =>
    D.ui.relPositions[node.id] === state.references.get(node.id) &&
    !D.ui.relHidden[node.id] &&
    relNodes().some(value => value.id === node.id)
  );
  if (!valid) {
    cancelLayout();
    return;
  }

  const progress = Math.min(1, Math.max(0, (now - state.startTime) / 500));
  const eased = progress < 0.5
    ? 4 * progress ** 3
    : 1 - (-2 * progress + 2) ** 3 / 2;

  state.nodes.forEach(node => {
    const start = state.starts.get(node.id);
    const target = state.targets.get(node.id);
    state.current.set(node.id, {
      x: start.x + (target.x - start.x) * eased,
      y: start.y + (target.y - start.y) * eased
    });
  });

  if (progress < 1) return;

  state.nodes.forEach(node => {
    D.ui.relPositions[node.id] = { ...state.current.get(node.id) };
  });
  layout = null;
  if (commit()) toast('✨ 图谱布局已更新');
  relCenterView();
}

// ── Canvas 绘制与命中检测 ──────────────────────────────────

function pillPath(ctx, x, y, width, height, radius) {
  const left = x - width / 2;
  const top = y - height / 2;
  ctx.beginPath();
  ctx.moveTo(left + radius, top);
  ctx.arcTo(left + width, top, left + width, top + height, radius);
  ctx.arcTo(left + width, top + height, left, top + height, radius);
  ctx.arcTo(left, top + height, left, top, radius);
  ctx.arcTo(left, top, left + width, top, radius);
  ctx.closePath();
}

function bezierPoint(start, control, end, t) {
  const inverse = 1 - t;
  return {
    x: inverse ** 2 * start.x + 2 * inverse * t * control.x + t ** 2 * end.x,
    y: inverse ** 2 * start.y + 2 * inverse * t * control.y + t ** 2 * end.y
  };
}

function drawArrow(ctx, start, control, end) {
  const near = bezierPoint(start, control, end, 0.85);
  const angle = Math.atan2(end.y - near.y, end.x - near.x);
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(end.x, end.y);
  ctx.lineTo(end.x - 12 * Math.cos(angle - 0.5),
    end.y - 12 * Math.sin(angle - 0.5));
  ctx.lineTo(end.x - 12 * Math.cos(angle + 0.5),
    end.y - 12 * Math.sin(angle + 0.5));
  ctx.closePath();
  ctx.fill();
}

function boundaryRadius(dim, angle) {
  const rx = dim.w / 2;
  const ry = dim.h / 2;
  return rx * ry / Math.sqrt(
    (ry * Math.cos(angle)) ** 2 + (rx * Math.sin(angle)) ** 2
  );
}

export function drawRelCanvas() {
  edgePaths = [];
  nodeDims = new Map();
  renderPositions = new Map();

  const canvas = byId('relCanvas');
  if (!canvas || !activePage()) return;
  const wrap = byId('relCanvasWrap');
  const width = wrap?.clientWidth || 0;
  const height = wrap?.clientHeight || 0;
  if (!width || !height) return;

  const dpr = Math.max(1, finite(window.devicePixelRatio, 1));
  const pixelWidth = Math.round(width * dpr);
  const pixelHeight = Math.round(height * dpr);
  // 仅尺寸变化时重设缓冲区，避免每帧重新分配。
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const nodes = visibleNodes();
  const bg = themeColor('--bg', '#ffffff');
  const mute = themeColor('--mute', '#888888');
  const time = performance.now() / 1000;

  ctx.save();
  ctx.translate(relView.panX, relView.panY);
  ctx.scale(relView.zoom, relView.zoom);
  ctx.font = 'bold 14px sans-serif';

  nodes.forEach((node, index) => {
    nodeDims.set(node.id, {
      w: Math.max(40, ctx.measureText(node.name).width + 24), h: 32
    });
    const position = displayPosition(node);
    if (!position) return;
    const moving = !!layout || pointer?.node?.id === node.id;
    renderPositions.set(node.id, {
      x: position.x,
      y: position.y + (moving ? 0 : Math.sin(time * 1.5 + index) * 6)
    });
  });

  const directed = new Set(D.relations.map(relation =>
    JSON.stringify([
      nodeKey(relation.fromType, relation.fromId),
      nodeKey(relation.toType, relation.toId)
    ])
  ));

  D.relations.forEach(relation => {
    const from = nodeKey(relation.fromType, relation.fromId);
    const to = nodeKey(relation.toType, relation.toId);
    const a = renderPositions.get(from);
    const b = renderPositions.get(to);
    if (!a || !b) return;

    const style = REL_STYLES[relation.style] || REL_STYLES.normal;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy);
    const angle = distance < 1 ? 0 : Math.atan2(dy, dx);
    const dimA = nodeDims.get(from);
    const dimB = nodeDims.get(to);
    const ra = boundaryRadius(dimA, angle);
    const rb = boundaryRadius(dimB, angle);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };

    let start;
    let end;
    let control;

    if (from === to) {
      start = { x: a.x - dimA.w / 4, y: a.y - 16 };
      end = { x: a.x + dimA.w / 4, y: a.y - 16 };
      control = { x: a.x, y: a.y - 110 };
    } else {
      const length = Math.max(distance, ra + rb + 30);
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      start = {
        x: mid.x - ux * length / 2 + ux * (ra + 6),
        y: mid.y - uy * length / 2 + uy * (ra + 6)
      };
      end = {
        x: mid.x + ux * length / 2 - ux * (rb + 6),
        y: mid.y + uy * length / 2 - uy * (rb + 6)
      };
      const dual = directed.has(JSON.stringify([to, from]));
      let offset = dual ? Math.max(length * 0.2, 30) : 0;
      if (distance < ra + rb + 30) offset = Math.max(offset, 50);
      control = { x: mid.x - uy * offset, y: mid.y + ux * offset };
    }

    const points = Array.from({ length: 25 }, (_, index) =>
      bezierPoint(start, control, end, index / 24)
    );
    edgePaths.push({ id: relation.id, points });

    ctx.save();
    const selected = sameId(activePopupEdgeId, relation.id);
    const hovered = sameId(hoveredEdgeId, relation.id);
    if (selected || hovered) {
      ctx.strokeStyle = style.color;
      ctx.lineWidth = 8;
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.quadraticCurveTo(control.x, control.y, end.x, end.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = style.color;
    ctx.fillStyle = style.color;
    ctx.lineWidth = selected ? 3.5 : 2.5;
    ctx.setLineDash(style.dash ? [8, 6] : []);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.quadraticCurveTo(control.x, control.y, end.x, end.y);
    ctx.stroke();
    drawArrow(ctx, start, control, end);
    if (relation.dir === 'both') drawArrow(ctx, end, control, start);

    if (relation.label) {
      const text = String(relation.label);
      const point = bezierPoint(start, control, end, 0.5);
      ctx.font = 'bold 12px sans-serif';
      ctx.setLineDash([]);
      pillPath(ctx, point.x, point.y, ctx.measureText(text).width + 16, 20, 6);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = style.color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = style.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, point.x, point.y + 1);
    }
    ctx.restore();
  });

  if (pointer?.kind === 'connect') {
    const start = renderPositions.get(pointer.node.id);
    if (start) {
      ctx.save();
      ctx.strokeStyle = REL_STYLES[defStyle].color;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(pointer.current.x, pointer.current.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  nodes.forEach(node => {
    const position = renderPositions.get(node.id);
    const dim = nodeDims.get(node.id);
    if (!position || !dim) return;
    ctx.save();
    pillPath(ctx, position.x, position.y, dim.w, dim.h, dim.h / 2);
    ctx.fillStyle = node.dead ? mute : node.color;
    ctx.globalAlpha = node.dead ? 0.6 : 1;
    ctx.fill();
    ctx.strokeStyle = bg;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,.5)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(node.name, position.x, position.y);
    ctx.restore();
  });
  ctx.restore();
}

function hitNode(point) {
  const nodes = visibleNodes();
  for (let index = nodes.length - 1; index >= 0; index--) {
    const node = nodes[index];
    const position = renderPositions.get(node.id);
    const dim = nodeDims.get(node.id);
    if (position && dim &&
        Math.abs(point.x - position.x) <= dim.w / 2 + 5 &&
        Math.abs(point.y - position.y) <= dim.h / 2 + 5) return node;
  }
  return null;
}

function pointToSegment(point, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  if (!length) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = Math.max(0, Math.min(1,
    ((point.x - a.x) * dx + (point.y - a.y) * dy) / length
  ));
  return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
}

function hitEdge(point) {
  const threshold = 15 / relView.zoom;
  for (let index = edgePaths.length - 1; index >= 0; index--) {
    const edge = edgePaths[index];
    for (let i = 0; i < edge.points.length - 1; i++) {
      if (pointToSegment(point, edge.points[i], edge.points[i + 1]) < threshold) {
        return edge.id;
      }
    }
  }
  return null;
}

// ── 指针交互与取消 ────────────────────────────────────────

function releasePointer(state) {
  if (!state) return;
  state.canvas.style.cursor = 'default';
  window._dragNodeId = null;
  try {
    if (state.canvas.hasPointerCapture(state.pointerId)) {
      state.canvas.releasePointerCapture(state.pointerId);
    }
  } catch (error) {
    console.warn('释放关系图谱指针捕获失败：', error);
  }
}

function cancelPointer() {
  const state = pointer;
  pointer = null;
  if (state?.kind === 'pan') relView = { ...state.startView };
  releasePointer(state);
  hoveredEdgeId = null;
}

function movePointer(event) {
  const state = pointer;
  if (!state || event.pointerId !== state.pointerId) return;
  if (!canAnimate() || state.edit !== uiState.edit ||
      byId('relCanvas') !== state.canvas) {
    cancelPointer();
    return;
  }

  if (state.node && !relNodes().some(node => node.id === state.node.id)) {
    cancelPointer();
    return;
  }

  const screen = screenPoint(event, state.canvas);
  if (Math.hypot(
    screen.x - state.startScreen.x, screen.y - state.startScreen.y
  ) > 4) state.moved = true;
  if (!state.moved) return;

  if (state.kind === 'pan') {
    relView.panX = state.startView.panX + screen.x - state.startScreen.x;
    relView.panY = state.startView.panY + screen.y - state.startScreen.y;
  } else {
    const world = toWorld(screen);
    state.current = state.kind === 'node'
      ? { x: world.x + state.offset.x, y: world.y + state.offset.y }
      : world;
  }
}

function finishPointer(event) {
  const state = pointer;
  if (!state || event.pointerId !== state.pointerId) return;
  movePointer(event);
  if (pointer !== state) return;

  const screen = screenPoint(event, state.canvas);
  const world = toWorld(screen);
  pointer = null;
  releasePointer(state);

  if (!state.moved) {
    if (uiState.edit && !state.node) {
      const edge = hitEdge(world);
      if (edge != null) showEdgePopup(edge, screen.x, screen.y);
      else hideEdgePopup();
    } else {
      hideEdgePopup();
    }
  } else if (state.kind === 'node') {
    if (D.ui.relPositions[state.node.id] === state.positionReference) {
      D.ui.relPositions[state.node.id] = { ...state.current };
      commit();
    }
  } else if (state.kind === 'connect' && uiState.edit) {
    drawRelCanvas();
    const target = hitNode(world);
    const source = relNodes().find(node => node.id === state.node.id);
    if (source && target && source.id !== target.id) {
      D.relations.push({
        id: uid(),
        fromType: source.type, fromId: source.rawId,
        toType: target.type, toId: target.rawId,
        label: '', style: defStyle, dir: defDir
      });
      if (commit()) toast(`已连接：${source.name} → ${target.name}`);
    }
  }
  drawRelCanvas();
}

function bindCanvas(canvas) {
  if (!canvas || boundCanvases.has(canvas)) return;
  boundCanvases.add(canvas);

  canvas.addEventListener('pointerdown', event => {
    if (!canAnimate() || pointer || event.button !== 0 ||
        event.isPrimary === false) return;

    flushEdits();
    cancelLayout();
    drawRelCanvas();

    const screen = screenPoint(event, canvas);
    const world = toWorld(screen);
    const node = hitNode(world);
    const stored = node && positionOf(D.ui.relPositions[node.id]);
    if (node && !stored) return;

    pointer = {
      canvas, pointerId: event.pointerId,
      edit: uiState.edit, moved: false,
      kind: node ? uiState.edit ? 'connect' : 'node' : 'pan',
      node, startScreen: screen,
      startView: { ...relView },
      positionReference: node ? D.ui.relPositions[node.id] : null,
      current: stored || world,
      offset: stored
        ? { x: stored.x - world.x, y: stored.y - world.y }
        : { x: 0, y: 0 }
    };

    if (pointer.kind === 'connect') pointer.current = world;
    if (pointer.kind === 'node') window._dragNodeId = node.id;
    canvas.style.cursor = node
      ? uiState.edit ? 'crosshair' : 'grabbing'
      : 'move';

    event.preventDefault();
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch (error) {
      // 全局 move/up 监听仍可完成或取消本次操作。
      console.warn('关系图谱指针捕获失败：', error);
    }
  });

  canvas.addEventListener('pointermove', event => {
    if (pointer) return;
    const world = toWorld(screenPoint(event, canvas));
    const node = hitNode(world);
    hoveredEdgeId = uiState.edit && !node ? hitEdge(world) : null;
    canvas.style.cursor = node
      ? uiState.edit ? 'crosshair' : 'grab'
      : hoveredEdgeId != null ? 'pointer' : 'default';
  });

  canvas.addEventListener('pointerleave', () => {
    if (!pointer) {
      hoveredEdgeId = null;
      canvas.style.cursor = 'default';
    }
  });

  canvas.addEventListener('lostpointercapture', event => {
    if (pointer && event.pointerId === pointer.pointerId) cancelPointer();
  });

  canvas.addEventListener('wheel', event => {
    if (!canAnimate() || pointer || !event.deltaY || event.ctrlKey) return;
    event.preventDefault();
    const screen = screenPoint(event, canvas);
    zoomAt(
      relView.zoom + (event.deltaY > 0 ? -0.15 : 0.15),
      screen.x, screen.y
    );
  }, { passive: false });
}

window.addEventListener('pointermove', movePointer);
window.addEventListener('pointerup', finishPointer);
window.addEventListener('pointercancel', event => {
  if (pointer && event.pointerId === pointer.pointerId) cancelPointer();
});

// ── 动画生命周期 ──────────────────────────────────────────

function stopAnimation() {
  if (frameId != null) cancelAnimationFrame(frameId);
  frameId = null;
}

function syncAnimation() {
  if (!canAnimate()) {
    stopAnimation();
    return;
  }
  if (frameId != null) return;

  function tick(now) {
    frameId = null;
    if (!canAnimate()) return;
    updateLayout(now);
    drawRelCanvas();
    if (canAnimate()) frameId = requestAnimationFrame(tick);
  }
  frameId = requestAnimationFrame(tick);
}

function suspend() {
  cancelPointer();
  cancelLayout();
  stopAnimation();
  cancelAnimationFrame(centerFrame);
  centerFrame = null;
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
    stopAnimation();
  }
});

window.addEventListener('trpg-data-loaded', () => {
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