import { MONO_FONT } from './fonts';
import type { Theme } from './theme';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function inRect(px: number, py: number, r: Rect): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

/** Pill toggle with ON/OFF label. */
export function drawToggle(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  on: boolean,
  theme: Theme,
  enabled = true,
): void {
  ctx.save();
  ctx.globalAlpha = enabled ? 1 : 0.35;
  const radius = r.h / 2;
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, radius);
  ctx.fillStyle = on ? theme.dim : 'rgba(0,0,0,0.4)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = on ? theme.color : theme.soft;
  ctx.stroke();

  const knobX = on ? r.x + r.w - radius : r.x + radius;
  ctx.beginPath();
  ctx.arc(knobX, r.y + radius, radius - 8, 0, Math.PI * 2);
  ctx.fillStyle = on ? theme.color : theme.soft;
  if (on) {
    ctx.shadowColor = theme.color;
    ctx.shadowBlur = 12;
  }
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.font = `600 20px ${MONO_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = on ? 'left' : 'right';
  ctx.fillStyle = on ? theme.color : theme.soft;
  ctx.fillText(on ? 'ON' : 'OFF', on ? r.x + 18 : r.x + r.w - 18, r.y + radius + 1);
  ctx.restore();
}

/** Outlined text button. */
export function drawButton(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  label: string,
  theme: Theme,
  hovered: boolean,
): void {
  ctx.save();
  ctx.fillStyle = hovered ? theme.dim : 'rgba(0,0,0,0.4)';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.lineWidth = 3;
  ctx.strokeStyle = theme.color;
  if (hovered) {
    ctx.shadowColor = theme.color;
    ctx.shadowBlur = 14;
  }
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  ctx.shadowBlur = 0;
  ctx.font = `600 30px ${MONO_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.color;
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 1);
  ctx.restore();
}
