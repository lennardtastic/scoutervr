import { describe, expect, it } from 'vitest';
import { clientToCanvas } from './desktopInput';
import { HUD_H, HUD_W } from './Hud';

describe('clientToCanvas', () => {
  it('maps 1:1 when the element matches the canvas size', () => {
    const rect = { left: 0, top: 0, width: HUD_W, height: HUD_H };
    expect(clientToCanvas(100, 200, rect)).toEqual({ x: 100, y: 200 });
  });

  it('accounts for letterboxing on a taller element', () => {
    // 1024 wide → scale 0.5 → drawn height 576, centred in 1000 → 212px bars
    const rect = { left: 0, top: 0, width: 1024, height: 1000 };
    expect(clientToCanvas(512, 212 + 288, rect)).toEqual({ x: HUD_W / 2, y: HUD_H / 2 });
    expect(clientToCanvas(512, 100, rect)).toBeNull();
  });

  it('accounts for element offset', () => {
    const rect = { left: 50, top: 20, width: HUD_W / 2, height: HUD_H / 2 };
    expect(clientToCanvas(50, 20, rect)).toEqual({ x: 0, y: 0 });
  });
});
