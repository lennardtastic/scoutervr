import type { Theme } from './theme';

export interface Point {
  x: number;
  y: number;
}

/** Something drawn on the HUD canvas. Coordinates are in HUD canvas pixels. */
export interface Widget {
  /** Advance state. `now` is performance.now() in ms, `dt` seconds since last frame. */
  update?(now: number, dt: number): void;
  draw(ctx: CanvasRenderingContext2D, theme: Theme): void;
  /** When false the widget is skipped (not drawn, not clickable). */
  visible?: boolean;
  /** Interactive widgets: is this canvas point inside the widget? */
  hitTest?(x: number, y: number): boolean;
  onClick?(x: number, y: number): void;
  /** Set by the HUD each frame: the pointer currently over this widget, if any. */
  hover?: Point | null;
}
