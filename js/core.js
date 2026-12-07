import { DEFAULT_SYSTEM_ID, availableSystem, systemDefinition, validSourceUrl } from './systems.js?v=three-1';

export const PHASE = Object.freeze({
  CONTEMPLATE: 'contemplate', SHAKING: 'shaking',
  CONFIRM: 'confirm', THROWING: 'throwing', CONFIRMED: 'confirmed',
  REDRAW: 'redraw', UNFOLDING: 'unfolding', READING: 'reading',
});

export const TIMING = Object.freeze({ shake: 3000, throw: 1600, unfold: 900 });

export function createState(systemId = DEFAULT_SYSTEM_ID) {
  availableSystem(systemId);
  return { systemId, phase: PHASE.CONTEMPLATE, lotId: null, count: 0,
    result: null, faces: null, pendingLotId: null, pendingFaces: null };
}

export function beginShake(state, lotId) {
  if (![PHASE.CONTEMPLATE, PHASE.REDRAW].includes(state.phase)) return state;
  const definition = availableSystem(state.systemId);
  if (!Number.isInteger(lotId) || !definition.lotIds.includes(lotId)) throw new RangeError('籤號超出範圍');
  return { ...state, phase: PHASE.SHAKING, lotId: null, pendingLotId: lotId,
    count: 0, result: null, faces: null };
}

export function finishShake(state) {
  return state.phase === PHASE.SHAKING
    ? { ...state, phase: PHASE.CONFIRM, lotId: state.pendingLotId, pendingLotId: null } : state;
}

// 0 為平面朝上，1 為凸面朝上。兩片各自獨立取樣。
export function resultFromFaces(faces) {
  if (!Array.isArray(faces) || faces.length !== 2 || faces.some(f => f !== 0 && f !== 1)) {
    throw new TypeError('筊杯結果必須包含兩片的朝向');
  }
  return faces[0] !== faces[1] ? 'holy' : faces[0] === 0 ? 'smile' : 'yin';
}

export function beginThrow(state, faces) {
  if (state.phase !== PHASE.CONFIRM) return state;
  resultFromFaces(faces);
  return { ...state, phase: PHASE.THROWING, pendingFaces: [...faces], result: null };
}

export function finishThrow(state) {
  if (state.phase !== PHASE.THROWING) return state;
  const faces = state.pendingFaces;
  const result = resultFromFaces(faces);
  const count = result === 'holy' ? state.count + 1 : 0;
  const phase = result === 'yin' ? PHASE.REDRAW : count >= 3 ? PHASE.CONFIRMED : PHASE.CONFIRM;
  return { ...state, result, faces: [...faces], pendingFaces: null, count, phase,
    lotId: result === 'yin' ? null : state.lotId };
}

export function readLot(state) {
  return state.phase === PHASE.CONFIRMED ? { ...state, phase: PHASE.UNFOLDING } : state;
}

export function finishReading(state) {
  return state.phase === PHASE.UNFOLDING ? { ...state, phase: PHASE.READING } : state;
}

export function randomInt(max, nextUint32 = () => crypto.getRandomValues(new Uint32Array(1))[0]) {
  if (!Number.isSafeInteger(max) || max < 1 || max > 2 ** 32) throw new RangeError('取樣範圍不合法');
  const limit = Math.floor(2 ** 32 / max) * max;
  let value;
  do { value = nextUint32(); } while (value >= limit);
  return value % max;
}

// 每一輪重設都會使舊回呼失效，包含已排入事件佇列的回呼。
export function createTimeline(schedule = setTimeout, unschedule = clearTimeout) {
  let generation = 0;
  const timers = new Set();
  const cleanups = new Set();
  return {
    cancel() {
      generation++;
      for (const timer of timers) unschedule(timer);
      timers.clear();
      for (const cleanup of cleanups) { try { cleanup(); } catch {} }
      cleanups.clear();
    },
    track(cleanup) { cleanups.add(cleanup); },
    after(callback, delay) {
      const token = generation;
      const timer = schedule(() => {
        timers.delete(timer);
        if (token !== generation) return;
        callback();
      }, delay);
      timers.add(timer);
    },
  };
}

export function chineseNumber(value) {
  const digits = '〇一二三四五六七八九';
  if (!Number.isInteger(value) || value < 0 || value > 999) throw new RangeError('籤號無法顯示');
  if (value < 10) return digits[value];
  if (value >= 100) return digits[Math.floor(value / 100)] + '百' + (value % 100 ? (value % 100 < 10 ? '〇' : value % 100 < 20 ? '一' : '') + chineseNumber(value % 100) : '');
  return (value >= 20 ? digits[Math.floor(value / 10)] : '') + '十' + (value % 10 ? digits[value % 10] : '');
}

