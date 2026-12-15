import type { Theme } from './theme';

/** Something drawn on the HUD canvas. Coordinates are in HUD canvas pixels. */
export interface Widget {
  /** Advance state. `now` is performance.now() in ms, `dt` seconds since last frame. */
  update?(now: number, dt: number): void;
  draw(ctx: CanvasRenderingContext2D, theme: Theme): void;
  /** When false the widget is skipped (e.g. disabled via settings). */
  visible?: boolean;
}
