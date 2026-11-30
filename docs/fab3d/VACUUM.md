# 진공 운전과 Load Lock

사용자가 제공한 계략도의 일반적인 연결 관계를 바탕으로 만든 교육용 장비
모델입니다. 특정 OEM의 CAD, 치수, 운전 레시피를 복제하지 않습니다.
기존 12개 챔버 구성요소와 4개 ALE 단계는 유지하고, 진공 계통을 별도 모듈에
추가했습니다. Three.js 버전은 계속 **0.182.0**으로 고정합니다.

## 연결과 조작

| 경로 | 제어 |
| --- | --- |
| Main → TMP → 공유 Dry Pump | GV-M, FV(포어라인), TMP, Dry Pump |
| Main → 공유 Dry Pump | RV-M |
| Load Lock → 공유 Dry Pump | RV-L |
| Main ↔ Load Lock | GV-L 이송 게이트 |
| 벤트 유입 | Vent-M, Vent-L, Vent-F(배기 manifold) |

FV는 TMP 출구와 Dry Pump 사이에 있습니다. RV-M/RV-L은 TMP를 우회하는
러핑 경로입니다. 계통도의 강조선은 열린 연결·동작 경로를 뜻하며 실제 유량이나
종 수송 계산이 아닙니다. IG와 Bourdon 표시는 계략도의 개념 표기로, 모든 압력은
아래 가정식에서 계산한 모델 상태입니다. 교정된 계측값을 나타내지 않습니다.
계략도에 예시로 있던 가스 목록은 기존 Cl/Ar ALE 반응의 화학종을 변경하지 않습니다.

1. **진공 운전 · Load Lock** 탭을 엽니다. 초기 Main은 공정 준비 상태,
   Load Lock은 대기압이며 격리되어 있습니다. 탭을 열면 ALE와 두 RF 전원이
   일시정지/OFF 상태가 됩니다.
2. 처음부터 배기하려면 **대기압 초기화 → 전체 배기**를 누릅니다. 자동 순서는
   격리·TMP 감속 → Main 러핑 → LL 러핑 → 러핑 격리·FV 연결 →
   TMP 가속 → GV-M 연결입니다. 1×/5×/20× 진공 시간을 선택할 수 있습니다.
3. 배기 완료 후 **GV-L**을 열고 **Main에서 LL로**를 눌러 같은 웨이퍼를 이송합니다.
   이송 중에는 GV-L을 닫을 수 없습니다.
4. **GV-L 닫기 → LL 벤트 → 도어 열기 → 웨이퍼 반출 → 웨이퍼 반입**으로
   새 웨이퍼를 넣습니다. 도어를 닫고 **LL 배기 → GV-L 열기 →
   LL에서 Main으로 → GV-L 닫기**를 실행합니다.
5. 챔버 탭으로 돌아가 ICP source, RF bias와 재생을 수동으로 켭니다.
   진공·웨이퍼·이송 게이트 조건을 충족해야 공정을 켤 수 있습니다.

**장비 3D**는 Load Lock 본체·힌지 도어·스테이지, TMP와 rotor, Dry Pump,
8개 밸브와 배관을 실제 Geometry로 표시합니다. 동일 상태로 도어·게이트·밸브·
웨이퍼가 움직이며, 드래그 회전과 절개를 지원합니다. WebGL을 사용할 수 없으면
동일 형상을 CPU에서 투영하는 소프트웨어 3D로 전환합니다.

## 교육용 모델과 제한

공유 Dry Pump 한 대만 가정합니다. 보수적인 교육용 제어 규칙으로, 러핑 중에는
TMP를 정지시키고 FV를 격리하며 한 챔버씩 배기합니다. **LL 배기도 일시적으로
Main을 격리하고 TMP를 감속시킵니다.** 실제 생산 장비가 모두 이 순서를 사용한다는
뜻이 아니며, 독립 러핑 펌프가 있는 장비의 연속 공정을 모델링하지 않습니다.

TMP 정지 중에는 rotor 감속을 마칠 때까지 FV와 Dry Pump를 유지합니다.
Main의 GV-M·RV-M·GV-L 및 RF 전원 상태를 확인해야 Main 벤트를 허용합니다.
LL 벤트는 GV-L/RV-L 격리가 필요합니다. Vent-F는 모든 펌프의 정지·감속과
관련 배기 경로 격리 후 열 수 있습니다. 거부한 명령은 물리 상태를 바꾸지 않고
이유를 표시합니다. 수동으로 유효한 명령을 내리면 자동 시퀀스가 종료됩니다.

