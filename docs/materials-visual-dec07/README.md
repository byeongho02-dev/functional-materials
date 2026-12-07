# 학습 화면·시각적 전달력 개선

PR #20이 미병합인 상태를 확인하고 검증된 `9116ceb`에서 별도 브랜치를 만들었습니다. 검토 PR은 [#21](https://github.com/byeongho02-dev/functional-materials/pull/21)이며, base는 `codex/materials-reading-ux-dec04`입니다. 기존 읽기 개선 위에 이번 차이만 검토할 수 있습니다. 검토 단계에서는 main과 공개 GitHub Pages를 보류했습니다. 2026-12-07 사용자 배포 승인에 따라 PR #21의 대상을 main으로 변경하고 최종 CI와 공개 반영을 진행합니다.

검토용 실행 미리보기: https://materials-six-themes-review-bh02.elatedbroth4.chatgpt.site/index.html#learning (소유자 전용). 배포된 소스 커밋과 검사 기록은 미리보기의 `/source.json`, `/validation.json`에서 확인합니다.

## 발견한 문제와 변경

상단 강의 표제·단원 메뉴·반복 과제가 세로 공간을 많이 썼고, ‘이웃 8 / 68%’ 같은 요약은 숫자의 뜻을 처음 배우는 사람에게 알려주지 못했습니다. 계산값과 이를 바꾸는 조작도 떨어져 있었습니다.

전자파 차폐의 네이비·청록 디자인을 유지하면서 **핵심 문장 → 짧은 원리/비교 → 기존 3D와 조작·결과 해석 → 실제 사례 → 펼치는 전체 이론**을 유지했습니다. 새 카드를 모든 단원에 추가하지 않았습니다.

- 1–3강 24단원: 반복 강의명은 ‘학습 범위’, 과제는 모델 머리말로 이동했습니다. 모바일 8단원 메뉴는 현재 단원을 표시하는 native `details`로 바꾸었습니다. 키보드로 열기·선택·닫기가 가능하고 PC에서는 모든 단원을 표시합니다.
- 결정구조: 배위수는 최근접 이웃 수, 원자충진율은 이상적인 구가 단위격자 부피를 채우는 비율로 명시했습니다. 기존 수치·주황 기준 원자·이웃 연결선·공간충진 보기를 연결합니다. FCC ABCABC / HCP ABAB를 함께 비교합니다. 막대의 빈 부분을 실제 재료의 기공률로 해석하지 않도록 안내합니다.
- 생체재료: 기존 병렬 부재 계산의 뼈·임플란트 하중 분담을 같은 색의 막대로 표시합니다. `E`는 재료의 탄성계수, `k=EA/L`은 형상까지 포함한 부품 축강성으로 구분했습니다. 같은 변위·선형 탄성 등 기존 조건과 임상 예측이 아니라는 한계는 유지합니다. 산화피막·내식성·기계 특성, 고관절 사진/부위 선택/3D 연결을 보존합니다.
- SMA: 기존 상 분율 출력만 막대로 표현합니다. 청록/주황은 기존 와이어·상변태 곡선에 대응하며 Ni/Ti 원자종 색과 구별합니다. 내부 상과 거시 형상, 가열 회복과 제하 회복, 초탄성 온도 범위 밖, 편향 스프링 및 구속의 차이를 현재 상태에 맞게 설명합니다. 이력·고정점·변위 계산은 그대로입니다.
- HCP 보조: 상단 breadcrumb를 학습 범위로 옮기고 배위수·충진율의 뜻과 단위를 표시했습니다. 적층·회전·확대·재생의 inline script는 바이트까지 동일합니다.
- 수소 8단원: 분자 H₂와 원자 H, 현재 5단계의 기존 표시를 보존합니다. 조작 카드를 모델 바로 다음에 두고, 아래 과정 재생 버튼으로 시작하면 화면 밖 장면을 보이게 합니다. 기존 `drive` 결과 옆에 흡수 시 생성열 제거/방출 시 열 공급의 이유를 표시합니다. PCT의 α(적은 H가 고용), α+β(두 상 공존), β(H가 풍부한 수소화물) 및 현재 읽는 구간을 기존 그래프에 연결합니다. 곡선·점·.22/.78 모식 구간·평형 계산을 변경하지 않았습니다.
- 차폐/초전도/메타표면: 반복 소개만 범위·심화로 이동했습니다. 기존 동적 단계 설명을 조작부로 옮기고 RAT 막대의 에너지 의미와 표피 깊이 정의를 연결했습니다. 위상을 ‘한 주기 안의 진동 위치’로 정의하고 기존 조향 해석을 바로 표시합니다. Cooper 7단계와 갭/강성/결맞음 조작, YBCO와 전통적 BCS 구분은 그대로입니다.
- MOF 9단원: 배위결합을 첫 문장에서 전자쌍 공유로 설명하고, 마디/링커/기공 선택 시 기존 역할 정의를 강조합니다. 기체가 입구에 들어갈 수 있는지와 표면 친화력을 구분하며 기존 압력/온도의 정성적 흡착 경향을 결과 옆에 설명합니다. 단일 가상 A/B 모델, SEM 축척·실제 구조와 개념 모델 구분, 이미지·확대·출처는 보존합니다. 퀴즈는 추가하지 않았습니다.

