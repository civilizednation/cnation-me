/* 비교 기능: 구간 정하기 → 비교함 담기 → 같은 구간 비교 듣기 → 고른 조건으로 최종 변환 */
{
const ME = window.ME;
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MAX_CART = 8, MAX_FINAL = 5, LENS = [5, 10, 15, 20];
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

/* ---------- 상태 ---------- */
let cart = store.get('afx-cart', []).filter((x) => x && x.id && x.v).slice(0, MAX_CART);
let seq = store.get('afx-seq', 0);
let region = store.get('afx-region', { start: 30, len: 10 });
const clips = new Map();   // key → { chans, rms, peak, dur, buf }
let liked = new Set(store.get('afx-liked', []));

const saveCart = () => { store.set('afx-cart', cart); store.set('afx-seq', seq); store.set('afx-liked', [...liked]); };
const tagOf = (i) => String.fromCharCode(65 + i); // A, B, C …

/* ---------- 토스트 ---------- */
let toastT = 0;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ---------- 탭 ---------- */
function setTab(name) {
  document.body.dataset.tab = name;
  $('tabEdit').setAttribute('aria-selected', String(name === 'edit'));
  $('tabCmp').setAttribute('aria-selected', String(name === 'cmp'));
  $('editView').hidden = name !== 'edit';
  $('cmpView').hidden = name !== 'cmp';
  if (name === 'edit') stopAll();
  updateDock();
  window.scrollTo({ top: 0 });
}
$('tabEdit').addEventListener('click', () => setTab('edit'));
$('tabCmp').addEventListener('click', () => openCompare());

/* ---------- 구간 ---------- */
function dur() { return ME.source()?.duration || 0; }
function clampRegion() {
  const D = dur();
  if (!D) return;
  region.len = Math.min(region.len, Math.max(1, Math.floor(D)));
  region.start = Math.min(Math.max(0, region.start), Math.max(0, D - region.len));
  region.start = Math.round(region.start * 10) / 10;
}
const regionKey = () => `${region.start.toFixed(1)}+${region.len}`;
function drawRegion() {
  const D = dur(), r = $('region');
  if (!D) { r.hidden = true; return; }
  r.hidden = false;
  r.style.left = (region.start / D) * 100 + '%';
  r.style.width = `max(8px, ${(region.len / D) * 100}%)`;
  $('segText').textContent = `${ME.fmtTime(region.start)} ~ ${ME.fmtTime(region.start + region.len)} (${region.len}초)`;
  $('cmpRange').textContent = `비교 구간 ${ME.fmtTime(region.start)} ~ ${ME.fmtTime(region.start + region.len)} · ${region.len}초`;
  document.querySelectorAll('input[name=seglen]').forEach((r) => (r.checked = +r.value === region.len));
}
function setRegion(start, len = region.len) {
  region.start = start; region.len = len;
  clampRegion(); drawRegion(); store.set('afx-region', region);
  markStale();
}
document.querySelectorAll('input[name=seglen]').forEach((r) => r.addEventListener('change', () => setRegion(region.start, +r.value)));
$('segBack').addEventListener('click', () => setRegion(region.start - 1));
$('segFwd').addEventListener('click', () => setRegion(region.start + 1));

// 파형 위에서 드래그: 구간 안을 잡으면 이동, 밖을 누르면 그 위치를 중심으로 이동
{
  const box = $('waveBox');
  let grab = null;
  const tAt = (e) => { const r = box.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * dur(); };
  box.addEventListener('pointerdown', (e) => {
    if (!dur() || e.button !== 0) return;
    const t = tAt(e);
    grab = t >= region.start && t <= region.start + region.len ? t - region.start : region.len / 2;
    box.setPointerCapture?.(e.pointerId);
    setRegion(t - grab);
  });
  box.addEventListener('pointermove', (e) => { if (grab !== null) setRegion(tAt(e) - grab); });
  ['pointerup', 'pointercancel'].forEach((t) => box.addEventListener(t, () => { grab = null; }));
}

/* ---------- 오디오 재생 엔진 ---------- */
let ctx = null;
function ensureCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
const player = { list: [], idx: 0, node: null, gain: null, startAt: 0, offset: 0, playing: false, token: 0, raf: 0 };

function bufOf(clip) {
  if (!clip.buf) {
    clip.buf = ctx.createBuffer(2, clip.chans[0].length, ME.SR);
    clip.buf.copyToChannel(clip.chans[0], 0); clip.buf.copyToChannel(clip.chans[1], 1);
  }
  return clip.buf;
}
function stopNode(fadeOut = 0.03) {
  const { node, gain } = player;
  if (!node) return;
  player.token++;
  try {
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + fadeOut);
    node.stop(t + fadeOut + 0.01);
  } catch {}
  player.node = player.gain = null;
}
function frac() {
  const c = player.list[player.idx];
  if (!c || !player.node) return player.offset / (c?.clip.dur || 1);
  let e = ctx.currentTime - player.startAt + player.offset;
  if (player.node.loop) e %= c.clip.dur; // 반복 재생 중에는 처음으로 돌아감
  return Math.min(1, Math.max(0, e / c.clip.dur));
}
function playAt(idx, f = 0) {
  const entry = player.list[idx];
  if (!entry?.clip) return;
  ensureCtx();
  stopNode();
  player.idx = idx;
  const auto = $('autoCycle').checked;
  const src = ctx.createBufferSource();
  src.buffer = bufOf(entry.clip);
  src.loop = !auto;
  const g = ctx.createGain();
  const target = $('loudMatch').checked ? entry.clip.match : 1;
  g.gain.setValueAtTime(0, ctx.currentTime);
  g.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.03);
  src.connect(g); g.connect(ctx.destination);
  const off = Math.min(f, 0.999) * entry.clip.dur;
  src.start(0, off);
  player.node = src; player.gain = g; player.startAt = ctx.currentTime; player.offset = off; player.playing = true;
  const tok = ++player.token;
  src.onended = () => {
    if (tok !== player.token || !player.playing) return;
    player.node = null;
    // 자동 순회: 잠깐 쉬고 다음 조건으로
    setTimeout(() => { if (tok === player.token && player.playing) playAt((idx + 1) % player.list.length, 0); }, 350);
  };
  renderNow();
  loop();
}
function pause() {
  if (!player.playing) return;
  player.offset = frac() * (player.list[player.idx]?.clip.dur || 0);
  player.playing = false; stopNode();
  renderNow();
}
function stopAll() { player.playing = false; stopNode(); player.offset = 0; cancelAnimationFrame(player.raf); stopSegPreview(); renderNow(); }
function loop() {
  cancelAnimationFrame(player.raf);
  const tick = () => {
    const f = frac(), w = (f * 100).toFixed(1) + '%';
    $('nowBar').style.width = w;
    document.querySelectorAll('.card .cbar i').forEach((i) => (i.style.width = '0'));
    const cur = document.querySelector(`.card[data-key="${CSS.escape(player.list[player.idx]?.key || '')}"] .cbar i`);
    if (cur) cur.style.width = w;
    if (player.playing) player.raf = requestAnimationFrame(tick);
  };
  tick();
}
function renderNow() {
  const e = player.list[player.idx];
  $('nowTag').textContent = e ? e.tag : '';
  $('nowName').textContent = e ? e.name : '비교 준비를 누르세요';
  $('nowSum').textContent = e ? e.sum : '';
  $('player').classList.toggle('orig', e?.key === 'orig');
  $('playBtn').textContent = player.playing ? '⏸ 일시정지' : '▶ 재생';
  document.querySelectorAll('.card').forEach((c) => c.classList.toggle('now', !!e && c.dataset.key === e.key && player.playing));
}
$('playBtn').addEventListener('click', () => {
  if (!player.list.some((x) => x.clip)) return prepare(true);
  ensureCtx();
  if (player.playing) pause(); else playAt(player.idx, player.offset / (player.list[player.idx]?.clip?.dur || 1));
});
$('prevBtn').addEventListener('click', () => player.list.length && playAt((player.idx - 1 + player.list.length) % player.list.length, player.playing ? frac() : 0));
$('nextBtn').addEventListener('click', () => player.list.length && playAt((player.idx + 1) % player.list.length, player.playing ? frac() : 0));
$('autoCycle').addEventListener('change', () => { if (player.playing) playAt(player.idx, frac()); });
$('loudMatch').addEventListener('change', () => {
  if (player.playing && player.gain) player.gain.gain.setTargetAtTime($('loudMatch').checked ? player.list[player.idx].clip.match : 1, ctx.currentTime, 0.02);
});

