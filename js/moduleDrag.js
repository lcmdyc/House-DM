// js/moduleDrag.js — 导图拖拽：条目组排序/换板块，事件排序/跨组/变成子事件
import { D } from './data.js';
import { uiState, save, toast } from './core.js';
import { modUnfold, modFindEv } from './moduleItems.js';

let drag = null;   // { kind, did, eid, el }
let drop = null;

const MARKS = ['drop-before', 'drop-after', 'drop-into', 'drop-tab', 'mm-dragging'];
function clearMarks() {
  document.querySelectorAll(MARKS.map(c => '.' + c).join(',')).forEach(el => el.classList.remove(...MARKS));
}

const dayById = id => D.days.find(d => d.id === id);
const contains = (ev, id) => (ev.children || []).some(c => c.id === id || contains(c, id));

function withIndexFix(fn) {
  const curId  = D.days[D.curDay]?.id;
  const viewId = D.days[uiState.dayView]?.id;
  fn();
  const ci = D.days.findIndex(d => d.id === curId);
  if (ci >= 0) D.curDay = ci;
  const vi = D.days.findIndex(d => d.id === viewId);
  uiState.dayView = vi >= 0 ? vi : Math.min(uiState.dayView, D.days.length - 1);
}

function moveGroupTo(did, targetDid, after) {
  if (did === targetDid) return;
  withIndexFix(() => {
    const from = D.days.findIndex(d => d.id === did);
    if (from < 0) return;
    const [m] = D.days.splice(from, 1);
    const to = D.days.findIndex(d => d.id === targetDid);
    if (to < 0) { D.days.push(m); return; }
    D.days.splice(after ? to + 1 : to, 0, m);
  });
  save();
}

function moveGroupToSection(did, sec) {
  const d = dayById(did);
  if (!d || d.section === sec) return;
  d.section = sec;
  save();
  toast('已移动到「' + (document.querySelector(`.mod-tab[data-sec="${sec}"]`)?.firstChild?.textContent.trim() || sec) + '」');
}

/** mode: before | after | into；targetEid 为空表示追加到 toDid 条目组末尾 */
function moveEventTo(fromDid, eid, toDid, targetEid, mode) {
  const src = modFindEv(fromDid, eid);
  if (!src || eid === targetEid) return;
  if (targetEid && contains(src.ev, targetEid)) { toast('不能把事件移动到自己的子事件里'); return; }

  src.list.splice(src.list.indexOf(src.ev), 1);   // 先摘下，再定位目标

  if (!targetEid) {
    dayById(toDid)?.events.push(src.ev);
    modUnfold(toDid);
  } else {
    const t = modFindEv(toDid, targetEid);
    if (!t) { dayById(toDid)?.events.push(src.ev); }
    else if (mode === 'into') {
      (t.ev.children = t.ev.children || []).push(src.ev);
      modUnfold(t.ev.id);
    } else {
      t.list.splice(t.list.indexOf(t.ev) + (mode === 'after' ? 1 : 0), 0, src.ev);
    }
  }
  save();
}

// ── 事件委托 ──
document.addEventListener('dragstart', e => {
  const el = e.target.closest?.('[data-drag]');
  if (!el || !uiState.edit) return;
  drag = { kind: el.dataset.drag, did: el.dataset.did, eid: el.dataset.eid || null, el };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', drag.eid || drag.did);
  setTimeout(() => el.classList.add('mm-dragging'), 0);
});

document.addEventListener('dragover', e => {
  if (!drag) return;
  clearMarks();
  drag.el.classList.add('mm-dragging');
  drop = null;

  const tab = e.target.closest?.('.mod-tab[data-sec]');
  if (tab) {
    if (drag.kind === 'group' && tab.dataset.sec !== uiState.modSec) {
      e.preventDefault();
      tab.classList.add('drop-tab');
      drop = { type: 'tab', sec: tab.dataset.sec };
    }
    return;
  }

  const node = e.target.closest?.('[data-drag]');
  if (!node || node === drag.el) return;
  const rect = node.getBoundingClientRect();
  const y = (e.clientY - rect.top) / rect.height;

  if (drag.kind === 'group') {
    const gNode = node.dataset.drag === 'group'
      ? node
      : document.querySelector(`.mm-group[data-did="${node.dataset.did}"]`);
    if (!gNode || gNode === drag.el) return;
    e.preventDefault();
    const gr = gNode.getBoundingClientRect();
    const gAfter = e.clientY > gr.top + gr.height / 2;
    gNode.classList.add(gAfter ? 'drop-after' : 'drop-before');
    drop = { type: 'group-pos', targetDid: gNode.dataset.did, after: gAfter };
    return;
  }

  // 拖的是事件
  if (node.dataset.drag === 'group') {
    e.preventDefault();
    node.classList.add('drop-into');
    drop = { type: 'event', toDid: node.dataset.did, targetEid: null, mode: 'into' };
  } else {
    e.preventDefault();
    const mode = y < 0.25 ? 'before' : y > 0.75 ? 'after' : 'into';
    node.classList.add('drop-' + mode);
    drop = { type: 'event', toDid: node.dataset.did, targetEid: node.dataset.eid, mode };
  }
});

document.addEventListener('drop', e => {
  if (!drag || !drop) return;
  e.preventDefault();
  const d = drag, p = drop;
  clearMarks();
  drag = drop = null;

  if (d.kind === 'group') {
    if (p.type === 'tab')            moveGroupToSection(d.did, p.sec);
    else if (p.type === 'group-pos') moveGroupTo(d.did, p.targetDid, p.after);
  } else if (p.type === 'event') {
    moveEventTo(d.did, d.eid, p.toDid, p.targetEid, p.mode);
  }
});

document.addEventListener('dragend', () => { clearMarks(); drag = drop = null; });
