#!/usr/bin/env python3
"""House-DM 代码重整：按功能合并/迁移 JS 与 CSS，自动改写导入路径。
只改结构，不改业务逻辑。需要 Node.js 做语法检查（找不到 node 则中止）。
所有检查通过后才写入；写入前备份到项目同级目录。
运行：python reorganize.py   （放在项目根目录）
"""
import re, sys, shutil, time, subprocess, tempfile, posixpath
from pathlib import Path
from collections import OrderedDict, namedtuple

ROOT = Path(__file__).resolve().parent

# ── 1. JS 分组：新路径 -> [旧路径...]（合并顺序即拼接顺序）──────────────
JS_GROUPS = OrderedDict([
    ('js/app.js', ['js/app.js']),
    ('js/core.js', ['js/core.js']),
    ('js/p2p.js', ['js/p2p.js']),
    ('js/base/utils.js', ['js/shared/utils.js', 'js/shared/dom.js', 'js/shared/npcAttributes.js']),
    ('js/base/data.js', ['js/state/model.js', 'js/data.js']),
    ('js/base/state.js', ['js/state/ui.js', 'js/state/timeline.js']),
    ('js/ui/attributes.js', ['js/components/attributes.js', 'js/wheel.js']),
    ('js/ui/character.js', ['js/components/characterCard.js', 'js/components/characterDetail.js']),
    ('js/ui/theme.js', ['js/theme.js']),
    ('js/ui/tour.js', ['js/tour.js']),
    ('js/workbench/map.js', ['js/map.js']),
    ('js/workbench/marker.js', ['js/marker.js']),
    ('js/workbench/side.js', ['js/side.js']),
    ('js/workbench/schedule.js', ['js/schedule.js']),
    ('js/workbench/pool.js', ['js/pool.js']),
    ('js/modpage/items.js', ['js/moduleItems.js']),
    ('js/modpage/drag.js', ['js/moduleDrag.js']),
    ('js/library/players.js', ['js/players.js']),
    ('js/library/npc.js', ['js/npc.js']),
    ('js/library/presets.js', ['js/npcPresets.js']),
    ('js/library/relation.js', ['js/relation.js']),
    ('js/library/relation-layout.js', ['js/features/relation/layout.js']),
    ('js/replay/model.js', ['js/features/replay/model.js', 'js/replayRecord.js']),
    ('js/replay/studio.js', ['js/replay.js']),
    ('js/handbook/page.js', ['js/handbookPage.js']),
    ('js/handbook/dialog.js', ['js/handbook.js']),
    ('js/handbook/dialog-css.js', ['js/handbook-css.js']),
])
# 已删除的门面文件：旧路径 -> 它转发到的新文件
ALIASES = {'js/attr.js': 'js/ui/attributes.js', 'js/card.js': 'js/ui/character.js'}

OLD2NEW = dict(ALIASES)
for new, olds in JS_GROUPS.items():
    for o in olds:
        OLD2NEW[o] = new

# 合并时需要去掉的重复声明（逐源文件，必须恰好匹配 1 次）
EDITS = {
    'js/shared/npcAttributes.js': [
        (r"^const sameId = \(a,b\) => String\(a\) === String\(b\);\n", '')],
    'js/data.js': [
        (r"^const isObject = value => value !== null &&\n  typeof value === 'object' && !Array\.isArray\(value\);\n", '')],
    'js/state/model.js': [
        (r"^export \{ text, numberOr \};\n", '')],
    'js/wheel.js': [
        (r"^function numericValue\(value\) \{\n  const number = Number\(value\);\n  return Number\.isFinite\(number\) \? number : 0;\n\}\n", '')],
    'js/replayRecord.js': [
        (r"^const clone = value => JSON\.parse\(JSON\.stringify\(value\)\);\n", '')],
}

# 合并完成后对新文件做的路径修补（必须恰好匹配 1 次）
PATCHES = {
    'js/replay/studio.js': [
        (r"  if \(!document\.querySelector\('link\[data-house-dm-replay\]'\)\) \{\n[\s\S]*?document\.head\.append\(stylesheet\);\n  \}\n", '')],
    'js/library/presets.js': [
        (re.escape("new URL('../presets/npcs/', import.meta.url)"),
         "new URL('../../presets/npcs/', import.meta.url)")],
    'js/ui/theme.js': [
        (r"function ensureSkinCss\(\) \{\n[\s\S]*?\n\}\n\n", ''),
        (r"^ensureSkinCss\(\);\n", '')],
}

