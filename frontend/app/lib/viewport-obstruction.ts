/** Pure policy for mobile keyboard obstruction. Focus alone cannot hide navigation. */
export type ViewportObstructionSample = {
  visibleHeight: number;
  layoutHeight: number;
  offsetTop: number;
  scale: number;
  dockHeight: number;
};

export function shouldCompactDockForKeyboard(
  focused: boolean,
  normalHeight: number,
  sample: ViewportObstructionSample,
): boolean {
  const { visibleHeight, layoutHeight, offsetTop, scale, dockHeight } = sample;
  if (!focused || ![visibleHeight, layoutHeight, offsetTop, scale, normalHeight, dockHeight].every(Number.isFinite) ||
    visibleHeight <= 0 || layoutHeight <= 0 || scale < 0.99 || scale > 1.01) return false;
  const visualObstruction = Math.max(0, layoutHeight - visibleHeight - Math.max(0, offsetTop));
  const baselineReduction = Math.max(0, normalHeight - visibleHeight);
  // An actual dock-sized loss of task space, not a universal keyboard height.
  // Focus and reduction alone cannot distinguish every mobile browser toolbar.
  const reduction = Math.max(visualObstruction, baselineReduction);
  return dockHeight > 0 && reduction > 1 && (reduction >= dockHeight
    || visibleHeight - Math.max(0, dockHeight) < 160);
}
