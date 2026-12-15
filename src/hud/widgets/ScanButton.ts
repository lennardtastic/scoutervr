import type { Scout, ScoutStatus } from '../../scout/Scout';
import { HUD_H, HUD_W } from '../Hud';
import { MONO_FONT } from '../fonts';
import type { Theme } from '../theme';
import { drawButton, inRect, type Rect } from '../ui';
import type { Point, Widget } from '../widget';

const BTN: Rect = { x: HUD_W / 2 - 170, y: HUD_H - 160, w: 340, h: 96 };

const STATUS_TEXT: Record<ScoutStatus, string> = {
  'no-camera': 'NO CAMERA',
  'camera-pending': 'WAITING FOR CAMERA…',
  loading: 'LOADING SCANNER…',
  error: 'SCANNER ERROR',
  auto: 'AUTO-SCOUT',
  standby: 'STANDBY',
  scanning: 'SCANNING',
};

/** Bottom-centre Scan button with the scouter status above it. */
export class ScanButton implements Widget {
  visible = true;
  hover: Point | null = null;

  constructor(
    private readonly scout: Scout,
    private readonly onPress: () => void,
  ) {}

  private get enabled(): boolean {
    const s = this.scout.status;
    return s === 'auto' || s === 'standby' || s === 'scanning';
  }

  hitTest(x: number, y: number): boolean {
    return inRect(x, y, BTN);
  }

  onClick(): void {
    if (this.enabled) this.onPress();
  }

  draw(ctx: CanvasRenderingContext2D, theme: Theme): void {
    const status = this.scout.status;
    const perf = this.scout.perfLabel;
    ctx.font = `600 24px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = theme.soft;
    ctx.fillText(
      perf && this.enabled ? `${STATUS_TEXT[status]} · ${perf}` : STATUS_TEXT[status],
      BTN.x + BTN.w / 2,
      BTN.y - 20,
    );

    ctx.globalAlpha = this.enabled ? 1 : 0.4;
    drawButton(ctx, BTN, 'SCAN', theme, this.enabled && !!this.hover);
  }
}
