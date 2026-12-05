// CC0 實錄擬音。沒有振盪器、合成風聲或過關提示音。
export function createRecordedAudio({ Context, storage, sources, onChange = () => {}, now = () => performance.now() } = {}) {
  let enabled = true, active = true, initiated = false, failed = false;
  try { enabled = storage?.getItem('yi-qian-sample-sound') !== 'off'; } catch {}
  let context, master, ready;
  let generation = 0;
  const buffers = new Map(), voices = new Set();
  const status = () => ({ enabled, active, initiated, failed, state: context?.state || 'idle', loaded: buffers.size });
  const notify = () => onChange(status());
  async function bytes(url) {
    if (url.startsWith('data:')) {
      const binary = atob(url.slice(url.indexOf(',') + 1));
      return Uint8Array.from(binary, c => c.charCodeAt(0)).buffer;
    }
    const response = await fetch(url);
    if (!response.ok) throw new Error('音效未能載入');
    return response.arrayBuffer();
  }
  const recordings = Promise.all(Object.entries(sources).map(async ([name, url]) => [name, await bytes(url)])).catch(() => { failed = true; notify(); return null; });
  function stop() {
    generation++;
    for (const voice of voices) { try { voice.stop(); voice.disconnect(); } catch {} }
    voices.clear();
  }
  async function activate() {
    initiated = true;
    if (!enabled || !active) { notify(); return; }
    try {
      if (!context) {
        if (!Context) throw new Error('音訊功能無法使用');
        context = new Context();
        master = context.createGain(); master.gain.value = 0.8; master.connect(context.destination);
        ready = recordings.then(async entries => {
          if (!entries) throw new Error('音效未能載入');
          await Promise.all(entries.map(async ([name, raw]) => buffers.set(name, await context.decodeAudioData(raw.slice(0)))));
        });
        // 預先接住解碼失敗，避免未處理的 Promise 影響操作。
        ready.catch(() => {});
      }
      const resumed = context.resume();
      await Promise.all([resumed, ready]); failed = false;
    } catch { failed = true; stop(); }
    notify();
  }
  function cue(name, delay, volume, rate = 1, maximumDuration = Infinity) {
    const token = generation, requested = now();
    if (!enabled || !active || !ready) return;
    ready.then(() => {
      if (token !== generation || !enabled || !active || !buffers.has(name)) return;
      const elapsed = (now() - requested) / 1000;
      const offset = Math.max(0, elapsed - delay) * rate;
      const buffer = buffers.get(name);
      if (offset >= buffer.duration) return;
      const duration = Math.min((buffer.duration - offset) / rate, maximumDuration - Math.max(0, elapsed - delay));
      if (duration <= 0) return;
      const voice = context.createBufferSource(), gain = context.createGain();
      voice.buffer = buffer; voice.playbackRate.value = rate; gain.gain.value = volume;
      voice.connect(gain); gain.connect(master); voices.add(voice);
      voice.onended = () => { voices.delete(voice); voice.disconnect(); gain.disconnect(); };
      const startsAt = context.currentTime + Math.max(0, delay - elapsed);
      if (Number.isFinite(maximumDuration)) {
        gain.gain.setValueAtTime(volume, startsAt);
        gain.gain.setValueAtTime(volume, startsAt + Math.max(0, duration - 0.025));
        gain.gain.linearRampToValueAtTime(0, startsAt + duration);
      }
      voice.start(startsAt, offset, duration * rate);
    }).catch(() => { failed = true; stop(); notify(); });
  }
  return {
    status, activate,
    stopEffects: stop,
    setEnabled(value) {
      enabled = Boolean(value);
      try { storage?.setItem('yi-qian-sample-sound', enabled ? 'on' : 'off'); } catch {}
      if (enabled) return activate();
      stop(); try { context?.suspend()?.catch(() => {}); } catch {} notify(); return Promise.resolve();
    },
    setActive(value) {
      active = Boolean(value);
      if (active && initiated && enabled) void activate();
      else if (!active) { stop(); try { context?.suspend()?.catch(() => {}); } catch {} notify(); }
    },
    play(name, duration = 1000, reduced = false) {
      if (!enabled || !active || !initiated || failed) return;
      if (name === 'shake') cue('shake', reduced ? 0 : 0.04, 0.66, 0.98 + Math.random() * 0.04, reduced ? duration / 1000 : Infinity);
      if (name === 'throw') {
        const seconds = duration / 1000;
        cue('dropA', reduced ? 0 : seconds * 0.62, 0.74, 0.98 + Math.random() * 0.03, reduced ? seconds : Infinity);
        if (!reduced) cue('dropB', seconds * 0.70, 0.52, 0.98 + Math.random() * 0.04);
      }
    },
  };
}
