// 長音樂使用媒體元素，和短音效分開播放、暫停與儲存偏好。
export function createBackgroundMusic({ createMedia, Context, source, storage, onChange = () => {}, schedule = setTimeout, unschedule = clearTimeout } = {}) {
  let enabled = true, active = true, initiated = false, failed = false;
  try { enabled = storage?.getItem('yi-qian-sample-music') !== 'off'; } catch {}
  let media, context, gain, pending, pauseTimer, ducked = false, generation = 0;
  const status = () => ({ enabled, active, initiated, failed, state: !media ? 'idle' : media.paused ? 'paused' : 'playing', currentTime:media?.currentTime || 0 });
  const notify = () => onChange(status());
  function fade(value, seconds = 0.35) {
    if (!media) return;
    if (gain) {
      const at = context.currentTime;
      if (gain.gain.cancelAndHoldAtTime) gain.gain.cancelAndHoldAtTime(at);
      else { gain.gain.cancelScheduledValues(at); gain.gain.setValueAtTime(gain.gain.value, at); }
      gain.gain.linearRampToValueAtTime(value, at + seconds);
    } else media.volume = value;
  }
  function volume() {
    if (!enabled || !active) return 0;
    // 保留原曲首尾；在原有淡出之外加短漸變，原生 loop 負責接續。
    const edge = !media || !Number.isFinite(media.duration) ? 1
      : Math.min(1, media.currentTime / 0.7, Math.max(0, media.duration - media.currentTime) / 0.7);
    return (ducked ? 0.11 : 0.30) * edge;
  }
  function clearPause() { if (pauseTimer !== undefined) { unschedule(pauseTimer); pauseTimer = undefined; } }
  function suspend() {
    media?.pause();
    try { context?.suspend()?.catch(() => {}); } catch {}
    notify();
  }
  function ensureMedia() {
    if (media) return;
    media = createMedia();
    media.loop = true; media.preload = 'metadata'; media.volume = 0;
    media.src = source;
    media.addEventListener('error', () => { failed = true; generation++; clearPause(); fade(0, 0); suspend(); });
    media.addEventListener('timeupdate', () => { if (enabled && active) fade(volume(), 0.2); });
    if (Context) {
      try {
        context = new Context();
        const input = context.createMediaElementSource(media);
        gain = context.createGain(); gain.gain.value = 0;
        input.connect(gain); gain.connect(context.destination);
        media.volume = 1;
      } catch {
        try { context?.close()?.catch(() => {}); } catch {}
        context = undefined; gain = undefined;
      }
    }
  }
  function activate() {
    initiated = true;
    if (!enabled || !active) { notify(); return Promise.resolve(); }
    clearPause();
    if (pending) return pending;
    const token = ++generation;
    try {
      ensureMedia();
      // play 與 resume 都在使用者操作當下呼叫，避免自動播放限制。
      const resume = context?.resume();
      const playing = media.paused ? media.play() : Promise.resolve();
      fade(volume(), 0.8);
      const attempt = Promise.all([resume, playing]).then(() => {
        if (token === generation && enabled && active) { failed = false; fade(volume()); }
      }).catch(() => {
        if (token === generation) { failed = true; fade(0, 0); suspend(); }
      }).finally(() => { if (pending === attempt) pending = undefined; notify(); });
      pending = attempt;
      return attempt;
    } catch { failed = true; notify(); return Promise.resolve(); }
  }
  return {
    status, activate,
    setEnabled(value) {
      enabled = Boolean(value); generation++; clearPause();
      // 舊 play() 的完成或失敗不可改寫這次的開關狀態。
      pending = undefined;
      try { storage?.setItem('yi-qian-sample-music', enabled ? 'on' : 'off'); } catch {}
      if (enabled) return activate();
      fade(0, 0.25);
      pauseTimer = schedule(() => { pauseTimer = undefined; if (!enabled) suspend(); }, 280);
      notify(); return Promise.resolve();
    },
    setActive(value) {
      active = Boolean(value); generation++; clearPause(); pending = undefined;
      if (active && enabled && initiated) void activate();
      else if (!active) { fade(0, 0); suspend(); }
    },
    setDucked(value) {
      if (ducked === Boolean(value)) return;
      ducked = Boolean(value); fade(volume(), ducked ? 0.18 : 0.65);
    },
  };
}