export function isRitualBusy(state) {
  return [PHASE.SHAKING, PHASE.THROWING, PHASE.UNFOLDING].includes(state.phase);
}

export function needsSwitchConfirmation(state) {
  return ![PHASE.CONTEMPLATE, PHASE.READING].includes(state.phase);
}

export function validateCatalog(catalog, { concise = false, systemId = catalog?.systemId || DEFAULT_SYSTEM_ID } = {}) {
  // 資料可在製作期間先驗證；求籤與載入仍由 availableSystem 檢查開放狀態。
  const definition = systemDefinition(systemId);
  const lots = catalog?.lots;
  if (![1,2,3].includes(catalog?.schemaVersion) || !Array.isArray(lots) || lots.length !== definition.lotIds.length) {
    throw new Error(`${definition.name}尚未完整載入`);
  }
  if ((definition.id !== DEFAULT_SYSTEM_ID || catalog.schemaVersion === 3) && (catalog.schemaVersion !== 3 || catalog.systemId !== definition.id || catalog.editionId !== definition.editionId)) throw new Error('籤詩系統或底本版本不符');
  if (catalog.systemId && catalog.systemId !== definition.id) throw new Error('籤詩系統不符');
  const ids = new Set();
  const scenarioIds = ['work','love','study','wealth','family','relationships'];
  const scenarioLabels = ['工作','感情','學業','求財','家庭','人際'];
  for (const lot of lots) {
    if (!Number.isInteger(lot.id) || !definition.lotIds.includes(lot.id) || ids.has(lot.id)) throw new Error('籤號有缺漏或重複');
    ids.add(lot.id);
    if (definition.branches && lot.stemBranch !== definition.branches[lot.id - 1]) throw new Error(`第 ${lot.id} 籤干支不符`);
    if (!definition.branches && lot.stemBranch) throw new Error('這套籤詩未設定干支欄位');
    if (definition.stemPairs && lot.stemPair !== definition.stemPairs[lot.id - 1]) throw new Error(`第 ${lot.id} 籤雙天干碼不符`);
    if (!definition.stemPairs && lot.stemPair) throw new Error('這套籤詩未設定雙天干欄位');
    if (definition.detailedReading && (typeof lot.title !== 'string' || !lot.title.trim())) throw new Error(`第 ${lot.id} 籤籤題不完整`);
    if (definition.detailedReading && (typeof lot.headline !== 'string' || !lot.headline.trim() || !Array.isArray(lot.wordNotes) || !lot.wordNotes.length || lot.wordNotes.some(item => typeof item?.term !== 'string' || !item.term.trim() || typeof item?.text !== 'string' || !item.text.trim()))) throw new Error(`第 ${lot.id} 籤摘要或字詞說明不完整`);
    if (!Array.isArray(lot.poem) || lot.poem.length !== definition.lineCount || lot.poem.some(p => typeof p !== 'string' || !p.trim() || (definition.lineLength && !/^\p{Script=Han}{7}$/u.test(p)))) {
      throw new Error(`第 ${lot.id} 籤原文不完整`);
    }
    if (!Array.isArray(lot.translation) || lot.translation.length !== 4 || lot.translation.some(t => typeof t !== 'string' || t.trim().length < (concise ? 1 : 10))) {
      throw new Error(`第 ${lot.id} 籤逐句白話不完整`);
    }
    if (!Array.isArray(lot.meaning) || lot.meaning.length < (concise ? 1 : 2) || lot.meaning.some(t => typeof t !== 'string' || t.trim().length < (concise ? 1 : 20))) {
      throw new Error(`第 ${lot.id} 籤寓意不完整`);
    }
    if (catalog.schemaVersion >= 2 && (!Array.isArray(lot.scenarios) || lot.scenarios.length !== 6 || lot.scenarios.some((item,i) => item?.id !== scenarioIds[i] || item?.label !== scenarioLabels[i] || typeof item.headline !== 'string' || !item.headline.trim() || typeof item.text !== 'string' || !item.text.trim()))) {
      throw new Error(`第 ${lot.id} 籤情境解讀不完整`);
    }
    if (!validSourceUrl(lot.sourceUrl, definition, lot.id)) throw new Error('資料來源格式不符');
  }
  return [...lots].sort((a, b) => a.id - b.id);
}
