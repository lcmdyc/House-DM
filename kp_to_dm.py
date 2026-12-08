#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
patch_handbook_tags.py — 手册中每条「若」「则」各带一个抬头标签
修改：js/handbook/page.js（手册页，可编辑）
      js/handbook/dialog.js（打印/下载导出版）
      css/pages.css（行间距）
"""
import sys
import shutil
from pathlib import Path

MARK = 'HOUSE_DM_HB_TAGS_V1'


def fail(msg):
    print(f'✗ {msg}\n  未做任何修改。')
    sys.exit(1)


def sub1(text, old, new, label):
    n = text.count(old)
    if n != 1:
        fail(f'[{label}] 期望匹配 1 处，实际 {n} 处')
    return text.replace(old, new)


def between(text, start, end, new, label):
    i = text.find(start)
    if i < 0:
        fail(f'[{label}] 找不到起点')
    j = text.find(end, i + len(start))
    if j < 0:
        fail(f'[{label}] 找不到终点')
    return text[:i] + new + text[j:]


def find_root():
    arg = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent
    for c in (arg, arg / 'House-DM-backup-latest', arg / 'House-DM'):
        if (c / 'js' / 'handbook' / 'page.js').exists():
            return c
    fail(f'在 {arg} 下找不到 js/handbook/page.js')


PAGE_IMPORT_OLD = ("import { D, esc, pname, pcolor, characterName, MOD_SECTIONS, SIDES, "
                   "DOOR_T, doorSym } from '../base/data.js';")
PAGE_IMPORT_NEW = PAGE_IMPORT_OLD + "\nimport { listOf, setList } from '../base/entries.js';"

PAGE_ENTRY = r'''// HOUSE_DM_HB_TAGS_V1
// 每一条「若」「则」各占一行，各带自己的抬头标签；编辑时逐条写回存档。
function entryRows(ctx, n) {
  const rows = kind => listOf(n, kind).map((_, i) => {
    const f = fld(ctx, 'ml',
      () => listOf(n, kind)[i] ?? '',
      v => {
        const list = listOf(n, kind);
        list[i] = v;
        setList(n, kind, list);
      });
    if (!f) return '';
    const cond = kind === 'cond';
    return '<div class="hbp-row"><b class="hbp-tag hbp-' + (cond ? 'c' : 'r') + '">' +
      (cond ? '若' : '则') + '</b>' + f + '</div>';
  }).join('');

  const html = rows('cond') + rows('result');
  return html ? '<div class="hbp-entry">' + html + '</div>' : '';
}

'''

DLG_IMPORT_OLD = "import { HB_CSS, HB_DUP, dmBookCss, DM_MODULE_STYLE } from './dialog-css.js';"
DLG_IMPORT_NEW = DLG_IMPORT_OLD + "\nimport { listOf } from '../base/entries.js';"

DLG_OUTCOMES = r'''// HOUSE_DM_HB_TAGS_V1：多条「若」「则」逐条输出，各带【若】【则】抬头
function outcomesHtml(list) {
  return array(list).map(outcome => {
    const rows = [
      ...listOf(outcome, 'cond').filter(hasText).map(v => ['若', v]),
      ...listOf(outcome, 'result').filter(hasText).map(v => ['则', v])
    ];
    return rows.length
      ? `<div class="hb-outcome">${rows.map(([label, value]) =>
          `<div class="hb-outcome-row"><b>【${label}】</b>${esc(value)}</div>`
        ).join('')}</div>`
      : '';
  }).join('');
}


'''

CSS = r'''

/* HOUSE_DM_HB_TAGS_V1 ─ 手册里多条若／则的行间距 */
.hbp-entry .hbp-row + .hbp-row { margin-top: 1.5mm; }
.hbp-entry .hbp-row .hbp-tag { margin-top: .6mm; }
'''


def main():
    root = find_root()
    page_p = root / 'js' / 'handbook' / 'page.js'
    dlg_p = root / 'js' / 'handbook' / 'dialog.js'
    css_p = root / 'css' / 'pages.css'
    if not (root / 'js' / 'base' / 'entries.js').exists():
        fail('找不到 js/base/entries.js，请先运行 patch_module_page.py')

    page = page_p.read_text(encoding='utf-8')
    dlg = dlg_p.read_text(encoding='utf-8')
    css = css_p.read_text(encoding='utf-8')
    if MARK in page and MARK in dlg and MARK in css:
        print('✓ 已打过补丁，无需重复运行。')
        return

    p = sub1(page, PAGE_IMPORT_OLD, PAGE_IMPORT_NEW, 'page-import')
    p = between(p, 'function entryRows(ctx, n) {', '// ── 章节', PAGE_ENTRY, 'page-entryRows')

    d = sub1(dlg, DLG_IMPORT_OLD, DLG_IMPORT_NEW, 'dialog-import')
    d = between(d, 'function outcomesHtml(list) {', 'function backgroundBlock(index) {',
                DLG_OUTCOMES, 'dialog-outcomes')

    for f in (page_p, dlg_p, css_p):
        bak = f.with_suffix(f.suffix + '.bak3')
        if not bak.exists():
            shutil.copy2(f, bak)

    page_p.write_text(p, encoding='utf-8')
    dlg_p.write_text(d, encoding='utf-8')
    css_p.write_text(css.rstrip('\n') + CSS, encoding='utf-8')
    print('✓ 补丁完成：js/handbook/page.js、js/handbook/dialog.js、css/pages.css（已备份 .bak3）')
    print('  请 Ctrl+F5 强制刷新。')


if __name__ == '__main__':
    main()
