{
const SR = 44100;       // 출력 샘플레이트 (MP3 표준)
const KBPS = 128;       // 출력 비트레이트

const $ = (id) => document.getElementById(id);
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

const PRESETS = {
  reset: {},
  warm: { low: 3, mid: -1, high: -2, reverbMix: 12, reverbSize: 1.4 },
  bright: { low: -1, mid: 0.5, high: 4, width: 115 },
  wide: { width: 150, reverbMix: 10, reverbSize: 1.8 },
  hall: { reverbMix: 35, reverbSize: 3.5, high: -1 },
  lofi: { low: 2, high: -9, width: 70, tempo: 92, pitch: -1 },
};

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
  el.addEventListener('input', () => { show(); markStale(); save(); });
  el.addEventListener('dblclick', () => { el.value = PARAMS.find((p) => p[0] === id)[1]; show(); markStale(); save(); });
  show();
}
function values() {
  const o = {};
  for (const [id] of PARAMS) o[id] = parseFloat($(id).value);
  o.normalize = $('normalize').checked;
  return o;
}
function setValues(v) {
  for (const [id, def, fmt] of PARAMS) {
    $(id).value = v[id] ?? def;
    $(id + 'Val').textContent = fmt($(id).value);
  }
  markStale(); save();
}
function save() { try { localStorage.setItem('afx-params', JSON.stringify(values())); } catch {} }
try {
  const saved = JSON.parse(localStorage.getItem('afx-params') || 'null');
  if (saved) { setValues(saved); $('normalize').checked = saved.normalize !== false; }
} catch {}
$('normalize').addEventListener('change', () => { markStale(); save(); });

document.querySelectorAll('[data-preset]').forEach((b) =>
  b.addEventListener('click', () => setValues(PRESETS[b.dataset.preset])));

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
    source = { buffer: buf, name: file.name.replace(/\.[^.]+$/, '') };
    if (srcUrl) URL.revokeObjectURL(srcUrl);
    srcUrl = URL.createObjectURL(file);
    $('srcAudio').src = srcUrl;
    $('fileName').textContent = file.name;
    $('fileMeta').textContent = `${fmtTime(buf.duration)} · ${buf.numberOfChannels === 1 ? '모노' : '스테레오'} · ${(buf.sampleRate / 1000).toFixed(1)} kHz`;
    document.body.classList.add('loaded');
    $('result').classList.remove('ready', 'stale');
    waves.src = buf; drawWave($('srcWave'), buf);
    $('run').disabled = false;
    status('준비됐습니다. 값을 조절한 뒤 “변환하기”를 누르세요.');
  } catch (err) {
    status('파일을 해석할 수 없습니다: ' + err.message, true);
  }
}

/* ---------- 처리 파이프라인 ---------- */
const worker = new Worker('js/worker.js');
function work(msg, transfer) {
  return new Promise((resolve, reject) => {
    worker.onmessage = (e) => {
      const d = e.data;
      if (d.type === 'progress') progress(d.stage, d.value);
      else if (d.type === 'error') reject(new Error(d.message));
      else resolve(d);
    };
    worker.postMessage(msg, transfer);
  });
}

$('run').addEventListener('click', run);
async function run() {
  if (!source || busy) return;
  busy = true; $('run').disabled = true;
  const v = values();
  const t0 = performance.now();
  try {
    // 1) 44.1kHz 스테레오로 맞추기
    status('샘플레이트 변환 중…'); progress('prep', 0);
    let chans = await toStereo44k(source.buffer);

    // 2) 피치 / 템포 (Worker)
    if (v.pitch !== 0 || v.tempo !== 100) {
      const r = await work({ type: 'pitchTempo', channels: chans, semitones: v.pitch, tempo: v.tempo / 100 },
        chans.map((c) => c.buffer));
      chans = r.channels;
    }

    // 3) EQ · 스테레오 폭 · 리버브 · 게인 (OfflineAudioContext)
    status('이펙트 렌더링 중…'); progress('fx', 0);
    const rendered = await renderFx(chans, v);
    chans = [rendered.getChannelData(0), rendered.getChannelData(1)];

    // 4) 노멀라이즈 / 클리핑 방지
    let peak = 0;
    for (const c of chans) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > peak) peak = a; }
    const target = 0.977; // -0.2 dBFS
    if (peak > 0 && (v.normalize || peak > target)) {
      const g = target / peak;
      for (const c of chans) for (let i = 0; i < c.length; i++) c[i] *= g;
    }

    // 5) MP3 128kbps 인코딩 (Worker)
    status('MP3(128kbps)로 인코딩 중…');
    const copy = chans.map((c) => c.slice());
    const { blob } = await work({ type: 'encode', channels: copy, sampleRate: SR, kbps: KBPS }, copy.map((c) => c.buffer));

    if (outUrl) URL.revokeObjectURL(outUrl);
    outUrl = URL.createObjectURL(blob);
    $('outAudio').src = outUrl;
    const fname = `${source.name}_edit.mp3`;
    const a = $('download'); a.href = outUrl; a.download = fname;
    $('outMeta').textContent = `${fname} · ${fmtTime(chans[0].length / SR)} · ${(blob.size / 1048576).toFixed(2)} MB · 128 kbps`;
    $('result').classList.add('ready'); $('result').classList.remove('stale');
    waves.out = rendered; drawWave($('outWave'), rendered);
    progress('done', 1);
    status(`완료 (${((performance.now() - t0) / 1000).toFixed(1)}초). 미리 듣고 저장하세요.`);
  } catch (err) {
    console.error(err);
    status('처리 중 오류: ' + err.message, true);
  } finally {
    busy = false; $('run').disabled = false;
  }
}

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

/* ---------- UI 보조 ---------- */
function status(msg, err) { const s = $('status'); s.textContent = msg; s.classList.toggle('err', !!err); }
const STAGES = { prep: [0, 0.05], stretch: [0.05, 0.55], resample: [0.55, 0.6], fx: [0.6, 0.7], encode: [0.7, 1], done: [1, 1] };
function progress(stage, f) {
  const [a, b] = STAGES[stage] || [0, 1];
  $('bar').style.width = ((a + (b - a) * f) * 100).toFixed(1) + '%';
  if (stage === 'stretch') status(`피치·템포 처리 중… ${Math.round(f * 100)}%`);
  if (stage === 'encode') status(`MP3(128kbps)로 인코딩 중… ${Math.round(f * 100)}%`);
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
