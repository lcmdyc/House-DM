#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
HOUSE_DM_NPC_IMAGE_V1 — NPC 图片上传
修改：js/base/data.js（migrate 校验 npc.image）、js/library/npc.js（上传/展示）、
      js/ui/icons.js（若存在，补一个图标映射）。
在项目根目录运行；先校验后写入；可重复运行；保留换行风格。
"""
import sys
from pathlib import Path

MARK = "HOUSE_DM_NPC_IMAGE_V1"

NPC_FUNCS = r'''// HOUSE_DM_NPC_IMAGE_V1
// NPC 图片：上传后缩小到最长边 480px，转 WebP 的 data URL 存入 npc.image。
const NPC_IMAGE_RE = /^data:image\/(?:png|jpe?g|webp|gif);base64,/i;
const NPC_IMAGE_MAX_CHARS = 900000;

function npcImageCompress(file) {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const longest = Math.max(img.naturalWidth, img.naturalHeight) || 1;
        const scale = Math.min(1, 480 / longest);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/webp', 0.85));
      } catch (error) {
        reject(error);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('图片无法读取'));
    };
    img.src = url;
  });
}

function renderNpcImageHtml(npc, edit) {
  const image = NPC_IMAGE_RE.test(String(npc.image || '')) ? npc.image : '';
  if (!image && !edit) return '';

  const picture = image
    ? `<img src="${esc(image)}" alt="${esc(npc.name || 'NPC')}"
        style="display:block;max-width:100%;max-height:360px;margin:0 auto;border-radius:8px;border:1px solid var(--line)">`
    : '<p class="hint">暂无图片</p>';

  const buttons = edit ? `
    <div class="u-row" style="flex-wrap:wrap;margin-top:8px">
      <button type="button" class="u-btn-sm"
        data-npc-image-action="pick" data-npc-id="${esc(npc.id)}">
        ${image ? '更换图片' : '上传图片'}
      </button>
      ${image ? `<button type="button" class="u-btn-sm"
        data-npc-image-action="remove" data-npc-id="${esc(npc.id)}">移除</button>` : ''}
      <input type="file" accept="image/*" hidden
        data-npc-image-file data-npc-id="${esc(npc.id)}">
    </div>` : '';

  return `<div class="detail-section normal" data-npc-image-box>
    <div class="detail-section-head"><span>🖼 NPC 图片</span></div>
    ${picture}${buttons}
  </div>`;
}

export async function npcImageSet(id, file) {
  const npc = getNpc(id);
  if (!npc || !file) return false;
  if (!String(file.type).startsWith('image/')) {
    toast('请选择图片文件');
    return false;
  }
  if (file.size > 15 * 1024 * 1024) {
    toast('图片不能超过 15 MB');
    return false;
  }
  try {
    const url = await npcImageCompress(file);
    if (!NPC_IMAGE_RE.test(url) || url.length > NPC_IMAGE_MAX_CHARS) {
      toast('图片处理后仍然过大，请换一张较小的图');
      return false;
    }
    npc.image = url;
    save();
    renderNpcDetail();
    toast('NPC 图片已更新');
    return true;
  } catch (error) {
    console.error('NPC 图片读取失败：', error);
    toast('图片读取失败，存档未修改');
    return false;
  }
}

export function npcImageRemove(id) {
  const npc = getNpc(id);
  if (!npc || !npc.image) return false;
  npc.image = '';
  save();
  renderNpcDetail();
  return true;
}

document.addEventListener('click', event => {
  const button = event.target.closest?.('[data-npc-image-action]');
  if (!button) return;
  event.preventDefault();
  if (!uiState.edit) return;
  if (button.dataset.npcImageAction === 'pick') {
    button.closest('[data-npc-image-box]')
      ?.querySelector('input[type="file"]')?.click();
  } else if (button.dataset.npcImageAction === 'remove') {
    npcImageRemove(button.dataset.npcId);
  }
});

document.addEventListener('change', event => {
  const input = event.target;
  if (!input.matches?.('[data-npc-image-file]')) return;
  const file = input.files?.[0];
  const id = input.dataset.npcId;
  input.value = '';
  if (file && uiState.edit) npcImageSet(id, file);
});

'''


def read(p):
    with open(p, "r", encoding="utf-8", newline="") as f:
        return f.read()


def write(p, t):
    with open(p, "w", encoding="utf-8", newline="") as f:
        f.write(t)


def once(text, old, new, label):
    n = text.count(old)
    if n != 1:
        raise RuntimeError(f"{label}：锚点出现 {n} 次，预期 1 次：{old!r}")
    return text.replace(old, new)


def find_root():
    cwd = Path.cwd()
    for c in [cwd] + sorted(p for p in cwd.iterdir() if p.is_dir()):
        if (c / "js" / "library" / "npc.js").is_file():
            return c
    sys.exit("错误：找不到 js/library/npc.js，请在项目根目录运行。")


def main():
    root = find_root()
    data_p = root / "js" / "base" / "data.js"
    npc_p = root / "js" / "library" / "npc.js"
    icon_p = root / "js" / "ui" / "icons.js"
    changes = {}
    try:
        # data.js：migrate 校验
        t = read(data_p)
        if MARK not in t:
            eol = "\r\n" if "\r\n" in t else "\n"
            anchor = "npc.desc = text(npc.desc).trim() ? text(npc.desc) : text(npc.identity);"
            add = (anchor + eol +
                   "    // HOUSE_DM_NPC_IMAGE_V1" + eol +
                   "    npc.image = typeof npc.image === 'string' &&" + eol +
                   "      /^data:image\\/(?:png|jpe?g|webp|gif);base64,/i.test(npc.image)" + eol +
                   "      ? npc.image : '';")
            changes[data_p] = once(t, anchor, add, "data.js")

        # npc.js
        t = read(npc_p)
        if MARK not in t:
            eol = "\r\n" if "\r\n" in t else "\n"
            t = once(t, "col3Html: renderDialoguesHtml(npc, edit),",
                     "col3Html: renderNpcImageHtml(npc, edit) + renderDialoguesHtml(npc, edit),",
                     "npc.js 详情")
            t = once(t, "export function npcEdit(id, field, input) {",
                     NPC_FUNCS.replace("\n", eol) + "export function npcEdit(id, field, input) {",
                     "npc.js 函数")
            changes[npc_p] = t

        # icons.js（可选）
        if icon_p.is_file():
            t = read(icon_p)
            if "'🖼'" not in t:
                eol = "\r\n" if "\r\n" in t else "\n"
                old = "'🔔': 'notification-3-line'"
                changes[icon_p] = once(t, old, old + "," + eol + "  '🖼': 'image-line'", "icons.js")
    except RuntimeError as e:
        print("校验失败，未写入任何文件：\n  -", e)
        sys.exit(1)

    if not changes:
        print("无需改动（已应用过）。")
        return
    for p, t in changes.items():
        write(p, t)
    print("已改动：")
    for p in changes:
        print("  -", p.relative_to(root))


if __name__ == "__main__":
    main()