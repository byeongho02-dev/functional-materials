// Common teaching layout, in arbitrary scene units; not OEM dimensions or a flow solver.
const point = (x, y, z) => Object.freeze([x, y, z]);
export const EQUIPMENT_LAYOUT = Object.freeze({
  outlet: point(2, -0.26, 0), outletRadius: 0.19, boreRadius: 0.21,
  throttle: point(2, -1.42, 0), gateM: point(2, -1.78, 0),
  tmpInlet: point(2, -2.0, 0), tmpBody: point(2, -2.64, 0), tmpOutlet: point(2.67, -3, 0),
  foreline: point(3.85, -3, -1.35), manifold: point(4.55, -2.65, -2.6),
  dryInlet: point(5, -2.05, -2.45), roughM: point(2.3, -2.05, -2.6),
  low: point(-7.8, -3.6, -4.9), high: point(7, 4.1, 4.6),
});
const L = EQUIPMENT_LAYOUT;
export const EQUIPMENT_ROUTES = Object.freeze({
  main: Object.freeze([L.outlet, L.throttle, L.gateM, L.tmpInlet]),
  foreline: Object.freeze([L.tmpOutlet, point(3.05, -3, -0.25), L.foreline, L.manifold]),
  roughM: Object.freeze([point(1.15, -0.45, -1.95), point(1.6, -1.6, -2.5), L.roughM, L.manifold]),
  backing: Object.freeze([L.manifold, point(4.8, -2.45, -2.6), L.dryInlet]),
});
export const EXTERNAL_COMPONENTS = Object.freeze([
  { id: 'tmp', name: 'TMP · 하부 고진공 펌프', material: 'Rotor / stator · backed by Dry Pump', anchor: [2, -2.55, 0], note: 'Main 하부 배기구 → TV → GV-M → TMP → FV → Dry Pump 순서입니다. ESC 중심부를 피한 오프셋 배치이며 실제 장비 치수가 아닙니다. TMP 운전·감속에는 backing이 필요합니다.' },
  { id: 'dry', name: 'Main Dry Pump', material: 'Main roughing / TMP backing', anchor: [5.9, -1.3, -2], note: 'Main 러핑 우회 경로와 TMP의 foreline을 받습니다. Load Lock 전용 Rotary Pump와 배관이 분리되어 있습니다.' },
  { id: 'rotary', name: 'Load Lock Rotary Pump', material: 'Dedicated low-vacuum teaching pump', anchor: [-5.7, -1.4, 3.3], note: 'RV-L을 통해 Load Lock만 배기합니다. Main TMP·Dry Pump와 독립 운전하며, 실제 장비는 용도에 따라 다른 저진공 펌프를 사용할 수 있습니다.' },
  { id: 'throttle', name: 'TV · 스로틀 밸브', material: 'Pressure control · not safety isolation', anchor: [2, -1.42, 0], note: '개도를 바꾸어 배기 전도도를 조절하는 역할입니다. 이 모형에서는 개도에 비례해 Main의 고진공 배기 속도 계수를 바꿉니다. 실제 전도도·유량 계산이나 압력 피드백 제어는 아닙니다. TV를 닫아도 GV-M 격리를 대신하지 않습니다.' },
  { id: 'sourceRF', name: 'ICP RF Generator', material: 'Source power · existing ICP switch', anchor: [4.8, 3.15, -1.5], note: 'RF 전력을 매칭 네트워크와 코일에 공급합니다. 코일의 유도 전기장이 전자를 가열해 이온화·해리를 돕습니다. 기존 ICP source 스위치와 같은 상태를 표시하며 새 전력 계산은 하지 않습니다.' },
  { id: 'sourceMatch', name: 'Source Matching Network', material: 'Impedance matching · conceptual enclosure', anchor: [3.05, 2.85, 0.06], note: 'RF 발생기와 코일/플라즈마 부하의 임피던스를 맞추는 역할입니다. 코일 단자의 기존 상자를 유지하고 RF 발생기에서 오는 케이블을 연결했습니다. 정합 회로나 반사 전력을 계산하지 않습니다.' },
  { id: 'biasRF', name: 'Bias RF Generator / Match', material: 'Bias power · separate coaxial path', anchor: [-1.5, -1.7, 3.65], note: '별도 매칭부를 거쳐 ESC 아래 RF 피드에 연결합니다. 기체 배관과 구분한 절연 케이블이며 기존 RF bias 스위치와 상태를 공유합니다. 실제 이온 에너지나 ESC의 DC 클램핑 전압을 계산하지 않습니다.' },
  { id: 'gasSupply', name: 'Gas Supply · MFC', material: 'Gas supply / mass flow control', anchor: [-0.35, 3.05, -3.8], note: '공급부 → MFC(질량 유량 조절기) → 기존 가스 분배부 순서입니다. MFC는 공급 유량, TV는 배기 쪽 전도도 역할을 맡습니다. 유량 설정·가스 안전 설비·실제 가스 소비량은 구현하지 않은 개념 배치입니다.' },
  { id: 'pressureGauge', name: 'Main Pressure Gauge', material: 'Pressure sensing · conceptual gauge head', anchor: [1.45, 1.5, -2.6], note: 'Main에 연결한 압력 센서 헤드의 개념입니다. 압력 표시와 같은 모델 상태를 사용합니다. 한 센서가 대기압부터 고진공까지 정확히 측정한다는 뜻은 아니며 실제 센서는 압력 범위와 가스 조건에 맞추어 선택합니다.' },
]);

function along(points, u) {
  const lengths = points.slice(1).map((p, i) => Math.hypot(...p.map((v, j) => v - points[i][j])));
  let distance = Math.max(0, Math.min(1, u)) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (distance <= lengths[i] || i === lengths.length - 1) return points[i].map((v, j) => v + (points[i + 1][j] - v) * distance / lengths[i]);
    distance -= lengths[i];
  }
}

// Representative product marker: above the wafer edge, around the annulus, then down
// the shared port/valve stack. p is an event-progress index, not physical travel time.
export function productPosition(site, p) {
  p = Math.max(0, Math.min(1, p));
  const angle = Math.atan2(site.z, site.x), radius = Math.hypot(site.x, site.z);
  if (p < 0.22) {
    const u = p / 0.22, r = radius + (2 - radius) * u;
    return [Math.cos(angle) * r, 0.47, Math.sin(angle) * r];
  }
  if (p < 0.42) {
    const u = (p - 0.22) / 0.2;
    return [Math.cos(angle) * 2, 0.47 + (-0.14 - 0.47) * u, Math.sin(angle) * 2];
  }
  if (p < 0.62) {
    const a = angle * (1 - (p - 0.42) / 0.2);
    return [Math.cos(a) * 2, -0.14, Math.sin(a) * 2];
  }
  if (p < 0.78) return along([[2, -0.14, 0], L.outlet, L.throttle, L.gateM, L.tmpInlet], (p - 0.62) / 0.16);
  if (p < 0.88) return along([L.tmpInlet, [2, -3, 0], L.tmpOutlet], (p - 0.78) / 0.1);
  if (p < 0.97) return along(EQUIPMENT_ROUTES.foreline, (p - 0.88) / 0.09);
  return along(EQUIPMENT_ROUTES.backing, (p - 0.97) / 0.03);
}
