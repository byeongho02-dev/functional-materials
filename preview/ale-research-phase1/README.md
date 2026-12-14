# ALE Research Phase 1 화면 검토

모든 PNG는 실제 Chromium 브라우저 실행 캡처이다. VTK 렌더/제조사 이미지/실험 데이터 그래프가 아니다.

- `before-*`: main 6e9890c의 정지된 Concept 화면. 동일한 2 모형 s에서 PC/모바일 캡처.
- `concept-*`: 새 모드 버튼을 포함한 기존 Concept 화면.
- `research-*`: 같은 3D 모형을 정지하고 단위 입력/N/A/출처를 표시한 Research 화면.

1440×900, 1366×768, 1280×720, 390×844를 검사한다. PC는 전역 스크롤을 없애고 패널 안의 상세 설명을 스크롤하며, 모바일은 기존 세로 스택을 사용한다. 표시 입자는 기존 Concept 사건의 시각화이며 Research 수치 결과가 아니다.

실행: `npm ci`, `npm run dev:fab` 후 `/ale-v092-fab-preview.html`을 열고 헤더의 Research Mode를 선택한다. 정적 진입점은 `npm run build:fab:static`이 만든 `/ale-v092-fab.html`이며 `?mode=research`와 `?software=1`도 지원한다. 외부 CDN·실험 파일 전송이 없다. GitHub Pages 공개 배포는 수행하지 않았다.
