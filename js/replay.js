// HOUSE_DM_REPLAY_STUDIO_V3
// Independent editable replay draft. Never calls saveData/save/broadcastP2P.
import { D, esc } from './data.js';
import { toast, switchTab, breakAttrLogMerge } from './core.js';

const $ = id => document.getElementById(id);
const clone = v => JSON.parse(JSON.stringify(v));
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const groups = ['rooms','chars','items','markers','meta'];
const fields = {
  rooms:['name','x','y','doors'],
  chars:['kind','name','label','color','roomId','dead'],
  items:['name','type','roomId','consumed','owners'],
  markers:['label','text','color','x','y'],
  meta:['dayId','title']
};
const KEY = 'house_dm_replay_draft_v3';
const uid = () => globalThis.crypto?.randomUUID?.() ??
  `rp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const safeColor = v => /^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(String(v)) ? v : '#8b92a4';
const put = (o,k,v) => Object.defineProperty(o,k,{
  value:v,enumerable:true,writable:true,configurable:true
});
const text = v => String(v ?? '');
const filename = v => text(v).replace(/[\\/:*?"<>|]/g,'_').slice(0,90) || '回放';
const emptyScene = () => ({rooms:{},chars:{},items:{},markers:{},meta:{}});
let draft = null, selected = 0, cursor = 0, scene = emptyScene();
let playing = false, active = false, clock = 0, elapsed = 0, lastFrame = null;
let camera = {x:0,y:0}, focus = null, bubbles = [], moves = new Map();
let warnings = [], recording = null, filter = '', mounted = false;
let storageBlocked = false;
const W = 1280, H = 720;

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
function stateBefore(n) {
  const s=clone(draft.base);
  for(let i=0;i<n;i++) apply(s,draft.entries[i].actions);
  return s;
}
function persist() {
  if(!draft) return;
  if(storageBlocked) {
    toast('自动保存已保护：请先导出回放，或显式导入／生成新副本');
    return;
  }
  try {localStorage.setItem(KEY,JSON.stringify(draft));}
  catch(e) {console.error(e);toast('回放未能本地保存，请立即导出回放存档');}
}
function download(blob,name) {
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function saveDraft() {
  if(!draft) return toast('请先生成或导入回放版本');
  download(new Blob([JSON.stringify(draft,null,2)],{type:'application/json'}),
    `${filename(draft.name)}_回放.json`);
}
function replaceDraft(v) {
  if(draft&&!confirm('替换当前独立回放版本？如需保留，请先导出回放存档。')) return;
  if(storageBlocked&&!confirm('现有本地回放读取失败。确认用新版本替换？')) return;
  draft=validate(v);storageBlocked=false;selected=0;filter='';
  $('rsQuery').value='';$('rsName').value=draft.name;
  $('rsSpeed').value=String(draft.settings.speed);
  $('rsFollow').checked=draft.settings.follow;
  $('rsTo').value=draft.entries.length;$('rsFrom').value=1;
  warnings=scan(draft);persist();seek(0,true);renderList();editor();
}
function generate() {
  if(!D.replayHistory?.base) return toast('当前模组没有可用回放基准');
  try {
    const entries=D.log.filter(obj).map(e=>({
      id:uid(),text:text(e.text),type:text(e.type || 'text'),color:safeColor(e.color),
      day:Number(e.day)||1,ts:Number(e.ts)||Date.now(),duration:1200,
      actor:e.replayActor || null,historical:e.replay?.version===1,
      baseline:e.replay?.baseline===true,
      actions:convertOps(e.replay?.ops)
    }));
    replaceDraft({
      format:'house-dm-replay',version:3,id:uid(),name:`${D.title || '模组'} · 回放`,
      base:D.replayHistory.base,entries,settings:{speed:1,follow:true}
    });
  } catch(e) {alert(`生成失败：${e.message}`);}
}
async function importDraft(event) {
  const file=event.target.files?.[0];event.target.value='';
  if(!file) return;
  if(file.size>50*1024*1024) return alert('回放文件不能超过 50 MB');
  try {replaceDraft(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));}
  catch(e) {alert(`回放导入失败：${e.message}\n当前模组与已有副本未被替换。`);}
}

function renderList() {
  const list=$('rsList');list.innerHTML='';
  if(!draft) {list.textContent='从原始日志生成副本，或导入独立回放存档。';return;}
  draft.entries.forEach((e,i)=>{
    if(filter&&!`${e.text} ${e.type} Day ${e.day}`.toLowerCase().includes(filter)) return;
    const b=document.createElement('button');
    b.className=`rs-entry${i===selected?' on':''}`;
    b.dataset.index=String(i);
    b.innerHTML=`<small>${i+1} · Day ${esc(e.day)} · ${esc(e.type)}
      ${e.historical?'':' · 旧文字日志'}</small><span>${esc(e.text || '（空条目）')}</span>`;
    list.append(b);
  });
  if(!list.children.length) list.textContent='没有匹配条目';
}
function selectedEntry() {return draft?.entries[selected];}
function options(list,label) {
  return list.map(v=>`<option value="${esc(v.id)}">${esc(v[label] || v.id)}</option>`).join('');
}
function editor() {
  const e=selectedEntry();
  $('rsEditor').hidden=!e;
  $('rsEmptyEditor').hidden=!!e;
  if(!e) return;
  $('rsText').value=e.text;$('rsType').value=e.type;$('rsDay').value=e.day;
  $('rsTimestamp').value=e.ts;$('rsDuration').value=e.duration;
  $('rsColor').value=e.color.length===4
    ? '#'+[...e.color.slice(1)].map(c=>c+c).join('') : e.color;
  $('rsActions').value=JSON.stringify(e.actions,null,2);
  const s=stateBefore(selected);
  $('rsActor').innerHTML='<option value="">自动识别跟踪目标</option>'+options(Object.values(s.chars),'label');
  $('rsActor').value=e.actor || '';
  $('rsChar').innerHTML=options(Object.values(s.chars),'label');
  $('rsRoom').innerHTML='<option value="">未定位／未分配</option>'+options(Object.values(s.rooms),'name');
  $('rsItem').innerHTML=options(Object.values(s.items),'name');
  refreshAttrs();
  $('rsDelete').disabled=e.baseline;
  $('rsMoveUp').disabled=e.baseline || selected===0 || draft.entries[selected-1]?.baseline;
  $('rsMoveDown').disabled=e.baseline || selected===draft.entries.length-1 ||
    draft.entries[selected+1]?.baseline;
}
function refreshAttrs() {
  if(!draft) return;
  const s=stateBefore(selected), c=s.chars[$('rsChar').value];
  $('rsAttr').innerHTML=options(c?.attrs || [],'name');
  const a=c?.attrs.find(a=>a.id===$('rsAttr').value);
  $('rsValue').value=a?.val ?? '';
}
function commitEntry() {
  try {
    const e=selectedEntry();
    const next=cleanEntry({
      ...e,text:$('rsText').value,type:$('rsType').value,
      day:Number($('rsDay').value),ts:Number($('rsTimestamp').value),
      duration:Number($('rsDuration').value),color:$('rsColor').value,
      actor:$('rsActor').value || null,actions:JSON.parse($('rsActions').value)
    });
    if(e.baseline && next.actions.length) throw Error('初始状态条目不可附加操作');
    const candidate=clone(draft);candidate.entries[selected]=next;
    const issues=scan(candidate);
    if(issues.length&&!confirm(`存在引用问题：\n${issues.slice(0,8).join('\n')}\n\n保存后，缺失目标操作将跳过。仍保存？`)) return;
    draft=candidate;warnings=issues;persist();seek(selected);renderList();
    toast('已保存独立回放条目，原始日志未修改');
  } catch(e) {alert(`保存失败：${e.message}`);}
}
function addText() {
  if(!draft) return toast('请先生成或导入回放版本');
  playing=false;
  const index=draft.entries.length?selected+1:0;
  draft.entries.splice(index,0,cleanEntry({
    id:uid(),text:'新增回放提示',type:'text',day:1,ts:Date.now(),
    duration:1200,color:'#d8893a',actor:null,historical:true,actions:[]
  }));
  selected=index;persist();seek(index);renderList();editor();
  $('rsTo').value=draft.entries.length;
}
function deleteEntry() {
  const e=selectedEntry();if(!e||e.baseline) return;
  if(!confirm('删除这条回放日志及其状态变化？仅影响回放副本，后续结果可能改变。')) return;
  const candidate=clone(draft);candidate.entries.splice(selected,1);
  const issues=scan(candidate);
  if(issues.length&&!confirm(`删除后存在引用问题：\n${issues.slice(0,8).join('\n')}\n仍删除？`)) return;
  draft=candidate;warnings=issues;selected=Math.max(0,Math.min(selected,draft.entries.length-1));
  persist();seek(selected);renderList();editor();$('rsTo').value=draft.entries.length;
}
function reorder(dir) {
  const e=selectedEntry(), next=selected+dir;
  if(!e||e.baseline||next<0||next>=draft.entries.length||draft.entries[next].baseline) return;
  const candidate=clone(draft);
  [candidate.entries[selected],candidate.entries[next]]=
    [candidate.entries[next],candidate.entries[selected]];
  const issues=scan(candidate);
  if(issues.length&&!confirm(`调整顺序后存在引用问题：\n${issues.slice(0,8).join('\n')}\n仍调整？`)) return;
  draft=candidate;warnings=issues;selected=next;persist();seek(next);renderList();editor();
}
function addAction() {
  try {
    if(selectedEntry()?.baseline) throw Error('初始状态条目受保护，请新增普通条目');
    const actions=JSON.parse($('rsActions').value);
    if(!Array.isArray(actions)) throw Error('操作列表必须是数组');
    const s=stateBefore(selected), k=$('rsChar').value, i=$('rsItem').value;
    const kind=$('rsActionKind').value;
    let a;
    if(kind==='move') {
      if(!s.chars[k]) throw Error('请选择角色');
      a={kind:'set',group:'chars',id:k,field:'roomId',value:$('rsRoom').value};
    } else if(kind==='attr') {
      const old=s.chars[k]?.attrs.find(a=>a.id===$('rsAttr').value);
      if(!old) throw Error('请选择属性');
      const raw=$('rsValue').value;
      const val=raw.trim()!==''&&Number.isFinite(Number(raw))?Number(raw):raw;
      a={kind:'attr',group:'chars',id:k,attrId:old.id,value:{...old,val}};
    } else {
      const item=s.items[i];
      if(!item) throw Error('请选择物资');
      const prior=[...actions].reverse().find(a=>a.kind==='set'&&a.group==='items'&&a.id===i&&a.field==='owners');
      const owners=prior?clone(prior.value):clone(item.owners);
      if(kind==='get'||kind==='lose') {
        if(!s.chars[k]) throw Error('请选择角色');
        const value=kind==='get'?[...new Set([...owners,k])]:owners.filter(v=>v!==k);
        a={kind:'set',group:'items',id:i,field:'owners',value};
      } else if(kind==='itemMove')
        a={kind:'set',group:'items',id:i,field:'roomId',value:$('rsRoom').value};
      else a={kind:'set',group:'items',id:i,field:'consumed',value:kind==='consume'};
    }
    actions.push(cleanAction(a));
    $('rsActions').value=JSON.stringify(actions,null,2);
    toast('操作已加入编辑框，点击“保存条目”后生效');
  } catch(e) {alert(e.message);}
}

function seek(n,center=false) {
  if(!draft) return;
  playing=false;cursor=Math.max(0,Math.min(draft.entries.length,n));
  scene=stateBefore(cursor);clock=0;elapsed=0;focus=null;bubbles=[];moves.clear();
  if(center) centerView();
  sync();
}
function bounds(s) {
  const r=Object.values(s.rooms);
  return {
    x:r.length?Math.min(...r.map(v=>v.x)):0,
    y:r.length?Math.min(...r.map(v=>v.y)):0
  };
}
function pointRoom(s,k) {
  const r=s.rooms[k];if(!r) return null;
  const b=bounds(s);return {x:100+(r.x-b.x)*156,y:100+(r.y-b.y)*126};
}
function pointActor(s,k) {
  const a=s.chars[k],p=a&&pointRoom(s,a.roomId);if(!p) return null;
  const list=Object.values(s.chars).filter(c=>c.roomId===a.roomId).sort((a,b)=>a.id.localeCompare(b.id));
  const i=list.findIndex(a=>a.id===k);
  return {x:p.x+24+(i%5)*22,y:p.y+56+Math.floor(i/5)*22};
}
function animated(k) {
  const m=moves.get(k);
  if(!m) return pointActor(scene,k);
  const t=Math.max(0,Math.min(1,(clock-m.born)/650)),e=t*t*(3-2*t);
  if(t===1) {moves.delete(k);return pointActor(scene,k);}
  return {x:m.start.x+(m.end.x-m.start.x)*e,y:m.start.y+(m.end.y-m.start.y)*e};
}
function centerView() {
  const points=Object.keys(scene.rooms).map(k=>pointRoom(scene,k));
  camera={
    x:W/2-(points.length?(Math.min(...points.map(p=>p.x))+Math.max(...points.map(p=>p.x)))/2+70:0),
    y:H/2-(points.length?(Math.min(...points.map(p=>p.y))+Math.max(...points.map(p=>p.y)))/2+55:0)
  };
}
// HOUSE_DM_REPLAY_ANCHORED_MOVES_V1
// Batch only adjacent, structured, pure movement entries.
function movementRoute(e,s) {
  if(!e || e.baseline || !e.historical || !e.actions.length ||
     !['move','state'].includes(e.type)) return null;
  if(e.type==='state' && e.text!=='地图／角色／物资状态更新') return null;
  const seen=new Set();
  let route=null;
  for(const a of e.actions) {
    if(a.kind!=='set' || a.group!=='chars' || a.field!=='roomId' ||
       seen.has(a.id)) return null;
    const c=s.chars[a.id];
    if(!c || !c.roomId || !a.value || c.roomId===a.value ||
       !s.rooms[c.roomId] || !s.rooms[a.value]) return null;
    seen.add(a.id);
    const next={from:c.roomId,to:a.value};
    if(route && (route.from!==next.from || route.to!==next.to)) return null;
    route=next;
  }
  return {...route,ids:[...seen]};
}

function playbackBatch(s,start,stop) {
  const first=draft.entries[start];
  if(!first || start>=stop) return {entries:[],end:start,duration:0};
  const result={entries:[first],end:start+1,duration:first.duration};
  const route=movementRoute(first,s);
  if(!route) return result;
  const used=new Set(route.ids);
  let previousTs=first.ts;
  // All entries in this batch must fit within one second of the first.
  for(let i=start+1;i<stop;i++) {
    const e=draft.entries[i];
    if(e.day!==first.day || e.ts<previousTs || e.ts-first.ts>1000) break;
    const r=movementRoute(e,s);
    if(!r || r.from!==route.from || r.to!==route.to ||
       r.ids.some(k=>used.has(k))) break;
    r.ids.forEach(k=>used.add(k));
    result.entries.push(e);
    result.end=i+1;
    result.duration=Math.max(result.duration,e.duration);
    previousTs=e.ts;
  }
  return result;
}

function replayEstimate(from,to) {
  const s=stateBefore(from);
  let total=0;
  for(let i=from;i<to;) {
    const batch=playbackBatch(s,i,to);
    total+=batch.duration;
    batch.entries.forEach(e=>apply(s,e.actions));
    i=batch.end;
  }
  return total;
}

function notify(t,tone='',actors=null) {
  const ids=[...new Set(actors ?? (focus?[focus]:[]))];
  const points=ids.map(k=>animated(k)).filter(Boolean);
  const fallback=points.length?{
    x:points.reduce((n,p)=>n+p.x,0)/points.length,
    y:points.reduce((n,p)=>n+p.y,0)/points.length
  }:null;
  bubbles=bubbles.filter(b=>clock-b.born<b.life);
  bubbles.push({
    text:text(t),tone,born:clock,actors:ids,fallback,
    life:tone==='move'?1600:2200
  });
  if(bubbles.length>3) bubbles.splice(0,bubbles.length-3);
}
function eventFocus(e,before) {
  if(e.actor&&(scene.chars[e.actor]||before.chars[e.actor])) return e.actor;
  const targets=new Set(e.actions.filter(a=>a.group==='chars').map(a=>a.id));
  if(targets.size===1) return [...targets][0];
  const owners=new Set();
  for(const a of e.actions.filter(a=>a.group==='items')) {
    const x=before.items[a.id],y=scene.items[a.id];
    for(const k of new Set([...(x?.owners || []),...(y?.owners || [])]))
      if((x?.owners || []).includes(k)!==(y?.owners || []).includes(k)) owners.add(k);
  }
  return owners.size===1?[...owners][0]:null;
}
function showEvent(e,before) {
  focus=eventFocus(e,before);
  const touched=new Set(e.actions.map(a=>`${a.group}|${a.id}`));
  const routeGroups=new Map();
  const moved=[];
  for(const target of touched) {
    const sep=target.indexOf('|'),g=target.slice(0,sep),k=target.slice(sep+1);
    if(g!=='chars') continue;
    const a=before.chars[k],b=scene.chars[k];
    if(!a || !b || a.roomId===b.roomId) continue;
    moved.push(k);
    const routeKey=JSON.stringify([a.roomId,b.roomId]);
    if(!routeGroups.has(routeKey))
      routeGroups.set(routeKey,{from:a.roomId,to:b.roomId,ids:[]});
    routeGroups.get(routeKey).ids.push(k);
    const start=pointActor(before,k),end=pointActor(scene,k);
    if(start&&end) moves.set(k,{start,end,born:clock});
  }
  if(!focus&&moved.length) focus=moved[0];

  // Pure movement gets one generated route notification, not a duplicate
  // original movement notification. Other/custom text remains unchanged.
  const pureMovement=moved.length>0 && e.actions.every(a=>
    a.kind==='set' && a.group==='chars' && a.field==='roomId'
  ) && (e.type==='move' ||
    (e.type==='state' && e.text==='地图／角色／物资状态更新'));
  // HOUSE_DM_REPLAY_STATE_HINT_DEDUP_V1
  // Suppress the original state-log hint only when the renderer will
  // actually produce a structured hint. Text entries remain intact.
  const hasStructuredHint=[...touched].some(target=>{
    const sep=target.indexOf('|');
    const g=target.slice(0,sep),k=target.slice(sep+1);
    const a=before[g][k],b=scene[g][k];
    if(g==='chars') {
      if(!a||!b) return !!(a||b);
      if(a.roomId!==b.roomId || a.dead!==b.dead) return true;
      const old=new Map(a.attrs.map(v=>[v.id,v]));
      return b.attrs.some(v=>{
        const previous=old.get(v.id);
        return !!previous && !same(previous.val,v.val);
      });
    }
    if(g==='items') {
      if(!a||!b) return !!(a||b);
      if(a.consumed!==b.consumed || a.roomId!==b.roomId) return true;
      const oldOwners=new Set(a.owners),nextOwners=new Set(b.owners);
      return oldOwners.size!==nextOwners.size ||
        [...oldOwners].some(owner=>!nextOwners.has(owner));
    }
    return false;
  });
  const isStateLog=['attr','move','state'].includes(e.type) ||
    e.actions.some(a=>a.group==='items');
  const suppressOriginal=hasStructuredHint && isStateLog &&
    e.type!=='text' && !e.baseline;
  if(e.text&&!pureMovement&&!suppressOriginal)
    notify(e.text,e.type==='attr'?'gain':e.type==='move'?'move':'');

  for(const route of routeGroups.values()) {
    const names=route.ids.map(k=>scene.chars[k]?.label || k);
    const label=names.length<=2?names.join('、'):
      `${names.slice(0,2).join('、')}等${names.length}人`;
    notify(
      `${label}：${before.rooms[route.from]?.name || '未定位'} → ${scene.rooms[route.to]?.name || '未定位'}`,
      'move',route.ids
    );
  }

  for(const target of touched) {
    const sep=target.indexOf('|'),g=target.slice(0,sep),k=target.slice(sep+1);
    const a=before[g][k],b=scene[g][k];
    if(g==='chars') {
      if(!a||!b) {
        notify(`${(b||a)?.label || k}：${b?'加入':'移除'}`,'',[k]);
        continue;
      }
      const old=new Map(a.attrs.map(v=>[v.id,v]));
      for(const v of b.attrs) {
        const x=old.get(v.id);
        if(!x||same(x.val,v.val)) continue;
        const delta=Number(v.val)-Number(x.val);
        const valid=text(v.val).trim()!=='' &&
          text(x.val).trim()!=='' && Number.isFinite(delta);
        const d=valid?Number(delta.toPrecision(15)):null;
        notify(
          `${b.label} · ${v.name} ${valid?(d>0?'+':'')+d:`${x.val} → ${v.val}`}（${x.val} → ${v.val}）`,
          valid&&d<0?'loss':'gain',[k]
        );
      }
      if(a.dead!==b.dead)
        notify(`${b.label}：${b.dead?'死亡标记':'取消死亡标记'}`,'',[k]);
    }
    if(g==='items') {
      if(!a||!b) {
        notify(`${b?'新增':'移除'}「${(b||a)?.name || k}」`);
        continue;
      }
      for(const owner of new Set([...a.owners,...b.owners])) {
        if(a.owners.includes(owner)===b.owners.includes(owner)) continue;
        const got=b.owners.includes(owner);
        notify(
          `${scene.chars[owner]?.label || before.chars[owner]?.label || owner} ${got?'获得':'失去'}「${b.name}」`,
          got?'gain':'loss',[owner]
        );
      }
      if(a.consumed!==b.consumed)
        notify(
          `${e.actor?(scene.chars[e.actor]?.label || '')+' ':''}${b.consumed?'消耗':'恢复'}「${b.name}」`,
          b.consumed?'loss':'gain',e.actor?[e.actor]:[]
        );
      if(a.roomId!==b.roomId)
        notify(`「${b.name}」移至 ${scene.rooms[b.roomId]?.name || '未分配池'}`,'',
          e.actor?[e.actor]:[]);
    }
  }
}
function execute(prepared=null) {
  const stop=recording?recording.to:(draft?.entries.length || 0);
  if(!draft || cursor>=stop) {playing=false;return;}
  const batch=prepared || playbackBatch(scene,cursor,stop);
  const before=clone(scene),issues=[];
  const first=batch.entries[0];
  for(const e of batch.entries) apply(scene,e.actions,issues);
  cursor=batch.end;
  elapsed=0;
  pausedFreeze=false;
  if(batch.entries.length===1) showEvent(first,before);
  else {
    // Synthetic presentation event only; stored entries are untouched.
    showEvent({
      ...first,type:'move',text:'',
      actions:batch.entries.flatMap(e=>e.actions)
    },before);
  }
  if(issues.length) notify(`跳过 ${issues.length} 项缺失目标操作`,'loss',[]);
  if(cursor>=draft.entries.length&&!recording) playing=false;
  sync();
}
function sync() {
  if(!$('rsPlay')) return;
  $('rsPlay').textContent=playing?'⏸ 暂停':'▶ 播放';
  $('rsProgress').textContent=draft?`${cursor} / ${draft.entries.length} · ${warnings.length?'有引用警告':'独立副本'}`:'尚未生成回放版本';
  $('rsPosition').max=draft?.entries.length || 0;$('rsPosition').value=cursor;
}

// Preview and video share this exact Canvas renderer.
function box(ctx,x,y,w,h,fill,stroke=null,r=7) {
  ctx.beginPath();
  ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);
  ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);
  ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  if(stroke) {ctx.strokeStyle=stroke;ctx.stroke();}
}
function short(ctx,t,max) {
  const chars=[...text(t)];
  if(ctx.measureText(chars.join('')).width<=max) return chars.join('');
  while(chars.length&&ctx.measureText(chars.join('')+'…').width>max) chars.pop();
  return chars.join('')+'…';
}
function lines(ctx,t,max,count) {
  const result=[];let line='';
  for(const c of [...text(t)]) {
    if(c==='\n'||ctx.measureText(line+c).width>max) {
      result.push(line);line=c==='\n'?'':c;
      if(result.length>=count) {result[count-1]=short(ctx,result[count-1]+'…',max);return result;}
    } else line+=c;
  }
  if(line) result.push(line);
  return result.slice(0,count);
}
function draw(dt) {
  const canvas=$('rsCanvas');if(!canvas) return;
  const ctx=canvas.getContext('2d');
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
  ctx.globalAlpha=1;ctx.lineWidth=1;ctx.textAlign='left';ctx.textBaseline='middle';
  ctx.fillStyle='#14161b';ctx.fillRect(0,0,W,H);
  const p=focus?animated(focus):null;
  if(draft?.settings.follow&&p) {
    const factor=1-Math.exp(-dt/160);
    camera.x+=(W*.45-p.x-camera.x)*factor;camera.y+=(H*.46-p.y-camera.y)*factor;
  }
  ctx.strokeStyle='#20242c';ctx.beginPath();
  for(let x=((camera.x%20)+20)%20;x<W;x+=20) {ctx.moveTo(x,0);ctx.lineTo(x,H);}
  for(let y=((camera.y%20)+20)%20;y<H;y+=20) {ctx.moveTo(0,y);ctx.lineTo(W,y);}
  ctx.stroke();
  const next=draft?.entries[cursor];
  const previous=draft?.entries[cursor-1];
  const available=!!draft && (next?.historical || previous?.historical ||
    draft.entries.slice(0,cursor).some(e=>e.historical) || !draft.entries.length);
  ctx.font='14px "Microsoft YaHei",sans-serif';
  if(available) {
    ctx.save();ctx.translate(camera.x,camera.y);
    const counts=new Map();
    for(const i of Object.values(scene.items)) {
      if(!i.roomId) continue;
      const c=counts.get(i.roomId)||[0,0];c[0]++;if(i.consumed||i.owners.length)c[1]++;
      counts.set(i.roomId,c);
    }
    for(const r of Object.values(scene.rooms)) {
      const q=pointRoom(scene,r.id);
      if(q.x+camera.x>W||q.x+camera.x+140<0||q.y+camera.y>H||q.y+camera.y+110<0) continue;
      box(ctx,q.x,q.y,140,110,'#232732','#3a4050');
      ctx.fillStyle='#e1e4ea';ctx.fillText(short(ctx,r.name,120),q.x+10,q.y+20);
      ctx.fillStyle='#8b92a4';ctx.font='11px "Microsoft YaHei",sans-serif';
      const c=counts.get(r.id);ctx.fillText(c?`物资 ${c[1]}/${c[0]}`:'—',q.x+10,q.y+96);
      const offsets={N:[62,-2],S:[62,108],W:[-4,50],E:[134,50]};
      for(const [side,d] of Object.entries(r.doors)) {
        const o=offsets[side];if(!o) continue;
        ctx.fillStyle=d.t==='lock'?'#e0605e':'#c8955a';
        ctx.fillText(({lock:'锁',open:'通',out:'出',in:'入'})[d.t]||'门',q.x+o[0],q.y+o[1]);
      }
      ctx.font='14px "Microsoft YaHei",sans-serif';
    }
    for(const a of Object.values(scene.chars)) {
      const q=animated(a.id);if(!q) continue;
      ctx.globalAlpha=a.dead?.5:1;ctx.fillStyle=safeColor(a.color);
      ctx.beginPath();ctx.arc(q.x,q.y,10,0,Math.PI*2);ctx.fill();
      if(a.id===focus) {ctx.strokeStyle='#d8893a';ctx.lineWidth=3;ctx.beginPath();ctx.arc(q.x,q.y,15,0,Math.PI*2);ctx.stroke();ctx.lineWidth=1;}
      ctx.fillStyle='#101217';ctx.textAlign='center';ctx.font='bold 11px "Microsoft YaHei",sans-serif';
      ctx.fillText([...text(a.label || '?')][0],q.x,q.y);
    }
    ctx.globalAlpha=1;ctx.textAlign='center';
    for(const m of Object.values(scene.markers)) {
      ctx.fillStyle=safeColor(m.color);ctx.beginPath();ctx.arc(m.x+13,m.y+13,13,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff';ctx.fillText(m.text || [...text(m.label || '?')][0],m.x+13,m.y+13);
    }
    ctx.restore();ctx.textAlign='left';
  } else {
    ctx.fillStyle='#8b92a4';ctx.fillText(draft?'旧日志没有历史快照，此阶段只显示文字提示。':'请生成或导入回放版本',390,350);
  }
  box(ctx,12,12,Math.min(650,W-24),34,'#1c1f26');
  ctx.font='14px "Microsoft YaHei",sans-serif';ctx.fillStyle='#d8893a';
  ctx.fillText(short(ctx,draft?.name || '独立回放',620),24,29);
  ctx.fillStyle='#8b92a4';ctx.textAlign='right';
  ctx.fillText(`${cursor} / ${draft?.entries.length || 0}`,W-20,29);ctx.textAlign='left';
  const actor=available&&scene.chars[focus];
  if(actor) {
    box(ctx,12,H-142,380,130,'#1c1f26','#2e3444');
    ctx.fillStyle=safeColor(actor.color);ctx.font='bold 15px "Microsoft YaHei",sans-serif';
    ctx.fillText(short(ctx,actor.label,355),24,H-120);
    ctx.font='12px "Microsoft YaHei",sans-serif';ctx.fillStyle='#e1e4ea';
    const a=actor.attrs.map(a=>`${a.name} ${a.val}`).join('   ');
    lines(ctx,a,352,2).forEach((t,i)=>ctx.fillText(t,24,H-94+i*20));
    const items=Object.values(scene.items).filter(i=>i.owners.includes(actor.id))
      .map(i=>`${i.name}${i.consumed?'（已消耗）':''}`).join('、') || '暂无持有物资';
    ctx.fillStyle='#8b92a4';
    lines(ctx,items,352,2).forEach((t,i)=>ctx.fillText(t,24,H-50+i*18));
  }
bubbles=bubbles.filter(b=>clock-b.born<b.life);
// HOUSE_DM_REPLAY_SMALL_BUBBLES_V1
// Each notification retains its own actor anchor, not the latest focus.
const placed=[];
const bw=230,bh=28,gap=6;
// Newest notification gets the closest position above the token.
[...bubbles].reverse().forEach(b=>{
  const age=clock-b.born;
  const points=b.actors.map(k=>animated(k)).filter(Boolean);
  const anchor=points.length?{
    x:points.reduce((n,p)=>n+p.x,0)/points.length,
    y:points.reduce((n,p)=>n+p.y,0)/points.length
  }:b.fallback;
  const ax=anchor?anchor.x+camera.x:W/2;
  const ay=anchor?anchor.y+camera.y:115;
  const x=Math.max(12,Math.min(W-bw-12,ax-bw/2));
  // Token radius 10 + a 12px gap, with a gentle 4px rise on entry.
  let y=Math.max(52,Math.min(H-bh-12,
    ay-10-12-bh+4*Math.max(0,1-age/120)));
  const overlap=r=>x<r.x+bw+gap && x+bw+gap>r.x &&
    y<r.y+bh+gap && y+bh+gap>r.y;
  for(let tries=0;tries<4;tries++) {
    const hit=placed.find(overlap);
    if(!hit) break;
    y=Math.max(52,hit.y-bh-gap);
  }
  // Near the upper edge, hide excess rather than overlap.
  if(placed.some(overlap)) return;
  placed.push({x,y});
  ctx.globalAlpha=Math.max(0,Math.min(1,age/120,(b.life-age)/300));
  const tone=b.tone==='loss'?'#d9534f':
    b.tone==='gain'?'#4cc9a0':
    b.tone==='move'?'#4aa8d8':'#d8893a';
  box(ctx,x,y,bw,bh,'rgba(20,22,27,0.55)',
    'rgba(139,146,164,0.22)',5);
  ctx.fillStyle=tone;
  ctx.fillRect(x,y+6,2,16);
  ctx.fillStyle=b.tone==='loss'?'#ff9290':'#eef0f5';
  ctx.font='11px "Microsoft YaHei",sans-serif';
  ctx.textAlign='left';
  ctx.textBaseline='middle';
  ctx.save();
  ctx.shadowColor='rgba(0,0,0,0.85)';
  ctx.shadowBlur=3;
  ctx.shadowOffsetY=1;
  ctx.fillText(short(ctx,b.text.replace(/\s+/g,' '),bw-20),x+9,y+14);
  ctx.restore();
});

  ctx.globalAlpha=1;
}

function tick(now) {
  const dt=lastFrame===null?16:Math.min(100,now-lastFrame);lastFrame=now;
  if(active) {
    const speed=draft?.settings.speed || 1;
    if(playing) {
      clock+=dt*speed;elapsed+=dt*speed;
      const stop=recording?recording.to:(draft?.entries.length || 0);
      if(cursor<stop) {
        const duration=draft.entries[cursor].duration;
        if(elapsed>=duration) {
          const batch=playbackBatch(scene,cursor,stop);
          if(elapsed>=batch.duration) execute(batch);
        }
      } else if(recording) {
        recording.tail+=dt*speed;
        if(recording.tail>=3500) finishRecording(false);
      } else playing=false;
    } else if(moves.size||bubbles.length) {
      // Step buttons animate even when continuous playback is paused.
      if(!pausedFreeze) clock+=dt*speed;
    }
    draw(dt);
  }
  requestAnimationFrame(tick);
}
let pausedFreeze=false;
function togglePlay() {
  if(!draft) return toast('请先生成或导入回放版本');
  if(playing) {playing=false;pausedFreeze=true;}
  else {
    if(cursor>=draft.entries.length) seek(selected);
    playing=true;pausedFreeze=false;
  }
  sync();
}

function supportedMime() {
  if(typeof MediaRecorder!=='function'||!$('rsCanvas').captureStream) return [];
  return [
    ['video/webm;codecs=vp9','WebM / VP9'],
    ['video/webm;codecs=vp8','WebM / VP8'],
    ['video/webm','WebM'],
    ['video/mp4','MP4']
  ].filter(([type])=>MediaRecorder.isTypeSupported(type));
}
function recordingLock(lock) {
  $('pageReplay').querySelectorAll('button,input,textarea,select').forEach(el=>{
    if(el.id==='rsCancelVideo') return;
    if(lock) {el.dataset.wasDisabled=String(el.disabled);el.disabled=true;}
    else {el.disabled=el.dataset.wasDisabled==='true';delete el.dataset.wasDisabled;}
  });
  $('rsCancelVideo').hidden=!lock;
}
function startRecording() {
  if(!draft?.entries.length) return toast('没有可录制条目');
  if(document.hidden) return toast('请保持页面在前台');
  const mime=$('rsMime').value, from=Number($('rsFrom').value)-1,to=Number($('rsTo').value);
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<=from||to>draft.entries.length)
    return alert('视频范围无效：起止编号从 1 开始，结束编号不能小于开始编号');
  if(!supportedMime().some(([m])=>m===mime)) return alert('当前浏览器不支持所选录制格式');
  const estimate=(replayEstimate(from,to)+3500)/
    (draft.settings.speed || 1)/1000;
  if(!confirm(`开始实时录制约 ${Math.ceil(estimate)} 秒的无声视频？\n请保持当前页面在前台；离开页面会取消。`)) return;
  let stream=null,recorder=null;
  try {
    seek(from,true);pausedFreeze=false;
    const canvas=$('rsCanvas'),height=Number($('rsResolution').value);
    canvas.width=height===1080?1920:1280;canvas.height=height;
    draw(16);stream=canvas.captureStream(30);
    recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:height===1080?8000000:4500000});
    const task={recorder,stream,chunks:[],to,tail:0,cancelled:false,bytes:0,
      name:filename(draft.name),mime,stopping:false};
    recording=task;
    recorder.ondataavailable=event=>{
      if(event.data.size&&!task.cancelled) {
        task.chunks.push(event.data);task.bytes+=event.data.size;
        if(task.bytes>400*1024*1024) {
          task.cancelled=true;toast('录制超过 400 MB，已取消；请分段导出');
          finishRecording(true);
        }
      }
    };
    recorder.onerror=()=>{toast('视频录制失败，回放存档不受影响');finishRecording(true);};
    recorder.onstop=()=>{
      task.stream.getTracks().forEach(t=>t.stop());
      if(recording===task) {
        recording=null;playing=false;recordingLock(false);
        canvas.width=W;canvas.height=H;sync();
      }
      if(!task.cancelled&&task.chunks.length) {
        const actual=task.recorder.mimeType || task.mime;
        download(new Blob(task.chunks,{type:actual}),
          `${task.name}.${actual.includes('mp4')?'mp4':'webm'}`);
        toast('回放视频已生成');
      }
      task.chunks=[];$('rsVideoStatus').textContent=task.cancelled?'录制已取消':'录制结束';
    };
    recordingLock(true);recorder.start(1000);playing=true;sync();
    $('rsVideoStatus').textContent='正在实时录制，请勿切换页面…';
  } catch(e) {
    stream?.getTracks().forEach(t=>t.stop());
    if(recorder?.state==='recording') try {recorder.stop();} catch(_) {}
    recording=null;playing=false;recordingLock(false);
    $('rsCanvas').width=W;$('rsCanvas').height=H;
    alert(`无法录制：${e.message}`);
  }
}
function finishRecording(cancel) {
  const t=recording;if(!t) return;
  if(cancel)t.cancelled=true;
  playing=false;
  if(t.stopping) return;
  t.stopping=true;
  try {
    if(t.recorder.state!=='inactive') t.recorder.stop();
    else t.recorder.onstop?.();
  } catch(e) {
    t.cancelled=true;t.stream.getTracks().forEach(track=>track.stop());
    recording=null;recordingLock(false);$('rsCanvas').width=W;$('rsCanvas').height=H;
    toast('录制停止失败，已清理视频轨道');
  }
}

function mount() {
  if(mounted||!$('pageReplay'))return;
  mounted=true;
  $('pageReplay').innerHTML=`
    <div class="rs-toolbar">
      <button id="rsGenerate" class="primary">从原始日志生成副本</button>
      <input id="rsName" type="text" placeholder="独立回放名称" aria-label="回放名称">
      <button id="rsExport">导出回放存档</button>
      <button id="rsImport">导入回放存档</button>
      <input id="rsFile" type="file" accept=".json,application/json" hidden>
      <span class="hint">副本独立保存，不改原始记录，不联机同步</span>
    </div>
    <div class="rs-body">
      <aside class="rs-left">
        <input id="rsQuery" type="text" placeholder="搜索日志…">
        <button id="rsAdd">＋ 新增文字条目</button>
        <div id="rsList"></div>
      </aside>
      <section class="rs-preview">
        <div id="rsCanvasWrap"><canvas id="rsCanvas" width="1280" height="720"></canvas></div>
        <div class="rs-controls">
          <button id="rsInitial">初始状态</button>
          <button id="rsPrev">◀ 上一条</button>
          <button id="rsPlay" class="primary">▶ 播放</button>
          <button id="rsNext">下一条 ▶</button>
          <button id="rsCenter">镜头居中</button>
          <select id="rsSpeed" aria-label="倍速"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select>
          <label><input id="rsFollow" type="checkbox" checked>镜头跟踪</label>
          <span id="rsProgress" class="hint"></span>
          <input id="rsPosition" type="range" min="0" max="0" value="0" aria-label="回放位置">
        </div>
        <div class="rs-controls">
          <select id="rsResolution" aria-label="视频分辨率"><option value="720">720p / 30 FPS</option><option value="1080">1080p / 30 FPS</option></select>
          <select id="rsMime" aria-label="视频格式"></select>
          <label>第<input id="rsFrom" type="number" min="1" value="1">条至<input id="rsTo" type="number" min="1" value="1">条</label>
          <button id="rsVideo">导出视频</button>
          <button id="rsCancelVideo" class="danger" hidden>取消录制</button>
          <span id="rsVideoStatus" class="hint">实时录制 · 无声 · 保持前台</span>
        </div>
      </section>
      <aside class="rs-right">
        <p id="rsEmptyEditor" class="hint">选择条目后编辑。初始快照随独立存档保存。</p>
        <div id="rsEditor" hidden>
          <b>编辑独立回放条目</b>
          <label>提示文字<textarea id="rsText" rows="4"></textarea></label>
          <label>类型<input id="rsType" type="text"></label>
          <div class="rs-fields">
            <label>Day<input id="rsDay" type="number" min="1"></label>
            <label>停留毫秒<input id="rsDuration" type="number" min="200" max="60000"></label>
            <label>颜色<input id="rsColor" type="color"></label>
          </div>
          <label>显示时间戳（毫秒）<input id="rsTimestamp" type="number"></label>
          <label>跟踪／执行角色<select id="rsActor"></select></label>
          <div class="rs-buttons">
            <button id="rsSave" class="primary">保存条目</button>
            <button id="rsMoveUp">上移</button><button id="rsMoveDown">下移</button>
            <button id="rsDelete" class="danger">删除条目</button>
          </div>
          <details>
            <summary>添加状态变化操作</summary>
            <label>操作<select id="rsActionKind">
              <option value="move">角色移动</option><option value="attr">属性修改</option>
              <option value="get">获得物资</option><option value="lose">失去物资</option>
              <option value="consume">消耗物资</option><option value="restore">恢复物资</option>
              <option value="itemMove">物资移至房间</option>
            </select></label>
            <label>角色<select id="rsChar"></select></label>
            <label>房间<select id="rsRoom"></select></label>
            <label>属性<select id="rsAttr"></select></label>
            <label>属性变化后的值<input id="rsValue" type="text"></label>
            <label>物资<select id="rsItem"></select></label>
            <button id="rsAddAction">添加到下面的操作列表</button>
          </details>
          <label>结构化状态操作 JSON<textarea id="rsActions" rows="14" spellcheck="false"></textarea></label>
          <p class="hint">改数值／房间可直接改 value。删除某项操作只影响副本。
            操作为字段级变化，后续移动不会覆盖之前编辑的 HP。
            得失物资的 owners 是完整归属集合；后续归属操作可能再次改变它。</p>
          <button id="rsWarnings">查看引用检查结果</button>
        </div>
      </aside>
    </div>`;
  $('rsGenerate').onclick=generate;$('rsExport').onclick=saveDraft;
  $('rsImport').onclick=()=>$('rsFile').click();$('rsFile').onchange=importDraft;
  $('rsName').onchange=()=>{
    if(!draft)return;draft.name=$('rsName').value.trim() || '回放';persist();
  };
  $('rsQuery').oninput=e=>{filter=e.target.value.trim().toLowerCase();renderList();};
  $('rsList').onclick=e=>{
    if(recording)return;
    const b=e.target.closest('[data-index]');if(!b)return;
    selected=Number(b.dataset.index);pausedFreeze=false;
    seek(selected);renderList();editor();
  };
  $('rsAdd').onclick=addText;$('rsSave').onclick=commitEntry;
  $('rsDelete').onclick=deleteEntry;$('rsMoveUp').onclick=()=>reorder(-1);
  $('rsMoveDown').onclick=()=>reorder(1);$('rsAddAction').onclick=addAction;
  $('rsChar').onchange=refreshAttrs;$('rsAttr').onchange=()=>{
    const s=stateBefore(selected),a=s.chars[$('rsChar').value]?.attrs.find(a=>a.id===$('rsAttr').value);
    $('rsValue').value=a?.val ?? '';
  };
  $('rsWarnings').onclick=()=>alert(warnings.length
    ? warnings.slice(0,50).join('\n'):'没有发现引用问题');
  $('rsInitial').onclick=()=>{pausedFreeze=false;seek(0,true);};
  $('rsCenter').onclick=centerView;$('rsPlay').onclick=togglePlay;
  $('rsPrev').onclick=()=>{pausedFreeze=false;seek(cursor-1);};
  $('rsNext').onclick=()=>{playing=false;pausedFreeze=false;execute();};
  $('rsPosition').oninput=e=>{pausedFreeze=false;seek(Number(e.target.value));};
  $('rsSpeed').onchange=()=>{
    if(!draft)return;draft.settings.speed=Number($('rsSpeed').value);persist();
  };
  $('rsFollow').onchange=()=>{
    if(!draft)return;draft.settings.follow=$('rsFollow').checked;persist();
  };
  $('rsVideo').onclick=startRecording;$('rsCancelVideo').onclick=()=>finishRecording(true);
  const mimes=supportedMime();
  $('rsMime').innerHTML=mimes.map(([type,label])=>`<option value="${esc(type)}">${esc(label)}</option>`).join('');
  $('rsVideo').disabled=!mimes.length;
  if(!mimes.length)$('rsVideoStatus').textContent='此浏览器不支持 Canvas 视频录制';
  $('rsCanvas').addEventListener('wheel',e=>{
    e.preventDefault();if(recording||!draft)return;
    draft.settings.follow=false;$('rsFollow').checked=false;
    const scale=W/$('rsCanvas').getBoundingClientRect().width;
    camera.x-=(e.deltaX || (e.shiftKey?e.deltaY:0))*scale;
    camera.y-=(e.shiftKey?0:e.deltaY)*scale;
  },{passive:false});
  let drag=null;
  $('rsCanvas').addEventListener('pointerdown',e=>{
    if(recording||!draft||e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
    $('rsCanvas').setPointerCapture(e.pointerId);
    draft.settings.follow=false;$('rsFollow').checked=false;
  });
  $('rsCanvas').addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const scale=W/$('rsCanvas').getBoundingClientRect().width;
    camera.x+=(e.clientX-drag.x)*scale;camera.y+=(e.clientY-drag.y)*scale;
    drag.x=e.clientX;drag.y=e.clientY;
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])
    $('rsCanvas').addEventListener(event,()=>{drag=null;});
  window.addEventListener('trpg-tab-changed',e=>{
    active=e.detail?.tab==='replay';
    if(!active) {playing=false;pausedFreeze=true;finishRecording(true);}
    else {lastFrame=null;draw(16);}
    sync();
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) {playing=false;pausedFreeze=true;finishRecording(true);sync();}
    lastFrame=null;
  });
  window.addEventListener('pagehide',()=>finishRecording(true));
  // Real data changes deliberately do not replace the independent draft.
  const stored=localStorage.getItem(KEY);
  if(stored) {
    try {
      draft=validate(JSON.parse(stored));warnings=scan(draft);
      $('rsName').value=draft.name;$('rsSpeed').value=String(draft.settings.speed);
      $('rsFollow').checked=draft.settings.follow;$('rsTo').value=draft.entries.length;
      seek(0,true);
    } catch(e) {
      storageBlocked=true;console.error('本地回放读取失败，禁止自动覆盖：',e);
      toast('本地回放读取失败，已保护原数据');
    }
  }
  renderList();editor();sync();draw(16);requestAnimationFrame(tick);
}
const stylesheet=document.createElement('link');
stylesheet.rel='stylesheet';stylesheet.href=new URL('../css/replay.css',import.meta.url).href;
document.head.append(stylesheet);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
else mount();
export function exitReplay() {
  playing=false;pausedFreeze=true;finishRecording(true);sync();
}
