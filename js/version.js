/* 앱 버전과 변경 이력. 새 버전을 낼 때는 HISTORY 맨 위에 항목을 추가하세요. */
{
const HISTORY = [
  {
    version: '1.0.0',
    date: '2026-12-07',
    notes: [
      'MP3 · WAV 파일 불러오기 (끌어다 놓기 또는 선택), 원본 파형과 미리듣기',
      '피치 ±12반음 (길이 유지), 템포 50~150% (음정 유지)',
      '3밴드 EQ (저음 120Hz · 중음 1kHz · 고음 8kHz, ±12dB)',
      '스테레오 폭 0~200%, 리버브 양 · 길이 조절',
      '볼륨 조절과 피크 노멀라이즈 (−0.2 dBFS), 찌그러짐(클리핑) 방지',
      'MP3 음질 선택 64 · 128 · 192 · 256kbps, 변환 뒤 음질만 바꾸면 빠르게 다시 인코딩',
      '프리셋 19종 (톤 · 공간 · 스타일 · 키·속도), 선택 시 설명 표시',
      '슬라이더 −/+ 버튼 미세 조정 (길게 누르면 연속), 더블클릭으로 기본값 복귀',
      '피크 노멀라이즈 도움말 (?)',
      '결과 파형 · 미리듣기 · 저장, 마지막 설정 기억',
      '브라우저 안에서만 처리 (파일이 서버로 올라가지 않음)',
      '앱 아이콘, 홈 화면에 추가 지원, 라이트 · 다크 모드, 모바일 화면 대응',
    ],
  },
];

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cur = HISTORY[0];
const btn = document.getElementById('revBtn');
const dlg = document.getElementById('revDialog');
document.getElementById('appVersion').textContent = 'version ' + cur.version;
document.getElementById('revHistory').innerHTML = HISTORY.map((h) => `
  <section class="rev">
    <h3>v${esc(h.version)} <time datetime="${esc(h.date)}">${esc(h.date)}</time></h3>
    <ul>${h.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
  </section>`).join('');

const open = () => {
  document.documentElement.classList.add('modal-open');
  if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  dlg.querySelector('.rev-body').scrollTop = 0;
};
const close = () => { if (dlg.close) dlg.close(); else { dlg.removeAttribute('open'); onClose(); } };
const onClose = () => { document.documentElement.classList.remove('modal-open'); btn.focus(); };
btn.addEventListener('click', open);
document.getElementById('revClose').addEventListener('click', close);
document.getElementById('revClose2').addEventListener('click', close);
dlg.addEventListener('close', onClose);
// 창 바깥(어두운 배경)을 눌러도 닫힘
dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
}
