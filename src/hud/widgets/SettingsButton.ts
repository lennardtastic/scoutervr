import { HUD_H, HUD_W } from '../Hud';
import type { Theme } from '../theme';
import type { Point, Widget } from '../widget';

const CX = HUD_W - 140;
const CY = HUD_H - 140;
const R = 46;
const HIT_R = 75; // generous target: rays jitter

/** Gear icon in the bottom-right that opens the settings modal. */
export class SettingsButton implements Widget {
  visible = true;
  hover: Point | null = null;

  constructor(private readonly onPress: () => void) {}

  hitTest(x: number, y: number): boolean {
    return Math.hypot(x - CX, y - CY) <= HIT_R;
  }

  onClick(): void {
    this.onPress();
  }

  draw(ctx: CanvasRenderingContext2D, theme: Theme): void {
    const hovered = !!this.hover;
    ctx.translate(CX, CY);

    ctx.beginPath();
    ctx.arc(0, 0, HIT_R - 8, 0, Math.PI * 2);
    ctx.fillStyle = hovered ? theme.dim : 'rgba(0,0,0,0.35)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = hovered ? theme.color : theme.soft;
    ctx.stroke();

    // Gear: 8 teeth around a ring, with a hole in the middle.
    ctx.fillStyle = theme.color;
    ctx.shadowColor = theme.color;
    ctx.shadowBlur = hovered ? 18 : 8;
    ctx.beginPath();
    const teeth = 8;
    for (let i = 0; i < teeth * 2; i++) {
      const a0 = (i / (teeth * 2)) * Math.PI * 2;
      const a1 = ((i + 1) / (teeth * 2)) * Math.PI * 2;
      const r = i % 2 === 0 ? R : R * 0.74;
      ctx.arc(0, 0, r, a0, a1);
    }
    ctx.closePath();
    ctx.moveTo(R * 0.34, 0);
    ctx.arc(0, 0, R * 0.34, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
  }
}
