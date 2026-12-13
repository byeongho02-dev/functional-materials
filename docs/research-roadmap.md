# ALE 연구 모델 로드맵

현재 범위: Phase 1 Task 01–04. 기존 Concept 모델은 교육용이며 Research 정량 예측은 비활성이다. 모델은 렌더링 입자 수/속도와 독립이어야 한다. 다음 체크는 구현과 검증이 모두 끝난 경우에만 완료한다.

## Phase 1 — 연구 기반

- [x] Task 01 구조/계산 감사와 Concept 수치 기준: `ale-model-audit.md`, baseline fixture
- [x] Task 02 Concept 기본값과 Research 입력/비활성 결과/출처·JSON 경계
- [x] Task 03 13개 DOI 및 확인 수준·조건·권한·추출 위치 등록 (원문 4 / 초록 8 / 서지 1)
- [x] Task 04 unitful recipe, provided plasma adapter, surface-state/model/cycle-solver **계약** 분리
- [x] 통합 검사·최종 화면·결과 보고 확정: `ale-research-phase1/RESULTS.md`

수치 모델·CSV·피팅·진단·연구 그래프는 아직 구현되지 않았다. 문헌 표의 조건은 calibration 데이터셋이 아니다. 입력 초기값은 null이며 정량 결과는 N/A이다.

## Phase 2 — Si/Cl₂/Ar 기준 모델

선행 조건: Jung/Koo 조건별 원자료·오차·사용 권한 확인, Vella 전체 ROM 원문 확보 또는 독립 유효 모델의 명시적 정의. PolySi/SOI와 Si(100) 기준의 범위를 구별한다.

- [ ] **Task 05 흡착:** `dθ/dt=k_ads(1−θ)`의 유효 Langmuir 모델. θ₀ 반영, 0 radical/0 time, 0≤θ≤1, 포화·시간 간격 수렴 확인. k_ads 단위 s⁻¹, 출처/보정 상태 기록. 30 s/5 s 비교를 6배 k_ads로 확정하지 않는다. Vella 전체 ROM 구현으로 부르지 않는다.
- [ ] **Task 06 제거:** 개질층 제거와 비개질 기판 sputter를 분리. 에너지별 수율과 유효 범위, 임계값·fluence 및 IEDF 정규화/적분 인터페이스 정의. 7 V를 7 eV나 보편적 threshold로 바꾸지 않는다. Bias power·voltage·energy 관계는 장비별 보정 없이는 활성화하지 않는다.
- [ ] **Task 07 cycle solver:** cycle별 EPC·평균·누적 substrate depth·상태 history·총시간. 물질수지, nm/Å, 0 time/flux, dt 수렴, deterministic inputs/version 검증. 렌더링 budget/FPS가 수치를 바꾸지 않는 어댑터만 연결한다.
- [ ] **Task 08 window/synergy:** 물질/조건별 incomplete/window/sputter 경계 데이터 확보. 동일 조건 full/adsorption-only/activation-only가 있을 때만 synergy; 분모≈0 또는 데이터 부족은 N/A. 단일 EPC로 자기제한 입증 금지; adsorption/activation saturation과 반복 cycle 안정성 필요.
- [ ] **Task 09 benchmarks:** Jung의 RGM·시간·bias V·cycle·EPC, Koo의 RF frequency/duty/IEDF/EPC를 Figure/Table/Page로 매칭. Koo의 60 MHz/30% 본문/초록 근사 수치 차이 확인. `0.11×40=4.4 nm`는 derived 산술로만 분류. 실험점·digitized 기호·모델선을 분리한다.

의존: 05+06 → 07 → 08; 09의 검증 가능한 데이터는 05/06 보정과 07/08 검증을 모두 선행한다. 동일 dataset으로 보정과 독립 validation을 주장하지 않는다.

## Phase 3 — 핵심 SiO₂/저-GWP FC

선행 조건: Phase 2 solver/단위 경계 검증; 대전대학교 실험 조건·이성질체·원자료·초기/최종 두께·uncertainty·공개 범위 제공. Kang의 C₄H₂F₆를 임의 이성질체로 배정하지 않는다. Si 기준 계수를 FC에 복사하지 않는다.