동일한 `metrics` 요소를 조작 옆으로 이동하여 숫자를 이중으로 출력하지 않습니다. 원래 긴 동적 관찰 문장과 이론은 심화에 보존합니다.

## 동일 조건 전후 측정

Chromium, 1440/390 × 1000 CSS px, reduced motion, 같은 초기 단원·조건·정지 상태, 이미지 로드 후 스크롤 0입니다. ‘한글’은 첫 viewport만이 아니라 기본 펼침 상태 페이지 전체에 표시되는 한글 음절 수입니다.

| 단원 / 폭 | 기본 한글 | 캔버스 시작 Y(px) | 캔버스 높이(px) | 핵심 글자 |
|---|---:|---:|---:|---:|
| 결정구조 / 1440 | 746 → 848 | 805 → 478 | 481 → 660 | 20 → 20px |
| 응력차폐 / 1440 | 807 → 855 | 791 → 486 | 340 → 660 | 20 → 20px |
| MOF 기초 / 1440 | 576 → 567 | 684 → 519 | 418 → 418 | 20 → 20px |
| 결정구조 / 390 | 746 → 828 | 1116 → 745 | 350 → 350 | 19 → 19px |
| 응력차폐 / 390 | 807 → 834 | 1056 → 685 | 350 → 350 | 19 → 19px |
| MOF 기초 / 390 | 576 → 567 | 1120 → 855 | 355 → 355 | 19 → 19px |

대표 PC 화면의 모델 시작 위치를 24–41%, 모바일을 24–35% 앞당겼습니다. 숫자 정의를 보강해 결정구조/응력차폐의 기본 글자 수는 조금 늘었습니다. 본문·핵심·3D를 축소하지 않았습니다. 기존 자동 높이 맞춤으로 PC 모델은 더 커졌고, 모델 너비·모바일 높이·사례 카드 높이는 그대로입니다.

원시 위치·서체·너비·사례 높이: [measurements.json](measurements.json). EMI의 소개/조작 영역과 닫힌 모바일 메뉴의 높이는 상속한 캡처 도우미의 누락된 selector를 보완한 [LAYOUT-EXTRA.json](LAYOUT-EXTRA.json)에 있습니다. 닫힌 단원 메뉴의 nav 좌표가 `null`인 것은 요소 제거가 아닙니다. [PHASE1-MEASUREMENTS.json](PHASE1-MEASUREMENTS.json)은 대표 화면 구현 시점 기록입니다.

이 수치는 UI 비교용이며 실제 학습 효과를 실험으로 입증한 결과가 아닙니다.

## 실제 브라우저 전후 화면

같은 1000px 높이의 첫 화면 원본입니다. 최종 수소 조작 배치는 [PC](screenshots/hydrogen-1440-after.png) / [모바일](screenshots/hydrogen-390-after.png)에서도 볼 수 있습니다.

