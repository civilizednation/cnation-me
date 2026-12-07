# cnation Music Editor

사이트: https://civilizednation.github.io/cnation-me/

MP3/WAV 파일에 피치, 템포, EQ, 리버브, 스테레오 폭을 적용하고 **44.1kHz 스테레오 MP3(64·128·192·256kbps)**로 내보내는 브라우저 편집기입니다. 처리는 모두 브라우저 안에서 일어나고 파일은 서버로 올라가지 않습니다.

## 기능
| 항목 | 범위 | 구현 |
|---|---|---|
| 피치 | −12 ~ +12 반음 | WSOLA 타임스트레치 + Catmull-Rom 리샘플 (길이 유지) |
| 템포 | 50 ~ 150% | WSOLA (음정 유지) |
| EQ | 저 120Hz / 중 1kHz / 고 8kHz, ±12dB | Web Audio BiquadFilter |
| 스테레오 폭 | 0 ~ 200% | Mid/Side 매트릭스 |
| 리버브 | 양 0~80%, 길이 0.3~6초 | 생성한 임펄스 응답 + ConvolverNode |
| 출력 | 볼륨 ±12dB, 피크 노멀라이즈 | −0.2 dBFS, 클리핑 방지 |
| MP3 음질 | 64 / 128 / 192 / 256 kbps | 변환 뒤 음질만 바꾸면 다시 인코딩 |

프리셋 19종(톤 · 공간 · 스타일 · 키·속도)을 제공하며 선택하면 설명이 표시됩니다. 앱을 다시 열면 항상 처음 상태로 시작하고, 제목 옆 "↺ 초기화" 버튼으로 실행 중에도 처음 상태로 돌아갈 수 있습니다.

## 비교 기능 (v1.1.0)
1. **구간 정하기** — 원본 파형의 노란 상자를 끌어 5~20초 비교 구간을 정합니다.
2. **비교함에 담기** — 프리셋이나 값을 정하고 "비교함에 담기" (최대 8개).
3. **비교 듣기** — 원본과 담은 조건들을 같은 구간으로 차례로 듣거나, 카드를 눌러 같은 위치에서 바로 바꿔 듣습니다. 음량 맞춰 듣기로 공정하게 비교합니다.
4. **최종 변환** — ♥로 고른 조건(최대 5개)만 곡 전체로 변환해 저장합니다. 2곡 이상이면 ZIP 하나로 받을 수 있습니다(변환설정.txt 포함).

## 구조
```
index.html        화면
style.css         스타일 (라이트/다크 모드)
js/app.js         파일 읽기, Web Audio 이펙트 렌더링, UI
js/version.js      앱 버전과 변경 이력 (새 버전은 HISTORY 맨 위에 추가)
js/compare.js      비교 기능 (구간 · 비교함 · 비교 재생 · 최종 변환)
js/worker.js      피치·템포(WSOLA)와 MP3 인코딩 (Web Worker)
icons/, favicon.ico, manifest.webmanifest  앱 아이콘
vendor/jszip.min.js JSZip 3.10.1 ZIP 생성 (MIT, vendor/JSZIP-LICENSE.md)
vendor/lame.min.js  lamejs 1.2.1 MP3 인코더 (LGPL, vendor/LAMEJS-LICENSE)
```

빌드 과정이 없는 정적 사이트입니다.

## 로컬 실행
Web Worker 때문에 `file://`로는 열리지 않습니다. 간단한 서버로 여세요.
```bash
python3 -m http.server 8000
# 또는 npx serve .
```

## 배포
`main` 브랜치에 푸시하면 GitHub Pages(Settings → Pages, `main` / root)로 자동 배포됩니다.

### Vercel로 배포하려면
1. 이 폴더를 GitHub 저장소에 푸시합니다.
2. Vercel에서 **New Project → 저장소 선택**, Framework Preset은 **Other**, Build Command와 Output Directory는 비워 둡니다.
3. Deploy를 누르면 끝입니다. (CLI: `npx vercel --prod`)

## 사용 범위
본인 저작물이나 사용 권리가 있는 음원을 창작 목적으로 편집하는 도구입니다.
