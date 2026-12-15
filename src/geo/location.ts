export type LocationSource = 'pending' | 'gps' | 'mock' | 'off';

export interface LocationReading {
  lat: number;
  lon: number;
  /** Accuracy radius in metres (GPS only). */
  accuracy?: number;
  source: LocationSource;
}

/** Fallback position used when geolocation is unavailable or denied (Tokyo Station). */
export const MOCK_ORIGIN = { lat: 35.6812, lon: 139.7671 } as const;

/**
 * Deterministic mocked position that wanders a few metres around the origin,
 * so the readout looks alive. `t` is time in seconds.
 */
export function mockPosition(t: number, origin = MOCK_ORIGIN): { lat: number; lon: number } {
  // ~1e-5° ≈ 1.1 m; two incommensurate sines give a non-repeating-looking drift.
  return {
    lat: origin.lat + 4e-5 * Math.sin(t / 23) + 1.5e-5 * Math.sin(t / 7.3),
    lon: origin.lon + 4e-5 * Math.cos(t / 29) + 1.5e-5 * Math.sin(t / 5.1),
  };
}

/** `35.6812° N  139.7671° E` */
export function formatCoordinates(lat: number, lon: number, digits = 4): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(digits)}° ${ns}  ${Math.abs(lon).toFixed(digits)}° ${ew}`;
}

/**
 * Wraps navigator.geolocation.watchPosition. Falls back to the mock position
 * when the API is missing, permission is denied, or no fix arrives in time.
 */
export class LocationService {
  private watchId: number | null = null;
  private fix: GeolocationPosition | null = null;
  private source: LocationSource = 'off';
  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly geo: Geolocation | undefined = globalThis.navigator?.geolocation,
    private readonly clock: () => number = () => performance.now() / 1000,
    private readonly fixTimeoutMs = 10_000,
  ) {}

  start(): void {
    if (this.source !== 'off') return;
    if (!this.geo) {
      this.source = 'mock';
      return;
    }
    this.source = 'pending';
    this.watchId = this.geo.watchPosition(
      (pos) => {
        this.fix = pos;
        this.source = 'gps';
        this.clearFallback();
      },
      (err) => {
        // Denied is permanent for this session; other errors (timeout, unavailable)
        // keep the watch alive in case a fix arrives later.
        if (err.code === err.PERMISSION_DENIED) this.stopWatch();
        if (this.source !== 'gps') this.source = 'mock';
      },
      { enableHighAccuracy: true, maximumAge: 5_000 },
    );
    this.fallbackTimer = setTimeout(() => {
      if (this.source === 'pending') this.source = 'mock';
    }, this.fixTimeoutMs);
  }

  stop(): void {
    this.stopWatch();
    this.clearFallback();
    this.fix = null;
    this.source = 'off';
  }

  get current(): LocationReading {
    if (this.source === 'gps' && this.fix) {
      const { latitude, longitude, accuracy } = this.fix.coords;
      return { lat: latitude, lon: longitude, accuracy, source: 'gps' };
    }
    return { ...mockPosition(this.clock()), source: this.source };
  }

  private stopWatch(): void {
    if (this.watchId !== null) this.geo?.clearWatch(this.watchId);
    this.watchId = null;
  }

  private clearFallback(): void {
    if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
    this.fallbackTimer = null;
  }
}
