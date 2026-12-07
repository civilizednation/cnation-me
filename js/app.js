{
const SR = 44100;       // 출력 샘플레이트 (MP3 표준)
const BITRATES = [64, 128, 192, 256]; // 선택 가능한 MP3 비트레이트(kbps)

const $ = (id) => document.getElementById(id);

/* 앱을 새로 열 때마다 처음 상태로 시작: 예전 버전이 저장해 둔 값도 지움 */
const OLD_KEYS = ['afx-params', 'afx-preset', 'afx-cart', 'afx-seq', 'afx-liked', 'afx-region', 'afx-fkbps'];
try { OLD_KEYS.forEach((k) => localStorage.removeItem(k)); } catch {}
const PARAMS = [
  // id, 기본값, 표시 함수
  ['pitch', 0, (v) => (v > 0 ? '+' : '') + v + ' 반음'],
  ['tempo', 100, (v) => v + '%'],
  ['low', 0, (v) => db(v)],
  ['mid', 0, (v) => db(v)],
  ['high', 0, (v) => db(v)],
  ['width', 100, (v) => v + '%'],
  ['reverbMix', 0, (v) => v + '%'],
  ['reverbSize', 2.0, (v) => (+v).toFixed(1) + '초'],
  ['gain', 0, (v) => db(v)],
];
function db(v) { v = +v; return (v > 0 ? '+' : '') + v.toFixed(1) + ' dB'; }

// 프리셋: [id, 이름, 분류, 설명, 값]  (지정하지 않은 값은 기본값)
const PRESETS = [
  ['warm', '따뜻하게', '톤', '저음을 살짝 올리고 고음의 날카로움을 줄입니다. 짧은 잔향으로 부드럽고 포근한 느낌을 줍니다.', { low: 3, mid: -1, high: -2, reverbMix: 12, reverbSize: 1.4 }],
  ['bright', '선명하게', '톤', '고음을 올려 소리를 또렷하고 반짝이게 만듭니다. 답답하게 녹음된 데모에 잘 맞습니다.', { low: -1, mid: 0.5, high: 4, width: 115 }],
  ['vocal', '보컬 강조', '톤', '목소리가 몰려 있는 중음대를 올리고 저음을 정리해 가사가 잘 들리게 합니다.', { low: -1.5, mid: 3, high: 1.5, reverbMix: 8, reverbSize: 1.2 }],
  ['bass', '저음 부스트', '톤', '킥과 베이스를 두껍게 키웁니다. 클리핑을 막기 위해 전체 볼륨을 조금 낮춥니다.', { low: 6, mid: -1, gain: -2 }],
  ['acoustic', '어쿠스틱', '톤', '기타·피아노 같은 생악기를 자연스럽게. 고음을 살짝 열고 작은 공간감을 더합니다.', { low: -1, high: 1.5, reverbMix: 12, reverbSize: 1.2, width: 110 }],
  ['voice', '음성 · 팟캐스트', '톤', '말소리용. 저음 웅웅거림을 줄이고 발음을 또렷하게 하며, 모노로 만들어 이어폰 한쪽으로도 잘 들립니다.', { low: -3, mid: 2, high: 1, width: 0 }],
  ['wide', '넓은 스테레오', '공간', '좌우 폭을 넓히고 은은한 잔향을 더해 소리가 크게 펼쳐지게 합니다. 이어폰에서 효과가 큽니다.', { width: 150, reverbMix: 10, reverbSize: 1.8 }],
  ['room', '작은 방', '공간', '짧은 잔향으로 작은 연습실에서 연주하는 듯한 가까운 느낌을 줍니다.', { reverbMix: 18, reverbSize: 0.8 }],
  ['hall', '홀 리버브', '공간', '콘서트홀처럼 길고 풍성한 잔향을 더합니다. 발라드나 피아노곡에 어울립니다.', { reverbMix: 35, reverbSize: 3.5, high: -1 }],
  ['cathedral', '대성당', '공간', '아주 긴 잔향과 넓은 스테레오로 웅장한 공간을 만듭니다. 합창·앰비언트에 어울립니다.', { reverbMix: 50, reverbSize: 5.5, high: -2, width: 130 }],
  ['mono', '모노 변환', '공간', '좌우 채널을 하나로 합칩니다. 휴대폰 스피커나 블루투스 스피커 한 대로 들을 때 확인용으로 좋습니다.', { width: 0 }],
  ['lofi', '로파이', '스타일', '고음을 깎고 폭을 좁히고 살짝 느리게 해서 낡은 테이프 같은 질감을 냅니다.', { low: 2, high: -9, width: 70, tempo: 92, pitch: -1 }],
  ['dreamy', '몽환적', '스타일', '긴 잔향과 넓은 폭, 부드러운 고음으로 꿈결 같은 분위기를 만듭니다.', { reverbMix: 45, reverbSize: 4.5, high: -3, width: 160 }],
  ['slowed', '슬로우 + 리버브', '스타일', '템포와 키를 낮추고 큰 잔향을 더하는 감성적인 편곡 스타일입니다.', { tempo: 85, pitch: -2, reverbMix: 40, reverbSize: 4, low: 2 }],
  ['spedup', '스피드 업', '스타일', '템포와 키를 함께 올려 밝고 경쾌하게 만듭니다. 쇼츠·릴스 배경음에 많이 쓰는 스타일입니다.', { tempo: 125, pitch: 3, high: 1 }],
  ['radio', '라디오 · 전화기', '스타일', '저음과 고음을 크게 잘라 옛날 라디오나 전화 속 소리처럼 만듭니다. 인트로·브릿지 연출용입니다.', { low: -12, mid: 6, high: -12, width: 0, gain: -2 }],
  ['keydown', '키 낮추기 (−2)', '키 · 속도', '노래 연습용. 속도는 그대로 두고 키만 두 반음 낮춥니다.', { pitch: -2 }],
  ['keyup', '키 올리기 (+2)', '키 · 속도', '속도는 그대로 두고 키만 두 반음 올립니다.', { pitch: 2 }],
  ['practice', '연습용 느리게', '키 · 속도', '키는 그대로 두고 75% 속도로 느리게 합니다. 어려운 구간을 따라 치거나 부를 때 좋습니다.', { tempo: 75 }],
  ['reset', '값 초기화', '', '모든 조절 값을 기본값으로 되돌립니다.', {}],
];
const PRESET_GROUPS = ['톤', '공간', '스타일', '키 · 속도'];

let source = null;      // { buffer: AudioBuffer, name }
let outUrl = null, srcUrl = null;
let busy = false;
const waves = { src: null, out: null };
let resizeT = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => {
    if (waves.src) drawWave($('srcWave'), waves.src);
    if (waves.out) drawWave($('outWave'), waves.out);
  }, 150);
});

