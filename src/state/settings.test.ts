import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, sanitizeSettings, SettingsStore, STORAGE_KEY } from './settings';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
}

describe('sanitizeSettings', () => {
  it('returns defaults for garbage', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings('nope')).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps valid values and drops invalid or unknown ones', () => {
    const s = sanitizeSettings({
      monocolor: true,
      monocolorColor: 'magenta',
      sounds: 'yes',
      evil: 1,
    });
    expect(s.monocolor).toBe(true);
    expect(s.monocolorColor).toBe('green');
    expect(s.sounds).toBe(true);
    expect(s).not.toHaveProperty('evil');
  });
});

describe('calibration sanitizing', () => {
  it('clamps, snaps and fills in calibration values', () => {
    const s = sanitizeSettings({
      calibration: { hfovDeg: 500, offsetXDeg: 1.26, offsetYDeg: 'x' },
    });
    expect(s.calibration).toEqual({ hfovDeg: 120, offsetXDeg: 1.5, offsetYDeg: 0 });
  });
});

describe('SettingsStore', () => {
  it('defaults to green monocolor off, auto-scout on, hand tracking off', () => {
    const s = new SettingsStore(new MemoryStorage()).get();
    expect(s.monocolor).toBe(false);
    expect(s.handTracking).toBe(false);
    expect(s.monocolorColor).toBe('green');
    expect(s.autoScout).toBe(true);
  });

  it('persists updates and reloads them', () => {
    const storage = new MemoryStorage();
    new SettingsStore(storage).update({ monocolor: true, monocolorColor: 'red' });
    const reloaded = new SettingsStore(storage).get();
    expect(reloaded.monocolor).toBe(true);
    expect(reloaded.monocolorColor).toBe('red');
  });

  it('survives corrupt JSON in storage', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, '{oops');
    expect(new SettingsStore(storage).get()).toEqual(DEFAULT_SETTINGS);
  });

  it('reset clears storage and restores defaults', () => {
    const storage = new MemoryStorage();
    const store = new SettingsStore(storage);
    store.update({ sounds: false });
    store.reset();
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    expect(store.get()).toEqual(DEFAULT_SETTINGS);
  });

  it('notifies subscribers immediately and on change', () => {
    const store = new SettingsStore(new MemoryStorage());
    const fn = vi.fn();
    const off = store.subscribe(fn);
    expect(fn).toHaveBeenCalledTimes(1);
    store.update({ health: false });
    expect(fn).toHaveBeenLastCalledWith(expect.objectContaining({ health: false }));
    off();
    store.update({ health: true });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('works without storage', () => {
    const store = new SettingsStore(undefined);
    store.update({ sounds: false });
    expect(store.get().sounds).toBe(false);
  });
});
