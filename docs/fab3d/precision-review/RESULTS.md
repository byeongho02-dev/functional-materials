# ICP ALE 3D 정밀 검토 · 2026-12-04

작업 기준: PR #18 `918264212e8e196409dba2322be53754fc96dd43`.
PR #15의 장비 및 PR #17의 반응을 포함한 통합 검토본에서 별도 브랜치로 진행한다.
main `e6ac1a7`과 세 PR은 미병합 상태로 유지한다. 공개 배포하지 않는다.

## 발견한 문제와 수정 범위

| 확인한 문제 | 수정 | 보존하는 범위 |
| --- | --- | --- |
| 수평 이송 시 포커스 링과 247/609 단면이 교차 | 같은 이송 진행률에서 먼저 리프트하고, 수평 이동 후 하강. 얇은 포크 표식 | 이송 시간·허용 압력·밸브/전원 인터록·웨이퍼 ID |
| 웨이퍼 밑면과 ESC/LL 지지면 및 pedestal 받침 사이 틈 | ESC 상면·LL 3점 지지대·하부 받침을 접촉시키고 리프트 핀 표시 | 기준 웨이퍼 크기·표면 사건 좌표 |
| TMP 상단이 막힌 원통 캡 | 중공 하우징과 단순화한 회전/고정 날개층 | TMP 위치·흡입/토출·backing 경로·회전 상태 |
| RV-L 축이 배관에 거의 직각, RV-M도 비정렬 | 실제 3D 배관 접선에 밸브 보어 정렬 | Main 배기 경로·밸브 상태 |
| LL 배관 끝점이 Rotary의 모터 하우징에 연결 | RV-L 이후 배관을 펌핑 하우징의 유입부로 연결하고 collar 표시 | 독립 Rotary 위치·RV-L 상태·진공 계산 |
| 본체·RF/MFC·펌프가 지지 없이 떠 보임 | 낮은 대비의 단순 프레임·선반·받침 | 배관/케이블 끝점·장비 배치 및 UI |
| 매칭 상자가 코일 구성요소에 속하고 선택 시 형상 강조 없음 | 실제 매칭 상자의 소유 그룹 수정, 원래 재질을 복원하는 미세 강조 | 기존 선택 조작·램프 상태·PBR 재질 |
| 발광 타원체 하단이 0.36으로 웨이퍼 아래까지 내려감 | 벌크 영역 안에만 발광 체적 배치 | Source/Bias 상태·입자/반응 모델 |
| 퍼지 표식 S02–S09가 S01 사건을 참조 | 각 site의 실제 precursor-inlet 사건 연결 | 사건 배열·시각·모든 반응 결과 |
| CPU 대체 화면의 기준면 높이가 WebGL과 다르고 입자가 벽 위에 마지막으로 덧그려짐 | 같은 바닥 높이와 삼각형/입자 Painter 깊이 순서 사용 | CPU 투영 방식·기존 대체 화면 조작 |

최초 기하 기록은 [baseline-audit.json](baseline-audit.json)에 있다.
기존 이송 슬롯·Quartz/코일 간격·가스 공급/게이지 연결·Main/LL 배관 분리는 유지한다.
중간 집중 검사에서 인덱스 유무가 다른 메시의 병합 실패를 발견해 별도 배치로 수정했다. 검사 기준은 변경하지 않았으며 최종 모델 검사에서 통과했다.

## 참조 자료와 한계

