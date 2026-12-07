# ICP ALE 기존 3D 모델 정리 · 2026-12-07

초기 검토는 main `d2df42d3b28c456ed50ffd2b9dd01691dec6b10b`(PR #19)에서 별도 ALE 브랜치로 진행했다. 아래 전후 비교와 초기 수치는 c0b195e 검토 기록이다. 이후 사용자가 배포를 승인하여 최신 학습 배포 main `caea7e9`와 통합한다. **최신 통합 기준/모델 59·브라우저 103개 범위는 [MAIN-INTEGRATION.md](MAIN-INTEGRATION.md), 최종 검사·공개 배포 결과는 [PR #22](https://github.com/byeongho02-dev/functional-materials/pull/22)에 기록한다.**

## 실제 발견 사항과 수정

| 기존 문제 | 수정 및 이유 | 유지한 부분 |
| --- | --- | --- |
| 환형 배기 플레이트 위 반복 은색 막대 | 배치 후보 28개 중 포트 위치를 제외하고 생성되던 **27개 전부 제거**. 계산과 연결되지 않은 표시 요소였다. 새 장식은 추가하지 않음 | Annulus 플레이트·원형 벽·하부 보어·부품 ID/선택·분해/절개 |
| 장비 크기의 웨이퍼가 격자 바닥처럼 보임 | LineSegments 격자 전체 제거. 반응 확대 화면의 기존 원자·결합·Site 표시는 유지 | 200 mm 기준 지름·notch·두께·좌표·지지 높이·이송 경로 |
| 웨이퍼/ESC/링이 비슷하게 밝고 원판 층이 혼동됨 | 매끄러운 청회색 웨이퍼, 무광 척 세라믹, 별도 회색 edge ceramic과 금속의 반사 차이를 조정 | 모든 ESC/Focus Ring 기하·접촉·이송 간격 |
| 검은 공급 핀이 절개된 매니폴드 앞에 남아 웨이퍼 위 막대처럼 보임 | 같은 16개 공급 위치/높이에서 짧은 중공 테이퍼 노즐로 표현. 매니폴드와 같은 절개 적용 | 가스 공급 경로·입자 생성/반응·공급구 개수/방향 |
| 창·금속/liner 투명 셸이 겹쳐 내부 대비가 낮음 | Quartz alpha와 재질 반사, 부품별 셸 alpha 조정. 창/셸은 같은 투명 renderOrder에서 Three의 정렬을 사용하고 depthWrite를 끈 뒤 해제 시 복구 | 기존 투명·절개·분해 조작, 창 두께/위치·연속 Coil/RF 연결 |

장비 UI·CSS·카메라·라벨·플라즈마 렌더/표면 반응·진공 및 외부 장비 소스는 수정하지 않았다. 기존 RF/MFC는 단자·케이블·패널이 이미 구분되고, TMP·Dry/Rotary·밸브와 받침도 연결되어 있어 재개발/장식을 추가하지 않았다. 낮아진 내부 가림과 격자 제거로 입자/표면 표식의 대비를 높인다.

## 보존과 진행 학습 브랜치

- `PRESERVATION.json`에 main 기준 **128개** 학습·런타임·기존 검사·빌드 입력 해시를 기록하고 현재 파일과 대조했다. 학습/공통 자산/홈페이지 **67개는 모두 동일**하다.
- ProcessClock·recipe·두 반응·site/event·plasma transport·surface·그래프·vacuum model/UI·interlock·spatial-layout·TMP/LL 배관·리프트/이송·카메라·소프트웨어 투영 코드는 원본 그대로다. 바뀐 런타임 소스는 `chamber.js` 하나다.
- 웨이퍼/ESC/Focus Ring/Coil 등 **10개 유지 부품**의 메시 좌표·인덱스·변환 해시가 main과 같다. 바뀐 형상은 배기부 막대와 가스 노즐뿐이다.
- main에서 기존 모델 52개/장비 브라우저 33개/Pages 브라우저 59개를 확인했다. 기존 검사 파일은 삭제하거나 축소하지 않았다. 표시 보완 검사 6개와 브라우저 2개를 추가해 이번 전체 대상은 **모델 58개 / 브라우저 35+59개**다.
- 과거 `precision-review/ALE-CHANGES.json`과 학습 보존 문서는 유지했다. `tests/applications.test.cjs`는 기존 before 해시가 일치하는 **chamber.js와 생성 HTML 두 경로만** 새 표시 해시로 검사한다. 나머지 모델·백업 예외를 허용하지 않는다.
- 진행 PR #20 `9116ceb`, #21 `6713fbb`의 ALE 런타임은 main과 같았다. 두 학습 PR은 이 브랜치에 병합하지 않는다. 향후 양쪽을 통합할 때 각 작업의 승인된 UI/표시 범위에 맞춰 보존 해시 기준을 함께 갱신해야 한다.

## 동일 시점의 실제 브라우저 전후 화면

`node scripts/capture-fab-visual-cleanup.cjs <출력폴더>`로 실제 Chromium/WebGL을 촬영했다. 1440×1000의 동일 화면·카메라·선택 부품·공정 시각을 쓴다. 각 `capture.json`의 snapshot/사건 해시도 같다. 참고 렌더링이나 생성형 이미지가 아니다. 비교를 위해 공정을 정지해 FPS가 0으로 보일 수 있다. 이미지를 누르면 원본을 연다.

| 시점 | 수정 전 | 수정 후 |
| --- | --- | --- |
| 전체 장비 정면 | [<img src="screenshots/before/01-front.png" width="320" alt="수정 전">](screenshots/before/01-front.png) | [<img src="screenshots/after/01-front.png" width="320" alt="수정 후">](screenshots/after/01-front.png) |
| 전체 장비 측면 | [<img src="screenshots/before/02-side.png" width="320" alt="수정 전">](screenshots/before/02-side.png) | [<img src="screenshots/after/02-side.png" width="320" alt="수정 후">](screenshots/after/02-side.png) |
| 챔버 내부 절개 | [<img src="screenshots/before/03-chamber-cutaway.png" width="320" alt="수정 전">](screenshots/before/03-chamber-cutaway.png) | [<img src="screenshots/after/03-chamber-cutaway.png" width="320" alt="수정 후">](screenshots/after/03-chamber-cutaway.png) |
| 환형 배기부 · 방사 막대 | [<img src="screenshots/before/04-exhaust-annulus.png" width="320" alt="수정 전">](screenshots/before/04-exhaust-annulus.png) | [<img src="screenshots/after/04-exhaust-annulus.png" width="320" alt="수정 후">](screenshots/after/04-exhaust-annulus.png) |
| 웨이퍼 · ESC | [<img src="screenshots/before/05-wafer-esc.png" width="320" alt="수정 전">](screenshots/before/05-wafer-esc.png) | [<img src="screenshots/after/05-wafer-esc.png" width="320" alt="수정 후">](screenshots/after/05-wafer-esc.png) |
| Coil · Quartz Window | [<img src="screenshots/before/06-coil-quartz.png" width="320" alt="수정 전">](screenshots/before/06-coil-quartz.png) | [<img src="screenshots/after/06-coil-quartz.png" width="320" alt="수정 후">](screenshots/after/06-coil-quartz.png) |
| 하부 TMP · 배기부 | [<img src="screenshots/before/07-tmp-exhaust.png" width="320" alt="수정 전">](screenshots/before/07-tmp-exhaust.png) | [<img src="screenshots/after/07-tmp-exhaust.png" width="320" alt="수정 후">](screenshots/after/07-tmp-exhaust.png) |
| 플라즈마 · Sheath | [<img src="screenshots/before/08-plasma-sheath.png" width="320" alt="수정 전">](screenshots/before/08-plasma-sheath.png) | [<img src="screenshots/after/08-plasma-sheath.png" width="320" alt="수정 후">](screenshots/after/08-plasma-sheath.png) |
| ALE 표면 반응 | [<img src="screenshots/before/09-surface-reaction.png" width="320" alt="수정 전">](screenshots/before/09-surface-reaction.png) | [<img src="screenshots/after/09-surface-reaction.png" width="320" alt="수정 후">](screenshots/after/09-surface-reaction.png) |

## 검증 기록과 확인 범위

- 모델 **58/58**, 기존 applications **6/6**, 새 WebGL/CPU 집중 브라우저 **2/2**를 직접 실행해 통과했다.
- 환형 배기부 112개 수직 ray에서 플레이트 위 막대 검출이 **27→0**이다. 플레이트가 남고 하부 보어가 열려 있음을 별도 검사한다.
- 16개 노즐의 중심 보어/둘레 형상과 매니폴드 절개, 투명/불투명 왕복 시 깊이 쓰기·부품 위치 보존, 유지 부품 기하 해시를 검사한다.
- 전후 18개 캡처 페이지 예외 **0건**. 카메라·공정 시각·snapshot/사건 배열 해시 일치를 자동 대조했다.
- 정적 빌드로 `ale-v092-fab.html`을 재생성했다(**751,266바이트**). 직접 편집하지 않았으며 DISPLAY-CHANGES.json에 before/after SHA-256을 기록한다.
- 최종 head의 전체 장비 35/Pages 59 브라우저, 학습 모델, 정적 일치 및 CI 결과는 검토 PR 설명과 Checks에 기록한다. 실행하지 않은 검사를 통과로 표기하지 않는다. 선택적 Linkedom은 설치되지 않았으며 실제 DOM은 기존 Chromium 검사 대상이다.
- 본인 전용 실행 미리보기는 검토 PR과 최종 답변에 연결한다. 교육자료용 기존 개인 미리보기와 공개 GitHub Pages는 갱신하지 않는다.

## 변경 파일

- 표시 소스: `src/fab3d/chamber.js`.
- 생성물: `ale-v092-fab.html`.
- 검사: 새 `tests/fab3d/visual-cleanup.test.mjs`, `visual-cleanup.spec.cjs`; 기존 `tests/applications.test.cjs`의 명시적 표시 해시 체인 추가.
- 재현 도구: `scripts/capture-fab-visual-cleanup.cjs`.
- 기록: 이 폴더의 진행·결과·해시·기하 검토와 전후 18장/카메라 JSON. 실제 전체 경로는 CHANGED-FILES.json에 있다.

## 자료와 모델의 한계

기존 [정밀 검토](../precision-review/RESULTS.md)와 [과학적 적용 범위](../SCIENCE-DEC01.md)를 따른다. [Lam Kiyo 공개 설명](https://www.lamresearch.com/product/kiyo-product-family/), [Oxford ICP-RIE](https://plasma.oxinst.com/technologies/icp-rie), [Pfeiffer TMP 원리](https://www.pfeiffervacuum.com/us/en/products/vacuum-pumps/turbomolecular/turbomolecular-technology/)는 부품의 일반 역할을 참고하는 자료이다. 제조사의 CAD·텍스처·장비 사진을 새로 복제하지 않았다.

재질 색·반사·투명도·노즐 테이퍼는 가시성을 위한 자체 교육용 가정이다. 실제 웨이퍼 광학 상수, ESC/Focus Ring 재료/치수, 장비 도면을 재현한 것으로 표현하지 않는다. 200 mm는 기준 웨이퍼 직경이며 원자 확대와 실제 크기가 이어지지 않는다.

112개 배기 ray와 기존 2,378개 이송 단면은 지정 경로의 기하 표본 검사이다. 전체 CAD 공차/충돌, 전도도/유동/압력장, RF/쉬스, 열·표면 물성을 계산하지 않는다. CPU 대체 화면은 같은 기하/재질의 Painter 근사이고 WebGL의 픽셀별 투명 깊이 정밀도를 보장하지 않는다.

실기기 GPU·Safari/Firefox·장시간 운전·실제 장비/측정 보정은 남은 검증 범위다. BF₃/CHF₃ 등 새 반응·진단·Research Tools·모바일 전용 UI·대규모 성능 작업은 이번에 추가하지 않았다.
