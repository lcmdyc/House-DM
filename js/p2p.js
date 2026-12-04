// js/p2p.js — PeerJS 多人协作、数据验证与安全同步
import {
  D, migrate, saveData, hasLocalReadFailure
} from './data.js';
import { toast, copyText } from './core.js';

const byId = id => document.getElementById(id);
const targetHostId =
  new URLSearchParams(location.search).get('peer')?.trim() || null;
const isHost = !targetHostId;

const connections = new Set();
const configuredConnections = new WeakSet();
const connectionTimers = new Map();

let peer = null;
let myPeerId = null;
let starting = false;
let receiving = false;
// 加入者必须成功应用本次连接的首次房主数据后才可发送。
let initialSyncReady = isHost;
let boundButton = null;
let notificationTimer = null;
let reconnectTimer = null;
let connectionError = '';

const CONNECT_TIMEOUT = 20000;
const SYNC_TYPES = new Set(['FULL_SYNC', 'DIFF_SYNC']);

function hostConnection() {
  return [...connections].find(connection =>
    connection.peer === targetHostId && connection.open
  );
}

function openConnections() {
  return [...connections].filter(connection => connection.open);
}

function clearConnectionTimer(connection) {
  const timer = connectionTimers.get(connection);
  if (timer != null) clearTimeout(timer);
  connectionTimers.delete(connection);
}

function updateP2PBtn() {
  const button = byId('p2pBtn');
  if (!button) return;

  const count = openConnections().length;
  button.style.color = '';

  if (count) {
    button.textContent = isHost
      ? `🟢 联机中 (${count + 1}人)`
      : '🟢 已连接房主';
    button.style.color = 'var(--open)';
  } else if (starting || connectionTimers.size) {
    button.textContent = '🔄 连接中...';
    button.style.color = 'var(--accent)';
  } else if (connectionError) {
    button.textContent = '🔗 联机重试';
    button.title = connectionError;
    button.style.color = 'var(--danger)';
    return;
  } else if (myPeerId) {
    button.textContent = isHost
      ? '📋 复制邀请链接'
      : '🔗 重新连接房主';
    button.style.color = 'var(--accent)';
  } else {
    button.textContent = '🔗 启动多人协作';
  }

  button.title = count
    ? '协作会同步完整 DM 存档；同时编辑可能相互覆盖'
    : '仅邀请共同主持的 DM，不要把链接发给玩家';
}

function bindButton() {
  const button = byId('p2pBtn');
  if (!button || button === boundButton) return;

  if (boundButton) {
    boundButton.removeEventListener('click', handleP2PAction);
  }

  // 只移除调用本联机入口的已知旧内联绑定。
  const inline = button.getAttribute('onclick') || '';
  if (/^\s*(?:window\.)?handleP2PAction\(\)\s*;?\s*$/.test(inline)) {
    button.removeAttribute('onclick');
  }

  button.addEventListener('click', handleP2PAction);
  boundButton = button;
  updateP2PBtn();
}

function reportError(message, error = null) {
  connectionError = message;
  if (error) console.error('[p2p]', message, error);
  else console.warn('[p2p]', message);
  updateP2PBtn();
  toast(message);
}

function notifySync() {
  // 同步频繁时合并提示，不让每次输入都刷新 toast。
  if (notificationTimer != null) return;
  notificationTimer = setTimeout(() => {
    notificationTimer = null;
    toast('⚡ 已接收协作同步');
  }, 500);
}

// ── 数据检查与发送 ────────────────────────────────────────

function validatedData(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      !Array.isArray(value.rooms) || !Array.isArray(value.players)) {
    throw new TypeError('同步数据不是有效存档，缺少 rooms / players 数组');
  }

  // 与本地 JSON 存档采用同一数据边界。
  // migrate 会修改输入，先复制，避免持有网络消息中的原始对象。
  const serialized = JSON.stringify(value);
  if (!serialized) throw new TypeError('同步数据无法序列化');
  return migrate(JSON.parse(serialized));
}

function sendMessage(connection, type, data) {
  if (!connection?.open) return false;
  try {
    connection.send({ type, data });
    return true;
  } catch (error) {
    console.error('[p2p] 发送失败：', connection.peer, error);
    toast('协作数据发送失败，本地存档不受影响');
    return false;
  }
}

export function broadcastP2P(data) {
  // saveData() 会调用本函数；接收同步时不可把刚收到的数据发回来源。
  if (receiving || (!isHost && !initialSyncReady)) return false;

  let sent = false;
  openConnections().forEach(connection => {
    if (!isHost && connection.peer !== targetHostId) return;
    sent = sendMessage(connection, 'DIFF_SYNC', data) || sent;
  });
  return sent;
}