/* ---------- 컨트롤 ---------- */
for (const [id, , fmt] of PARAMS) {
  const el = $(id), out = $(id + 'Val');
  const show = () => (out.textContent = fmt(el.value));
  el.addEventListener('input', () => { show(); markStale(); save(); if (activePreset) customized(); });
  el.addEventListener('dblclick', () => { el.value = PARAMS.find((p) => p[0] === id)[1]; el.dispatchEvent(new Event('input')); });
  addSteppers(el, out.parentNode.querySelector('label').textContent);
  show();
}

/* 슬라이더 양옆 −/+ 버튼: 한 칸(step)씩 미세 조정, 길게 누르면 연속 */
function addSteppers(el, name) {
  const wrap = document.createElement('div');
  wrap.className = 'sl';
  el.replaceWith(wrap);
  const mk = (dir) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'step';
    b.textContent = dir < 0 ? '−' : '+';
    b.setAttribute('aria-label', `${name} ${dir < 0 ? '한 칸 내리기' : '한 칸 올리기'}`);
    let delay = 0, timer = 0;
    const nudge = () => {
      const step = parseFloat(el.step) || 1, min = parseFloat(el.min), max = parseFloat(el.max);
      const prec = (String(el.step).split('.')[1] || '').length;
      const v = Math.min(max, Math.max(min, parseFloat(el.value) + dir * step));
      if (v === parseFloat(el.value)) return stop();
      el.value = v.toFixed(prec);
      el.dispatchEvent(new Event('input'));
    };
    const stop = () => { clearTimeout(delay); clearInterval(timer); delay = timer = 0; };
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      b.setPointerCapture?.(e.pointerId);
      nudge();
      delay = setTimeout(() => { timer = setInterval(nudge, 70); }, 420);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => b.addEventListener(t, stop));
    b.addEventListener('click', (e) => { if (e.detail === 0) nudge(); }); // 키보드(Enter/Space)
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    return b;
  };
  wrap.append(mk(-1), el, mk(1));
}