/* 편집 탭의 "구간 듣기" (원본 구간) */
let segNode = null;
function stopSegPreview() { if (segNode) { try { segNode.stop(); } catch {} segNode = null; } $('segPlay').textContent = '▶ 구간 듣기'; }
$('segPlay').addEventListener('click', () => {
  if (!dur()) return;
  if (segNode) return stopSegPreview();
  ensureCtx();
  const ch = ME.original(region.start, region.len);
  const b = ctx.createBuffer(2, ch[0].length, ME.SR);
  b.copyToChannel(ch[0], 0); b.copyToChannel(ch[1], 1);
  segNode = ctx.createBufferSource(); segNode.buffer = b; segNode.connect(ctx.destination);
  segNode.onended = () => { segNode = null; $('segPlay').textContent = '▶ 구간 듣기'; };
  segNode.start();
  $('segPlay').textContent = '■ 정지';
});

/* ---------- 비교함 ---------- */
const sameV = (a, b) => ['pitch', 'tempo', 'low', 'mid', 'high', 'width', 'reverbMix', 'reverbSize', 'gain', 'normalize'].every((k) => a[k] === b[k]);
function addToCart() {
  if (cart.length >= MAX_CART) return toast(`비교함은 최대 ${MAX_CART}개까지 담을 수 있습니다.`);
  const v = ME.values(); delete v.kbps;
  const dup = cart.find((x) => sameV(x.v, v));
  if (dup) return toast(`이미 담긴 조건입니다: ‘${dup.name}’`);
  const lb = ME.label();
  const name = lb ? lb.name : `내 설정 ${++seq}`;
  cart.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, presetId: lb?.presetId || null, v });
  saveCart(); renderCards(); updateDock(); markStale();
  toast(`‘${name}’을(를) 담았습니다 (${cart.length}/${MAX_CART})`);
  for (const b of [$('addCart'), $('addCartTop'), $('cartCount')]) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
}
$('addCart').addEventListener('click', addToCart);
$('addCartTop').addEventListener('click', addToCart);

