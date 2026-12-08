// HOUSE_DM_UNIFIED_FONTS_V1
// js/ui/fonts.js — 统一字体栈与 ZeoSeven 网络字体加载器（UI 与手册共用）
// 字体来源：https://fonts.zeoseven.com/

export const ZS_CDN = id => `https://fontsapi.zeoseven.com/${id}/main/result.css`;

// 精选 ZeoSeven 字体库目录（兼顾中文排版美学与现代 UI 清晰度）
export const ZS_CATALOG = {
  neoXiHei:  { id: 309, family: '"LXGW Neo XiHei"' },               // 霞鹜新晰黑：现代清晰无衬线
  wenKai:    { id: 292, family: '"LXGW WenKai"' },                  // 霞鹜文楷：温润手写楷体（古风/典籍）
  mincho:    { id: 256, family: '"Huiwen-mincho"' },                // 汇文明朝体：复古铅字印刷衬线（哥特/欧美/调查）
  geist:     { id: 469, family: '"Geist"' },                        // Geist：精密几何科技无衬线
  geistMono: { id: 470, family: '"Geist Mono"' },                   // Geist Mono：科技等宽
  mapleMono: { id: 442, family: '"Maple Mono NF CN", "Maple Mono"' } // Maple Mono：打字机/终端中文等宽
};

const SYS_SANS  = '-apple-system, BlinkMacSystemFont, "HarmonyOS Sans SC", "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
const SYS_SERIF = '"Source Han Serif SC", "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif';
const SYS_KAI   = '"STKaiti", "Kaiti SC", "KaiTi", "楷体", ' + SYS_SERIF;
const SYS_WEST  = 'Georgia, "Palatino Linotype", "Book Antiqua", ' + SYS_SERIF;
const SYS_MONO  = '"JetBrains Mono", "Cascadia Mono", "Courier New", "Noto Sans Mono CJK SC", monospace';

// 6 组跨端统一排版人格（UI 与手册共享同一套视觉基因）
export const TYPE_PROFILES = {
  archive: {
    ids: [309],
    ui:   `${ZS_CATALOG.neoXiHei.family}, ${SYS_SANS}`,
    body: `${SYS_SERIF}`,
    head: `${ZS_CATALOG.neoXiHei.family}, ${SYS_SANS}`,
    mono: SYS_MONO
  },
  modern: {
    ids: [309],
    ui:   `${ZS_CATALOG.neoXiHei.family}, ${SYS_SANS}`,
    body: `${ZS_CATALOG.neoXiHei.family}, ${SYS_SANS}`,
    head: `${ZS_CATALOG.neoXiHei.family}, ${SYS_SANS}`,
    mono: SYS_MONO
  },
  tech: {
    ids: [469, 470],
    ui:   `${ZS_CATALOG.geist.family}, ${SYS_SANS}`,
    body: `${ZS_CATALOG.geist.family}, ${SYS_SANS}`,
    head: `${ZS_CATALOG.geist.family}, ${SYS_SANS}`,
    mono: `${ZS_CATALOG.geistMono.family}, ${SYS_MONO}`
  },
  ancient: {
    ids: [292],
    ui:   `${ZS_CATALOG.wenKai.family}, ${SYS_SERIF}`,
    body: `${ZS_CATALOG.wenKai.family}, ${SYS_SERIF}`,
    head: `${ZS_CATALOG.wenKai.family}, ${SYS_KAI}`,
    mono: SYS_MONO
  },
  editorial: {
    ids: [256],
    ui:   `${ZS_CATALOG.mincho.family}, ${SYS_WEST}`,
    body: `${ZS_CATALOG.mincho.family}, ${SYS_WEST}`,
    head: `"Playfair Display", Didot, ${ZS_CATALOG.mincho.family}, ${SYS_WEST}`,
    mono: SYS_MONO
  },
  typewriter: {
    ids: [442],
    ui:   `${ZS_CATALOG.mapleMono.family}, ${SYS_MONO}`,
    body: `${ZS_CATALOG.mapleMono.family}, ${SYS_MONO}`,
    head: `${ZS_CATALOG.mapleMono.family}, ${SYS_MONO}`,
    mono: `${ZS_CATALOG.mapleMono.family}, ${SYS_MONO}`
  }
};

const loadedIds = new Set();

export function ensureProfileFonts(profileKey) {
  const profile = TYPE_PROFILES[profileKey];
  if (!profile || typeof document === 'undefined') return;
  for (const id of profile.ids) {
    if (loadedIds.has(id)) continue;
    const href = ZS_CDN(id);
    if ([...document.querySelectorAll('link[rel="stylesheet"]')].some(l => l.href === href)) {
      loadedIds.add(id);
      continue;
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.dataset.zsFont = String(id);
    document.head.append(link);
    loadedIds.add(id);
  }
}

export function profileFontLinksHtml(profileKey) {
  const profile = TYPE_PROFILES[profileKey];
  if (!profile) return '';
  return profile.ids
    .map(id => `<link rel="stylesheet" href="${ZS_CDN(id)}">`)
    .join('');
}