압력은 등온 집중정수 가정에서
P(t+dt) = P_target + (P(t)-P_target) exp(-k dt)로 갱신합니다.
Dry Pump의 backing manifold 부하는 열린 RV 경로의 압력에 비례하는
가정항으로 나타냅니다. GV-L을 열면 Main:LL 부피비 6:1을 가정한
가중 평균 압력으로 완화합니다. 내부 적분 간격은 최대 0.04 진공 초입니다.

아래 수치와 모든 배기 속도·부피비·동작 시간은 **예시를 위한 가정**이며
실제 장비 설정이나 검증된 진공·plasma·transport solver의 결과가 아닙니다.

| 개념 기준 | 가정값 |
| --- | --- |
| 대기압 | 760 Torr |
| 러핑 도달 압력 | 3.0e-4 Torr |
| Main 고진공 도달 압력 | 1.0e-6 Torr |
| TMP 경로 연결 전 Main 압력 | ≤ 5.0e-2 Torr |
| TMP backing manifold 압력 | ≤ 1.0e-1 Torr |
| 공정 허용 Main 압력 | ≤ 5.0e-3 Torr |
| 이송 허용 양쪽 압력 / 압력차 | ≤ 1.0e-2 / ≤ 5.0e-3 Torr |
| LL 도어 열기 허용 압력 | ≥ 700 Torr |
| TMP 가속 / 감속 시간 | 6 / 8 진공 초 |
| 웨이퍼 이송 시간 | 2.2 진공 초 |

진공 시간 배율은 펌프·밸브·이송에만 적용됩니다. 챔버의 입자와 표면 반응은
계속 기존 **하나의 ProcessClock과 surface-event 배열**만 사용합니다.
진공 조건이 깨지면 RF와 ALE 재생이 정지하며 자동으로 다시 켜지지 않습니다.
기존 웨이퍼의 왕복 이송은 W001과 기존 표면 사건을 유지합니다. 외부 반출 후
새 웨이퍼 반입 시 W002로 증가하고 Main 도착 때 ALE 사건을 초기화합니다.
200 mm는 웨이퍼 시각화 기준이며 장비 부품의 실측 치수나 원자 스케일이 아닙니다.

## 코드와 검증

- vacuum-model.js: DOM/Three.js에 의존하지 않는 상태·압력·시퀀스·인터록 모델.
- vacuum-geometry.js: 추가 Geometry와 상태에 따른 기구 동작.
- vacuum-ui.js: 계통도, 수동 조작, 자동 시퀀스, 압력·이송 UI.
- main.js: 기존 공정의 전원 조건과 장비 표시 연결.
- vacuum.test.mjs: 전체 배기, backing/coast, 거부 명령, 압력 보존, 시간 간격
  독립성, 반출·새 웨이퍼 반입, 실제 Geometry/절개 회귀 검증.
- vacuum.spec.cjs: 실제 버튼·계통도 키보드 조작, 새 웨이퍼 왕복 흐름,
  3D 회전/절개, WebGL 미지원, 3개 PC·2개 모바일 크기의 예외·넘침 검사.

기존 npm run test:fab에 새 테스트를 포함합니다. 새 브라우저 캡처와 관찰한
렌더링 수치는 preview/vacuum/에 기록하고 CI artifact에도 포함합니다.
소프트웨어 래스터라이저의 FPS를 실제 GPU의 성능 보장으로 해석하지 않습니다.

## 공개 기술 참고

- [Leybold: Operating turbomolecular pumps](https://www.leybold.com/en-uk/knowledge/vacuum-fundamentals/vacuum-maintenance/operating-turbo-pumps):
  TMP와 backing pump의 연결, 정지·벤트 시 제조사별 지침이 필요하다는
  일반적인 원리 참고.
- [Pfeiffer: Turbomolecular technology](https://www.pfeiffervacuum.com/us/en/products/vacuum-pumps/turbomolecular/turbomolecular-technology/):
  TMP가 backing pump와 함께 동작한다는 일반적인 구조 참고.

위 자료의 도면·CAD·사진은 저장소에 복사하지 않았습니다.
