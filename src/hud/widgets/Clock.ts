import { HUD_W } from '../Hud';
import { SEGMENT_FONT } from '../fonts';
import type { Theme } from '../theme';
import type { Widget } from '../widget';

/** Formats a date as 24h `HH:MM:SS` in local time. */
export function formatClock(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
}

/** Top-right 7-segment clock, with unlit "8" segments behind it like a real LCD. */
export class Clock implements Widget {
  visible = true;
  private text = formatClock(new Date());

  constructor(private readonly now: () => Date = () => new Date()) {}

  update(): void {
    this.text = formatClock(this.now());
  }

  draw(ctx: CanvasRenderingContext2D, theme: Theme): void {
    const x = HUD_W - 90;
    const y = 150;
    ctx.font = `72px ${SEGMENT_FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';

    ctx.fillStyle = theme.dim;
    ctx.fillText('88:88:88', x, y);

    ctx.fillStyle = theme.color;
    ctx.shadowColor = theme.color;
    ctx.shadowBlur = 16;
    ctx.fillText(this.text, x, y);
  }
}
