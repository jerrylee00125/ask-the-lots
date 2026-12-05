export const PHASE = Object.freeze({
  CONTEMPLATE: 'contemplate', SHAKING: 'shaking',
  CONFIRM: 'confirm', THROWING: 'throwing', CONFIRMED: 'confirmed',
  REDRAW: 'redraw', UNFOLDING: 'unfolding', READING: 'reading',
});

export const TIMING = Object.freeze({ shake: 3000, throw: 1600, unfold: 900 });

export function createState() {
  return { phase: PHASE.CONTEMPLATE, lotId: null, count: 0,
    result: null, faces: null, pendingLotId: null, pendingFaces: null };
}

export function beginShake(state, lotId) {
  if (![PHASE.CONTEMPLATE, PHASE.REDRAW].includes(state.phase)) return state;
  if (!Number.isInteger(lotId) || lotId < 1 || lotId > 60) throw new RangeError('籤號超出範圍');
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
  if (value < 10) return digits[value];
  return (value >= 20 ? digits[Math.floor(value / 10)] : '') + '十' + (value % 10 ? digits[value % 10] : '');
}

export function validateCatalog(catalog, { concise = false } = {}) {
  const lots = catalog?.lots;
  if (![1,2].includes(catalog?.schemaVersion) || !Array.isArray(lots) || lots.length !== 60) {
    throw new Error('六十首籤詩尚未完整載入');
  }
  const branches = ['甲子','甲寅','甲辰','甲午','甲申','甲戌','乙丑','乙卯','乙巳','乙未','乙酉','乙亥',
    '丙子','丙寅','丙辰','丙午','丙申','丙戌','丁丑','丁卯','丁巳','丁未','丁酉','丁亥',
    '戊子','戊寅','戊辰','戊午','戊申','戊戌','己丑','己卯','己巳','己未','己酉','己亥',
    '庚子','庚寅','庚辰','庚午','庚申','庚戌','辛丑','辛卯','辛巳','辛未','辛酉','辛亥',
    '壬子','壬寅','壬辰','壬午','壬申','壬戌','癸丑','癸卯','癸巳','癸未','癸酉','癸亥'];
  const ids = new Set();
  const scenarioIds = ['work','love','study','wealth','family','relationships'];
  const scenarioLabels = ['工作','感情','學業','求財','家庭','人際'];
  for (const lot of lots) {
    if (!Number.isInteger(lot.id) || lot.id < 1 || lot.id > 60 || ids.has(lot.id)) throw new Error('籤號有缺漏或重複');
    ids.add(lot.id);
    if (lot.stemBranch !== branches[lot.id - 1]) throw new Error(`第 ${lot.id} 籤干支不符`);
    if (!Array.isArray(lot.poem) || lot.poem.length !== 4 || lot.poem.some(p => !/^\p{Script=Han}{7}$/u.test(p))) {
      throw new Error(`第 ${lot.id} 籤原文不完整`);
    }
    if (!Array.isArray(lot.translation) || lot.translation.length !== 4 || lot.translation.some(t => typeof t !== 'string' || t.trim().length < (concise ? 1 : 10))) {
      throw new Error(`第 ${lot.id} 籤逐句白話不完整`);
    }
    if (!Array.isArray(lot.meaning) || lot.meaning.length < (concise ? 1 : 2) || lot.meaning.some(t => typeof t !== 'string' || t.trim().length < (concise ? 1 : 20))) {
      throw new Error(`第 ${lot.id} 籤寓意不完整`);
    }
    if (catalog.schemaVersion === 2 && (!Array.isArray(lot.scenarios) || lot.scenarios.length !== 6 || lot.scenarios.some((item,i) => item?.id !== scenarioIds[i] || item?.label !== scenarioLabels[i] || typeof item.headline !== 'string' || !item.headline.trim() || typeof item.text !== 'string' || !item.text.trim()))) {
      throw new Error(`第 ${lot.id} 籤情境解讀不完整`);
    }
    const source = new URL(lot.sourceUrl);
    if (source.origin !== 'https://donghaimazu.com' || !source.pathname.startsWith('/post/fortune-sticks/')) throw new Error('資料來源格式不符');
  }
  return [...lots].sort((a, b) => a.id - b.id);
}