/* 도움말 토글 */
document.querySelectorAll('.help').forEach((b) => {
  const tip = $(b.getAttribute('aria-controls'));
  b.addEventListener('click', () => {
    const open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(open));
    tip.hidden = !open;
  });
});
function values() {
  const o = {};
  for (const [id] of PARAMS) o[id] = parseFloat($(id).value);
  o.normalize = $('normalize').checked;
  o.kbps = kbps();
  return o;
}
function setValues(v) {
  for (const [id, def, fmt] of PARAMS) {
    $(id).value = v[id] ?? def;
    $(id + 'Val').textContent = fmt($(id).value);
  }
  markStale(); save();
}
function kbps() { const r = document.querySelector('input[name=kbps]:checked'); return r ? +r.value : 128; }
function save() {} // 설정은 실행 중에만 유지 (다시 열면 초기 상태)
$('normalize').addEventListener('change', () => { markStale(); save(); });

/* ---------- 프리셋 ---------- */
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const btn = (p) => `<button type="button" data-preset="${p[0]}" aria-pressed="false"${p[0] === 'reset' ? ' class="ghost"' : ''}>${esc(p[1])}</button>`;
$('presetList').innerHTML = PRESET_GROUPS.map((g) =>
  `<div class="pgroup"><span>${esc(g)}</span>${PRESETS.filter((p) => p[2] === g).map(btn).join('')}</div>`).join('') +
  `<div class="pgroup">${btn(PRESETS.find((p) => p[0] === 'reset'))}</div>`;
let activePreset = null;
function showPreset(id) {
  activePreset = id;
  presetDirty = false;
  const p = PRESETS.find((x) => x[0] === id);
  document.querySelectorAll('[data-preset]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === id && id !== 'reset')));
  const d = $('presetDesc');
  if (p && id !== 'reset') { d.innerHTML = `<strong>${esc(p[1])}</strong> ${esc(p[3])}`; d.hidden = false; }
  else { d.hidden = true; }
}
$('presetList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-preset]');
  if (!b) return;
  const p = PRESETS.find((x) => x[0] === b.dataset.preset);
  setValues(p[4]);
  showPreset(p[0]);
});


let presetDirty = false;
function customized() {
  presetDirty = true;
  const d = $('presetDesc');
  if (!d.hidden && !d.querySelector('em')) d.insertAdjacentHTML('beforeend', ' <em>(값을 직접 바꿨습니다)</em>');
}
function markStale() {
  if (outUrl) $('result').classList.add('stale');
}

/* ---------- 파일 입력 ---------- */
const drop = $('drop');
$('file').addEventListener('change', (e) => e.target.files[0] && load(e.target.files[0]));
['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => e.dataTransfer.files[0] && load(e.dataTransfer.files[0]));

async function load(file) {
  if (!/\.(mp3|wav)$/i.test(file.name) && !/audio\/(mpeg|wav|x-wav|wave)/.test(file.type)) {
    return status('MP3 또는 WAV 파일만 지원합니다.', true);
  }
  status('파일을 읽는 중…');
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    ctx.close();
    status('파일을 준비하는 중…');
    const src44 = await toStereo44k(buf);
    source = { buffer: buf, src44, duration: src44[0].length / SR, name: file.name.replace(/\.[^.]+$/, '') };
    if (srcUrl) URL.revokeObjectURL(srcUrl);
    srcUrl = URL.createObjectURL(file);
    $('srcAudio').src = srcUrl;
    $('fileName').textContent = file.name;
    $('fileMeta').textContent = `${fmtTime(buf.duration)} · ${buf.numberOfChannels === 1 ? '모노' : '스테레오'} · ${(buf.sampleRate / 1000).toFixed(1)} kHz`;
    document.body.classList.add('loaded');
    $('result').classList.remove('ready', 'stale');
    waves.src = buf; drawWave($('srcWave'), buf);
    $('run').disabled = false;
    status('준비됐습니다. 조건을 비교함에 담거나 바로 전체 변환하세요.');
    document.dispatchEvent(new CustomEvent('me:loaded'));
  } catch (err) {
    status('파일을 해석할 수 없습니다: ' + err.message, true);
  }
}