| 단원 | PC 전 / 후 | 모바일 전 / 후 |
|---|---|---|
| 결정구조 | [전](screenshots/crystal-1440-before.png) / [후](screenshots/crystal-1440-after.png) | [전](screenshots/crystal-390-before.png) / [후](screenshots/crystal-390-after.png) |
| 응력차폐 | [전](screenshots/stress-1440-before.png) / [후](screenshots/stress-1440-after.png) | [전](screenshots/stress-390-before.png) / [후](screenshots/stress-390-after.png) |
| MOF | [전](screenshots/mof-1440-before.png) / [후](screenshots/mof-1440-after.png) | [전](screenshots/mof-390-before.png) / [후](screenshots/mof-390-after.png) |

## 과학적 범위와 보존

새 엔진·테마·측정 데이터·성능 예측식·외부 라이브러리를 추가하지 않았습니다. 설명은 기존 검수 문헌과 원문에 근거합니다: [기존 과학 검토](../integration/DEC01-SCIENCE-REVIEW.md), [실제 사례 검수](../materials-quality-dec01/RESULTS.md), 각 단원의 참고자료/심화 조건.

- 결정구조만으로 실제 강도·연성을 단정하지 않습니다. SEM 결정립과 원자 격자 모형의 규모는 기존 사례 설명에서 구분합니다.
- 응력차폐는 같은 변위의 병렬 부재 모형이며 실제 인체 응력·골흡수·임상 결과를 계산하지 않습니다.
- 상 분율/열·시간/PCT 구간은 기존 교육용 가정입니다. 수소 4강 원본 PDF 직접 대조 미완료도 유지합니다. 고압 기체 탱크·NiMH 전지·금속수소화물 기체 저장 용기를 동일시하지 않습니다.
- BCS 포논/쿠퍼쌍 개념을 YBCO의 확정된 쌍 형성 기작으로 일반화하지 않습니다. 갭과 위상 강성은 다른 개념입니다.
- MOF 수치·기공 접근성·가상 A/B 단일 기체는 실제 혼합 기체 분리나 CO₂ 포집량 예측이 아닙니다.
- [PRESERVATION.json](PRESERVATION.json)의 99개 ALE/엔진/원문/이미지/기존 검사 파일과 HCP inline script가 PR20과 동일합니다. 새 보존 검사를 학습 테스트에 연결했습니다.
- 기존 19개 UI 파일의 정확한 허용 해시만 갱신했습니다. 종전 기록은 [PR20-UI-REVISION.json](PR20-UI-REVISION.json)에 보존하고, 보호 경로와 기존 검사 코드는 변경하지 않았습니다. CI가 기대 해시를 자동 생성하지 않습니다.

## 변경 파일과 검증

페이지: `learning-lecture1.html`, `learning-lecture2.html`, `learning-lecture3.html`, `learning-hcp.html`, `learning-hydrogen/index.html`, `learning-mof/index.html`, `learning-electromagnetic/index.html`.

표시/스타일: `assets/learning-common.css`, `learning-shared/reading.js`, `learning-shared/ui.js`, `learning-shared/group-a-content.js`, `learning-hydrogen/app.js`, `learning-mof/app.js`, `learning-mof/learning.js`, `learning-electromagnetic/styles.css`, `learning-electromagnetic/cooper-pair.css`.

검사/기록: native 메뉴 도우미와 기존 Pages 탐색 절차, `visual-learning.spec.cjs`, `visual-preservation.test.cjs`, `package.json`, 정확한 UI 해시 기록, `AGENTS.md`, 본 폴더. 보호한 계산·기하 엔진과 ALE 소스·생성물은 수정하지 않았습니다.

검사 명령·횟수·첫 실패 및 수정·잔여 한계는 [VALIDATION.md](VALIDATION.md), 단계별 재개 위치는 [PROGRESS.md](PROGRESS.md)에 정리합니다. 실제 비전공자/전공자 학습자 평가와 수소 원본 PDF 대조는 별도로 필요합니다.
