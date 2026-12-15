import { formatCoordinates, type LocationService } from '../../geo/location';
import { HUD_W } from '../Hud';
import { MONO_FONT } from '../fonts';
import type { Theme } from '../theme';
import type { Widget } from '../widget';

/** Coordinates under the clock, with a source tag (GPS ±m / MOCK / ACQUIRING). */
export class GpsReadout implements Widget {
  visible = true;

  constructor(private readonly location: LocationService) {}

  draw(ctx: CanvasRenderingContext2D, theme: Theme): void {
    const reading = this.location.current;
    if (reading.source === 'off') return;

    const x = HUD_W - 90;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';

    ctx.font = `600 34px ${MONO_FONT}`;
    ctx.fillStyle = theme.color;
    ctx.shadowColor = theme.color;
    ctx.shadowBlur = 8;
    ctx.fillText(formatCoordinates(reading.lat, reading.lon), x, 205);

    ctx.shadowBlur = 0;
    ctx.font = `24px ${MONO_FONT}`;
    ctx.fillStyle = theme.soft;
    const tag =
      reading.source === 'gps'
        ? `GPS ±${Math.round(reading.accuracy ?? 0)}M`
        : reading.source === 'pending'
          ? 'ACQUIRING…'
          : 'MOCK';
    ctx.fillText(`LOC · ${tag}`, x, 242);
  }
}
