import {
  CALIBRATION_LIMITS,
  clampCalibration,
  DEFAULT_CALIBRATION,
  type Calibration,
} from '../../scout/calibration';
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
  { label: 'Auto-scout', kind: 'toggle', key: 'autoScout' },
  { label: 'Persistent tracking', kind: 'toggle', key: 'persistentTracking' },
  { label: 'Sounds', kind: 'toggle', key: 'sounds' },
  { label: 'Location', kind: 'toggle', key: 'location' },
  { label: 'Health', kind: 'toggle', key: 'health' },
  { label: 'Hand tracking', kind: 'toggle', key: 'handTracking' },
];

/** Optional hint shown next to a setting, e.g. when it needs an XR restart. */
export type RowNote = (key: BoolKey) => string | null;
/** Point-to-align: called with a HUD point outside the calibration panel. */
export type AlignHandler = (p: Point) => void;

const PAD = 50;
const PANEL_X = HUD_W / 2 - 520;
const PANEL_WIDTH = 1040;
const ROW_H = 84;
const TOGGLE_W = 130;
const TOGGLE_H = 54;
const SWATCH = 58;
const SWATCH_GAP = 18;
const BTN_H = 84;
/** Reset needs a second click within this window. */
const RESET_CONFIRM_MS = 3000;

// ---- Main page ----------------------------------------------------------------
const PANEL_Y = 80;
const ROW_TOP = PANEL_Y + 130;
const FOOTER_Y = ROW_TOP + ROWS.length * ROW_H + 30;
const PANEL: Rect = { x: PANEL_X, y: PANEL_Y, w: PANEL_WIDTH, h: FOOTER_Y + BTN_H + PAD - PANEL_Y };
export const RESET_BTN: Rect = { x: PANEL_X + PAD, y: FOOTER_Y, w: 330, h: BTN_H };
export const CALIBRATE_BTN: Rect = { x: PANEL_X + PAD + 360, y: FOOTER_Y, w: 280, h: BTN_H };
export const CLOSE_BTN: Rect = {
  x: PANEL_X + PANEL_WIDTH - PAD - 230,
  y: FOOTER_Y,
  w: 230,
  h: BTN_H,
};

export function rowRect(i: number): Rect {
  return { x: PANEL_X + 20, y: ROW_TOP + i * ROW_H, w: PANEL_WIDTH - 40, h: ROW_H };
}

function toggleRect(i: number): Rect {
  const r = rowRect(i);
  return {
    x: PANEL_X + PANEL_WIDTH - PAD - TOGGLE_W,
    y: r.y + (ROW_H - TOGGLE_H) / 2,
    w: TOGGLE_W,
    h: TOGGLE_H,
  };
}

export function swatchRect(row: number, index: number): Rect {
  const r = rowRect(row);
  const total = LENS_COLOR_NAMES.length * SWATCH + (LENS_COLOR_NAMES.length - 1) * SWATCH_GAP;
  return {
    x: PANEL_X + PANEL_WIDTH - PAD - total + index * (SWATCH + SWATCH_GAP),
    y: r.y + (ROW_H - SWATCH) / 2,
    w: SWATCH,
    h: SWATCH,
  };
}

// ---- Calibration page: a compact panel at the top, so people stay visible below ----
const CAL_ROWS: { key: keyof Calibration; label: string; unit: string }[] = [
  { key: 'hfovDeg', label: 'Camera FOV', unit: '°' },
  { key: 'offsetXDeg', label: 'Offset X (→)', unit: '°' },
  { key: 'offsetYDeg', label: 'Offset Y (↑)', unit: '°' },
];
const CAL_Y = 40;
const CAL_ROW_TOP = CAL_Y + 100;
const CAL_ROW_H = 76;
/** Persistent tracking toggle sits under the steppers: it makes calibrating much easier. */
const CAL_PERSIST_ROW: Rect = {
  x: PANEL_X + 20,
  y: CAL_ROW_TOP + CAL_ROWS.length * CAL_ROW_H,
  w: PANEL_WIDTH - 40,
  h: CAL_ROW_H,
};
export const CAL_PERSIST_TOGGLE: Rect = {
  x: PANEL_X + PANEL_WIDTH - PAD - TOGGLE_W,
  y: CAL_PERSIST_ROW.y + (CAL_ROW_H - TOGGLE_H) / 2,
  w: TOGGLE_W,
  h: TOGGLE_H,
};
const CAL_FOOTER_Y = CAL_PERSIST_ROW.y + CAL_ROW_H + 16;
const CAL_PANEL: Rect = {
  x: PANEL_X,
  y: CAL_Y,
  w: PANEL_WIDTH,
  h: CAL_FOOTER_Y + 72 + 30 - CAL_Y,
};
const STEP_W = 90;
const STEP_H = 60;
export const CAL_DEFAULTS_BTN: Rect = { x: PANEL_X + PAD, y: CAL_FOOTER_Y, w: 300, h: 72 };
export const CAL_DONE_BTN: Rect = {
  x: PANEL_X + PANEL_WIDTH - PAD - 230,
  y: CAL_FOOTER_Y,
  w: 230,
  h: 72,
};

