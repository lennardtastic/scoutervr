import { describe, expect, it } from 'vitest';
import { sessionInit } from './session';

describe('sessionInit', () => {
  it('requests hand tracking only when enabled', () => {
    expect(sessionInit({ handTracking: true }).optionalFeatures).toContain('hand-tracking');
    expect(sessionInit({ handTracking: false }).optionalFeatures).not.toContain('hand-tracking');
  });

  it('always requires a floor-level reference space', () => {
    expect(sessionInit({ handTracking: false }).requiredFeatures).toEqual(['local-floor']);
  });
});
