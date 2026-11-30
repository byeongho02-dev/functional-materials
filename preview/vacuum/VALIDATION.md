# Vacuum / Load Lock validation

검증 날짜: 2026-11-30 (Asia/Seoul).
캡처는 이 구현을 Chromium 156.0.8078.79에서 실행한 실제 브라우저 화면입니다.
외부 컨셉 렌더링이나 제조사 이미지를 캡처로 사용하지 않았습니다.

| 로컬 검사 | 결과 |
| --- | --- |
| npm run test:fab:model | 23/23 통과 |
| 전체 ALE/장비 브라우저 회귀 | 20/20 통과 |
| 추가 태블릿 조건을 포함한 최종 반응형 검사 | 7/7 통과 |
| 게시용 HTML의 홈페이지/모바일/대체 화면/진공 deep link | 4/4 통과 |
| 게시용 HTML 구조 및 JavaScript 구문 | 2/2 통과 |
| 기존 ALE 및 학습 자료 모델 | 통과 |

태블릿 1024×768 / 768×1024 두 경우를 최종 반응형 검사에 추가했으므로,
현재 전체 fab 브라우저 suite는 22개입니다. GitHub Actions에서 전체 suite와
학습 페이지 회귀를 함께 실행합니다. 선택적인 Linkedom 검사는 로컬에 해당
패키지가 없어 건너뛰었으며 실제 페이지 DOM은 Chromium에서 검사했습니다.

- PC 1366×768, 1440×900, 1280×720: 문서 전체 세로·가로 넘침 없음.
- 모바일 390×844, 360×800 및 태블릿: 세로 스택, 가로 넘침과 장치 기호 잘림 없음.
- 전체 배기 → Main에서 LL 이송 → 격리·벤트 → 반출 → W002 반입 →
  LL 배기 → Main 복귀 → 수동 RF/공정 재시작을 실제 버튼으로 확인.
- 거부한 밸브 명령, TMP 감속 중 backing 유지, 진공 조건 미충족 시 RF/ALE 차단 확인.
- 계통도 키보드 제어, 3D 회전·절개·도어 기구 동작, WebGL 미지원 대체 화면 확인.
- 테스트의 JavaScript page exception은 0개. 게시 entry의 외부 자산 요청은 0개.
- 기존 ale.html과 홈페이지 학습 콘텐츠 변경 없음.

render-report.json의 FPS는 SwiftShader를 사용하는 로컬 Chromium 관찰값입니다.
WebGL API를 사용하는 소프트웨어 래스터라이저이며 실제 GPU 성능 보장이 아닙니다.
equipment-software 이미지들은 WebGL 자체를 사용할 수 없는 경우의 Canvas 2D
CPU 투영 대체 화면으로, WebGL 캡처와 구분했습니다.

압력·시간·기구 크기·인터록 기준은 교육용 가정입니다.
모델의 범위와 조작법은 ../../docs/fab3d/VACUUM.md에 설명합니다.