export function stepperRect(row: number, dir: -1 | 1): Rect {
  const y = CAL_ROW_TOP + row * CAL_ROW_H + (CAL_ROW_H - STEP_H) / 2;
  const plusX = PANEL_X + PANEL_WIDTH - PAD - STEP_W;
  return { x: dir === 1 ? plusX : plusX - 200 - STEP_W, y, w: STEP_W, h: STEP_H };
}

type Page = 'main' | 'calibrate';

/** Modal settings panel (with a calibration sub-page). While open it captures all input. */
export class SettingsModal implements Widget {
  open = false;
  page: Page = 'main';
  hover: Point | null = null;
  private resetArmedAt = -Infinity;
  private now = 0;

  constructor(
    private readonly store: SettingsStore,
    private readonly rowNote: RowNote = () => null,
    private readonly onAlign: AlignHandler = () => {},
  ) {}

  get visible(): boolean {
    return this.open;
  }

  toggle(): void {
    this.open = !this.open;
    this.page = 'main';
    this.resetArmedAt = -Infinity;
  }

  update(now: number): void {
    this.now = now;
  }

  hitTest(): boolean {
    return this.open; // modal: swallow every click while open
  }

  onClick(x: number, y: number): void {
    if (this.page === 'calibrate') this.clickCalibrate(x, y);
    else this.clickMain(x, y);
  }

