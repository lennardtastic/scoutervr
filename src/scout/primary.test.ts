import { describe, expect, it } from 'vitest';
import { choosePrimary, targetScore } from './primary';

const box = (x: number, y: number, w = 0.2, h = 0.5) => ({ x, y, w, h });

describe('targetScore', () => {
  it('prefers central people over peripheral ones of the same size', () => {
    expect(targetScore(box(0.4, 0.25))).toBeGreaterThan(targetScore(box(0.0, 0.25)));
  });
  it('prefers bigger (closer) people', () => {
    expect(targetScore(box(0.4, 0.2, 0.3, 0.7))).toBeGreaterThan(targetScore(box(0.4, 0.25)));
  });
});

describe('choosePrimary', () => {
  it('returns null without candidates', () => {
    expect(choosePrimary([], 1, null)).toBeNull();
  });

  it('picks the most central/biggest person when starting fresh', () => {
    const choice = choosePrimary(
      [
        { id: 1, box: box(0.0, 0.25) },
        { id: 2, box: box(0.4, 0.25) },
      ],
      null,
      null,
    );
    expect(choice).toEqual({ id: 2, continued: false });
  });

  it('sticks with the current target even if someone more central appears', () => {
    const choice = choosePrimary(
      [
        { id: 1, box: box(0.0, 0.25) },
        { id: 2, box: box(0.4, 0.25) },
      ],
      1,
      box(0.0, 0.25),
    );
    expect(choice).toEqual({ id: 1, continued: true });
  });

  it('re-acquires a lost target that reappears nearby under a new track id', () => {
    const choice = choosePrimary(
      [
        { id: 7, box: box(0.05, 0.25) },
        { id: 8, box: box(0.45, 0.25) },
      ],
      1,
      box(0.0, 0.25),
    );
    expect(choice).toEqual({ id: 7, continued: true });
  });

  it('switches to a new person when nobody is near the old target', () => {
    const choice = choosePrimary([{ id: 9, box: box(0.7, 0.25) }], 1, box(0.0, 0.25));
    expect(choice).toEqual({ id: 9, continued: false });
  });

  it('with unlimited reach, always continues with the nearest person', () => {
    const choice = choosePrimary([{ id: 9, box: box(0.7, 0.25) }], 1, box(0.0, 0.25), Infinity);
    expect(choice).toEqual({ id: 9, continued: true });
  });
});