# ── 2. CSS 分组（保持原层叠顺序）────────────────────────────────────────
CSS_GROUPS = OrderedDict([
    ('css/base.css', ['base', 'layout', 'dialogs', 'misc']),
    ('css/workbench.css', ['map', 'strip', 'items']),
    ('css/library.css', ['bg', 'npc', 'library', 'relation']),
    ('css/pages.css', ['module', 'replay', 'tour', 'wide']),
    ('css/theme-light.css', ['light-polish']),
    ('css/theme-dark.css', ['dark-polish']),
    ('css/theme-common.css', ['ui-final-fix', 'skins']),
])
CSS_VER = 'reorg-1'


def die(msg):
    sys.exit('✘ ' + msg + '\n未写入任何文件。')


def read(rel):
    return (ROOT / rel).read_bytes().decode('utf-8-sig').replace('\r\n', '\n')


# ── 导入语句解析 ─────────────────────────────────────────────────────────
IMPORT_RE = re.compile(
    r"^import\s+(?P<what>[^;'\"]*?)\s+from\s+(?P<q>['\"])(?P<spec>[^'\"\n]+)(?P=q)[ \t]*;?[ \t]*\n?", re.M)
BARE_RE = re.compile(
    r"^import\s+(?P<q>['\"])(?P<spec>[^'\"\n]+)(?P=q)[ \t]*;?[ \t]*\n?", re.M)
EXPF_RE = re.compile(
    r"^export\s+(?P<what>\*(?:\s+as\s+\w+)?|\{[^}]*\})\s*from\s+(?P<q>['\"])(?P<spec>[^'\"\n]+)(?P=q)[ \t]*;?[ \t]*\n?", re.M)
St = namedtuple('St', 'kind what spec start end spec_start spec_end')


def statements(text):
    res = []
    for kind, rx in (('import', IMPORT_RE), ('bare', BARE_RE), ('exportfrom', EXPF_RE)):
        for m in rx.finditer(text):
            res.append(St(kind, (m.groupdict().get('what') or '').strip(), m.group('spec'),
                          m.start(), m.end(), m.start('spec'), m.end('spec')))
    res.sort(key=lambda s: s.start)
    return res


def resolve(src_old, spec):
    base = spec.split('?')[0]
    if not base.startswith('.'):
        return None
    old = posixpath.normpath(posixpath.join(posixpath.dirname(src_old), base))
    if old not in OLD2NEW:
        die(f'{src_old} 引用了未登记的文件：{spec}')
    return OLD2NEW[old]


def rel_spec(new_file, target):
    r = posixpath.relpath(target, posixpath.dirname(new_file))
    return r if r.startswith('.') else './' + r


def apply_edits(src, text):
    for pat, repl in EDITS.get(src, []):
        text, n = re.subn(pat, repl, text, flags=re.M)
        if n != 1:
            die(f'[{src}] 去重规则匹配了 {n} 处（应为 1）：{pat[:50]}…')
    return text


def rewrite_single(src, text, new_path):
    out, last = [], 0
    for st in statements(text):
        tgt = resolve(src, st.spec)
        if tgt is None:
            continue
        out.append(text[last:st.spec_start])
        out.append(rel_spec(new_path, tgt))
        last = st.spec_end
    out.append(text[last:])
    return ''.join(out)


