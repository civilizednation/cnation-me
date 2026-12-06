/* 무거운 DSP(피치/템포)와 MP3 인코딩을 메인 스레드 밖에서 처리하는 Web Worker */
importScripts('../vendor/lame.min.js');

const post = (type, data, transfer) => self.postMessage({ type, ...data }, transfer || []);

/* ---------------- WSOLA 타임 스트레치 ----------------
 * stretch > 1 이면 길어짐(느려짐), < 1 이면 짧아짐(빨라짐). 음정은 그대로.
 * 모든 채널에 같은 정렬 오프셋을 써서 스테레오 이미지가 흔들리지 않게 한다. */
function wsola(channels, stretch, onProgress) {
  const N = 2048;              // 프레임 길이
  const Hs = N / 2;            // 출력 홉 (Hann 50% 오버랩 → 합이 1)
  const Ha = Hs / stretch;     // 입력 홉
  const tol = 512;             // 정렬 탐색 범위(±샘플)
  const len = channels[0].length;
  const outLen = Math.ceil(len * stretch) + N;
  const out = channels.map(() => new Float32Array(outLen));

  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);

  // 정렬 계산용 모노 믹스
  const mono = new Float32Array(len);
  for (const ch of channels) for (let i = 0; i < len; i++) mono[i] += ch[i] / channels.length;
  const at = (i) => (i >= 0 && i < len ? mono[i] : 0);

  const corr = (a, b, step) => {
    let s = 0;
    for (let i = 0; i < N; i += step) s += at(a + i) * at(b + i);
    return s;
  };

  const frames = Math.floor((outLen - N) / Hs);
  let prevIn = 0;
  for (let k = 0; k < frames; k++) {
    const nominal = Math.round(k * Ha);
    let pos = nominal;
    if (k > 0) {
      const target = prevIn + Hs; // 이전 프레임의 자연스러운 다음 위치
      let best = -Infinity, bestD = 0;
      for (let d = -tol; d <= tol; d += 8) {        // 거친 탐색
        const c = corr(target, nominal + d, 8);
        if (c > best) { best = c; bestD = d; }
      }
      const lo = bestD - 8, hi = bestD + 8;
      for (let d = lo; d <= hi; d++) {               // 정밀 탐색
        const c = corr(target, nominal + d, 4);
        if (c > best) { best = c; bestD = d; }
      }
      pos = nominal + bestD;
    }
    if (pos >= len) break;
    const o = k * Hs;
    for (let c = 0; c < channels.length; c++) {
      const src = channels[c], dst = out[c];
      for (let i = 0; i < N; i++) {
        const j = pos + i;
        if (j >= 0 && j < len) dst[o + i] += src[j] * win[i];
      }
    }
    prevIn = pos;
    if (k % 200 === 0) onProgress(k / frames);
  }
  const finalLen = Math.min(outLen, Math.round(len * stretch));
  return out.map((ch) => ch.subarray(0, finalLen).slice());
}

/* Catmull-Rom 보간 리샘플링: rate > 1 이면 빨리 읽음(음정↑, 길이↓) */
function resample(ch, rate) {
  const outLen = Math.floor(ch.length / rate);
  const out = new Float32Array(outLen);
  const n = ch.length;
  const g = (i) => ch[i < 0 ? 0 : i >= n ? n - 1 : i];
  for (let i = 0; i < outLen; i++) {
    const x = i * rate, i1 = Math.floor(x), t = x - i1;
    const p0 = g(i1 - 1), p1 = g(i1), p2 = g(i1 + 1), p3 = g(i1 + 2);
    out[i] = p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  }
  return out;
}

/* 리샘플 전 간단한 로우패스(음정을 올릴 때 에일리어싱 완화) */
function lowpass(ch, cutoffRatio) {
  // 2차 버터워스 바이쿼드, cutoffRatio = fc / fs
  const w = 2 * Math.PI * cutoffRatio, cw = Math.cos(w), sw = Math.sin(w);
  const alpha = sw / Math.SQRT2;
  const a0 = 1 + alpha;
  const b0 = (1 - cw) / 2 / a0, b1 = (1 - cw) / a0, b2 = b0;
  const a1 = (-2 * cw) / a0, a2 = (1 - alpha) / a0;
  const out = new Float32Array(ch.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < ch.length; i++) {
    const x = ch[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    out[i] = y; x2 = x1; x1 = x; y2 = y1; y1 = y;
  }
  return out;
}

function pitchTempo(channels, semitones, tempo) {
  const p = Math.pow(2, semitones / 12);   // 음정 비율
  const stretch = p / tempo;               // 먼저 이만큼 늘리고
  let chs = channels;
  if (Math.abs(stretch - 1) > 1e-4) {
    chs = wsola(chs, stretch, (f) => post('progress', { stage: 'stretch', value: f }));
  }
  if (Math.abs(p - 1) > 1e-4) {            // p 배속으로 읽어 음정 이동
    post('progress', { stage: 'resample', value: 0 });
    chs = chs.map((c) => resample(p > 1 ? lowpass(lowpass(c, 0.45 / p), 0.45 / p) : c, p));
  }
  return chs;
}

/* ---------------- MP3 인코딩 (lamejs) ---------------- */
function toInt16(f) {
  const o = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const s = Math.max(-1, Math.min(1, f[i]));
    o[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return o;
}

function encodeMp3(channels, sampleRate, kbps) {
  const nch = Math.min(2, channels.length);
  const enc = new lamejs.Mp3Encoder(nch, sampleRate, kbps);
  const L = toInt16(channels[0]);
  const R = nch > 1 ? toInt16(channels[1]) : null;
  const block = 1152, parts = [];
  for (let i = 0; i < L.length; i += block) {
    const l = L.subarray(i, i + block);
    const buf = R ? enc.encodeBuffer(l, R.subarray(i, i + block)) : enc.encodeBuffer(l);
    if (buf.length) parts.push(new Uint8Array(buf));
    if ((i / block) % 400 === 0) post('progress', { stage: 'encode', value: i / L.length });
  }
  const end = enc.flush();
  if (end.length) parts.push(new Uint8Array(end));
  return new Blob(parts, { type: 'audio/mpeg' });
}

self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.type === 'pitchTempo') {
      const out = pitchTempo(m.channels, m.semitones, m.tempo);
      post('pitchTempoDone', { channels: out }, out.map((c) => c.buffer));
    } else if (m.type === 'encode') {
      const blob = encodeMp3(m.channels, m.sampleRate, m.kbps);
      post('encodeDone', { blob });
    }
  } catch (err) {
    post('error', { message: String(err && err.message || err) });
  }
};