function receiveMessage(connection, message) {
  if (!connection.open || !connections.has(connection)) return;
  if (!isHost && connection.peer !== targetHostId) return;
  if (!message || typeof message !== 'object' ||
      !SYNC_TYPES.has(message.type)) return;

  if (hasLocalReadFailure()) {
    toast('原本地存档读取失败，已阻止联机覆盖；请先保留原存档并显式导入备份');
    return;
  }

  let next;
  try {
    next = validatedData(message.data);
  } catch (error) {
    console.error('[p2p] 已拒绝无效同步数据：', error);
    toast('收到无效协作数据，已拒绝替换当前存档');
    return;
  }

  receiving = true;
  try {
    // saveData 先写入 localStorage，再替换 D 的字段。
    // 写入失败时不会先清空当前 D。
    saveData(next);
    if (!isHost) initialSyncReady = true;

    // 局部状态与待保存定时器由各模块在此事件中清理。
    window.dispatchEvent(new CustomEvent('trpg-data-loaded', {
      detail: {
        source: 'p2p',
        peerId: connection.peer,
        messageType: message.type
      }
    }));
  } catch (error) {
    console.error('[p2p] 协作存档保存失败：', error);
    toast('协作数据保存失败，未完成同步；请检查存储空间并导出备份');
    return;
  } finally {
    receiving = false;
  }

  connectionError = '';
  updateP2PBtn();
  notifySync();

  if (isHost) {
    // 接收期间的广播已被禁止；此处只向其他成员转发。
    openConnections().forEach(other => {
      if (other !== connection) sendMessage(other, 'DIFF_SYNC', D);
    });
  }
}

// ── 连接建立与清理 ────────────────────────────────────────

function removeConnection(connection, notify = false) {
  const wasOpen = connections.delete(connection);
  if (!isHost && connection.peer === targetHostId &&
      !hostConnection()) {
    initialSyncReady = false;
  }
  clearConnectionTimer(connection);
  updateP2PBtn();

  if (wasOpen && notify) {
    toast(isHost
      ? `有成员退出，当前 ${openConnections().length + 1} 人`
      : '已与房主断开，点击联机按钮可重试');
  }
}

function closeConnection(connection) {
  removeConnection(connection);
  try {
    connection.close();
  } catch (error) {
    console.warn('[p2p] 关闭连接失败：', error);
  }
}

function setupConnection(connection) {
  if (!connection || configuredConnections.has(connection)) return;
  configuredConnections.add(connection);

  // 加入者只接收房主连接，不形成任意成员之间的网状广播。
  if (!isHost && connection.peer !== targetHostId) {
    closeConnection(connection);
    return;
  }

  function onOpen() {
    clearConnectionTimer(connection);

    // 同一远端只保留一条已打开连接，避免重复同步。
    const duplicate = openConnections().find(other =>
      other !== connection && other.peer === connection.peer
    );
    if (duplicate) {
      closeConnection(connection);
      return;
    }

    if (!isHost) initialSyncReady = false;
    connections.add(connection);
    connectionError = '';
    updateP2PBtn();

    if (isHost) {
      const sent = sendMessage(connection, 'FULL_SYNC', D);
      if (sent) {
        toast(`🎉 新成员加入，当前 ${openConnections().length + 1} 人`);
      }
    } else {
      toast('🟢 已连接房主，等待载入房主存档');
    }
  }

  connection.on('open', onOpen);
  connection.on('data', message => receiveMessage(connection, message));
  connection.on('close', () => removeConnection(connection, true));
  connection.on('error', error => {
    closeConnection(connection);
    reportError('联机连接异常，点击按钮可重试', error);
  });

  if (connection.open) {
    onOpen();
  } else {
    connectionTimers.set(connection, setTimeout(() => {
      closeConnection(connection);
      reportError('连接超时，请检查房主是否在线后重试');
    }, CONNECT_TIMEOUT));
    updateP2PBtn();
  }
}

function connectToHost() {
  if (isHost || !peer || !myPeerId || peer.destroyed ||
      peer.disconnected || hostConnection()) return false;

  const alreadyConnecting = [...connectionTimers.keys()].some(connection =>
    connection.peer === targetHostId
  );
  if (alreadyConnecting) return false;

  try {
    connectionError = '';
    const connection = peer.connect(targetHostId, { reliable: true });
    setupConnection(connection);
    return true;
  } catch (error) {
    reportError('无法连接房主，请稍后重试', error);
    return false;
  }
}

function clearConnections() {
  const all = new Set([
    ...connections,
    ...connectionTimers.keys()
  ]);
  all.forEach(closeConnection);
  connections.clear();
  connectionTimers.clear();
}

