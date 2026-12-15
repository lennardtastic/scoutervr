import type { Scout, Target } from '../../scout/Scout';
import { HUD_W } from '../Hud';
import { MONO_FONT, SEGMENT_FONT } from '../fonts';
import type { Theme } from '../theme';
import type { Widget } from '../widget';

const PAD = 14;
const READOUT_W = 300;

/** `[ ]` brackets around each scouted person, with the power level readout beside them. */
export class TargetOverlay implements Widget {
  visible = true;
  private now = 0;

  constructor(private readonly scout: Scout) {}

  update(now: number): void {
    this.now = now;
  }

  draw(ctx: CanvasRenderingContext2D, theme: Theme): void {
    for (const t of this.scout.targets) this.drawTarget(ctx, theme, t);
  }

  private drawTarget(ctx: CanvasRenderingContext2D, theme: Theme, t: Target): void {
    const phase = t.reading.phaseAt(this.now);
    const x = t.rect.x - PAD;
    const y = t.rect.y - PAD;
    const w = t.rect.w + PAD * 2;
    const h = t.rect.h + PAD * 2;
    if (w <= PAD * 2 || h <= PAD * 2) return;

    // Brackets blink while ramping, glow solid once locked.
    const blink = phase === 'ramping' && Math.floor(this.now / 120) % 2 === 1;
    ctx.save();
    ctx.globalAlpha = blink ? 0.45 : 1;
    ctx.strokeStyle = theme.color;
    ctx.lineWidth = 6;
    ctx.shadowColor = theme.color;
    ctx.shadowBlur = phase === 'locked' ? 20 : 10;
    const arm = Math.min(48, w * 0.25);
    ctx.beginPath();
    ctx.moveTo(x + arm, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x + arm, y + h);
    ctx.moveTo(x + w - arm, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w - arm, y + h);
    ctx.stroke();
    ctx.restore();

    if (phase === 'idle') return;

    // Readout to the right of the box, or to the left if it would leave the HUD.
    const onRight = x + w + 30 + READOUT_W < HUD_W - 40;
    const rx = onRight ? x + w + 30 : x - 30;
    const ry = Math.max(80, y + 10);
    ctx.textAlign = onRight ? 'left' : 'right';
    ctx.textBaseline = 'alphabetic';

    // Leader line from the bracket to the readout.
    ctx.strokeStyle = theme.soft;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(onRight ? x + w : x, y + 20);
    ctx.lineTo(rx, ry + 4);
    ctx.stroke();

    ctx.fillStyle = theme.soft;
    ctx.font = `600 24px ${MONO_FONT}`;
    ctx.fillText(phase === 'locked' ? 'POWER LEVEL' : 'SCANNING…', rx, ry + 30);

    ctx.font = `64px ${SEGMENT_FONT}`;
    ctx.fillStyle = theme.dim;
    ctx.fillText('8888', rx, ry + 104);
    ctx.fillStyle = theme.color;
    ctx.shadowColor = theme.color;
    ctx.shadowBlur = phase === 'locked' ? 24 : 10;
    // In DSEG fonts '!' is a digit-width blank, so short numbers stay right-aligned to the ghost 8s.
    ctx.fillText(String(t.reading.valueAt(this.now)).padStart(4, '!'), rx, ry + 104);
    ctx.shadowBlur = 0;
  }
}
