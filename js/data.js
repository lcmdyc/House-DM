// js/data.js — 数据结构、存储、迁移、全局辅助函数 (ES6 Module)

export const KEY = 'trpg_module_v1';

// ════════════════════════════════════════════════════════════
// 1. 纯工具函数
// ════════════════════════════════════════════════════════════
export const uid = () => Math.random().toString(36).slice(2, 9);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

// ════════════════════════════════════════════════════════════
// 2. 常量配置
// ════════════════════════════════════════════════════════════
export const PALETTE = [
  '#e0605e','#e8a13a','#e6d24a','#8bc34a',
  '#4cc9a0','#4aa8d8','#6c7be0','#b27cd8',
  '#e37bb6','#9b8b7a','#ff8a5c','#7fd0e0'
];

export const INFO_FIELDS = [
  ['name','姓名'],['gender','性别'],['age','年龄'],
  ['job','职业'],['religion','宗教'],['zodiac','星座']
];

// 「模组事项」页的四个板块（key, 显示名）
export const MOD_SECTIONS = [
  ['intro',   '模组简介'],
  ['rules',   '模组规则'],
  ['truth',   '模组真相'],
  ['endings', '结局线路'],
];

export const SIDES   = [['N','北',0,-1],['E','东',1,0],['S','南',0,1],['W','西',-1,0]];
export const OPP     = { N:'S', S:'N', E:'W', W:'E' };
export const DOOR_T  = { door:'双向门', open:'敞开通道', lock:'锁住的门', out:'单向门·只能出', in:'单向门·只能进' };
export const DOOR_S  = { door:'门', open:'通道', lock:'锁门', out:'单向出', in:'单向进' };
export const ARW     = { out:{N:'↑',E:'→',S:'↓',W:'←'}, in:{N:'↓',E:'←',S:'↑',W:'→'} };

export const sideOf  = (dx, dy) => SIDES.find(s => s[2]===dx && s[3]===dy)?.[0];
export const doorSym = (t, s)   => t==='door'?'门':t==='open'?'通':t==='lock'?'锁':ARW[t]?.[s];

// ════════════════════════════════════════════════════════════
// 3. 数据工厂
// ════════════════════════════════════════════════════════════
/** 触发行为的一个条目：条件 + 结果 */
export const newOutcome = (cond = '', result = '') => ({ id: uid(), cond, result });

export const newEntity = () => ({
  id: uid(), name:'新实体/遭遇', category:'npc', disposition:'中立',
  desc:'', attrs:[{name:'HP',val:'10'},{name:'AC/护甲',val:'10'}],
  actions:[{ trigger:'遭遇/搭话时', outcomes:[ newOutcome('', '提供线索或发起攻击') ] }],
  dmNote:''
});

export const blankCard = () => ({ info: { name: '' }, vals: {} });

export const blankBg = (i=0) => ({
  identity:'', skills:[], goals:[], card:blankCard(),
  color: PALETTE[i % PALETTE.length], roomId:'', dead:false, dmNote:'',
  gender:'', disposition:'中立', textAttrs:[]
});

export const newEvent = () => ({
  id:uid(), text:'', type:'normal', done:false, detail:'',
  children:[], exclusive:false, entries:[]
});

// section: '' = 仅日程时间线；'intro'|'rules'|'truth'|'endings' = 同时归属「模组事项」对应板块
// exclusive: true = 顶层事件互斥（完成其一，其余变为「已失去」）
export const newDay   = (idx=0, section='') =>
  ({ id:uid(), title:`Day ${idx+1}`, ended:false, events:[], section, exclusive:false });

export const defaultCfg = () => ({
  points: 40,
  attrs: ['力量','技巧','敏捷','勇气','观察','理智','口才'].map(n => ({ id:uid(), name:n, show:true }))
});

export const blankRoom = (x, y, name) => ({
  id:uid(), x, y, name:name||'新房间', desc:'', dm:'', poolNote:'', items:[], doors:{}, entities:[]
});

export const blankData = () => ({
  title:'我的原创模组',
  players: Array.from({length:7},(_,i)=>'玩家'+(i+1)),
  rooms:[], pool:[], cardCfg: defaultCfg(),
  bg: Array.from({length:7},(_,i)=>blankBg(i)),
  days:[newDay(0)], curDay:0,
  ui:{ strip:true, showChar:true }, log:[],
  npcs:[], relations:[]
});

