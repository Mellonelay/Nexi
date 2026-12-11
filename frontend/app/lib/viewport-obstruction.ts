/** Pure policy for mobile keyboard obstruction. Focus alone cannot hide navigation. */
export type ViewportObstructionSample = {
  visibleHeight: number;
  layoutHeight: number;
  offsetTop: number;
  scale: number;
};

export function shouldCompactDockForKeyboard(
  focused: boolean,
  normalHeight: number,
  sample: ViewportObstructionSample,
): boolean {
  const { visibleHeight, layoutHeight, offsetTop, scale } = sample;
  if (!focused || ![visibleHeight, layoutHeight, offsetTop, scale, normalHeight].every(Number.isFinite) ||
    visibleHeight <= 0 || layoutHeight <= 0 || scale < 0.99 || scale > 1.01) return false;
  const visualObstruction = Math.max(0, layoutHeight - visibleHeight - Math.max(0, offsetTop));
  const baselineReduction = Math.max(0, normalHeight - visibleHeight);
  return visualObstruction >= 96 || baselineReduction >= 120;
}