- [Lam Kiyo 공개 제품 설명](https://www.lamresearch.com/product/kiyo-product-family/): ESC, 챔버 대칭성, plasma-enhanced ALE의 산업적 맥락만 확인. 제품 CAD·사진·치수·고유 기술을 복제하지 않는다.
- [Oxford ICP-RIE 설명](https://plasma.oxinst.com/technologies/icp-rie): ICP source와 기판 bias의 역할 구분을 확인. 실제 상호 결합·이온 에너지는 기존 모형 범위이다.
- [Pfeiffer turbomolecular technology](https://www.pfeiffervacuum.com/us/en/products/vacuum-pumps/turbomolecular/turbomolecular-technology/): 입구·회전/고정 날개 및 backing pump의 역할 참고. 표시한 날개 층수·회전 속도는 실측 장비 사양이 아니다.

좌표·프레임·포크·리프트 간격은 단위 없는 자체 교육용 기하이다. 실제 로봇의 관절·충돌 회피 solver,
RF 정합/열/구조 강도·진공 전도도·sheath 두께·정량 EPC를 계산하지 않는다.
간섭 검사는 조립 상태의 정해진 이송 경로에서 샘플링한 웨이퍼 중앙 단면이다. 전체 CAD 간섭·공차 해석이 아니다.
분해 보기는 의도적으로 부품을 이격하는 교육용 보기이다. CPU 대체 화면은 평균 깊이의 Painter 근사이며 WebGL의 픽셀별 깊이·굴절 정밀도를 보장하지 않는다.
Si/Cl₂/Ar와 SiO₂/c-C₄F₈/Ar의 과학적 가정은 기존 SCIENCE-DEC01 문서를 따른다.
검증되지 않은 가스/재료 조합이나 BF₃ 반응·진단 기능을 추가하지 않는다.

## 전후 실제 브라우저 화면

`node scripts/capture-fab-precision.cjs <출력폴더>`로 같은 1440×1000 화면·카메라·시계에서 촬영한다.
사진이나 생성형 3D 참고 그림이 아닌 실제 로컬 WebGL 캡처이며, 각 폴더의 capture.json에 설정을 기록한다. 썸네일을 누르면 원본 크기로 볼 수 있다.

| 시점 | 수정 전 | 수정 후 |
| --- | --- | --- |
| 전체 정면 | [<img src="screenshots/before/01-front.png" width="320" alt="수정 전">](screenshots/before/01-front.png) | [<img src="screenshots/after/01-front.png" width="320" alt="수정 후">](screenshots/after/01-front.png) |
| 전체 측면 | [<img src="screenshots/before/02-side.png" width="320" alt="수정 전">](screenshots/before/02-side.png) | [<img src="screenshots/after/02-side.png" width="320" alt="수정 후">](screenshots/after/02-side.png) |
| TMP·배기 | [<img src="screenshots/before/03-tmp-exhaust.png" width="320" alt="수정 전">](screenshots/before/03-tmp-exhaust.png) | [<img src="screenshots/after/03-tmp-exhaust.png" width="320" alt="수정 후">](screenshots/after/03-tmp-exhaust.png) |
| 챔버 절개 | [<img src="screenshots/before/04-chamber-cutaway.png" width="320" alt="수정 전">](screenshots/before/04-chamber-cutaway.png) | [<img src="screenshots/after/04-chamber-cutaway.png" width="320" alt="수정 후">](screenshots/after/04-chamber-cutaway.png) |
| Load Lock 이송 | [<img src="screenshots/before/05-loadlock-transfer.png" width="320" alt="수정 전">](screenshots/before/05-loadlock-transfer.png) | [<img src="screenshots/after/05-loadlock-transfer.png" width="320" alt="수정 후">](screenshots/after/05-loadlock-transfer.png) |
| 코일·RF | [<img src="screenshots/before/06-coil-rf.png" width="320" alt="수정 전">](screenshots/before/06-coil-rf.png) | [<img src="screenshots/after/06-coil-rf.png" width="320" alt="수정 후">](screenshots/after/06-coil-rf.png) |
| 플라즈마·쉬스 | [<img src="screenshots/before/07-plasma-sheath.png" width="320" alt="수정 전">](screenshots/before/07-plasma-sheath.png) | [<img src="screenshots/after/07-plasma-sheath.png" width="320" alt="수정 후">](screenshots/after/07-plasma-sheath.png) |
| 표면 반응 확대 | [<img src="screenshots/before/08-surface-reaction.png" width="320" alt="수정 전">](screenshots/before/08-surface-reaction.png) | [<img src="screenshots/after/08-surface-reaction.png" width="320" alt="수정 후">](screenshots/after/08-surface-reaction.png) |

## 검증 및 진행

- 모델 전체 52/52 통과. 새 기하·ID·소프트웨어 깊이 검사 8건과 학습/계산 보존 검사 2건을 포함한다. 양방향 이송 2,378 단면에서 간섭 없음.
- 새 브라우저 집중 검사 3/3 통과: 실제 발광 체적 경계·Source OFF, 리프트/포크와 이송 인터록, 소프트웨어 RF 선택 및 상태 보존.
- 기존 학습 모델 확인 394,026건, Group A 8건 및 추가 21건, 정적 3건과 기존 ALE 포화 모델 검사 통과. 선택적 Linkedom은 미설치로 생략하고 실제 Chromium 검사로 DOM을 확인한다.
- Vite 빌드·정적 HTML 생성 통과. 생성 파일은 751,348바이트이며 SHA-256은 VALIDATION.json에 기록한다.
- 실제 16개 전후 캡처의 페이지 예외 0건. 화면 크기·카메라·공정 시각 일치를 자동 대조했다. 비교 캡처는 정지 상태이므로 FPS 표시가 0일 수 있다.
- Materials Learning 소스와 공통 자산은 기준 브랜치의 Git 객체 및 SHA-256으로 보존한다.
- 이전 학습 전용 작업의 ALE 보존 기록은 수정하지 않는다. 테스트에서는 이번에 허용한 6개 표시/생성 파일만 별도 해시를 적용하며 반응·진공·백업 파일은 기존 해시 그대로 검사한다.

로컬 ALE 전체 브라우저 **33/33 통과**. 초기 검토 커밋 `faff55d`의 학습 브라우저도 **59/59 통과**했다. 마지막 Rotary 유입부 연결 수정은 모델 52/52와 전후 화면으로 다시 확인했다. 최종 커밋의 전체 브라우저 및 제출 CI 결과는 검토 PR 설명과 Checks에 연결한다. 실행 범위와 확인하지 못한 항목은 구분해 보고한다.

## 변경 파일

- 3D 구조: `src/fab3d/chamber.js`, `vacuum-geometry.js`, 새 `spatial-layout.js`.
- 표시: `src/fab3d/main.js`, `software.js`, `plasma.js`, 새 `selection.js`. CSS·HTML UI 원본과 카메라 설정은 유지한다.
- 생성물: `ale-v092-fab.html`만 소스에서 재생성한다. 기존 `ale.html` 및 백업은 유지한다.
- 검사: 새 `tests/fab3d/precision.test.mjs`, `precision.spec.cjs`, `preservation.test.mjs`; `tests/applications.test.cjs`의 과거 ALE 보존 범위를 이번에 허용한 여섯 파일의 명시적 해시로 구분한다. 반응·진공·백업 등 나머지 과거 해시는 그대로 검사한다.
- 도구/검수: `scripts/capture-fab-precision.cjs`, `AGENTS.md`의 현재 작업 범위, 이 폴더의 결과·기하 기록·두 보존 manifest·실행 기록·16개 PNG와 카메라 JSON.

검토가 필요한 후속 범위는 실제 기기/브라우저별 성능, 모든 부품·이송 기구의 정밀 CAD 공차/충돌, 실제 장비 RF·압력·반응 보정이다. 새 solver·연구 진단 기능·지원하지 않는 반응은 이번에 개발하지 않았다.
