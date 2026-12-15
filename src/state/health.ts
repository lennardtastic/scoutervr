export interface HealthOptions {
  /** Fraction regenerated per second once regen kicks in. */
  regenPerSec: number;
  /** Seconds after a hit before regeneration starts. */
  regenDelay: number;
  /** Hits never take health below this (it's a toy — no game over). */
  floor: number;
}

const DEFAULTS: HealthOptions = { regenPerSec: 0.02, regenDelay: 3, floor: 0.05 };

/** Mock health in [0, 1]: drops on hits (e.g. strong power readings), slowly regenerates. */
export class HealthModel {
  private _value = 1;
  private sinceHit = Infinity;
  private readonly opts: HealthOptions;

  constructor(opts: Partial<HealthOptions> = {}) {
    this.opts = { ...DEFAULTS, ...opts };
  }

  get value(): number {
    return this._value;
  }

  /** Seconds since the last hit (Infinity if never hit). Used for hit flashes. */
  get timeSinceHit(): number {
    return this.sinceHit;
  }

  hit(amount: number): void {
    this._value = Math.max(this.opts.floor, this._value - Math.max(0, amount));
    this.sinceHit = 0;
  }

  update(dt: number): void {
    this.sinceHit += dt;
    if (this.sinceHit >= this.opts.regenDelay) {
      this._value = Math.min(1, this._value + this.opts.regenPerSec * dt);
    }
  }

  reset(): void {
    this._value = 1;
    this.sinceHit = Infinity;
  }
}