// ════════════════════════════════════════════════════════════
// 4. 数据迁移（拆分为子函数，各司其职）
// ════════════════════════════════════════════════════════════
function fixItem(i) {
  if (!Array.isArray(i.owners))
    i.owners = (i.owner !== undefined && i.owner !== '') ? [+i.owner] : [];
  delete i.owner;
  delete i.obtained;
}

/** 补全单个条目（条件/结果） */
function fixOutcome(o) {
  if (!o.id) o.id = uid();
  if (typeof o.cond   !== 'string') o.cond   = '';
  if (typeof o.result !== 'string') o.result = '';
}

/** 触发行为：旧的 effect 文本迁移为第一个条目的【结果】 */
function fixAction(a) {
  if (typeof a.trigger !== 'string') a.trigger = '';
  if (!Array.isArray(a.outcomes)) {
    a.outcomes = (typeof a.effect === 'string' && a.effect.trim())
      ? [{ id: uid(), cond: '', result: a.effect }]
      : [];
  }
  delete a.effect;
  a.outcomes.forEach(fixOutcome);
}

/** 迁移 rooms：补全 doors / entities 字段 */
function migrateRooms(d) {
  d.rooms.forEach(r => {
    if (!r.doors || typeof r.doors !== 'object') {
      r.doors = {};
      SIDES.forEach(([s,,dx,dy]) => {
        if (d.rooms.some(o => o.x===r.x+dx && o.y===r.y+dy)) r.doors[s] = { t:'door', note:'' };
      });
    }
    if (!Array.isArray(r.entities)) r.entities = [];
    r.entities.forEach(en => {
      if (!Array.isArray(en.attrs))   en.attrs   = [];
      if (!Array.isArray(en.actions)) en.actions = [];
      if (!en.category)    en.category    = 'npc';
      if (!en.disposition) en.disposition = '中立';
      en.actions.forEach(fixAction);
    });
  });
}

/** 迁移 bg：统一玩家数据结构，旧字段迁移到 textAttrs */
function migrateBg(d) {
  d.players.forEach((_, i) => {
    const b = d.bg[i] || (d.bg[i] = blankBg(i));
    if (!Array.isArray(b.skills))       b.skills       = [];
    if (!Array.isArray(b.goals))        b.goals        = [];
    if (typeof b.identity !== 'string') b.identity     = '';
    if (typeof b.dead !== 'boolean')    b.dead         = false;
    if (typeof b.color !== 'string' || !b.color) b.color = PALETTE[i % PALETTE.length];
    if (!d.rooms.some(r => r.id === b.roomId))   b.roomId = '';
    if (!b.card)                        b.card         = blankCard();
    if (typeof b.gender !== 'string')   b.gender       = '';
    if (typeof b.disposition !== 'string') b.disposition = '中立';
    if (!Array.isArray(b.textAttrs)) {
      b.textAttrs = [];
      // 旧字段迁移
      if (b.card.infoFields) {
        b.card.infoFields.forEach(f => { if (f.key || f.val) b.textAttrs.push({ label: f.key, val: f.val }); });
        delete b.card.infoFields;
      }
      if (b.card.items) { b.textAttrs.push({ label: '随身物品', val: b.card.items }); delete b.card.items; }
      if (b.card.other) { b.textAttrs.push({ label: '其他背景', val: b.card.other }); delete b.card.other; }
    }
    b.card.info = { name: b.card.info?.name || '' };
    if (!b.card.vals || typeof b.card.vals !== 'object') b.card.vals = {};
    if (typeof b.dmNote !== 'string') b.dmNote = '';
  });
  d.bg.length = d.players.length;
}

/** 迁移 npcs：统一 NPC 数据结构，旧 dialogs 迁移到 textAttrs */
function migrateNpcs(d) {
  d.npcs.forEach(n => {
    if (typeof n.gender !== 'string')    n.gender    = '';
    if (!Array.isArray(n.skills))        n.skills    = [];
    if (!Array.isArray(n.goals))         n.goals     = [];
    // 统一 id 字段（历史上曾用 uuid）
    if (n.uuid !== undefined && n.id === undefined) { n.id = n.uuid; delete n.uuid; }
    if (!Array.isArray(n.textAttrs)) {
      n.textAttrs = [];
      if (n.dialogs) {
        n.dialogs.forEach(dl => { if (dl.trigger || dl.line) n.textAttrs.push({ label: dl.trigger, val: dl.line }); });
        delete n.dialogs;
      }
    }
  });
}

/** 迁移 items：统一 owners 字段 */
function migrateItems(d) {
  d.rooms.forEach(r => r.items.forEach(fixItem));
  d.pool.forEach(fixItem);
}

