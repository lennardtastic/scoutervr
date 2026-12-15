import { HUD_H, HUD_W } from './Hud';
import type { Rect } from './ui';

const GAP = 30;
const MARGIN = 40;

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * Places a readout of `size` next to each target box, avoiding fixed HUD
 * elements and previously placed readouts by sliding down. Prefers the right
 * side of the box, falling back to the left near the HUD edge. Returns one rect
 * per box, in input order.
 */
export function placeReadouts(
  boxes: Rect[],
  size: { w: number; h: number },
  obstacles: Rect[] = [],
): Rect[] {
  const placed: Rect[] = [...obstacles];
  const result: Rect[] = new Array(boxes.length);
  // Top-most targets first so lower ones are the ones that move.
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[a].y - boxes[b].y);

  for (const i of order) {
    const box = boxes[i];
    const right = box.x + box.w + GAP;
    const x = right + size.w <= HUD_W - MARGIN ? right : Math.max(MARGIN, box.x - GAP - size.w);
    const maxY = HUD_H - MARGIN - size.h;
    const rect: Rect = { x, y: Math.min(maxY, Math.max(MARGIN, box.y)), w: size.w, h: size.h };

    for (let guard = 0; guard < 20; guard++) {
      const hit = placed.find((p) => overlaps(rect, p));
      if (!hit) break;
      const below = hit.y + hit.h + 8;
      if (below > maxY) break; // no room left: accept the overlap
      rect.y = below;
    }
    placed.push(rect);
    result[i] = rect;
  }
  return result;
}