/* ---------- 처리 파이프라인 ---------- */
const worker = new Worker('js/worker.js');
let workQueue = Promise.resolve();
function work(msg, transfer, onProg = progress) {
  const job = () => new Promise((resolve, reject) => {
    worker.onmessage = (e) => {
      const d = e.data;
      if (d.type === 'progress') onProg(d.stage, d.value);
      else if (d.type === 'error') reject(new Error(d.message));
      else resolve(d);
    };
    worker.postMessage(msg, transfer);
  });
  const p = workQueue.then(job, job);
  workQueue = p.catch(() => {});
  return p;
}

/* 공통 처리: 피치·템포(Worker) → EQ·폭·리버브·볼륨. AudioBuffer를 돌려줌 */
async function processChans(chans, v, onProg = progress) {
  if (v.pitch !== 0 || v.tempo !== 100) {
    const r = await work({ type: 'pitchTempo', channels: chans, semitones: v.pitch, tempo: v.tempo / 100 },
      chans.map((c) => c.buffer), onProg);
    chans = r.channels;
  }
  onProg('fx', 0);
  return renderFx(chans, v);
}
/* 피크 노멀라이즈(켜져 있으면) 또는 클리핑 방지 */
function normalizeChans(chans, normalize) {
  let peak = 0;
  for (const c of chans) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > peak) peak = a; }
  const target = 0.977; // -0.2 dBFS
  if (peak > 0 && (normalize || peak > target)) {
    const g = target / peak;
    for (const c of chans) for (let i = 0; i < c.length; i++) c[i] *= g;
  }
}
async function encodeMp3(chans, rate, onProg = progress) {
  const copy = chans.map((c) => c.slice());
  const { blob } = await work({ type: 'encode', channels: copy, sampleRate: SR, kbps: rate }, copy.map((c) => c.buffer), onProg);
  return blob;
}
/* 비교용 짧은 구간 처리: 앞뒤 여유를 붙여 처리한 뒤 잘라냄 (템포에 따라 길이가 바뀜) */
async function segment(v, start, len) {
  const src = source.src44, n = src[0].length;
  const pre = Math.min(start, 1), post = 0.6;
  const s0 = Math.max(0, Math.round((start - pre) * SR)), e0 = Math.min(n, Math.round((start + len + post) * SR));
  const t = v.tempo / 100;
  const rendered = await processChans(src.map((c) => c.slice(s0, e0)), v, () => {});
  const off = Math.round(((start - s0 / SR) / t) * SR), L = Math.round((len / t) * SR);
  return fade([0, 1].map((c) => rendered.getChannelData(c).slice(off, off + L)));
}
function original(start, len) {
  const s0 = Math.round(start * SR), L = Math.round(len * SR);
  return fade(source.src44.map((c) => c.slice(s0, s0 + L)));
}
function fade(chans, ms = 15) {
  const f = Math.min(Math.round((SR * ms) / 1000), chans[0].length >> 1);
  for (const c of chans) for (let i = 0; i < f; i++) { const g = i / f; c[i] *= g; c[c.length - 1 - i] *= g; }
  return chans;
}

$('run').addEventListener('click', run);
async function run() {
  if (!source || busy) return;
  busy = true; $('run').disabled = true;
  const v = values();
  const t0 = performance.now();
  try {
    // 1) 피치·템포 → 이펙트 (원본은 불러올 때 44.1kHz 스테레오로 준비해 둠)
    progress('prep', 0);
    const rendered = await processChans(source.src44.map((c) => c.slice()), v);
    status('마무리 중…');
    const chans = [rendered.getChannelData(0), rendered.getChannelData(1)];

    // 2) 노멀라이즈 / 클리핑 방지
    normalizeChans(chans, v.normalize);

    // 5) MP3 인코딩 (Worker)
    last = { chans, rendered };
    await encode();
    progress('done', 1);
    status(`완료 (${((performance.now() - t0) / 1000).toFixed(1)}초). 미리 듣고 저장하세요.`);
    $('result').classList.add('ready'); $('result').classList.remove('stale');
    waves.out = rendered; drawWave($('outWave'), rendered);
    if (window.innerWidth < 1000) $('result').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  } catch (err) {
    console.error(err);
    status('처리 중 오류: ' + err.message, true);
  } finally {
    busy = false; $('run').disabled = false;
  }
}

