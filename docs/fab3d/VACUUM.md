# ICP ALE · 통합 장비 화면

챔버·ALE와 진공 운전·Load Lock을 하나의 작업 공간, 하나의 3D 뷰포트에서
조작합니다. 별도 작업 공간 탭을 없앴으며 #chamber / #vacuum 주소는 모두
같은 장비 화면을 엽니다. 배관 계통도는 참고 대화상자로 열며 이를 열거나 닫아도
공정 시계·RF·펌프 상태를 유지합니다.

왼쪽에는 RF·펌프·8개 밸브, 중앙에는 전체 장비·압력·카메라·4단계 ALE,
오른쪽에는 표면 사건·진공 자동 시퀀스·도어·이송 제어를 배치합니다.
3D 표시·부품을 펼치면 particle budget, 분해 슬라이더와 기존 12개 부품을
조절합니다. 부품 이름을 누르면 오른쪽에 설명이 펼쳐집니다.

## 독립 배기 경로

| 경로 | 연결 |
| --- | --- |
| Main 고진공 | Main → GV-M → TMP → FV → Main Dry Pump |
| Main 러핑 | Main → RV-M → Main Dry Pump |
| Load Lock 저진공 | Load Lock → RV-L → 전용 Rotary Pump |
| 이송 | Main ↔ GV-L ↔ Load Lock |
| 벤트 | Vent-M, Vent-L, Main 포어라인 Vent-F |

LL 배관은 Main Dry Pump manifold에 연결하지 않습니다. Main 펌프가 꺼져 있어도
Rotary Pump로 LL을 배기합니다. LL 배기·벤트 중에는 GV-L을 닫아 격리하며,
Main TMP 감속이나 Main RF/ALE 정지를 요구하지 않습니다.
GV-L을 열 때는 두 RF를 끄고 양쪽 압력을 맞춰야 합니다.
Main 러핑에는 GV-M 격리·TMP 감속 완료·FV 닫힘이 필요합니다.

3D에도 별도 Rotary Pump, RV-L과 독립 배관을 구성했습니다.
도어·게이트·밸브·웨이퍼는 같은 모델 상태로 동작합니다. WebGL 미지원 시 같은
Geometry의 CPU 투영 대체 화면을 사용합니다. Three.js는 0.182.0으로 고정합니다.

## 조작

초기 Main은 공정 준비 상태, LL은 대기압에서 격리된 상태입니다.
LL Rotary 배기를 누르면 전용 펌프를 켜고 RV-L로 저진공을 만든 뒤 RV-L을 닫습니다.
Main의 Dry Pump·TMP·RF·ALE는 계속 동작합니다.

웨이퍼 반출·반입 순서:

1. ICP source와 RF bias OFF → 양쪽 압력 확인 → GV-L 열기 → Main에서 LL로.
2. GV-L 닫기 → LL 벤트 → 도어 열기 → 웨이퍼 반출 → 웨이퍼 반입.
3. 도어 닫기 → LL Rotary 배기 → GV-L 열기 → LL에서 Main으로 → GV-L 닫기.
4. RF와 공정 재생은 조건을 확인한 뒤 수동으로 켭니다.

운전 기록·초기화 안의 대기압 초기화는 교육용 시작 상태로 되돌립니다.
전체 배기는 Main Dry와 LL Rotary 러핑을 병렬로 수행하고 Main의 FV·TMP·GV-M을
준비합니다. 격리·정지는 TMP 감속 동안 backing을 유지한 뒤 세 펌프를 정지합니다.
수동 유효 명령은 자동 시퀀스를 취소하고, 자동 중지는 현재 물리 상태를 유지합니다.

## 교육용 가정

압력·시간·치수·임계값·부피비는 실제 장비 설정이나 운전 절차가 아닙니다.
검증된 진공/plasma/transport solver가 아니며 제조사 CAD·치수·이미지는 복제하지 않습니다.

| 개념 기준 | 가정값 |
| --- | --- |
| 대기압 | 760 Torr |
| Main Dry 러핑 / LL Rotary 단독 도달 압력 | 3.0e-4 / 1.0e-3 Torr |
| Main 고진공 도달 압력 | 1.0e-6 Torr |
| GV-M 연결 전 Main / backing 압력 | ≤ 5.0e-2 / ≤ 1.0e-1 Torr |
| 공정 허용 Main 압력 | ≤ 5.0e-3 Torr |
| 이송 허용 양쪽 압력 / 압력차 | ≤ 1.0e-2 / ≤ 5.0e-3 Torr |
| LL 도어 열기 압력 | ≥ 700 Torr |
| TMP 가속 / 감속 / 웨이퍼 이송 | 6 / 8 / 2.2 진공 초 |

P(t+dt) = P_target + (P(t)-P_target) exp(-k dt)의 집중정수 가정으로 압력을
갱신합니다. Main 포어라인 부하는 RV-M에만 의존합니다. RV-L을 통한 LL 배기는
Rotary Pump의 별도 도달 압력으로 완화합니다. GV-L 연결 시에는 Main:LL 부피비
6:1을 가정합니다. 내부 적분 간격은 최대 0.04 진공 초입니다.

진공 배율 1×/5×/20×는 장비·이송에 적용됩니다. 반응 입자와 표면 사건은
기존 하나의 ProcessClock과 surface-event 배열만 사용합니다. W001 왕복은 사건을
유지하고 새 W002가 Main에 도착하면 ALE 사건을 초기화합니다.
200 mm는 웨이퍼 시각화 기준이며 장비 실측 크기나 원자 스케일을 뜻하지 않습니다.
계통도 강조선은 열린 연결·동작 경로로 실제 유량이 아닙니다. IG·Bourdon도 개념 표기입니다.

## 코드와 검증

vacuum-model.js: 압력·밸브·펌프·인터록. vacuum-geometry.js: 추가 실제 Geometry.
vacuum-ui.js: 통합 제어·계통도. main.js: ALE·진공 조건 연결.

Rotary 단독 배기, 병렬 러핑, LL 운전 중 Main 압력·backing·TMP·RF 유지,
이송·새 웨이퍼 사건을 모델 검사합니다. 브라우저에서는 탭 없는 통합 화면,
계통도 개폐 시 상태 유지, 실제 반출·반입, WebGL 대체 화면과 화면 크기를 검사합니다.
캡처는 preview/unified-icp/에 기록합니다. FPS는 실행 환경의 관찰값입니다.

TMP와 backing pump의 일반적인 연결 원리는 아래 공개 자료를 참고했습니다.
도면·CAD·사진은 복사하지 않았으며 개별 장비의 지침을 대체하지 않습니다.

- [Leybold: Operating turbomolecular pumps](https://www.leybold.com/en-uk/knowledge/vacuum-fundamentals/vacuum-maintenance/operating-turbo-pumps)
- [Pfeiffer: Turbomolecular technology](https://www.pfeiffervacuum.com/us/en/products/vacuum-pumps/turbomolecular/turbomolecular-technology/)
