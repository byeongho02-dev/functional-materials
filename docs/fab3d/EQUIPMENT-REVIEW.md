# ALE 외부 장비 구조 검토 · 2026-11-30

## 기준과 보존 범위

main c042176e212ad21102b35f5c56b4b34a93e06553에서 시작했습니다. #12의 진공·이송,
#13의 통합 제어·독립 LL Rotary, #14의 Materials Learning 디자인을 먼저 확인했습니다.
작업 폴더의 사용자 변경은 없었습니다. 미병합 #11 등 이전 검토 브랜치를 main으로
간주하거나 가져오지 않았습니다. 별도 codex/ale-lower-exhaust-review에서 수정합니다.

ProcessClock의 사건·시각·site/event ID·단계 계산, SurfaceView, 진공 초기값·한계값,
웨이퍼 번호·이송 경로·독립 LL 펌프 및 기존 8개 이진 밸브를 유지합니다.
Materials Learning·index.html·백업 ALE 파일과 배포 설정을 변경하지 않습니다.
모바일 전용 UI, Research Tools, 원격 라디칼 발생기나 새로운 solver는 추가하지 않습니다.

## 발견과 수정 전후

| 대상 | 기존 구현 | 이번 수정 |
| --- | --- | --- |
| TMP | Main 오른쪽 측면의 펌프·수평 배기 연결 | Main 하부 오프셋, ESC와 RF feed를 피한 수직 스택 |
| 배기구 | 바닥 판은 막혀 있고 본체의 별도 펌프 부품에는 이전 측면 형상이 남음 | 환형 배기 바닥과 Main 바닥에 실제 bore, 공통 좌표로 스택을 연결 |
| TV / GV-M | 스로틀 이름은 있으나 별도 개도·격리 구분 없음 | TV 개도 제어와 GV-M 격리를 구분, 기존 backing·러핑 인터록 보존 |
| Foreline | 이전 TMP 좌표에서 Dry manifold로 연결 | TMP 측면 토출구 → FV → manifold → Dry로 이동; RV-M·LL은 독립 경로 유지 |
| RF·가스 | 코일 단자와 gas manifold까지의 일부 연결만 표현 | RF 발생기·매칭 케이블, bias 경로, 공급부/MFC 및 대표 게이지 Geometry·설명 보강 |
| 상태 조작 | 두 RF 스위치와 수동·자동·계통도 제어가 같은 상태를 사용 | 기존 제어를 유지하고 램프·TV·설명을 그 상태에 연결; 별도 중복 RF 스위치 없음 |
| 상태 안내 | 준비 조건이 회복되어도 이전 차단 이유가 RF 설명에 남을 수 있음 | 현재 진공 허용 조건과 Source/Bias 상태로 안내를 갱신; RF는 자동 재시작하지 않음 |
| 배기 표식 | 생성물 표식이 이전 측면 출구로 향함 | 같은 사건 ID를 하부 스택과 foreline/backing 경로로 연결 |
| 시점·표시 | 4개 카메라, 투명은 본체에만 적용 | Side 추가, 하부 시야 보정, TMP·LL 외벽도 기존 투명 조작에 연결 |

연결 파이프는 TV·GV-M의 플랜지에서 끝내 내부 판을 가리지 않도록 했으며,
Foreline 밸브의 축도 배관 방향에 맞췄습니다. 좁은 계통도에서 Vent-M/Vent-L과
챔버 이름이 겹치던 라벨 위치만 조정했고 모바일 전용 화면은 새로 만들지 않았습니다.

## 자료에서 확인한 범위와 설계 가정

