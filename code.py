#!/usr/bin/env python3
"""导出/打印用的手册 HTML 增加左侧目录导航侧栏（js/handbook/page.js）。
- 目录项与手册页一致：封面、章、板块、场景/小节
- 支持筛选、点击平滑跳转、滚动高亮、☰ 按钮收起/展开
- 打印时自动隐藏侧栏
用法：在项目根目录运行  python add_export_nav.py
可重复运行；锚点对不上就报错，不写文件。
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if not (ROOT / "js").is_dir():
    ROOT = Path.cwd()
p = ROOT / "js/handbook/page.js"
if not p.exists():
    sys.exit("找不到 js/handbook/page.js")

raw = p.read_text(encoding="utf-8", newline="")
crlf = "\r\n" in raw
t = raw.replace("\r\n", "\n")

if "hbxNav" in t:
    print("page.js 已处理，跳过")
    sys.exit(0)

NEW = r"""// HOUSE_DM_EXPORT_NAV_V1
// 导出 HTML 的目录侧栏：样式与脚本都内嵌，导出文件可离线使用。
function exportNavCss() {
  const width = paper === 'a4' ? 210 : 176;
  return '@media screen{' +
    'body.hbx{background:#e6e6e3;font-family:"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif}' +
    '#hbxNav{position:fixed;left:0;top:0;bottom:0;width:250px;display:flex;flex-direction:column;' +
    'background:#f7f7f5;border-right:1px solid #d0d0cc;color:#333;z-index:10;font-size:13px}' +
    '#hbxHead{flex:none;padding:12px;border-bottom:1px solid #d9d9d5;display:flex;flex-direction:column;gap:8px}' +
    '#hbxHead b{font-size:14px}' +
    '#hbxQ{width:100%;padding:5px 8px;border:1px solid #c8c8c4;border-radius:5px;font:inherit;background:#fff;color:#222}' +
    '#hbxList{flex:1;min-height:0;overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:2px}' +
    '#hbxList button{display:block;width:100%;text-align:left;border:none;border-left:2px solid transparent;' +
    'background:transparent;color:#555;font:inherit;font-size:12px;line-height:1.45;padding:5px 8px;' +
    'border-radius:4px;cursor:pointer;white-space:normal;overflow-wrap:anywhere}' +
    '#hbxList button:hover{background:#ebebe7;color:#111}' +
    '#hbxList button.lv0{font-weight:700;color:#222;margin-top:6px}' +
    '#hbxList button.lv1{padding-left:18px}' +
    '#hbxList button.lv2{padding-left:30px;font-size:11.5px}' +
    '#hbxList button.on{border-left-color:#b8651b;background:#f1e6d8;color:#8a4a10}' +
    '#hbxList button[hidden]{display:none}' +
    '#hbxToggle{position:fixed;left:258px;top:10px;z-index:11;border:1px solid #c8c8c4;background:#fff;' +
    'color:#333;border-radius:5px;padding:4px 9px;cursor:pointer;font-size:12px}' +
    '#hbxMain{margin-left:250px;padding:24px 16px}' +
    'body.hbx .hbp-paper{width:' + width + 'mm!important;max-width:100%;padding:16mm 16mm 18mm 22mm!important;' +
    'margin:0 auto!important;box-shadow:0 4px 24px rgba(0,0,0,.25)!important}' +
    'body.hbx.nonav #hbxNav{display:none}' +
    'body.hbx.nonav #hbxMain{margin-left:0}' +
    'body.hbx.nonav #hbxToggle{left:10px}' +
    '}' +
    '@media print{#hbxNav,#hbxToggle{display:none!important}#hbxMain{margin:0;padding:0}}';
}

