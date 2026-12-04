// HOUSE_DM_NPC_ATTRIBUTE_SCOPES_V1
import { uid } from './utils.js';

const sameId = (a,b) => String(a) === String(b);

export function syncNpcGlobalAttrs(npc, definitions = []) {
  if (!Array.isArray(npc.attrs)) npc.attrs = [];
  const definitionsById = new Map(
    definitions.map(attr => [String(attr.id), attr])
  );

  // 定义不存在时，保留数值并降为专属，不静默丢失数据。
  for (const attr of npc.attrs) {
    if (attr.globalId == null) continue;
    const definition = definitionsById.get(String(attr.globalId));
    if (!definition) {
      delete attr.globalId;
      continue;
    }
    attr.name = definition.name;
    attr.show = definition.show !== false;
  }

  for (const definition of definitions) {
    if (npc.attrs.some(attr =>
      attr.globalId != null && sameId(attr.globalId, definition.id)
    )) continue;

    // 每个 NPC 的实例 ID 独立；复制时保留实例与全局定义关联。
    npc.attrs.push({
      id: uid(), globalId: definition.id,
      name: definition.name, val: 0,
      show: definition.show !== false
    });
  }
  return npc;
}
