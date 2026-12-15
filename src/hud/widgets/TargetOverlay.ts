import type { Scout, Target } from '../../scout/Scout';
import { HUD_H, HUD_W } from '../Hud';
import { MONO_FONT, SEGMENT_FONT } from '../fonts';
import { placeReadouts } from '../layout';
import type { Rect } from '../ui';
import type { Theme } from '../theme';
import type { Widget } from '../widget';

const PAD = 14;
const READOUT = { w: 250, h: 96 };
/** Fixed HUD elements readouts should not cover: HP bar, clock + GPS, Scan, gear. */
const OBSTACLES: Rect[] = [
  { x: 40, y: 240, w: 150, h: 720 },
  { x: HUD_W - 760, y: 60, w: 700, h: 200 },
  { x: HUD_W / 2 - 260, y: HUD_H - 210, w: 520, h: 170 },
  { x: HUD_W - 230, y: HUD_H - 230, w: 190, h: 190 },
];

/** `[ ]` brackets around each scouted person, with the power level readout beside them. */
export class TargetOverlay implements Widget {
  visible = true;
  private now = 0;

  constructor(private readonly scout: Scout) {}

  update(now: number): void {
    this.now = now;
  }

  draw(ctx: CanvasRenderingContext2D, theme: Theme): void {
    const targets = this.scout.targets.filter((t) => t.rect.w > 0 && t.rect.h > 0);
    const boxes = targets.map((t) => ({
      x: t.rect.x - PAD,
      y: t.rect.y - PAD,
      w: t.rect.w + PAD * 2,
      h: t.rect.h + PAD * 2,
    }));
    const readouts = placeReadouts(boxes, READOUT, OBSTACLES);
    targets.forEach((t, i) => this.drawTarget(ctx, theme, t, boxes[i], readouts[i]));
  }

  private drawTarget(
    ctx: CanvasRenderingContext2D,
    theme: Theme,
    t: Target,
    box: Rect,
    readout: Rect,
  ): void {
    const phase = t.reading.phaseAt(this.now);
    const { x, y, w, h } = box;

    // Brackets blink while ramping, glow solid once locked.
    const blink = phase === 'ramping' && Math.floor(this.now / 120) % 2 === 1;
    ctx.save();
    // Held (not currently detected) targets are drawn dimmer and dashed.
    ctx.globalAlpha = t.held ? 0.5 : blink ? 0.45 : 1;
    if (t.held) ctx.setLineDash([14, 10]);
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

    const onRight = readout.x >= x + w;
    const rx = readout.x;
    const ry = readout.y;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    // Leader line from the bracket's top corner to the readout.
    ctx.strokeStyle = theme.soft;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(onRight ? x + w : x, y + 20);
    ctx.lineTo(onRight ? rx : rx + readout.w, ry + 12);
    ctx.stroke();

    ctx.fillStyle = theme.soft;
    ctx.font = `600 24px ${MONO_FONT}`;
    const label = t.held ? 'HOLDING…' : phase === 'locked' ? 'POWER LEVEL' : 'SCANNING…';
    ctx.fillText(label, rx, ry + 24);

    ctx.font = `56px ${SEGMENT_FONT}`;
    ctx.fillStyle = theme.dim;
    ctx.fillText('8888', rx, ry + 92);
    ctx.fillStyle = theme.color;
    ctx.shadowColor = theme.color;
    ctx.shadowBlur = phase === 'locked' ? 24 : 10;
    // In DSEG fonts '!' is a digit-width blank, so short numbers stay right-aligned to the ghost 8s.
    ctx.fillText(String(t.reading.valueAt(this.now)).padStart(4, '!'), rx, ry + 92);
    ctx.shadowBlur = 0;
  }
}