def build_group(new_path, sources):
    named, other, expf, bodies = OrderedDict(), [], [], []
    for src in sources:
        text = apply_edits(src, read(src))
        out, last = [], 0
        for st in statements(text):
            out.append(text[last:st.start])
            last = st.end
            tgt = resolve(src, st.spec)
            if tgt is None:
                die(f'{src} 含外部模块导入：{st.spec}')
            if tgt == new_path:
                continue
            rel = rel_spec(new_path, tgt)
            if st.kind == 'import':
                w = st.what
                if w.startswith('{') and w.endswith('}'):
                    items = [i.strip() for i in w[1:-1].split(',') if i.strip()]
                    lst = named.setdefault(rel, [])
                    for i in items:
                        if i not in lst:
                            lst.append(i)
                else:
                    line = f"import {' '.join(w.split())} from '{rel}';"
                    if line not in other:
                        other.append(line)
            elif st.kind == 'bare':
                line = f"import '{rel}';"
                if line not in other:
                    other.append(line)
            else:
                line = f"export {' '.join(st.what.split())} from '{rel}';"
                if line not in expf:
                    expf.append(line)
        out.append(text[last:])
        bodies.append((src, ''.join(out).strip('\n')))

    head = [f"// 合并自：{', '.join(s.replace('js/', '') for s in sources)}",
            "// 由 reorganize.py 生成：原模块已合并，导入路径已更新。", ""]
    for rel, items in named.items():
        head.append("import { " + ', '.join(items) + f" }} from '{rel}';")
    head += other
    if expf:
        head.append('')
        head += expf
    parts = ['\n'.join(head).rstrip('\n'), '']
    for src, body in bodies:
        parts.append(f"// ═══════ 源自 {src} ═══════")
        parts.append(body)
        parts.append('')
    return '\n'.join(parts).rstrip('\n') + '\n'


# ── 导出表检查 ───────────────────────────────────────────────────────────
DECL_RE = re.compile(r"^export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)", re.M)
BRACE_RE = re.compile(r"^export\s*\{([^}]*)\}\s*(?:from\s*['\"]([^'\"]+)['\"])?", re.M)
STAR_RE = re.compile(r"^export\s+\*\s+from\s*['\"]([^'\"]+)['\"]", re.M)


def export_names(files, path, cache, stack=()):
    if path in cache:
        return cache[path]
    if path in stack:
        return set()
    t = files[path]
    s = set(DECL_RE.findall(t))
    for m in BRACE_RE.finditer(t):
        for item in m.group(1).split(','):
            item = item.strip()
            if item:
                s.add(item.split(' as ')[-1].strip())
    for m in STAR_RE.finditer(t):
        tgt = posixpath.normpath(posixpath.join(posixpath.dirname(path), m.group(1)))
        if tgt in files:
            s |= export_names(files, tgt, cache, stack + (path,))
    cache[path] = s
    return s


def check_imports(files):
    cache, errors = {}, []
    for path, t in files.items():
        for st in statements(t):
            if not st.spec.startswith('.'):
                continue
            tgt = posixpath.normpath(posixpath.join(posixpath.dirname(path), st.spec))
            if tgt not in files:
                errors.append(f'{path}: 找不到 {st.spec}')
                continue
            w = st.what
            if st.kind in ('import', 'exportfrom') and w.startswith('{'):
                have = export_names(files, tgt, cache)
                for item in w.strip('{} \n').split(','):
                    name = item.strip().split(' as ')[0].strip()
                    if name and name not in have:
                        errors.append(f'{path}: 从 {tgt} 导入的「{name}」不存在')
    return errors


def node_check(files):
    node = shutil.which('node')
    if not node:
        die('未检测到 Node.js。合并 JS 需要用它做语法检查，请先安装 Node.js 后重试。')
    bad = []
    with tempfile.TemporaryDirectory() as d:
        for path, t in files.items():
            p = Path(d) / (path.replace('/', '__') + '.mjs')
            p.write_text(t, encoding='utf-8')
            r = subprocess.run([node, '--check', str(p)], capture_output=True, text=True)
            if r.returncode:
                bad.append(f'── {path} ──\n{r.stderr.strip()}')
    if bad:
        die('语法检查失败：\n' + '\n\n'.join(bad))


