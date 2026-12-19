// HOUSE_DM_BACKUP_MODE_V1
// js/ui/backup.js — 导出备份规则
//   download  ：每次下载一个新的 json 文件（默认，原有行为）
//   overwrite ：覆盖用户指定的文件（File System Access API，仅 Chromium）
// 规则与文件句柄只保存在本机（localStorage / IndexedDB），不写入模组存档。
import { D } from '../base/data.js';
import { esc } from '../base/utils.js';
import {
toast, moduleFileBase, exportDownload, setExportHandler
} from '../core.js';

const MODE_KEY = 'house_dm_backup_mode';
const DB_NAME = 'house_dm_backup';
const STORE = 'handles';
const HANDLE_KEY = 'main';

const byId = id => document.getElementById(id);
const supported = () =>
typeof window.showSaveFilePicker === 'function' && window.isSecureContext;

let busy = false;

// ── 本机设置 ──────────────────────────────────────────────

export function getBackupMode() {
try {
  return localStorage.getItem(MODE_KEY) === 'overwrite'
    ? 'overwrite' : 'download';
} catch (error) {
  return 'download';
}
}

function setMode(mode) {
try { localStorage.setItem(MODE_KEY, mode); }
catch (error) { console.warn('[backup] 无法保存备份规则：', error); }
}

// ── IndexedDB：保存文件句柄 ───────────────────────────────