function itemKey(item) { return regionKey() + '|' + JSON.stringify(item.v); }
function entries() {
  return [
    { key: 'orig', tag: '원본', name: '원본 (기준)', sum: '아무것도 바꾸지 않은 소리', item: null },
    ...cart.map((it, i) => ({ key: it.id, tag: tagOf(i), name: it.name, sum: ME.summary(it.v), item: it })),
  ];
}
function clipFor(e) { return clips.get(e.item ? itemKey(e.item) : regionKey() + '|orig'); }

function renderCards() {
  $('cartCount').textContent = cart.length;
  $('cartEmpty').hidden = cart.length > 0;
  const es = entries();
  $('cards').innerHTML = es.map((e) => {
    const c = clipFor(e);
    const state = c ? `${c.dur.toFixed(1)}초` : '준비 전';
    const like = e.item ? `<button type="button" class="like" data-act="like" aria-pressed="${liked.has(e.key)}" aria-label="${esc(e.name)} 마음에 들어요">${liked.has(e.key) ? '♥' : '♡'}</button>` : '';
    const name = e.item
      ? `<input class="cname" data-act="rename" value="${esc(e.name)}" maxlength="30" aria-label="조건 이름">`
      : `<span class="cname">${esc(e.name)}</span>`;
    const tools = e.item ? `
      <div class="ctools">
        <button type="button" data-act="load">편집에 불러오기</button>
        <button type="button" data-act="dup">복제</button>
        <button type="button" data-act="del">삭제</button>
      </div>` : '';
    return `<article class="card${e.key === 'orig' ? ' orig' : ''}" data-key="${esc(e.key)}">
      <div class="chead"><button type="button" class="tag" data-act="play" aria-label="${esc(e.name)} 듣기">${esc(e.tag)}</button>${name}${like}</div>
      <button type="button" class="cplay" data-act="play"><span class="csum">${esc(e.sum)}</span><span class="cstate">${state} · 눌러서 듣기</span><span class="cbar"><i></i></span></button>
      ${tools}
    </article>`;
  }).join('');
  renderNow();
  updateFinal();
}
$('cards').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act]');
  if (!b || b.dataset.act === 'rename') return;
  const key = b.closest('.card').dataset.key;
  const i = cart.findIndex((x) => x.id === key);
  const act = b.dataset.act;
  if (act === 'play') {
    const idx = player.list.findIndex((x) => x.key === key);
    if (idx < 0 || !player.list[idx].clip) return prepare(true, key);
    ensureCtx();
    if (player.idx === idx && player.playing) return pause();
    playAt(idx, player.playing ? frac() : 0);
  } else if (act === 'like') {
    if (liked.has(key)) liked.delete(key);
    else if (liked.size >= MAX_FINAL) return toast(`최종 변환은 한 번에 ${MAX_FINAL}개까지 고를 수 있습니다.`);
    else liked.add(key);
    saveCart(); renderCards();
  } else if (act === 'load') {
    ME.apply(cart[i]); setTab('edit'); toast(`‘${cart[i].name}’ 값을 불러왔습니다. 수정한 뒤 다시 담을 수 있습니다.`);
  } else if (act === 'dup') {
    if (cart.length >= MAX_CART) return toast(`비교함은 최대 ${MAX_CART}개까지 담을 수 있습니다.`);
    cart.splice(i + 1, 0, { ...cart[i], id: Date.now().toString(36) + 'd', name: cart[i].name + ' 복사', v: { ...cart[i].v } });
    saveCart(); markStale(); renderCards(); updateDock();
  } else if (act === 'del') {
    const [gone] = cart.splice(i, 1); liked.delete(gone.id);
    saveCart(); markStale(); renderCards(); updateDock();
    toast(`‘${gone.name}’을(를) 뺐습니다.`);
  }
});
$('cards').addEventListener('change', (ev) => {
  if (!ev.target.matches('.cname')) return;
  const it = cart.find((x) => x.id === ev.target.closest('.card').dataset.key);
  if (it) { it.name = ev.target.value.trim() || it.name; ev.target.value = it.name; saveCart(); rebuildList(); renderNow(); updateFinal(); }
});
$('clearCart').addEventListener('click', () => {
  if (!cart.length) return;
  if (!$('clearCart').dataset.armed) { $('clearCart').dataset.armed = '1'; $('clearCart').textContent = '한 번 더 누르면 모두 비웁니다'; setTimeout(() => { delete $('clearCart').dataset.armed; $('clearCart').textContent = '비교함 비우기'; }, 3000); return; }
  delete $('clearCart').dataset.armed; $('clearCart').textContent = '비교함 비우기';
  cart = []; liked.clear(); saveCart(); stopAll(); markStale(); renderCards(); updateDock();
});

