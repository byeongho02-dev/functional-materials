# ALE 내부 반응 · 확인 자료와 모형의 경계

검토일: 2026-12-01. 실제 장비 보정 데이터·미공개 연구 데이터는 사용하지 않는다.

## 확인한 1차 자료

| 자료 / DOI | 실제 확인 범위 | 이번 적용 / 적용하지 않은 내용 |
| --- | --- | --- |
| Donnelly & Kornblit, *Plasma etching: Yesterday, today, and tomorrow* (2013), [10.1116/1.4819316](https://doi.org/10.1116/1.4819316) | 대학이 제공하는 [논문 PDF](https://www.uniba.it/it/docenti/favia-pietro/attivita-didattica/chim-ind-inorg-processi-industriali-via-plasma/jvst_etch_rev_donnely-2013.pdf/@@download/file/jvst_etch_rev_Donnely%202013.pdf)의 source/stage 구분, 평균 자유행로, 쉬스·입사 이온 에너지 부분 | 전자 충돌, bulk/sheath, 이온 보조 표면반응의 개념. 논문의 장비 전력·밀도·에너지·식각률 수치는 모형 계수로 가져오지 않음 |
| Kanarik et al., *Overview of atomic layer etching in the semiconductor industry* (2015), JVSTA 33, 020802, [10.1116/1.4913379](https://doi.org/10.1116/1.4913379) | 공개 논문 기록·초록. AIP 전문 직접 접근은 도구에서 실패 | Si 염소화/이온 제거의 분리, ALE window·반쪽 반응 비교의 기준. 특정 eV 구간이나 EPC를 재현한 것으로 주장하지 않음 |
| Metzler et al., *Fluorocarbon assisted atomic layer etching of SiO₂ using cyclic Ar/C₄F₈ plasma* (2014), JVSTA 32, 020603, [10.1116/1.4843575](https://doi.org/10.1116/1.4843575) | 저자들의 후속 논문·기관 초록에서 공정·서지 확인. 원문 직접 접근 실패 | Model B의 계열 선정. 전구체 주입량·FC 층을 Si 염소화와 구별. 원문 수치·상세 반응속도 미확인 |
| Metzler et al., *Fluorocarbon assisted atomic layer etching of SiO₂ and Si using cyclic Ar/C₄F₈ and Ar/CHF₃ plasma* (2016), JVSTA 34, 01B101, [10.1116/1.4935462](https://doi.org/10.1116/1.4935462) | [IBM 저자 기관 초록](https://research.ibm.com/publications/fluorocarbon-assisted-atomic-layer-etching-of-siolessinfgreater2lessinfgreater-and-si-using-cyclic-arclessinfgreater4lessinfgreaterflessinfgreater8lessinfgreater-and-archflessinfgreater3lessinfgreater-plasma) | 일정 Ar plasma와 정밀 FC 주입·동기화 이온 충돌, 막 두께·이온 조건·재료 차이. 이 문헌의 CHF₃/Si 또는 SiO₂ 결과를 모든 조합에 일반화하지 않음 |
| *Surface Phenomena During Plasma-Assisted Atomic Layer Etching of SiO₂* (2017), [10.1021/acsami.7b08234](https://doi.org/10.1021/acsami.7b08234) | 공개 초록에서 FC 증착/Ar 활성화와 산화막 계면 혼합층 확인 | FC 층·계면 개질을 별도로 설명. 실제 두께·산출물 분율·결합별 속도 상수 미구현 |
| Choi et al., *Plasma Dielectric Etching with C₄H₂F₆ Isomers of Low Global-Warming Potential* (2025), JMMP 9(2), 42, [10.3390/jmmp9020042](https://doi.org/10.3390/jmmp9020042) | [공개 원문](https://www.mdpi.com/2504-4494/9/2/42)에서 iso/Z·CHF₃ 혼합과 SiO₂/Si₃N₄ 비교 범위 | 이성질체·혼합비·FC 표면 차이의 연구 안내. 연속 plasma etching 결과를 ALE 포화/EPC로 변환하지 않음. GWP 수치도 조건 없이 복사하지 않음 |
| *Etch characteristics of maskless oxide/nitride/oxide/nitride (ONON) stacked structure using C₄H₂F₆-based gas* (2024), [10.1038/s41598-024-74107-y](https://doi.org/10.1038/s41598-024-74107-y) | 공개 초록·[PMC 원문](https://pmc.ncbi.nlm.nih.gov/articles/PMC11447234/)의 공정 범위 | C₄H₂F₆/C₄F₆/C₄F₈ 혼합계의 기상·잔류층 차이를 연구 대상으로 기록. 동일한 모델 계수를 부여하지 않음 |
| [US4582581A · Boron trifluoride system for plasma etching of silicon dioxide](https://patents.google.com/patent/US4582581A/en) | 공개 특허 초록의 BF₃ 및 formaldehyde 혼합 설명. DOI 해당 없음 | BF₃ 관련 oxide plasma etching 기술은 존재하나 본 모형의 ALE 검증을 의미하지 않음. BF₃ 자체에 C가 없다는 사실과 전체 공정의 무탄소 오염을 구별 |
| Cho & Pearton, *High rate dry etching of Si in fluorine-based inductively coupled plasmas* (2004), Journal of the Korean Crystal Growth and Crystal Technology 14(5), 220–225, [저널 원문 PDF](https://journal.kci.go.kr/jkcgct/archive/articlePdf?artiId=ART000934130) | 공개 원문 p.220–223에서 BF₃ 등 불소계 전구체의 ICP Si 식각 비교·해리/표면 진단, 추가 chuck bias 없는 조건 확인. DOI는 확인하지 못함 | BF₃/Si의 실제 연속 ICP 식각 연구가 있음을 명시. 해당 속도·전력·스펙트럼을 ALE 포화/EPC나 이번 모형 계수로 가져오지 않음 |

관련 공개 검색에서 C₄H₂F₆ 이성질체 ALE를 다룬 [SSRN 원고](https://papers.ssrn.com/sol3/Delivery.cfm/0910ad7d-985c-49d4-a43c-eec16ce1c7e7-MECA.pdf?abstractid=5263808&mirid=1)도 확인했다.
이 원고의 본문·동료심사·후속 게재 및 정확한 적용 조건은 확인하지 않았다. 해당 결과를 EPC 계수로 사용하지 않는다.
미지원 표시는 "관련 연구가 없다"는 뜻이 아니라 **현재 검증한 구현이 없다**는 뜻이다.

## 두 지원 모델

Model A는 Si 표면의 Cl 개질과 Ar⁺ 보조 제거를 분리한다. Model B는 FC 층의 공급·계면 개질·이온 활성화·잔류를 별도로 가진다.
기상 CFₓ는 여러 파편을 통칭하는 대표 표기이며, 하나의 C₄F₈가 하나의 CFₓ로 변하는 양론식이 아니다.
실제 생성물에는 조건에 따른 여러 Si/F/C/O 종이 포함될 수 있다. 생성물 비율과 전체 원자 반응망을 계산하지 않는다.

각 surface site의 기존 arrival/adsorption/ion-arrival/activation/removal/exhaust ID를 유지한다.
새로운 전자 가열·해리·이온화·여기 및 sputter 사건도 같은 cycle/site와 ProcessClock에 연결한다.
비교 그래프는 같은 엔진의 정지된 가상 cycle을 재생하며 두 번째 실시간 시계를 만들지 않는다.

## 수치의 의미

`recipe.js`의 source·flow·bias·pressure는 무차원 비교 입력이다. W, sccm, V, eV 설정값이 아니다.
단계 시간은 모형 시계의 시간이다. 기존 기본 4/2/4/2 모형 초와 16개 대표 site를 유지한다.
제거 지표는 (개질층 제거 site 수 + 추가 sputter site 수)/16이다. nm/cycle·원자층 수·실제 EPC가 아니다.

| 교육용 가정 | 목적 / 한계 |
| --- | --- |
| θ 비교에 1−exp(−2·dose) 사용 | 접근 가능한 대표 자리의 포화 경향. 흡착 에너지·표면별 속도 상수 피팅 아님 |
| FC 공급 0.25·dose, 이온에 의한 모형 층 소비 | FC 공급이 site 피복 포화 이후에도 커질 수 있음을 표현. 실제 두께·원자 보존 solver 아님 |
| 두꺼운 모형 층의 접근성 감소 | 막이 반응을 가릴 수 있는 경우. 모든 조건에서 같은 함수라는 주장 아님 |
| Model A onset/complete/sputter = 0.65/1.0/1.7; B = 0.8/1.15/1.9 | 구간을 나눠 비교하기 위한 상대 축. 문헌에서 가져온 eV 경계가 아님 |
| 평균 자유행로 비교 1/relative pressure | 온도·충돌 단면적을 고정한 경향. 실제 종별 에너지 의존 단면적 미계산 |
| 가속 수준을 1+0.1·relative pressure로 나눔 | 충돌 손실이 커지는 한 경우만 비교. 실제 에너지 분포가 항상 단조롭게 변한다는 뜻 아님 |
| 퍼지 기상 잔류량의 지수 감소, TV 개도와 정성 연동 | 표면 결합종과 기상 잔류종을 구분. 실제 Q/S·가스 부하·설정 압력 피드백 아님 |

Source와 Bias는 역할을 나누어 조작하지만 실제 플라즈마의 전자 분포·전위·밀도는 상호 영향을 받는다.
이 구현은 self-consistent RF/sheath 해석이 아니다. Bias OFF에서도 bulk 이온과 자연 쉬스가 존재할 수 있다.
모형에서 꺼지는 것은 추가 방향성 활성화이며, Source OFF는 신규 활성종 공급을 중단하는 단순화이다.
전자·이온 속도비·충돌 수·화면 입자 수는 실제 시간척도·밀도가 아니다.

## 연구 조합의 처리

| 가스 / 재료 | 확인한 범위 | 현재 구현 |
| --- | --- | --- |
| Cl₂/Ar + Si | 개질·제거 분리의 문헌 계열 | Model A |
| c-C₄F₈/Ar + SiO₂ | FC 공급/Ar 활성화의 문헌 계열 | Model B |
| CHF₃ | Si/SiO₂의 FC-assisted ALE 문헌 존재, 선택성·잔류 조건 의존 | 분자·연구 설명만; EPC 미산출 |
| C₄F₆ | 이 구현에서 가리키는 것은 1,3-hexafluorobutadiene. 다른 구조 이성질체와 구별 | 분자·연구 설명만; FC 층·혼합계 검증 필요 |
| iso/E/Z-C₄H₂F₆ | 같은 분자식에도 결합 연결·입체 배치가 다름. 일부 iso/Z 식각 비교와 관련 ALE 원고 검색 확인 | 구조·근거 범위 안내만; 반응망·EPC 미산출 |
| BF₃ | B/F 구성, 탄소를 포함하지 않는 전구체. 혼합가스·chamber 잔류 탄소까지 없는 것은 아님 | Si/Poly-Si/SiO₂/Si₃N₄ ALE 보정 모델 미지원 |
| O₂ / Ar | 산소 활성종의 산화·탄소층 반응과 Ar 이온의 운동량 전달은 다른 역할 | Ar는 지원 모델의 운반/활성화 기체. 단독 O₂/Ar ALE의 실증 모델로 표시하지 않음 |
| Poly-Si / Si₃N₄ | 결정립·입계와 Si–N 망을 Si 단결정·SiO₂와 구별해야 함 | 구조 개념만; 지원 두 모델을 임의로 복제하지 않음 |

검증되지 않은 조합의 출력은 0 EPC가 아니라 **미지원/null**이다. 무반응이 입증됐다는 뜻이 아니다.
SiO₂·Si₃N₄ 그림은 국소 결합 개념이며 실측 비정질 구조·CIF가 아니다. 표면 site 표본은 특정 결정면의 실제 원자 좌표가 아니다.

### 분자·표면 차이를 읽는 방법

아래 파편군은 연구를 시작하기 위한 화학적 분류이다. 실제 상대량·반응 경로·발생 문턱은 전자 에너지 분포·혼합 기체·벽 상태에 따라 달라지므로 계산하지 않는다.

| 전구체 | 구별할 구조 / 대표적인 검토 대상 | 탄소층과 표면 검토 |
| --- | --- | --- |
| Cl₂ | 이원자 분자; Cl 활성종과 Ar⁺의 역할 분리 | Si의 염소화 개질을 지원. C가 없는 전구체이며 FC 층 경로와 다름 |
| c-C₄F₈ | 고리형 (CF₂)₄; CFₓ/F 및 이온·중성 파편군 | FC 공급·산화막 계면 반응·탄소 잔류를 구별. 개질 site 포화가 FC 증착 포화를 보장하지 않음 |
| CHF₃ / C₄F₆ | H가 있는 CHF₃와 불포화 CF₂=CF–CF=CF₂는 다른 분자. CFₓ/F/H 함유 파편의 구성도 같다고 가정하지 않음 | 증착/제거 균형·선택성·잔류는 조성/조건 의존. 확인한 CHF₃ ALE 문헌의 존재와 현재 구현 미지원은 별개 |
| iso/E/Z-C₄H₂F₆ | CH₂=C(CF₃)₂와 E/Z CF₃–CH=CH–CF₃를 구별 | 분자식만으로 분해·FC 형성·선택성을 동일하게 놓지 않음. 검증된 세 이성질체 ALE 반응망·속도 비교는 미확인 |
| BF₃ | 평면 삼각형; F/BFₓ 함유 파편·B 함유 표면종을 별도 검토해야 함 | C-free 전구체. 이것만으로 B 잔류나 혼합계/벽의 C 오염이 없다고 결론낼 수 없음 |
| O₂ / Ar | O₂의 해리·산소 활성종과 단원자 Ar의 이온화/운동량 전달을 구별 | O₂가 FC 계면/탄소층에 주는 변화와 Ar의 물리적 활성화를 혼동하지 않음. 각각 단독의 자기제한 식각을 보장하지 않음 |

| 재료 | 필요한 구별 | 현재 지원 범위 |
| --- | --- | --- |
| 단결정 Si | Si–Si 표면 결합·결정면·Cl 개질 | Model A만 지원 |
| Poly-Si | Si 화학 외에 결정립 방향·입계·표면 상태 | 단결정의 동일 계수/EPC를 부여하지 않음 |
| SiO₂ | Si–O 망, FC 공급·계면 활성화와 잔류 | Model B만 지원. 산화막 종류/밀도/표면별 보정 없음 |
| Si₃N₄ | Si–N 망, O 계면과 다른 반응/생성물, 박막 조성 | 문헌의 dielectric etch 비교가 모든 ALE 조합의 성립을 증명하지 않음. 반응값 미산출 |

`metrics()`와 history는 cycle/site/event 사건에서 파생된 제거·층·기상 잔류 및 수송 비교 출력을 제공한다. 이 출력은 향후 진단 연계의 식별 기준이며 OES/QMS/IEDF 스펙트럼이나 검출기 응답을 계산한 것은 아니다.

## 검증과 후속 범위

기본 30건에 신규 반응·Source/Bias·purge·층 이력·frame/입자 예산 독립성·미지원 처리를 포함한 12건을 추가하여 42건을 통과했다.
계수 보정, 실제 원자 반응망, 이온 에너지 분포·전도도·유량/압력 피드백·기체별 수송·온도 의존성은 미검증이다.
가스별 실험 데이터를 확보하기 전에는 정량 공정 예측기로 확장하지 않는다.
