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
| Main 고진공 | Main 하부 배기구 → TV → GV-M → TMP → FV → Main Dry Pump |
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

TMP는 Main Chamber의 하부 오프셋 위치에 배치합니다. 중앙의 ESC 지지대·RF 피드를
피해 환형 배기부 바닥과 챔버 바닥에 실제 개구부를 두었습니다. TV와 GV-M의 축은
이 배기구와 일치하고, TMP의 측면 토출구에서 FV·backing manifold·Dry Pump로
이어집니다. RV-M은 TV·TMP를 우회하며 LL 경로와 합쳐지지 않습니다.

RF source 발생기와 코일 단자의 매칭부, 별도 bias 발생기/매칭부, 가스 공급/MFC,
대표 압력 게이지를 기존 스타일의 개념 Geometry로 보강했습니다. 새 RF 스위치를
만들지 않고 기존 ICP source / RF bias 상태를 램프에 공유합니다. 가스 배관은 은색,
RF 연결은 구리색 케이블로 구분합니다. 실제 RF 회로·정합·DC 클램핑·가스 안전설비를
계산하거나 재현하지 않습니다. 외부 장비는 기존 '3D 표시 · 부품'의 선택 목록에서
같은 설명 패널로 확인합니다. Side 보기를 추가했고 Orbit의 전체 장비 범위와
Front의 하부 시야를 조정했으며 Top·Wafer 보기는 유지했습니다.

TV는 배기 전도도를 조절하는 역할, GV-M은 격리 역할입니다. 왼쪽의 TV 개도
슬라이더는 Main 고진공 배기식의 속도 계수에 0–1의 개도를 곱합니다. 실제 개도와
전도도가 선형이라는 뜻은 아닙니다. 공급 가스 부하·분자유동·정상상태 압력 피드백을
계산하지 않아 **일정 가스 유입 중의 설정 압력 제어기는 아닙니다.** 전체 배기는
TV를 열고 시작합니다. 수동 조작은 기존 정책대로 자동 시퀀스를 중단합니다.

TV 0%는 이 정성 모형의 경로 차단이며 기밀 격리의 검증이 아닙니다. TMP 정지·러핑·벤트
인터록은 계속 GV-M과 FV를 요구합니다. TV를 닫아 GV-M 격리를 대신할 수 없습니다.
현재 모형은 ALE 재생 동안 연속 배기를 요구하므로 TV를 닫으면 RF와 공정 재생이
정지합니다. 이것은 실제 모든 ALE recipe가 TV를 계속 열어야 한다는 일반 법칙이 아닙니다.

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
계통도 강조선은 열린 연결·동작 경로로 실제 유량이 아닙니다. IG·CDG는 압력 범위에
맞춰 센서를 선택한다는 개념 표기이며, 표시된 전체 압력이 한 센서의 측정값이라는
뜻이 아닙니다. 기체·센서별 감도나 교정은 계산하지 않습니다.

생성물 표시는 기존 site/event ID와 사건 시간을 그대로 사용하면서 환형 배기부 →
하부 개구부 → TV/GV-M → TMP → FV → Dry Pump의 개념 경로를 따릅니다.
진행률별 경로 분할은 실제 비행 시간·속도·유량이나 TMP 내부 충돌 궤적이 아닙니다.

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

외부 구조 수정의 출처·가정·검증은 [EQUIPMENT-REVIEW.md](./EQUIPMENT-REVIEW.md)에 있습니다.
