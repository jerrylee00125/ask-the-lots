export async function loadCatalogSource(systemId, signal) {
  const element = document.getElementById('catalogSources');
  const sources = element ? JSON.parse(element.textContent) : null;
  const url = sources?.[systemId] ? new URL(sources[systemId], document.baseURI) : new URL(systemId === 'jiazi-60' ? '../data/lots.json' : '../data/guanyin-longcheng.json', import.meta.url);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort',abort,{once:true});
  const timeout = setTimeout(abort,15000);
  try {
    const response = await fetch(url, {signal:controller.signal, cache:'no-cache'});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort',abort);
  }
}
