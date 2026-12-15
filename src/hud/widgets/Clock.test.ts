import { describe, expect, it } from 'vitest';
import { formatClock } from './Clock';

describe('formatClock', () => {
  it('formats 24h time with zero padding', () => {
    expect(formatClock(new Date(2026, 0, 1, 7, 5, 9))).toBe('07:05:09');
    expect(formatClock(new Date(2026, 0, 1, 23, 59, 59))).toBe('23:59:59');
    expect(formatClock(new Date(2026, 0, 1, 0, 0, 0))).toBe('00:00:00');
  });
});