// ── Peer 初始化 ───────────────────────────────────────────

export function initP2PSync() {
  bindButton();

  if (starting) return false;
  if (peer && !peer.destroyed) {
    if (peer.disconnected) {
      try {
        starting = true;
        peer.reconnect();
        updateP2PBtn();
        return true;
      } catch (error) {
        starting = false;
        reportError('信令服务重连失败', error);
        return false;
      }
    }
    if (!isHost) connectToHost();
    updateP2PBtn();
    return true;
  }

  if (typeof window.Peer !== 'function') {
    reportError('PeerJS 未加载，联机功能暂不可用');
    return false;
  }

  clearConnections();
  connectionError = '';
  myPeerId = null;
  starting = true;

  let current;
  try {
    current = new window.Peer();
    peer = current;
  } catch (error) {
    starting = false;
    peer = null;
    reportError('联机初始化失败，请检查网络后重试', error);
    return false;
  }

  current.on('open', id => {
    if (peer !== current) return;
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
    starting = false;
    myPeerId = id;
    connectionError = '';
    updateP2PBtn();

    if (isHost) {
      toast('📡 联机就绪，可复制邀请链接给共同主持的 DM');
    } else {
      toast('正在连接房主，房主存档将替换本机当前存档');
      connectToHost();
    }
  });

  current.on('connection', connection => {
    if (peer !== current) {
      closeConnection(connection);
      return;
    }
    setupConnection(connection);
  });

  current.on('disconnected', () => {
    if (peer !== current) return;
    starting = false;

    // 信令断开不等于已有数据通道断开，不强行关闭仍可用的连接。
    connectionError = '信令连接断开，点击按钮可尝试重连';
    updateP2PBtn();
    toast('联机信令已断开；已有协作连接可能仍可使用');
  });

  current.on('close', () => {
    if (peer !== current) return;
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
    starting = false;
    myPeerId = null;
    peer = null;
    clearConnections();
    updateP2PBtn();
  });

  current.on('error', error => {
    if (peer !== current) return;
    starting = false;
    const type = String(error?.type || '未知错误');
    reportError(`联机异常：${type}，点击按钮可重试`, error);

    // PeerJS 错误后对象可能仍存在，但没有可用 ID。
    // 这时销毁旧实例，使下一次操作能够重新初始化。
    if (!myPeerId) {
      peer = null;
      clearConnections();
      try {
        current.destroy();
      } catch (destroyError) {
        console.warn('[p2p] 销毁失败的 Peer 实例：', destroyError);
      }
    }
  });

  updateP2PBtn();
  return true;
}

// ── 邀请链接与手动重试 ────────────────────────────────────

export async function handleP2PAction() {
  bindButton();

  if (starting) {
    toast('联机初始化中，请稍等...');
    return false;
  }

  if (!peer || peer.destroyed || !myPeerId) {
    return initP2PSync();
  }

  if (peer.disconnected) {
    const started = initP2PSync();
    if (started) {
      toast('正在重新连接信令服务...');
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (peer?.disconnected) {
          starting = false;
          reportError('信令重连超时，请检查网络后重试');
        }
      }, CONNECT_TIMEOUT);
    }
    return started;
  }

  if (!isHost && !hostConnection()) {
    if (connectToHost()) toast('正在重新连接房主...');
    else toast('已在尝试连接，请稍等...');
    return false;
  }

  const hostId = isHost ? myPeerId : targetHostId;
  const url = new URL(location.href);
  url.searchParams.set('peer', hostId);
  const link = url.toString();

  const copied = await copyText(link);
  if (copied) {
    toast('📋 邀请链接已复制，仅发送给共同主持的 DM');
    return true;
  }

  prompt('请手动复制邀请链接，仅发送给共同主持的 DM：', link);
  return false;
}

// ── 挂载与生命周期 ────────────────────────────────────────

Object.assign(window, {
  initP2PSync, broadcastP2P, handleP2PAction
});

// 仅负责绑定按钮；Peer 初始化由 app.js 明确调用。
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bindButton, { once: true });
} else {
  bindButton();
}

window.addEventListener('pagehide', event => {
  // BFCache 页面暂存不主动销毁，恢复后检查连接状态。
  if (event.persisted) return;

  clearTimeout(notificationTimer);
  clearTimeout(reconnectTimer);
  notificationTimer = null;
  reconnectTimer = null;
  clearConnections();

  const current = peer;
  peer = null;
  starting = false;
  myPeerId = null;
  try {
    current?.destroy();
  } catch (error) {
    console.warn('[p2p] 页面退出时关闭 Peer 失败：', error);
  }
});

window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  updateP2PBtn();
  if (!isHost && myPeerId && !hostConnection()) connectToHost();
});