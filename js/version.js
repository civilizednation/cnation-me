/* 앱 버전과 변경 이력. 새 버전을 낼 때는 HISTORY 맨 위에 항목을 추가하세요. */
{
const HISTORY = [
  {
    version: '1.3.0',
    date: '2026-12-07',
    notes: [
      '앱을 다시 열면 항상 처음 상태로 시작 — 이전에 담은 비교함 · ♥ 선택 · 비교 구간 · 조절 값 · 프리셋 선택을 남기지 않음',
      '제목 옆에 "↺ 초기화" 버튼 추가 — 두 번 눌러 확인하면 불러온 파일 · 비교함 · 설정 · 변환 결과를 모두 지우고 처음 상태로 돌아감',
      '프리셋의 "초기화" 버튼 이름을 "값 초기화"로 변경 (조절 값만 기본값으로 되돌림)',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-07',
    notes: [
      '최종 변환에서 2곡 이상 변환하면 ZIP 파일 하나로 한 번에 저장 (예: 곡명_변환_3곡_128k.zip)',
      'ZIP 안에 각 조건의 MP3와 원본 · 음질 · 조건별 설정을 적은 ‘변환설정.txt’ 포함',
      '조건 이름이 같아도 파일명이 겹치지 않도록 자동으로 번호 추가',
    ],
  },
  {
    version: '1.1.2',
    date: '2026-12-07',
    notes: [
      '화면 위 고정 탭 줄에 "🧺 담기" 버튼 추가 — 스크롤 위치와 상관없이 언제든 지금 설정을 비교함에 담기 (비교 탭에서는 숨김)',
    ],
  },
  {
    version: '1.1.1',
    date: '2026-12-07',
    notes: [
      '편집 탭 아래쪽을 두 가지 방법으로 정리 — ① 바로 변환(구간 비교 없이 현재 설정으로 곡 전체 변환 · 저장)을 기본 버튼으로, ② 여러 조건 비교해서 고르기(비교함 담기)를 그 아래에 배치',
      '휴대폰에서 바로 변환이 끝나면 결과(미리듣기 · 저장) 영역으로 자동 이동',
      '비교 구간에 "비교 기능에서만 사용" 안내 추가',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-07',
    notes: [
      '비교 기능 추가 — 여러 조건을 비교함(장바구니)에 담아 같은 구간으로 비교해 듣고, 마음에 드는 조건으로만 곡 전체를 변환',
      '비교 구간 정하기 — 원본 파형의 노란 상자를 끌거나 눌러서 이동, 길이 5 · 10 · 15 · 20초, −1초 · +1초 미세 이동, 구간만 미리 듣기',
      '비교함 담기 — 프리셋 이름 또는 "내 설정 N"으로 자동 이름, 바뀐 값 요약 표시, 같은 조건 중복 방지, 최대 8개, 이름 바꾸기 · 복제 · 삭제 · 편집에 불러오기',
      '비교 듣기 — 원본을 기준으로 자동 포함, 원본 → A → B … 자동 순회, 카드를 누르면 같은 위치에서 바로 전환(템포가 달라도 곡의 같은 지점)',
      '음량 맞춰 듣기 — 조건마다 체감 크기를 같게 맞춰 공정하게 비교 (최종 파일에는 영향 없음)',
      '♥로 고른 조건(최대 5개)을 64~256kbps MP3로 곡 전체 변환, 조건별 미리듣기와 저장 (파일명에 조건 이름 포함)',
      '편집 · 비교 탭과 하단 고정 바(비교함 개수 / 선택 개수) 추가, 비교함과 구간은 다음에 열 때도 기억',
    ],
  },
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
