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

/** Clearance in the same coordinate space as the visible viewport and dock rect. */
export function visibleDockClearance(
  top: number,
  height: number,
  safeBottom: number,
  dock?: { top: number; bottom: number; height: number } | null,
): number {
  const safe = Math.max(0, Number.isFinite(safeBottom) ? safeBottom : 0);
  if (!Number.isFinite(top) || !Number.isFinite(height) || height <= 0) return safe;
  const bottom = top + height;
  if (!dock || ![dock.top, dock.bottom, dock.height].every(Number.isFinite) ||
      dock.height <= 0 || dock.bottom <= top || dock.top >= bottom) return Math.min(height, safe);
  return Math.min(height, Math.max(safe, bottom - dock.top + 4));
}