/* ---------- 비교 준비 ---------- */
let preparing = false;
function markStale() {
  rebuildList();
  const need = player.list.some((e) => !e.clip);
  $('prepBtn').textContent = need ? (player.list.some((e) => e.clip) ? '바뀐 조건 다시 준비' : '비교 준비') : '준비 완료 ✓';
  $('prepBtn').classList.toggle('done', !need);
}
function rebuildList() {
  const cur = player.list[player.idx]?.key;
  player.list = entries().map((e) => ({ ...e, clip: dur() ? clipFor(e) : null }));
  const i = player.list.findIndex((e) => e.key === cur);
  if (i >= 0) player.idx = i; else { player.idx = 0; if (player.playing) stopAll(); }
}
function computeMatch() {
  const list = player.list.filter((e) => e.clip);
  const ref = list.find((e) => e.key === 'orig')?.clip.rms || 0.1;
  let scale = 1;
  for (const e of list) {
    e.clip.match = Math.min(4, Math.max(0.25, ref / (e.clip.rms || ref)));
    scale = Math.min(scale, 0.99 / Math.max(1e-6, e.clip.peak * e.clip.match));
  }
  for (const e of list) e.clip.match *= scale; // 맞춘 뒤에도 찌그러지지 않게 전체를 함께 낮춤
}
function stats(chans) {
  let s = 0, p = 0; const n = chans[0].length;
  for (const c of chans) for (let i = 0; i < n; i++) { const a = c[i]; s += a * a; if (a > p) p = a; else if (-a > p) p = -a; }
  return { rms: Math.sqrt(s / (n * chans.length)), peak: p };
}
async function prepare(andPlay = false, playKey = null) {
  if (!dur()) return toast('먼저 편집 탭에서 음악 파일을 불러오세요.');
  if (preparing) return;
  ensureCtx();
  preparing = true; $('prepBtn').disabled = true;
  rebuildList();
  const todo = player.list.filter((e) => !e.clip);
  try {
    let n = 0;
    for (const e of todo) {
      n++;
      $('cmpStatus').textContent = `준비 중 ${n}/${todo.length} · ${e.name}`;
      $('cmpBar').style.width = ((n - 1) / todo.length * 100) + '%';
      const chans = e.item ? await ME.segment(e.item.v, region.start, region.len) : ME.original(region.start, region.len);
      clips.set(e.item ? itemKey(e.item) : regionKey() + '|orig', { chans, ...stats(chans), dur: chans[0].length / ME.SR, buf: null });
    }
    // 지금 목록에 없는 오래된 구간은 메모리에서 정리
    const keep = new Set(entries().map((e) => (e.item ? itemKey(e.item) : regionKey() + '|orig')));
    for (const k of clips.keys()) if (!keep.has(k)) clips.delete(k);
    $('cmpBar').style.width = '100%';
    $('cmpStatus').textContent = todo.length ? `${player.list.length}개 준비 완료. 카드를 눌러 바꿔 들으세요.` : '준비되어 있습니다.';
  } catch (err) {
    console.error(err);
    $('cmpStatus').textContent = '준비 중 오류: ' + err.message;
  } finally {
    preparing = false; $('prepBtn').disabled = false;
  }
  rebuildList(); computeMatch(); markStale(); renderCards();
  if (andPlay) {
    const i = playKey ? Math.max(0, player.list.findIndex((e) => e.key === playKey)) : 0;
    playAt(i, 0);
  }
}
$('prepBtn').addEventListener('click', () => prepare(true));