function openDb() {
return new Promise((resolve, reject) => {
  const request = indexedDB.open(DB_NAME, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE);
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
}

async function withStore(mode, action) {
const db = await openDb();
try {
  return await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
} finally {
  db.close();
}
}

async function loadHandle() {
try {
  return (await withStore('readonly', s => s.get(HANDLE_KEY))) || null;
} catch (error) {
  console.warn('[backup] 读取文件句柄失败：', error);
  return null;
}
}

const saveHandle = handle =>
withStore('readwrite', s => s.put(handle, HANDLE_KEY));

const clearHandle = () =>
withStore('readwrite', s => s.delete(HANDLE_KEY));

// ── 选择文件与写入 ────────────────────────────────────────

async function pickHandle() {
try {
  const handle = await window.showSaveFilePicker({
    id: 'house-dm-backup',
    suggestedName: `${moduleFileBase()}.json`,
    types: [{
      description: 'JSON 备份',
      accept: { 'application/json': ['.json'] }
    }]
  });
  await saveHandle(handle);
  return handle;
} catch (error) {
  if (error?.name === 'AbortError') return null;   // 用户取消
  throw error;
}
}

async function ensurePermission(handle) {
const options = { mode: 'readwrite' };
if (typeof handle.queryPermission !== 'function') return true;
if (await handle.queryPermission(options) === 'granted') return true;
return await handle.requestPermission(options) === 'granted';
}

async function writeTo(handle) {
const json = JSON.stringify(D, null, 2);
const writable = await handle.createWritable();
try {
  await writable.write(new Blob([json], { type: 'application/json' }));
  await writable.close();   // 关闭时才原子替换原文件
} catch (error) {
  try { await writable.abort(); } catch (ignore) { /* 忽略 */ }
  throw error;
}
}

// ── 导出入口（替换 core.exportData 的行为） ───────────────

async function exportBackup() {
if (getBackupMode() !== 'overwrite') return exportDownload();

if (!supported()) {
  toast('当前浏览器不支持覆盖文件，已改为下载新文件');
  return exportDownload();
}
if (busy) return false;
busy = true;

try {
  let handle = await loadHandle();

  if (handle) {
    if (!await ensurePermission(handle)) {
      toast('未获得写入权限，本次没有备份');
      return false;
    }
  } else {
    handle = await pickHandle();
    if (!handle) return false;
  }

  await writeTo(handle);
  toast(`✅ 已覆盖备份：${handle.name}`);
  refreshDialog();
  return true;
} catch (error) {
  console.error('[backup] 覆盖备份失败：', error);
  if (error?.name === 'NotFoundError') {
    await clearHandle().catch(() => {});
    toast('指定的文件已不存在，已清除设置；请重新导出并选择文件');
    refreshDialog();
    return false;
  }
  toast('覆盖失败，已改为下载新文件，避免丢失备份');
  return exportDownload();
} finally {
  busy = false;
}
}

// ── 设置弹窗 ──────────────────────────────────────────────

function dialog() {
let dlg = byId('backupDlg');
if (dlg) return dlg;

dlg = document.createElement('dialog');
dlg.id = 'backupDlg';
dlg.style.cssText = 'width:480px;max-width:94vw';
dlg.innerHTML = `
  <div class="tabs">
    <b style="color:var(--accent);font-size:15px">💾 导出备份规则</b>
    <div class="spacer"></div>
    <button type="button" data-bk-act="close">✕ 关闭</button>
  </div>
  <label class="chkrow">
    <input type="radio" name="bkMode" value="download">
    <span>每次下载一个新的 json 文件（默认）</span>
  </label>
  <label class="chkrow">
    <input type="radio" name="bkMode" value="overwrite" id="bkOverwrite">
    <span>覆盖指定文件</span>
  </label>
  <div id="bkFileBox" style="margin:8px 0 4px 24px;display:flex;flex-direction:column;gap:8px">
    <div>当前文件：<b id="bkName"></b></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" data-bk-act="pick">选择／更换文件</button>
      <button type="button" data-bk-act="clear">清除</button>
      <button type="button" class="primary" data-bk-act="now">立即备份</button>
    </div>
  </div>
  <p id="bkHint" class="hint" style="margin:10px 0 0;line-height:1.7"></p>`;
document.body.append(dlg);

dlg.addEventListener('click', async event => {
  const button = event.target.closest?.('[data-bk-act]');
  if (!button) return;
  const act = button.dataset.bkAct;

  if (act === 'close') return dlg.close();
  if (act === 'now') return exportBackup();
  if (act === 'clear') {
    await clearHandle().catch(() => {});
    toast('已清除覆盖文件设置');
    return refreshDialog();
  }
  if (act === 'pick') {
    try {
      const handle = await pickHandle();
      if (handle) toast(`已选择：${handle.name}`);
    } catch (error) {
      console.error('[backup] 选择文件失败：', error);
      toast('选择文件失败，请查看控制台');
    }
    refreshDialog();
  }
});

dlg.addEventListener('change', event => {
  if (!event.target.matches?.('input[name="bkMode"]')) return;
  setMode(event.target.value);
  refreshDialog();
});

return dlg;
}

async function refreshDialog() {
updateButtonTitle();
const dlg = byId('backupDlg');
if (!dlg) return;

const mode = getBackupMode();
const ok = supported();
const handle = ok ? await loadHandle() : null;

dlg.querySelectorAll('input[name="bkMode"]').forEach(input => {
  input.checked = input.value === mode;
});
byId('bkOverwrite').disabled = !ok;
byId('bkFileBox').style.display = mode === 'overwrite' && ok ? '' : 'none';
byId('bkName').innerHTML = handle
  ? esc(handle.name) : '<span class="hint">尚未选择（下次导出时会让你选）</span>';

byId('bkHint').textContent = ok
  ? '覆盖模式：选定文件后，每次点「导出备份」都直接写入该文件。' +
    '浏览器重启后首次写入需要再点一次「允许」。设置只保存在本机，不会随模组分享。'
  : '当前浏览器不支持覆盖指定文件（需要 Chrome / Edge，且通过 HTTPS 或 localhost 访问），' +
    '只能使用下载新文件。';
}

export function openBackupSettings() {
const dlg = dialog();
refreshDialog();
if (!dlg.open) dlg.showModal();
}

// ── 顶栏按钮 ──────────────────────────────────────────────

async function updateButtonTitle() {
const exportButton =
  document.querySelector('header button[onclick*="exportData"]');
if (!exportButton) return;

if (getBackupMode() === 'overwrite' && supported()) {
  const handle = await loadHandle();
  exportButton.title = handle
    ? `覆盖备份文件：${handle.name}` : '覆盖备份（首次导出时选择文件）';
} else {
  exportButton.title = '下载新的 json 备份文件';
}
}

function mount() {
const exportButton =
  document.querySelector('header button[onclick*="exportData"]');
if (!exportButton || byId('backupCfgBtn')) return;

const button = document.createElement('button');
button.id = 'backupCfgBtn';
button.type = 'button';
button.textContent = '⚙';
button.title = '导出备份规则';
button.style.padding = '5px 8px';
button.addEventListener('click', openBackupSettings);
exportButton.after(button);
updateButtonTitle();
}

setExportHandler(exportBackup);

if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', mount, { once: true });
} else {
mount();
}

Object.assign(window, { openBackupSettings, exportBackup });
