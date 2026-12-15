import type { Box, Detection } from './types';

export interface Track {
  id: number;
  box: Box;
  score: number;
  firstSeen: number;
  lastSeen: number;
  /** Number of frames this track was matched in. */
  hits: number;
}

export interface TrackerOptions {
  /** Minimum IoU to match a detection to an existing track. */
  iouThreshold: number;
  /** Drop tracks not seen for this long (ms). */
  maxAgeMs: number;
  /** Box smoothing factor: 1 = use the new box as-is, lower = smoother. */
  smoothing: number;
  /** Matched frames before a track counts as confirmed (filters one-frame false positives). */
  minHits: number;
  /**
   * Minimum score to *start* a track. Weaker detections may still update an
   * existing track (hysteresis), so a person hovering around the threshold doesn't flicker.
   */
  newTrackScore: number;
}

const DEFAULTS: TrackerOptions = {
  iouThreshold: 0.3,
  maxAgeMs: 1500,
  smoothing: 0.6,
  minHits: 2,
  newTrackScore: 0.4,
};

export function iou(a: Box, b: Box): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Greedy IoU tracker: assigns stable IDs to detections across frames. */
export class Tracker {
  private readonly opts: TrackerOptions;
  private list: Track[] = [];
  private nextId = 1;

  constructor(opts: Partial<TrackerOptions> = {}) {
    this.opts = { ...DEFAULTS, ...opts };
  }

  get tracks(): readonly Track[] {
    return this.list;
  }

  isConfirmed(track: Track): boolean {
    return track.hits >= this.opts.minHits;
  }

  update(detections: Detection[], now: number): readonly Track[] {
    // All candidate pairs above threshold, best first.
    const pairs: { t: number; d: number; score: number }[] = [];
    this.list.forEach((track, t) =>
      detections.forEach((det, d) => {
        const score = iou(track.box, det.box);
        if (score >= this.opts.iouThreshold) pairs.push({ t, d, score });
      }),
    );
    pairs.sort((a, b) => b.score - a.score);

    const usedTracks = new Set<number>();
    const usedDets = new Set<number>();
    const s = this.opts.smoothing;
    for (const { t, d } of pairs) {
      if (usedTracks.has(t) || usedDets.has(d)) continue;
      usedTracks.add(t);
      usedDets.add(d);
      const track = this.list[t];
      const box = detections[d].box;
      track.box = {
        x: lerp(track.box.x, box.x, s),
        y: lerp(track.box.y, box.y, s),
        w: lerp(track.box.w, box.w, s),
        h: lerp(track.box.h, box.h, s),
      };
      track.score = detections[d].score;
      track.lastSeen = now;
      track.hits++;
    }

    detections.forEach((det, d) => {
      if (usedDets.has(d) || det.score < this.opts.newTrackScore) return;
      this.list.push({
        id: this.nextId++,
        box: { ...det.box },
        score: det.score,
        firstSeen: now,
        lastSeen: now,
        hits: 1,
      });
    });

    this.prune(now);
    return this.list;
  }

  /** Removes stale tracks (also call when no frames are being processed). */
  prune(now: number): void {
    this.list = this.list.filter((t) => now - t.lastSeen <= this.opts.maxAgeMs);
  }

  clear(): void {
    this.list = [];
  }
}
