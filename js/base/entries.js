// js/base/entries.js — 条目「当／则」多重列表工具
// 存档兼容：cond / result 仍保存为换行拼接的字符串，
// 手册、日程、导出等旧代码无需修改；
// 另存 conds / results 数组，供模组事项页逐条编辑。
// 若其他模块只改了字符串，数组会因不一致被自动忽略并按字符串重建。

const KEYS = { cond: 'conds', result: 'results' };

// HOUSE_DM_ENT_MARK_V1 —「当／则」的显示符号（只影响界面，不影响存档）
// ▶ 后加 U+FE0E，防止部分系统把它渲染成彩色 emoji
export const ENT_MARK = { cond: '\u25BC', result: '\u25B6\uFE0E' };

export function listOf(entry, kind) {
  const key = KEYS[kind];
  const joined = String(entry?.[kind] ?? '');
  const array = entry?.[key];
  if (Array.isArray(array) && array.map(String).join('\n') === joined) {
    return array.map(String);
  }
  return joined.trim() ? [joined] : [];
}

export function setList(entry, kind, list) {
  const clean = list.map(value => String(value ?? ''));
  entry[KEYS[kind]] = clean;
  entry[kind] = clean.join('\n');
  return entry;
}
