import type { Hud } from './Hud';
import { HUD_H, HUD_W } from './Hud';
import type { Point } from './widget';

/**
 * Maps a client point to HUD canvas pixels for a canvas displayed with
 * `object-fit: contain` (letterboxed). Returns null outside the drawn area.
 */
export function clientToCanvas(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): Point | null {
  const scale = Math.min(rect.width / HUD_W, rect.height / HUD_H);
  const offsetX = (rect.width - HUD_W * scale) / 2;
  const offsetY = (rect.height - HUD_H * scale) / 2;
  const x = (clientX - rect.left - offsetX) / scale;
  const y = (clientY - rect.top - offsetY) / scale;
  if (x < 0 || y < 0 || x > HUD_W || y > HUD_H) return null;
  return { x, y };
}

/** Mouse hover + click on the desktop HUD overlay. `onHit` runs when a widget was clicked. */
export function attachDesktopInput(hud: Hud, onHit: () => void = () => {}): void {
  const canvas = hud.canvas;
  canvas.style.pointerEvents = 'auto';
  const toCanvas = (e: MouseEvent) =>
    clientToCanvas(e.clientX, e.clientY, canvas.getBoundingClientRect());

  canvas.addEventListener('pointermove', (e) => {
    const p = toCanvas(e);
    hud.setPointers(p ? [p] : []);
    canvas.style.cursor = p && hud.isInteractive(p.x, p.y) ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerleave', () => hud.setPointers([]));
  canvas.addEventListener('click', (e) => {
    const p = toCanvas(e);
    if (p && hud.click(p.x, p.y)) onHit();
  });
}
