import { describe, expect, it } from 'vitest';
import { HealthModel } from './health';

describe('HealthModel', () => {
  it('starts full', () => {
    expect(new HealthModel().value).toBe(1);
  });

  it('drops on hit but never below the floor', () => {
    const h = new HealthModel({ floor: 0.1 });
    h.hit(0.3);
    expect(h.value).toBeCloseTo(0.7);
    h.hit(5);
    expect(h.value).toBeCloseTo(0.1);
  });

  it('ignores negative hits', () => {
    const h = new HealthModel();
    h.hit(-1);
    expect(h.value).toBe(1);
  });

  it('waits for the regen delay, then regenerates up to full', () => {
    const h = new HealthModel({ regenDelay: 2, regenPerSec: 0.1 });
    h.hit(0.5);
    h.update(1.5);
    expect(h.value).toBeCloseTo(0.5); // still in delay
    h.update(1); // sinceHit = 2.5 → regen applies to this step
    expect(h.value).toBeCloseTo(0.6);
    for (let i = 0; i < 100; i++) h.update(1);
    expect(h.value).toBe(1);
  });

  it('a new hit restarts the regen delay', () => {
    const h = new HealthModel({ regenDelay: 2, regenPerSec: 0.1 });
    h.hit(0.2);
    h.update(3);
    h.hit(0.2);
    const v = h.value;
    h.update(1);
    expect(h.value).toBe(v);
  });

  it('reset restores full health', () => {
    const h = new HealthModel();
    h.hit(0.5);
    h.reset();
    expect(h.value).toBe(1);
    expect(h.timeSinceHit).toBe(Infinity);
  });
});
