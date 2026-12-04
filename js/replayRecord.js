// HOUSE_DM_REPLAY_V1 — compact scene recorder; no UI imports
const clone = value => JSON.parse(JSON.stringify(value));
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
