/** Lens colours from the different scouter models in the anime. */
export const LENS_COLORS = {
  green: '#39ff6a',
  red: '#ff3b3b',
  purple: '#b45cff',
  blue: '#3ba4ff',
  yellow: '#ffd23b',
} as const;

export type LensColor = keyof typeof LENS_COLORS;
export const LENS_COLOR_NAMES = Object.keys(LENS_COLORS) as LensColor[];

export interface Settings {
  /** Tint the passthrough to a single colour. */
  monocolor: boolean;
  /** Lens colour (also the HUD colour while monocolor is on). */
  monocolorColor: LensColor;
  /** Use the camera feed + shader for a true single-colour image instead of a tint. */
  trueMono: boolean;
  /** Automatically scan detected people; when off, the Scan button triggers scans. */
  autoScout: boolean;
  sounds: boolean;
  location: boolean;
  health: boolean;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  monocolor: false,
  monocolorColor: 'green',
  trueMono: false,
  autoScout: true,
  sounds: true,
  location: true,
  health: true,
});

export const STORAGE_KEY = 'scoutervr.settings.v1';

/**
 * Merges untrusted stored data over the defaults, keeping only known keys with
 * the right type. Unknown or malformed values fall back to their defaults.
 */
export function sanitizeSettings(raw: unknown): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const value = r[key];
    if (key === 'monocolorColor') {
      if (typeof value === 'string' && value in LENS_COLORS)
        out.monocolorColor = value as LensColor;
    } else if (typeof value === 'boolean') {
      out[key] = value;
    }
  }
  return out;
}

type Listener = (settings: Settings) => void;

/** Settings held in memory and persisted to localStorage on every change. */
export class SettingsStore {
  private settings: Settings;
  private readonly listeners = new Set<Listener>();

  constructor(private readonly storage: Storage | undefined = safeLocalStorage()) {
    this.settings = this.load();
  }

  get(): Readonly<Settings> {
    return this.settings;
  }

  update(patch: Partial<Settings>): void {
    this.settings = sanitizeSettings({ ...this.settings, ...patch });
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      /* quota exceeded / private mode: keep working in memory */
    }
    this.emit();
  }

  /** Clears stored settings and restores the defaults. */
  reset(): void {
    try {
      this.storage?.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    this.settings = { ...DEFAULT_SETTINGS };
    this.emit();
  }

  /** Calls `fn` now and on every change. Returns an unsubscribe function. */
  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.settings);
    return () => this.listeners.delete(fn);
  }

  private load(): Settings {
    try {
      const raw = this.storage?.getItem(STORAGE_KEY);
      return sanitizeSettings(raw ? JSON.parse(raw) : null);
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  private emit(): void {
    for (const fn of this.listeners) fn(this.settings);
  }
}

function safeLocalStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined; // access can throw when storage is blocked
  }
}
