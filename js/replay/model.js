// 合并自：features/replay/model.js, replayRecord.js
// 由 reorganize.py 生成：原模块已合并，导入路径已更新。

import { clone, same, own, obj, text, safeColor as color } from '../base/utils.js';

// ═══════ 源自 js/features/replay/model.js ═══════
// HOUSE_DM_REFACTOR_REPLAY_SCENE_FIX_V1
const emptyScene = () => ({
  rooms: {}, chars: {}, items: {}, markers: {}, meta: {}
});


// 独立回放的数据格式、校验、操作转换与引用检查。
// 不导入主存档，不保存、不广播、不访问 UI。
const safeColor = value => color(value, '#8b92a4');

const groups = ['rooms','chars','items','markers','meta'];
const fields = {
  rooms:['name','x','y','doors'],
  chars:['kind','name','label','color','roomId','dead'],
  items:['name','type','roomId','consumed','owners'],
  markers:['label','text','color','x','y'],
  meta:['dayId','title']
};

const put = (o,k,v) => Object.defineProperty(o,k,{
  value:v,enumerable:true,writable:true,configurable:true
});

function id(v) {
  if(typeof v !== 'string' || !v || v.length > 200 ||
     ['__proto__','prototype','constructor'].includes(v)) throw Error('对象 ID 无效');
  return v;
}
function string(v,max=10000) {
  if(typeof v !== 'string' || v.length > max) throw Error('文本字段无效或过长');
  return v;
}
function number(v) {
  if(typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v)>1000000)
    throw Error('数值无效或超出范围');
  return v;
}
function attr(v) {
  if(!obj(v)) throw Error('属性必须是对象');
  const val = typeof v.val === 'number' ? number(v.val) : string(v.val);
  return {id:id(v.id),name:string(v.name ?? '',500),val};
}
function fieldValue(g,f,v) {
  if(!fields[g]?.includes(f)) throw Error('不支持的状态字段');
  if(f==='x'||f==='y') return number(v);
  if(f==='dead'||f==='consumed') {
    if(typeof v!=='boolean') throw Error(`${f} 必须是 true 或 false`);
    return v;
  }
  if(f==='owners') {
    if(!Array.isArray(v)||v.length>1000) throw Error('owners 必须是角色 ID 数组');
    return [...new Set(v.map(id))];
  }
  if(f==='doors') {
    if(!obj(v)) throw Error('doors 必须是对象');
    const out={};
    for(const side of ['N','E','S','W']) {
      if(!own(v,side)) continue;
      const d=v[side];
      if(!obj(d)||!['door','open','lock','out','in'].includes(d.t))
        throw Error('门类型无效');
      out[side]={t:d.t};
    }
    return out;
  }
  return string(v);
}
function cleanRecord(g,k,v) {
  if(!obj(v)) throw Error(`${g}/${k} 必须是对象`);
  const defaults={
    name:'',label:'',kind:'other',color:'#8b92a4',roomId:'',dead:false,
    type:'item',consumed:false,owners:[],x:0,y:0,doors:{},text:'',dayId:'',title:''
  };
  const out=g==='meta'?{}:{id:k};
  for(const f of fields[g]) out[f]=fieldValue(g,f,v[f] ?? defaults[f]);
  if(g==='chars') {
    if(!Array.isArray(v.attrs || [])||(v.attrs || []).length>500)
      throw Error('属性列表无效');
    out.attrs=(v.attrs || []).map(attr);
    if(new Set(out.attrs.map(a=>a.id)).size!==out.attrs.length)
      throw Error('角色内属性 ID 重复');
  }
  return out;
}
function cleanScene(v) {
  if(!obj(v)) throw Error('缺少初始快照');
  const out=emptyScene();
  for(const g of groups) {
    if(!obj(v[g])) throw Error(`初始快照缺少 ${g}`);
    const entries=Object.entries(v[g]);
    if(entries.length>(g==='rooms'?2500:10000)) throw Error('初始快照过大');
    for(const [k,r] of entries) put(out[g],id(k),cleanRecord(g,k,r));
  }
  return out;
}
function cleanAction(a) {
  if(!obj(a)||!groups.includes(a.group)) throw Error('状态操作分组无效');
  const k=id(a.id), out={kind:a.kind,group:a.group,id:k};
  if(a.kind==='add') out.value=cleanRecord(a.group,k,a.value);
  else if(a.kind==='remove') {}
  else if(a.kind==='set') {
    out.field=string(a.field,100);
    out.value=fieldValue(a.group,out.field,a.value);
  } else if(a.kind==='attr') {
    if(a.group!=='chars') throw Error('属性操作只能针对角色');
    out.attrId=id(a.attrId);
    out.value=a.value===null?null:attr(a.value);
    if(out.value && out.value.id!==out.attrId) throw Error('属性 ID 不一致');
  } else throw Error('操作 kind 必须为 add/remove/set/attr');
  return out;
}
function cleanEntry(e) {
  if(!obj(e)||!Array.isArray(e.actions)||e.actions.length>5000)
    throw Error('日志条目或操作列表无效');
  const duration=number(e.duration ?? 1200);
  if(duration<200||duration>60000) throw Error('条目时长应为 200～60000 毫秒');
  const day=number(e.day ?? 1);
  if(day<1||!Number.isInteger(day)) throw Error('Day 必须是正整数');
  return {
    id:id(e.id),text:string(e.text ?? ''),type:string(e.type ?? 'text',100),
    color:safeColor(e.color),day,ts:numberTimestamp(e.ts ?? Date.now()),
    duration,actor:e.actor? id(e.actor):null,historical:e.historical!==false,
    baseline:e.baseline===true,actions:e.actions.map(cleanAction)
  };
}
function numberTimestamp(v) {
  if(typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>8640000000000000)
    throw Error('时间戳无效');
  return v;
}
function validate(v) {
  if(!obj(v)||v.format!=='house-dm-replay'||v.version!==3)
    throw Error('不是本版回放存档；请勿导入模组备份');
  if(!Array.isArray(v.entries)||v.entries.length>10000) throw Error('日志数量无效');
  const entries=v.entries.map(cleanEntry);
  if(new Set(entries.map(e=>e.id)).size!==entries.length) throw Error('日志 ID 重复');
  if(entries.filter(e=>e.baseline).length>1) throw Error('初始状态条目重复');
  const baselineIndex=entries.findIndex(e=>e.baseline);
  if(baselineIndex>=0) {
    if(entries[baselineIndex].actions.length)
      throw Error('初始状态条目不可附加状态操作');
    if(entries.slice(0,baselineIndex).some(e=>
      e.historical || e.actions.length>0
    )) throw Error('初始状态条目之前只能存在旧文字日志');
  }
  const settings=v.settings || {};
  const speed=[.5,1,2,4].includes(settings.speed)?settings.speed:1;
  return {
    format:'house-dm-replay',version:3,id:id(v.id),name:string(v.name ?? '回放',500),
    base:cleanScene(v.base),entries,settings:{speed,follow:settings.follow!==false}
  };
}

