import { availableSystem } from './systems.js?v=multi-1';

// 載入與驗證完成前不提交狀態；舊請求完成也不能覆蓋新選擇。
export function createCatalogSession(load, validate) {
  let generation = 0;
  let controller;
  const cache = new Map();
  return {
    async open(systemId) {
      availableSystem(systemId);
      const token = ++generation;
      controller?.abort();
      controller = new AbortController();
      const signal = controller.signal;
      try {
        const catalog = cache.has(systemId) ? cache.get(systemId) : await load(systemId, signal);
        if (token !== generation || signal.aborted) return null;
        const lots = validate(catalog, systemId);
        cache.set(systemId, catalog);
        return {systemId,catalog,lots};
      } catch (error) {
        if (token !== generation || signal.aborted) return null;
        throw error;
      }
    },
    cancel() { generation++; controller?.abort(); },
  };
}
