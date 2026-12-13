# Phase 1 결과 및 검증 범위

기준 main: `6e9890c4af6f520b6209205b4f6380ed30bc47bb`. 구현 head: `1dcda7d98cfa08e1e895c6253a4dfb1976bc21c1`. Draft PR: https://github.com/byeongho02-dev/functional-materials/pull/23

## 구현 완료

- Task 01: 실제 배포/레거시 경로, source/흡착/활성화/EPC/상태 초기화 및 정성·물리 형태·실험 근거 구분. 상세: `../ale-model-audit.md`.
- Task 02: 기본 Concept 보존, Research 입력·상태/결과 N/A·비교 빈 상태·모델/문헌 펼침·로컬 JSON 내보내기. 공정 시계와 장비 실행 플래그 저장/일시정지/복구.
- Task 03: 13개 DOI, 전 저자/연도/제목/링크/재료/가스/조건/요약/적용 항목/확인 수준/추출 위치/권한. 원문 4, 초록 8, 서지 1. 확인 수준과 데이터 종류를 분리한다.
- Task 04: 물리 단위 recipe/validation, provided-input plasma adapter, surface state, Si/FC model contracts, cycle solver gate, 결과/출처 export. 렌더링·DOM·통신과 분리.

Research **정량 모델/ODE/수율/피팅은 미구현**이다. 기존 상대 EPC를 nm로 전환하지 않는다. 활성 계산·계수·실험/그래프 데이터셋은 0개이고 모든 예측 지표는 null/N/A이다. Phase 2–5와 선행 관계는 `../research-roadmap.md`에 기록했다.

## 변경 파일

| 파일/영역 | 변경 목적 |
| --- | --- |
| `src/fab3d/main.js` | 기존 clock/vacuum/재생 콜백 전달·UI controller 수명 관리만 연결 |
| `src/fab3d/style.css` | 기존 전체 스타일 뒤에 격리된 Research 규칙 추가 |
| `src/fab3d/research/research-ui.js` | 모드·조건·비활성 결과·문헌·로컬 내보내기 |
| `src/fab3d/research/schema.js` | 단위/nullable 입력/버전 |
| `src/fab3d/research/physics/*.js` (6개) | 검증·단위·어댑터·초기 표면 상태·모델 계약·예측 gate |
| `src/fab3d/research/references.js`, `export.js` | 출처 연결과 provenance 보존 export |
| `data/references.json`, `data/benchmarks/README.md` | 문헌 검증 기록 및 데이터 부재/등록 조건 |
| `ale-v092-fab.html` | 기존 builder가 생성한 단일 정적 파일 |
| `tests/fixtures/ale-concept-baseline.json` | main의 실제 Concept 계산 기준 (측정 데이터 아님) |
| `tests/fab3d/research*.test.mjs`, `research.spec.cjs`, `tests/pages/research-static.spec.cjs` | 기존 수치·경계·모드·프라이버시·PC/모바일·fallback·정적 경로 검증 |
| 기존 보존 검사 4개 + `tests/approved-research-foundation.cjs` | 9개 명시적 파일 수정만 허용하는 전후 해시 합성 |
| `.github/workflows/validate-fab-preview.yml` | 문헌/보존 기록도 CI trigger, 새 캡처 artifact |
| `AGENTS.md`, 감사·로드맵·진행/검토/결과 문서 | 현재 범위·제한·체크리스트·검증 근거 |
| `preview/ale-research-phase1/` | 실제 브라우저 전후 PC/모바일 캡처 |

`physics/` 파일은 validation, plasma-adapter, surface-state, si-cl2-model, sio2-fc-model, cycle-solver이다. 패키지·lockfile·프레임워크는 변경하지 않았다.

## 직접 실행 검사 — 최종 결과

- 기존 기준 모델 59/59 및 기준 Vite 빌드 성공.
- 최종 모델 74/74 통과 (기존 59 + 연구/기준 13 + 보존 2).
- 기존 legacy `node tests/sim-model.test.js` 통과.
- 학습 모델: MOF 92,353 + 수소 48,858 + 1–3강 252,819 = 394,030 assertions, Node test 31개 통과. 선택적 Linkedom DOM suite는 설치되지 않아 실행하지 않았다. 실제 DOM은 Chromium 브라우저 검사로 확인한다.
- 정적 구조/inline JS/홈페이지 경로 3/3 통과.
- 신규 모드 왕복·단위·export·4해상도·fallback 집중 검사를 실행했고, 추가한 진공 자동 운전 정지/복구 1/1 통과.
- Vite/standalone static 빌드 성공. 기존 번들 크기 경고는 남아 있다. 대규모 최적화는 이번 범위가 아니다.
- 표준 명령의 최종 ALE 브라우저 **46/46**, Pages 브라우저 **69/69** 통과. 두 실행 모두 failure/flaky/skip 0. 각각 약 15.0분/15.5분(소프트웨어 GPU 환경).
- CI helper/fixture trigger 추가 후 보존 검사 16/16 통과. `git diff --check` 및 정적 생성물 일치 확인.
- PC 1440×900 / 1366×768 / 1280×720과 모바일 390×844에서 Concept/Research 배치 확인. WebGL 컨텍스트 손실·WebGL 미지원 대체 화면·JS page exception·Pages 하위 경로 검사 통과.

