# 2026-12-01 통합 개선 · 구현과 검증 결과

검토 PR: [#17](https://github.com/byeongho02-dev/functional-materials/pull/17). 기준 main `e6ac1a7`을 포함한 PR #15 `d2d77f6`에서 진행했다. main 병합·강제 push·브랜치 삭제·공개 GitHub Pages 배포는 하지 않았다.

## 1. 기존 홈페이지와 비교

| 기존의 부족한 점 | 변경 후 |
| --- | --- |
| 활성종의 기원과 표면 사건을 연결해 보기 어려움 | 같은 시계·site/event에서 중성 분자 → 전자 가열/충돌 → 해리·이온화·여기 → bulk/sheath → 표면/배기를 연결 |
| Si 기반 그림 하나로 조건 비교가 제한됨 | Si/Cl₂/Ar와 SiO₂/c-C₄F₈/Ar를 구별. 산화막은 FC 층·계면 개질·잔류와 비개질 제거를 별도로 표시 |
| 조건을 조작하고 결과를 설명할 연결 그래프 부족 | 실제 모형에 쓰이는 recipe·목표 cycle과 피복/에너지/제거/깊이/층/반쪽 반응 그래프 제공 |
| 미통합 Group B 검토 기능 | #11(#10 포함)과 #4를 비교해 기능 단위로 재사용. 최신 공통 디자인·기존 단원을 보존 |
| SMA 구속 이력과 코일 연결 잔여 오류 | 실제로 움직인 변위만 기억하고 실제 코일 끝점과 링크/고정점을 연결 |
| MOF 고급 기체 조작을 펼치면 오른쪽이 길어져 큰 여백 발생 | 긴 고급 조작을 실험 아래의 넓은 접기 영역으로 이동. 펼친 상태의 열 균형도 검사 |

## 2. ALE 모델과 조작

기존 ProcessClock을 확장했다. 전구체 공급, Source 구동, Bias 추가 가속, 수송 비교 압력, 개질/두 퍼지/제거 시간과 목표 cycle이 실제 모형 계산에 사용된다. 조건 변경은 현재 실험을 초기화하며 기존 진공·전원 인터록을 따른다.

표면 확대는 같은 창에서 표면 원자/플라즈마 경로를 선택한다. 전자·중성 기체·중성 활성종·양이온·여기종·부산물의 색과 궤적을 구별하며, 표면 결합종은 별도로 설명한다. Source OFF에서도 중성 기체, Bias OFF에서도 bulk 이온과 자연 쉬스를 구분한다. 전원 차단 후 실제 afterglow 수명·입자 수지는 풀지 않는다.

개질 site 포화와 FC 막 성장, 개질층 제거와 비개질층 sputtering을 구분한다. 3개 에너지 조건의 바로 비교와 그래프는 같은 엔진·같은 출발층/전원 조건을 사용한다. 완료 가상 cycle과 실제 진행 중 수치는 캡션으로 구별한다. FPS·카메라·입자 예산이 반응을 정하지 않는다.

## 3. 가스와 재료의 지원 범위

| 조합 | 구현 |
| --- | --- |
| Si + Cl₂/Ar | 표면 염소화 → 퍼지 → Ar⁺ 보조 활성화/제거 → 부산물 배기. 과도한 모형 에너지에서는 비개질 제거 구별 |
| SiO₂ + c-C₄F₈/Ar | CFₓ계 공급·FC 층·산화막 계면 개질 → Ar⁺ 활성화 → 제거/잔류. 공급 포화와 전체 ALE 포화를 동일시하지 않음 |
| BF₃, CHF₃, C₄F₆, iso/E/Z-C₄H₂F₆, O₂, Ar 단독 및 추가 재료 조합 | 분자 연결/이성질체·재료 구조와 문헌 적용 범위 안내. 미지원은 null/EPC 미산출이며 무반응 또는 관련 논문 부재라는 주장이 아님 |

Poly-Si의 입계와 Si₃N₄의 Si–N 망도 구분한다. 원자 그림은 국소 결합 모식도이며 실측 비정질 구조·CIF가 아니다. 출처·DOI·원문/초록 확인 범위 및 가스/재료별 차이는 [과학 검증](../fab3d/SCIENCE-DEC01.md)에 기록했다.

## 4. Group B 통합

- 수소저장 8단원: 압축/액체 H₂와 금속 내부 원자 H 구별, 같은 H 원자 12개 추적, 해리 자리 차단, 해리 흡착/내부 흡수·확산/수소화물/방출 연결, 평형 기준과 PCT 경로 연동.
- MOF 9단원: 같은 분자 ID와 단계 경계의 연속 경로, 탈착·교환, 같은 배율의 입구/분자 비교, 선택한 관입 구조와 설명 일치, 감응 부위 도착 뒤 센서 응답. 삭제한 퀴즈를 복원하지 않음.
- EMI/메타표면: 전자 응답·반사/내부 감쇠/전체 에너지 관찰 선택, R+A+T=1 유지, 국소 위상과 이동 거리의 보상을 이상적인 9개 파의 합으로 비교. 실제 효율과 구별.

## 5. 초전도체

반발 → 격자 지연 → 포논 매개 유효 인력 → 넓게 겹친 쌍 상태 → 거시 결맞음 → 갭/위상 강성 → 임계 조건 아래 지속 전류의 7단계를 재사용/검수했다. 자세한 이론은 접기 영역, 핵심은 장면 옆에 둔다. 단계·진행·재생·속도·격자 응답·위상 무질서/비틀기·갭 비교·임계 조건을 조작한다.

BCS와 YBCO(92 K)의 쌍 형성 원리를 동일시하지 않는다. 기존 온도 슬라이더와 마이스너/자속 고정 3D는 보존했다. BCS 갭을 92 K에서 산출하지 않는다. 위상 기울기와 결맞음 파괴, 단일 준입자 갭 Δ와 두 준입자 척도 2Δ를 구분한다.

## 6. 과학적으로 보완한 점

FC 공급량 제어는 모든 조건에서의 자기제한 증착을 뜻하지 않는다. Bias 전압/전력/실제 이온 에너지를 같게 계산하지 않는다. 공급/수송 입력과 기존 진공 HUD도 실제 MFC 압력 제어기 계산으로 표시하지 않는다.

포논은 격자 진동의 양자이며 전자 사이 고무줄이 아니다. 쿨롱 반발은 남고, 쌍 형성만으로 위상 질서가 보장되지 않는다. 저항 0을 모든 충돌/산란의 소멸로 설명하지 않는다. 에너지 갭과 위상 강성을 구별한다.

HCP 보강 페이지에도 이상 조밀층 간격 √(2/3)d를 적용했다. 생체적합성을 목적에 따른 조직 반응으로 설명하고, 응력차폐의 하중 분담과 장기 골 재형성/임상 예측을 구별한다. 자세한 대조와 확인 자료는 [학습자료 과학 검토](DEC01-SCIENCE-REVIEW.md)에 있다.

## 7. 변경 파일

아래 전체 목록은 PR #15 기준이다. 생성된 ALE HTML은 원본에서 빌드했다. 장비 Geometry·배치·진공 엔진·카메라·기존 ALE/백업·메인 홈페이지는 diff 없이 보존했다. 이번 보고서와 대표 캡처도 추가한다.

```text
M	.github/workflows/validate-fab-preview.yml
A	AGENTS.md
A	ROADMAP.md
M	ale-v092-fab-preview.html
M	ale-v092-fab.html
M	docs/fab3d/README.md
A	docs/fab3d/SCIENCE-DEC01.md
A	docs/integration/DEC01-PROGRESS.md
A	docs/integration/DEC01-SCIENCE-REVIEW.md
M	learning-electromagnetic/README.md
M	learning-electromagnetic/app.js
A	learning-electromagnetic/cooper-pair.css
A	learning-electromagnetic/cooper-pair.js
A	learning-electromagnetic/explore.js
M	learning-electromagnetic/index.html
M	learning-electromagnetic/styles.css
M	learning-hcp.html
M	learning-hydrogen/README.md
M	learning-hydrogen/app.js
M	learning-hydrogen/content.js
M	learning-hydrogen/index.html
M	learning-hydrogen/model.js
M	learning-mof/README.md
M	learning-mof/app.js
M	learning-mof/model.js
M	learning-mof/styles.css
M	learning-scenes/lecture3.js
M	learning-scenes/model3.js
M	learning-shared/content.js
M	learning-shared/scene-core.js
M	package.json
M	src/fab3d/main.js
A	src/fab3d/plasma-view.js
A	src/fab3d/plasma.js
A	src/fab3d/process-ui.js
M	src/fab3d/process.js
A	src/fab3d/recipe.js
M	src/fab3d/software.js
M	src/fab3d/style.css
M	src/fab3d/surface.js
A	tests/cooper-pair.test.cjs
A	tests/fab3d/reactions.spec.cjs
A	tests/fab3d/reactions.test.mjs
A	tests/pages/platform-audit.spec.cjs
A	tests/pages/remaining.spec.cjs
A	tests/platform-audit.test.cjs
A	tests/remaining-models.test.cjs
```

## 8. 실제 화면

데스크톱·모바일 Chromium에서 화면을 직접 생성하고 확인했다. 아래는 실제 캡처이며 합성한 3D 예시가 아니다. 전체 단원/폭별 캡처는 CI의 learning/ALE evidence artifact에 저장된다.

[ALE 전체 장비](dec01-screenshots/ale-overview.png) · [플라즈마 경로·모바일](dec01-screenshots/ale-plasma-mobile.png) · [산화막 표면](dec01-screenshots/ale-oxide.png) · [ALE window](dec01-screenshots/ale-window.png)

[수소 저장 방식](dec01-screenshots/hydrogen-storage.png) · [MOF 열 균형](dec01-screenshots/mof-balanced.png) · [MOF 고급 기체 조작](dec01-screenshots/mof-gas-controls.png) · [쿠퍼쌍·모바일](dec01-screenshots/cooper-mobile.png)

## 9. 검증 결과

| 명령/검사 | 결과 |
| --- | --- |
| `npm run test:fab:model` | 42/42 (기존 30 + 신규 12) 통과 |
| `npm run build:fab` | 성공 |
| `npm run test:fab:browser` | 30/30 통과 (로컬 Chromium 전체 회귀; 같은 엔진의 CI 전체도 통과) |
| `npm run test:learning:model` | 기존 MOF/수소/1–3강 모델·구조 검사 및 Group A 8건·추가 15건 통과 |
| `npm run build:fab:static` | 성공. 재생성 후 `git diff --exit-code -- ale-v092-fab.html` 통과 |
| `npm run test:pages` | 첫 전체 실행 52/55. 3개 실패 원인 수정 후 집중 4/4 통과. MOF 여백 수정 후 5개 폭 검사 5/5 통과. 전체 최종 CI 결과는 아래 참조 |
| `node tests/sim-model.test.js` | 기존 노출시간 포화/모형 검사 통과 |
| `node --check` 및 `git diff --check` | 변경 스크립트 문법·공백 검사 통과 |
| 본인 전용 검토 안내 페이지 | 1440/390px, 내부 링크 15개, 가로 넘침·페이지 JS 오류 없음 |

첫 실패 3건은 과거 검토본의 draw/resource 계측 및 이론 패널 선택자를 최신 엔진에 연결하지 않은 부분이었다. 계측을 연결하고, 독립 진공 모형도 정지시킨 상태에서 idle을 검사하며, 이론은 현재 분석 펼침 영역에서 확인하도록 수정했다. 검사를 삭제하거나 기준을 낮춰 숨기지 않았다. 새로 추가한 뒤로 가기 복원 검사도 통과했다. MOF의 추가 CI 실패 3건도 검사 기준을 변경하지 않고 배치 원인을 수정했다. 원인 수정 없이 단순 재실행해서 성공으로 표시한 항목은 없다.

선택적 Linkedom DOM 검사는 설치되어 있지 않아 건너뛰었다. 기존 필수 Chromium 검사가 실제 DOM/CSS/WebGL/software/이동·슬라이더·버튼·키보드·fallback을 검사한다. Linux Chromium/SwiftShader의 관찰 결과이며 실기기 FPS나 모든 Safari/휴대폰 보장은 아니다.

CI: [PR #17 Checks](https://github.com/byeongho02-dev/functional-materials/pull/17/checks)에서 제출 커밋의 전체 결과와 artifact를 확인한다. [초기 통합 CI](https://github.com/byeongho02-dev/functional-materials/actions/runs/46485836345)는 ALE 30 + Pages 56, 총 86건 통과했다. [MOF 확장 배치 CI](https://github.com/byeongho02-dev/functional-materials/actions/runs/46487396885)는 ALE 30건 통과·Pages 53/56으로, 원리 영역 간격을 112px 밀어낸 기존 검사 3건이 실패했다. 고급 조작을 기존 원리 영역 안으로 이동하고 기존 간격 검사 3건과 강화한 데스크톱/모바일 검사 2건을 함께 재실행해 5/5 통과했다. 이 보고서를 포함한 최종 제출은 같은 전체 파이프라인으로 검증한다. 최종 CI 상태와 실행 링크는 위 PR 검사 및 PR 설명에 연결한다.

## 10. 자료 확인 범위와 모델 한계

4강 원본 PDF는 저장소에 없으므로 직접 대조했다고 주장하지 않는다. 일부 AIP 원문·UCI PDF에는 접근하지 못해 기관 초록/확인 가능한 자료의 범위만 적용했다. Westlake PDF는 이번에는 접근되어 위상 강성 부분을 확인했다. SSRN의 C₄H₂F₆ ALE 원고는 최종 출판·전문 조건을 확인하지 않았고 수치를 사용하지 않았다.

ALE의 모든 신규 구동값·에너지·제거축은 정성 모형이다. 원자 반응망, 실제 밀도·IEDF·반응속도·MFC 압력 제어·이온 eV·nm/cycle을 풀지 않는다. FC/기상 잔류 이력은 이어지지만 실제 계면 화학 전체의 기억·물질수지 모형은 아니다. history는 최근 200개 완료 cycle을 저장하며 누적 제거 지표는 별도로 유지한다. 반쪽 반응 비교를 실측 synergy라고 부르지 않는다.

## 11. 미완료 및 추가 확인

지원 두 모델과 학습 통합은 구현했다. 미지원 가스/재료의 정량 예측, 4강 강의 원본과의 대조, 실제 장비 보정, 장시간/실기기 성능과 모바일 전용 UI는 이번에 완료한 것으로 보고하지 않는다. 검증된 자료 확보 후 별도 진행한다. main 병합·공개 배포는 사용자 검토를 기다린다.

## 12. 향후 로드맵

[ROADMAP.md](../../ROADMAP.md)에 성능·리소스/초기 로딩, 모바일·접근성, OES/QMS/IEDF/표면 분석, 데이터 입력/정규화/출력, 공통 분석 엔진·공학 계산기·실험노트, 물성 DB/결정 뷰어/자료실, RIE/ALD/PVD·DOE·실험 보정을 기록했다. 이번에는 Research Tools·임의 스펙트럼·새 테마를 만들지 않았다.

## 13. 검토 PR와 단계별 커밋

PR #17은 #15의 검토 브랜치를 대상으로 한다. 두 PR 모두 사용자 승인 전 main에 병합하지 않는다.

- [작업 기준과 재개 기록](https://github.com/byeongho02-dev/functional-materials/commit/b0ca348e917ca5bac3187d4326e95e19e03f4648)
- [단일 Clock의 플라즈마·두 반응 모델](https://github.com/byeongho02-dev/functional-materials/commit/b70b744dc99ee52fc7a790eaec3403bdaedf5850)
- [표면/플라즈마 확대·recipe·그래프](https://github.com/byeongho02-dev/functional-materials/commit/c7bc356c164f01899297f5b713f03ef4a01799ce)
- [Group B 선별 통합·SMA 잔여 수정](https://github.com/byeongho02-dev/functional-materials/commit/d8c674d62fb736c851587666be3227aa555b75ba)
- [MOF 확장 조작의 여백 수정](https://github.com/byeongho02-dev/functional-materials/commit/41fae8e4d13cf72ba56ea4b3e52f5be3e0c457b9)

마지막 MOF 하단 배치 보완과 결과/캡처는 PR의 마지막 커밋에서 함께 확인할 수 있다.

진행/재개 위치는 [DEC01-PROGRESS.md](DEC01-PROGRESS.md)를 따른다.
