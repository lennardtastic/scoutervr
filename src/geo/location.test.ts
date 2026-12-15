import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatCoordinates, LocationService, MOCK_ORIGIN, mockPosition } from './location';

describe('formatCoordinates', () => {
  it('uses hemisphere letters instead of signs', () => {
    expect(formatCoordinates(35.68123, 139.76712)).toBe('35.6812° N  139.7671° E');
    expect(formatCoordinates(-33.8688, -70.6693)).toBe('33.8688° S  70.6693° W');
  });
});

describe('mockPosition', () => {
  it('stays within ~10 m of the origin', () => {
    for (let t = 0; t < 1000; t += 13) {
      const p = mockPosition(t);
      expect(Math.abs(p.lat - MOCK_ORIGIN.lat)).toBeLessThan(1e-4);
      expect(Math.abs(p.lon - MOCK_ORIGIN.lon)).toBeLessThan(1e-4);
    }
  });

  it('drifts over time', () => {
    expect(mockPosition(0)).not.toEqual(mockPosition(10));
  });
});

type Success = PositionCallback;
type Failure = PositionErrorCallback;

function fakeGeo() {
  let success: Success | undefined;
  let failure: Failure | undefined;
  const geo = {
    watchPosition: vi.fn((s: Success, f?: Failure | null) => {
      success = s;
      failure = f ?? undefined;
      return 1;
    }),
    clearWatch: vi.fn(),
    getCurrentPosition: vi.fn(),
  } as unknown as Geolocation;
  return {
    geo,
    succeed: (latitude: number, longitude: number) =>
      success!({ coords: { latitude, longitude, accuracy: 12 } } as GeolocationPosition),
    fail: (code: number) =>
      failure!({
        code,
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3,
      } as GeolocationPositionError),
  };
}

describe('LocationService', () => {
  afterEach(() => vi.useRealTimers());

  it('mocks when geolocation is unavailable', () => {
    const svc = new LocationService(undefined, () => 0);
    svc.start();
    expect(svc.current.source).toBe('mock');
  });

  it('reports real GPS fixes', () => {
    const g = fakeGeo();
    const svc = new LocationService(g.geo, () => 0);
    svc.start();
    expect(svc.current.source).toBe('pending');
    g.succeed(52.1, 5.1);
    expect(svc.current).toEqual({ lat: 52.1, lon: 5.1, accuracy: 12, source: 'gps' });
  });

  it('falls back to mock and stops watching on permission denial', () => {
    const g = fakeGeo();
    const svc = new LocationService(g.geo, () => 0);
    svc.start();
    g.fail(1);
    expect(svc.current.source).toBe('mock');
    expect(g.geo.clearWatch).toHaveBeenCalledWith(1);
  });

  it('falls back to mock when no fix arrives in time', () => {
    vi.useFakeTimers();
    const svc = new LocationService(fakeGeo().geo, () => 0, 1000);
    svc.start();
    vi.advanceTimersByTime(1001);
    expect(svc.current.source).toBe('mock');
  });

  it('reports off after stop', () => {
    const g = fakeGeo();
    const svc = new LocationService(g.geo, () => 0);
    svc.start();
    g.succeed(1, 2);
    svc.stop();
    expect(svc.current.source).toBe('off');
  });
});
