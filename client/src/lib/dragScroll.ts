/**
 * Pure drag geometry shared by the pointer drag hooks (`useDragSort`, `useListsDragSort`) and the
 * Team board's native drag auto-scroll (`pages/team/useDragAutoScroll.ts`).
 */

/** A row's or list's rectangle in page coordinates (document, not viewport). */
export interface Box {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

/** `r` in page coordinates: its viewport rect plus the page's scroll. */
export function pageBox(r: Box, scrollX: number, scrollY: number): Box {
  return {
    top: r.top + scrollY,
    left: r.left + scrollX,
    bottom: r.bottom + scrollY,
    right: r.right + scrollX,
  };
}

/** A row's vertical midpoint in page coordinates: half its height below its top. */
export function rowMid(r: { top: number; height: number }, scrollY: number): number {
  return r.top + scrollY + r.height / 2;
}

/** The index of the box containing the page point `(x, y)`, edges included; -1 when none does. */
export function boxAt(boxes: readonly (Box | null | undefined)[], x: number, y: number): number {
  return boxes.findIndex(
    (b) => b && b.left <= x && x <= b.right && b.top <= y && y <= b.bottom,
  );
}

/**
 * The place a dragged row would take: how many other rows' midpoints it has passed (are above its
 * `centre`), not counting the row at `skip`.
 */
export function placement(mids: readonly number[], centre: number, skip = -1): number {
  let passed = 0;
  mids.forEach((mid, i) => {
    if (i !== skip && mid < centre) passed++;
  });
  return passed;
}

/**
 * The px to scroll for a pointer `dist` px inside an edge (negative = past the edge): 0 when
 * `dist >= edge`, otherwise a step toward the edge, growing from ~1 near the boundary to
 * `maxStep` at the edge. With `flat` the step is `maxStep` anywhere inside the zone.
 */
export function edgeStep(dist: number, edge: number, maxStep: number, flat = false): number {
  if (dist >= edge) return 0;
  if (flat) return maxStep;
  return Math.ceil((maxStep * (edge - Math.max(0, dist))) / edge);
}

/**
 * The vertical scroll for a pointer at `y` in a viewport `height` tall: negative near the top
 * edge, positive near the bottom edge, 0 away from both. The top edge wins when the zones overlap.
 */
export function edgeScroll(
  y: number,
  height: number,
  edge: number,
  maxStep: number,
  flat = false,
): number {
  const up = edgeStep(y, edge, maxStep, flat);
  if (up) return -up;
  return edgeStep(height - y, edge, maxStep, flat);
}
