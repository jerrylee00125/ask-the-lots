import { PHASE, TIMING, createState, beginShake, finishShake, beginThrow,
  finishThrow, readLot, finishReading, randomInt, chineseNumber, validateCatalog,
  createTimeline } from '../../js/core.js?v=full60-1';
import { vesselSvg, blockSvg } from './art.js?v=full60-1';
import { createRecordedAudio } from './audio.js?v=full60-1';
import { createBackgroundMusic } from './music.js?v=full60-1';
import { animateShake, animateThrow, animatePaper, animateStamp } from './motion.js?v=full60-1';

const $ = id => document.getElementById(id);
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const timeline = createTimeline();
let storage;
try { storage = window.localStorage; } catch {}
const audio = createRecordedAudio({ Context: window.AudioContext || window.webkitAudioContext, storage, sources:JSON.parse($('audioSources').textContent), onChange:renderSound });
const music = createBackgroundMusic({ createMedia:() => $('backgroundMusic'), Context:window.AudioContext || window.webkitAudioContext, storage, source:JSON.parse($('musicSource').textContent).src, onChange:renderMusic });
let state = createState();
let catalog = null;
let lots = [];
let loading = false;
let loadFailed = false;
let loadGeneration = 0;
let loader = null;

const phaseText = {
  contemplate: { label:'六十甲子籤', title:'求一支籤', description:'請默念所求事項。', action:'搖籤', step:0 },
  shaking: { label:'求籤', title:'搖籤中', description:'', action:'搖籤中', step:1 },
  confirm: { label:'擲筊確認', title:'請擲筊', description:'連續三聖筊後領籤。', action:'擲筊', step:2 },
  throwing: { label:'擲筊確認', title:'擲筊中', description:'', action:'擲筊中', step:2 },
  redraw: { label:'擲筊結果', title:'陰筊', description:'請重新抽籤。', action:'重新搖籤', step:1 },
  confirmed: { label:'擲筊結果', title:'已得三聖筊', description:'可以領籤了。', action:'領籤', step:2 },
};

function focusAction() { $('primaryButton').focus({ preventScroll:true }); }

function renderSound(status = audio.status()) {
  const button = $('soundButton');
  button.setAttribute('aria-pressed', String(status.enabled));
  button.setAttribute('aria-label', status.enabled ? '音效已開啟，點選靜音' : '音效已關閉，點選開啟');
  button.dataset.state = status.failed ? 'unavailable' : status.state;
  button.title = status.failed ? '瀏覽器暫時無法播放音效，可稍後重新開啟' : status.enabled && !status.initiated ? '開始求籤後播放' : status.enabled ? '關閉音效' : '開啟音效';
  $('soundLabel').textContent = status.enabled ? '音效開' : '音效關';
  button.dataset.loaded = status.loaded;
  if (catalog) updateMusicDuck();
}

function renderMusic(status = music.status()) {
  const button = $('musicButton');
  button.setAttribute('aria-pressed', String(status.enabled));
  button.setAttribute('aria-label', status.enabled ? '背景音樂已開啟，點選關閉' : '背景音樂已關閉，點選開啟');
  button.dataset.state = status.failed ? 'unavailable' : status.state;
  button.title = status.failed ? '音樂暫時無法播放，可關閉後重新開啟' : status.enabled && !status.initiated ? '首次操作後播放音樂' : status.enabled ? '關閉音樂' : '開啟音樂';
  $('musicLabel').textContent = status.enabled ? '音樂開' : '音樂關';
}

function updateMusicDuck() { music.setDucked(audio.status().enabled && [PHASE.SHAKING, PHASE.THROWING].includes(state.phase)); }
function cancelSequence() { timeline.cancel(); audio.stopEffects(); updateMusicDuck(); }

