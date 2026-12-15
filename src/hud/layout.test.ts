import { describe, expect, it } from 'vitest';
import { HUD_W } from './Hud';
import { placeReadouts } from './layout';

const size = { w: 260, h: 100 };

describe('placeReadouts', () => {
  it('places the readout to the right of the box', () => {
    const [r] = placeReadouts([{ x: 500, y: 300, w: 200, h: 400 }], size);
    expect(r.x).toBe(730);
    expect(r.y).toBe(300);
  });

  it('falls back to the left near the right edge', () => {
    const [r] = placeReadouts([{ x: HUD_W - 300, y: 300, w: 200, h: 400 }], size);
    expect(r.x + r.w).toBeLessThanOrEqual(HUD_W - 300);
  });

  it('stacks readouts of neighbouring targets instead of overlapping', () => {
    const [a, b] = placeReadouts(
      [
        { x: 500, y: 300, w: 200, h: 400 },
        { x: 560, y: 320, w: 200, h: 400 },
      ],
      size,
    );
    const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    expect(overlap).toBe(false);
  });

  it('slides below fixed obstacles', () => {
    const [r] = placeReadouts([{ x: 500, y: 300, w: 200, h: 400 }], size, [
      { x: 700, y: 250, w: 400, h: 200 },
    ]);
    expect(r.y).toBeGreaterThanOrEqual(458);
  });
});
