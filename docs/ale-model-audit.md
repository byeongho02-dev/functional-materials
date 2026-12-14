# ALE 계산 모델 감사 — Phase 1

기준 main: `6e9890c4af6f520b6209205b4f6380ed30bc47bb` (PR #22 병합 이후).
확인일: 2026-12-13. 기존 checkout을 보존하고 별도 worktree/브랜치에서 검사했다.

## 실제 실행 경로

| 경로 | 현재 역할 | 계산·렌더링 |
| --- | --- | --- |
| `index.html` → `ale-v092-fab.html` | 홈페이지의 현대 ALE | 아래 ES modules를 단일 HTML로 빌드 |
| `ale-v092-fab-preview.html` | 동일 모델의 개발용 진입점 | `src/fab3d/main.js`, Three 0.182.0, 소프트웨어 3D 대체 화면 |
| `src/fab3d/process.js`, `recipe.js` | 현대 Concept 모델 | 하나의 ProcessClock, 16 site, cycle/site/event ID 연계 |
| `src/fab3d/plasma.js`, `surface.js`, `software.js` | 기존 시각화 | 공정 사건을 읽으며 입자 예산이 반응 결과를 결정하지 않음 |
| `src/fab3d/vacuum-*` | 장비 진공 조작·인터록 | main/LL, TMP/Dry/독립 Rotary, 밸브·이송 조건 |
| `ale.html` | V0.6.4.2 레거시 별도 페이지 | inline script 4개, raw WebGL/Canvas, 표면 모형 |
| `sim-model.js`, `app.js` | 보관된 과거 모듈형 Concept 구현 | `window.ALEModel`; 현대 main과 레거시 `ale.html`이 이 파일을 import하지 않음 |

사용자 제시 함수명은 실제로 존재하지만 현대 배포 엔진과 동일하지 않다. 이번 작업은 현대 페이지에 모드를 연결하며 레거시 파일은 바꾸지 않는다.

## `sim-model.js` 분석

- `ConceptualPlasmaModel.evaluate()`: source power를 0–600 W로 제한하고 `power/600`을 radical/ion flux **index**로 사용한다. 보정 상태는 `conceptual-placeholder`다. 절대 flux 계산식이나 장비 측정값이 아니다.
- `estimateCoveragePct()`: `100 × 0.98 × [1 − exp(−0.44 × fluxIndex × time)]`. 시간은 0–20 s, flux index는 0–1. 형태는 포화 곡선이지만 0.44와 0.98은 교육용 상수이며 실제 sticking coefficient 또는 문헌 k_ads가 아니다.
- `prepareCycle()`: 기본 8×8 표면에서 coverage를 원자 수로 양자화한다. cycle/조건 기반 seeded 선택을 사용한다. 개질·흡착 플래그는 새 cycle 준비 때 지운다.
- 제거 개수는 `round(adsorbed × 0.16 × ENERGY_FACTORS[energy] × ionFluxIndex)`. 20/50/100 eV 표기의 가중치 0.35/0.68/1은 경험적 교육 상수다. 독립적인 측정 수율·IEDF 적분·미개질 기판 스퍼터링 모델이 아니다.
- `completeCycle()`: 제거 원자를 비활성화하고 나머지의 흡착·개질 플래그를 지운다. 원자 제거 형상·누적 깊이·history는 유지한다. FC 잔류 상태는 없다.
- `epcA = removed × (a³/8) / [cols × rows × (a²/2)]`, `a=5.431 Å`. 이는 Si 기준 격자 부피/면적에 교육용 제거 개수를 곱한 **기하학적 환산**이다. 단위가 Å여도 실험 보정 EPC 예측이 아니다. 누적 깊이는 이 값의 합이다.
- `reset()`은 원자·깊이·history·cycle을 초기화한다. 기존 clamp는 비유한 수치에 대한 연구용 엄격 검증기가 아니다. 이 경로는 보존하며 새 Research 검증기와 섞지 않는다.

## 현대 `process.js` / `recipe.js` 분석

기본 재료/가스는 Si/Cl₂이며 SiO₂/c-C₄F₈의 별도 개념 조합도 있다. source/flow/pressure/bias는 상대 지수이고, 단계 시간도 UI에서 모형 시간으로 표시한다. 기본 단계는 4/2/4/2 모형 s이다.

| 항목 | 구현 | 해석 한계 |
| --- | --- | --- |
| 흡착 dose | plasma ON일 때 adsorption 구간의 `source × flow × dt` | 실제 radical flux가 아님 |
| 흡착 사건 | site rank와 `1 − exp(−2 × adsDose)` 비교 | 공간분포·속도 계수는 가정 |
| 이온 공급 | plasma/bias ON activation 구간의 `source × dt` | 상대 dose; cm⁻² fluence 아님 |
| 상대 에너지 | `bias/(1+0.1 pressure)` | bias W/V/eV 환산식 아님 |
| 활성화/제거 | 상대 onset/complete, dose 포화, FC 접근성, 동일 site의 선행 사건 확인 | 보정 수율·실측 ALE window 아님 |
| 미개질 스퍼터링 | 별도 damage event와 상대 임계값/fluence 인자 | Si/Cl₂의 상대 임계 .65/1/1.7, oxide .8/1.15/1.9는 eV 아님 |
| EPC | `(modifiedCount + sputteredCount)/16` | 무차원 index, nm/cycle·단원자층 수 아님 |
| depth | cycle EPC index의 합 | 누적 상대 제거 index |
| FC film | `max(0, cycleFilmStart + .25 adsDose − erosionDose)` | 상대 inventory; nm 잔류막 실측값 아님 |
| gas residual | 공급 시 지수적 증가, purge 때 pumping에 따른 감소 | 상대 기상 잔류량 |

각 입사→흡착→이온입사→활성화→제거→배기 사건은 같은 cycle/site ID에 속한다. 소스/바이어스 전환은 앞으로 일어날 사건에 적용된다. Particle count/FPS/카메라는 결과를 바꾸지 않는다.

**현대 엔진은 이미 일부 cycle memory를 갖는다.** `_startCycle()`은 사건과 cycle dose를 초기화하지만, 다음 cycle의 `cycleFilmStart` 및 `cycleGasStart`에는 이전 상대 film/gas 상태가 전달된다. 전체 `reset()`은 모두 지운다. 따라서 “현재 엔진이 매 cycle 모든 표면 상태를 0으로 만든다”는 설명은 정확하지 않다. 연구용 FC 모델에서는 이 개념적 inventory와 별도로 단위·물질수지·잔류/총막 두께 정의를 정해야 한다.

## `ale.html` 별도 레거시

`indices()`는 source/flow/pressure에서 상대 Cl flux를 계산하고 `1 − exp(−.38 × exposure × clFlux)`로 32 site coverage를 정한다. source/Ar/pressure와 bias power에서 상대 ion dose·sheath·제거 개수를 계산한다. bias ≥75 W 부근의 시각적 sputter 분기는 실제 문헌 임계에너지가 아니다. `heightDrop`은 화면상 상대 높이이며 보정된 누적 nm가 아니다. 기존 Start/Pause/Reset과 WebGL 대체 렌더링을 그대로 보존한다.

## 증거 구분

1. **정성적 계산:** source/flux index, site rank, 포화/제거 가중치, 애니메이션 경로, 상대 FC inventory.
2. **물리 형태·표준 산술:** 지수 포화 형태, 격자 부피/면적, Å↔nm. 식의 형태/단위만으로 반응 계수·플라즈마 계산의 정확성을 보장하지 않는다.
3. **실험/논문 증거:** 새 `data/references.json`의 출처·조건·추출 위치별 문맥 기록. 현 Concept 계산의 fitted dataset이 아니며 공개 원문 전체/그림을 저장소에 복사하지 않는다.

## Phase 1 구현과 제한

`src/fab3d/research/`에 Recipe → provided plasma input → surface state contract → cycle solver gate → unavailable result → UI/JSON 경계를 만들었다. Three/DOM/ProcessClock을 연구 physics 모듈이 import하지 않는다. 기존 process/recipe/geometry/진공/학습 계산은 수정하지 않는다.

- 기본 Concept는 기존 화면·시계를 유지하며 정성/무차원 표기를 추가한다. Research 진입 시 공정 시계와 기존 `vacuum.running`을 함께 일시정지하고, 운전 계통도 버튼을 잠가 진행 중인 자동 배기/이송과 조건·사건을 유지한다. 돌아올 때 양쪽의 기존 실행 상태를 복구하되 기존 진공 인터록이 계속 우선한다. 진공 계산·frame 로직은 바꾸지 않는다.
- Research 입력은 모든 수치를 nullable로 관리한다. 명시적 0을 유지하며 결측은 null/Missing이다. 유한수·단위·정수 cycle·기하학적 bounds를 검사하고 잘못된 값을 조용히 clamp하지 않는다. 30 s는 Concept 시간 상한으로 잘리지 않는다.
- main/RGM source W, bias W, **부호 있는 bias V**, source/bias RF MHz, eV, flux/fluence를 따로 저장한다. W→절대 flux, V→eV 및 flux×time 추정은 하지 않는다.
- 표면 계약은 coverage, FC layer, modified interface, residual polymer, substrate depth를 구분하고 unknown은 null이다. 전달된 coverage 범위 밖/음의 polymer 상태는 거부한다. 아직 상태 진화식은 없다.
- Si 및 가스별 FC 모델은 `implemented=false`, `calibrated=false`. 지표는 N/A, cycles는 빈 배열이다. **Task 04의 파일이 있다는 것은 Phase 2/3 계산 모델이 구현됐다는 뜻이 아니다.**
- JSON 내보내기는 단위·모델 버전·비활성 이유·문헌 확인 수준·데이터 종류·출처를 보존한다. 입력은 메모리에만 있고 외부 전송/로컬 영구 저장은 하지 않는다. CSV·실험 비교·진단 입력·보정은 Phase 4이다.

## 문헌 확인 결과

13개 DOI 중 **원문 4 / 초록 8 / 서지 1**이다. Jung, Kang은 공개 XML/PDF, Koo/Kim은 DOI가 연결한 공식 KoreaScience 원문을 읽었다. JSSE 두 DOI는 Crossref에서 404였지만 공식 DOI 목적지의 citation metadata 및 PDF로 확인했으며 invalid DOI로 처리하지 않았다.

- Jung의 7 V와 0.11 nm/cycle, 5–30 s 비교를 구별한다. `0.11 × 40`은 산술이지 별도 측정값이 아니다.
  Figure 4 본문의 Cl₂ 압력 0.4 Pa와 Figure 6 본문의 4 Pa 표기 차이는 별도 기록했다. 40-cycle 조건을 같은 recipe로 임의 병합하지 않는다.
- Kang의 C₄H₂F₆는 읽은 원문에서 이성질체가 특정되지 않았다. source 40/300 W, bias 21 V 및 2/3 mTorr를 채널·단위별로 구별한다. Figure 4 본문 값은 문맥 정보만 등록했다.
- Koo는 bias RF 12.56/41.68/60 MHz와 duty를 비교한다. 60 MHz/30%의 초록·결론과 본문 근사 EPC 기술 차이는 기록하고 아직 benchmark를 만들지 않았다.
- Kim의 polymer sensor 원문은 **Si₃N₄** 실험이다. 5 W / 약 −24 V는 별도 입력이며 Δfrequency를 보정 없이 절대 radical density나 nm로 바꾸지 않는다.
- Vella의 전체 ROM 방정식은 미확보다. 초록의 MD/ROM energy window를 실측·보편적 문턱으로 채택하지 않았다. Sung의 고비점 PFC도 C₄H₂F₆ 계수로 전용하지 않는다. Feng은 서지만 확인되어 상세 적용을 보류한다.

숫자 문맥 기록에는 모두 `calibrationAllowed=false`, uncertainty unknown을 기록했다. graph digitization, 실행 benchmark, assumed reaction coefficient, 실험 CSV, fitted model은 **0개**다. Full-text verified는 원자료 확보·재현·데이터 사용 허가·모델 검증을 의미하지 않는다.

## 검증 기록

기준 수치 fixture: `tests/fixtures/ale-concept-baseline.json` (main 실행값, 실험값 아님).
모드·단위·결측·모델 gate·출처/JSON·입력 경계와 실제 브라우저 회귀를 추가한다. 최종 실행 결과·미실행 범위는 `docs/ale-research-phase1/RESULTS.md`에 구분해 기록한다. 연구 ODE 수치 안정성·실험 정확도·독립 validation은 구현 전이므로 통과했다고 주장하지 않는다.