function render(focus = false) {
  const reading = [PHASE.UNFOLDING, PHASE.READING].includes(state.phase);
  $('lotSelect').disabled = !catalog;
  $('viewLotButton').disabled = !catalog;
  updateMusicDuck();
  $('ritualView').hidden = reading;
  $('readingView').hidden = !reading;
  $('resetButton').hidden = state.phase === PHASE.CONTEMPLATE;
  if (reading) {
    if ($('readingView').dataset.lot !== String(state.lotId)) renderReading();
    $('readingView').inert = state.phase === PHASE.UNFOLDING;
    return;
  }
  document.title = '有事問籤｜六十甲子籤';
  const view = { ...phaseText[state.phase] };
  if (state.phase === PHASE.CONFIRM && state.result === 'holy') {
    view.title = '聖筊';
    view.description = `已得${state.count === 2 ? '兩' : '一'}個聖筊，請繼續擲筊。`;
    view.action = '再擲一次';
  } else if (state.phase === PHASE.CONFIRM && state.result === 'smile') {
    view.title = '笑筊';
    view.description = '保留這支籤，重新累計。';
    view.action = '再擲一次';
  }
  $('phaseLabel').textContent = view.label;
  $('ritualTitle').innerHTML = view.title.split('\n').map(escapeHtml).join('<br>');
  $('stageDescription').textContent = view.description;
  $('primaryLabel').textContent = loading ? '籤詩載入中' : loadFailed ? '載入失敗' : view.action;
  $('primaryButton').disabled = !catalog || [PHASE.SHAKING, PHASE.THROWING].includes(state.phase);
  $('loadState').hidden = !loadFailed;
  const lot = state.lotId ? lots[state.lotId - 1] : null;
  $('lotBadge').hidden = !lot;
  $('lotBadge').textContent = lot ? `第${chineseNumber(lot.id)}籤・${lot.stemBranch}` : '';
  const progress = [PHASE.CONFIRM, PHASE.THROWING, PHASE.CONFIRMED].includes(state.phase);
  $('confirmProgress').hidden = !progress;
  $('progressCount').textContent = `${state.count} / 3`;
  $('stampList').setAttribute('aria-valuenow', state.count);
  $('stampList').innerHTML = Array.from({length:3}, (_, i) => `<span class="stamp ${i < state.count ? 'is-filled' : ''}" aria-hidden="true">聖</span>`).join('');
  $('quietNote').textContent = state.phase === PHASE.CONTEMPLATE ? '一次請示一件事。' : state.phase === PHASE.CONFIRMED ? '' : '須連續取得三聖筊。';
  document.querySelectorAll('[data-step]').forEach(item => {
    if (Number(item.dataset.step) === view.step) item.setAttribute('aria-current','step');
    else item.removeAttribute('aria-current');
  });
  renderScene();
  const spokenTitle = view.title.replace('\n','').replace(/[。！？]$/u,'');
  $('announcement').textContent = `${view.label}。${spokenTitle}。${view.description}${progress ? ` 進度${state.count}／3。` : ''}`;
  if (focus && !$('primaryButton').disabled) focusAction();
}

function renderScene() {
  $('templeScene').dataset.stage = state.phase;
  const canVessel = catalog && [PHASE.CONTEMPLATE, PHASE.REDRAW, PHASE.CONFIRM].includes(state.phase);
  const label = [PHASE.CONFIRM, PHASE.THROWING].includes(state.phase) ? '擲筊' : state.phase === PHASE.REDRAW ? '重新搖籤' : '搖籤';
  $('sceneAction').disabled = !canVessel;
  $('sceneAction').setAttribute('aria-label', `場景：${label}`);
  $('vesselWrap').innerHTML = `<button type="button" class="vessel-button" aria-label="${label}" ${canVessel ? '' : 'disabled'}>${vesselSvg(state.phase)}</button>`;
  $('vesselWrap').querySelector('button').addEventListener('click', primaryAction);
  const showBlocks = [PHASE.CONFIRM, PHASE.THROWING, PHASE.CONFIRMED, PHASE.REDRAW].includes(state.phase);
  $('jiaobeiWrap').hidden = !showBlocks;
  if (showBlocks) {
    // 結果僅在動畫結束後呈現；拋擲時維持中性的初始朝向。
    const throwing = state.phase === PHASE.THROWING;
    const faces = state.faces || [1,1];
    $('jiaobeiWrap').innerHTML = `<button type="button" class="jiaobei-button" aria-label="${label}" ${canVessel ? '' : 'disabled'}><span class="jiaobei-pair">${faces.map((face,i)=>`<span class="jiaobei-piece"><span class="piece-shadow"></span><span class="block-flight">${throwing ? `<span class="block-spinner"><span class="block-face block-front">${blockSvg(0,i)}</span><span class="block-face block-back">${blockSvg(1,i)}</span></span>` : blockSvg(face,i)}</span><span class="face-label sr-only">${throwing || !state.faces ? '' : face === 0 ? '平面' : '凸面'}</span></span>`).join('')}</span></button>`;
    $('jiaobeiWrap').querySelector('button').addEventListener('click', primaryAction);
  }
  $('sceneLot').hidden = !state.lotId;
  $('sceneLot').textContent = state.lotId ? `第${chineseNumber(state.lotId)}籤` : '';
  const names = { holy:'聖筊', smile:'笑筊', yin:'陰筊' };
  $('sceneResult').hidden = !state.result || state.phase === PHASE.THROWING;
  $('sceneResult').textContent = names[state.result] || '';
}

