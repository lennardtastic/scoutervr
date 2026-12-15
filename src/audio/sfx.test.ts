import { describe, expect, it } from 'vitest';
import { rampTickTimes } from './sfx';

describe('rampTickTimes', () => {
  const times = rampTickTimes(2.6);

  it('starts immediately and stays within the ramp', () => {
    expect(times[0]).toBe(0);
    expect(times.at(-1)!).toBeLessThan(2.6);
  });

  it('speeds up as the reading climbs', () => {
    const first = times[1] - times[0];
    const last = times.at(-1)! - times.at(-2)!;
    expect(first).toBeCloseTo(0.14);
    expect(last).toBeLessThan(first / 2);
  });

  it('is strictly increasing', () => {
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThan(times[i - 1]);
  });
});
