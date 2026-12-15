import type { Box } from './types';

export interface Candidate {
  id: number;
  box: Box;
}

export interface PrimaryChoice {
  id: number;
  /** True when this continues the previous target (same track, or re-acquired nearby). */
  continued: boolean;
}

const center = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** Bigger and more central = more likely the person you're looking at. */
export function targetScore(box: Box): number {
  const c = center(box);
  const offCenter = Math.min(1, Math.hypot(c.x - 0.5, c.y - 0.5) / 0.7);
  return box.w * box.h * (1 - 0.7 * offCenter);
}

/**
 * Picks the single person to scout. Sticky: keeps the current target while it's
 * tracked. If its track was lost, a candidate close to where it was last seen is
 * treated as the same person (tracks often split when people cross or occlude).
 * Otherwise the best-scoring candidate wins.
 *
 * `reach` scales how far (relative to the last box size) a candidate may be to
 * count as the same person; Infinity = always continue with the nearest one.
 */
export function choosePrimary(
  candidates: Candidate[],
  currentId: number | null,
  lastBox: Box | null,
  reach = 0.6,
): PrimaryChoice | null {
  if (!candidates.length) return null;
  if (currentId !== null && candidates.some((c) => c.id === currentId)) {
    return { id: currentId, continued: true };
  }
  if (lastBox) {
    const last = center(lastBox);
    const maxDist = Math.max(lastBox.w, lastBox.h) * reach;
    let nearest: Candidate | null = null;
    let best = Infinity;
    for (const c of candidates) {
      const p = center(c.box);
      const d = Math.hypot(p.x - last.x, p.y - last.y);
      if (d < best) {
        best = d;
        nearest = c;
      }
    }
    if (nearest && best <= maxDist) return { id: nearest.id, continued: true };
  }
  let winner = candidates[0];
  for (const c of candidates) if (targetScore(c.box) > targetScore(winner.box)) winner = c;
  return { id: winner.id, continued: false };
}