- [ ] **Task 10 SiO₂/C₄H₂F₆/Ar:** 증착·흡착/개질계면/Ar activation/폴리머 제거/기판 제거를 구분하는 별도 반응식. Kang 조건으로 보정할 데이터셋 확보. source와 RGM power 및 압력/유량 구분.
- [ ] **Task 11 cycle memory:** coverage, FC layer, modified interface, residual polymer, substrate depth의 단위·물질수지·상호관계 정의. 총 FC와 잔류 polymer를 이중 합산하지 않는다. `residual(n+1)=residual(n)+deposition−removal`, 비음수·초기상태 전달 검증. Wang/Proshina 전체 반응표·계수는 원문 검증 전 전용 금지.
- [ ] **Task 12 경쟁:** substrate etch와 net surface recession(etch−deposition)의 서로 다른 지표 정의. etch 양수/순증착 음수 부호를 유지한다. 초기/정상 cycle·drift·cleaning step 인터페이스. 음의 실험 EPC 삭제 금지. 두께 임계 하나만으로 etch-stop 확정 금지.
- [ ] **Task 13 가스:** C₄H₂F₆-iso/E/Z, C₄F₆, C₄F₈, CHF₃ 각각의 데이터·분해종·계수/범위/버전/출처. 없는 조합은 미보정으로 잠그고 fallback 수율 금지.
- [ ] **Task 14 선택비:** SiO₂/Si₃N₄ 각자의 polymer state·EPC, 동일 recipe에서 비교. SiO₂/Mask는 별도 지표. 분모가 0 또는 검출한계 이하이면 N/A/limit 표기 규칙; Infinity·임의 높은 선택비 금지.

의존: 10+13의 재료/가스별 데이터 → 11 → 12; 14는 두 물질의 10/11 검증과 검출한계 확보 후 진행한다.

## Phase 4 — 실험 연계·검증

선행 조건: 실제 데이터와 사용 동의·측정 불확실성/검출한계, Phase 2/3 solver와 모델 버전. 공개 저장소에는 비공개 연구실 데이터를 넣지 않는다.

- [ ] **Task 15 CSV:** Experiment/Recipe ID, material/gas, source/bias W/V, pressure/flow, ads/activation time, cycles, initial/final thickness, EPC, uncertainty, reference/source. 결측은 Missing/N/A, 임의 보간·대체 금지. 기본 브라우저 메모리 처리·명시적 로컬 내보내기; fetch/upload/analytics에 데이터 전송 금지.
- [ ] **Task 16 비교:** ads time–coverage/EPC, energy 또는 bias V–EPC(축 분리), cycle–EPC/depth/polymer, measured–simulated EPC. 모델·조건·단위·출처 및 error bars 표시. 데이터가 없으면 빈 상태; illustrative/synthetic는 별도 표시하며 실험과 섞지 않는다.
- [ ] **Task 17 calibration/validation:** Recipe 또는 Experiment ID별 분리, 중복/leakage 방지. Phase 1의 ID overlap 함수는 guard일 뿐 피팅 구현이 아니다. 계수·범위·dataset ID·모델 버전 기록, MAE/RMSE/bias·trend/drift/saturation/selectivity error. 피팅 성공과 독립 예측 평가 구별.
- [ ] **Task 18 diagnostics:** OES/QMS/IEDF/XPS/ellipsometer/QCM/polymer sensor의 단위/정규화/시간·조건·provenance 계약. 보정이 있을 때만 상태에 연결. OES intensity→radical density, QMS signal→species concentration, sensor Hz→nm를 직접 환산하지 않는다. 불완전한 진단으로 절대량 계산 금지.
- [ ] **Task 19 불확실성:** 계수·입력 perturbation, 실험 오차, 적용/보정 범위·외삽 경고, deterministic replay/version. solver dt 수렴과 파라미터 민감도를 구별한다.

의존: 15 → ID별 split → 17; 16은 유효 비교 데이터와 solver 후; 18은 별도 진단 보정 후; 19는 식별된 계수/uncertainty와 독립 validation 후 진행한다.

## Phase 5 — 장기 확장 (현재 구현 금지)

아래는 Si/SiO₂ 기본 물리 모델과 독립 실험 검증 이후에만 진행한다.

- [ ] Parameter sweep / ALE window 탐색
- [ ] EPC–총시간 / 선택비–생산성 비교
- [ ] BF₃ 전용 반응 가설·실험 데이터·별도 모델 (FC에서 C 변수 삭제로 대체 금지)
- [ ] 2D pattern / top CD / 깊이 분석 및 범위 검증
- [ ] AI/Bayesian optimization의 실험 설계·불확실성·외삽 제한 검토

CFD/PIC/DFT/MD 전체 솔버를 새로 만들지 않는다. 기존 3D/진공/학습 자료·GitHub Pages 경로를 유지하며 각 단계마다 검토 브랜치와 모델/브라우저 회귀를 남긴다.
