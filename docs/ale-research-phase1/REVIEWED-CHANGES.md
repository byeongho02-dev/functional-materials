# 기존 파일 변경의 범위

기준 main `6e9890c`의 306개 코드·자산·원본 학습/문서 경로를 `PRESERVATION.json`에 고정했다. 자동 생성되는 `preview/` 캡처만 제외한다. 과거 보존 manifest와 `approved-ale-display.cjs`는 변경하지 않았다.

기존 파일 예외 9개를 `CHANGES.json`에 정확한 전후 SHA-256으로 기록했다.

- `main.js`: Research 모듈 import, 기존 clock/vacuum/setPlaying 전달, controller 노출, 기존 pagehide dispose에 추가. frame/공정/3D/진공 계산은 그대로다. 모드 controller가 기존 vacuum.running 플래그를 저장/정지/복구한다.
- `style.css`: 기존 전체 바이트 뒤에 `.research-*` 규칙만 추가. 기존 Concept 스타일 prefix를 별도 검사한다.
- `ale-v092-fab.html`: 기존 빌더가 위 모듈·문헌 JSON·CSS를 로컬 inline으로 생성. 직접 편집하지 않는다.
- `AGENTS.md`: 현재 사용자 요청의 Phase 1 범위를 우선하는 새 작업 항목만 추가.
- 보존 검사 4개: 과거 기대 해시에 새 Phase 1의 정확한 예외 목록을 합성. 사례/학습/모델 검사 본문과 과거 해시는 유지한다.
- `validate-fab-preview.yml`: 문헌 데이터 경로도 같은 CI를 실행하도록 추가하고 새 PC/모바일 캡처를 artifact에 포함.

`approved-research-foundation.cjs`는 위 목록 외의 경로를 override할 수 없다. 새 보존 검사는 학습 자료, legacy, process/recipe/plasma/surface, chamber/cameras/software, vacuum 모델/geometry, lockfile, 과거 검사 및 문서를 전체 기준과 비교한다. 승인된 스타일도 기존 prefix는 동일해야 한다. 변경한 기준을 숨기거나 이전 보존 기준을 자동 갱신하지 않았다.

정량 연구 모델은 전부 비활성이다. 기존 index를 nm로 바꾸는 예외, 원자료·실험값 생성, 데이터 피팅, 반응/진공 인터록 수정은 없다. 본 검토 예외는 새로운 연구 결과의 과학적 validation을 뜻하지 않는다.