// Whole-record history is converted into field-level changes.
// A later movement must not accidentally restore an earlier HP value.
function convertOps(ops) {
  const out=[];
  for(const o of ops || []) {
    if(!groups.includes(o.group)) continue;
    const g=o.group,k=id(String(o.id));
    const a=o.before==null?null:cleanRecord(g,k,o.before);
    const b=o.after==null?null:cleanRecord(g,k,o.after);
    if(!a&&!b) continue;
    if(!a) {out.push({kind:'add',group:g,id:k,value:b});continue;}
    if(!b) {out.push({kind:'remove',group:g,id:k});continue;}
    for(const f of fields[g]) if(!same(a[f],b[f]))
      out.push({kind:'set',group:g,id:k,field:f,value:clone(b[f])});
    if(g==='chars') {
      const old=new Map(a.attrs.map(v=>[v.id,v]));
      const next=new Map(b.attrs.map(v=>[v.id,v]));
      for(const aid of new Set([...old.keys(),...next.keys()])) {
        if(!same(old.get(aid) ?? null,next.get(aid) ?? null))
          out.push({kind:'attr',group:g,id:k,attrId:aid,value:clone(next.get(aid) ?? null)});
      }
    }
  }
  return out;
}
function apply(s,actions,issues) {
  for(const a of actions) {
    const list=s[a.group], exists=own(list,a.id);
    if(a.kind==='add') {
      if(exists) {issues?.push(`对象已存在，跳过新增：${a.id}`);continue;}
      put(list,a.id,clone(a.value));
    } else if(a.kind==='remove') {
      if(!exists) issues?.push(`删除目标不存在：${a.id}`);
      delete list[a.id];
    } else {
      if(!exists) {issues?.push(`目标不存在，已跳过：${a.id}`);continue;}
      if(a.kind==='set') list[a.id][a.field]=clone(a.value);
      else {
        const attrs=list[a.id].attrs;
        const index=attrs.findIndex(v=>v.id===a.attrId);
        if(a.value===null) {if(index>=0) attrs.splice(index,1);}
        else if(index<0) attrs.push(clone(a.value));
        else attrs[index]=clone(a.value);
      }
    }
  }
}
function references(s,out) {
  for(const c of Object.values(s.chars))
    if(c.roomId&&!own(s.rooms,c.roomId)) out.push(`${c.label} 指向不存在的房间`);
  for(const i of Object.values(s.items)) {
    if(i.roomId&&!own(s.rooms,i.roomId)) out.push(`${i.name} 指向不存在的房间`);
    for(const k of i.owners) if(!own(s.chars,k)) out.push(`${i.name} 的持有人不存在`);
  }
}
function scan(v) {
  const s=clone(v.base), issues=[];
  references(s,issues);
  v.entries.forEach((e,i)=>{
    const current=[];apply(s,e.actions,current);references(s,current);
    for(const w of current) if(issues.length<100) issues.push(`第 ${i+1} 条：${w}`);
  });
  return [...new Set(issues)];
}