/** 旧存档首次迁移：按标题关键字猜测所属板块（之后可手动修改） */
function guessSection(title) {
  const t = title || '';
  if (/真相/.test(t))      return 'truth';
  if (/规则|须知/.test(t)) return 'rules';
  if (/简介/.test(t))      return 'intro';
  if (/结局/.test(t))      return 'endings';
  return '';
}

/** 补全单个事件（递归处理子事件） */
function fixEvent(ev) {
  if (!ev.id)                    ev.id     = uid();
  if (!ev.type)                  ev.type   = 'normal';
  if (ev.done === undefined)     ev.done   = false;
  if (ev.detail === undefined)   ev.detail = '';
  // 日程页和模组事项页使用 title / time；旧事件只有 text 时补齐
  if (typeof ev.title !== 'string') ev.title = typeof ev.text === 'string' ? ev.text : '';
  if (typeof ev.time  !== 'string') ev.time  = '';
  // 多级事件 + 互斥分支
  if (!Array.isArray(ev.children))       ev.children  = [];
  if (typeof ev.exclusive !== 'boolean') ev.exclusive = false;
  // 条目：每条含【条件】和【结果】
  if (!Array.isArray(ev.entries)) ev.entries = [];
  ev.entries.forEach(fixOutcome);
  ev.children.forEach(fixEvent);
}

/** 迁移 days */
function migrateDays(d) {
  if (!Array.isArray(d.days) || !d.days.length) { d.days = [newDay(0)]; return; }
  d.days.forEach((x, idx) => {
    if (!x.id)                                   x.id    = uid();
    if (typeof x.title !== 'string' || !x.title.trim()) x.title = `Day ${idx+1}`;
    if (typeof x.ended !== 'boolean')            x.ended = false;
    if (!Array.isArray(x.events))                x.events = [];
    // 板块归属：旧存档无此字段时按标题猜测；非法值清空
    if (typeof x.section !== 'string')           x.section = guessSection(x.title);
    if (x.section && !MOD_SECTIONS.some(s => s[0] === x.section)) x.section = '';
    if (typeof x.exclusive !== 'boolean')        x.exclusive = false;
    x.events.forEach(fixEvent);
  });
  if (!(d.curDay >= 0 && d.curDay < d.days.length)) d.curDay = 0;
}

export function migrate(d) {
  // 基础数组保底
  if (!Array.isArray(d.players) || !d.players.length) d.players = blankData().players;
  if (!Array.isArray(d.pool))      d.pool      = [];
  if (!Array.isArray(d.bg))        d.bg        = [];
  if (!Array.isArray(d.log))       d.log       = [];
  if (!Array.isArray(d.npcs))      d.npcs      = [];
  if (!Array.isArray(d.relations)) d.relations = [];
  if (!d.cardCfg || !Array.isArray(d.cardCfg.attrs)) d.cardCfg = defaultCfg();

  migrateDays(d);
  migrateRooms(d);
  migrateBg(d);
  migrateNpcs(d);
  migrateItems(d);
  return d;
}

// ════════════════════════════════════════════════════════════
// 5. 全局状态与存储
// ════════════════════════════════════════════════════════════
export function loadLocalData() {
  try {
    const s = localStorage.getItem(KEY);
    if (s) return migrate(JSON.parse(s));
  } catch(e) { console.warn('Failed to load local data', e); }
  return migrate(blankData());
}

export let D = loadLocalData();

export function saveData(newData = D) {
  D = newData;
  localStorage.setItem(KEY, JSON.stringify(D));
  window.dispatchEvent(new CustomEvent('trpg-data-saved', { detail: D }));
  if (typeof window.broadcastP2P === 'function') window.broadcastP2P(D);
}

// ════════════════════════════════════════════════════════════
// 6. 状态查询辅助函数
// ════════════════════════════════════════════════════════════
export const room      = id    => D.rooms.find(r => r.id === id);
export const at        = (x,y) => D.rooms.find(r => r.x===x && r.y===y);
export const isGot     = i     => i.owners.length > 0 || i.consumed;
export const rname     = id    => id ? (room(id)?.name || '未命名') : '未定位';
export const pcolor    = i     => D.bg[i]?.color || '#888';
export const pname     = i     => D.players[i] || `玩家${i+1}`;
export const cardUsed  = c     => D.cardCfg.attrs.reduce((s,a) => s + (+c.vals[a.id]||0), 0);
export const playersIn = rid   => D.players.map((_,i)=>i).filter(i => D.bg[i].roomId === rid);
export const dayLabel  = i     => D.days[i]?.title || `Day ${i+1}`;