function openCompare() {
  setTab('cmp');
  if (dur() && cart.length && player.list.some((e) => !e.clip)) prepare(true);
}

/* ---------- 하단 고정 바 ---------- */
function updateDock() {
  const tab = document.body.dataset.tab || 'edit';
  const dock = $('dock');
  if (tab === 'edit') {
    dock.hidden = cart.length === 0;
    $('dockText').innerHTML = `🧺 비교함 <b>${cart.length}</b>개`;
    $('dockBtn').textContent = '비교하기 →';
  } else {
    dock.hidden = liked.size === 0;
    $('dockText').innerHTML = `♥ <b>${liked.size}</b>개 선택`;
    $('dockBtn').textContent = '선택한 조건으로 변환';
  }
  document.body.classList.toggle('has-dock', !dock.hidden);
}
$('dockBtn').addEventListener('click', () => {
  if ((document.body.dataset.tab || 'edit') === 'edit') return openCompare();
  $('finalPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  runFinal();
});

/* ---------- 최종 변환 ---------- */
function fkbps() { return +(document.querySelector('input[name=fkbps]:checked')?.value || 128); }
document.querySelectorAll('input[name=fkbps]').forEach((r) => r.addEventListener('change', () => store.set('afx-fkbps', fkbps())));
{ const k = store.get('afx-fkbps', 128); const r = document.querySelector(`input[name=fkbps][value="${k}"]`); if (r) r.checked = true; }
function updateFinal() {
  const sel = cart.filter((x) => liked.has(x.id));
  $('finalSel').textContent = sel.length ? sel.map((x) => x.name).join(', ') : '아직 고른 조건이 없습니다. 카드의 ♡를 눌러 고르세요.';
  $('finalBtn').disabled = !sel.length || finalBusy;
  $('finalBtn').textContent = sel.length ? `선택한 ${sel.length}개를 곡 전체로 변환` : '선택한 조건으로 변환';
  updateDock();
}
let finalBusy = false;
const urls = [];
async function runFinal() {
  const sel = cart.filter((x) => liked.has(x.id));
  if (!sel.length || finalBusy) return;
  if (ME.busy()) return toast('편집 탭의 변환이 끝난 뒤 다시 시도하세요.');
  if (!dur()) return toast('먼저 음악 파일을 불러오세요.');
  finalBusy = true; updateFinal(); stopAll();
  const rate = fkbps(), src = ME.source();
  urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
  $('finalList').innerHTML = '';
  $('zipBox').hidden = true; $('zipBox').innerHTML = '';
  const outs = [];
  const t0 = performance.now();
  try {
    for (let i = 0; i < sel.length; i++) {
      const it = sel[i];
      const base = i / sel.length, span = 1 / sel.length;
      const onProg = (stage, f) => {
        const w = { stretch: 0.6 * f, resample: 0.62, fx: 0.65, encode: 0.7 + 0.3 * f }[stage] ?? 0;
        $('fbar').style.width = ((base + span * w) * 100).toFixed(1) + '%';
        $('fStatus').textContent = `${i + 1}/${sel.length} 변환 중 · ${it.name} · ${Math.round(w * 100)}%`;
      };
      onProg('stretch', 0);
      const rendered = await ME.processChans(src.src44.map((c) => c.slice()), it.v, onProg);
      const chans = [rendered.getChannelData(0), rendered.getChannelData(1)];
      ME.normalizeChans(chans, it.v.normalize);
      const blob = await ME.encodeMp3(chans, rate, onProg);
      const url = URL.createObjectURL(blob); urls.push(url);
      const safe = it.name.replace(/[\\/:*?"<>|\s]+/g, '') || 'edit';
      let fname = `${src.name}_${safe}_${rate}k.mp3`;
      for (let k = 2; outs.some((o) => o.fname === fname); k++) fname = `${src.name}_${safe}_${k}_${rate}k.mp3`;
      outs.push({ fname, blob, it });
      $('finalList').insertAdjacentHTML('beforeend', `
        <article class="fcard">
          <p class="fname"><b>${esc(it.name)}</b><span>${esc(ME.summary(it.v))}</span></p>
          <audio controls src="${url}"></audio>
          <p class="meta">${esc(fname)} · ${ME.fmtTime(chans[0].length / ME.SR)} · ${(blob.size / 1048576).toFixed(2)} MB · ${rate} kbps</p>
          <a class="download" href="${url}" download="${esc(fname)}">MP3 저장</a>
        </article>`);
    }
    if (outs.length > 1) await makeZip(outs, src.name, rate);
    $('fbar').style.width = '100%';
    $('fStatus').textContent = `${sel.length}개 변환 완료 (${((performance.now() - t0) / 1000).toFixed(1)}초). ` +
      (outs.length > 1 ? 'ZIP으로 한 번에 받거나 각각 미리 듣고 저장하세요.' : '미리 듣고 저장하세요.');
  } catch (err) {
    console.error(err);
    $('fStatus').textContent = '변환 중 오류: ' + err.message;
  } finally {
    finalBusy = false; updateFinal();
  }
}
$('finalBtn').addEventListener('click', runFinal);

/* 여러 곡을 ZIP 하나로 묶기 (MP3는 이미 압축돼 있어 다시 압축하지 않고 담기만 함) */
async function makeZip(outs, srcName, rate) {
  if (!window.JSZip) return;
  $('fStatus').textContent = `ZIP으로 묶는 중… (${outs.length}개)`;
  const zip = new JSZip();
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const info = [
    'cnation Music Editor 변환 설정', '',
    `원본: ${srcName}`, `MP3 음질: ${rate}kbps`, `변환 날짜: ${stamp}`, '',
    ...outs.map((o, i) => `${i + 1}. ${o.fname}\n   조건: ${o.it.name}\n   설정: ${ME.summary(o.it.v)}`),
    '',
  ].join('\n');
  for (const o of outs) zip.file(o.fname, o.blob, { binary: true });
  zip.file('변환설정.txt', '\ufeff' + info);
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', mimeType: 'application/zip' });
  const url = URL.createObjectURL(blob); urls.push(url);
  const zname = `${srcName}_변환_${outs.length}곡_${rate}k.zip`;
  $('zipBox').innerHTML = `
    <a class="download zipdl" href="${url}" download="${esc(zname)}">📦 ${outs.length}곡 모두 ZIP으로 저장 · ${(blob.size / 1048576).toFixed(1)} MB</a>
    <p class="meta">${esc(zname)} — 각 조건의 MP3 ${outs.length}개와 변환 설정을 적은 ‘변환설정.txt’가 들어 있습니다.</p>`;
  $('zipBox').hidden = false;
}

/* ---------- 파일을 새로 불러왔을 때 ---------- */
document.addEventListener('me:loaded', () => {
  stopAll(); clips.clear();
  const D = dur();
  if (region.start + region.len > D) region.start = Math.min(30, D * 0.3);
  clampRegion(); drawRegion(); store.set('afx-region', region);
  $('addCart').disabled = false;
  $('cmpStatus').textContent = '';
  $('finalList').innerHTML = ''; $('fStatus').textContent = ''; $('fbar').style.width = '0';
  markStale(); renderCards();
});
window.addEventListener('resize', drawRegion);

/* 시작 */
document.body.dataset.tab = 'edit';
markStale(); renderCards(); updateDock();
}