function primaryAction() {
  if (!catalog) return;
  if (![PHASE.CONTEMPLATE, PHASE.REDRAW, PHASE.CONFIRM, PHASE.CONFIRMED].includes(state.phase)) return;
  void audio.activate();
  void music.activate();
  cancelSequence();
  const reduced = motion.matches;
  switch (state.phase) {
    case PHASE.CONTEMPLATE:
    case PHASE.REDRAW:
      state = beginShake(state, lots[randomInt(lots.length)].id);
      render();
      {
        const duration = reduced ? 160 : TIMING.shake;
        animateShake($('vesselWrap'), duration, reduced, timeline);
        audio.play('shake', duration, reduced);
        timeline.after(() => { state = finishShake(state); render(true); }, duration);
      }
      break;
    case PHASE.CONFIRM:
      state = beginThrow(state, [randomInt(2), randomInt(2)]);
      render();
      {
        const duration = reduced ? 160 : TIMING.throw;
        animateThrow($('jiaobeiWrap'), state.pendingFaces, duration, reduced, timeline);
        audio.play('throw', duration, reduced);
        timeline.after(() => {
          state = finishThrow(state); render(true);
          if (state.result === 'holy') {
            animateStamp($('stampList').children[state.count - 1], reduced, timeline);
          }
        }, duration);
      }
      break;
    case PHASE.CONFIRMED:
      state = readLot(state); render();
      window.scrollTo({top:0,behavior:'instant'});
      {
        const duration = reduced ? 160 : TIMING.unfold;
        animatePaper($('readingView'), duration, reduced, timeline);
        timeline.after(() => {
          state = finishReading(state); render();
          $('readingTitle').focus({preventScroll:true});
          $('announcement').textContent = `第${chineseNumber(state.lotId)}籤。原文、逐句白話與籤意已全部展開。`;
        }, duration);
      }
      break;
    default: break;
  }
}

function renderScenarios(lot) {
  if (!lot.scenarios?.length) return '';
  return `<section class="scenario-section" aria-labelledby="scenariosTitle">
    <h2 id="scenariosTitle">情境解讀</h2>
    <p class="scenario-note">依原詩編寫的情境延伸。</p>
    <div class="scenario-list">${lot.scenarios.map(item => `<details class="scenario-item" data-scenario="${escapeHtml(item.id)}">
      <summary><span class="scenario-name">${escapeHtml(item.label)}</span><span class="scenario-symbol" aria-hidden="true"></span></summary>
      <div class="scenario-body"><h3>${escapeHtml(item.headline)}</h3><p>${escapeHtml(item.text)}</p></div>
    </details>`).join('')}</div>
  </section>`;
}

function renderReading() {
  const lot = lots[state.lotId - 1];
  const n = chineseNumber(lot.id);
  document.title = `第${n}籤・${lot.stemBranch}｜有事問籤`;
  $('lotSelect').value = String(lot.id);
  $('readingView').dataset.lot = String(lot.id);
  $('readingView').innerHTML = `
    <div class="reading-topline"><span>六十甲子籤</span><span>有事問籤</span></div>
    <article aria-labelledby="readingTitle">
      <div class="fortune-paper">
        <div class="paper-meta"><span class="paper-system">六十甲子籤</span><span class="paper-branch">${escapeHtml(lot.stemBranch)}</span></div>
        <div class="poem-header">
          <h1 class="lot-number" id="readingTitle" tabindex="-1">第${n}籤<small>原文</small></h1>
          <div class="poem-lines" aria-label="籤詩原文">${lot.poem.map((line,i)=>`<p class="poem-line">${escapeHtml(line)}${i % 2 === 0 ? '，' : '。'}</p>`).join('')}</div>
          <span class="paper-seal" aria-hidden="true">籤詩</span>
        </div>
        <p class="poem-headline">${escapeHtml(lot.headline)}</p>
      </div>
      <div class="reading-content">
        <section aria-labelledby="translationTitle"><h2 id="translationTitle">逐句白話</h2>
          <ol class="translation-list">${lot.poem.map((line,i)=>`<li class="translation-item"><span class="line-index" aria-hidden="true">${chineseNumber(i+1)}</span><div><h3 class="original-line">${escapeHtml(line)}</h3><p class="translation-text">${escapeHtml(lot.translation[i])}</p></div></li>`).join('')}</ol>
        </section>
        <section class="meaning-section" aria-labelledby="meaningTitle"><h2 id="meaningTitle">籤意</h2>${lot.meaning.map(t=>`<p>${escapeHtml(t)}</p>`).join('')}</section>
        ${lot.wordNotes?.length ? `<section class="word-notes" aria-labelledby="wordsTitle"><h2 id="wordsTitle">字詞說明</h2><dl>${lot.wordNotes.map(item=>`<dt>${escapeHtml(item.term)}</dt><dd>${escapeHtml(item.text)}</dd>`).join('')}</dl></section>` : ''}
        ${renderScenarios(lot)}
        <div class="source-note">${lot.note ? `<p>底本附註：${escapeHtml(lot.note)}</p>` : ''}<p>原文底本：<a class="source-link" href="${escapeHtml(lot.sourceUrl)}" target="_blank" rel="noopener noreferrer">東海龍門天聖宮・第${n}籤</a></p><p>白話與籤意為本站整理。原文保留底本用字。</p></div>
      </div>
    </article>
    <div class="reading-end"><button class="primary-button" id="anotherLot"><span>回到求籤</span><span class="action-symbol" aria-hidden="true">籤</span></button></div>`;
  $('anotherLot').addEventListener('click', reset);
  $('announcement').textContent = state.phase === PHASE.UNFOLDING
    ? `第${n}籤，${lot.stemBranch}。籤紙展開中。`
    : `第${n}籤，${lot.stemBranch}。原文與解說已展開。`;
}

