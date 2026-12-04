// Arbitrary scene coordinates for mechanical clearance, not equipment dimensions.
export const WAFER_SEAT = Object.freeze({ top: 0.425, lift: 0.075, liftFraction: 0.05 });
export const PLASMA_VOLUME = Object.freeze({ radius: 1.75, centerY: 1.5, scaleY: 0.32 });
export const AUXILIARY_ROUTES = Object.freeze({
  roughL: [[-5.45, -0.55, 1.45], [-5.3, -1.35, 2], [-5.3, -1.6, 2.45], [-5.8, -1.6, 2.6], [-6.1, -1.6, 2.62], [-6.1, -1.6, 2.9]],
  ventM: [[2.22, 1.55, -0.5], [2.8, 1.55, -0.5], [3.1, 1.9, -0.5]],
  ventL: [[-6.9, 0.5, -0.3], [-7.45, 0.5, -0.3], [-7.6, 0.85, -0.3]],
  ventF: [[4.55, -2.65, -2.6], [4.55, -1.25, -3], [5.15, -1.1, -3]],
});
// The existing interlocked transfer supplies the only progress variable. Lift
// before translating, then lower onto the destination seat; no second timer.
export function waferPose(model) {
  const u = Math.max(0, Math.min(1, model.waferTravel));
  if (!model.transfer) return { x: -5.45 * u, y: 0, forkVisible: false };
  const f = WAFER_SEAT.liftFraction;
  const lateral = Math.max(0, Math.min(1, (u - f) / (1 - 2 * f)));
  const lift = WAFER_SEAT.lift * Math.max(0, Math.min(1, u / f, (1 - u) / f));
  return { x: -5.45 * lateral, y: lift, forkVisible: lateral > 0.001 && lateral < 0.999 };
}
