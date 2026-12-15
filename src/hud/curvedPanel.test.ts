import { describe, expect, it } from 'vitest';
import { createCurvedPanelGeometry } from './curvedPanel';

describe('createCurvedPanelGeometry', () => {
  it('places every vertex on a cylinder of the given radius in front of the viewer', () => {
    const geo = createCurvedPanelGeometry(1.6, 0.9, 1.2, 16);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      expect(Math.hypot(pos.getX(i), pos.getZ(i))).toBeCloseTo(1.2, 6);
      expect(pos.getZ(i)).toBeLessThan(0); // in front (-Z)
    }
  });

  it('keeps the centre column straight ahead at -radius', () => {
    const geo = createCurvedPanelGeometry(1.6, 0.9, 1.2, 2);
    const pos = geo.attributes.position;
    // segments=2 → the middle vertex of each row is at x=0
    expect(pos.getX(1)).toBeCloseTo(0);
    expect(pos.getZ(1)).toBeCloseTo(-1.2);
  });
});