function reset() {
  cancelSequence();
  state = createState();
  $('readingView').replaceChildren();
  delete $('readingView').dataset.lot;
  $('readingView').inert = false;
  render(true);
  window.scrollTo({top:0,behavior:motion.matches ? 'instant' : 'smooth'});
}

async function loadCatalog() {
  const generation = ++loadGeneration;
  loader?.abort();
  loader = new AbortController();
  loading = true; loadFailed = false; catalog = null; lots = []; render();
  try {
    const response = await fetch(new URL('../data/lots.json', import.meta.url), {signal:loader.signal,cache:'no-cache'});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const validated = validateCatalog(data, {concise:true});
    if (generation !== loadGeneration) return;
    catalog = data; lots = validated; loading = false;
    $('lotSelect').innerHTML = lots.map(lot => `<option value="${lot.id}">第${chineseNumber(lot.id)}籤・${escapeHtml(lot.stemBranch)}｜${escapeHtml(lot.headline)}</option>`).join('');
    render();
  } catch (error) {
    if (generation !== loadGeneration || error.name === 'AbortError') return;
    loading = false; loadFailed = true; render();
    $('announcement').textContent = '籤詩未能載入，請按重新載入。';
    console.error('籤詩資料載入失敗', error);
  }
}

function viewLot(id) {
  if (!catalog || !lots.some(lot => lot.id === id)) return;
  cancelSequence();
  state = { ...createState(), phase:PHASE.READING, lotId:id, count:3 };
  render(); window.scrollTo({top:0,behavior:'instant'}); $('readingTitle').focus({preventScroll:true});
}
$('catalogForm').addEventListener('submit', event => { event.preventDefault(); viewLot(Number($('lotSelect').value)); });
$('primaryButton').addEventListener('click', primaryAction);
$('sceneAction').addEventListener('click', primaryAction);
$('resetButton').addEventListener('click', reset);
$('retryButton').addEventListener('click', loadCatalog);
$('soundButton').addEventListener('click', () => { void audio.setEnabled(!audio.status().enabled); });
$('musicButton').addEventListener('click', () => { void music.setEnabled(!music.status().enabled); });
document.addEventListener('click', event => { if (!event.target.closest('#musicButton')) void music.activate(); }, {once:true});
function setAudioActive(value) { audio.setActive(value); music.setActive(value); }
document.addEventListener('visibilitychange', () => setAudioActive(!document.hidden));
window.addEventListener('pagehide', () => setAudioActive(false));
window.addEventListener('pageshow', () => setAudioActive(!document.hidden));
$('aboutButton').addEventListener('click', () => $('aboutDialog').showModal());
$('closeAbout').addEventListener('click', () => $('aboutDialog').close());
$('aboutDialog').addEventListener('click', event => { if (event.target === $('aboutDialog')) { const r=event.target.getBoundingClientRect(); if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom) event.target.close(); } });
document.querySelector('.brand').addEventListener('click', event => { event.preventDefault(); reset(); });
renderSound();
renderMusic();
loadCatalog();