let last = null; // 마지막 렌더 결과 (음질만 바꿀 때 재사용)
async function encode() {
  const rate = kbps();
  status(`MP3(${rate}kbps)로 인코딩 중…`);
  const blob = await encodeMp3(last.chans, rate);
  if (outUrl) URL.revokeObjectURL(outUrl);
  outUrl = URL.createObjectURL(blob);
  $('outAudio').src = outUrl;
  const fname = `${source.name}_edit_${rate}k.mp3`;
  const a = $('download'); a.href = outUrl; a.download = fname;
  $('download').textContent = `MP3 저장 (${rate}kbps)`;
  $('outMeta').textContent = `${fname} · ${fmtTime(last.chans[0].length / SR)} · ${(blob.size / 1048576).toFixed(2)} MB · ${rate} kbps`;
}
document.querySelectorAll('input[name=kbps]').forEach((r) => r.addEventListener('change', async () => {
  save();
  if (!last || busy || $('result').classList.contains('stale')) return;
  busy = true; $('run').disabled = true;
  try { await encode(); progress('done', 1); status(`${kbps()}kbps로 다시 인코딩했습니다.`); }
  catch (err) { status('인코딩 오류: ' + err.message, true); }
  finally { busy = false; $('run').disabled = false; }
}));

async function toStereo44k(buf) {
  const len = Math.ceil(buf.duration * SR);
  const ctx = new OfflineAudioContext(2, len, SR);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination); // 모노는 자동으로 양쪽 채널에 업믹스
  src.start();
  const out = await ctx.startRendering();
  return [out.getChannelData(0).slice(), out.getChannelData(1).slice()];
}

async function renderFx(chans, v) {
  const len = chans[0].length;
  const tail = v.reverbMix > 0 ? Math.ceil(v.reverbSize * SR) : 0;
  const ctx = new OfflineAudioContext(2, len + tail, SR);
  const buf = ctx.createBuffer(2, len, SR);
  buf.copyToChannel(chans[0], 0); buf.copyToChannel(chans[1], 1);
  const src = ctx.createBufferSource(); src.buffer = buf;

  // EQ: 로우셸프 120Hz / 피킹 1kHz / 하이셸프 8kHz
  const low = ctx.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 120; low.gain.value = v.low;
  const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1000; mid.Q.value = 0.8; mid.gain.value = v.mid;
  const high = ctx.createBiquadFilter(); high.type = 'highshelf'; high.frequency.value = 8000; high.gain.value = v.high;
  src.connect(low); low.connect(mid); mid.connect(high);

  // 스테레오 폭 (Mid/Side): L' = aL + bR, R' = bL + aR
  const w = v.width / 100, a = (1 + w) / 2, b = (1 - w) / 2;
  const split = ctx.createChannelSplitter(2), merge = ctx.createChannelMerger(2);
  high.connect(split);
  const gn = (val) => { const g = ctx.createGain(); g.gain.value = val; return g; };
  const LL = gn(a), RL = gn(b), LR = gn(b), RR = gn(a);
  split.connect(LL, 0); split.connect(LR, 0);
  split.connect(RL, 1); split.connect(RR, 1);
  LL.connect(merge, 0, 0); RL.connect(merge, 0, 0);
  LR.connect(merge, 0, 1); RR.connect(merge, 0, 1);

  // 리버브 (생성한 임펄스 응답) + 드라이/웻 믹스
  const master = gn(Math.pow(10, v.gain / 20));
  const mix = v.reverbMix / 100;
  const dry = gn(1 - mix * 0.5);
  merge.connect(dry); dry.connect(master);
  if (mix > 0) {
    const conv = ctx.createConvolver();
    conv.buffer = impulse(ctx, v.reverbSize);
    const wet = gn(mix);
    merge.connect(conv); conv.connect(wet); wet.connect(master);
  }
  master.connect(ctx.destination);
  src.start();
  return ctx.startRendering();
}

