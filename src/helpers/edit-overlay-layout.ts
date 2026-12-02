export type Box = { x: number; y: number; width: number; height: number };

/** Anything taller than this is big enough to hold its toolbar. */
const ROOMY = 96;
const TOOLBAR_HEIGHT = 28;

/**
 * Toolbars sit at the top right of what they edit: just above small things such as a line of text, and inside
 * the corner of large ones such as images. `right` and `top` are the toolbar's own right and top edges.
 */
export function placeToolbar(box: Box, viewport: { width: number; height: number }, avoid: Box[] = [], clearTop = 0) {
  const inside = box.height > ROOMY || box.y < clearTop + TOOLBAR_HEIGHT;
  // `clearTop` is the height of a bar fixed to the top of the page, which anything scrolled under it stays below.
  const top = Math.max(clearTop + 2, inside ? box.y + 6 : box.y - TOOLBAR_HEIGHT + 4);
  let right = Math.min(box.x + box.width - (inside ? 6 : -4), viewport.width - 4);
  // Move left of anything already in that corner, such as the information button.
  for (const other of avoid) {
    const sameBand = other.y < top + TOOLBAR_HEIGHT && other.y + other.height > top;
    if (sameBand && right > other.x && right - 60 < other.x + other.width) right = other.x - 6;
  }
  return { top, right: Math.max(right, Math.min(120, viewport.width - 4)) };
}

/** A button in the top right corner of a block, kept on screen while any of the block is. */
export function placeCornerButton(box: Box, viewport: { width: number }, width: number, avoid: Box[] = [], clearTop = 0) {
  const top = Math.max(box.y, clearTop) + 8;
  // Stays clear of the window's edge, where hosts tend to put panel handles.
  let right = Math.min(box.x + box.width - 8, viewport.width - 24);
  for (const other of avoid) {
    const sameBand = other.y < top + TOOLBAR_HEIGHT && other.y + other.height > top;
    if (sameBand && right > other.x && right - width < other.x + other.width) right = other.x - 6;
  }
  return { top, right: Math.max(right, Math.min(width + 4, viewport.width - 4)) };
}

export function intersect(a: Box, b: Box): Box {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return { x, y, width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x), height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y) };
}

/**
 * "Add" buttons go under text, where they hide none of it, and in the bottom left corner of anything large that
 * `holds` them, such as a whole slide. `viewport.height` is the bottom of the space that is free for them.
 */
export function placeAddButtons(box: Box, viewport: { height: number }, holds = box.height > ROOMY) {
  const below = box.y + box.height + 4;
  const fits = below + TOOLBAR_HEIGHT <= viewport.height;
  if (box.height > ROOMY && (holds || !fits)) return { left: box.x + 10, top: Math.min(box.y + box.height, viewport.height) - 10, above: true };
  // With no room underneath they sit over the top edge instead.
  return fits ? { left: box.x, top: below, above: false } : { left: box.x, top: box.y - 4, above: true };
}

/** The middle of whatever part of a box is inside the window. */
export function visibleCentre(box: Box, viewport: { width: number; height: number }) {
  const middle = (start: number, size: number, limit: number) => (Math.max(start, 0) + Math.min(start + size, limit - 1)) / 2;
  return { x: middle(box.x, box.width, viewport.width), y: middle(box.y, box.height, viewport.height) };
}

export function contains(box: Box, x: number, y: number) {
  return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
}

export function smallest<T>(items: T[], boxOf: (item: T) => Box): T | undefined {
  return items.reduce<T | undefined>((best, item) => {
    if (!best) return item;
    const a = boxOf(item);
    const b = boxOf(best);
    return a.width * a.height < b.width * b.height ? item : best;
  }, undefined);
}

export function union(boxes: Box[]): Box {
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  return {
    x: left,
    y: top,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - left,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - top,
  };
}
