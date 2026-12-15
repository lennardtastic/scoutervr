import { describe, expect, it } from 'vitest';
import { FINAL_POWER_LEVEL, PowerReading, RAMP_MS } from './powerLevel';

describe('PowerReading', () => {
  it('is idle at 0 until started', () => {
    const r = new PowerReading();
    expect(r.phaseAt(1000)).toBe('idle');
    expect(r.valueAt(1000)).toBe(0);
  });

  it('ramps, then locks at 9000', () => {
    const r = new PowerReading(() => 0.5); // no jitter
    r.start(1000);
    expect(r.phaseAt(1000 + RAMP_MS / 2)).toBe('ramping');
    const mid = r.valueAt(1000 + RAMP_MS / 2);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(FINAL_POWER_LEVEL);
    expect(r.phaseAt(1000 + RAMP_MS)).toBe('locked');
    expect(r.valueAt(1000 + RAMP_MS)).toBe(9000);
  });

  it('climbs monotonically without jitter', () => {
    const r = new PowerReading(() => 0.5);
    r.start(0);
    let prev = -1;
    for (let t = 0; t < RAMP_MS; t += 100) {
      const v = r.valueAt(t);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });

  it('never shows 9000 or negatives before locking, even with max jitter', () => {
    for (const rnd of [0, 0.999]) {
      const r = new PowerReading(() => rnd);
      r.start(0);
      for (let t = 0; t < RAMP_MS; t += 50) {
        const v = r.valueAt(t);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(FINAL_POWER_LEVEL);
      }
    }
  });

  it('reports the lock exactly once, and again after a restart', () => {
    const r = new PowerReading();
    r.start(0);
    expect(r.consumeLock(RAMP_MS - 1)).toBe(false);
    expect(r.consumeLock(RAMP_MS)).toBe(true);
    expect(r.consumeLock(RAMP_MS + 100)).toBe(false);
    r.start(10_000);
    expect(r.consumeLock(10_000 + RAMP_MS)).toBe(true);
  });
});