function impulse(ctx, seconds) {
  const n = Math.floor(seconds * SR), ir = ctx.createBuffer(2, n, SR);
  const pre = Math.floor(0.012 * SR); // 프리딜레이 12ms
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / (n - pre);
      // 시간이 지날수록 고역이 줄어드는 지수 감쇠 노이즈
      const k = 0.25 + 0.7 * t;
      lp = lp * k + (Math.random() * 2 - 1) * (1 - k);
      d[i] = lp * Math.pow(1 - t, 3.2) * 1.6;
    }
  }
  return ir;
}

/* ---------- 전체 초기화: 두 번 눌러 확인 후 처음 상태로 다시 시작 ---------- */
{
  const b = $('resetAll');
  let armT = 0;
  b.addEventListener('click', () => {
    if (b.dataset.armed) { location.reload(); return; }
    b.dataset.armed = '1'; b.textContent = '정말 초기화?';
    clearTimeout(armT);
    armT = setTimeout(() => { delete b.dataset.armed; b.textContent = '↺ 초기화'; }, 3000);
  });
}

/* ---------- 비교 기능(compare.js)에 공개하는 API ---------- */
function summary(v) {
  const d = Object.fromEntries(PARAMS.map((p) => [p[0], p[1]]));
  const out = [];
  if (v.pitch !== d.pitch) out.push('피치 ' + PARAMS[0][2](v.pitch));
  if (v.tempo !== d.tempo) out.push('템포 ' + v.tempo + '%');
  if (v.low !== 0) out.push('저음 ' + db(v.low));
  if (v.mid !== 0) out.push('중음 ' + db(v.mid));
  if (v.high !== 0) out.push('고음 ' + db(v.high));
  if (v.width !== 100) out.push('폭 ' + v.width + '%');
  if (v.reverbMix > 0) out.push(`리버브 ${v.reverbMix}% (${(+v.reverbSize).toFixed(1)}초)`);
  if (v.gain !== 0) out.push('볼륨 ' + db(v.gain));
  if (!v.normalize) out.push('노멀라이즈 끔');
  return out.length ? out.join(' · ') : '변경 없음 (원본과 같음)';
}
window.ME = {
  SR, PRESETS, values, summary, segment, original, processChans, normalizeChans, encodeMp3, fmtTime,
  source: () => source,
  busy: () => busy,
  label: () => {
    const p = !presetDirty && activePreset && activePreset !== 'reset' ? PRESETS.find((x) => x[0] === activePreset) : null;
    return p ? { name: p[1], presetId: p[0] } : null;
  },
  apply(item) {
    setValues(item.v);
    $('normalize').checked = item.v.normalize !== false; save();
    if (item.presetId) showPreset(item.presetId); else { showPreset(null); }
  },
};

/* ---------- UI 보조 ---------- */
function status(msg, err) { const s = $('status'); s.textContent = msg; s.classList.toggle('err', !!err); }
const STAGES = { prep: [0, 0.05], stretch: [0.05, 0.55], resample: [0.55, 0.6], fx: [0.6, 0.7], encode: [0.7, 1], done: [1, 1] };
function progress(stage, f) {
  const [a, b] = STAGES[stage] || [0, 1];
  $('bar').style.width = ((a + (b - a) * f) * 100).toFixed(1) + '%';
  if (stage === 'stretch') status(`피치·템포 처리 중… ${Math.round(f * 100)}%`);
  if (stage === 'fx') status('이펙트 렌더링 중…');
  if (stage === 'encode') status(`MP3(${kbps()}kbps)로 인코딩 중… ${Math.round(f * 100)}%`);
}
function fmtTime(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

function drawWave(cv, buf) {
  const dpr = window.devicePixelRatio || 1;
  const W = cv.clientWidth, H = cv.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d'); g.scale(dpr, dpr);
  g.clearRect(0, 0, W, H);
  g.fillStyle = getComputedStyle(cv).color;
  const chs = [];
  for (let c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c));
  const n = chs[0].length, step = Math.max(1, Math.floor(n / W));
  for (let x = 0; x < W; x++) {
    let mn = 0, mx = 0;
    const s0 = x * step;
    for (let i = s0; i < s0 + step && i < n; i += 4) {
      for (const ch of chs) { const v = ch[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
    }
    const y1 = (1 - mx) * H / 2, y2 = (1 - mn) * H / 2;
    g.fillRect(x, y1, 1, Math.max(1, y2 - y1));
  }
}
}
