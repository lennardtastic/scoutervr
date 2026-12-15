import {
  LENS_COLOR_NAMES,
  LENS_COLORS,
  type Settings,
  type SettingsStore,
} from '../../state/settings';
import { HUD_H, HUD_W } from '../Hud';
import { MONO_FONT } from '../fonts';
import type { Theme } from '../theme';
import { drawButton, drawToggle, inRect, type Rect } from '../ui';
import type { Point, Widget } from '../widget';

type BoolKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];

interface Row {
  label: string;
  kind: 'toggle' | 'color';
  key: BoolKey | 'monocolorColor';
  /** Rows that only make sense with monocolor on. */
  needsMonocolor?: boolean;
}

const ROWS: Row[] = [
  { label: 'Monocolor lens', kind: 'toggle', key: 'monocolor' },
  { label: 'Lens colour', kind: 'color', key: 'monocolorColor', needsMonocolor: true },
  { label: 'True mono (camera)', kind: 'toggle', key: 'trueMono', needsMonocolor: true },
  { label: 'Auto-scout', kind: 'toggle', key: 'autoScout' },
  { label: 'Sounds', kind: 'toggle', key: 'sounds' },
  { label: 'Location', kind: 'toggle', key: 'location' },
  { label: 'Health', kind: 'toggle', key: 'health' },
];

const PANEL: Rect = { x: HUD_W / 2 - 520, y: 130, w: 1040, h: 900 };
const ROW_TOP = PANEL.y + 130;
const ROW_H = 84;
const PAD = 50;
const TOGGLE_W = 130;
const TOGGLE_H = 54;
const SWATCH = 58;
const SWATCH_GAP = 18;
const FOOTER_Y = ROW_TOP + ROWS.length * ROW_H + 30;
export const RESET_BTN: Rect = { x: PANEL.x + PAD, y: FOOTER_Y, w: 440, h: 84 };
export const CLOSE_BTN: Rect = { x: PANEL.x + PANEL.w - PAD - 260, y: FOOTER_Y, w: 260, h: 84 };
/** Reset needs a second click within this window. */
const RESET_CONFIRM_MS = 3000;

export function rowRect(i: number): Rect {
  return { x: PANEL.x + 20, y: ROW_TOP + i * ROW_H, w: PANEL.w - 40, h: ROW_H };
}

function toggleRect(i: number): Rect {
  const r = rowRect(i);
  return {
    x: PANEL.x + PANEL.w - PAD - TOGGLE_W,
    y: r.y + (ROW_H - TOGGLE_H) / 2,
    w: TOGGLE_W,
    h: TOGGLE_H,
  };
}

export function swatchRect(row: number, index: number): Rect {
  const r = rowRect(row);
  const total = LENS_COLOR_NAMES.length * SWATCH + (LENS_COLOR_NAMES.length - 1) * SWATCH_GAP;
  return {
    x: PANEL.x + PANEL.w - PAD - total + index * (SWATCH + SWATCH_GAP),
    y: r.y + (ROW_H - SWATCH) / 2,
    w: SWATCH,
    h: SWATCH,
  };
}

/** Modal settings panel. While open it captures all pointer input. */
export class SettingsModal implements Widget {
  open = false;
  hover: Point | null = null;
  private resetArmedAt = -Infinity;
  private now = 0;

  constructor(private readonly store: SettingsStore) {}

  get visible(): boolean {
    return this.open;
  }

  toggle(): void {
    this.open = !this.open;
    this.resetArmedAt = -Infinity;
  }

  update(now: number): void {
    this.now = now;
  }

  hitTest(): boolean {
    return this.open; // modal: swallow every click while open
  }

  onClick(x: number, y: number): void {
    if (!inRect(x, y, PANEL)) {
      this.toggle();
      return;
    }
    if (inRect(x, y, CLOSE_BTN)) {
      this.toggle();
      return;
    }
    if (inRect(x, y, RESET_BTN)) {
      if (this.resetArmed) {
        this.store.reset();
        this.resetArmedAt = -Infinity;
      } else {
        this.resetArmedAt = this.now;
      }
      return;
    }

    const s = this.store.get();
    ROWS.forEach((row, i) => {
      if (!inRect(x, y, rowRect(i))) return;
      if (row.needsMonocolor && !s.monocolor) return;
      if (row.kind === 'toggle') {
        const key = row.key as BoolKey;
        this.store.update({ [key]: !s[key] });
      } else {
        const idx = LENS_COLOR_NAMES.findIndex((_, j) => inRect(x, y, swatchRect(i, j)));
        if (idx >= 0) this.store.update({ monocolorColor: LENS_COLOR_NAMES[idx] });
      }
    });
  }

  private get resetArmed(): boolean {
    return this.now - this.resetArmedAt < RESET_CONFIRM_MS;
  }

  draw(ctx: CanvasRenderingContext2D, theme: Theme): void {
    const s = this.store.get();
    const hover = this.hover;

    // Dim the rest of the HUD, then the panel itself.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, HUD_W, HUD_H);
    ctx.fillStyle = 'rgba(0,0,0,0.82)';
    ctx.fillRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h);
    ctx.lineWidth = 4;
    ctx.strokeStyle = theme.color;
    ctx.shadowColor = theme.color;
    ctx.shadowBlur = 16;
    ctx.strokeRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h);
    ctx.shadowBlur = 0;

    ctx.fillStyle = theme.color;
    ctx.font = `700 44px ${MONO_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('SCOUTER SETTINGS', PANEL.x + PAD, PANEL.y + 70);

    ROWS.forEach((row, i) => {
      const r = rowRect(i);
      const enabled = !row.needsMonocolor || s.monocolor;
      if (enabled && hover && inRect(hover.x, hover.y, r)) {
        ctx.fillStyle = theme.dim;
        ctx.fillRect(r.x, r.y + 4, r.w, r.h - 8);
      }
      ctx.globalAlpha = enabled ? 1 : 0.35;
      ctx.fillStyle = theme.color;
      ctx.font = `34px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(row.label, PANEL.x + PAD + (row.needsMonocolor ? 30 : 0), r.y + ROW_H / 2);
      ctx.globalAlpha = 1;

      if (row.kind === 'toggle') {
        drawToggle(ctx, toggleRect(i), s[row.key as BoolKey], theme, enabled);
      } else {
        this.drawSwatches(ctx, i, s, enabled);
      }
    });

    drawButton(
      ctx,
      RESET_BTN,
      this.resetArmed ? 'CONFIRM RESET?' : 'RESET SETTINGS',
      theme,
      !!hover && inRect(hover.x, hover.y, RESET_BTN),
    );
    drawButton(ctx, CLOSE_BTN, 'CLOSE', theme, !!hover && inRect(hover.x, hover.y, CLOSE_BTN));
  }

  private drawSwatches(
    ctx: CanvasRenderingContext2D,
    row: number,
    s: Settings,
    enabled: boolean,
  ): void {
    ctx.save();
    ctx.globalAlpha = enabled ? 1 : 0.35;
    LENS_COLOR_NAMES.forEach((name, j) => {
      const r = swatchRect(row, j);
      ctx.fillStyle = LENS_COLORS[name];
      ctx.fillRect(r.x, r.y, r.w, r.h);
      if (name === s.monocolorColor) {
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#fff';
        ctx.strokeRect(r.x - 7, r.y - 7, r.w + 14, r.h + 14);
      }
    });
    ctx.restore();
  }
}
