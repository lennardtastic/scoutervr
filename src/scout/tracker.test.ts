import { describe, expect, it } from 'vitest';
import { iou, Tracker } from './tracker';
import type { Box } from './types';

const det = (x: number, y: number, w = 0.2, h = 0.5, score = 0.9) => ({
  box: { x, y, w, h },
  score,
});

describe('iou', () => {
  const a: Box = { x: 0, y: 0, w: 1, h: 1 };
  it('is 1 for identical boxes and 0 for disjoint ones', () => {
    expect(iou(a, a)).toBe(1);
    expect(iou(a, { x: 2, y: 2, w: 1, h: 1 })).toBe(0);
  });
  it('handles partial overlap', () => {
    expect(iou(a, { x: 0.5, y: 0, w: 1, h: 1 })).toBeCloseTo(0.5 / 1.5);
  });
});

describe('Tracker', () => {
  it('keeps the same id for a slowly moving detection', () => {
    const t = new Tracker();
    const [first] = t.update([det(0.1, 0.2)], 0);
    const [second] = t.update([det(0.12, 0.2)], 100);
    expect(second.id).toBe(first.id);
    expect(second.hits).toBe(2);
  });

  it('assigns new ids to new people', () => {
    const t = new Tracker();
    t.update([det(0.1, 0.2)], 0);
    const tracks = t.update([det(0.1, 0.2), det(0.7, 0.2)], 100);
    expect(new Set(tracks.map((x) => x.id)).size).toBe(2);
  });

  it('matches each detection to the best-overlapping track', () => {
    const t = new Tracker();
    const [a, b] = t.update([det(0.1, 0.2), det(0.5, 0.2)], 0);
    const tracks = t.update([det(0.52, 0.2), det(0.11, 0.2)], 100);
    expect(tracks.find((x) => x.id === a.id)!.box.x).toBeLessThan(0.2);
    expect(tracks.find((x) => x.id === b.id)!.box.x).toBeGreaterThan(0.4);
  });

  it('drops tracks after maxAge and gives returning people a new id', () => {
    const t = new Tracker({ maxAgeMs: 500 });
    const [first] = t.update([det(0.1, 0.2)], 0);
    t.update([], 400);
    expect(t.tracks).toHaveLength(1);
    t.update([], 600);
    expect(t.tracks).toHaveLength(0);
    const [again] = t.update([det(0.1, 0.2)], 700);
    expect(again.id).not.toBe(first.id);
  });

  it('confirms tracks only after minHits frames', () => {
    const t = new Tracker({ minHits: 2 });
    const [track] = t.update([det(0.1, 0.2)], 0);
    expect(t.isConfirmed(track)).toBe(false);
    t.update([det(0.1, 0.2)], 100);
    expect(t.isConfirmed(track)).toBe(true);
  });

  it('smooths box updates', () => {
    const t = new Tracker({ smoothing: 0.5 });
    t.update([det(0.1, 0.2)], 0);
    const [track] = t.update([det(0.2, 0.2)], 100);
    expect(track.box.x).toBeCloseTo(0.15);
  });

  it('needs a strong detection to start a track, but keeps it with weaker ones', () => {
    const t = new Tracker({ newTrackScore: 0.4 });
    expect(t.update([det(0.1, 0.2, 0.2, 0.5, 0.3)], 0)).toHaveLength(0);
    const [track] = t.update([det(0.1, 0.2, 0.2, 0.5, 0.6)], 100);
    t.update([det(0.1, 0.2, 0.2, 0.5, 0.3)], 200);
    expect(t.tracks).toHaveLength(1);
    expect(t.tracks[0].id).toBe(track.id);
    expect(t.tracks[0].hits).toBe(2);
  });
});
