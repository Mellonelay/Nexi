export function instrumentPickerGeometry(
  viewport: { top: number; left: number; width: number; height: number; safeTop?: number; safeBottom?: number; safeLeft?: number; safeRight?: number },
  anchor: { top: number; bottom: number; left: number },
) {
  const top = viewport.top + Math.max(8, viewport.safeTop ?? 0);
  const bottom = Math.max(top, viewport.top + viewport.height - Math.max(8, viewport.safeBottom ?? 0));
  const left = viewport.left + Math.max(12, viewport.safeLeft ?? 0);
  const right = Math.max(left, viewport.left + viewport.width - Math.max(12, viewport.safeRight ?? 0));
  const available = Math.max(0, bottom - top);
  const below = Math.min(available, Math.max(0, bottom - anchor.bottom - 8));
  const above = Math.min(available, Math.max(0, anchor.top - top - 8));
  const sheet = viewport.width < 640 || viewport.height < 400 || anchor.bottom <= top || anchor.top >= bottom || Math.max(above, below) < 180;
  const placeAbove = !sheet && below < 180 && above > below;
  const maxHeight = sheet ? bottom - top : Math.min(360, placeAbove ? above : below);
  const width = sheet ? right - left : Math.min(320, right - left);
  const proposedTop = sheet ? top : placeAbove ? anchor.top - maxHeight - 8 : anchor.bottom + 8;
  return {
    sheet, top: Math.max(top, Math.min(proposedTop, bottom - maxHeight)),
    left: sheet ? left : Math.max(left, Math.min(anchor.left, right - width)),
    width, maxHeight,
  };
}
