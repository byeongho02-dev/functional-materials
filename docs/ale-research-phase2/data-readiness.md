# ALE Research Phase 2-A — 데이터 준비도

검토일: 2026-12-14 (KST). 기준 main `93b8bbf3993cbaf2321ebd8ef7cc2466370fa6d1` (배포된 PR #23). 브랜치 `codex/ale-research-phase2a-data-dec14`.

**결론:** 문헌 수치와 추출 근거를 가진 오프라인 후보 36건을 확보했다. 실제 연구실 원자료·물리 반응 계수·독립 validation dataset은 확보하지 못했다. 현재 자료로 문헌 경향/조건/단위를 비교할 수 있지만, 실제 표면 피복률·k_ads·에너지별 수율·FC 잔류막을 유일하게 식별하는 정량 예측기는 활성화하면 안 된다. 이번 작업에는 EPC 예측·계수 피팅·UI 연결이 없다.

## 1. 현재 구현과 중복 방지

Phase 1 감사·로드맵·RESULTS와 `data/references.json`, `src/fab3d/research/physics/`를 확인했다. Phase 1 작업을 재구현하지 않았다.

| 현재 코드 | 이미 있는 기능 | 이번 처리 |
| --- | --- | --- |
| `process.js` / `recipe.js` | 단일 ProcessClock, site/event ID, `1-exp(-2 adsDose)` 흡착, 상대 energy/dose 제거·스퍼터링 | 그대로 보존; 이 지수를 실제 flux/k_ads/eV로 전환하지 않음 |
| `process.js` film/tick | 상대 FC inventory `max(0, start+.25 adsDose-erosionDose)`, 이전 film/gas의 다음 cycle 전달 | cycle-memory가 이미 존재함. nm 모델을 중복 추가하거나 매 cycle 초기화로 오기하지 않음 |
| `research/physics/` | nullable 단위 입력, provided plasma adapter, 표면 상태/Si/FC 모델 계약, prediction gate | `implemented=false`, `calibrated=false`, N/A 유지 |
| 기존 3D/진공/조작/학습 | 배포된 동작 및 Phase 1 모드 전환 | 파일 바이트 보존 |

새 `data/benchmarks/`는 runtime에서 import하지 않는다. Phase 1의 활성 calibration/validation dataset 수는 계속 0이다. 후보 문헌 기록을 확보했다는 것과 물리 모델이 검증됐다는 것은 별개다.

## 2. 확보 데이터와 출처 분류

| 논문 | 확인 범위 | 직접 보고 | 그래프 추출 | 산술 유도 | 원자료 |
| --- | --- | ---: | ---: | ---: | ---: |
| [Jung & Kim 2023](https://doi.org/10.3390/ma16103611) | 공개 원문·Fig.3–6/축/본문 | 3 | 17 | 1 | 0 |
| [Vella & Graves 2025](https://doi.org/10.1021/acs.jpcb.5c01378) | 초록·공식 보조자료 metadata | 0 | 0 | 0 | 0 |
| [Koo & Kim 2025](https://doi.org/10.5695/JSSE.2025.58.2.104) | 원문·RF/duty/IEDF 관련 본문 | 11 | 0 | 0 | 0 |
| [Kang et al. 2025](https://doi.org/10.5757/ASCT.2025.34.3.115) | 원문·EPC/XPS/공정 조건 | 4 | 0 | 0 | 0 |

36건은 **독립 측정 샘플 수가 아니다.** 같은 관측의 본문/그림 값, 상충하는 주장, depth/EPC 및 유도값을 포함한다. `observationGroupId`, 부모 ID, 보수적인 study-level `splitGroupId`를 보존하고 모든 `datasetAssignment`는 null이다. 실제 raw experiment ID를 얻기 전 Figure나 행을 무작위 분할하여 독립 validation으로 주장하지 않는다.

### Jung: Figure별 조건을 분리

공개 PDF의 SHA-256과 이미지 xref/해시, marker 픽셀, 선형 축 기준점을 `data/benchmarks/extraction/jung2023-markers.json`에 기록했다. Python 재현 도구는 공개 PDF를 입력받아 그 좌표를 수치로만 환산한다. 회귀·보간·모델 계수 계산은 없다. 아래 `≈` 값은 원자료가 아닌 그림 추출값이다.

| Figure / 페이지 | 기록과 조건 | 제한 |
| --- | --- | --- |
| Fig.3 / p.5 | bias 약 14/19/21/25 V에서 sputtering/cycle ≈0.026/0.057/0.074/0.119 nm/cycle. 본문은 조건당 30 cycles 보고 | y축은 sputtering/cycle, x축은 V. 전체 흡착 protocol은 이 sweep에 대해 개별 명시되지 않음. Full ALE EPC 또는 eV 수율곡선으로 쓰지 않음 |
| Fig.4 / pp.5–6 | full-cycle 약 0.11 nm/cycle. ads: RGM 30 W, 30 s, Cl₂ 0.4 Pa(그림 3 mTorr); activation: main 200 W, bias 7 V, Ar 0.66 Pa(그림 5 mTorr), 20 s | 그림은 desorption-only/full/adsorption-only cycle 구간을 나눔. 작은 신호를 정확한 0으로 대체하거나 독립적인 같은-history 반쪽 실험으로 간주하지 않음 |
| Fig.5 / p.6 | t=3/5/10/20/30 s에서 EPC ≈0.103/0.124/0.123/0.119/0.113 nm/cycle. 본문 t=3 s 약 0.1은 별도 직접 보고 기록 | 전체 압력·전력·activation/purge 시간이 이 그림의 본문에서 재명시되지 않음. Fig.4/6 recipe를 자동 복사하지 않음. 본문/그림의 t=3 s는 같은 관측 |
| Fig.6 / p.7 | ads 5 s, RGM 30 W, Cl₂ **4 Pa**; activation main 200 W, bias 7 V, Ar 0.66 Pa. N=10/20/30/40에서 depth ≈1.08/2.27/3.42/4.54 nm, 오른쪽 EPC ≈1.08/1.18/1.16/1.13 **Å/cycle** | Fig.4의 0.4 Pa와 10배 다른 표기. 저자 확인 전 오타 교정·recipe 통합 금지. activation/purge 시간은 개별 재명시되지 않음 |

공통 Methods: Si/100 nm oxide/500 nm **poly-Si SOI** 시편, 10 °C, 접지 mesh의 radical module, source 13.56 MHz와 substrate bias 12.56 MHz. 이를 단결정 Si(100) 계수의 실험 검증으로 치환하지 않는다. Mesh의 ion current 억제는 Cl radical의 절대 flux 측정이 아니다.

Fig.5는 5 s 이후 거의 포화/소폭 감소하는 EPC를 보이지만 이는 직접 θ(t) 데이터가 아니다. 부호/오차/조건 확인 없이 단조 증가 Langmuir 곡선으로 강제 피팅하거나 실제 θ 감소라고 해석하지 않는다. 본문의 “약 0.11”을 모든 점에 동일한 정확값으로 넣지 않았다.

Fig.6의 두 축은 독립적인 측정 목표로 세지 않는다. EPC가 depth/N과 일치하는 경향은 있지만, 원문의 instantaneous cycle EPC 정의와 covariance는 미확인이다. 이것을 cycle-by-cycle 이력이나 drift 증명으로 사용하지 않는다. `0.11×40=4.4 nm`는 nominal EPC에 대한 **산술 검산** 한 건이며 실측 depth 4.4로 등록하지 않았다. 그래프에서 읽은 ≈4.54 nm와 동일한 데이터라고 강제하지 않는다.

오차 막대는 보이지만 의미(표준편차/표준오차/범위), 반복 횟수와 수치가 명시되지 않아 `measurementUncertainty=null`이다. 추출 좌표·반올림 자릿수는 측정 오차가 아니다. 아래쪽 축과 겹친 0/저바이어스·0 s marker는 정밀한 zero 측정값으로 등록하지 않았다.

### Vella: ROM 원문·계수 확보 실패를 명확히 구분

- ACS 원문 요청은 HTTP 403이었다. OpenAlex와 Semantic Scholar의 해당 DOI metadata는 closed/공개 PDF 없음으로 응답했다. 이는 모든 합법 원문이 존재하지 않는다는 증거가 아니다.
- OSTI 공식 API 두 시도는 503이었다. 따라서 OSTI에 문서가 없다고 결론 내리지 않는다.
- 공식 Figshare API에서 DOI가 연결된 보조자료 `.s001/.s002/.s003`을 확인했다. 파일은 `.mov` 3개이며 metadata에 CC BY-NC 4.0이 표시된다. 다운로드·내용 분석은 하지 않았다. 이 라이선스를 main paper의 허가로 확대하지 않는다.
- **전체 ROM 식, adsorption law, Y(E), ion-fluence grid, 계수/단위/범위는 미확보**이다. 초록의 정상 입사 Ar⁺ 약 15–20 eV window는 MD/ROM 결과 요약이지 실험 benchmark나 보편적 threshold가 아니다. 영상 목록/초록만으로 전체 ROM을 구현했다고 부르지 않는다.

접근 근거와 공식 metadata URL/해시는 `data/benchmarks/source-review.json`에 있다. 다음에는 기관 구독·저자 제공 accepted manuscript 등 합법적인 본문을 확보해 방정식 번호, 종/coverage 정의, 수율 단위, fluence normalization, MD parameter fit 범위를 검토해야 한다. 인증·유료 접근을 우회하지 않았다.

### Koo: RF, duty, IEDF와 평균 EPC

- Methods는 source 13.56 MHz와 bias RF를 구분한다. p.108 프로토콜: RGM 30 W, Cl₂ 3 mTorr, adsorption 30 s; activation main 200 W, Ar 5 mTorr, 20 s; purge 30/5 s, 50 cycles. 비교 그림은 각각 별도 recipe ID를 갖고 명시된 protocol 참조를 기록했다.
- Fig.4(b), pp.108–110: bias **7 V**에서 bias RF 12.56/41.68/60 MHz의 약 1.1 Å/cycle. p.110 Fig.4(a) 설명의 RFEA peak 약 20 eV는 별도 진단 결과이다. **7 V→7 eV 또는 20 eV 자동 환산이 아니다.** Peak와 mean energy도 다르다.
- Fig.5 본문 p.110: duty 30%에서 12.56/41.68/60 MHz의 EPC 0.7/0.9/약 1.0 Å/cycle. 초록/결론은 60 MHz·30%를 1.1로 요약한다. 두 주장을 같은 conflict group으로 보관하고 선택·평균·독립 표본화를 하지 않는다.
- 100%(CW)/60%의 1.1 Å/cycle 요약은 aggregate 한 건이다. RF 3개×duty 2개라는 이유로 독립 측정 6건으로 늘리지 않았다.
- 두께 전후 차이를 cycle 수로 나눈 평균 EPC이며 실제 각 cycle EPC trace는 아니다. RFEA numeric bins/정규화·응답 보정/절대 ion flux/fluence와 pulse repetition frequency는 없다. RF carrier MHz를 pulse Hz로 사용하거나 flux∝duty로 단정하지 않는다.
- ALE activation의 20 s를 IEDF 측정의 acquisition time으로 복사하지 않았다. 동일 Figure 4의 조건 맥락과 별도로 diagnostic trace의 실제 수집 시간은 미확보다.

### Kang: 핵심 SiO₂/FC 데이터와 한계

- Si 위 300 nm SiO₂, substrate 20 °C / wall·gas line 60 °C. RGM 40 W, C₄H₂F₆ 2 mTorr+Ar 3 mTorr는 **압력** 표기이며 sccm이 아니다. main source 300 W와 bias **21 V**를 구분한다. purge 10 s, activation 20 s, 최종 pumping 10 s, 30 cycles.
- Fig.4 p.117 본문 직접 보고: adsorption/deposition 5/10/15/20 s → **4.24/5.46/6.86/7.69 Å/cycle**. 본문의 대응값만 옮겼고 graph digitization은 하지 않았다. 이 구간은 계속 증가하므로 FC 반응이 이미 자기제한 포화했다고 판단하지 않는다.
- Fig.5 XPS: 시간이 늘수록 표면 C/F 증가와 O/Si 감소, 노출 전 F 미검출을 보고한다. F 미검출을 검출한계 없는 정확한 0으로 넣지 않았다. 이는 잔류 FC 종에 대한 근거이나, 연속 polymer 층의 두께 nm 또는 표면 피복률의 유일한 측정이 아니다. XPS raw spectra/감도계수/상태·깊이 모델/불확실성이 없다.
- 읽은 원문은 C₄H₂F₆의 **isomer/CAS를 특정하지 않는다.** iso/E/Z 어느 항목에도 임의 배정하지 않는다.
- Fig.3 본문의 Ar-only 약 0.7, cyclic 4.24와 서술된 차이 3.74는 단순 산술이 일치하지 않는다. 수치 수정이나 synergy 산출을 하지 않고 matched half-cycle 원자료/정의 확인을 요청한다.

## 3. 재사용 권한과 현재 eligibility

Jung의 CC BY 4.0에 따라 attribution을 남긴 숫자 추출만 등록했다. 원문/그림 자체는 저장소에 넣지 않았다. Koo는 article reuse license 미확인, Kang은 CC BY-NC-ND 4.0이므로 숫자 사실·자체 요약만 기록했고 도판 추출/재작성이나 모델 데이터 재사용 권한을 확정하지 않았다. Vella 보조자료의 라이선스는 그 파일들에만 적용한다.

현재 모든 물리-model calibration/independent validation eligibility는 false, 배정은 null이다. 이유는 조건 매칭·오차/원자료·flux/fluence·피복 상태·적용 범위가 불충분하고 split이 없기 때문이다. **문헌 EPC 경향 비교 후보**와 **실제 물리 계수 식별에 사용할 수 있는 데이터셋**을 구별한다. 행 수나 Full-text verified 표시만으로 eligibility를 올리지 않는다.

## 4. Langmuir 및 제거 모델의 식별 가능성

### 식은 정의할 수 있으나 실제 계수는 아직 없다

사용자가 지정한 초기 가정은 `dθ/dt = k_ads (1−θ)`이다. 상수 k_ads≥0와 초기 피복률 θ₀가 주어질 때 해는 다음과 같다.

```text
θ(t) = 1 − (1−θ₀) exp(−k_ads t),   0≤θ₀≤1, t≥0, k_ads [s⁻¹]
```

이는 **독립적인 단순화 모델 제안**이며 Vella 전체 ROM이 아니다. θ₀는 관측/표면 준비 근거 없이 0으로 고정하지 않는다. Purge 중 탈착, 다중 결합자리, steric 효과와 FC 증착/잔류막까지 이 식이 설명한다고 가정하지 않는다.

입사 반응종·site 정의가 명확하고 일정한 radical flux Γ_r를 안다면 `k_ads = ν s_eff Γ_r / N_s` 같은 연결을 가정할 수 있다. ν는 종당 점유 site 수, s_eff는 유효 sticking, N_s는 실제 site density이다. Γ_r와 site/화학양론이 없으면 이 요소들을 개별 식별할 수 없다. W나 OES 상대 intensity를 Γ_r로 직접 바꾸지 않는다. Source power/온도/가스가 달라지면 같은 k_ads가 유지된다고 가정하지 않는다.

### EPC만으로 θ/k_ads를 유일하게 결정할 수 있는가?

일반적으로 **아니다.** 예를 들어 `EPC(t)=D_mod θ(t) r(E,Φ,state)+B−P`라 두면 개질층 깊이 D_mod, 제거 분율 r, 바탕 sputter B, 순증착 P가 섞인다. 알려지지 않은 r/state/초기 θ를 바꾸어 같은 EPC를 설명할 수 있으므로 관측 EPC=피복률이라는 치환은 근거가 없다.

다만 B/P가 없거나 독립 측정되고, D_mod와 제거 특성이 일정하며 같은 recipe/초기상태에서 early-time와 plateau의 충분한 점이 있다면 `EPC=A−B' exp(−k_eff t)`의 **현상론적** 시간상수는 fit할 수 있다. 그것이 sticking/절대 flux나 독립적으로 검증한 θ라는 뜻은 아니다. k_eff의 식별 여부와 θ₀·진폭·제거 계수의 식별 여부도 다르다. Plateau 점만으로는 빠른 흡착 rate가 잘 제약되지 않으며 오차 허용폭이 없으면 유의한 수치 bound를 제시할 수 없다.

따라서 30→5 s 시간 비율을 k_ads 6배로 하지 않았고, 3 s/0.1과 요약 0.11만으로 k_ads 숫자를 계산하지 않았다. 조건·제거 분율을 가정한 단일 값이 실제 계수처럼 보이는 것을 막기 위해 이번 registry에는 반응 계수가 없다.

### 제거·fluence와 EPC 변환

원리상 `Φ_i=∫Γ_i(t)dt`, 정규화 IEDF를 쓸 때 `Γ_i∫Y_mod(E,state) f(E,t)dE`와 미개질 기판의 별도 Y_sub가 필요하다. Y의 원자/ion 정의, site/원자 밀도와 nm 변환, 개질/미개질 영역, 입사각, FC 제거 경쟁을 정해야 한다. 정상 입사 MD 수율을 장비의 넓은 에너지/각도 분포에 그대로 이식하지 않는다.

현재는 Γ_i, f의 numeric bins/응답 보정, Y(E), threshold provenance 및 Φ가 없다. 그러므로 modified/substrate yield 곡선, bias→energy 변환, universal window, synergy, residue nm나 etch-stop 판정은 구현하면 안 된다. Source/bias OFF와 기존 가시화의 개념적 인과관계는 계속 Concept 모델이 담당한다.

## 5. 현재 구현 가능한 계산과 금지할 기능

| 구분 | 다음 작업에서 가능한 범위 | 현재 제한 |
| --- | --- | --- |
| 출처/단위/recipe 검사 | 이번 validator와 좌표 환산; 기존 Å↔nm 표준 산술 재사용 | reaction coefficient가 아님 |
| 측정 EPC 산술 | 실제 초기·최종 두께와 N>0가 제공되면 `(h_initial−h_final)/N`; N=0/결측은 N/A | FC 포함 total film과 substrate-only 두께 정의를 구별. 순증착 음수 보존. 오차/공분산 미확보 시 신뢰구간 생성 금지 |
| 가정 기반 coverage | 명시적 입력 k_ads/θ₀/조건으로 위 해석해, `Assumed parameter` 표시, 기본 계수 없음 | θ만 산출; 실험 검증 모드/정량 EPC로 자동 연결 금지 |
| 실험 보정 coverage | 직접 θ(t)·flux/초기상태·오차·독립 확인을 확보한 범위에서 fit/검증 | 현재 데이터로 활성화 불가 |
| ion dose / removal | 보정된 Γ_i(t), IEDF와 문헌/실험 Y 확보 후 적분 | bias V/W만으로 계산 불가 |
| FC cycle memory | 두께/증착/제거가 제공된 뒤 물질수지와 상태 전달 검증 | Concept의 상대 inventory를 nm로 scaling하는 방식 금지 |

위 수식들은 구현 가능 범위를 규정한다. 이번 Phase 2-A에서 연구용 수치 solver나 fitting을 추가한 것은 아니다.

## 6. 보정/검증 분리와 우선순위

우선 Si/Cl₂/Ar는 계산 방법론 기준 모델로 쓴다. 직접 θ(t), 알려진 초기상태, 충분한 activation, raw 두께 및 fluence를 함께 측정한 calibration recipe로 coverage/removal을 분리한 뒤, 보정에 사용하지 않은 Recipe/Experiment ID로 검증한다. 같은 point의 text/digitization, depth/EPC, derived nominal을 서로 다른 split에 놓지 않는다. 반복 wafer/run의 공유와 조건 범위를 기록하고 MAE/RMSE만으로 자기제한을 주장하지 않는다.

최종 과학 목표의 우선순위는 **SiO₂/C₄H₂F₆ 및 C₄F₆**이다. Si에서 검증한 것은 수치해·단위·평가 방법이며 계수는 옮기지 않는다. Kang은 핵심 FC EPC 경향의 출발점이지만 이성질체와 잔류층의 직접 측정이 필요하다. isomer별·재료별 계수를 분리하고 Si₃N₄/mask 선택비는 동일 recipe/검출한계 자료가 있을 때만 다룬다.

## 7. 다음 Codex 작업의 구체 범위

1. 이 registry의 공개 후보를 확인용으로 읽는 importer/recipe-match 검사까지만 연결한다. 직접값/추출값/유도값의 표식을 보존하고 calibration eligibility를 자동 승격하지 않는다.
2. Si 기준의 **parameter-only Langmuir 함수**와 해석해 검사를 추가한다. k_ads·θ₀ 필수, 출처/Assumed 상태·단위 명시, 기본 반응 계수 없음. 0 시간/0 공급과 bounds, 해석해·dt 수렴·재현성을 검사한다. 기존 Concept/3D/시계를 교체하지 않는다.
3. 물리 제거 계산은 Y_mod/Y_sub·IEDF/fluence 인터페이스를 정의하는 데 한정한다. 7 V·relative energy를 eV로 바꾸거나 EPC를 활성화하지 않는다.
4. 합법 원문/실험 데이터가 도착하면 Vella 식/계수와 적용 범위, Jung pressure, Koo duty 값 차이를 검토한 후 **별도 calibration 작업**을 계획한다. 원자료 없이 파라미터 추정 성공·독립 예측 검증을 주장하지 않는다.

## 8. 연구실 추가 요청 데이터

- **원문/출처:** Vella 본문·equation/parameter table·SI의 합법적 열람본, Jung Fig.4/6 Cl₂ 압력 및 Fig.5 전체 recipe 확인, Koo 60 MHz/30% 원 수치/정의, 데이터 재사용 범위.
- **식별자·재료:** Experiment/Recipe/Sample/Run/wafer ID, 독립 반복, poly-Si/단결정/막 스택·초기 두께, 표면 준비·초기 θ/오염.
- **공정:** 모든 stage의 gas/CAS/isomer·순도·sccm·pressure(단위/게이지), RGM/main source W와 RF, bias W와 waveform/전압 정의, bias RF·pulse duty·반복률, 온도(기판/벽), adsorption/purge/activation 시간·cycle·cleaning/reset 이력.
- **coverage/transport:** 포화 전 early-time를 포함한 θ(t) 또는 정량 XPS 등 독립 coverage 근거·감도/stoichiometry/오차, 보정된 radical flux, ion flux/시간 fluence, numeric IEDF·RFEA 응답/에너지 분해능·입사각 조건. OES/QMS 상대 신호는 절대량으로 치환하지 않는다.
- **식각·FC 상태:** raw ellipsometry 두께/optical model/초기·최종·cycle별 값과 반복/공분산, substrate-only와 net film 변화 구분, 증착 직후·purge 후·activation 후 FC 두께/질량·조성, 검출한계. QCM Hz·XPS C/F를 nm로 바꾸는 보정도 별도로 필요하다.
- **controls/holdout:** matched adsorption-only/activation-only/full-cycle·ion-energy/fluence sweep, same-recipe SiO₂/Si₃N₄/mask 자료와 검출한계, calibration에 쓰지 않을 독립 recipe/run 목록.

비공개 데이터는 공개 저장소에 추가하지 않는다. 향후 승인된 로컬/브라우저 입력 경로에서만 다루고, 공개로 사용할 수 있는 범위와 보정·검증 split을 먼저 합의한다.

## 9. 검증/미완료 기록

진행/실행 결과는 `PROGRESS.md`와 `verification.json`에 구분한다. 직접 실행한 기준 모델 74개와 최종 모델 87개(신규 데이터 검사 13개 포함), legacy 모델, 정적 페이지 검사 3개가 통과했다. JSON Schema 구조 검사 4개 파일과 데이터 의미 검증 36건, 원 PDF/image 해시를 확인하는 Jung 17개 marker 환산도 통과했다. 기존 파일 330개의 SHA-256과 정적 생성물의 바이트가 일치한다. 데이터 검사는 출처 slot, finite/null, recipe/figure 분리, 원 축 단위, 산술 부모 및 eligibility gate를 확인한다. 기존 테스트를 삭제·완화하지 않았다.

소스/UI/배포 파일 변경이 없어 로컬 전체 브라우저 검사는 반복하지 않았다. [PR #24의 checks](https://github.com/byeongho02-dev/functional-materials/pull/24/checks)와 설명에 기록하는 기존 모델·브라우저·학습 CI 결과는 직접 실행과 구분하며, 실행 전에는 통과로 기록하지 않는다. 이 검증은 데이터 구조·추출 재현·기존 기능 보존에 대한 것으로 물리 모델의 정량 정확도 검증이 아니다.

이번 범위의 미확보 항목은 Vella 전체 ROM/계수, 실제 raw 데이터, 정의된 측정 오차, flux/fluence/초기 coverage와 FC 두께, 일부 recipe/이성질체·권한이다. 이는 임의 값으로 대체하지 않았다. main 병합·배포는 하지 않는다.