# ── 主流程 ───────────────────────────────────────────────────────────────
def main():
    js_dir, css_dir = ROOT / 'js', ROOT / 'css'
    if not js_dir.is_dir() or not css_dir.is_dir() or not (ROOT / 'index.html').exists():
        die('请把脚本放在项目根目录（含 index.html、js、css）')

    # 覆盖检查
    known_js = set(OLD2NEW)
    found_js = {p.relative_to(ROOT).as_posix() for p in js_dir.rglob('*.js')}
    unknown = sorted(found_js - known_js)
    if unknown:
        die('发现未登记的 JS 文件：' + '、'.join(unknown))
    missing = sorted(o for o in known_js if o not in ALIASES and o not in found_js)
    if missing:
        die('缺少预期的 JS 文件：' + '、'.join(missing))

    css_known = {n for ns in CSS_GROUPS.values() for n in ns}
    found_css = {p.stem for p in css_dir.glob('*.css')}
    if found_css - css_known:
        die('发现未登记的 CSS 文件：' + '、'.join(sorted(found_css - css_known)))
    if css_known - found_css:
        die('缺少预期的 CSS 文件：' + '、'.join(sorted(css_known - found_css)))

    # JS
    files = OrderedDict()
    for new, olds in JS_GROUPS.items():
        if len(olds) == 1:
            src = olds[0]
            files[new] = rewrite_single(src, apply_edits(src, read(src)), new)
        else:
            files[new] = build_group(new, olds)

    for new, patches in PATCHES.items():
        t = files[new]
        for pat, repl in patches:
            t, n = re.subn(pat, repl, t, flags=re.M)
            if n != 1:
                die(f'[{new}] 路径修补匹配了 {n} 处（应为 1）：{pat[:50]}…')
        files[new] = t

    errors = check_imports(files)
    if errors:
        die('导入检查失败：\n  ' + '\n  '.join(errors))
    node_check(files)

    # CSS
    css_out = OrderedDict()
    for new, names in CSS_GROUPS.items():
        parts = [f"/* {new.split('/')[-1]} — 合并自：{', '.join(n + '.css' for n in names)} */"]
        for n in names:
            parts.append(f"\n/* ═══════ 源自 {n}.css ═══════ */\n" + read(f'css/{n}.css').strip('\n'))
        css_out[new] = '\n'.join(parts) + '\n'

    # index.html
    html = read('index.html')
    html, n = re.subn(r'^[ \t]*<link rel="stylesheet" href="css/[^"]+"[^>]*>\n', '', html, flags=re.M)
    if n < 15:
        die(f'index.html 中只找到 {n} 个 css 链接，与预期不符')
    links = ''.join(f'  <link rel="stylesheet" href="{p}?v={CSS_VER}">\n' for p in css_out)
    marker = '<!-- HOUSE_DM_UI_COMPLETE_FIX_V1 -->\n'
    if marker in html:
        html = html.replace(marker, marker + links, 1)
    elif '</head>' in html:
        html = html.replace('</head>', links + '</head>', 1)
    else:
        die('index.html 缺少 </head>')
    html, n = re.subn(r'js/app\.js\?v=[\w-]+', f'js/app.js?v={CSS_VER}', html)
    if n != 1:
        die('index.html 中未找到 app.js 脚本标签')

    # 其余非 js/css 文件原样带过
    extras = {}
    for d, exts in ((js_dir, {'.js'}), (css_dir, {'.css'})):
        for p in d.rglob('*'):
            if p.is_file() and p.suffix not in exts:
                extras[p.relative_to(ROOT).as_posix()] = p.read_bytes()

    # 备份并写入
    stamp = time.strftime('%Y%m%d-%H%M%S')
    backup = ROOT.parent / f'{ROOT.name}-reorg-backups' / stamp
    backup.mkdir(parents=True)
    shutil.copytree(js_dir, backup / 'js')
    shutil.copytree(css_dir, backup / 'css')
    shutil.copy2(ROOT / 'index.html', backup / 'index.html')

    try:
        shutil.rmtree(js_dir)
        shutil.rmtree(css_dir)
        for rel, t in list(files.items()) + list(css_out.items()) + list(extras.items()):
            p = ROOT / rel
            p.parent.mkdir(parents=True, exist_ok=True)
            if isinstance(t, bytes):
                p.write_bytes(t)
            else:
                p.write_text(t, encoding='utf-8', newline='\n')
        (ROOT / 'index.html').write_text(html, encoding='utf-8', newline='\n')
    except Exception as exc:
        shutil.rmtree(ROOT / 'js', ignore_errors=True)
        shutil.rmtree(ROOT / 'css', ignore_errors=True)
        shutil.copytree(backup / 'js', ROOT / 'js')
        shutil.copytree(backup / 'css', ROOT / 'css')
        shutil.copy2(backup / 'index.html', ROOT / 'index.html')
        sys.exit(f'✘ 写入失败，已从备份还原：{exc}')

    print('完成。备份在：', backup)
    print('\n新文件行数：')
    for rel, t in list(files.items()) + list(css_out.items()):
        n = t.count('\n')
        print(f'  {n:5d}  {rel}' + ('   ← 超过 1100 行' if n > 1100 else ''))


main()