로컬 Node 24, 시스템 Chromium/SwiftShader를 사용한다. 최종 통합 실행은 저장소의 표준 `npm run test:fab:browser` 및 `npm run test:pages` 명령이다 (`FAB_CHROMIUM_PATH=/usr/bin/chromium`). 중간의 ignored local wrapper 시험은 cwd/서버 재사용/결과 경로만 바꾸었으며 해당 실행은 최종 통과 집계에서 제외한다. assertion/testMatch/viewport/timeout/테스트 내용은 완화하지 않았다. CI는 Node 22와 고정 Playwright의 기본 설정을 사용한다.

## GitHub CI — 실제 완료 결과

구현 커밋 `1dcda7d98cfa08e1e895c6253a4dfb1976bc21c1`의 [Validate isolated ICP preview](https://github.com/byeongho02-dev/functional-materials/actions/runs/49149296983)가 성공했다. 로그에서 모델 74/74, ALE 브라우저 46/46, Pages 브라우저 69/69, 학습 모델 및 정적 생성물 일치를 확인했다. 별도 [Validate static site](https://github.com/byeongho02-dev/functional-materials/actions/runs/49149296986)도 성공했다.

CI만으로 확인한 추가 환경은 Node 22와 CI의 고정 Playwright Chromium이다. 로컬 Node 24/시스템 Chromium 실행과 구분한다. 이후 변경은 문서·캡처 및 CI의 helper/fixture 경로 trigger이며 앱 runtime은 위 구현 커밋과 동일하다.

## 발견 및 수정

- 초기 연결의 JSON 상대 경로 오류를 수정했다. 단위 변환 검사는 IEEE-754 표현 오차만 허용하도록 바로잡았다.
- 신규 지표의 공통 data-metric 이름이 기존 네 지표와 섞이는 검사를 발견하여 data-research-metric으로 격리했다.
- Research에서 공정만 멈추면 진공 자동 시퀀스가 계속되는 것을 실제 재현했다 (LL 압력이 내려가고 sequence가 진행). 기존 vacuum.running 플래그도 저장/정지/복구하고 Research 동안 운전 계통도 버튼을 잠갔다. 진공 방정식/인터록/frame 코드는 변경하지 않았다.
- 재실행 도중의 포트 충돌, 임시 Pages 설정 cwd 오류는 로컬 실행 환경 문제로 별도 기록했고 완료 검사로 집계하지 않는다. 중단된 이전 실행도 통과로 집계하지 않는다.

## 보존 및 미완료

306개 baseline 경로를 검사한다. 명시적 수정 9개 외에는 학습 6테마/1–3강/공통 자산, legacy ALE, 현대 process/recipe/plasma/surface/geometry/cameras/software, 진공 계산/인터록/이송 및 패키지가 바이트 단위로 동일하다. 기존 checker의 원본 manifest도 유지했다.

아직 하지 않은 것은 Si/FC 물리 solver, k_ads/수율/잔류막 계수 보정, 연구용 EPC·선택비·총시간·cycle history, CSV/실험 그래프/피팅/진단 연계, dt 수렴/독립 validation/오차 예측이다. Phase 2 이후 범위이며 확인된 계수·원자료 없이 생성하지 않았다. 현재 검사 통과는 연구 정량 정확도 검증을 의미하지 않는다.

다음 선행 조건: Vella 전체 ROM 등 미확보 원문, Jung/Koo 조건별 원자료/표기 차이 확인, 대전대학교 SiO2/C4H2F6·C4F6의 이성질체/recipe/초기·최종 두께·불확실성·검출한계·사용 권한. Calibration/validation을 Recipe/Experiment ID로 분리하고 물질수지를 정의한 뒤 Phase 2→3을 진행한다. 비공개 데이터는 공개 저장소/외부 서비스에 보내지 않는다.

main 병합·GitHub Pages 공개 배포는 수행하지 않았다.
