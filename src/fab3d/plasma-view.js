import { sampleParticles } from './process.js';
import { samplePlasmaParticles, PARTICLE_TYPES } from './plasma.js';

export function fitLines(ctx, text, x, y, width, lineHeight = 14) {
  let line = '';
  for (const word of text.split(' ')) {
    if (ctx.measureText(line + word).width > width && line) { ctx.fillText(line.trim(), x, y); y += lineHeight; line = ''; }
    line += word + ' ';
  }
  if (line) ctx.fillText(line.trim(), x, y);
  return y;
}

export function drawPlasmaView(ctx, w, h, clock, selected) {
  const top = 28, floor = h - 47, sheath = floor - Math.max(27, h * 0.18);
  ctx.fillStyle = '#193042'; ctx.fillRect(9, top, w - 18, sheath - top);
  ctx.fillStyle = clock.plasmaOn && clock.biasOn ? '#9e78422b' : '#6d8a9820'; ctx.fillRect(9, sheath, w - 18, floor - sheath);
  ctx.fillStyle = '#90abb9'; ctx.font = '10px system-ui';
  ctx.fillText('BULK · 전자 충돌', 15, top + 14);
  ctx.fillText(clock.biasOn ? 'SHEATH · 추가 가속' : 'SHEATH · 자연 쉬스 생략', 15, sheath + 13);
  ctx.strokeStyle = '#9bb8c5'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(10, floor); ctx.lineTo(w - 10, floor); ctx.stroke();
  ctx.font = '11px system-ui'; ctx.fillStyle = '#cee1e5'; ctx.fillText('Gas inlet', 15, 16);
  ctx.fillStyle = clock.plasmaOn ? '#d6f4ff' : '#75818b'; ctx.fillText(clock.plasmaOn ? 'Source ON · e⁻ 가열' : 'Source OFF', w - 122, 16);
  const project = p => [w / 2 + p.x / 1.8 * w * 0.4, floor - (p.y - 0.47) / 1.83 * (floor - top)];
  ctx.save(); ctx.beginPath(); ctx.rect(9, top, w - 18, floor - top); ctx.clip();
  const ps = [...samplePlasmaParticles(clock, 50), ...sampleParticles(clock, 48).filter(p => p.siteId === selected || p.kind === 'ion')];
  for (const p of ps) {
    const [x, y] = project(p), kind = PARTICLE_TYPES[p.kind];
    ctx.fillStyle = kind.color; ctx.strokeStyle = kind.color; ctx.lineWidth = 1;
    if (p.kind === 'molecule' && p.species !== 'Ar') {
      if (clock.recipe.gas === 'C4F8') {
        ctx.beginPath(); ctx.rect(x - 3, y - 3, 6, 6); ctx.stroke();
        for (const [dx, dy] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, 1.6, 0, 7); ctx.fill(); }
      } else {
        ctx.beginPath(); ctx.moveTo(x - 3, y); ctx.lineTo(x + 3, y); ctx.stroke();
        for (const dx of [-3, 3]) { ctx.beginPath(); ctx.arc(x + dx, y, 2.2, 0, 7); ctx.fill(); }
      }
    } else {
      const radius = p.kind === 'electron' ? 1.2 : p.kind === 'ion' ? 3 : 2.5;
      ctx.beginPath(); ctx.arc(x, y, radius, 0, 7); ctx.fill();
      if (p.kind === 'electron') { ctx.beginPath(); ctx.moveTo(x - 5, y + 3); ctx.lineTo(x - 2, y - 2); ctx.lineTo(x, y); ctx.stroke(); }
      if (p.kind === 'ion') { ctx.fillStyle = '#10212b'; ctx.font = '8px system-ui'; ctx.fillText('+', x - 2.4, y + 2.6); }
      if (p.kind === 'excited') { ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.stroke(); }
    }
  }
  ctx.restore();
  ctx.fillStyle = '#b1d5c9'; ctx.font = '10px ui-monospace'; ctx.fillText(`${selected} · C${clock.cycle}`, 13, floor + 15);
  ctx.fillStyle = '#e9ac77'; ctx.fillText('부산물 → 하부 배기', w - 120, floor + 15);
  const last = clock.plasmaEvents.filter(e => e.siteId === selected && e.status === 'applied').toSorted((a, b) => b.at - a.at)[0];
  const text = !clock.model ? '미지원 조합 · 반응량을 계산하지 않습니다.' : !clock.plasmaOn ? '중성종과 활성종은 다릅니다. Source OFF: 신규 활성종 생성 중단.' :
    clock.stageIndex === 1 ? '퍼지는 기상 잔류종을 줄입니다. 결합한 개질층은 유지됩니다.' :
    clock.stageIndex === 2 ? 'Bulk 이온과 쉬스 가속을 구별하세요. Bias OFF도 모든 이온의 소멸은 아닙니다.' :
    clock.stageIndex === 3 ? '표면에서 제거된 같은 site의 생성물을 배기합니다.' :
    `전자 충돌: 해리·이온화·여기는 서로 다른 과정입니다.${last ? ' ' + last.type : ''}`;
  ctx.fillStyle = '#b9ced8'; ctx.font = '10px system-ui'; fitLines(ctx, text, 10, floor + 30, w - 20, 12);
}