const EXPORT_NAV_JS = [
  '(function(){',
  'var doc=document.querySelector(".hbp-paper"),list=document.getElementById("hbxList"),',
  'q=document.getElementById("hbxQ"),items=[];',
  'if(!doc||!list)return;',
  'var cover=doc.querySelector(".hbp-cover");',
  'if(cover)items.push({el:cover,lv:0,label:"封面"});',
  'doc.querySelectorAll(".hbp-part,.hbp-board-t,.hbp-h3").forEach(function(el){',
  ' var lv=el.classList.contains("hbp-part")?0:el.classList.contains("hbp-board-t")?1:el.closest(".hbp-board")?2:1;',
  ' var c=el.cloneNode(true),no=c.querySelector(".hbp-no"),n=no?no.textContent.trim():"";',
  ' if(no)no.remove();',
  ' var l=c.textContent.replace(/\\s+/g," ").trim()||"（未命名）";',
  ' items.push({el:el,lv:lv,label:n?n+" "+l:l});',
  '});',
  'items.forEach(function(it){',
  ' var b=document.createElement("button");b.type="button";b.className="lv"+it.lv;',
  ' b.textContent=it.label;b.title=it.label;',
  ' b.onclick=function(){it.el.scrollIntoView({behavior:"smooth",block:"start"});};',
  ' list.appendChild(b);it.btn=b;',
  '});',
  'q.oninput=function(){var s=q.value.trim().toLowerCase();',
  ' items.forEach(function(it){it.btn.hidden=!!s&&it.label.toLowerCase().indexOf(s)<0;});};',
  'var tick=false;',
  'function sync(){tick=false;var cur=0;',
  ' if(window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-4&&window.scrollY>0)cur=items.length-1;',
  ' else items.forEach(function(it,i){if(it.el.getBoundingClientRect().top<=60)cur=i;});',
  ' items.forEach(function(it,i){it.btn.classList.toggle("on",i===cur);});',
  ' var on=items[cur]&&items[cur].btn;',
  ' if(on&&!on.hidden){var t=on.offsetTop,bt=t+on.offsetHeight;',
  '  if(t<list.scrollTop)list.scrollTop=t-8;else if(bt>list.scrollTop+list.clientHeight)list.scrollTop=bt-list.clientHeight+8;}',
  '}',
  'window.addEventListener("scroll",function(){if(!tick){tick=true;requestAnimationFrame(sync);}},{passive:true});',
  'document.getElementById("hbxToggle").onclick=function(){document.body.classList.toggle("nonav");};',
  'sync();',
  '})();'
].join('\n');

function standaloneHtml() {
  const dm = byId('hbpDM')?.checked !== false;
  const { html } = buildDoc(false, dm);
  const title = text(D.title || '手册');
  return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>' +
    esc(title) + ' · DM 模组文件</title>' + themeLinks() + '<style>' + DOC_CSS + THEME_CSS +
    themeVarCss() + exportCss() + exportNavCss() + '</style></head><body class="hbx">' +
    '<nav id="hbxNav" aria-label="目录导航"><div id="hbxHead"><b>📑 目录</b>' +
    '<input type="text" id="hbxQ" placeholder="筛选标题…" aria-label="筛选目录"></div>' +
    '<div id="hbxList"></div></nav>' +
    '<button type="button" id="hbxToggle" title="显示／隐藏目录">☰ 目录</button>' +
    '<div id="hbxMain"><div data-hbp-theme="' + resolvedTheme() + '" class="hbp-paper hbp-' + paper + '">' +
    html + '</div></div><script>' + EXPORT_NAV_JS + '</' + 'script></body></html>';
}
"""

# 去掉 raw 字符串带来的统一缩进（NEW 里每行前有两个空格的是模板缩进）
NEW = "\n".join(line[2:] if line.startswith("  ") else line for line in NEW.split("\n"))

pattern = re.compile(r"function standaloneHtml\(\) \{.*?\n\}\n", re.S)
m = list(pattern.finditer(t))
if len(m) != 1:
    sys.exit(f"[失败] 找不到唯一的 standaloneHtml()（匹配 {len(m)} 处），未写入任何文件")

t = pattern.sub(lambda _: NEW.rstrip("\n") + "\n", t, count=1)
p.write_text(t.replace("\n", "\r\n") if crlf else t, encoding="utf-8", newline="")
print("已修改：js/handbook/page.js（导出 HTML 增加目录导航侧栏）")