import type { HealthModel } from '../../state/health';
import { MONO_FONT } from '../fonts';
import type { Theme } from '../theme';
import type { Widget } from '../widget';

const SEGMENTS = 24;
const X = 90;
const TOP = 300;
const BOTTOM = 900;
const WIDTH = 46;
const GAP = 6;

/** Vertical segmented health bar on the left edge. Flashes on hits, blinks when low. */
export class HealthBar implements Widget {
  visible = true;
  private blinkOn = true;

  constructor(private readonly health: HealthModel) {}

  update(now: number, dt: number): void {
    this.health.update(dt);
    this.blinkOn = Math.floor(now / 350) % 2 === 0;
  }

  draw(ctx: CanvasRenderingContext2D, theme: Theme): void {
    const value = this.health.value;
    const lit = Math.ceil(value * SEGMENTS - 1e-6);
    const segH = (BOTTOM - TOP - GAP * (SEGMENTS - 1)) / SEGMENTS;
    const low = value < 0.25;
    const flashing = this.health.timeSinceHit < 0.6;

    // Unlit segments first, then lit ones with glow (bottom-up fill).
    for (let i = 0; i < SEGMENTS; i++) {
      const y = BOTTOM - (i + 1) * segH - i * GAP;
      const on = i < lit && !(low && !this.blinkOn);
      ctx.fillStyle = on ? theme.color : theme.dim;
      ctx.shadowColor = theme.color;
      ctx.shadowBlur = on ? (flashing ? 28 : 10) : 0;
      ctx.fillRect(X, y, WIDTH, segH);
    }

    ctx.shadowBlur = 0;
    ctx.strokeStyle = theme.soft;
    ctx.lineWidth = 3;
    ctx.strokeRect(X - 10, TOP - 10, WIDTH + 20, BOTTOM - TOP + 20);

    ctx.fillStyle = theme.color;
    ctx.textAlign = 'center';
    ctx.font = `600 30px ${MONO_FONT}`;
    ctx.fillText('HP', X + WIDTH / 2, TOP - 30);
    ctx.font = `24px ${MONO_FONT}`;
    ctx.fillStyle = theme.soft;
    ctx.fillText(`${Math.round(value * 100)}%`, X + WIDTH / 2, BOTTOM + 50);
  }
}
