import * as THREE from 'three';
import { createCurvedPanelGeometry } from './curvedPanel';
import { theme } from './theme';
import type { Point, Widget } from './widget';

/** HUD canvas resolution (16:9). All widget coordinates use this space. */
export const HUD_W = 2048;
export const HUD_H = 1152;

/** Distance from the eye to the HUD surface in metres. */
export const RADIUS = 1.2;
/** Arc width of the panel in metres (~76° horizontal field). */
export const PANEL_W = 1.6;
export const PANEL_H = (PANEL_W * HUD_H) / HUD_W;
/** Redraw/upload rate cap: re-uploading a 2K texture every 90 Hz frame is wasteful. */
const REDRAW_MS = 1000 / 30;

export type HudMode = 'desktop' | 'xr';

/**
 * Head-locked scouter HUD. Widgets draw onto one 2D canvas, which is:
 *  - in XR: the texture of a curved mesh parented to the camera;
 *  - on desktop: shown directly as a fullscreen DOM overlay.
 */
export class Hud {
  readonly canvas = document.createElement('canvas');
  readonly mesh: THREE.Mesh;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly widgets: Widget[] = [];
  private pointers: Point[] = [];
  private lastUpdate = 0;
  private lastDraw = -Infinity;

  constructor(container: HTMLElement) {
    this.canvas.width = HUD_W;
    this.canvas.height = HUD_H;
    this.canvas.className = 'hud-overlay';
    this.ctx = this.canvas.getContext('2d')!;
    container.appendChild(this.canvas);

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    this.mesh = new THREE.Mesh(
      createCurvedPanelGeometry(PANEL_W, PANEL_H, RADIUS),
      new THREE.MeshBasicMaterial({
        map: this.texture,
        transparent: true,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.mesh.renderOrder = 1000; // always on top of world content
    this.mesh.frustumCulled = false;
    this.setMode('desktop');
  }

  add<T extends Widget>(widget: T): T {
    this.widgets.push(widget);
    return widget;
  }

  setMode(mode: HudMode): void {
    this.mesh.visible = mode === 'xr';
    this.canvas.style.display = mode === 'desktop' ? 'block' : 'none';
  }

  /** Current pointer positions in canvas pixels (XR rays or mouse). */
  setPointers(pointers: Point[]): void {
    this.pointers = pointers;
  }

  /** Dispatches a click to the top-most widget under the point. Returns true if handled. */
  click(x: number, y: number): boolean {
    const target = this.widgetAt(x, y);
    target?.onClick?.(x, y);
    this.lastDraw = -Infinity; // redraw immediately for snappy feedback
    return !!target;
  }

  /** True when a clickable widget is under the point (for desktop cursor styling). */
  isInteractive(x: number, y: number): boolean {
    return !!this.widgetAt(x, y);
  }

  /** Later-added widgets are on top, so search back to front. */
  private widgetAt(x: number, y: number): Widget | undefined {
    for (let i = this.widgets.length - 1; i >= 0; i--) {
      const w = this.widgets[i];
      if (w.visible !== false && w.hitTest?.(x, y)) return w;
    }
    return undefined;
  }

  /** Call once per render frame. */
  frame(now: number): void {
    const dt = this.lastUpdate ? Math.min((now - this.lastUpdate) / 1000, 0.1) : 0;
    this.lastUpdate = now;
    for (const w of this.widgets) {
      w.update?.(now, dt);
      if (w.hitTest) w.hover = null;
    }
    for (const p of this.pointers) {
      const w = this.widgetAt(p.x, p.y);
      if (w) w.hover = p;
    }

    if (now - this.lastDraw < REDRAW_MS) return;
    this.lastDraw = now;
    this.draw();
  }

  private draw(): void {
    const { ctx } = this;
    ctx.clearRect(0, 0, HUD_W, HUD_H);
    for (const w of this.widgets) {
      if (w.visible === false) continue;
      ctx.save();
      w.draw(ctx, theme);
      ctx.restore();
    }
    this.drawCursors(theme);
    this.texture.needsUpdate = true;
  }

  /** XR pointer cursors (desktop uses the OS cursor instead). */
  private drawCursors(t: typeof theme): void {
    if (!this.mesh.visible) return;
    const { ctx } = this;
    for (const p of this.pointers) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
      ctx.fillStyle = t.color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#000';
      ctx.stroke();
    }
  }
}