export { validate, cleanEntry, cleanAction, convertOps, apply, scan };

// ═══════ 源自 js/replayRecord.js ═══════
// HOUSE_DM_REPLAY_V1 — compact scene recorder; no UI imports
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let observed = null;
let lastId = null;
let lastText = '';

const freshId = () => globalThis.crypto?.randomUUID?.() ??
  `replay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export function captureReplayScene(data) {
  const scene = { rooms: {}, chars: {}, items: {}, markers: {}, meta: {} };
  const ownerId = i => data.bg[Number(i)]?.replayId;
  data.rooms.forEach(room => {
    scene.rooms[String(room.id)] = {
      id: String(room.id), name: room.name, x: room.x, y: room.y,
      doors: clone(room.doors || {})
    };
  });
  data.players.forEach((name, i) => {
    const bg = data.bg[i];
    if (!bg?.replayId) return;
    const key = `p:${bg.replayId}`;
    scene.chars[key] = {
      id: key, kind: 'player', name,
      label: bg.card?.name || bg.card?.info?.name || name,
      color: bg.color, roomId: String(bg.roomId || ''), dead: !!bg.dead,
      attrs: [
        ...(data.cardCfg?.attrs || []).map(a => ({
          id: `global:${a.id}`, name: a.name,
          val: bg.card?.vals?.[a.id] ?? 0
        })),
        ...(bg.presetAttrs || []).map(a => ({
          id: `preset:${a.id}`, name: a.name, val: a.val ?? 0
        }))
      ]
    };
  });
  data.npcs.forEach(npc => {
    const key = `n:${npc.id}`;
    scene.chars[key] = {
      id: key, kind: 'npc', name: npc.name, label: npc.name,
      color: npc.color, roomId: String(npc.roomId || ''), dead: !!npc.dead,
      attrs: (npc.attrs || []).map(a => ({
        id: String(a.id), name: a.name, val: a.val ?? 0
      }))
    };
  });
  function items(list, roomId) {
    list.forEach(item => {
      scene.items[String(item.id)] = {
        id: String(item.id), name: item.name, type: item.type,
        roomId: String(roomId || ''), consumed: !!item.consumed,
        owners: (item.owners || []).map(ownerId).filter(Boolean)
          .map(id => `p:${id}`).sort()
      };
    });
  }
  items(data.pool, '');
  data.rooms.forEach(room => items(room.items, room.id));
  (data.markers || []).forEach(marker => {
    scene.markers[String(marker.id)] = {
      id: String(marker.id), label: marker.label, text: marker.text,
      color: marker.color, x: marker.x, y: marker.y
    };
  });
  scene.meta.progress = {
    dayId: String(data.days[data.curDay]?.id || ''),
    title: data.days[data.curDay]?.title || `Day ${data.curDay + 1}`
  };
  return scene;
}

export function applyReplayOps(scene, ops, forward = true) {
  for (const op of ops || []) {
    if (!['rooms', 'chars', 'items', 'markers', 'meta'].includes(op.group)) continue;
    const value = forward ? op.after : op.before;
    if (value == null) delete scene[op.group][op.id];
    else Object.defineProperty(scene[op.group], op.id, {
      value: clone(value), configurable: true, writable: true, enumerable: true
    });
  }
  return scene;
}

function difference(before, after) {
  const ops = [];
  for (const group of ['rooms', 'chars', 'items', 'markers', 'meta']) {
    const old = before[group] || {}, next = after[group] || {};
    for (const id of new Set([...Object.keys(old), ...Object.keys(next)])) {
      const a = Object.hasOwn(old, id) ? old[id] : null;
      const b = Object.hasOwn(next, id) ? next[id] : null;
      if (!equal(a, b)) ops.push({ group, id, before: a, after: b });
    }
  }
  return ops;
}

function combine(first, next) {
  const result = new Map();
  for (const op of [...first, ...next]) {
    const key = `${op.group}:${op.id}`;
    const old = result.get(key);
    result.set(key, old ? { ...op, before: old.before } : op);
  }
  return [...result.values()].filter(op => !equal(op.before, op.after));
}

// HOUSE_DM_REPLAY_BASELINE_V2
// 初始日志对应 history.base，而不是擅自用当前状态替代历史。
export function ensureReplayBaseline(data, reset = false) {
  const valid = data.replayHistory?.version === 1 &&
    data.replayHistory.base?.chars &&
    data.replayHistory.base?.rooms &&
    data.replayHistory.tail?.chars &&
    data.replayHistory.tail?.rooms;

  if (reset || !valid) {
    const scene = captureReplayScene(data);
    data.replayHistory = {
      version: 1, base: clone(scene), tail: clone(scene)
    };

    if (reset) {
      // 模组库载入是新的回放起点。
      // 保留旧文字日志，但旧差异不能套到新模组初始快照上。
      for (const entry of data.log) {
        if (!entry || typeof entry !== 'object') continue;
        delete entry.replay;
        delete entry.replayActor;
      }
    }
  }

  if (data.log.some(entry =>
    entry?.replay?.version === 1 && entry.replay.baseline === true
  )) return;

  const history = data.replayHistory;
  const first = data.log.findIndex(entry => entry?.replay?.version === 1);
  const reference = first >= 0 ? data.log[first] : null;
  const entry = {
    id: freshId(),
    ts: reference?.ts ?? Date.now(),
    day: reference?.day ?? data.curDay + 1,
    type: 'state',
    text: '🎬 回放初始状态（地图／角色／属性／物资／图钉）',
    color: '',
    replay: { version: 1, baseline: true, ops: [] }
  };

  // 有历史记录时，将起点放在第一条已记录变化之前。
  // 无历史记录时，在现有文字日志之后开始新的可还原阶段。
  data.log.splice(first >= 0 ? first : data.log.length, 0, entry);
  history.baselineId = entry.id;
}

export function initReplayRecording(data) {
  ensureReplayBaseline(data);
  const history = data.replayHistory;
  const valid = history?.version === 1 &&
    history.base?.chars && history.tail?.chars &&
    history.base?.rooms && history.tail?.rooms;
  observed = clone(valid ? history.tail : captureReplayScene(data));
  const entry = data.log[data.log.length - 1];
  lastId = entry?.id ?? null;
  lastText = entry?.text || '';
}

export function recordReplaySave(data) {
  if (!observed) initReplayRecording(data);
  const next = captureReplayScene(data);
  let history = data.replayHistory;
  if (history?.version !== 1 || !history.base?.chars || !history.tail?.chars) {
    history = data.replayHistory = {
      version: 1, base: clone(observed), tail: clone(observed)
    };
  }
  const ops = difference(observed, next);
  let entry = data.log[data.log.length - 1];
  const newEntry = !!entry && entry.id !== lastId;
  const merged = !!entry && entry.id === lastId &&
    entry.text !== lastText && entry.type === 'attr' && entry.replay;

  // Changes without an ordinary log must not disappear from the timeline.
  if (ops.length && !newEntry && !merged) {
    entry = {
      id: freshId(), ts: Date.now(), day: data.curDay + 1,
      type: 'state', text: '地图／角色／物资状态更新', color: ''
    };
    data.log.push(entry);
  }
  if (entry && (newEntry || merged || ops.length)) {
    entry.replay = {
      version: 1,
      ops: clone(merged ? combine(entry.replay.ops || [], ops) : ops)
    };
  }
  history.tail = clone(next);
  observed = clone(next);

  // Move the base forward before deleting old events.
  if (data.log.length > 2000) {
    const count = data.log.length - 2000;
    for (const old of data.log.slice(0, count)) {
      if (old?.replay?.version === 1) {
        applyReplayOps(history.base, old.replay.ops);
      }
    }
    data.log.splice(0, count);
  }
  entry = data.log[data.log.length - 1];
  lastId = entry?.id ?? null;
  lastText = entry?.text || '';
}