  private clickMain(x: number, y: number): void {
    if (!inRect(x, y, PANEL) || inRect(x, y, CLOSE_BTN)) {
      this.toggle();
      return;
    }
    if (inRect(x, y, CALIBRATE_BTN)) {
      this.page = 'calibrate';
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

  private clickCalibrate(x: number, y: number): void {
    // Outside the compact panel: point-to-align on the person in the scene.
    if (!inRect(x, y, CAL_PANEL)) {
      this.onAlign({ x, y });
      return;
    }
    if (inRect(x, y, CAL_PERSIST_ROW)) {
      this.store.update({ persistentTracking: !this.store.get().persistentTracking });
      return;
    }
    if (inRect(x, y, CAL_DONE_BTN)) {
      this.page = 'main';
      return;
    }
    const cal = this.store.get().calibration;
    if (inRect(x, y, CAL_DEFAULTS_BTN)) {
      this.store.update({ calibration: { ...DEFAULT_CALIBRATION } });
      return;
    }
    CAL_ROWS.forEach(({ key }, i) => {
      for (const dir of [-1, 1] as const) {
        if (!inRect(x, y, stepperRect(i, dir))) continue;
        const value = clampCalibration(key, cal[key] + dir * CALIBRATION_LIMITS[key].step);
        this.store.update({ calibration: { ...cal, [key]: value } });
      }
    });
  }

  private get resetArmed(): boolean {
    return this.now - this.resetArmedAt < RESET_CONFIRM_MS;
  }

  draw(ctx: CanvasRenderingContext2D, theme: Theme): void {
    if (this.page === 'calibrate') this.drawCalibrate(ctx, theme);
    else this.drawMain(ctx, theme);
  }

  private drawPanel(ctx: CanvasRenderingContext2D, theme: Theme, r: Rect, title: string): void {
    ctx.fillStyle = 'rgba(0,0,0,0.82)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.lineWidth = 4;
    ctx.strokeStyle = theme.color;
    ctx.shadowColor = theme.color;
    ctx.shadowBlur = 16;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.shadowBlur = 0;

    ctx.fillStyle = theme.color;
    ctx.font = `700 44px ${MONO_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, r.x + PAD, r.y + 60);
  }

  private hovering(r: Rect): boolean {
    return !!this.hover && inRect(this.hover.x, this.hover.y, r);
  }

  private drawMain(ctx: CanvasRenderingContext2D, theme: Theme): void {
    const s = this.store.get();

    // Dim the rest of the HUD, then the panel itself.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, HUD_W, HUD_H);
    this.drawPanel(ctx, theme, PANEL, 'SCOUTER SETTINGS');

    ROWS.forEach((row, i) => {
      const r = rowRect(i);
      const enabled = !row.needsMonocolor || s.monocolor;
      if (enabled && this.hovering(r)) {
        ctx.fillStyle = theme.dim;
        ctx.fillRect(r.x, r.y + 4, r.w, r.h - 8);
      }
      ctx.globalAlpha = enabled ? 1 : 0.35;
      ctx.fillStyle = theme.color;
      ctx.font = `34px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const labelX = PANEL_X + PAD + (row.needsMonocolor ? 30 : 0);
      ctx.fillText(row.label, labelX, r.y + ROW_H / 2);
      const note = row.kind === 'toggle' ? this.rowNote(row.key as BoolKey) : null;
      if (note) {
        const labelW = ctx.measureText(row.label).width;
        ctx.font = `24px ${MONO_FONT}`;
        ctx.fillStyle = theme.soft;
        ctx.fillText(note, labelX + labelW + 24, r.y + ROW_H / 2 + 2);
      }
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
      this.hovering(RESET_BTN),
    );
    drawButton(ctx, CALIBRATE_BTN, 'CALIBRATE', theme, this.hovering(CALIBRATE_BTN));
    drawButton(ctx, CLOSE_BTN, 'CLOSE', theme, this.hovering(CLOSE_BTN));
  }

  private drawCalibrate(ctx: CanvasRenderingContext2D, theme: Theme): void {
    const cal = this.store.get().calibration;
    this.drawPanel(ctx, theme, CAL_PANEL, 'CALIBRATION');

    ctx.font = `24px ${MONO_FONT}`;
    ctx.fillStyle = theme.soft;
    ctx.textAlign = 'right';
    ctx.fillText(
      'Point at the centre of the person + trigger',
      PANEL_X + PANEL_WIDTH - PAD,
      CAL_PANEL.y + 60,
    );

    CAL_ROWS.forEach(({ key, label, unit }, i) => {
      const cy = CAL_ROW_TOP + i * CAL_ROW_H + CAL_ROW_H / 2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `34px ${MONO_FONT}`;
      ctx.fillStyle = theme.color;
      ctx.fillText(label, PANEL_X + PAD, cy);

      const minus = stepperRect(i, -1);
      const plus = stepperRect(i, 1);
      drawButton(ctx, minus, '−', theme, this.hovering(minus));
      drawButton(ctx, plus, '+', theme, this.hovering(plus));

      ctx.textAlign = 'center';
      ctx.font = `600 34px ${MONO_FONT}`;
      ctx.fillStyle = theme.color;
      const value = cal[key];
      const text = `${value > 0 && key !== 'hfovDeg' ? '+' : ''}${value.toFixed(key === 'hfovDeg' ? 0 : 1)}${unit}`;
      ctx.fillText(text, (minus.x + minus.w + plus.x) / 2, cy);
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `34px ${MONO_FONT}`;
    ctx.fillStyle = theme.color;
    ctx.fillText('Persistent tracking', PANEL_X + PAD, CAL_PERSIST_ROW.y + CAL_ROW_H / 2);
    drawToggle(ctx, CAL_PERSIST_TOGGLE, this.store.get().persistentTracking, theme);

    drawButton(ctx, CAL_DEFAULTS_BTN, 'DEFAULTS', theme, this.hovering(CAL_DEFAULTS_BTN));
    drawButton(ctx, CAL_DONE_BTN, 'DONE', theme, this.hovering(CAL_DONE_BTN));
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
