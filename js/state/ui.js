// 临时界面状态，不写入模组存档。
import { D } from '../data.js';

export const uiState = {
  sel: null,
  selEntity: null,
  selNpcId: null,
  edit: true,
  bgSel: 0,
  dayView: D.curDay,
  logF: 'all',
  dragType: null,
  dragSourceId: null,
  pan: { x: 0, y: 0 },
  lastMin: null,
  hbMode: 'dm',
  modSec: 'intro',
  modView: 'map'
};
