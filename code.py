#!/usr/bin/env python3
# HOUSE_DM_HB_NPC_IMAGE_V1 — 手册（页面 / 导出 / Word / 旧弹窗）显示 NPC 图片
# 在项目根目录运行：python patch_hb_npc_image.py
import sys
from pathlib import Path

MARK = 'HOUSE_DM_HB_NPC_IMAGE_V1'

def find_root():
    for base in [Path.cwd(), *Path.cwd().iterdir()]:
        if base.is_dir() and (base / 'js' / 'handbook' / 'page.js').exists():
            return base
    sys.exit('未找到含 js/handbook/page.js 的目录，请在项目根目录运行')

PAGE_HELPER = r'''// HOUSE_DM_HB_NPC_IMAGE_V1
const HB_IMG_RE = /^data:image\/(?:png|jpe?g|webp|gif);base64,/i;
function npcImageHtml(n) {
  const src = text(n.image);
  if (!HB_IMG_RE.test(src)) return '';
  return '<div class="hbp-npcimg"><img src="' + esc(src) + '" alt="' + esc(n.name || 'NPC') + '"></div>';
}

function chNpcs(ctx) {'''

PAGE_CSS = r'''/* HOUSE_DM_HB_NPC_IMAGE_V1 */
.hbp-npcimg{margin:2mm 0 3mm;text-align:center;break-inside:avoid-page;page-break-inside:avoid}
.hbp-npcimg img{display:inline-block;max-width:100%;max-height:70mm;border:.5pt solid #bbb;border-radius:1mm}
.hbp-edit .hbp-f{min-height:1.4em;border-radius:2px;cursor:text;transition:background .15s}'''

WORD_HELPER = r'''// HOUSE_DM_HB_NPC_IMAGE_V1 — Word 不支持 WebP，统一转 PNG
async function dataUrlToPng(src) {
  const img = new Image();
  await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; img.src = src; });
  const w = img.naturalWidth || 1, h = img.naturalHeight || 1;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0);
  const blob = await new Promise(ok => canvas.toBlob(ok, 'image/png'));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h };
}

async function wordFile() {'''

WORD_USE = r'''  // HOUSE_DM_HB_NPC_IMAGE_V1
  const npcImgs = [...box.querySelectorAll('.hbp-npcimg img')];
  for (let i = 0; i < npcImgs.length; i++) {
    try {
      const png = await dataUrlToPng(npcImgs[i].getAttribute('src'));
      const name = 'npc' + (i + 1) + '.png';
      parts.push({ name, bytes: png.bytes });
      const w = Math.min(png.w, 300);
      npcImgs[i].setAttribute('src', name);
      npcImgs[i].setAttribute('width', w);
      npcImgs[i].setAttribute('height', Math.round(w * png.h / png.w));
    } catch (error) {
      failed++;
      console.warn('[word] NPC 图片转换失败：', error);
      npcImgs[i].remove();
    }
  }

  if (failed) toast('有 ' + failed + ' 张图转换失败，详见控制台');'''

DLG_IMG = r'''      ${/^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(text(npc.image)) /* HOUSE_DM_HB_NPC_IMAGE_V1 */
      ? `<div style="text-align:center;margin:3mm 0"><img src="${esc(npc.image)}" alt="" style="max-width:100%;max-height:60mm"></div>` : ''}
      <div class="lb">外观与描述（可念给玩家）</div>${textBox(npc.desc, 2)}'''

EDITS = {
    'js/handbook/page.js': [
        ('function chNpcs(ctx) {', PAGE_HELPER),
        ("'</div>' + npcAttrLine(n) +", "'</div>' + npcAttrLine(n) + npcImageHtml(n) +"),
        ('.hbp-edit .hbp-f{min-height:1.4em;border-radius:2px;cursor:text;transition:background .15s}', PAGE_CSS),
        ('async function wordFile() {', WORD_HELPER),
        ("  if (failed) toast('有 ' + failed + ' 张图转换失败，详见控制台');", WORD_USE),
    ],
    'js/handbook/dialog.js': [
        ('      <div class="lb">外观与描述（可念给玩家）</div>${textBox(npc.desc, 2)}', DLG_IMG),
    ],
}

def main():
    root = find_root()
    plans = []
    for rel, edits in EDITS.items():
        path = root / rel
        raw = path.read_bytes().decode('utf-8')
        eol = '\r\n' if '\r\n' in raw else '\n'
        src = raw.replace('\r\n', '\n')
        if MARK in src:
            print(f'跳过（已修复）：{rel}')
            continue
        for anchor, _ in edits:
            n = src.count(anchor)
            if n != 1:
                sys.exit(f'锚点数量异常（{n}）：{rel}\n  {anchor[:70]}\n未写入任何文件')
        for anchor, repl in edits:
            src = src.replace(anchor, repl, 1)
        plans.append((path, src.replace('\n', eol), rel))
    for path, text, rel in plans:
        path.write_bytes(text.encode('utf-8'))
    print('改动文件：' + (', '.join(r for _, _, r in plans) or '无'))

if __name__ == '__main__':
    main()