- [KR19990080587A · 식각 장비 세정장치](https://patents.google.com/patent/KR19990080587A/en):
  공개 명세서의 하부 배기라인, throttle·gate·turbo·foreline isolation·dry 및
  러핑 우회 경로의 연결을 확인했습니다. 해당 장비를 복제하거나 특허 도면을
  추적하지 않았습니다. 하부 스택은 가능한 구성의 하나이며 모든 ICP의 필수 배치는 아닙니다.
- [VAT · Control / Isolation combo valves](https://www.vatgroup.com/news/project-news/less-is-more-many-good-reasons-speak-for-combo-vacuum-valves):
  throttle에 해당하는 제어 기능과 기밀 격리 기능의 구분을 확인했습니다.
  실제 통합 밸브도 있지만 이 교육 모형은 두 역할을 구별해 보여 줍니다.
- [Pfeiffer · Turbomolecular pumps](https://www.pfeiffervacuum.com/no/en/knowledge/vacuum-technology/knowledge-book/4-vacuum-generation/4.9-turbomolecular-pumps.html):
  rotor/stator의 운동량 전달, 분자유동 조건과 backing pump의 필요성을 확인했습니다.
  이 모형의 회전 속도·시동·감속 시간은 제조사 수치나 운전 절차가 아닙니다.
- [Argonne CNM · Nanofabrication and Devices](https://cnm.anl.gov/group/Nanofabrication-and-Devices/348):
  ICP source와 RF의 자동 impedance matching을 설명하는 기관 자료를 참고했습니다.
  문헌 장비의 전력 수치는 가져오지 않았습니다. Source/Bias 램프는 기존 스위치의 표시입니다.
- [MKS · Etch용 capacitance manometer](https://www.mks.com/f/e28h-heated-capacitance-manometers-etch-sensor):
  공정 압력용 센서의 역할과 선택한 범위를 확인했습니다. 3D 헤드는 특정 제품 복제가
  아니며 전체 압력 범위의 정확한 센서 응답을 나타내지 않습니다.
- [MKS · Mass flow controllers](https://api.p1.mks.com/mam/celum/celum_assets/mks/resources/MassFlowProductFamily-DS.pdf):
  가스 공급 유량 제어의 역할만 참고했습니다. MFC 유량·가스 혼합비는 조작하거나 계산하지 않습니다.

밸브·배관·RF 케이블의 구체적 크기와 오프셋은 가독성·간섭 회피를 위한 자체 설계입니다.
기계 제작 공차, 열·화학적 적합성, 진공 전도도, 압력 피드백, 실제 이온 에너지·식각량을
계산한 결과가 아닙니다. Remote Radical Source는 현재 ICP의 이온/라디칼 역할과
다른 반응 경로를 섞게 되므로 이번에는 추가하지 않습니다.

TV 개도는 기존 Main 고진공 배기식의 속도 계수에만 곱합니다. 가스 부하가 일정할 때의
정상상태 압력 조절을 재현하지 않으며 0%도 인증된 격리를 의미하지 않습니다.
TMP 정지에는 TV가 닫혀 있어도 GV-M 격리를 요구합니다. 자세한 가정·순서는 VACUUM.md에 있습니다.

## 검증

기존 모델 기준선 25건과 1440px 브라우저 기준선을 먼저 실행했습니다.
새 검사는 하부 bore의 개방, ESC와 배기구의 이격, TV/GV/TMP 순서,
배기 표식 연속성, 개도별 배기 속도, backing 인터록 및 LL 독립성을 다룹니다.
브라우저에서는 정면·측면·절개·투명·분해·설명 선택·WebGL fallback과 기존 진공/이송을 확인합니다.
신규 캡처는 preview/equipment-layout/에 기록합니다.

초기 전체 브라우저 검사에서는 24/26건을 통과했습니다. 실패 2건의 기록을 확인한 결과,
이송 중 닫기 검사가 느린 브라우저에서는 이송 완료 후 클릭될 수 있었고, CPU 대체 화면은
계속 움직이는 장면을 캡처하다 제한 시간에 도달했습니다. 인터록 검사는 이송 중 상태를
고정해 닫기 거부를 확인하고 다시 운전을 이어 가도록 보완했습니다. CPU 대체 화면도
실시간 조작을 먼저 검증한 뒤 정지 상태로 캡처합니다. 실제 이송 시간·인터록·대체 렌더러를
이 검사에 맞춰 바꾸지 않았습니다. 보완한 검사와 전체 검사를 다시 실행합니다.

### 실행 결과와 검증 범위

기능 변경 커밋 3b755d1의 [GitHub CI 실행](https://github.com/byeongho02-dev/functional-materials/actions/runs/46371225053)은
성공했습니다. Ubuntu 24.04, Node 22, Playwright 1.58.2 / Chromium 145.0.7632.6 환경입니다.

| 검사 | 결과 |
| --- | --- |
| npm run test:fab:model | 30/30 통과 |
| npm run build:fab, npm run build:fab:static | 통과 · 런타임 CDN/npm import 없는 정적 HTML 생성 |
| npm run test:fab:browser | 26/26 통과 · 3D/진공/이송/TV/계통도/대체 화면 |
| npm run test:pages | 학습 모델 검사·정적 검사 3/3·브라우저 44/44 통과 |
| 생성물 일치 확인 | build:fab:static 후 커밋된 ale-v092-fab.html과 차이 없음 |
| 기존 ALE 모델·변경 JS 구문·git diff --check | 통과 |

로컬 Chromium 156.0.8078.79에서는 같은 26건 중 24건을 통과한 뒤,
글꼴 크기 차이로 모바일 계통도의 텍스트 간격이 부족한 2건을 발견했습니다.
Vent-M/Vent-L 라벨 간격만 더 확보하고 정적 HTML을 다시 생성한 후
390×844·360×800 두 검사를 모두 재통과했습니다. 이 마지막 수정은 물리 모델·운전 로직을
바꾸지 않습니다. 정적 진입점의 데스크톱·모바일 이동/3D/fallback/장비 제어도 다시 확인했습니다.

Linkedom을 사용하는 선택적 DOM 검사는 의존성이 없어 생략되며, 실제 DOM·CSS·WebGL은
위 Playwright 브라우저 검사로 검증했습니다. 정면·측면·절개·투명·분해와 WebGL 미지원 및
컨텍스트 손실, 이송 중 게이트 닫기 거부, W001→W002 교체·복귀를 포함합니다.
CI 캡처·JSON은 같은 실행의 icp-preview-test-evidence 아티팩트에 보존했습니다.
이 표 이후 완료된 추가 로컬 실행 결과는 [검토 PR #15](https://github.com/byeongho02-dev/functional-materials/pull/15)에 기록합니다.
제조사 장비의 실측 검증이나 실제 기기 운전 지침으로 주장하지 않습니다.

## 변경 파일

- 구조·장비: src/fab3d/equipment-layout.js, chamber.js, vacuum-geometry.js
- 동작·상태: src/fab3d/vacuum-model.js, vacuum-ui.js, main.js, process.js
- 표시: src/fab3d/cameras.js, style.css, ale-v092-fab-preview.html
- 정적 생성물: ale-v092-fab.html (원본에서 build:fab:static으로 생성)
- 검사: tests/fab3d/equipment.test.mjs, equipment.spec.cjs, model.test.mjs, vacuum.spec.cjs
- 문서: docs/fab3d/README.md, VACUUM.md, EQUIPMENT-REVIEW.md
- CI 증거 보존: .github/workflows/validate-fab-preview.yml

SurfaceView·software renderer의 원본 구현, 학습 콘텐츠·홈 화면·기존 ALE 백업은 변경하지 않습니다.

## 후속 검토

실제 장비별 배기 전도도·가스 부하·정상상태 압력 제어, RF 정합·ESC DC 공급,
배관 가열·abatement·가스 안전 설비, 전체 기계 clearance는 별도 범위입니다.
압력·전력·물질수지를 연결한 정량 모델은 검증 데이터와 별도 요구사항을 확보한 뒤 검토합니다.
