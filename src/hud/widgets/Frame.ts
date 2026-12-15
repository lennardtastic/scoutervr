import { HUD_H, HUD_W } from '../Hud';
import type { Theme } from '../theme';
import type { Widget } from '../widget';

/** Decorative lens frame: corner ticks and a faint centre crosshair. */
export class Frame implements Widget {
  draw(ctx: CanvasRenderingContext2D, theme: Theme): void {
    const m = 24;
    const len = 90;
    ctx.strokeStyle = theme.soft;
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (const [x, y, sx, sy] of [
      [m, m, 1, 1],
      [HUD_W - m, m, -1, 1],
      [m, HUD_H - m, 1, -1],
      [HUD_W - m, HUD_H - m, -1, -1],
    ]) {
      ctx.moveTo(x + sx * len, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * len);
    }
    ctx.stroke();

    const cx = HUD_W / 2;
    const cy = HUD_H / 2;
    ctx.strokeStyle = theme.dim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 30, cy);
    ctx.lineTo(cx - 10, cy);
    ctx.moveTo(cx + 10, cy);
    ctx.lineTo(cx + 30, cy);
    ctx.moveTo(cx, cy - 30);
    ctx.lineTo(cx, cy - 10);
    ctx.moveTo(cx, cy + 10);
    ctx.lineTo(cx, cy + 30);
    ctx.stroke();
  }
}
